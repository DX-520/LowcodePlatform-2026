import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, DragEvent, ReactNode } from 'react'
import { loadApiKey, saveApiKey } from '../ai/apiKey'
import type { ResumeData } from '../data/types'
import { buildImportedResume } from '../importer/apply'
import { ACCEPT_ATTR, checkImportFile, extractTextFromFile } from '../importer/extractText'
import { recognizeResumeText } from '../importer/index'
import type { RecognizeResult } from '../importer/index'

/**
 * 「导入旧简历」弹窗。
 *
 * 拖入 PDF / Word(.docx) / TXT / Markdown / 图片，或者把整段简历文字粘贴进来，
 * 识别出姓名、联系方式、教育背景、技能、实习、项目，**自动填入当前简历并保存**。
 * 没有文字层的 PDF（扫描件、文字转曲线的 PDF）和图片会先走本地 OCR（tesseract.js）。
 *
 * 填错了可以「撤销导入」，简历恢复到导入前的内容。
 */

type Props = {
  open: boolean
  resume: ResumeData
  /** 全局拖拽拿到的文件：打开弹窗时直接开始识别 */
  initialFile?: File | null
  onClose: () => void
  /** 填入 / 撤销：App 负责 setData + 保存，返回一句保存结果（如「已保存到云端」） */
  onApply: (next: ResumeData, message: string) => Promise<string>
}

type Phase = 'idle' | 'working' | 'done'

const ImportDialog = ({ open, resume, initialFile, onClose, onApply }: Props) => {
  const [phase, setPhase] = useState<Phase>('idle')
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [text, setText] = useState('')
  const [result, setResult] = useState<RecognizeResult | null>(null)
  const [applied, setApplied] = useState<{ prev: ResumeData; saveMessage: string } | null>(null)
  const [zoneDragging, setZoneDragging] = useState(false)
  const [key, setKey] = useState(() => loadApiKey())
  const [keyInput, setKeyInput] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)
  /** 每次识别 / 关闭都 +1；异步回来发现对不上就丢弃，避免关掉弹窗后还去改简历 */
  const runIdRef = useRef(0)
  const resumeRef = useRef(resume)
  resumeRef.current = resume

  const recognizeAndApply = async (rawText: string, ocrNotice = '') => {
    const runId = ++runIdRef.current
    setPhase('working')
    setError('')
    setNotice('')
    setResult(null)
    setApplied(null)
    setStage('正在读取文字…')
    try {
      const res = await recognizeResumeText(rawText, {
        apiKey: key.trim() || undefined,
        onStage: (s) => {
          if (runIdRef.current === runId) setStage(s)
        },
      })
      if (runIdRef.current !== runId) return
      const prev = resumeRef.current
      const next = buildImportedResume(prev, res.data)
      if (ocrNotice) {
        res.notice = res.notice ? `${ocrNotice}。${res.notice}` : ocrNotice
      }
      if (runIdRef.current === runId) setStage('正在填入当前简历…')
      let saveMessage = ''
      try {
        saveMessage = await onApply(next, '已从旧简历识别并填入')
      } catch (err) {
        saveMessage = `保存失败：${(err as Error).message}`
      }
      if (runIdRef.current !== runId) return
      setResult(res)
      setApplied({ prev, saveMessage })
      setPhase('done')
    } catch (err) {
      if (runIdRef.current !== runId) return
      setError((err as Error).message || '识别失败')
      setPhase('idle')
    }
  }

  const runFile = async (file: File) => {
    const problem = checkImportFile(file)
    if (problem) {
      setPhase('idle')
      setError(problem)
      return
    }
    const runId = ++runIdRef.current
    setPhase('working')
    setError('')
    setNotice('')
    setResult(null)
    setApplied(null)
    setStage(`正在读取「${file.name}」…`)
    try {
      const extracted = await extractTextFromFile(file, {
        onStage: (s) => {
          if (runIdRef.current === runId) setStage(s)
        },
      })
      if (runIdRef.current !== runId) return
      const ocrNotice = extracted.ocr
        ? '这份文件没有文字层，文字是用本地图片识别（OCR）认出来的，可能有错字，请对照预览核对'
        : ''
      await recognizeAndApply(extracted.text, ocrNotice)
    } catch (err) {
      if (runIdRef.current !== runId) return
      setError((err as Error).message || '读取文件失败')
      setPhase('idle')
    }
  }

  // 打开 / 拖入新文件：重置界面，有初始文件就直接开始
  useEffect(() => {
    if (!open) return
    runIdRef.current += 1
    setPhase('idle')
    setStage('')
    setError('')
    setNotice('')
    setText('')
    setResult(null)
    setApplied(null)
    setZoneDragging(false)
    setKey(loadApiKey())
    setKeyInput('')
    if (initialFile) void runFile(initialFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'working') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, phase, onClose])

  if (!open) return null

  const handleClose = () => {
    // 关掉弹窗后，飞在路上的识别 / 保存结果全部作废
    runIdRef.current += 1
    onClose()
  }

  const handleSaveKey = () => {
    const trimmed = keyInput.trim()
    if (!trimmed) return
    saveApiKey(trimmed)
    setKey(trimmed)
    setKeyInput('')
  }

  const handleClearKey = () => {
    saveApiKey('')
    setKey('')
    setKeyInput('')
  }

  const handleUndo = async () => {
    if (!applied) return
    const prev = applied.prev
    const runId = ++runIdRef.current
    try {
      await onApply(prev, '已撤销旧简历导入')
      if (runIdRef.current !== runId) return
      setPhase('idle')
      setResult(null)
      setApplied(null)
      setError('')
      setNotice('已撤销导入，简历恢复为导入前的内容')
    } catch (err) {
      if (runIdRef.current !== runId) return
      setError(`撤销失败：${(err as Error).message}`)
    }
  }

  const resetToIdle = () => {
    runIdRef.current += 1
    setPhase('idle')
    setStage('')
    setError('')
    setNotice('')
    setText('')
    setResult(null)
    setApplied(null)
  }

  const onZoneDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    if (!zoneDragging) setZoneDragging(true)
  }

  const onZoneDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setZoneDragging(true)
  }

  const onZoneDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setZoneDragging(false)
  }

  const onZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setZoneDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void runFile(file)
  }

  const onFilePicked = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file) void runFile(file)
  }

  return (
    <div
      className="no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && phase !== 'working') handleClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div
        data-import-dialog
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(640px, 100%)',
          maxHeight: '88vh',
          overflowY: 'auto',
          background: '#fff',
          borderRadius: 12,
          padding: 20,
          boxSizing: 'border-box',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ margin: 0, fontSize: 16, color: '#111' }}>导入旧简历</h3>
          <button
            onClick={handleClose}
            title="关闭"
            aria-label="关闭"
            style={{
              marginLeft: 'auto',
              border: 'none',
              background: 'none',
              fontSize: 15,
              color: '#999',
              cursor: 'pointer',
              padding: 2,
            }}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 12, color: '#777', lineHeight: 1.6 }}>
          拖入旧简历文件，或把内容整段粘贴进来。识别完成后会自动填入当前简历，填错了可以撤销。
        </p>

        {notice && (
          <div style={infoBoxStyle}>{notice}</div>
        )}

        {phase === 'working' && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '34px 0 28px',
            }}
          >
            <span
              className="resume-spin"
              style={{
                width: 26,
                height: 26,
                borderRadius: '50%',
                border: '2.5px solid #e5e7eb',
                borderTopColor: '#111',
                display: 'inline-block',
              }}
            />
            <div style={{ marginTop: 14, fontSize: 13, color: '#111' }}>{stage || '正在识别…'}</div>
            <div style={{ marginTop: 6, fontSize: 11, color: '#8a8a8a' }}>
              识别完成后会自动填入当前简历，不需要再点确认
            </div>
          </div>
        )}

        {phase === 'idle' && (
          <>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              onDragEnter={onZoneDragEnter}
              onDragOver={onZoneDragOver}
              onDragLeave={onZoneDragLeave}
              onDrop={onZoneDrop}
              style={{
                border: zoneDragging ? '1.5px dashed #111' : '1.5px dashed #d1d5db',
                background: zoneDragging ? '#f8fafc' : '#fafafa',
                borderRadius: 10,
                padding: '26px 16px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color 120ms ease, background 120ms ease',
              }}
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke={zoneDragging ? '#111' : '#9ca3af'}
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 16V5" />
                <path d="m7.5 9.5 4.5-4.5 4.5 4.5" />
                <path d="M4 16.5v1.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" />
              </svg>
              <div style={{ marginTop: 8, fontSize: 13, color: '#111' }}>
                {zoneDragging ? '松开鼠标，开始识别' : '拖入旧简历文件，或点击选择'}
              </div>
              <div style={{ marginTop: 4, fontSize: 11, color: '#8a8a8a' }}>
                支持 PDF / Word(.docx) / TXT / Markdown / 图片(PNG、JPG)，单个不超过 10MB
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                onChange={onFilePicked}
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'none' }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                margin: '14px 0 10px',
                fontSize: 11,
                color: '#9ca3af',
              }}
            >
              <span style={{ flex: 1, height: 1, background: '#eee' }} />
              或者直接把简历文字复制到下面
              <span style={{ flex: 1, height: 1, background: '#eee' }} />
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={
                '姓名：张三\n电话：13800000000　邮箱：zhangsan@example.com\n求职意向：前端开发工程师\n\n教育背景\n2023.09-2027.06  江西农业大学  软件工程  本科\n\n专业技能\n前端：HTML、CSS、JavaScript、Vue3\n\n项目经历\n2025.03-2025.06  简历制作系统  前端开发\n• 负责编辑器的表单与预览联动…'
              }
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: 13,
                lineHeight: 1.6,
                border: '1px solid #d1d5db',
                borderRadius: 6,
                boxSizing: 'border-box',
                fontFamily: 'inherit',
                resize: 'vertical',
              }}
            />

            {key ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginTop: 8,
                  fontSize: 11,
                  color: '#6b7280',
                }}
              >
                <span>已配置 DeepSeek Key：将用大模型识别（更准），失败自动退回本地规则</span>
                <button onClick={handleClearKey} style={linkButtonStyle}>
                  清除
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveKey()
                    }}
                    placeholder="有 DeepSeek API Key 可以填在这里（可选，只存本机浏览器）"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '6px 8px',
                      fontSize: 12,
                      border: '1px solid #d1d5db',
                      borderRadius: 6,
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                    }}
                  />
                  <button
                    onClick={handleSaveKey}
                    disabled={!keyInput.trim()}
                    style={{
                      ...smallBtnStyle,
                      opacity: keyInput.trim() ? 1 : 0.4,
                      cursor: keyInput.trim() ? 'pointer' : 'default',
                    }}
                  >
                    使用
                  </button>
                </div>
                <div style={{ marginTop: 6, fontSize: 11, color: '#9ca3af', lineHeight: 1.5 }}>
                  没填也能用：会用本地规则识别，不联网
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                style={{
                  margin: '12px 0 0',
                  padding: '8px 10px',
                  fontSize: 12,
                  lineHeight: 1.6,
                  color: '#b91c1c',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 6,
                }}
              >
                {error}
              </p>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                onClick={() => void recognizeAndApply(text)}
                disabled={!text.trim()}
                style={{
                  flex: 1,
                  padding: '9px 0',
                  fontSize: 14,
                  border: 'none',
                  borderRadius: 6,
                  background: '#111',
                  color: '#fff',
                  cursor: text.trim() ? 'pointer' : 'default',
                  opacity: text.trim() ? 1 : 0.4,
                  fontFamily: 'inherit',
                }}
              >
                识别并填入
              </button>
            </div>
          </>
        )}

        {phase === 'done' && result && applied && (
          <DoneView
            result={result}
            saveMessage={applied.saveMessage}
            onUndo={() => void handleUndo()}
            onAgain={resetToIdle}
            onDone={handleClose}
          />
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 识别结果预览                                                        */
/* ------------------------------------------------------------------ */

const DoneView = ({
  result,
  saveMessage,
  onUndo,
  onAgain,
  onDone,
}: {
  result: RecognizeResult
  saveMessage: string
  onUndo: () => void
  onAgain: () => void
  onDone: () => void
}) => {
  const d = result.data
  const saveFailed = /失败/.test(saveMessage)
  const eduText = [d.education.school, d.education.major, d.education.graduation]
    .filter(Boolean)
    .join(' · ')
  const counts = [
    { label: '补充信息', n: d.extras.length, unit: '行' },
    { label: '技能', n: d.skills.length, unit: '条' },
    { label: '实习', n: d.jobs.length, unit: '段' },
    { label: '项目', n: d.projects.length, unit: '个' },
  ]

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '9px 12px',
          borderRadius: 8,
          background: saveFailed ? '#fffbeb' : '#f0fdf4',
          border: saveFailed ? '1px solid #fde68a' : '1px solid #bbf7d0',
          fontSize: 12,
          lineHeight: 1.5,
          color: saveFailed ? '#92400e' : '#166534',
        }}
      >
        <span style={{ fontWeight: 600 }}>{saveFailed ? '已填入，但还没保存' : '✓ 已识别并填入当前简历'}</span>
        {saveMessage && (
          <span style={{ marginLeft: 'auto', fontSize: 11, opacity: 0.85 }}>{saveMessage}</span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          marginTop: 10,
          fontSize: 11,
          color: '#8a8a8a',
        }}
      >
        <span
          style={{
            padding: '1px 8px',
            borderRadius: 999,
            border: '1px solid #e5e7eb',
            background: result.mode === 'model' ? '#111' : '#fff',
            color: result.mode === 'model' ? '#fff' : '#555',
          }}
        >
          {result.mode === 'model' ? '大模型识别 · DeepSeek' : '本地规则识别'}
        </span>
        {counts.map((c) => (
          <span key={c.label} style={{ color: c.n > 0 ? '#374151' : '#b0b0b0' }}>
            {c.label} {c.n} {c.unit}
          </span>
        ))}
      </div>

      {result.notice && <div style={{ ...infoBoxStyle, marginTop: 10 }}>{result.notice}</div>}

      <div
        style={{
          marginTop: 12,
          border: '1px solid #eef0f2',
          borderRadius: 8,
          padding: '10px 12px',
          background: '#fafafa',
        }}
      >
        <InfoRow label="姓名" value={d.name} />
        <InfoRow label="求职意向" value={d.jobIntention} />
        <InfoRow label="电话" value={d.phone} />
        <InfoRow label="邮箱" value={d.email} />
        <InfoRow label="教育背景" value={eduText} />
      </div>

      {(d.extras.length > 0 || d.skills.length > 0 || d.jobs.length > 0 || d.projects.length > 0) && (
        <div
          style={{
            marginTop: 10,
            maxHeight: 230,
            overflowY: 'auto',
            border: '1px solid #eef0f2',
            borderRadius: 8,
            padding: '4px 12px',
          }}
        >
          {d.extras.length > 0 && (
            <PreviewBlock title="补充信息">
              {d.extras.map((e, i) => (
                <div key={i} style={previewLineStyle}>
                  {e.label ? `${e.label}：` : ''}
                  {e.value}
                </div>
              ))}
            </PreviewBlock>
          )}
          {d.skills.length > 0 && (
            <PreviewBlock title="专业技能">
              {d.skills.map((s, i) => (
                <div key={i} style={previewLineStyle}>
                  {s.label ? <strong style={{ color: '#111' }}>{s.label}：</strong> : null}
                  {s.content}
                </div>
              ))}
            </PreviewBlock>
          )}
          {d.jobs.length > 0 && (
            <PreviewBlock title="实习经历">
              {d.jobs.map((job, i) => (
                <div key={i} style={{ padding: '6px 0', borderTop: i ? '1px solid #f1f5f9' : 'none' }}>
                  <div style={entryHeadStyle}>
                    {[job.start && job.end ? `${job.start} - ${job.end}` : job.start || job.end, job.company, job.role]
                      .filter(Boolean)
                      .join(' · ') || '（未识别抬头）'}
                  </div>
                  {job.techStack && <div style={techLineStyle}>技术栈：{job.techStack}</div>}
                  {job.highlights.map((h, k) => (
                    <div key={k} style={previewLineStyle}>
                      {h.label ? <strong style={{ color: '#111' }}>{h.label}：</strong> : null}
                      {h.content}
                    </div>
                  ))}
                </div>
              ))}
            </PreviewBlock>
          )}
          {d.projects.length > 0 && (
            <PreviewBlock title="项目经历">
              {d.projects.map((p, i) => (
                <div key={i} style={{ padding: '6px 0', borderTop: i ? '1px solid #f1f5f9' : 'none' }}>
                  <div style={entryHeadStyle}>
                    {[p.start && p.end ? `${p.start} - ${p.end}` : p.start || p.end, p.name, p.role]
                      .filter(Boolean)
                      .join(' · ') || '（未识别抬头）'}
                  </div>
                  {p.techStack && <div style={techLineStyle}>技术栈：{p.techStack}</div>}
                  {(p.link || p.url) && (
                    <div style={techLineStyle}>
                      {[p.link, p.url].filter(Boolean).join('　')}
                    </div>
                  )}
                  {p.highlights.map((h, k) => (
                    <div key={k} style={previewLineStyle}>
                      {h.label ? <strong style={{ color: '#111' }}>{h.label}：</strong> : null}
                      {h.content}
                    </div>
                  ))}
                </div>
              ))}
            </PreviewBlock>
          )}
        </div>
      )}

      {result.warnings.length > 0 && (
        <ul
          style={{
            margin: '10px 0 0',
            padding: '8px 12px 8px 28px',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 8,
            fontSize: 11,
            lineHeight: 1.7,
            color: '#92400e',
          }}
        >
          {result.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}

      <details style={{ marginTop: 10 }}>
        <summary style={{ fontSize: 11, color: '#8a8a8a', cursor: 'pointer' }}>
          查看识别到的原文（{result.rawText.length} 字）
        </summary>
        <pre
          style={{
            margin: '6px 0 0',
            padding: '8px 10px',
            maxHeight: 160,
            overflow: 'auto',
            background: '#f8fafc',
            border: '1px solid #eef0f2',
            borderRadius: 6,
            fontSize: 11,
            lineHeight: 1.6,
            color: '#555',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          }}
        >
          {result.rawText}
        </pre>
      </details>

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button onClick={onUndo} style={secondaryBtnStyle}>
          撤销导入
        </button>
        <button onClick={onAgain} style={secondaryBtnStyle}>
          再导入一份
        </button>
        <button
          onClick={onDone}
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 14,
            border: 'none',
            borderRadius: 6,
            background: '#111',
            color: '#fff',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          完成
        </button>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 11, color: '#999', lineHeight: 1.6 }}>
        填入后已自动保存。如果有的字段没认出来，关掉弹窗后在左边补一下就好。
      </p>
    </div>
  )
}

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', gap: 10, fontSize: 12, lineHeight: 1.8 }}>
    <span style={{ width: 56, flexShrink: 0, color: '#8a8a8a' }}>{label}</span>
    <span style={{ color: value ? '#111' : '#b0b0b0', wordBreak: 'break-word' }}>{value || '未识别'}</span>
  </div>
)

const PreviewBlock = ({ title, children }: { title: string; children: ReactNode }) => (
  <div style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
    <div style={{ fontSize: 11, color: '#8a8a8a', marginBottom: 2 }}>{title}</div>
    {children}
  </div>
)

const infoBoxStyle: CSSProperties = {
  padding: '8px 10px',
  fontSize: 12,
  lineHeight: 1.6,
  color: '#92400e',
  background: '#fffbeb',
  border: '1px solid #fde68a',
  borderRadius: 6,
}

const previewLineStyle: CSSProperties = {
  fontSize: 12,
  lineHeight: 1.7,
  color: '#444',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
}

const entryHeadStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: '#111',
  lineHeight: 1.7,
}

const techLineStyle: CSSProperties = {
  fontSize: 11,
  color: '#6b7280',
  lineHeight: 1.7,
  wordBreak: 'break-word',
}

const smallBtnStyle: CSSProperties = {
  flexShrink: 0,
  fontSize: 12,
  padding: '0 12px',
  border: '1px solid #111',
  borderRadius: 6,
  background: '#111',
  color: '#fff',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const secondaryBtnStyle: CSSProperties = {
  padding: '9px 14px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  borderRadius: 6,
  background: '#fff',
  color: '#555',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const linkButtonStyle: CSSProperties = {
  flexShrink: 0,
  border: 'none',
  background: 'none',
  padding: 0,
  fontSize: 11,
  color: '#b91c1c',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export default ImportDialog
