import { useCallback, useEffect, useRef, useState } from 'react'
import { loadExperiences, saveExperiences } from './api'
import type { ExperienceBank } from './types'

/**
 * 经历库（事实层）。
 *
 * 只在登录后可用——它是"给这个人所有岗位共用的一份"，落在数据库里。
 * 游客没有账号，就没有可归属的经历库，界面上直接提示先登录。
 */
export function useExperienceBank(user: string | null, authReady: boolean) {
  const [bank, setBank] = useState<ExperienceBank>({ jobs: [], projects: [] })
  const [loading, setLoading] = useState(false)
  const [dirty, setDirty] = useState(false)
  /** 最新数据的同步引用：保存请求飞在路上时用户又改了，靠它判断 dirty 能不能清 */
  const bankRef = useRef(bank)
  bankRef.current = bank

  useEffect(() => {
    if (!authReady) return
    if (!user) {
      const empty = { jobs: [], projects: [] }
      bankRef.current = empty
      setBank(empty)
      setDirty(false)
      setLoading(false)
      return
    }

    let alive = true
    setLoading(true)
    loadExperiences()
      .then((next) => {
        if (!alive) return
        bankRef.current = next
        setBank(next)
        setDirty(false)
      })
      .catch(() => {
        // 后端没起也不影响编辑简历，只是经历库用不了
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [user, authReady])

  const update = useCallback((next: ExperienceBank) => {
    bankRef.current = next
    setBank(next)
    setDirty(true)
  }, [])

  const save = useCallback(async (): Promise<string> => {
    const payload = bankRef.current
    await saveExperiences(payload)
    if (bankRef.current === payload) setDirty(false)
    return '经历库已保存'
  }, [])

  return { bank, update, save, loading, dirty }
}
