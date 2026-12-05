import type { RowDataPacket } from 'mysql2'
import { pool } from './db.js'

/**
 * 一次性迁移：把"待认领"的简历（user_id 为空）挂到某个账号名下。
 *
 * 用途只有一个——多用户改造之前，库里那份简历是全局的、没有主人。
 * 你先在页面里注册一个账号，再跑：
 *   pnpm --filter @lowcode/resume-server db:adopt 你的邮箱
 * 数据就归你了，不用重新填。
 */
async function main() {
  const email = (process.argv[2] ?? '').trim().toLowerCase()
  if (!email) {
    console.error('用法：pnpm --filter @lowcode/resume-server db:adopt 你的邮箱')
    process.exit(1)
  }

  const [users] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM users WHERE email = ?',
    [email],
  )
  const user = users[0]
  if (!user) {
    console.error(`没找到账号：${email}。先在页面里注册，再来认领。`)
    process.exit(1)
  }

  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM resumes WHERE user_id IS NULL',
  )
  const orphans = rows
  if (orphans.length === 0) {
    console.log('没有待认领的简历。')
    await pool.end()
    return
  }

  await pool.execute(
    'UPDATE resumes SET user_id = ? WHERE user_id IS NULL',
    [user.id],
  )
  console.log(`已把 ${orphans.length} 份简历归到 ${email} 名下。`)
  await pool.end()
}

main().catch(async (err) => {
  console.error('失败：', err instanceof Error ? err.message : err)
  await pool.end().catch(() => {})
  process.exit(1)
})
