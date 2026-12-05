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

const RULES: Array<{ kind: FactKind; re: RegExp }> = [
  { kind: '日期', re: /\b\d{4}[.\-/年]\d{1,2}(?:[.\-/月]\d{1,2})?日?/g },
  { kind: '数量', re: /\d+(?:\.\d+)?\s*(?:人|个|天|周|月|年|倍|万|亿|次|项|条)/g },
  { kind: '数字', re: /\b\d+(?:\.\d+)?\s*[%％]?/g },
  {
    kind: '机构',
    re: /[一-龥A-Za-z0-9]{2,16}(?:有限公司|有限责任公司|科技有限公司|公司|大学|学院|集团|研究院|研究所|中心|团队|部门)/g,
  },
]

function normalize(kind: FactKind, raw: string): string {
  let s = raw.trim()
  if (kind === '日期') {
    s = s.replace(/[年月]/g, '.').replace(/日/g, '').replace(/\.0+(\d)/g, '.$1')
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

  for (const { kind, re } of RULES) {
    for (const m of text.matchAll(re)) add(kind, m[0])
  }

  for (const term of TECH_TERMS) {
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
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
