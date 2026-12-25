// 改写引擎：有 key 走真模型；没有 key 用确定性的「安全润色」做演示。
// 两种模式都只做表达优化，不主动补事实；事实由 factCheck 负责拦截。

export type RewriteResult = {
  text: string
  mode: 'model' | 'demo'
  error?: string
}

/**
 * 用哪个模型。
 *
 * 2026-12-05 查官方文档确认：现在的模型名是 `deepseek-flash`（另一个是 `deepseek-v4-pro`）。
 * 旧的 `deepseek-v4-flash` 名字还能调，但对应模型已下线，实际由 DeepSeek-V4.1-Flash-1017 提供服务。
 * 改模型只改这一行。
 */
export const MODEL = 'deepseek-flash'

const SYSTEM_PROMPT = `你是简历润色助手。只能重组用户已经写出来的内容，禁止新增任何数字、百分比、日期、公司/学校名称、技术名词、团队规模或成果数据。
可以：换动词、调语序、合并短句、去掉口语、让表达更专业。
不可以：补充量化结果、补充技术栈、补充头衔或职责范围。
即使给了目标岗位，也不允许为了贴合岗位而补上原文没有的技术或经历。
输出严格的 JSON：{"text":"改写后的文本"}，不要输出其它内容。`

const SAFE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/基本上|大概|可能会|尽可能地|简单地/g, ''],
  [/进行/g, '开展'],
  [/使用了|运用了/g, '采用'],
  [/完成了/g, '实现了'],
  [/独立完成/g, '独立负责'],
  [/我/g, ''],
  [/\s+/g, ' '],
]

/** 演示模式：只做不会引入新事实的替换 */
export function demoRewrite(text: string): string {
  let out = text.trim()
  for (const [re, replacement] of SAFE_REPLACEMENTS) out = out.replace(re, replacement)
  out = out.replace(/[,，]\s*[,，]/g, '，').replace(/\s+([，。；])/g, '$1')
  if (out && !/[。.!！]$/.test(out)) out += '。'
  return out
}

/** 把接口状态码翻译成人话，别让用户对着 "402" 发呆 */
function explainHttpError(status: number, detail: string): string {
  if (status === 401) return '401 密钥无效：检查 key 是否填错或已失效'
  if (status === 402) return '402 余额不足：需要到 DeepSeek 平台充值'
  if (status === 429) return '429 请求太频繁：歇一会儿再试'
  if (status >= 500) return `${status} DeepSeek 服务端出错，稍后重试`
  return `接口返回 ${status}${detail ? `：${detail.slice(0, 120)}` : ''}`
}

const REQUEST_TIMEOUT_MS = 30_000

async function callDeepSeek(
  text: string,
  apiKey: string,
  jobIntention?: string,
): Promise<string> {
  const userPrompt = jobIntention
    ? `目标岗位：${jobIntention}\n原文：${text}`
    : text

  // 接口偶尔会挂住不返回；加超时，别让弹窗一直转圈
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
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
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('请求超时（30 秒），请检查网络后重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(explainHttpError(response.status, detail))
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (!content) throw new Error('模型没有返回内容')

  const parsed = JSON.parse(content)
  if (typeof parsed.text !== 'string') throw new Error('模型返回格式不符合约定')
  const result = parsed.text.trim()
  // 模型偶尔返回空串：不能当成"没有新增事实"就采用，否则会把这条要点清空
  if (!result) throw new Error('模型返回了空内容')
  return result
}

/**
 * 润色一条要点。
 * 有 key 调模型；没 key、或者调用失败，都退回能用规则跑的演示模式。
 */
export async function rewriteOne(
  text: string,
  apiKey?: string,
  jobIntention?: string,
): Promise<RewriteResult> {
  if (!text.trim()) return { text, mode: apiKey ? 'model' : 'demo' }

  if (!apiKey) {
    return { text: demoRewrite(text), mode: 'demo' }
  }

  try {
    return {
      text: await callDeepSeek(text, apiKey, jobIntention),
      mode: 'model',
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return {
      text: demoRewrite(text),
      mode: 'demo',
      error: `模型调用失败，已回退演示模式：${message}`,
    }
  }
}
