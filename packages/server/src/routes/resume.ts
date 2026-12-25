import { Router } from 'express'
import { requireAuth } from '../auth.js'
import {
  createResume,
  deleteResume,
  findDefaultResumeId,
  listResumes,
  readResume,
  replaceResume,
  setDefaultResume,
  validateResume,
} from '../store.js'

/**
 * 简历接口。2026-12-08 起一人可以有多份（每个岗位一份）：
 *
 *   GET    /api/resumes            版本列表
 *   POST   /api/resumes            新建 / 复制一份
 *   GET    /api/resumes/:id        读一份
 *   PUT    /api/resumes/:id        整份覆盖
 *   DELETE /api/resumes/:id        删除
 *   PUT    /api/resumes/:id/default 设为默认
 *   GET    /api/resume             兼容老前端：读默认版本
 *
 * 全部要登录。游客模式不落库，内容只在浏览器里。
 */
export const resumesRouter = Router()

resumesRouter.use(requireAuth)

/** 路径里的 id 必须是正整数；乱填的直接当"没有这份简历" */
const parseId = (raw: unknown): number | null => {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

resumesRouter.get('/', async (_req, res) => {
  res.json({ items: await listResumes(res.locals.userId) })
})

resumesRouter.post('/', async (req, res) => {
  const body = (req.body ?? {}) as { title?: unknown; copyFromId?: unknown }
  const rawTitle =
    typeof body.title === 'string' ? body.title.trim().slice(0, 100) : ''
  const title = rawTitle || undefined
  const copyFromId =
    typeof body.copyFromId === 'number' && Number.isInteger(body.copyFromId) && body.copyFromId > 0
      ? body.copyFromId
      : undefined

  const id = await createResume(res.locals.userId, { title, copyFromId })
  const data = await readResume(res.locals.userId, id)
  res.status(201).json(data)
})

resumesRouter.get('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  const data = id === null ? null : await readResume(res.locals.userId, id)
  if (!data) {
    res.status(404).json({ error: '没有这份简历', code: 'NO_RESUME' })
    return
  }
  res.json(data)
})

resumesRouter.put('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) {
    res.status(404).json({ error: '没有这份简历' })
    return
  }
  const data = validateResume(req.body)
  await replaceResume(res.locals.userId, id, data)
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

resumesRouter.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) {
    res.status(404).json({ error: '没有这份简历' })
    return
  }
  await deleteResume(res.locals.userId, id)
  res.json({ ok: true })
})

resumesRouter.put('/:id/default', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) {
    res.status(404).json({ error: '没有这份简历' })
    return
  }
  await setDefaultResume(res.locals.userId, id)
  res.json({ ok: true })
})

/** 兼容旧前端：读默认版本 */
export const resumeRouter = Router()

resumeRouter.get('/', requireAuth, async (_req, res) => {
  const id = await findDefaultResumeId(res.locals.userId)
  if (id === null) {
    res.status(404).json({ error: '还没有简历', code: 'NO_RESUME' })
    return
  }
  const data = await readResume(res.locals.userId, id)
  if (!data) {
    res.status(404).json({ error: '还没有简历', code: 'NO_RESUME' })
    return
  }
  res.json(data)
})
