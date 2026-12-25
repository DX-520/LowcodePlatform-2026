import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { ExperienceBank } from '../data/types'
import JobsForm from './JobsForm'
import ProjectsForm from './ProjectsForm'

/**
 * 经历库（事实层）的编辑页。
 *
 * 和「实习经历 / 项目经历」两页长得一样，但语义不同：
 * 这里存的是**事实原文**，AI 只读；简历里的那两页存的是**表述**，可以改写。
 * 改这里不会动已经生成的岗位版本（简历是快照）。
 */

type Props = {
  bank: ExperienceBank
  onChange: (next: ExperienceBank) => void
  onSave: () => void
  saving: boolean
  status: string
  loggedIn: boolean
  /** 正在从后端读经历库 */
  loading?: boolean
}

const hintStyle: CSSProperties = {
  fontSize: 11,
  lineHeight: 1.7,
  color: '#78716c',
  background: '#fafaf9',
  border: '1px solid #f5f5f4',
  borderRadius: 8,
  padding: '8px 10px',
  margin: '0 0 14px',
}

const subTabStyle = (active: boolean): CSSProperties => ({
  padding: '7px 0',
  marginRight: 18,
  marginBottom: -1,
  fontSize: 12,
  fontWeight: active ? 500 : 400,
  color: active ? '#111' : '#8a8a8a',
  background: 'none',
  border: 'none',
  borderBottom: active ? '1.5px solid #111' : '1.5px solid transparent',
  cursor: 'pointer',
  fontFamily: 'inherit',
  lineHeight: 1.4,
})

const ExperienceBankView = ({
  bank,
  onChange,
  onSave,
  saving,
  status,
  loggedIn,
  loading = false,
}: Props) => {
  /** 实习 / 项目分开两页看，和简历内容的习惯一致 */
  const [sub, setSub] = useState<'jobs' | 'projects'>('jobs')

  if (!loggedIn) {
    return (
      <p style={{ fontSize: 12, color: '#888', lineHeight: 1.8 }}>
        经历库要跟着账号走，登录后才能用。
        <br />
        没登录时，简历内容只存在这台电脑的浏览器里。
      </p>
    )
  }

  if (loading) {
    return (
      <p style={{ fontSize: 12, color: '#888', lineHeight: 1.8 }}>
        正在读取经历库…
      </p>
    )
  }

  return (
    <div>
      <p style={hintStyle}>
        这里只放<strong>真事</strong>：公司、时间、项目、你做过什么。AI 不会改这里的字。
        <br />
        简历里的内容是从这里挑出来、再按岗位重写的；改这里不会影响已经生成的版本。
      </p>

      <div style={{ display: 'flex', borderBottom: '1px solid #eee', marginBottom: 14 }}>
        <button onClick={() => setSub('jobs')} style={subTabStyle(sub === 'jobs')}>
          实习经历
        </button>
        <button onClick={() => setSub('projects')} style={subTabStyle(sub === 'projects')}>
          项目经历
        </button>
      </div>

      {sub === 'jobs' ? (
        <JobsForm
          jobs={bank.jobs}
          onChange={(jobs) => onChange({ ...bank, jobs })}
          jobIntention=""
        />
      ) : (
        <ProjectsForm
          projects={bank.projects}
          onChange={(projects) => onChange({ ...bank, projects })}
          jobIntention=""
        />
      )}

      <button
        onClick={onSave}
        disabled={saving}
        style={{
          width: '100%',
          height: 36,
          marginTop: 16,
          fontSize: 13,
          border: 'none',
          borderRadius: 8,
          background: '#111',
          color: '#fff',
          cursor: saving ? 'default' : 'pointer',
          opacity: saving ? 0.6 : 1,
          fontFamily: 'inherit',
        }}
      >
        {saving ? '保存中…' : '保存经历库'}
      </button>

      {status && (
        <p style={{ fontSize: 11, color: '#6b7280', margin: '8px 0 0' }}>{status}</p>
      )}
    </div>
  )
}

export default ExperienceBankView
