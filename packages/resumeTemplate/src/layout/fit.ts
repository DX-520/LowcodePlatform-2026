/**
 * 一页自适应的「收」：内容装不下时，按档位一点点收紧排版。
 *
 * 为什么分档，而不是算一个连续的比例：
 * 1. 稳定——同一份内容永远落在同一档，不会多打一个字就整页重排；
 * 2. 可解释——能说"我用了第 3 档"，不是一个神秘系数；
 * 3. 可测量——实验里要的"平均缩放比、最小字号"，就是档号。
 *
 * 收的顺序：先动最不显眼的（段距），再动行距，最后才动字号。
 * 到底就停，绝不低于可读性下限。
 */

export type Typography = {
  /** 正文字号，px */
  fontSize: number
  /** 行距倍数 */
  lineHeight: number
  /** 段距：段落之间、小节标题上下间距的基准，px */
  gap: number
}

/** 可读性下限：9 磅 = 12px，再小就打不清了 */
export const READABILITY_FLOOR = {
  fontSize: 12,
  lineHeight: 1.2,
  gap: 2,
} as const

/**
 * 从松到紧。第 0 档是"正常样子"，最后一档是下限。
 * 档与档之间刻意做得小一点：收得越细，压完之后留下的空白越少，
 * 不会出现"明明只超一行，却空出小半页"的观感。
 */
export const LEVELS: Typography[] = [
  { fontSize: 14, lineHeight: 1.35, gap: 4 }, // 正常
  { fontSize: 14, lineHeight: 1.35, gap: 3 }, // 只收段距
  { fontSize: 14, lineHeight: 1.3, gap: 3 }, // 再收行距
  { fontSize: 13.5, lineHeight: 1.28, gap: 3 },
  { fontSize: 13, lineHeight: 1.25, gap: 2.5 },
  { fontSize: 12.5, lineHeight: 1.22, gap: 2 },
  { fontSize: 12, lineHeight: 1.2, gap: 2 }, // 可读性下限
]

export const MAX_LEVEL = LEVELS.length - 1

/** 给界面看的一句话说明 */
export const describeLevel = (level: number) => {
  const typo = LEVELS[level]
  return `第 ${level} 档 · 字号 ${typo.fontSize} · 行距 ${typo.lineHeight} · 段距 ${typo.gap}px`
}
