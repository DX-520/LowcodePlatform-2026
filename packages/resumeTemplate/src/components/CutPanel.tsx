import type { CutSuggestion } from '../layout/cut'

type Props = {
  /** 还差多少像素 */
  overflow: number
  suggestions: CutSuggestion[]
  onCut: (s: CutSuggestion) => void
  /** 手机版：占屏幕的份额收窄，给表单让路 */
  compact?: boolean
  /** 嵌在「功能」页的卡片里：不再自带外边距 */
  embedded?: boolean
}

/**
 * 删减建议面板。只在"收到可读性下限还装不下"时出现。
 * 只给建议，不自动删——点「删掉」才动数据。
 */
const CutPanel = ({ overflow, suggestions, onCut, compact = false, embedded = false }: Props) => {
  if (suggestions.length === 0) return null

  const saved = suggestions.reduce((sum, s) => sum + s.height, 0)

  return (
    <div
      style={{
        padding: compact ? '8px 12px' : embedded ? 0 : '10px 14px 0',
        background: '#fff',
        flexShrink: 0,
        maxHeight: compact ? 176 : 170,
        overflowY: 'auto',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: '#b91c1c',
          marginBottom: 6,
        }}
      >
        还差 {overflow}px，建议删这 {suggestions.length} 条（共省 {saved}px）
      </div>

      {suggestions.map((s) => (
        <div
          key={s.id}
          style={{
            border: '1px solid #fecaca',
            borderRadius: 4,
            padding: 8,
            marginBottom: 6,
            background: '#fff',
          }}
        >
          <div style={{ fontSize: 12, color: '#666', marginBottom: 2 }}>
            {s.label}
          </div>
          <div style={{ fontSize: 12, color: '#333', marginBottom: 6 }}>
            {s.text.length > 46 ? `${s.text.slice(0, 46)}…` : s.text}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 11, color: '#999' }}>
              {s.reason} · 占 {s.height}px
            </span>
            <button
              onClick={() => onCut(s)}
              style={{
                fontSize: 11,
                padding: '2px 8px',
                border: '1px solid #fecaca',
                borderRadius: 4,
                background: '#fff',
                color: '#b91c1c',
                cursor: 'pointer',
              }}
            >
              删掉
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default CutPanel
