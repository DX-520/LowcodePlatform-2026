import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import jwt from 'jsonwebtoken'
import type { NextFunction, Request, Response } from 'express'

/**
 * 认证的两块砖：密码哈希、令牌签发。
 *
 * 密码用 Node 自带的 scrypt 加盐哈希——不引第三方库，也不用在 Windows 上
 * 编译原生模块（bcrypt 就在这一步经常装不上）。scrypt 本身就是"故意很慢"的
 * 算法，慢到暴力破解不划算，这正是我们要的。
 *
 * 令牌用 JWT：登录后签一张，塞进 httpOnly Cookie。服务端不存会话，
 * 重启不掉线；httpOnly 让页面脚本偷不到它（XSS 拿不走）。
 */

const scrypt = promisify(scryptCb)

/** 参数写进哈希串，以后调难度也不会让老密码失效 */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 }

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = (await scrypt(plain, salt, SCRYPT.keylen)) as Buffer
  return [
    'scrypt',
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString('hex'),
    hash.toString('hex'),
  ].join('$')
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, , , , saltHex, hashHex] = parts
  const salt = Buffer.from(saltHex, 'hex')
  const expected = Buffer.from(hashHex, 'hex')
  const actual = (await scrypt(plain, salt, expected.length)) as Buffer
  // 定长比较，不因为"第几个字节不同"泄露时间信息
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** 令牌密钥：从 .env 读；没配就当场生成一个（重启后旧令牌失效，仅适合本地调试） */
const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex')
const JWT_DAYS = 7
export const COOKIE_NAME = 'resume_token'

export function signToken(userId: number): string {
  return jwt.sign({ uid: userId }, JWT_SECRET, { expiresIn: `${JWT_DAYS}d` })
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true, // 脚本读不到，XSS 偷不走
    sameSite: 'lax', // 跨站表单提交不带上，减少 CSRF 面
    secure: false, // 本地是 http；上 HTTPS 后改成 true
    maxAge: JWT_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  })
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, { path: '/' })
}

/** 从 Cookie 里认人；认不出来返回 null */
export function currentUserId(req: Request): number | null {
  const token = (req.cookies as Record<string, string> | undefined)?.[COOKIE_NAME]
  if (!token) return null
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { uid?: number }
    return typeof payload.uid === 'number' ? payload.uid : null
  } catch {
    return null // 过期、被篡改、换了密钥，都当没登录
  }
}

/** 给需要登录的接口用：认不出人就 401，别往下走 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const uid = currentUserId(req)
  if (uid === null) {
    res.status(401).json({ error: '请先登录' })
    return
  }
  ;(res.locals as { userId: number }).userId = uid
  next()
}
