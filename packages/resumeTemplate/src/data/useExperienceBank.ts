import { useCallback, useEffect, useState } from 'react'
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

  useEffect(() => {
    if (!authReady) return
    if (!user) {
      setBank({ jobs: [], projects: [] })
      setDirty(false)
      return
    }

    let alive = true
    setLoading(true)
    loadExperiences()
      .then((next) => {
        if (!alive) return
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
    setBank(next)
    setDirty(true)
  }, [])

  const save = useCallback(async (): Promise<string> => {
    await saveExperiences(bank)
    setDirty(false)
    return '经历库已保存'
  }, [bank])

  return { bank, update, save, loading, dirty }
}
