import { collectWarnings, fillParsedGaps, hasRecognizedContent, normalizeResumeText, parseResumeByRules } from './ruleParser'
import type { ParsedResume } from './ruleParser'
import { isTextTruncatedForModel, parseResumeWithModel } from './modelParser'

/**
 * 旧简历识别的入口：文本 → 结构化简历。
 *
 * 有 DeepSeek Key 先走大模型，失败退回本地规则；
 * 没有 Key 直接用本地规则。不管走哪条路，模型漏掉的字段都会用规则结果补齐。
 */

export type RecognizeMode = 'model' | 'rule'

export type RecognizeResult = {
  data: ParsedResume
  mode: RecognizeMode
  /** 缺口提示：缺哪些字段、跳过了哪些板块 */
  warnings: string[]
  /** 补充说明：模型失败退回规则、原文过长截断等 */
  notice: string
  /** 实际拿去识别的文本（清洗后） */
  rawText: string
}

export type RecognizeOptions = {
  apiKey?: string
  onStage?: (stage: string) => void
}

export async function recognizeResumeText(
  rawInput: string,
  options: RecognizeOptions = {},
): Promise<RecognizeResult> {
  const text = normalizeResumeText(rawInput)
  if (text.replace(/\s/g, '').length < 10) {
    throw new Error('内容太短：先拖入旧简历文件，或粘贴完整的简历文字')
  }

  const onStage = options.onStage ?? (() => {})
  onStage('正在用本地规则识别…')
  const rule = parseResumeByRules(text)
  const apiKey = options.apiKey?.trim()

  if (!apiKey) {
    if (!hasRecognizedContent(rule.data)) {
      throw new Error('没有从这段文字里识别出简历信息，请确认粘贴的是简历内容')
    }
    return { data: rule.data, mode: 'rule', warnings: rule.warnings, notice: '', rawText: text }
  }

  onStage('正在用大模型识别结构…')
  try {
    const model = await parseResumeWithModel(text, apiKey)
    const merged = fillParsedGaps(model, rule.data)
    const notice = isTextTruncatedForModel(text)
      ? '原文较长，交给大模型的是前 12000 字；其余内容只经过本地规则'
      : ''
    return {
      data: merged,
      mode: 'model',
      warnings: collectWarnings(merged, rule.skippedSections),
      notice,
      rawText: text,
    }
  } catch (err) {
    const reason = (err as Error).message || '未知错误'
    if (!hasRecognizedContent(rule.data)) {
      throw new Error(`大模型识别失败，本地规则也没认出简历信息：${reason}`)
    }
    return {
      data: rule.data,
      mode: 'rule',
      warnings: rule.warnings,
      notice: `大模型识别失败，已改用本地规则：${reason}`,
      rawText: text,
    }
  }
}

export type { ParsedResume }
