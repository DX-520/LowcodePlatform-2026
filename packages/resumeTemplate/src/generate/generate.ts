import { checkFacts } from '../ai/factCheck'
import { rewriteOne } from '../ai/rewrite'
import type { ExperienceBank, Highlight, Job, Project, ResumeData } from '../data/types'
import { SECTION_KEYS } from '../data/sections'
import { extractJobKeywords, pickTop, rankCandidates } from './select'
import type { BankCandidate } from './select'

/**
 * 「一材多岗」的生成流水线：
 *
 *   岗位 + JD → 抽关键词 → 给经历库每条要点打分 → 取前 N 条
 *   → 逐条改写（过事实校验才采用）→ 组装成一份 ResumeData
 *
 * 事实校验不通过时**保留原文**，并在那条上标记 factPassed=false。
 * 宁可少润色，也不能编。
 */

export type GeneratedPick = {
  candidate: BankCandidate
  originalText: string
  finalText: string
  mode: 'demo' | 'model'
  passed: boolean
  changed: boolean
  error?: string
}

export type GenerateOutcome = {
  data: ResumeData
  picks: GeneratedPick[]
  keywords: string[]
}

type Options = {
  /** 当前简历：沿用它的个人信息、教育、技能 */
  resume: ResumeData
  bank: ExperienceBank
  jobIntention: string
  jdText: string
  apiKey?: string
  /** 最多选几条要点，默认 9 */
  maxBullets?: number
  onProgress?: (done: number, total: number) => void
}

/** 并发跑 async 任务，避免一次并发 10 个请求把接口打限流 */
async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      out[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return out
}

export async function generateForJob(options: Options): Promise<GenerateOutcome> {
  const {
    resume,
    bank,
    jobIntention,
    jdText,
    apiKey,
    maxBullets = 9,
    onProgress,
  } = options

  const keywords = extractJobKeywords(jobIntention, jdText, resume)
  const ranked = rankCandidates(bank, keywords)
  const picked = pickTop(ranked, maxBullets)

  let done = 0
  const picks = await mapPool(picked, 3, async (candidate) => {
    const originalText = candidate.text
    const result = await rewriteOne(originalText, apiKey, jobIntention)
    const candidateText = result.text.trim()
    const check = checkFacts(originalText, candidateText)
    // 事实多出来了（或模型返回空）就不采用，保留原文
    const passed = check.passed && candidateText.length > 0
    const finalText = passed ? candidateText : originalText
    done += 1
    onProgress?.(done, picked.length)
    return {
      candidate,
      originalText,
      finalText,
      mode: result.mode,
      passed,
      changed: finalText !== originalText,
      ...(result.error ? { error: result.error } : {}),
    }
  })

  const byEntry = new Map<string, GeneratedPick[]>()
  for (const pick of picks) {
    const key = `${pick.candidate.kind}:${pick.candidate.entryIndex}`
    const list = byEntry.get(key) ?? []
    list.push(pick)
    byEntry.set(key, list)
  }

  const toHighlight = (pick: GeneratedPick): Highlight => {
    const entry =
      pick.candidate.kind === 'job'
        ? bank.jobs[pick.candidate.entryIndex]
        : bank.projects[pick.candidate.entryIndex]
    const label = entry?.highlights[pick.candidate.bulletIndex]?.label ?? ''
    return {
      label,
      content: pick.finalText,
      ...(pick.candidate.sourceBulletId !== undefined
        ? { sourceBulletId: pick.candidate.sourceBulletId }
        : {}),
      rewriteMode: pick.mode,
      factPassed: pick.passed,
    }
  }

  const jobs: Job[] = []
  bank.jobs.forEach((job, i) => {
    const entryPicks = byEntry.get(`job:${i}`)
    if (!entryPicks?.length) return
    jobs.push({
      ...job,
      ...(job.id !== undefined ? { sourceExperienceId: job.id } : {}),
      highlights: entryPicks.map(toHighlight),
    })
  })

  const projects: Project[] = []
  bank.projects.forEach((project, i) => {
    const entryPicks = byEntry.get(`project:${i}`)
    if (!entryPicks?.length) return
    projects.push({
      ...project,
      ...(project.id !== undefined ? { sourceExperienceId: project.id } : {}),
      highlights: entryPicks.map(toHighlight),
    })
  })

  // 生成出来的这份只启用"真有内容"的模块：原本一个模块都没加的空白版本，
  // 不能因为 sections 还是空数组，把刚生成的实习/项目藏起来
  const nextSections = SECTION_KEYS.filter((k) =>
    k === 'skills' ? resume.skills.length > 0 : k === 'jobs' ? jobs.length > 0 : projects.length > 0,
  )

  return {
    data: {
      ...resume,
      jobIntention,
      jdText,
      jobs,
      projects,
      sections: nextSections,
    },
    picks,
    keywords,
  }
}
