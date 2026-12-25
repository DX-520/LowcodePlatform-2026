import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { ResumeSummary } from '../data/types'

/**
 * 岗位版本：一个岗位一份简历。放在「功能」页里。
 *
 * 切换版本不会自动保存——用户自己决定什么时候点保存。
 * 新建默认是"复制当前这份"，因为大多数人是在上一版基础上改。
 */

type Props = {
  versions: ResumeSummary[]
  currentId: number | null
  onSwitch: (id: number) => void
  onCreate: (title: string, copyFromId?: number) => Promise<unknown>
  onDelete: (id: number) => Promise<unknown>
  /** 没登录时不能管理版本 */
  loggedIn: boolean
}

const smallButton: CSSProperties = {
  flexShrink: 0,
  height: 30,
  padding: '0 10px',
  fontSize: 11,
  border: '1px solid #e5e7eb',
  borderRadius: 8,
  background: '#fff',
  color: '#555',
  cursor: 'pointer',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}

const inputStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: 30,
  padding: '0 8px',
  fontSize: 12,
  border: '1px solid #e5e7eb',
  borderRadius: 8,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  background: '#fff',
}

const VersionBar = ({
  versions,
  currentId,
  onSwitch,
  onCreate,
  onDelete,
  loggedIn,
}: Props) => {
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!loggedIn) return null

  const create = async () => {
    if (busy) return
    const name = title.trim() || '新版本'
    setBusy(true)
    setError('')
    try {
      await onCreate(name, currentId ?? undefined)
      setTitle('')
      setCreating(false)
    } catch (err) {
      setError(`新建版本失败：${(err as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (currentId === null || busy) return
    const current = versions.find((v) => v.id === currentId)
    if (
      !window.confirm(
        `删除「${current?.title ?? '当前版本'}」？删了就找不回来了。`,
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    try {
      await onDelete(currentId)
    } catch (err) {
      setError(`删除版本失败：${(err as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {creating ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            autoFocus
            value={title}
            placeholder="如：前端实习版"
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create()
              if (e.key === 'Escape' && !busy) setCreating(false)
            }}
            style={inputStyle}
          />
          <button onClick={() => void create()} disabled={busy} style={smallButton}>
            {busy ? '…' : '建'}
          </button>
          <button
            onClick={() => setCreating(false)}
            disabled={busy}
            style={smallButton}
          >
            取消
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <select
            value={currentId ?? ''}
            onChange={(e) => {
              if (e.target.value) onSwitch(Number(e.target.value))
            }}
            style={inputStyle}
          >
            {versions.length === 0 && <option value="">暂无版本</option>}
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.jobIntention ? ` · ${v.jobIntention}` : ''}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              setError('')
              setCreating(true)
            }}
            style={smallButton}
            title="新建一个岗位版本（复制当前内容）"
          >
            新建
          </button>
          <button
            onClick={() => void remove()}
            disabled={busy}
            style={smallButton}
            title="删除当前版本"
          >
            删除
          </button>
        </div>
      )}

      {error && (
        <p
          style={{
            margin: '6px 0 0',
            fontSize: 11,
            color: '#b91c1c',
            lineHeight: 1.5,
          }}
        >
          {error}
        </p>
      )}
    </div>
  )
}

export default VersionBar
