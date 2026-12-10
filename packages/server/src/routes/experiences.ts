import { Router } from 'express'
import { requireAuth } from '../auth.js'
import { readExperiences, replaceExperiences, validateBank } from '../store.js'

/**
 * 经历库（事实层）：
 *   GET /api/experiences  读
 *   PUT /api/experiences  整库覆盖（尽量保留 id，见 store.ts）
 *
 * 这一层 AI 只读不改。简历里的文案可以改写，但事实原文必须留在这里。
 */
const router = Router()

router.use(requireAuth)

router.get('/', async (_req, res) => {
  res.json(await readExperiences(res.locals.userId))
})

router.put('/', async (req, res) => {
  const bank = validateBank(req.body)
  await replaceExperiences(res.locals.userId, bank)
  res.json({
    ok: true,
    counts: {
      jobs: bank.jobs.length,
      jobBullets: bank.jobs.reduce((n, j) => n + j.highlights.length, 0),
      projects: bank.projects.length,
      projectBullets: bank.projects.reduce((n, p) => n + p.highlights.length, 0),
    },
  })
})

export default router
