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
}

const hintStyle: CSSProperties = {
  fontSize: 11,
  lineHeight: 1.7,
  color: '#78716c',
  background: '#fafaf9',
  border: '1px solid #f5f5f4',
  borderRadius: 6,
  padding: '8px 10px',
  margin: '0 0 14px',
}

const sectionStyle: CSSProperties = {
  fontSize: 12,
  color: '#111',
  fontWeight: 600,
  margin: '16px 0 8px',
}

const ExperienceBankView = ({
  bank,
  onChange,
  onSave,
  saving,
  status,
  loggedIn,
}: Props) => {
  if (!loggedIn) {
    return (
      <p style={{ fontSize: 12, color: '#888', lineHeight: 1.8 }}>
        经历库要跟着账号走，登录后才能用。
        <br />
        没登录时，简历内容只存在这台电脑的浏览器里。
      </p>
    )
  }

  return (
    <div>
      <p style={hintStyle}>
        这里只放**真事**：公司、时间、项目、你做过什么。AI 不会改这里的字。
        <br />
        简历里的内容是从这里挑出来、再按岗位重写的；改这里不会影响已经生成的版本。
      </p>

      <div style={sectionStyle}>实习经历</div>
      <JobsForm
        jobs={bank.jobs}
        onChange={(jobs) => onChange({ ...bank, jobs })}
        jobIntention=""
      />

      <div style={sectionStyle}>项目经历</div>
      <ProjectsForm
        projects={bank.projects}
        onChange={(projects) => onChange({ ...bank, projects })}
        jobIntention=""
      />

      <button
        onClick={onSave}
        disabled={saving}
        style={{
          width: '100%',
          marginTop: 16,
          padding: '8px 0',
          fontSize: 13,
          border: '1px solid #111',
          borderRadius: 4,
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
        <p style={{ fontSize: 12, color: '#666', margin: '8px 0 0' }}>{status}</p>
      )}
    </div>
  )
}

export default ExperienceBankView
