import { parseError } from '../lib/http'
import type { ExperienceBank, ResumeData, ResumeSummary } from './types'

/**
 * 接口层：跟后端要数据，后端背后是 MySQL。
 *
 * 2026-12-08 起一人可以有多份简历（每个岗位一份），
 * 另有一份「经历库」存所有事实原文。
 *
 * 都要登录——没登录的人走浏览器本地草稿（见 useResumeStore）。
 * 开发时 /api 由 Vite 代理到 http://127.0.0.1:3001（见 vite.config.ts）。
 */

/* ---------------- 简历版本 ---------------- */

export async function loadResumeList(): Promise<ResumeSummary[]> {
  const res = await fetch('/api/resumes')
  if (!res.ok) throw await parseError(res)
  const body = (await res.json()) as { items: ResumeSummary[] }
  return body.items
}

export async function loadResumeById(id: number): Promise<ResumeData> {
  const res = await fetch(`/api/resumes/${id}`)
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as ResumeData
}

export async function saveResumeById(id: number, data: ResumeData): Promise<void> {
  const res = await fetch(`/api/resumes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw await parseError(res)
}

export async function createResumeApi(options: {
  title?: string
  copyFromId?: number
}): Promise<ResumeData> {
  const res = await fetch('/api/resumes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  })
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as ResumeData
}

export async function deleteResumeApi(id: number): Promise<void> {
  const res = await fetch(`/api/resumes/${id}`, { method: 'DELETE' })
  if (!res.ok) throw await parseError(res)
}

/** 把某一份版本设为默认（刷新 / 下次打开时回到它） */
export async function setDefaultResumeApi(id: number): Promise<void> {
  const res = await fetch(`/api/resumes/${id}/default`, { method: 'PUT' })
  if (!res.ok) throw await parseError(res)
}

/* ---------------- 兼容旧接口 ---------------- */

/** 读默认版本；账号还没建过简历时抛 code = 'NO_RESUME' */
export async function loadResume(): Promise<ResumeData> {
  const res = await fetch('/api/resume')
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as ResumeData
}

export async function saveResume(data: ResumeData): Promise<void> {
  const res = await fetch('/api/resume', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw await parseError(res)
}

/* ---------------- 经历库 ---------------- */

export async function loadExperiences(): Promise<ExperienceBank> {
  const res = await fetch('/api/experiences')
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as ExperienceBank
}

export async function saveExperiences(bank: ExperienceBank): Promise<void> {
  const res = await fetch('/api/experiences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bank),
  })
  if (!res.ok) throw await parseError(res)
}
