import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { ResumeData } from '../data/types'
import { PAGE_CONTENT_HEIGHT } from '../constants'
import { LEVELS, MAX_LEVEL } from './fit'
import type { Typography } from './fit'
import { collectKeywords, recommend } from './cut'
import type { CutCandidate, CutSuggestion } from './cut'

/**
 * 排版引擎的调度器。
 *
 * 它把三件事串起来：
 *   量（内容多高）→ 收（还装不下就升一档）→ 舍（到下限还装不下就给删减建议）
 *
 * 全部在 useLayoutEffect 里完成，浏览器绘制之前就定好，屏幕上看不到中间过程。
 * 测量一律用 offsetHeight（布局尺寸），不用 getBoundingClientRect（会被缩放污染）。
 */

export type Measured = {
  /** 内容真实高度，CSS 像素 */
  height: number
  /** 一行多高，用来把像素换算成"约几行" */
  lineHeight: number
}

export type FitEngine = {
  measured: Measured
  level: number
  typo: Typography
  remain: number
  overflow: number
  overflowLines: number
  atFloor: boolean
  suggestions: CutSuggestion[]
  cut: (s: CutSuggestion) => void
}

export function useFitEngine(
  data: ResumeData,
  onChange: (next: ResumeData) => void,
  contentRef: RefObject<HTMLDivElement | null>,
): FitEngine {
  const [measured, setMeasured] = useState<Measured>({ height: 0, lineHeight: 21 })
  const [level, setLevel] = useState(0)
  const lastDataRef = useRef(data)

  const typo = LEVELS[level]

  // ---------- 1. 量 + 2. 收 ----------
  useLayoutEffect(() => {
    // 数据变了：回到最松的一档重新找（删了字要能自己松回去）
    if (lastDataRef.current !== data) {
      lastDataRef.current = data
      if (level !== 0) {
        setLevel(0)
        return
      }
    }

    const el = contentRef.current
    if (!el) return

    const height = el.offsetHeight
    const first = el.firstElementChild as HTMLElement | null
    // 一行有多高：拿正文的 computed line-height（normal 的话退回 21px）
    const lh = first ? parseFloat(getComputedStyle(first).lineHeight) : NaN
    const lineHeight = Number.isFinite(lh) && lh > 0 ? lh : 21

    setMeasured((prev) =>
      prev.height === height && prev.lineHeight === lineHeight
        ? prev
        : { height, lineHeight },
    )

    // 还装不下就升一档，下一轮渲染再量
    if (height > PAGE_CONTENT_HEIGHT && level < MAX_LEVEL) {
      setLevel(level + 1)
    }
  })

  // 中文字体加载完高度会变，补量一次（触发一轮重渲染即可）
  useEffect(() => {
    document.fonts?.ready.then(() => setMeasured((prev) => ({ ...prev })))
  }, [])

  const remain = PAGE_CONTENT_HEIGHT - measured.height
  const overflow = Math.max(0, -remain)
  const overflowLines = Math.max(1, Math.round(overflow / measured.lineHeight))
  /** 已经收到可读性下限了，还装不下 */
  const atFloor = level === MAX_LEVEL && remain < 0

  // ---------- 3. 舍 ----------
  const [suggestions, setSuggestions] = useState<CutSuggestion[]>([])

  useLayoutEffect(() => {
    if (!atFloor) {
      setSuggestions((prev) => (prev.length ? [] : prev))
      return
    }

    const root = contentRef.current
    if (!root) return

    // 每条要点在纸上占多高，这里直接量
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-cut]'))
    const candidates: CutCandidate[] = nodes.map((el) => {
      const id = el.dataset.cut ?? ''
      const [kind, entryRaw, bulletRaw] = id.split(':')
      const entryIndex = Number(entryRaw)
      const bulletIndex = Number(bulletRaw)
      const isJob = kind === 'job'
      const entry = isJob ? data.jobs[entryIndex] : data.projects[entryIndex]
      const bullet = entry?.highlights[bulletIndex]
      const label = isJob
        ? data.jobs[entryIndex]?.company
        : data.projects[entryIndex]?.name

      return {
        id,
        kind: isJob ? 'job' : 'project',
        entryIndex,
        bulletIndex,
        label: label ?? '',
        text: bullet?.content ?? el.textContent ?? '',
        height: el.offsetHeight,
      }
    })

    const next = recommend(candidates, collectKeywords(data), overflow)
    // 算出来的结果没变就别 setState，否则会无限重渲染
    setSuggestions((prev) =>
      prev.length === next.length &&
      prev.every((p, i) => p.id === next[i].id && p.height === next[i].height)
        ? prev
        : next,
    )
  })

  /** 按建议删掉一条要点，其余内容一个字不动 */
  const cut = (s: CutSuggestion) => {
    if (s.kind === 'job') {
      onChange({
        ...data,
        jobs: data.jobs.map((job, i) =>
          i === s.entryIndex
            ? {
                ...job,
                highlights: job.highlights.filter((_, k) => k !== s.bulletIndex),
              }
            : job,
        ),
      })
    } else {
      onChange({
        ...data,
        projects: data.projects.map((p, i) =>
          i === s.entryIndex
            ? {
                ...p,
                highlights: p.highlights.filter((_, k) => k !== s.bulletIndex),
              }
            : p,
        ),
      })
    }
  }

  return {
    measured,
    level,
    typo,
    remain,
    overflow,
    overflowLines,
    atFloor,
    suggestions,
    cut,
  }
}
