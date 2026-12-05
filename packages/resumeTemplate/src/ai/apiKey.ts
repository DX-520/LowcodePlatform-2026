/**
 * DeepSeek 的 API Key 只存在这台电脑的浏览器里（localStorage），
 * 不写进代码、不进版本库。换电脑要重新填。
 */

const STORAGE_KEY = 'resume.deepseek.key'

export const loadApiKey = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export const saveApiKey = (key: string) => {
  try {
    const trimmed = key.trim()
    if (trimmed) localStorage.setItem(STORAGE_KEY, trimmed)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 隐私模式下 localStorage 可能不可用，忽略即可
  }
}
