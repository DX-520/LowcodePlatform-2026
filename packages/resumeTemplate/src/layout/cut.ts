/**
 * 一页自适应的「舍」：收到可读性下限还装不下，就该建议删东西了。
 *
 * 原则：只给建议，不替用户删。
 * 每条建议都要说得出理由，所以不用黑箱打分，只用三个能解释的指标：
 * 相关度、信息密度、新鲜度。
 */

import type { ResumeData } from '../data/types'

export type CutCandidate = {
  /** 形如 job:0:2，对应 DOM 上的 data-cut */
  id: string
  kind: 'job' | 'project'
  /** 第几段经历，0 是最近的 */
  entryIndex: number
  /** 这段经历里的第几条要点 */
  bulletIndex: number
  /** 公司名或项目名 */
  label: string
  text: string
  /** 它在纸上占多少像素 */
  height: number
}

export type CutSuggestion = CutCandidate & {
  score: number
  reason: string
}

/** 英文/技术词：Vue3、egg.js、React Hooks… */
const LATIN_WORD = /[A-Za-z][A-Za-z0-9.+#/-]{1,}/g
/** 数字：5、3.5、2026 */
const NUMBER = /\d+(?:\.\d+)?/g

const latinWords = (text: string) =>
  (text.match(LATIN_WORD) ?? []).map((w) => w.toLowerCase())

/** Vue3 和 Vue 算同一个词；React 和 React18 也是 */
const normalize = (w: string) => w.replace(/\d+$/, '')

/** 词与词是否算"同一个"：完全一样，或一个是另一个的开头（至少 3 个字母） */
const sameWord = (a: string, b: string) => {
  if (a === b) return true
  if (a.length < 3 || b.length < 3) return false
  return a.startsWith(b) || b.startsWith(a)
}

/**
 * 「这个岗位要什么、我会什么」——取自求职意向和专业技能。
 * 这两处本来就是用户自己写的，用它当尺子最诚实。
 */
export const collectKeywords = (data: ResumeData): string[] => {
  const source = [
    data.jobIntention,
    ...data.skills.map((s) => `${s.label ?? ''} ${s.content}`),
    // 技术栈也是"我会什么"的一部分，不然 Cesium、Egg.js 这类词全被判成"无关"
    ...data.jobs.map((j) => j.techStack ?? ''),
    ...data.projects.map((p) => p.techStack ?? ''),
  ].join(' ')
  return Array.from(new Set(latinWords(source)))
}

const scoreOne = (c: CutCandidate, keywords: string[]) => {
  const words = latinWords(c.text)
  const keywordSet = new Set(keywords.map(normalize))
  const hits = new Set<string>()
  for (const word of words) {
    const w = normalize(word)
    for (const k of keywordSet) {
      if (sameWord(w, k)) {
        hits.add(k)
        break
      }
    }
  }
  const numbers = c.text.match(NUMBER) ?? []

  // 相关度：与岗位关键词重合的数量，3 个以上算满分
  const relevance = Math.min(1, hits.size / 3)

  // 信息密度：每 20 个字里有多少个数字或技术词
  const chars = Math.max(1, c.text.length)
  const density = Math.min(1, (numbers.length + words.length) / (chars / 20))

  // 新鲜度：最近的一段 1.0，每往前一段打八折
  const recency = Math.pow(0.8, c.entryIndex)

  const score = 0.5 * relevance + 0.3 * density + 0.2 * recency

  // 按最弱的一项给理由，别挑好听的
  const reason =
    hits.size === 0 && numbers.length === 0
      ? '没有技术词也没有数字，换成谁都写得出来'
      : hits.size === 0
        ? '与岗位/技术栈的关键词对不上'
        : numbers.length === 0
          ? '只有过程，没有结果（缺数字）'
          : recency < 0.7
            ? '属于较早的一段经历'
            : '信息密度偏低'

  return { score, reason }
}

/**
 * 贪心挑选：分数低的先删，累计省下的像素够补上缺口就停。
 * 不追求最优解——够用、可解释、用户看得懂，比算法漂亮重要。
 */
export const recommend = (
  candidates: CutCandidate[],
  keywords: string[],
  needPx: number,
): CutSuggestion[] => {
  if (needPx <= 0) return []

  const scored = candidates
    .map((c) => ({ ...c, ...scoreOne(c, keywords) }))
    .sort((a, b) => a.score - b.score || b.height - a.height)

  const picked: CutSuggestion[] = []
  let saved = 0
  for (const item of scored) {
    picked.push(item)
    saved += item.height
    if (saved >= needPx) break
  }
  return picked
}
