import type { ResumeData } from './types'

/**
 * 游客草稿：没登录的人填的东西先放在他自己的浏览器里。
 *
 * 刷新、关掉再开都还在；但换电脑、换浏览器、清缓存就没了——
 * 这正是"登录才能长期保存"的说服点，也是页面上那句提示的由来。
 */
const KEY = 'resume.guest'

export function readGuestDraft(): ResumeData | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ResumeData) : null
  } catch {
    return null
  }
}

export function writeGuestDraft(data: ResumeData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // 隐私模式下写不进去，不影响这一屏使用
  }
}

export function clearGuestDraft(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // 同上
  }
}
