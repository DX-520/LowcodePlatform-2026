import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { MODEL, rewriteOne } from '../ai/rewrite'
import { checkFacts } from '../ai/factCheck'
import { loadApiKey, saveApiKey } from '../ai/apiKey'

type Props = {
  /** 要点原文 */
  original: string
  /** 目标岗位，给模型当上下文（但不许据此补事实） */
  jobIntention: string
  onApply: (text: string) => void
  onClose: () => void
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

const boxStyle: CSSProperties = {
  padding: 10,
  borderRadius: 6,
  fontSize: 13,
  lineHeight: 1.6,
  whiteSpace: 'pre-wrap',
  background: '#f9fafb',
  border: '1px solid #eef0f2',
}

/**
 * AI 润色弹窗：左边原文、右边改写，逐条比对事实。
 * 只有「改写里没有原文没有的事实」才允许采用——这是这条功能存在的理由。
 */
const RewriteDialog = ({ original, jobIntention, onApply, onClose }: Props) => {
  const [key, setKey] = useState(() => loadApiKey())
  const [keyInput, setKeyInput] = useState('')
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<'model' | 'demo' | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const run = async (apiKey: string) => {
    setLoading(true)
    setError('')
    const result = await rewriteOne(original, apiKey || undefined, jobIntention)
    setDraft(result.text)
    setMode(result.mode)
    if (result.error) setError(result.error)
    setLoading(false)
  }

  /** StrictMode 开发环境 effect 会跑两遍：只发一次请求，别重复扣调用额度 */
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void run(loadApiKey())
    // 只在打开时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const check = checkFacts(original, draft)
  const canApply = !loading && check.passed && draft.trim().length > 0

  const handleSaveKey = () => {
    const trimmed = keyInput.trim()
    saveApiKey(trimmed)
    setKey(trimmed)
    setKeyInput(trimmed)
    void run(trimmed)
  }

  const handleClearKey = () => {
    saveApiKey('')
    setKey('')
    void run('')
  }

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          // 手机上别顶满屏，两边各留 12px
          width: 'min(620px, calc(100vw - 24px))',
          maxHeight: '88vh',
          overflowY: 'auto',
          background: '#fff',
          borderRadius: 8,
          padding: 20,
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 4,
          }}
        >
          <strong style={{ fontSize: 16 }}>AI 润色</strong>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'none',
              fontSize: 18,
              cursor: 'pointer',
              color: '#999',
            }}
          >
            ×
          </button>
        </div>

        <div style={{ fontSize: 12, color: '#999', marginBottom: 12 }}>
          {loading
            ? '正在润色…'
            : mode === 'model'
              ? `已调用 DeepSeek（${MODEL}）`
              : '演示模式：只用规则润色，没有调用模型'}
        </div>

        {error && (
          <div style={{ fontSize: 12, color: '#b45309', marginBottom: 10 }}>
            {error}
          </div>
        )}

        {!key && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              style={inputStyle}
              type="password"
              value={keyInput}
              placeholder="粘贴 DeepSeek API Key（可选，只存本机浏览器）"
              onChange={(e) => setKeyInput(e.target.value)}
            />
            <button
              onClick={handleSaveKey}
              disabled={!keyInput.trim()}
              style={{
                flexShrink: 0,
                fontSize: 12,
                padding: '0 12px',
                border: '1px solid #111',
                borderRadius: 4,
                background: '#111',
                color: '#fff',
                cursor: 'pointer',
                opacity: keyInput.trim() ? 1 : 0.4,
              }}
            >
              使用
            </button>
          </div>
        )}

        {key && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: '#888',
              marginBottom: 12,
            }}
          >
            <span>已使用本机保存的 API Key</span>
            <button
              onClick={handleClearKey}
              style={{
                border: 'none',
                background: 'none',
                color: '#b91c1c',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              清除
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>
              原文
            </div>
            <div style={boxStyle}>{original}</div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>
              改写（可以直接改）
            </div>
            <textarea
              style={{ ...boxStyle, minHeight: 120, resize: 'vertical' }}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          {check.passed ? (
            <div style={{ fontSize: 12, color: '#15803d' }}>
              ✓ 没有新增事实（共识别 {check.totalFacts} 个事实）
            </div>
          ) : (
            <div style={{ fontSize: 12, color: '#b91c1c' }}>
              ✗ 改写里出现了原文没有的事实，不能采用：
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {check.violations.map((v, i) => (
                  <li key={i}>
                    {v.kind}：{v.value}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 16,
          }}
        >
          <button
            onClick={onClose}
            style={{
              fontSize: 13,
              padding: '7px 14px',
              borderRadius: 4,
              border: '1px solid #d1d5db',
              background: '#fff',
              cursor: 'pointer',
            }}
          >
            放弃
          </button>
          <button
            onClick={() => void run(key)}
            disabled={loading}
            style={{
              fontSize: 13,
              padding: '7px 14px',
              borderRadius: 4,
              border: '1px solid #d1d5db',
              background: '#fff',
              cursor: loading ? 'default' : 'pointer',
              opacity: loading ? 0.5 : 1,
            }}
          >
            重新润色
          </button>
          <button
            onClick={() => {
              onApply(draft.trim())
              onClose()
            }}
            disabled={!canApply}
            style={{
              fontSize: 13,
              padding: '7px 14px',
              borderRadius: 4,
              border: 'none',
              background: '#111',
              color: '#fff',
              cursor: canApply ? 'pointer' : 'default',
              opacity: canApply ? 1 : 0.35,
            }}
          >
            采用
          </button>
        </div>
      </div>
    </div>
  )
}

export default RewriteDialog
