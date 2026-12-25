import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { loadApiKey } from '../ai/apiKey'
import { generateForJob } from '../generate/generate'
import type { GenerateOutcome } from '../generate/generate'
import type { ExperienceBank, ResumeData } from '../data/types'

/**
 * 「按岗位生成」的弹窗。
 *
 * 输入岗位名（可选贴 JD）→ 从经历库里挑条目、改写、过事实校验
 * → 先给一份"选了哪几条、为什么"的预览，用户点头才应用到当前简历。
 */

type Props = {
  open: boolean
  resume: ResumeData
  bank: ExperienceBank
  /** 经历库还在从后端读取 */
  bankLoading: boolean
  loggedIn: boolean
  onClose: () => void
  onApply: (next: ResumeData) => void
  onNeedLogin: () => void
}

const GenerateDialog = ({
  open,
  resume,
  bank,
  bankLoading,
  loggedIn,
  onClose,
  onApply,
  onNeedLogin,
}: Props) => {
  const [jobIntention, setJobIntention] = useState('')
  const [jdText, setJdText] = useState('')
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [outcome, setOutcome] = useState<GenerateOutcome | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setJobIntention(resume.jobIntention)
    setJdText(resume.jdText ?? '')
    setOutcome(null)
    setError('')
    setProgress({ done: 0, total: 0 })
  }, [open, resume.jobIntention, resume.jdText])

  if (!open) return null

  const bankCount = bank.jobs.length + bank.projects.length
  const bulletCount =
    bank.jobs.reduce((n, j) => n + j.highlights.length, 0) +
    bank.projects.reduce((n, p) => n + p.highlights.length, 0)

  const run = async () => {
    if (!loggedIn) {
      onNeedLogin()
      return
    }
    if (bankLoading) {
      setError('经历库还在读取，稍等一下再生成')
      return
    }
    if (!jobIntention.trim()) {
      setError('先填一个目标岗位，比如「前端开发实习生」')
      return
    }
    if (bulletCount === 0) {
      setError('经历库还是空的。先去「经历库」页把做过的实习和项目录进去。')
      return
    }

    setRunning(true)
    setError('')
    setOutcome(null)
    try {
      const result = await generateForJob({
        resume,
        bank,
        jobIntention: jobIntention.trim(),
        jdText: jdText.trim(),
        apiKey: loadApiKey(),
        onProgress: (done, total) => setProgress({ done, total }),
      })
      setOutcome(result)
    } catch (err) {
      setError(`生成失败：${(err as Error).message}`)
    } finally {
      setRunning(false)
    }
  }

  const rewritten = outcome?.picks.filter((p) => p.changed).length ?? 0
  const blocked = outcome?.picks.filter((p) => !p.passed).length ?? 0

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
        padding: 16,
        boxSizing: 'border-box',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(620px, 100%)',
          maxHeight: '86vh',
          overflowY: 'auto',
          background: '#fff',
          borderRadius: 10,
          padding: 20,
          boxSizing: 'border-box',
          boxShadow: '0 20px 50px rgba(0,0,0,.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ margin: 0, fontSize: 16, color: '#111' }}>按岗位生成简历</h3>
          <button onClick={onClose} style={closeButton} title="关闭">
            ✕
          </button>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 12, color: '#777', lineHeight: 1.6 }}>
          从经历库（{bankCount} 段经历 / {bulletCount} 条要点）里，按这个岗位挑条目、改写表达，
          事实校验不通过的会保留原文。
        </p>

        <label style={labelStyle}>目标岗位</label>
        <input
          value={jobIntention}
          onChange={(e) => setJobIntention(e.target.value)}
          placeholder="前端开发实习生"
          style={inputStyle}
        />

        <label style={{ ...labelStyle, marginTop: 12 }}>
          JD（可留空；贴了会挑得更准）
        </label>
        <textarea
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          rows={5}
          placeholder="把招聘要求整段贴进来"
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }}
        />

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button
            onClick={() => void run()}
            disabled={running || bankLoading}
            style={{
              flex: 1,
              padding: '9px 0',
              fontSize: 14,
              border: 'none',
              borderRadius: 6,
              background: '#111',
              color: '#fff',
              cursor: running || bankLoading ? 'default' : 'pointer',
              opacity: running || bankLoading ? 0.6 : 1,
              fontFamily: 'inherit',
            }}
          >
            {running
              ? `生成中 ${progress.done}/${progress.total || '…'}`
              : bankLoading
                ? '经历库读取中…'
                : outcome
                  ? '重新生成'
                  : '开始生成'}
          </button>
        </div>

        {error && (
          <p style={{ margin: '12px 0 0', fontSize: 12, color: '#b91c1c', lineHeight: 1.6 }}>
            {error}
          </p>
        )}

        {outcome && (
          <div style={{ marginTop: 16 }}>
            <div
              style={{
                display: 'flex',
                gap: 12,
                fontSize: 12,
                color: '#555',
                padding: '8px 10px',
                background: '#f8fafc',
                borderRadius: 6,
                marginBottom: 10,
              }}
            >
              <span>选中 {outcome.picks.length} 条</span>
              <span>改写 {rewritten} 条</span>
              <span style={{ color: blocked ? '#b45309' : '#555' }}>
                事实被拦 {blocked} 条
              </span>
              <span>关键词 {outcome.keywords.length} 个</span>
            </div>

            <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid #eef0f2', borderRadius: 6 }}>
              {outcome.data.jobs.map((job, i) => (
                <div key={`j${i}`} style={{ padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>
                  <div style={{ fontSize: 12, color: '#111', fontWeight: 600 }}>
                    实习 · {job.company || '（未填公司）'} · {job.role}
                  </div>
                  {job.highlights.map((h, k) => (
                    <div key={k} style={{ fontSize: 11, color: '#555', marginTop: 3 }}>
                      <span style={{ color: h.factPassed ? '#15803d' : '#b45309' }}>
                        {h.factPassed ? '✓' : '!'}
                      </span>{' '}
                      {h.label}：{h.content}
                    </div>
                  ))}
                </div>
              ))}
              {outcome.data.projects.map((project, i) => (
                <div key={`p${i}`} style={{ padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>
                  <div style={{ fontSize: 12, color: '#111', fontWeight: 600 }}>
                    项目 · {project.name || '（未填名称）'} · {project.role}
                  </div>
                  {project.highlights.map((h, k) => (
                    <div key={k} style={{ fontSize: 11, color: '#555', marginTop: 3 }}>
                      <span style={{ color: h.factPassed ? '#15803d' : '#b45309' }}>
                        {h.factPassed ? '✓' : '!'}
                      </span>{' '}
                      {h.label}：{h.content}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                onClick={() => {
                  onApply(outcome.data)
                  onClose()
                }}
                style={{
                  flex: 1,
                  padding: '9px 0',
                  fontSize: 14,
                  border: 'none',
                  borderRadius: 6,
                  background: '#15803d',
                  color: '#fff',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                应用到当前简历
              </button>
              <button
                onClick={onClose}
                style={{
                  padding: '9px 16px',
                  fontSize: 13,
                  border: '1px solid #d1d5db',
                  borderRadius: 6,
                  background: '#fff',
                  color: '#555',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                取消
              </button>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 11, color: '#999', lineHeight: 1.6 }}>
              应用后会自动保存到当前版本，切版本或刷新都不会丢。不满意可以再生成一次。
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: '#666',
  marginBottom: 4,
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  borderRadius: 6,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const closeButton: CSSProperties = {
  marginLeft: 'auto',
  border: 'none',
  background: 'none',
  fontSize: 14,
  color: '#999',
  cursor: 'pointer',
}

export default GenerateDialog
