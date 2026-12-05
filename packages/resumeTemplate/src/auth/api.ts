import { parseError } from '../lib/http'

export type AuthUser = { email: string }

/**
 * 认证接口。令牌放在 httpOnly Cookie 里，前端看不见、也读不到，
 * 只需要 `credentials: 'same-origin'`（同源默认就带），不用手动塞 header。
 */

/** 我是谁；没登录返回 null（不算错误） */
export async function fetchMe(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/me')
  if (res.status === 401) return null
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as AuthUser
}

export async function register(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as AuthUser
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw await parseError(res)
  return (await res.json()) as AuthUser
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST' })
}
