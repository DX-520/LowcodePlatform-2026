import type { CSSProperties } from 'react'
import type { Skill } from '../data/types'

/**
 * 专业技能：可以改、加一条、删一条。
 * 「引子」是冒号前那几个字（会加粗），留空就整行当正文。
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
  marginBottom: 10,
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
  skills: Skill[]
  onChange: (next: Skill[]) => void
}

const SkillsForm = ({ skills, onChange }: Props) => {
  const update = (i: number, patch: Partial<Skill>) =>
    onChange(skills.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))

  const remove = (i: number) => onChange(skills.filter((_, idx) => idx !== i))

  const add = () => onChange([...skills, { content: '' }])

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
          共 {skills.length} 条
        </span>
        <button onClick={add} style={addButtonStyle}>
          + 添加一条
        </button>
      </div>

      {skills.length === 0 && (
        <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 10px' }}>
          还没有技能，点上面的「添加一条」。
        </p>
      )}

      {skills.map((skill, i) => (
        <div key={i} style={cardStyle}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 12, color: '#999' }}>第 {i + 1} 条</span>
            <button onClick={() => remove(i)} style={removeButtonStyle}>
              删除
            </button>
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>引子（加粗，可留空）</label>
            <input
              style={inputStyle}
              value={skill.label ?? ''}
              placeholder="如：Vue生态"
              onChange={(e) => update(i, { label: e.target.value })}
            />
          </div>

          <div>
            <label style={labelStyle}>正文</label>
            <textarea
              style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }}
              value={skill.content}
              onChange={(e) => update(i, { content: e.target.value })}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export default SkillsForm
