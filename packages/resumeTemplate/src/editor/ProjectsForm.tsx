import type { CSSProperties } from 'react'
import type { Project } from '../data/types'
import HighlightsEditor from './HighlightsEditor'

/**
 * 项目经历：结构跟实习一样，只是「公司」换成「项目名」，多一个仓库地址。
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
  projects: Project[]
  onChange: (next: Project[]) => void
  /** 目标岗位：AI 润色时作为上下文 */
  jobIntention: string
}

const ProjectsForm = ({ projects, onChange, jobIntention }: Props) => {
  const update = (i: number, patch: Partial<Project>) =>
    onChange(
      projects.map((p, idx) => (idx === i ? { ...p, ...patch } : p)),
    )

  const remove = (i: number) =>
    onChange(projects.filter((_, idx) => idx !== i))

  const add = () =>
    onChange([
      ...projects,
      {
        start: '',
        end: '',
        name: '',
        role: '',
        techStack: '',
        link: '',
        url: '',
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
          共 {projects.length} 个
        </span>
        <button onClick={add} style={addButtonStyle}>
          + 添加一个
        </button>
      </div>

      {projects.length === 0 && (
        <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 10px' }}>
          还没有项目，点上面的「添加一个」。
        </p>
      )}

      {projects.map((project, i) => (
        <div key={i} style={cardStyle}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 12, color: '#999' }}>第 {i + 1} 个</span>
            <button onClick={() => remove(i)} style={removeButtonStyle}>
              删除
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>开始</label>
              <input
                style={inputStyle}
                value={project.start}
                placeholder="2026.04"
                onChange={(e) => update(i, { start: e.target.value })}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>结束</label>
              <input
                style={inputStyle}
                value={project.end}
                placeholder="2026.05"
                onChange={(e) => update(i, { end: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>项目名</label>
            <input
              style={inputStyle}
              value={project.name}
              onChange={(e) => update(i, { name: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>角色</label>
            <input
              style={inputStyle}
              value={project.role}
              placeholder="开发"
              onChange={(e) => update(i, { role: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>技术栈（留空则不显示）</label>
            <input
              style={inputStyle}
              value={project.techStack ?? ''}
              onChange={(e) => update(i, { techStack: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>仓库地址（留空则不显示）</label>
            <input
              style={inputStyle}
              value={project.link ?? ''}
              placeholder="https://github.com/..."
              onChange={(e) => update(i, { link: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>项目地址（在线演示，留空则不显示）</label>
            <input
              style={inputStyle}
              value={project.url ?? ''}
              placeholder="http://你的服务器IP"
              onChange={(e) => update(i, { url: e.target.value })}
            />
          </div>

          <HighlightsEditor
            highlights={project.highlights}
            onChange={(highlights) => update(i, { highlights })}
            jobIntention={jobIntention}
          />
        </div>
      ))}
    </div>
  )
}

export default ProjectsForm
