import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { ResumeSummary } from '../data/types'

/**
 * 版本条：一个岗位一份简历。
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

  if (!loggedIn) return null

  const create = async () => {
    const name = title.trim() || '新版本'
    await onCreate(name, currentId ?? undefined)
    setTitle('')
    setCreating(false)
  }

  const remove = async () => {
    if (currentId === null) return
    const current = versions.find((v) => v.id === currentId)
    if (!window.confirm(`删除「${current?.title ?? '当前版本'}」？删了就找不回来了。`)) return
    await onDelete(currentId)
  }

  return (
    <div
      style={{
        padding: '8px 20px',
        borderBottom: '1px solid #eee',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
        background: '#fafafa',
      }}
    >
      <span style={{ fontSize: 12, color: '#666' }}>岗位版本</span>

      {creating ? (
        <>
          <input
            autoFocus
            value={title}
            placeholder="如：前端实习版"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create()
              if (e.key === 'Escape') setCreating(false)
            }}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '3px 6px',
              fontSize: 12,
              border: '1px solid #d1d5db',
              borderRadius: 4,
              fontFamily: 'inherit',
            }}
          />
          <button onClick={() => void create()} style={smallButton}>
            建
          </button>
          <button onClick={() => setCreating(false)} style={smallButton}>
            取消
          </button>
        </>
      ) : (
        <>
          <select
            value={currentId ?? ''}
            onChange={(e) => onSwitch(Number(e.target.value))}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '3px 4px',
              fontSize: 12,
              border: '1px solid #d1d5db',
              borderRadius: 4,
              background: '#fff',
              fontFamily: 'inherit',
            }}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.jobIntention ? ` · ${v.jobIntention}` : ''}
              </option>
            ))}
          </select>
          <button onClick={() => setCreating(true)} style={smallButton} title="新建一个岗位版本">
            ＋
          </button>
          <button onClick={() => void remove()} style={smallButton} title="删除当前版本">
            删除
          </button>
        </>
      )}
    </div>
  )
}

const smallButton: CSSProperties = {
  flexShrink: 0,
  padding: '3px 8px',
  fontSize: 11,
  border: '1px solid #d1d5db',
  borderRadius: 4,
  background: '#fff',
  color: '#555',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export default VersionBar
