// 2026-12-05 起由 useResumeStore 取代（多了登录 / 游客两条路）。
// 这个文件保留不删：万一要回到"只读后端、不区分登录"的简单模式，改 App 一行就能用回它。
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadResume } from './api'
import { resume as localResume } from './resume'
import type { ResumeData } from './types'

/** 这一屏的简历是从哪来的 */
export type DataSource = 'loading' | 'db' | 'local'

/**
 * 简历数据的来源。
 *
 * 打开页面先用打包进来的 resume.json 垫着（瞬间能出画面，不会白屏），
 * 同时去问后端要数据库里的那份；要到了就换上，要不到就继续用本地那份。
 *
 * 这样"后端没起"不是白屏，而是"降级成本地示例数据"——
 * 答辩前万一手滑忘了开后端，页面还是能看能演示排版，只有保存会报错。
 */
export function useResumeSource() {
  const [data, setDataState] = useState<ResumeData>(localResume)
  const [source, setSource] = useState<DataSource>('loading')

  /** 用户一旦动过数据，就不让后端的旧数据把它盖掉 */
  const editedRef = useRef(false)

  const setData = useCallback((next: ResumeData) => {
    editedRef.current = true
    setDataState(next)
  }, [])

  useEffect(() => {
    let alive = true
    loadResume()
      .then((remote) => {
        if (!alive) return
        setSource('db')
        if (!editedRef.current) setDataState(remote)
      })
      .catch(() => {
        if (alive) setSource('local')
      })
    return () => {
      alive = false
    }
  }, [])

  return { data, setData, source }
}
