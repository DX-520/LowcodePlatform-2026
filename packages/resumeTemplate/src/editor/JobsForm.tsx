import type { CSSProperties } from 'react'
import type { Job } from '../data/types'
import HighlightsEditor from './HighlightsEditor'

/**
 * 实习经历：可加一段、删一段；每段里的要点用 HighlightsEditor 增删改。
 */

const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: '#666',
  marginBottom: 4,
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  borderRadius: 4,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const cardStyle: CSSProperties = {
  border: '1px solid #eef0f2',
  borderRadius: 6,
  padding: 10,
  marginBottom: 12,
  background: '#fafafa',
}

const addButtonStyle: CSSProperties = {
  fontSize: 12,
  padding: '4px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 4,
  background: '#fff',
  cursor: 'pointer',
}

const removeButtonStyle: CSSProperties = {
  fontSize: 11,
  padding: '2px 6px',
  border: 'none',
  background: 'none',
  color: '#b91c1c',
  cursor: 'pointer',
}

type Props = {
  jobs: Job[]
  onChange: (next: Job[]) => void
  /** 目标岗位：AI 润色时作为上下文 */
  jobIntention: string
}

const JobsForm = ({ jobs, onChange, jobIntention }: Props) => {
  const update = (i: number, patch: Partial<Job>) =>
    onChange(jobs.map((j, idx) => (idx === i ? { ...j, ...patch } : j)))

  const remove = (i: number) => onChange(jobs.filter((_, idx) => idx !== i))

  const add = () =>
    onChange([
      ...jobs,
      {
        start: '',
        end: '',
        company: '',
        role: '',
        techStack: '',
        highlights: [],
      },
    ])

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 13, color: '#666' }}>
          共 {jobs.length} 段
        </span>
        <button onClick={add} style={addButtonStyle}>
          + 添加一段
        </button>
      </div>

      {jobs.length === 0 && (
        <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 10px' }}>
          还没有实习经历，点上面的「添加一段」。
        </p>
      )}

      {jobs.map((job, i) => (
        <div key={i} style={cardStyle}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 12, color: '#999' }}>第 {i + 1} 段</span>
            <button onClick={() => remove(i)} style={removeButtonStyle}>
              删除
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>开始</label>
              <input
                style={inputStyle}
                value={job.start}
                placeholder="2026.06"
                onChange={(e) => update(i, { start: e.target.value })}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>结束</label>
              <input
                style={inputStyle}
                value={job.end}
                placeholder="2026.09"
                onChange={(e) => update(i, { end: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>公司</label>
            <input
              style={inputStyle}
              value={job.company}
              onChange={(e) => update(i, { company: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>职位</label>
            <input
              style={inputStyle}
              value={job.role}
              onChange={(e) => update(i, { role: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>技术栈（留空则不显示）</label>
            <input
              style={inputStyle}
              value={job.techStack ?? ''}
              placeholder="Vue3 + TypeScript + Cesium"
              onChange={(e) => update(i, { techStack: e.target.value })}
            />
          </div>

          <HighlightsEditor
            highlights={job.highlights}
            onChange={(highlights) => update(i, { highlights })}
            jobIntention={jobIntention}
          />
        </div>
      ))}
    </div>
  )
}

export default JobsForm
