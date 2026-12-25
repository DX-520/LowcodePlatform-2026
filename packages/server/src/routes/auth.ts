import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import type { ResultSetHeader, RowDataPacket } from 'mysql2'
import { pool } from '../db.js'
import {
  clearAuthCookie,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signToken,
  verifyPassword,
} from '../auth.js'

/**
 * 注册 / 登录 / 退出 / 我是谁。
 *
 * 几个刻意的决定：
 * - 登录失败统一回「邮箱或密码不对」，不告诉攻击者"这个邮箱存在、密码错了"
 * - 邮箱一律转小写存，避免 Zhang@x.com 和 zhang@x.com 变成两个账号
 * - 注册成功直接发令牌，不用再让用户登一次
 */
const router = Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD = 6
/** 上限防止超长密码把 scrypt 拖成慢请求（也免得撞上请求体上限） */
const MAX_PASSWORD = 128
const MAX_EMAIL = 120

type UserRow = RowDataPacket & {
  id: number
  email: string
  password_hash: string
}

/** 用户不存在时拿来"陪跑"的哈希，保证两次失败耗时接近（惰性生成，只算一次） */
let dummyHash: Promise<string> | null = null
const getDummyHash = () =>
  (dummyHash ??= hashPassword(randomBytes(16).toString('hex')))

/** 把 email/password 从请求体里取出来并做基本检查 */
function readCredentials(body: unknown): { email: string; password: string } {
  const o = (body ?? {}) as Record<string, unknown>
  const email = typeof o.email === 'string' ? o.email.trim().toLowerCase() : ''
  const password = typeof o.password === 'string' ? o.password : ''

  if (email.length > MAX_EMAIL || !EMAIL_RE.test(email)) throw new Error('邮箱格式不对')
  if (password.length < MIN_PASSWORD) {
    throw new Error(`密码至少 ${MIN_PASSWORD} 位`)
  }
  if (password.length > MAX_PASSWORD) {
    throw new Error(`密码最多 ${MAX_PASSWORD} 位`)
  }
  return { email, password }
}

router.post('/register', async (req, res) => {
  let creds: { email: string; password: string }
  try {
    creds = readCredentials(req.body)
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
    return
  }

  const [exists] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM users WHERE email = ?',
    [creds.email],
  )
  if (exists.length > 0) {
    res.status(409).json({ error: '这个邮箱已经注册过了，直接登录吧' })
    return
  }

  const hash = await hashPassword(creds.password)
  let insertId: number
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [creds.email, hash],
    )
    insertId = result.insertId
  } catch (err) {
    // 并发注册同一邮箱时，上面那次 SELECT 可能都没查到，靠唯一索引兜底
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: '这个邮箱已经注册过了，直接登录吧' })
      return
    }
    throw err
  }

  setAuthCookie(res, signToken(insertId))
  res.status(201).json({ email: creds.email })
})

router.post('/login', async (req, res) => {
  const o = (req.body ?? {}) as Record<string, unknown>
  const email = typeof o.email === 'string' ? o.email.trim().toLowerCase() : ''
  const password = typeof o.password === 'string' ? o.password : ''

  // 超长密码不用算 scrypt：不是合法用户会输的密码，也算一次明显的拒绝
  if (email.length > MAX_EMAIL || password.length > MAX_PASSWORD) {
    res.status(401).json({ error: '邮箱或密码不对' })
    return
  }

  const [rows] = await pool.query<UserRow[]>(
    'SELECT id, email, password_hash FROM users WHERE email = ?',
    [email],
  )
  const user = rows[0]
  // 用户不存在也照样算一遍哈希，让两种失败耗时接近，
  // 避免从响应快慢推断出邮箱是否注册过
  const ok = await verifyPassword(password, user ? user.password_hash : await getDummyHash())

  if (!user || !ok) {
    res.status(401).json({ error: '邮箱或密码不对' })
    return
  }

  setAuthCookie(res, signToken(user.id))
  res.json({ email: user.email })
})

router.post('/logout', (_req, res) => {
  clearAuthCookie(res)
  res.json({ ok: true })
})

router.get('/me', requireAuth, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT email FROM users WHERE id = ?',
    [res.locals.userId],
  )
  if (rows.length === 0) {
    // 令牌有效但用户已被删掉
    clearAuthCookie(res)
    res.status(401).json({ error: '请先登录' })
    return
  }
  res.json({ email: String(rows[0].email) })
})

export default router
