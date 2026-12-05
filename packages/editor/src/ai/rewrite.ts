// 改写引擎：有 key 走真模型；没有 key 用确定性的「安全润色」做演示。
// 两种模式都只做表达优化，不主动补事实；事实由 factCheck 负责拦截。

export interface RewriteResult {
  text: string
  mode: 'model' | 'demo'
  error?: string
}

const SYSTEM_PROMPT = `你是简历润色助手。只能重组用户已经写出来的内容，禁止新增任何数字、百分比、日期、公司/学校名称、技术名词、团队规模或成果数据。
可以：换动词、调语序、合并短句、去掉口语、让表达更专业。
不可以：补充量化结果、补充技术栈、补充头衔或职责范围。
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

async function callDeepSeek(text: string, apiKey: string): Promise<string> {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(`模型接口返回 ${response.status}`)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (!content) throw new Error('模型没有返回内容')

  const parsed = JSON.parse(content)
  if (typeof parsed.text !== 'string') throw new Error('模型返回格式不符合约定')
  return parsed.text.trim()
}

export async function rewriteOne(text: string, apiKey?: string): Promise<RewriteResult> {
  if (!text.trim()) return { text, mode: apiKey ? 'model' : 'demo' }

  if (!apiKey) {
    return { text: demoRewrite(text), mode: 'demo' }
  }

  try {
    return { text: await callDeepSeek(text, apiKey), mode: 'model' }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return {
      text: demoRewrite(text),
      mode: 'demo',
      error: `模型调用失败，已回退演示模式：${message}`,
    }
  }
}
