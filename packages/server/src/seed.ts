import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { initSchema } from './schema.js'
import { replaceResume, validateResume } from './store.js'
import { pool } from './db.js'

/**
 * 第一次跑：建库建表，然后把前端那份 resume.json 灌进数据库。
 * 可以重复跑——每次都是整份覆盖，等于把库重置成 json 里的内容。
 *
 * 用法：pnpm --filter @lowcode/resume-server db:init
 */

/** 旧数据的老家：前端包里那份 json，导入一次就不用再管了 */
const SEED_FILE = fileURLToPath(
  new URL('../../resumeTemplate/src/data/resume.json', import.meta.url),
)

async function main() {
  console.log('1/3 建库建表…')
  await initSchema()

  console.log(`2/3 读取种子数据：${SEED_FILE}`)
  const raw: unknown = JSON.parse(readFileSync(SEED_FILE, 'utf-8'))
  const data = validateResume(raw)

  console.log('3/3 写入数据库…')
  // user_id 传 null：这份数据先放在"待认领"状态，等你注册账号后用 db:adopt 认领。
  // 重复跑就重置这一份，不会越堆越多。
  await pool.execute('DELETE FROM resumes WHERE user_id IS NULL')
  const [ins] = await pool.execute(
    `INSERT INTO resumes (user_id, title, is_default) VALUES (NULL, '种子版本', 1)`,
  )
  const resumeId = Number((ins as { insertId: number }).insertId)
  await replaceResume(null, resumeId, data)

  console.log(
    `完成：技能 ${data.skills.length} 条，`
      + `实习 ${data.jobs.length} 段（要点 ${data.jobs.reduce((n, j) => n + j.highlights.length, 0)} 条），`
      + `项目 ${data.projects.length} 段（要点 ${data.projects.reduce((n, p) => n + p.highlights.length, 0)} 条）`,
  )
  await pool.end()
}

main().catch(async (err) => {
  console.error('失败：', err instanceof Error ? err.message : err)
  await pool.end().catch(() => {})
  process.exit(1)
})
