import { useCallback, useEffect, useState } from 'react'
import {
  fetchMe,
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
} from '../auth/api'
import type { AuthUser } from '../auth/api'

/**
 * 当前登录状态。
 *
 * 打开页面先问一次「我是谁」——令牌在 httpOnly Cookie 里，
 * 前端不看它，只问后端"这个人还认不认识"。问完之前 `ready` 是 false，
 * 免得界面先按"未登录"画一遍又跳成登录态。
 */
export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    fetchMe()
      .then((u) => {
        if (alive) setUser(u)
      })
      .catch(() => {
        // 网络挂了就当没登录，至少游客能用
      })
      .finally(() => {
        if (alive) setReady(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const u = await apiLogin(email, password)
    setUser(u)
    return u
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    const u = await apiRegister(email, password)
    setUser(u)
    return u
  }, [])

  const logout = useCallback(async () => {
    await apiLogout()
    setUser(null)
  }, [])

  return { user, ready, login, register, logout }
}
