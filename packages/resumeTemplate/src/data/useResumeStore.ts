import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createResumeApi,
  deleteResumeApi,
  loadResumeById,
  loadResumeList,
  saveResumeById,
  setDefaultResumeApi,
} from './api'
import { emptyResume } from './emptyResume'
import { clearGuestDraft, readGuestDraft, writeGuestDraft } from './guest'
import type { ResumeData, ResumeSummary } from './types'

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
 * - 登录了：数据在 MySQL，一个岗位一份，可切换 / 新建 / 删除。
 * - 没登录：数据在浏览器 localStorage。刷新还在，清缓存就没——
 *   页面上常驻一条提示，登录后可以一键把草稿带进账号。
 *
 * 两条路之外的第三种状态是"加载中"，这时候先显示空白简历，
 * 不显示上一轮的旧数据，免得用户看到别人的内容一闪而过。
 */
export function useResumeStore({ user, authReady }: Options) {
  const [data, setDataState] = useState<ResumeData>(() => emptyResume())
  const [source, setSource] = useState<DataSource>('loading')
  const [versions, setVersions] = useState<ResumeSummary[]>([])
  const [currentId, setCurrentId] = useState<number | null>(null)
  /** 有没有还没保存到云端的改动——切版本前要靠它决定"先存再切" */
  const [dirty, setDirty] = useState(false)
  /** 账号是空的，但浏览器里躺着游客草稿——问用户要不要带进来 */
  const [guestDraftWaiting, setGuestDraftWaiting] = useState(false)

  /** 用户在加载完成前就开始改，就不让后到的数据盖掉它 */
  const editedRef = useRef(false)
  /** 最新数据的同步引用：保存请求飞在路上时用户又改了，靠它判断 dirty 能不能清 */
  const dataRef = useRef(data)
  dataRef.current = data
  /**
   * 新账号首次进入要 POST 建一份简历。React StrictMode 在开发环境会把
   * effect 连跑两遍，两遍都读到"列表为空"就会建出两份；按用户记住这次
   * 创建请求，第二遍复用它。
   */
  const createOnceRef = useRef<{ user: string; promise: Promise<ResumeData> } | null>(
    null,
  )

  const applyData = useCallback((next: ResumeData) => {
    dataRef.current = next
    setDataState(next)
  }, [])

  const setData = useCallback((next: ResumeData) => {
    editedRef.current = true
    dataRef.current = next
    setDirty(true)
    setDataState(next)
  }, [])

  /** 拉版本列表 + 打开某一份（不传就打开默认的） */
  const openVersion = useCallback(
    async (resumeId?: number) => {
      const list = await loadResumeList()
      setVersions(list)
      const target = resumeId ?? list[0]?.id
      if (target === undefined) return null
      const loaded = await loadResumeById(target)
      applyData(loaded)
      setCurrentId(loaded.id ?? target)
      setDirty(false)
      return loaded
    },
    [applyData],
  )

  useEffect(() => {
    if (!authReady) return
    let alive = true
    editedRef.current = false
    setGuestDraftWaiting(false)
    setCurrentId(null)
    setVersions([])

    if (!user) {
      // 游客：浏览器里有什么就用什么
      const next = readGuestDraft() ?? emptyResume()
      dataRef.current = next
      setDataState(next)
      setDirty(false)
      setSource('guest')
      return
    }

    ;(async () => {
      try {
        const list = await loadResumeList()
        if (!alive) return

        if (list.length === 0) {
          // 新账号：先建一份空白简历，顺手把游客草稿的问询挂起来
          if (createOnceRef.current?.user !== user) {
            const promise = createResumeApi({ title: '我的简历' })
            createOnceRef.current = { user, promise }
            // 创建失败就别把它缓存成"永远失败"
            promise.catch(() => {
              if (createOnceRef.current?.promise === promise) {
                createOnceRef.current = null
              }
            })
          }
          const created = await createOnceRef.current.promise
          if (!alive) return
          setVersions([
            {
              id: created.id!,
              title: created.title ?? '我的简历',
              jobIntention: created.jobIntention,
              isDefault: true,
              updatedAt: '',
            },
          ])
          setCurrentId(created.id ?? null)
          const draft = readGuestDraft()
          setGuestDraftWaiting(draft !== null)
          if (!editedRef.current) {
            const next = draft ?? created
            dataRef.current = next
            setDataState(next)
          }
          setSource('cloud')
          return
        }

        const loaded = await loadResumeById(list[0].id)
        if (!alive) return
        setVersions(list)
        setCurrentId(loaded.id ?? list[0].id)
        if (!editedRef.current) {
          dataRef.current = loaded
          setDataState(loaded)
          setDirty(false)
        }
        setSource('cloud')
      } catch {
        if (!alive) return
        // 后端挂了，退回本机模式，至少还能用
        setSource('guest')
        if (!editedRef.current) {
          const next = readGuestDraft() ?? emptyResume()
          dataRef.current = next
          setDataState(next)
          setDirty(false)
        }
      }
    })()

    return () => {
      alive = false
    }
  }, [user, authReady])

  /** 保存；返回一句给用户看的结果，成功失败都用它 */
  const save = useCallback(
    async (override?: ResumeData): Promise<string> => {
      const payload = override ?? dataRef.current
      if (user && currentId !== null) {
        await saveResumeById(currentId, payload)
        // 请求飞在路上时用户又改了：不能清 dirty，否则界面显示"已保存"但还有改动没落库
        if (dataRef.current === payload) {
          setDirty(false)
          editedRef.current = false
        }
        // 标题/求职意向改了，列表也要跟着新
        await loadResumeList().then(setVersions).catch(() => {})
        return '已保存到云端'
      }
      if (user) {
        if (source === 'loading') {
          throw new Error('账号里的简历还在加载，稍等一下再保存')
        }
        // 登录了但后端连不上（启动时降级到本机）：别假装存进了云端
        writeGuestDraft(payload)
        if (dataRef.current === payload) setDirty(false)
        return '云端暂时连不上，已先保存在本机浏览器'
      }
      writeGuestDraft(payload)
      if (dataRef.current === payload) setDirty(false)
      return '已保存在本机浏览器（登录后可长期保存）'
    },
    [user, currentId, source],
  )

  /**
   * 切换版本。
   *
   * 关键：切之前先把当前这份存掉。否则用户刚改完（比如刚"按岗位生成"）
   * 一换版本，内存里的内容就被数据库里的旧数据盖掉了——看起来像"白做了"。
   */
  const switchVersion = useCallback(
    async (id: number) => {
      if (id === currentId) return
      if (dirty) {
        try {
          await save()
        } catch (err) {
          const ok = window.confirm(
            `当前版本保存失败（${(err as Error).message}），切走会丢失改动。仍然切换？`,
          )
          if (!ok) return
        }
      }
      const loaded = await loadResumeById(id)
      // 记住这次切换：把选中的版本设为默认，刷新后仍打开它，而不是跳回上一份默认
      await setDefaultResumeApi(id).catch(() => {})
      applyData({ ...loaded, isDefault: true })
      setCurrentId(loaded.id ?? id)
      setVersions((prev) =>
        prev
          .map((v) => ({ ...v, isDefault: v.id === id }))
          // 默认版本排最前，与后端 listResumes 的顺序保持一致
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault)),
      )
      editedRef.current = false
      setDirty(false)
    },
    [currentId, dirty, save, applyData],
  )

  /** 新建版本；copyFromId 有值时复制那一份的内容 */
  const createVersion = useCallback(
    async (title: string, copyFromId?: number) => {
      // 先在"复制来源"之前把当前改动存掉，否则复制到的是数据库里的旧版本
      if (dirty) await save()
      const created = await createResumeApi({ title, copyFromId })
      await openVersion(created.id)
      return created
    },
    [dirty, save, openVersion],
  )

  /** 删除版本；删的是当前这份就自动打开另一份 */
  const removeVersion = useCallback(
    async (id: number) => {
      await deleteResumeApi(id)
      const remaining = await loadResumeList().catch(() => [])
      if (id !== currentId) {
        // 删的是别的版本：只更新列表，当前正在编辑的内容和未保存改动都不动
        setVersions(remaining)
        return
      }
      if (remaining.length === 0) {
        const created = await createResumeApi({ title: '我的简历' })
        await openVersion(created.id)
        return
      }
      await openVersion(remaining[0].id)
    },
    [currentId, openVersion],
  )

  /** 把游客草稿搬进账号：写云端，本地那份清掉，免得两份不一致 */
  const importGuestDraft = useCallback(async () => {
    const draft = readGuestDraft()
    if (!draft || currentId === null) return
    await saveResumeById(currentId, { ...draft, id: currentId })
    applyData({ ...draft, id: currentId })
    setDirty(false)
    clearGuestDraft()
    setGuestDraftWaiting(false)
    await loadResumeList().then(setVersions).catch(() => {})
  }, [currentId, applyData])

  /** 重新拉一遍版本列表（新建/删除后调用） */
  const refreshVersions = useCallback(async () => {
    setVersions(await loadResumeList())
  }, [])

  return {
    data,
    setData,
    source,
    save,
    /** 有没保存的改动 */
    dirty,
    versions,
    currentId,
    switchVersion,
    createVersion,
    removeVersion,
    refreshVersions,
    guestDraftWaiting,
    importGuestDraft,
  }
}
