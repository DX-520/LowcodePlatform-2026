// 事实约束：从文本里抽出「硬事实」，改写结果不允许出现原文没有的。
// 规则层负责确定性拦截（数字、日期、机构、技术名词、数量），
// 模型层只做润色，不负责判事实。

export type FactKind = '数字' | '日期' | '机构' | '技术名词' | '数量'

export type FactViolation = {
  kind: FactKind
  value: string
}

export type FactCheckResult = {
  passed: boolean
  violations: FactViolation[]
  totalFacts: number
  violationRate: number
}

const TECH_TERMS = [
  'HTML', 'CSS', 'JavaScript', 'TypeScript', 'Vue', 'Vue3', 'Vue2', 'React',
  'React Hooks', 'Node.js', 'MySQL', 'Git', 'GitHub', 'Vite', 'Zustand',
  'Pinia', 'Element-Plus', 'Ant Design', 'Cesium', 'Egg.js', 'ECharts',
  'WebSocket', 'dnd-kit', 'pnpm', 'npm', 'RESTful API', 'AI',
]

/** 日期单独抽，先从正文里遮掉再跑其它规则——否则 2026.06 会被数字规则当小数 */
const DATE_RE = /\b\d{4}[.\-/年]\d{1,2}(?:[.\-/月]\d{1,2})?日?/g

const RULES: Array<{ kind: FactKind; re: RegExp }> = [
  { kind: '数量', re: /\d+(?:\.\d+)?\s*(?:人|个|天|周|月|年|倍|万|亿|次|项|条)/g },
  { kind: '数字', re: /\b\d+(?:\.\d+)?\s*[%％]?/g },
  {
    kind: '机构',
    re: /[一-龥A-Za-z0-9]{2,16}(?:有限公司|有限责任公司|科技有限公司|公司|大学|学院|集团|研究院|研究所|中心|团队|部门)/g,
  },
]

function normalize(kind: FactKind, raw: string): string {
  let s = raw.trim()
  if (kind === '数字' || kind === '数量') {
    // "3 人" 和 "3人"、"30 %" 和 "30%" 是同一个事实
    s = s.replace(/\s+/g, '')
  }
  if (kind === '日期') {
    // 2026.06 / 2026-6 / 2026年6月 / 2026/06/15 都归一成同一种写法；
    // 原来只把年月换成点，2026年6月会留下结尾的点、2026-06 又不转换，
    // 同一天换种写法就被误判成"新增日期"
    s = s
      .replace(/\s+/g, '')
      .split(/[年月日.\-/]/)
      .filter(Boolean)
      .map((part) => String(Number(part)))
      .join('.')
  }
  if (kind === '技术名词') return s.toLowerCase()
  return s
}

export function extractFacts(text: string): Map<FactKind, Set<string>> {
  const result = new Map<FactKind, Set<string>>()
  const add = (kind: FactKind, value: string) => {
    if (!result.has(kind)) result.set(kind, new Set())
    result.get(kind)!.add(normalize(kind, value))
  }

  // 日期先抽并遮住，避免同一串日期再被数字/数量规则拆成几段
  const dates = text.match(DATE_RE) ?? []
  for (const d of dates) add('日期', d)
  const maskedText = text.replace(DATE_RE, ' ')

  for (const { kind, re } of RULES) {
    const fresh = new RegExp(re.source, re.flags)
    for (const m of maskedText.matchAll(fresh)) add(kind, m[0])
  }

  for (const term of TECH_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // 前后不能紧挨着英文字母/数字：AI 不该匹配到 email 里的 "ai"，
    // Vue 也不该匹配到 Vue3 里的前缀（Vue3 自己是一条）
    const re = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
    for (const m of text.matchAll(re)) add('技术名词', m[0])
  }

  return result
}

/**
 * 只允许"少说"和"换个说法"，不允许"多说"。
 * 改写里出现原文没有的数字/日期/机构/技术名词，就算违规。
 */
export function checkFacts(
  original: string,
  rewritten: string,
): FactCheckResult {
  const base = extractFacts(original)
  const out = extractFacts(rewritten)
  const violations: FactViolation[] = []

  for (const [kind, values] of out) {
    for (const value of values) {
      if (!base.get(kind)?.has(value)) violations.push({ kind, value })
    }
  }

  let totalFacts = 0
  for (const values of out.values()) totalFacts += values.size

  // 同一个事实可能被多条规则抓到（如「3人」同时命中数量和数字），去掉重复报错
  const values = violations.map((v) => v.value)
  const deduped = violations.filter(
    (v) =>
      v.kind !== '数字' ||
      !values.some((other) => other !== v.value && other.includes(v.value)),
  )

  return {
    passed: deduped.length === 0,
    violations: deduped,
    totalFacts,
    violationRate: totalFacts ? deduped.length / totalFacts : 0,
  }
}
