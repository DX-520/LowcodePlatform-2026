import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpError } from '../lib/http'
import { loadResume, saveResume } from './api'
import { emptyResume } from './emptyResume'
import { clearGuestDraft, readGuestDraft, writeGuestDraft } from './guest'
import type { ResumeData } from './types'

/** 这一屏的简历存在哪 */
export type DataSource = 'loading' | 'guest' | 'cloud'

type Options = {
  /** 当前登录的邮箱；没登录为 null */
  user: string | null
  /** 认证状态是否已经问清楚（没问清之前不要决定数据从哪来） */
  authReady: boolean
}

/**
 * 简历数据的唯一入口，分两条路：
 *
 * - 登录了：数据在 MySQL。打开就拉，保存就写，换电脑也有。
 * - 没登录：数据在浏览器 localStorage。刷新还在，清缓存就没——
 *   页面上常驻一条提示，登录后可以一键把草稿带进账号。
 *
 * 两条路之外的第三种状态是"加载中"，这时候先显示空白简历，
 * 不显示上一轮的旧数据，免得用户看到别人的内容一闪而过。
 */
export function useResumeStore({ user, authReady }: Options) {
  const [data, setDataState] = useState<ResumeData>(() => emptyResume())
  const [source, setSource] = useState<DataSource>('loading')
  /** 账号是空的，但浏览器里躺着游客草稿——问用户要不要带进来 */
  const [guestDraftWaiting, setGuestDraftWaiting] = useState(false)

  /** 用户在加载完成前就开始改，就不让后到的数据盖掉它 */
  const editedRef = useRef(false)

  const setData = useCallback((next: ResumeData) => {
    editedRef.current = true
    setDataState(next)
  }, [])

  useEffect(() => {
    if (!authReady) return
    let alive = true
    editedRef.current = false
    setGuestDraftWaiting(false)

    if (!user) {
      // 游客：浏览器里有什么就用什么
      setDataState(readGuestDraft() ?? emptyResume())
      setSource('guest')
      return
    }

    loadResume()
      .then((remote) => {
        if (!alive) return
        setDataState(remote)
        setSource('cloud')
      })
      .catch((err: unknown) => {
        if (!alive) return
        if (err instanceof HttpError && err.code === 'NO_RESUME') {
          // 新账号：空白开始；若本地有游客草稿，提示可以导入
          setSource('cloud')
          setGuestDraftWaiting(readGuestDraft() !== null)
          if (!editedRef.current) setDataState(emptyResume())
          return
        }
        // 后端挂了或没登录，退回游客模式，至少还能用
        setSource('guest')
        if (!editedRef.current) setDataState(readGuestDraft() ?? emptyResume())
      })

    return () => {
      alive = false
    }
  }, [user, authReady])

  /** 保存；返回一句给用户看的结果，成功失败都用它 */
  const save = useCallback(async (): Promise<string> => {
    if (user) {
      await saveResume(data)
      return '已保存到云端'
    }
    writeGuestDraft(data)
    return '已保存在本机浏览器（登录后可长期保存）'
  }, [user, data])

  /** 把游客草稿搬进账号：写云端，本地那份清掉，免得两份不一致 */
  const importGuestDraft = useCallback(async () => {
    const draft = readGuestDraft()
    if (!draft) return
    await saveResume(draft)
    setDataState(draft)
    clearGuestDraft()
    setGuestDraftWaiting(false)
  }, [])

  return {
    data,
    setData,
    source,
    save,
    guestDraftWaiting,
    importGuestDraft,
  }
}
