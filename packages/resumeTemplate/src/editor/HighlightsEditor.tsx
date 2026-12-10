import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { Highlight } from '../data/types'
import RewriteDialog from '../components/RewriteDialog'

/**
 * 要点编辑器：实习和项目共用。
 * 一条要点 = 小标题（加粗）+ 内容，可加、可删、可改。
 */

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  borderRadius: 4,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const itemStyle: CSSProperties = {
  border: '1px solid #eceff3',
  borderRadius: 6,
  padding: 8,
  marginBottom: 8,
  background: '#fff',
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

const aiButtonStyle: CSSProperties = {
  fontSize: 11,
  padding: '2px 8px',
  border: '1px solid #bfdbfe',
  borderRadius: 4,
  background: '#eff6ff',
  color: '#1d4ed8',
  cursor: 'pointer',
}

/** 「源」：这条表述来自经历库，能点回事实原文 */
const sourceTagStyle: CSSProperties = {
  marginLeft: 6,
  padding: '0 4px',
  fontSize: 10,
  borderRadius: 3,
  background: '#ecfdf5',
  color: '#047857',
  border: '1px solid #a7f3d0',
}

/** 改写被事实校验挡下来了，保留的是原文 */
const warnTagStyle: CSSProperties = {
  marginLeft: 6,
  padding: '0 4px',
  fontSize: 10,
  borderRadius: 3,
  background: '#fffbeb',
  color: '#b45309',
  border: '1px solid #fde68a',
}

type Props = {
  highlights: Highlight[]
  onChange: (next: Highlight[]) => void
  /** 目标岗位：AI 润色时作为上下文 */
  jobIntention: string
}

const HighlightsEditor = ({ highlights, onChange, jobIntention }: Props) => {
  // 正在润色第几条（null 表示没开弹窗）
  const [aiIndex, setAiIndex] = useState<number | null>(null)
  const update = (i: number, patch: Partial<Highlight>) =>
    onChange(
      highlights.map((h, idx) => (idx === i ? { ...h, ...patch } : h)),
    )

  const remove = (i: number) =>
    onChange(highlights.filter((_, idx) => idx !== i))

  const add = () => onChange([...highlights, { label: '', content: '' }])

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 12, color: '#666' }}>
          要点（共 {highlights.length} 条）
        </span>
        <button onClick={add} style={addButtonStyle}>
          + 添加要点
        </button>
      </div>

      {highlights.map((h, i) => (
        <div key={i} style={itemStyle}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 11, color: '#aaa' }}>
              要点 {i + 1}
              {h.sourceBulletId !== undefined && (
                <span
                  style={sourceTagStyle}
                  title={`来自经历库的要点 #${h.sourceBulletId}`}
                >
                  源
                </span>
              )}
              {h.factPassed === false && (
                <span
                  style={warnTagStyle}
                  title="这条改写没通过事实校验，系统保留了原文"
                >
                  未过校验
                </span>
              )}
            </span>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button onClick={() => setAiIndex(i)} style={aiButtonStyle}>
                AI 润色
              </button>
              <button onClick={() => remove(i)} style={removeButtonStyle}>
                删除
              </button>
            </div>
          </div>

          <input
            style={{ ...inputStyle, marginBottom: 6 }}
            value={h.label}
            placeholder="小标题，如：告警功能开发"
            onChange={(e) => update(i, { label: e.target.value })}
          />
          <textarea
            style={{ ...inputStyle, minHeight: 52, resize: 'vertical' }}
            value={h.content}
            placeholder="这一条具体做了什么"
            onChange={(e) => update(i, { content: e.target.value })}
          />
        </div>
      ))}

      {aiIndex !== null && highlights[aiIndex] && (
        <RewriteDialog
          original={highlights[aiIndex].content}
          jobIntention={jobIntention}
          onApply={(text) => update(aiIndex, { content: text })}
          onClose={() => setAiIndex(null)}
        />
      )}
    </div>
  )
}

export default HighlightsEditor
