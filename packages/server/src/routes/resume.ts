import { Router } from 'express'
import { requireAuth } from '../auth.js'
import { readResume, replaceResume, validateResume } from '../store.js'

/**
 * 简历接口，每个用户一份：
 *   GET  /api/resume  读自己的
 *   PUT  /api/resume  整份覆盖自己的
 *
 * 两个接口都要登录。游客模式的数据根本不会走到这里——
 * 游客的内容只放在浏览器里，这也符合"未登录不落库"的产品约定。
 * 没有 DELETE：简历是拿来用的，不是拿来删的。
 */
const router = Router()

router.get('/', requireAuth, async (_req, res) => {
  const data = await readResume(res.locals.userId)
  if (!data) {
    // 新注册的用户还没有简历，前端据此渲染一张空白简历
    res.status(404).json({ error: '还没有简历', code: 'NO_RESUME' })
    return
  }
  res.json(data)
})

router.put('/', requireAuth, async (req, res) => {
  // validateResume 校验不过会抛 BadRequestError，由 index.ts 的错误出口转成 400
  const data = validateResume(req.body)
  await replaceResume(res.locals.userId, data)
  res.json({
    ok: true,
    counts: {
      skills: data.skills.length,
      jobs: data.jobs.length,
      jobHighlights: data.jobs.reduce((n, j) => n + j.highlights.length, 0),
      projects: data.projects.length,
      projectHighlights: data.projects.reduce((n, p) => n + p.highlights.length, 0),
    },
  })
})

export default router
