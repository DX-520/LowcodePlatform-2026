import type { Extra, Highlight, Job, Project, Skill } from '../data/types'

/**
 * 旧简历「本地规则识别」：不联网、不调模型，纯靠文本规则把一段简历文本
 * 拆成 ResumeData 需要的结构。
 *
 * 它是兜底，也是模型识别的校验底座：
 * - 没配 DeepSeek Key 时，全靠它；
 * - 配了 Key、但模型调用失败时，退回它；
 * - 模型漏掉的字段，用它的结果补齐（只补空，不覆盖模型）。
 *
 * 设计原则：宁可少认、不要乱认。认不出来的板块写进 warnings 交给用户看，
 * 不往技能/项目里硬塞。
 */

export type ParsedResume = {
  name: string
  jobIntention: string
  phone: string
  email: string
  education: { school: string; major: string; graduation: string }
  extras: Extra[]
  skills: Skill[]
  jobs: Job[]
  projects: Project[]
}

export type RuleSectionKey =
  | 'basic'
  | 'intention'
  | 'education'
  | 'skills'
  | 'jobs'
  | 'projects'
  | 'other'

export type RuleParseOutput = {
  data: ParsedResume
  /** 需要用户留意的问题：没认出来的字段、被跳过的板块 */
  warnings: string[]
  /** 原文里有、但简历模型没有对应栏目的板块名（如「自我评价」） */
  skippedSections: string[]
}

export const emptyParsedResume = (): ParsedResume => ({
  name: '',
  jobIntention: '',
  phone: '',
  email: '',
  education: { school: '', major: '', graduation: '' },
  extras: [],
  skills: [],
  jobs: [],
  projects: [],
})

/** 统一换行、全角空格、零宽字符，去掉 Markdown 加粗记号 */
export const normalizeResumeText = (raw: string): string =>
  raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\u3000]/g, ' ')
    .replace(/[\u200b-\u200f\u2028\u2029\ufeff]/g, '')
    .replace(/\*\*/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

/* ------------------------------------------------------------------ */
/* 板块标题                                                            */
/* ------------------------------------------------------------------ */

const SECTION_ALIASES: Array<{ key: RuleSectionKey; names: string[] }> = [
  {
    key: 'basic',
    names: ['基本信息', '个人信息', '个人资料', '基本资料', '联系方式', '联系信息', '个人简历', '简历信息'],
  },
  {
    key: 'intention',
    names: ['求职意向', '求职目标', '应聘岗位', '应聘职位', '意向岗位', '意向职位', '目标岗位', '期望职位', '期望岗位', '职业意向', '求职方向'],
  },
  {
    key: 'education',
    names: ['教育背景', '教育经历', '学历背景', '教育信息', '学习经历', '教育情况', 'education'],
  },
  {
    key: 'skills',
    names: ['专业技能', '技能特长', '技能清单', '个人技能', '技术栈', '专业能力', '技术能力', '职业技能', '核心技能', '工作技能', '技能', 'skills', 'technical skills', 'professional skills'],
  },
  {
    key: 'jobs',
    names: ['实习经历', '工作经历', '工作经验', '实习经验', '工作履历', '职业经历', '兼职经历', '兼职经验', '工作及实习经历', '实习及工作经历', '工作/实习经历', '实习/工作经历', '实习与工作经历', 'internship', 'internship experience', 'work experience', 'experience'],
  },
  {
    key: 'projects',
    names: ['项目经历', '项目经验', '项目实践', '项目作品', '项目经验与作品', 'projects', 'project experience'],
  },
  {
    key: 'other',
    names: [
      '校园经历', '在校经历', '社团经历', '社会实践', '实践经历', '研究经历', '科研经历', '荣誉奖项', '获奖经历', '获奖情况', '所获荣誉', '荣誉奖励', '荣誉证书', '证书', '证书资质', '技能证书', '奖项荣誉', '自我评价', '个人评价', '自我介绍', '个人总结', '个人优势', '优势亮点', '兴趣爱好', '语言能力', '语言', '培训经历', '发表论文', '论文专利',
    ],
  },
]

const stripHeadingDecor = (line: string): string =>
  line
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[\s■□◆◇●○▪▫▸▹★☆※✦✧❖➤➢·•\-—=*>|｜“”"'‘’]+/, '')
    // OCR 会把上一段的行尾标点带到标题前面（「, 项目经历」「。项目经历」）
    .replace(/^[,，、。;；~_\s]+/, '')
    .replace(/^[（(]?\s*[一二三四五六七八九十]{1,3}\s*[)）]?\s*[、.．:：]\s*/, '')
    .replace(/^[（(]?\s*\d{1,2}\s*[)）]?\s*[、.．:：]\s*/, '')
    .replace(/[【\[「『《]([^】\]」』》]+)[】\]」』》]/g, '$1')
    .replace(/[\s:：\-—=*|｜“”"'‘’]+$/, '')
    .trim()

const ENGLISH_TAIL = /^[\sA-Za-z&/]*$/

export const detectHeading = (line: string): { key: RuleSectionKey; label: string } | null => {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 28) return null
  const s = stripHeadingDecor(trimmed)
  if (!s) return null
  // 行内带冒号的是字段（"技能：xxx"），不是板块标题
  if (/[:：]/.test(s)) return null
  const lower = s.toLowerCase()
  for (const group of SECTION_ALIASES) {
    for (const alias of group.names) {
      if (lower === alias) return { key: group.key, label: s }
      // "教育背景 EDUCATION" / "教育背景 / Education"
      if (
        lower.startsWith(alias) &&
        s.length <= alias.length + 18 &&
        ENGLISH_TAIL.test(s.slice(alias.length))
      ) {
        return { key: group.key, label: s }
      }
    }
  }
  return null
}

type RawSection = { key: RuleSectionKey; label: string; lines: string[] }

/**
 * OCR 有时把栏目标题条和紧跟的下一行并成一行："专业技能一熟练掌握HTML, CSS…"。
 * 行首是板块名、后面紧跟分隔符（横线 / 圆点 / 竖线 / 连字符，不含冒号）时，
 * 拆成「标题 + 第一行正文」。
 */
const matchHeadingPrefix = (line: string): { heading: { key: RuleSectionKey; label: string }; rest: string } | null => {
  for (const group of SECTION_ALIASES) {
    for (const alias of group.names) {
      if (alias.length < 3 || line.length <= alias.length) continue
      if (!line.startsWith(alias)) continue
      const m = line.slice(alias.length).match(/^[\s—\-–·|｜、,，.。一]+(\S.*)$/)
      if (m) return { heading: { key: group.key, label: alias }, rest: m[1].trim() }
    }
  }
  return null
}

const splitSections = (text: string): { header: string[]; sections: RawSection[] } => {
  const header: string[] = []
  const sections: RawSection[] = []
  let current: RawSection | null = null
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    const heading = detectHeading(line)
    if (heading) {
      current = { key: heading.key, label: heading.label, lines: [] }
      sections.push(current)
      continue
    }
    const prefixed = matchHeadingPrefix(line)
    if (prefixed) {
      current = { key: prefixed.heading.key, label: prefixed.heading.label, lines: [prefixed.rest] }
      sections.push(current)
      continue
    }
    if (current) current.lines.push(line)
    else header.push(line)
  }
  return { header, sections }
}

/* ------------------------------------------------------------------ */
/* 联系方式与字段对                                                    */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/
const MOBILE_RE = /(?:\+?86[\s-]?)?(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/
const LANDLINE_RE = /(?<!\d)(0\d{2,3}[\s-]?\d{7,8})(?!\d)/

const normalizePhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 13 && digits.startsWith('86')) return digits.slice(2)
  return digits
}

const findPhone = (text: string): string => {
  const mobile = text.match(MOBILE_RE)
  if (mobile) return normalizePhone(mobile[0])
  const landline = text.match(LANDLINE_RE)
  if (landline) return normalizePhone(landline[0])
  return ''
}

type Pair = { label: string; value: string }

/**
 * 从一行里拆出所有「标签：值」对。
 * 支持一行多对："姓名：张三  电话：13800000000  邮箱：a@b.com"
 * 冒号后面紧跟 // 的不算（那是 https:// 里的冒号）。
 */
const extractPairs = (lines: string[]): Pair[] => {
  const pairs: Pair[] = []
  const re = /([\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z0-9 ()（）/+.]{0,11})\s*[:：](?!\/\/)/g
  for (const line of lines) {
    if (!line) continue
    const matches = [...line.matchAll(re)]
    if (matches.length === 0) continue
    matches.forEach((m, i) => {
      const label = m[1].trim()
      const start = (m.index ?? 0) + m[0].length
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? line.length) : line.length
      const value = line
        .slice(start, end)
        .replace(/^[\s|｜,，;；/·•]+/, '')
        .replace(/[\s|｜,，;；/·•]+$/, '')
        .trim()
      if (label && value) pairs.push({ label, value })
    })
  }
  return pairs
}

const JOB_INTENTION_LABELS = /^(求职意向|求职目标|应聘岗位|应聘职位|意向岗位|意向职位|目标岗位|期望职位|期望岗位|期望工作|职业意向|求职方向|应聘|意向)$/

/** "教育背景：江西农业大学 · 软件工程 · 2027届毕业生" 这种写在一行里的教育信息 */
const EDUCATION_LABEL_RE = /^(教育背景|教育经历|学历背景|教育信息|学习经历|教育情况|education)$/i

const isEducationLabel = (label: string): boolean => EDUCATION_LABEL_RE.test(label.replace(/\s+/g, ''))

const mapKnownPair = (pair: Pair): 'name' | 'jobIntention' | 'phone' | 'email' | 'school' | 'major' | 'graduation' | null => {
  const key = pair.label.replace(/\s+/g, '').toLowerCase()
  if (key === '姓名' || key === '名字' || key === 'name') return 'name'
  if (JOB_INTENTION_LABELS.test(key)) return 'jobIntention'
  if (['电话', '手机', '手机号', '电话号码', '联系电话', '联系方式', 'tel', 'phone', 'mobile'].includes(key)) return 'phone'
  if (['邮箱', '电子邮箱', '邮件', '电子邮件', 'email', 'e-mail', 'mail'].includes(key)) return 'email'
  if (['学校', '毕业院校', '就读院校', '院校', '毕业学校'].includes(key)) return 'school'
  if (key === '专业' || key === '所学专业') return 'major'
  if (['毕业时间', '毕业年份', '毕业日期'].includes(key)) return 'graduation'
  return null
}

/* ------------------------------------------------------------------ */
/* 姓名 / 求职意向 / 教育背景                                          */
/* ------------------------------------------------------------------ */

const NAME_STOPWORDS = new Set([
  '个人简历', '求职简历', '应聘简历', '简历', '个人资料', '基本信息', '个人信息', '联系方式',
  '求职意向', '教育背景', '专业技能', '实习经历', '项目经历', '工作经历', '自我评价', '个人优势',
  '软件工程', '计算机科学', '计算机', '前端开发', '后端开发', '全栈开发', '数据分析',
  '男', '女', '未婚', '已婚', '群众', '党员', '共青团员', '预备党员', '中共党员',
])

const CN_NAME_RE = /^[\u4e00-\u9fa5·]{2,4}$/
const CN_NAME_WITH_DOT_RE = /^[\u4e00-\u9fa5]+(?:·[\u4e00-\u9fa5]+){1,2}$/
const EN_NAME_RE = /^[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){1,2}$/

const looksLikeName = (token: string): boolean => {
  const t = token.trim().replace(/^[（(【\[]+|[）)】\]]+$/g, '')
  if (!t || t.length > 20) return false
  if (NAME_STOPWORDS.has(t)) return false
  if (/[\d@]/.test(t)) return false
  if (CN_NAME_RE.test(t) || CN_NAME_WITH_DOT_RE.test(t)) return true
  return EN_NAME_RE.test(t)
}

const cleanValue = (v: string): string => v.replace(/\s+/g, ' ').trim()

const findName = (header: string[], pairs: Pair[]): string => {
  const labeled = pairs.find((p) => mapKnownPair(p) === 'name')
  if (labeled) {
    const v = cleanValue(labeled.value).split(/\s+/)[0] ?? ''
    if (v) return v
  }
  let seen = 0
  for (const line of header) {
    if (!line) continue
    seen += 1
    if (seen > 6) break
    const stripped = line.replace(new RegExp(EMAIL_RE.source, 'g'), ' ').replace(new RegExp(MOBILE_RE.source, 'g'), ' ').trim()
    if (!stripped) continue
    const tokens = stripped.split(/[\s|｜/／、,，;；—–]+/).filter(Boolean)
    for (const token of tokens) {
      if (looksLikeName(token)) return token.trim()
    }
  }
  return ''
}

const ROLE_KEYWORD_RE = /(实习生|工程师|开发者|开发|设计师|经理|主管|助理|专员|运营|产品|测试|算法|架构师|研究员|负责人|前端|后端|全栈|客户端|数据分析|运维|讲师|教师|顾问|总监|组长|队长|干事|部长|主席|intern|engineer|developer|designer|manager|analyst|scientist)/i

/** OCR 有时会在中文值的尾巴上粘一两个拉丁字母 / 符号（"前端开发实习生wy"），去掉 */
const stripTrailingJunk = (v: string): string =>
  v.replace(/([\u4e00-\u9fff）)】」』])\s*[A-Za-z]{1,3}$/, '$1').trim()

const findJobIntention = (header: string[], intentionLines: string[], pairs: Pair[]): string => {
  const labeled = pairs.find((p) => mapKnownPair(p) === 'jobIntention')
  if (labeled) return stripTrailingJunk(cleanValue(labeled.value))
  for (const line of intentionLines) {
    if (!line) continue
    const v = cleanValue(line.replace(/^(求职意向|应聘岗位|目标岗位|意向岗位)\s*[:：]?\s*/, ''))
    if (v) return v
  }
  // 没有明确标签时，在头部找带岗位关键词的短片段（例如 "张三 | 前端开发工程师"）
  for (const line of header.slice(0, 6)) {
    if (!line) continue
    const tokens = line.split(/[\s|｜/／,，;；]+/).filter(Boolean)
    for (const token of tokens) {
      if (ROLE_KEYWORD_RE.test(token) && token.length <= 20 && !looksLikeName(token)) return token
    }
  }
  return ''
}

const SCHOOL_RE = /([\u4e00-\u9fa5]{2,14}(?:大学|学院|学校))|([A-Z][A-Za-z.&'-]*(?:\s+[A-Z][A-Za-z.&'-]*){0,4}\s+(?:University|College|Institute|School))/
const DEGREE_RE = /^(本科|硕士|研究生|博士|大专|专科|学士|高中|中专|MBA)$/
// 时间写法：2026.06 / 2026.6 / 2026-06 / 2026/06 / 2026年6月 / 2026.06.30 / 2026年6月30日 / 2026年
const DATE_RANGE_SRC =
  '(?:\\d{4}\\s*(?:年\\s*(?:\\d{1,2}\\s*月(?:\\s*\\d{1,2}\\s*日)?)?|[.\\-/]\\s*\\d{1,2}(?:\\s*[.\\-/]\\s*\\d{1,2}\\s*日?)?))'
// 区间连接符：- – — ~ ～ 至 到 —— 以及 OCR 常认错的 − ‐ ‑ ‒ ― 和「一」
const DATE_RANGE_RE = new RegExp(
  `(${DATE_RANGE_SRC})\\s*(?:-|–|—|−|‐|‑|‒|―|~|～|至|到|——|一)\\s*(${DATE_RANGE_SRC}|至今|现在|目前|今)`,
)
const SINGLE_DATE_RE = /(\d{4})\s*(?:[.\-/年]\s*(\d{1,2})\s*月?)?/

/** 仅用于匹配前统一字形：全角数字 / 标点、OCR 把小数点认成逗号 / 顿号 / 冒号 / 圆点（1:1 替换，不改变长度与下标） */
const toMatchForm = (line: string): string =>
  line
    .replace(/[\uff10-\uff19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/．/g, '.')
    .replace(/／/g, '/')
    .replace(/－/g, '-')
    .replace(/～/g, '~')
    .replace(/﹣/g, '-')
    .replace(/(?<=\d)[,，、。·•:：;；](?=\d)/g, '.')

export const normalizeDateValue = (raw: string): string => {
  const s = raw.replace(/\s+/g, '')
  if (/^(至今|现在|目前|今)$/.test(s)) return '至今'
  const m = s.match(/^(\d{4})(?:[.\-/年](\d{1,2}))?/)
  if (!m) return s
  const year = m[1]
  const month = m[2] ? String(Number(m[2])).padStart(2, '0') : ''
  return month ? `${year}.${month}` : year
}

/** 毕业时间统一成 "2027届毕业生" 这种写法（与简历数据里的示例一致） */
const formatGraduation = (raw: string): string => {
  const s = raw.trim()
  if (!s) return ''
  const yearMatch = s.match(/(\d{4})/)
  if (yearMatch) return `${yearMatch[1]}届毕业生`
  return cleanValue(s)
}

const parseEducation = (
  eduLines: string[],
  pairs: Pair[],
): { school: string; major: string; graduation: string } => {
  const edu = { school: '', major: '', graduation: '' }

  for (const pair of pairs) {
    const kind = mapKnownPair(pair)
    const value = cleanValue(pair.value)
    if (kind === 'school' && !edu.school) edu.school = value
    if (kind === 'major' && !edu.major) edu.major = value
    if (kind === 'graduation' && !edu.graduation) edu.graduation = formatGraduation(value)
  }

  const lines = eduLines.filter(Boolean)
  const text = lines.join('\n')

  if (!edu.school) {
    const m = text.match(SCHOOL_RE)
    if (m) edu.school = (m[1] ?? m[2] ?? '').trim()
  }

  if (!edu.graduation) {
    const m = text.match(/(\d{4})\s*届/)
    if (m) edu.graduation = `${m[1]}届毕业生`
  }
  if (!edu.graduation) {
    const m = text.match(/(?:毕业时间|毕业年份|毕业日期)\s*[:：]\s*([0-9年月日./\-]+)/)
    if (m) edu.graduation = formatGraduation(m[1])
  }
  if (!edu.graduation) {
    const m = text.match(DATE_RANGE_RE)
    if (m) edu.graduation = formatGraduation(m[2])
  }
  if (!edu.graduation) {
    // 教育板块里只写了一个年份，例如 "2027.06 毕业"
    for (const line of lines) {
      if (/毕业/.test(line)) {
        const m = line.match(SINGLE_DATE_RE)
        if (m) {
          edu.graduation = formatGraduation(m[0])
          break
        }
      }
    }
  }

  if (!edu.major) {
    const m = text.match(/(?:专业|主修)\s*[:：]\s*([^\s|｜,，;；]+)/)
    if (m) edu.major = m[1].replace(/专业$/, '')
  }

  if (!edu.major) {
    // 从 "2023.09-2027.06 江西农业大学 软件工程 本科" 这类行里取学校后面的专业名
    for (const line of lines) {
      const tokens = line
        .replace(DATE_RANGE_RE, ' ')
        .split(/[\s|｜/／,，;；·•]+/)
        .map((t) => t.trim())
        .filter(Boolean)
      const schoolIdx = tokens.findIndex((t) => SCHOOL_RE.test(t))
      if (schoolIdx < 0) continue
      for (let i = schoolIdx + 1; i < tokens.length; i++) {
        let t = tokens[i]
          .replace(/^[（(【\[]+|[）)】\]]+$/g, '')
          .replace(/专业$/, '')
          .trim()
        // OCR 有时把「软件工程 本科」连成「软件工程本科」：把末尾的学历词剥掉
        const stripped = t.replace(/(?:本科|硕士|博士|大专|专科|学士|研究生|高中|中专)$/, '').trim()
        if (stripped.length >= 2) t = stripped.replace(/[（(【\[]+$/, '').trim()
        // 只认有实际内容的词：把分隔符（" - " "_"）和空括号跳过
        if (!t || !/[A-Za-z0-9\u4e00-\u9fa5]/.test(t)) continue
        if (DEGREE_RE.test(t) || /^\d/.test(t) || SCHOOL_RE.test(t)) continue
        edu.major = t
        break
      }
      if (edu.major) break
    }
  }

  return edu
}

/* ------------------------------------------------------------------ */
/* 经历条目                                                            */
/* ------------------------------------------------------------------ */

const BULLET_RE =
  /^\s*(?:[-–—*·•●○▪▫◆◇■□▸▹►➢➤✓✔★☆※❖]+\s*|\d{1,2}\s*[.、)）]\s*|[（(]\s*\d{1,2}\s*[)）]\s*|[①-⑳]\s*|[a-zA-Z]\s*[.、)）]\s*)/

const stripBullet = (line: string): { text: string; bullet: boolean } => {
  const m = line.match(BULLET_RE)
  if (!m) return { text: line.trim(), bullet: false }
  return { text: line.slice(m[0].length).trim(), bullet: true }
}

const ORG_HINT_RE = /(公司|集团|科技|网络|信息|技术|银行|医院|大学|学院|学校|研究院|研究所|中心|工作室|实验室|有限|股份|inc|ltd|corp|studio|lab)/i

const splitHeaderTokens = (rest: string): string[] => {
  const cleaned = rest
    .replace(/^[\s|｜·•/／,，;；_~=*\-–—]+/, '')
    .replace(/[\s|｜·•/／,，;；_~=*\-–—]+$/, '')
    .trim()
  if (!cleaned) return []
  let tokens = cleaned
    .split(/\s*[|｜]\s*|\s{2,}|\t+|\s*[·•]\s*/)
    .map((t) => t.trim())
    // 只有符号的碎片（OCR 常把下划线 / 分隔线读成 "_" "—"）不算抬头的一部分
    .filter((t) => t && !/^[_~=*\-—–.·•…]+$/.test(t))
  // 只剩一个 token 时再用单个空格拆：中文公司名一般没有空格，英文公司名 / "公司 岗位" 会有
  if (tokens.length === 1 && /\s/.test(tokens[0])) {
    const ws = tokens[0].split(/\s+/).filter(Boolean)
    const meaningful = ws.filter((t) => t && !/^[_~=*\-—–.·•…]+$/.test(t))
    const looksLikeShift =
      meaningful.length >= 2 && meaningful.length <= 5 && meaningful.some((t) => ROLE_KEYWORD_RE.test(t))
    // 拆出来的符号碎片（_"、"—"）直接丢掉；正常抬头（≥2 个有意义的词）才替换原 token
    if (looksLikeShift) tokens = meaningful
    else if (meaningful.length === 1 && meaningful.length < ws.length) tokens = meaningful
  }
  return tokens
}

const ORG_SUFFIX_SRC = '(?:有限责任公司|股份有限公司|有限公司|公司|集团|银行|医院|大学|学院|学校|研究院|研究所|实验室|工作室|中心)'
const ORG_SUFFIX_RE = new RegExp(ORG_SUFFIX_SRC)
const ORG_GLUED_RE = new RegExp(`^(.+?${ORG_SUFFIX_SRC})(.+)$`)
/** 岗位词打头的常见写法（用来在粘在一起的词里找岗位部分的起点） */
const ROLE_START_RE =
  /^(?:前端|后端|全栈|客户端|数据分析|数据|运维|算法|测试|产品|运营|设计|开发|研发|实施|售前|售后|市场|销售|人力|财务|行政|嵌入式|硬件|软件|java|javascript|typescript|python|golang|web|php|c\+\+|ios|android|ui|ux)/i
const ROLE_END_RE = /(?:实习生|工程师|开发者|设计师|经理|主管|助理|专员|架构师|研究员|负责人|开发|设计|运营|测试)$/
/** 这些词是技术 / 岗位名，不是单位名：遇到就别把前缀当成单位 */
const NON_ORG_PREFIX_RE = new RegExp(
  `^(?:java|javascript|typescript|python|golang|go|react|vue|node|web|php|c\\+\\+|ios|android|ui|ux|前端|后端|全栈|数据|算法|测试|运维|产品|运营|软件|硬件|嵌入式)${ORG_SUFFIX_SRC}?$`,
  'i',
)

/**
 * 有些模板把「单位」和「岗位」画成紧挨着的两个标签（PDF 转出来的文字、OCR 都可能
 * 把它们粘成一个词：「杭州职卫云科技有限公司JavaScript开发实习生」「中科星图前端开发实习生」
 * 「AI辅助简历制作系统开发」）。这里把粘在一起的拆开；拆不准就返回 null，
 * 交给原来的按空格 / 竖线拆分。
 */
const splitGluedOrgRole = (token: string): { org: string; role: string } | null => {
  // 1) 单位名带了单位后缀，后面还粘着岗位：「某某科技有限公司前端开发实习生」
  const m1 = token.match(ORG_GLUED_RE)
  if (m1 && m1[1].length >= 4 && ROLE_KEYWORD_RE.test(m1[2])) {
    return { org: m1[1], role: m1[2].trim() }
  }
  // 2) 单位名后面直接跟着岗位词：「中科星图前端开发实习生」「AI辅助简历制作系统开发」
  for (let k = 2; k <= token.length - 2; k++) {
    const prefix = token.slice(0, k)
    if (ROLE_KEYWORD_RE.test(prefix)) break
    if (NON_ORG_PREFIX_RE.test(prefix) || ORG_SUFFIX_RE.test(prefix)) continue
    const suffix = token.slice(k)
    if (ROLE_START_RE.test(suffix) && ROLE_END_RE.test(suffix) && ROLE_KEYWORD_RE.test(suffix)) {
      return { org: prefix, role: suffix }
    }
  }
  return null
}

const classifyHeader = (rest: string): { org: string; role: string } => {
  const tokens = splitHeaderTokens(rest)
  if (tokens.length === 0) return { org: '', role: '' }
  if (tokens.length === 1 && !/\s/.test(tokens[0])) {
    const glued = splitGluedOrgRole(tokens[0])
    if (glued) return glued
    // 整个抬头就是岗位名（"前端开发工程师"）：别当成单位
    if (ROLE_KEYWORD_RE.test(tokens[0])) return { org: '', role: tokens[0] }
  }
  const roleTokens = tokens.filter((t) => ROLE_KEYWORD_RE.test(t) && !ORG_HINT_RE.test(t))
  const orgTokens = tokens.filter((t) => !roleTokens.includes(t))
  let org = orgTokens.join(' ')
  let role = roleTokens.join(' ')
  if (!org) {
    org = tokens[0]
    role = roleTokens.filter((t) => t !== org).join(' ')
  }
  return { org, role }
}

type RawEntry = { header: string; start: string; end: string; lines: string[] }

/**
 * OCR 会把日期里的数字认成相近字母（"2O26.09" 的 O、"2O26.Ol" 的 l、竖线）。
 * 只替换紧挨着数字 / 日期分隔符的 O o I l |（1:1 替换，长度不变，匹配到的下标可直接回切原行），
 * 不再只看「第一个汉字之前」—— "2026.06 一 2026.O9" 这种用「一」当连接符时后半段也要能修。
 */
const repairOcrDateDigits = (norm: string): string =>
  norm
    .replace(/(?<=\d)[Oo](?=\d)|(?<=\d)[Oo](?=[.\-/年月\s])|(?<=[.\-/年月\s])[Oo](?=\d)/g, '0')
    .replace(/(?<=\d)[Il|](?=\d)|(?<=\d)[Il|](?=[.\-/年月\s])|(?<=[.\-/年月\s])[Il|](?=\d)/g, '1')

// 放宽版：OCR 偶尔会把区间里的连接符整个认没（"2026.06 2026.09"）或认成别的杂符，
// 允许两段日期之间夹 1~10 个非汉字 / 非字母符号。仅在严格版失败后使用。
const DATE_RANGE_LOOSE_RE = new RegExp(
  `(${DATE_RANGE_SRC})[^\\u4e00-\\u9fffA-Za-z0-9]{1,10}(${DATE_RANGE_SRC}|至今|现在|目前|今)`,
)

const findDateRange = (line: string): { start: string; end: string; rest: string } | null => {
  const norm = toMatchForm(line)
  const repaired = repairOcrDateDigits(norm)
  let m = norm.match(DATE_RANGE_RE)
  if (!m) m = repaired.match(DATE_RANGE_RE)
  if (!m) m = repaired.match(DATE_RANGE_LOOSE_RE)
  if (!m) return null
  const start = normalizeDateValue(m[1])
  const end = normalizeDateValue(m[2])
  const idx = m.index ?? 0
  const rest = `${line.slice(0, idx)} ${line.slice(idx + m[0].length)}`
  return { start, end, rest: cleanValue(rest) }
}

// OCR 有时会把区间日期折成两行：「2026.06 -」/「2026.09 公司 岗位」，先拼回一行
const DATE_LINE_START_ONLY_RE = new RegExp(`^\\s*${DATE_RANGE_SRC}\\s*(?:-|–|—|~|～|至|到|——)?\\s*$`)
const joinSplitDateLines = (lines: string[]): string[] => {
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const next = (lines[i + 1] ?? '').trim()
    if (next && DATE_LINE_START_ONLY_RE.test(toMatchForm(line))) {
      out.push(`${line} ${next}`)
      i++
      continue
    }
    out.push(line)
  }
  return out
}

// 法二：没写日期、但一眼就是「单位 / 岗位」抬头的行（严格条件，宁可漏拆不乱拆）
const ENTRY_HEADER_TAIL_RE = /(实习生|工程师|开发者|设计师|经理|主管|助理|专员|架构师|研究员|负责人)$/
const HEADER_VERB_START_RE =
  /^(负责|参与|担任|协助|使用|基于|独立|完成|配合|通过|进行|实现|主导|编写|开发|设计|维护|搭建|优化|对接|支持|跟进|管理|统筹|组织|策划|撰写|输出)/
/** 返回清理后的抬头文本；不像抬头返回 null */
const undatedHeaderText = (raw: string): string | null => {
  const { text, bullet } = stripBullet(raw.trim())
  if (!text) return null
  if (text.length < 3 || text.length > 60) return null

  const judge = (candidate: string): string | null => {
    // 剥掉开头那段「坏了 / 被 OCR 认花的日期」与首尾装饰符号，否则 2026.O1 这种残日期会把抬头误杀
    const body = candidate
      .replace(/^[\s\d０-９OoIl|.,，、;；:：'"“”‘’~～\-–—·•至到年月日/?!！？_*#%^&$@+=]+/, '')
      .replace(/^[\s|｜·•\-–—]+|[\s|｜·•\-–—]+$/g, '')
    if (body.length < 3) return null
    if (/[，,。.;；:：!?！？]/.test(body)) return null
    if (HEADER_VERB_START_RE.test(body)) return null
    // 开头是「— / - / · 」这类碎符号（日期被 OCR 认没后留下的）：只有明确是「单位 + 岗位」两段时才认
    if (bullet) {
      const twoParts = /[\s·•|｜]/.test(body) && ENTRY_HEADER_TAIL_RE.test(body)
      return twoParts ? body : null
    }
    if (ENTRY_HEADER_TAIL_RE.test(body)) return body
    // 「某某有限公司 前端开发」这种岗位词不在结尾的抬头
    const orgRole =
      /(?:有限责任公司|股份有限公司|有限公司|公司|集团|工作室|实验室)/.test(body) &&
      /(实习|开发|设计|运营|测试|产品|前端|后端|全栈|算法)/.test(body)
    return orgRole ? body : null
  }

  const first = judge(text)
  if (first) return first
  // 日期整段被 OCR 认成杂符（"=e 0 000 , 中科星图 前端开发实习生"）：从第一个汉字开始再试一次
  const cjk = text.search(/[\u4e00-\u9fff]/)
  if (cjk > 2) {
    const fromCjk = text.slice(cjk).replace(/[\s|｜·•\-–—]+$/g, '')
    if (fromCjk !== text) return judge(fromCjk)
  }
  return null
}

const collectEntries = (lines: string[]): RawEntry[] => {
  const entries: RawEntry[] = []
  let current: RawEntry | null = null
  const mergedLines = joinSplitDateLines(lines)
  for (const raw of mergedLines) {
    const line = raw.trim()
    if (!line) continue
    const range = findDateRange(line)
    if (range) {
      current = { header: range.rest, start: range.start, end: range.end, lines: [] }
      entries.push(current)
      continue
    }
    // 已经有带日期的条目、又冒出一行像抬头的「单位 + 岗位」（没写日期 / 日期被 OCR 认花了），
    // 就把它当成新的一段，而不是当成上一段的要点
    if (current && current.lines.length > 0) {
      const header = undatedHeaderText(line)
      if (header) {
        current = { header, start: '', end: '', lines: [] }
        entries.push(current)
        continue
      }
    }
    // 板块里的第一条：日期行整行认不出来、但这一行本身就是「单位 + 岗位」抬头，
    // 也要开一条（否则这段内容会在 current 为 null 时被整段丢掉）
    if (!current) {
      const header = undatedHeaderText(line)
      if (header) {
        current = { header, start: '', end: '', lines: [] }
        entries.push(current)
        continue
      }
    }
    if (current) current.lines.push(line)
  }

  // 没有一行带日期：按空行分段兜底，每段第一行当抬头
  if (entries.length === 0) {
    const paragraphs: string[][] = []
    let block: string[] = []
    for (const raw of lines) {
      const line = raw.trim()
      if (!line) {
        if (block.length) paragraphs.push(block)
        block = []
      } else block.push(line)
    }
    if (block.length) paragraphs.push(block)
    for (const p of paragraphs) {
      entries.push({ header: p[0] ?? '', start: '', end: '', lines: p.slice(1) })
    }
    return entries
  }

  // 日期单独占一行时，下一行才是「公司 + 岗位」
  for (const entry of entries) {
    if (entry.header || entry.lines.length === 0) continue
    const first = entry.lines[0]
    if (!stripBullet(first).bullet) {
      entry.header = first.trim()
      entry.lines = entry.lines.slice(1)
    }
  }
  return entries
}

const TECH_STACK_RE = /^(?:技术栈|技术选型|使用技术|技术工具|开发环境|技术|工具)\s*[:：]\s*(.+)$/
const LINK_LINE_RE = /^(github(?:仓库|地址)?|gitee(?:仓库|地址)?|仓库地址|代码仓库|项目仓库|项目链接|项目地址|在线演示|演示地址|演示链接|预览地址|线上地址|链接|网址|url)\s*[:：]\s*(\S+)/i
const HIGHLIGHT_LABEL_RE = /^([^:：]{1,14})[:：]\s*(.+)$/
const SENTENCE_PUNCT_RE = /[，,。.;；!?！？]/

const SENTENCE_END_RE = /[。.;；!！?？]$/

const buildHighlights = (lines: string[]): Highlight[] => {
  const hasBullets = lines.some((l) => stripBullet(l).bullet)
  const out: Highlight[] = []
  for (const raw of lines) {
    const { text, bullet } = stripBullet(raw.trim())
    if (!text) continue

    const pushText = (content: string) => {
      const m = content.match(HIGHLIGHT_LABEL_RE)
      if (m) {
        const label = m[1].trim()
        const body = m[2].trim()
        if (label && body && !SENTENCE_PUNCT_RE.test(label) && !/^https?$/i.test(label)) {
          out.push({ label, content: body })
          return
        }
      }
      out.push({ label: '', content })
    }

    if (!bullet && hasBullets && out.length > 0) {
      const prev = out[out.length - 1]
      const m = text.match(HIGHLIGHT_LABEL_RE)
      const looksNewLabeled = !!m && m[1].trim().length <= 10 && !SENTENCE_PUNCT_RE.test(m[1])
      // PDF 抽出来的长要点会被折成多行：上一行没有句末标点，就接回去
      if (!looksNewLabeled && !SENTENCE_END_RE.test(prev.content)) {
        prev.content = `${prev.content} ${text}`.replace(/\s+/g, ' ').trim()
        continue
      }
    }
    pushText(text)
  }
  return out
}

const toJobs = (entries: RawEntry[]): Job[] => {
  const jobs: Job[] = []
  for (const entry of entries) {
    const { org, role } = classifyHeader(entry.header)
    let techStack = ''
    const rest: string[] = []
    for (const line of entry.lines) {
      const { text } = stripBullet(line)
      const ts = text.match(TECH_STACK_RE)
      if (ts && !techStack) {
        techStack = ts[1].trim()
        continue
      }
      rest.push(line)
    }
    const highlights = buildHighlights(rest)
    if (!org && !role && highlights.length === 0) continue
    jobs.push({
      start: entry.start,
      end: entry.end,
      company: org,
      role,
      ...(techStack ? { techStack } : {}),
      highlights,
    })
  }
  return jobs
}

const toProjects = (entries: RawEntry[]): Project[] => {
  const projects: Project[] = []
  for (const entry of entries) {
    const { org: name, role } = classifyHeader(entry.header)
    let techStack = ''
    let link = ''
    let url = ''
    const rest: string[] = []
    for (const line of entry.lines) {
      const { text } = stripBullet(line)
      const ts = text.match(TECH_STACK_RE)
      if (ts && !techStack) {
        techStack = ts[1].trim()
        continue
      }
      const lk = text.match(LINK_LINE_RE)
      if (lk) {
        const kind = lk[1].toLowerCase()
        const target = lk[2].trim()
        const isRepo = /github|gitee|仓库|代码/.test(kind)
        if (isRepo && !link) link = target
        else if (!isRepo && !url) url = target
        else if (!link && /github|gitee/i.test(target)) link = target
        else if (!url) url = target
        continue
      }
      // 单独一行裸链接
      const bare = text.match(/^https?:\/\/\S+$/)
      if (bare && (!link || !url)) {
        if (/github|gitee/i.test(text) && !link) link = text
        else if (!url) url = text
        else if (!link) link = text
        continue
      }
      rest.push(line)
    }
    const highlights = buildHighlights(rest)
    if (!name && !role && highlights.length === 0) continue
    projects.push({
      start: entry.start,
      end: entry.end,
      name,
      role,
      ...(techStack ? { techStack } : {}),
      ...(link ? { link } : {}),
      ...(url ? { url } : {}),
      highlights,
    })
  }
  return projects
}

/* ------------------------------------------------------------------ */
/* 技能                                                                */
/* ------------------------------------------------------------------ */

const splitSkillParts = (line: string): string[] => {
  if (!/[；;]/.test(line)) return [line]
  const segs = line
    .split(/[；;]/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (segs.length <= 1) return [line]
  const labeled = (s: string) => /^[^:：]{1,10}[:：]/.test(s)
  return segs.slice(1).every(labeled) ? segs : [line]
}

const JUNK_LINE_RE = /^(?:[\s_\-–—~=*·•.。,，、;；:：'"“”‘’]+|一)$/

const parseSkills = (lines: string[]): Skill[] => {
  const out: Skill[] = []
  for (const raw of lines) {
    const { text } = stripBullet(raw.trim())
    if (!text || JUNK_LINE_RE.test(text)) continue
    for (const part of splitSkillParts(text)) {
      const m = part.match(/^([^:：]{1,10})\s*[:：]\s*(.+)$/)
      if (m) {
        const label = m[1].trim()
        const content = m[2].trim()
        if (label && content && !/^https?$/i.test(label)) {
          out.push({ label, content })
          continue
        }
      }
      out.push({ content: part })
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 入口                                                                */
/* ------------------------------------------------------------------ */

const dedupeExtras = (extras: Extra[]): Extra[] => {
  const seen = new Set<string>()
  const out: Extra[] = []
  for (const e of extras) {
    const label = e.label.trim()
    const value = e.value.trim()
    if (!label && !value) continue
    const key = `${label}::${value}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ label, value })
  }
  return out
}

const collectExtras = (pairs: Pair[]): Extra[] => {
  const extras: Extra[] = []
  for (const pair of pairs) {
    if (mapKnownPair(pair)) continue
    // 「教育背景：xxx」单独走教育信息解析，不当补充信息
    if (isEducationLabel(pair.label)) continue
    // "邮箱" 之类已经被正则抓走的不重复放；特别长的"标签"多半是正文里的冒号
    if (pair.label.length > 10) continue
    if (/^https?$/i.test(pair.label)) continue
    extras.push({ label: pair.label, value: pair.value })
  }
  return dedupeExtras(extras)
}

export const parseResumeByRules = (input: string): RuleParseOutput => {
  const text = normalizeResumeText(input)
  const data = emptyParsedResume()
  const { header, sections } = splitSections(text)
  const byKey = (key: RuleSectionKey): RawSection[] => sections.filter((s) => s.key === key)

  const headerLines = header.filter(Boolean)
  const basicLines = byKey('basic').flatMap((s) => s.lines.filter(Boolean))
  const intentionLines = byKey('intention').flatMap((s) => s.lines.filter(Boolean))

  // 联系方式：头部 + 基本信息板块；那里没有再扫全文兜底
  const contactText = [...headerLines, ...basicLines].join('\n')
  data.email = contactText.match(EMAIL_RE)?.[0] ?? text.match(EMAIL_RE)?.[0] ?? ''
  data.phone = findPhone(contactText) || findPhone(text)

  const pairs = extractPairs([...headerLines, ...basicLines, ...intentionLines])
  data.name = findName(headerLines, pairs)
  data.jobIntention = findJobIntention(headerLines, intentionLines, pairs)

  // 字段对里可能写了补充联系方式（微信 / 年龄 / 籍贯…），都收进补充信息
  const extras = collectExtras(pairs)
  // 某些简历把"求职意向：xxx"放在单独板块里，此时 extraction 已处理；"姓名" 等不再重复
  data.extras = dedupeExtras(extras)
  // 值其实就是已认出的电话 / 邮箱（常见于 OCR 把「电话」标签认歪）的，不重复进补充信息
  data.extras = data.extras.filter((e) => {
    const value = e.value.trim()
    if (data.phone && normalizePhone(value) === data.phone) return false
    if (data.email && value.toLowerCase() === data.email.toLowerCase()) return false
    return true
  })

  // 教育背景：板块内逐行写的 + 头部「教育背景：学校 · 专业 · 毕业届」写在一行里的
  const inlineEduLines = pairs.filter((p) => isEducationLabel(p.label)).map((p) => cleanValue(p.value))
  const eduLines = [...byKey('education').flatMap((s) => s.lines), ...inlineEduLines]
  data.education = parseEducation(eduLines, pairs)
  // 如果姓名 / 电话 / 邮箱只在教育板块的字段对里，也兜底补上
  if (!data.name) {
    const p = pairs.find((x) => mapKnownPair(x) === 'name')
    if (p) data.name = cleanValue(p.value).split(/\s+/)[0] ?? ''
  }
  if (!data.phone) {
    const p = pairs.find((x) => mapKnownPair(x) === 'phone')
    if (p) data.phone = findPhone(p.value) || cleanValue(p.value)
  }
  if (!data.email) {
    const p = pairs.find((x) => mapKnownPair(x) === 'email')
    if (p) data.email = cleanValue(p.value).match(EMAIL_RE)?.[0] ?? cleanValue(p.value)
  }

  const skillLines = byKey('skills').flatMap((s) => s.lines)
  data.skills = parseSkills(skillLines)

  const jobLines = byKey('jobs').flatMap((s) => s.lines)
  data.jobs = toJobs(collectEntries(jobLines))

  const projectLines = byKey('projects').flatMap((s) => s.lines)
  data.projects = toProjects(collectEntries(projectLines))

  const skippedSections = byKey('other')
    .map((s) => s.label)
    .filter((label, i, arr) => label && arr.indexOf(label) === i)

  return { data, warnings: collectWarnings(data, skippedSections), skippedSections }
}

/** 识别结果的缺口提示：缺什么就说什么，不替用户编 */
export const collectWarnings = (data: ParsedResume, skippedSections: string[]): string[] => {
  const warnings: string[] = []
  for (const label of skippedSections) {
    warnings.push(`「${label}」板块当前简历没有对应栏目，已跳过，需要的话请手动补充`)
  }
  if (!data.name) warnings.push('没有识别到姓名，请检查')
  if (!data.phone && !data.email) warnings.push('没有识别到电话和邮箱，请检查')
  else if (!data.phone) warnings.push('没有识别到电话，请检查')
  else if (!data.email) warnings.push('没有识别到邮箱，请检查')
  if (!data.education.school && !data.education.major && !data.education.graduation) {
    warnings.push('没有识别到教育背景，请检查')
  }
  if (data.skills.length === 0 && data.jobs.length === 0 && data.projects.length === 0) {
    warnings.push('没有识别到技能、实习或项目经历')
  }
  return warnings
}

/** 这份识别结果到底有没有东西（至少认出一个关键字段 / 一段经历） */
export const hasRecognizedContent = (data: ParsedResume): boolean => {
  if (data.name || data.phone || data.email || data.jobIntention) return true
  if (data.education.school || data.education.major || data.education.graduation) return true
  if (data.extras.length || data.skills.length || data.jobs.length || data.projects.length) return true
  return false
}

/** 只补空、不覆盖：模型漏掉的字段用规则识别的结果填上 */
export const fillParsedGaps = (primary: ParsedResume, fallback: ParsedResume): ParsedResume => ({
  name: primary.name || fallback.name,
  jobIntention: primary.jobIntention || fallback.jobIntention,
  phone: primary.phone || fallback.phone,
  email: primary.email || fallback.email,
  education: {
    school: primary.education.school || fallback.education.school,
    major: primary.education.major || fallback.education.major,
    graduation: primary.education.graduation || fallback.education.graduation,
  },
  extras: primary.extras.length ? primary.extras : fallback.extras,
  skills: primary.skills.length ? primary.skills : fallback.skills,
  jobs: primary.jobs.length ? primary.jobs : fallback.jobs,
  projects: primary.projects.length ? primary.projects : fallback.projects,
})
