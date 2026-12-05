import { parseError } from '../lib/http'
import type { ResumeData } from './types'

/**
 * 简历接口：跟后端要数据，后端背后是 MySQL。
 *
 * 两个接口都要登录——没登录的人走的是浏览器本地草稿（见 useResumeStore）。
 * 开发时 /api 由 Vite 代理到 http://127.0.0.1:3001（见 vite.config.ts）。
 */

/** 读自己的简历；账号还没建过简历时抛 code = 'NO_RESUME' 的错误 */
export async function loadResume(): Promise<ResumeData> {
  const res = await fetch('/api/resume')
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as ResumeData
}

/** 存整份简历（后端在事务里全量替换，不会出现存一半） */
export async function saveResume(data: ResumeData): Promise<void> {
  const res = await fetch('/api/resume', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw await parseError(res)
}
