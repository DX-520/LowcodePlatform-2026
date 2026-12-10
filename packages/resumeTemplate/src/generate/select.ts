import type { ExperienceBank, Job, Project, ResumeData } from '../data/types'
import { latinWordsOf, scoreText } from '../layout/cut'

/**
 * 从经历库里挑条目。
 *
 * 打分复用「舍」的那套：相关度 / 信息密度 / 新鲜度。
 * 区别只是对象——「舍」给"当前简历里的要点"打分，这里给"整个经历库"打分。
 */

export type BankCandidate = {
  kind: 'job' | 'project'
  /** 在 bank.jobs / bank.projects 里的下标 */
  entryIndex: number
  bulletIndex: number
  /** 公司名或项目名 */
  entryLabel: string
  /** 经历库里的要点 id，生成后写进 source_bullet_id */
  sourceBulletId?: number
  /** 这条经历的 id */
  sourceExperienceId?: number
  text: string
  score: number
  reason: string
  hits: number
}

/** 这段岗位要什么：求职意向 + JD 原文 + 我会的技能 */
export function extractJobKeywords(
  jobIntention: string,
  jdText: string,
  resume?: ResumeData,
): string[] {
  const skills = resume
    ? [
        ...resume.skills.map((s) => `${s.label ?? ''} ${s.content}`),
        ...resume.jobs.map((j) => j.techStack ?? ''),
        ...resume.projects.map((p) => p.techStack ?? ''),
      ].join(' ')
    : ''
  const source = `${jobIntention} ${jdText} ${skills}`
  return Array.from(new Set(latinWordsOf(source)))
}

/** 把经历库摊平成一条条可打分的要点 */
export function flattenBank(bank: ExperienceBank) {
  const rows: Array<{
    kind: 'job' | 'project'
    entryIndex: number
    bulletIndex: number
    entryLabel: string
    text: string
    sourceBulletId?: number
    sourceExperienceId?: number
  }> = []

  const pushJob = (job: Job, entryIndex: number) => {
    job.highlights.forEach((h, bulletIndex) => {
      rows.push({
        kind: 'job',
        entryIndex,
        bulletIndex,
        entryLabel: job.company,
        text: h.content,
        sourceBulletId: h.id,
        sourceExperienceId: job.id,
      })
    })
  }
  const pushProject = (project: Project, entryIndex: number) => {
    project.highlights.forEach((h, bulletIndex) => {
      rows.push({
        kind: 'project',
        entryIndex,
        bulletIndex,
        entryLabel: project.name,
        text: h.content,
        sourceBulletId: h.id,
        sourceExperienceId: project.id,
      })
    })
  }

  bank.jobs.forEach(pushJob)
  bank.projects.forEach(pushProject)
  return rows
}

/** 打分并按分数从高到低排 */
export function rankCandidates(
  bank: ExperienceBank,
  keywords: string[],
): BankCandidate[] {
  const rows = flattenBank(bank)

  return rows
    .map((row) => {
      // 新鲜度：经历库里越靠前越新（库是按最近在前排的），第 0 段算 1.0
      const order = row.kind === 'job' ? row.entryIndex : bank.jobs.length + row.entryIndex
      const recency = Math.pow(0.8, Math.max(0, order))
      const s = scoreText(row.text, keywords, recency)
      return { ...row, ...s }
    })
    .sort((a, b) => b.score - a.score)
}

/**
 * 取前 N 条，但限制同一段经历最多占多少条——
 * 不然一段经历的分都高，整份简历就只剩一段。
 */
export function pickTop(
  ranked: BankCandidate[],
  maxBullets: number,
  perEntryLimit = 4,
): BankCandidate[] {
  const picked: BankCandidate[] = []
  const perEntry = new Map<string, number>()

  for (const item of ranked) {
    if (picked.length >= maxBullets) break
    const key = `${item.kind}:${item.entryIndex}`
    const used = perEntry.get(key) ?? 0
    if (used >= perEntryLimit) continue
    perEntry.set(key, used + 1)
    picked.push(item)
  }
  return picked
}
