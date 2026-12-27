import { MODEL } from '../ai/rewrite'
import type { Extra, Highlight, Job, Project, Skill } from '../data/types'
import { emptyParsedResume, hasRecognizedContent, normalizeDateValue } from './ruleParser'
import type { ParsedResume } from './ruleParser'

/**
 * 旧简历「大模型识别」：把整段文本交给 DeepSeek，让它按固定 JSON 结构抽取。
 * 只抽原文里有的东西，不改写、不补全。结果还要经过 coerceModelResume 清洗，
 * 模型返回的类型不对、字段缺失都不会直接进简历。
 */

const MAX_INPUT_CHARS = 12000

const SYSTEM_PROMPT = `你是简历解析器。把用户给的旧简历文本解析成指定 JSON，只做抽取和归类，不改写、不编造、不补充原文没有的信息。

输出必须是严格 JSON（不要 markdown 代码块、不要解释），结构如下：
{
  "name": "姓名",
  "jobIntention": "求职意向",
  "phone": "电话",
  "email": "邮箱",
  "education": { "school": "学校", "major": "专业", "graduation": "毕业时间，如 2027届毕业生" },
  "extras": [{ "label": "微信", "value": "xxx" }],
  "skills": [{ "label": "前端", "content": "熟练掌握 HTML、CSS、JavaScript" }],
  "jobs": [
    {
      "start": "2024.06",
      "end": "2024.09",
      "company": "公司名",
      "role": "岗位",
      "techStack": "技术栈，没有就留空",
      "highlights": [{ "label": "短标题", "content": "一条要点的完整内容" }]
    }
  ],
  "projects": [
    {
      "start": "2025.03",
      "end": "2025.06",
      "name": "项目名",
      "role": "担任角色",
      "techStack": "技术栈，没有就留空",
      "link": "GitHub 仓库地址，没有就留空",
      "url": "在线演示地址，没有就留空",
      "highlights": [{ "label": "短标题", "content": "一条要点的完整内容" }]
    }
  ]
}

规则：
1. 原文没有的字段留空字符串或空数组，绝不能自己填一个。
2. 日期统一成 YYYY.MM（如 2024.06），只有年份就写 YYYY；"至今"保留。
3. skills 每条是一行技能：label 是冒号前的引子词（如"前端""Vue生态"），没有引子词就留空字符串；content 是冒号后的正文。
4. jobs / projects 的每条经历：抬头里的时间、单位/项目名、角色分开填；技术栈单独放 techStack，不要混进 highlights。
5. highlights 的 label 是冒号前的短标题（不超过 12 字，如"告警功能开发"）；原文没有短标题就留空字符串，content 保留完整原文，不要拆碎或改写。
6. 基本信息里的微信、年龄、籍贯、政治面貌、期望薪资等，放进 extras。
7. 自我评价、获奖荣誉、兴趣爱好、校园经历等没有对应栏目的内容，不要硬塞进 skills / jobs / projects，直接忽略。
8. 原文如果是英文简历，也可以解析，字段名仍用上面的英文 key。`

const explainHttpError = (status: number, detail: string): string => {
  if (status === 401) return '401 密钥无效：检查 key 是否填错或已失效'
  if (status === 402) return '402 余额不足：需要到 DeepSeek 平台充值'
  if (status === 429) return '429 请求太频繁：歇一会儿再试'
  if (status >= 500) return `${status} DeepSeek 服务端出错，稍后重试`
  return `接口返回 ${status}${detail ? `：${detail.slice(0, 120)}` : ''}`
}

export const isTextTruncatedForModel = (text: string): boolean => text.length > MAX_INPUT_CHARS

/* ------------------------------------------------------------------ */
/* 返回结果清洗                                                        */
/* ------------------------------------------------------------------ */

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

const asString = (v: unknown): string => {
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return ''
}

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

const asDate = (v: unknown): string => {
  const s = asString(v)
  return s ? normalizeDateValue(s) : ''
}

const coerceHighlights = (v: unknown): Highlight[] => {
  const out: Highlight[] = []
  for (const item of asArray(v)) {
    if (typeof item === 'string') {
      const content = item.trim()
      if (content) out.push({ label: '', content })
      continue
    }
    const rec = asRecord(item)
    const label = asString(rec.label)
    const content = asString(rec.content)
    if (!content) continue
    out.push({ label, content })
  }
  return out
}

const coerceSkills = (v: unknown): Skill[] => {
  const out: Skill[] = []
  for (const item of asArray(v)) {
    if (typeof item === 'string') {
      const content = item.trim()
      if (content) out.push({ content })
      continue
    }
    const rec = asRecord(item)
    const label = asString(rec.label)
    const content = asString(rec.content)
    if (!content) continue
    out.push(label ? { label, content } : { content })
  }
  return out
}

const coerceExtras = (v: unknown): Extra[] => {
  const out: Extra[] = []
  for (const item of asArray(v)) {
    if (typeof item === 'string') {
      const value = item.trim()
      if (value) out.push({ label: '', value })
      continue
    }
    const rec = asRecord(item)
    const label = asString(rec.label)
    const value = asString(rec.value)
    if (!label && !value) continue
    out.push({ label, value })
  }
  return out
}

const coerceJobs = (v: unknown): Job[] => {
  const out: Job[] = []
  for (const item of asArray(v)) {
    const rec = asRecord(item)
    const highlights = coerceHighlights(rec.highlights)
    const job: Job = {
      start: asDate(rec.start),
      end: asDate(rec.end),
      company: asString(rec.company ?? rec.org ?? rec.organization),
      role: asString(rec.role ?? rec.position ?? rec.title),
      highlights,
    }
    const techStack = asString(rec.techStack ?? rec.tech)
    if (techStack) job.techStack = techStack
    if (!job.company && !job.role && highlights.length === 0) continue
    out.push(job)
  }
  return out
}

const coerceProjects = (v: unknown): Project[] => {
  const out: Project[] = []
  for (const item of asArray(v)) {
    const rec = asRecord(item)
    const highlights = coerceHighlights(rec.highlights)
    const project: Project = {
      start: asDate(rec.start),
      end: asDate(rec.end),
      name: asString(rec.name ?? rec.title ?? rec.project),
      role: asString(rec.role ?? rec.position),
      highlights,
    }
    const techStack = asString(rec.techStack ?? rec.tech)
    const link = asString(rec.link ?? rec.repo ?? rec.github)
    const url = asString(rec.url ?? rec.demo)
    if (techStack) project.techStack = techStack
    if (link) project.link = link
    if (url) project.url = url
    if (!project.name && !project.role && highlights.length === 0) continue
    out.push(project)
  }
  return out
}

/** 把模型返回的 JSON 洗成 ParsedResume：类型不对的字段直接丢掉，不信任模型格式 */
export const coerceModelResume = (raw: unknown): ParsedResume => {
  const root = asRecord(raw)
  const obj = asRecord(root.resume && !root.name && !root.skills ? root.resume : root)
  const data = emptyParsedResume()
  data.name = asString(obj.name)
  data.jobIntention = asString(obj.jobIntention ?? obj.intention)
  data.phone = asString(obj.phone ?? obj.tel)
  data.email = asString(obj.email)
  const edu = asRecord(obj.education)
  data.education = {
    school: asString(edu.school),
    major: asString(edu.major),
    graduation: asString(edu.graduation),
  }
  data.extras = coerceExtras(obj.extras)
  data.skills = coerceSkills(obj.skills)
  data.jobs = coerceJobs(obj.jobs)
  data.projects = coerceProjects(obj.projects)
  return data
}

/* ------------------------------------------------------------------ */
/* 调用模型                                                            */
/* ------------------------------------------------------------------ */

const parseJsonLoose = (content: string): unknown => {
  let s = content.trim()
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start >= 0 && end > start) s = s.slice(start, end + 1)
  return JSON.parse(s)
}

export async function parseResumeWithModel(text: string, apiKey: string): Promise<ParsedResume> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60_000)

  let response: Response
  try {
    response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.1,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `旧简历文本：\n${text.slice(0, MAX_INPUT_CHARS)}` },
        ],
      }),
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('请求超时（60 秒），请检查网络后重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(explainHttpError(response.status, detail))
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = body?.choices?.[0]?.message?.content
  if (!content) throw new Error('模型没有返回内容')

  let raw: unknown
  try {
    raw = parseJsonLoose(content)
  } catch {
    throw new Error('模型返回的不是合法 JSON')
  }
  const parsed = coerceModelResume(raw)
  if (!hasRecognizedContent(parsed)) throw new Error('模型没有从这段文字里识别出简历信息')
  return parsed
}
