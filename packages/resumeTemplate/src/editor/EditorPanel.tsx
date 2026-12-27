import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import BasicForm from './BasicForm'
import SkillsForm from './SkillsForm'
import JobsForm from './JobsForm'
import ProjectsForm from './ProjectsForm'
import FeaturesPanel from './FeaturesPanel'
import ExperienceBankView from './ExperienceBankView'
import type { ExperienceBank, ResumeData, ResumeSection, ResumeSummary } from '../data/types'
import { SECTION_KEYS, SECTION_LABELS, enabledSections } from '../data/sections'
import type { DataSource } from '../data/useResumeStore'
import type { FitEngine } from '../layout/useFitEngine'
import { PANEL } from '../constants'

type Props = {
  data: ResumeData
  onChange: (next: ResumeData) => void
  engine: FitEngine
  onSave: () => void
  saving: boolean
  /** 保存结果提示 */
  status: string
  onExport: () => void
  /** 当前模板 id */
  templateId: string
  onTemplateChange: (id: string) => void
  /** 简历数据是云端的，还是只在本机浏览器里 */
  source: DataSource
  /** 登录的邮箱；没登录为 null */
  user: string | null
  onOpenAuth: () => void
  onLogout: () => void
  /** 账号是空的，但浏览器里有游客草稿 */
  guestDraftWaiting: boolean
  onImportGuest: () => void
  /** 岗位版本：一个岗位一份 */
  versions: ResumeSummary[]
  currentId: number | null
  onSwitchVersion: (id: number) => void
  onCreateVersion: (title: string, copyFromId?: number) => Promise<unknown>
  onDeleteVersion: (id: number) => Promise<unknown>
  /** 经历库：事实层 */
  bank: ExperienceBank
  onBankChange: (next: ExperienceBank) => void
  onSaveBank: () => void
  bankSaving: boolean
  bankStatus: string
  /** 经历库还在从后端读取 */
  bankLoading?: boolean
  /** 按岗位生成 */
  onOpenGenerate: () => void
  /** 打开「导入旧简历」弹窗：拖入文件或粘贴文字，自动识别并填入 */
  onOpenImport: () => void
  /** 有没保存的改动 */
  dirty: boolean
  /** 收起左侧编辑面板，让预览占满整屏 */
  onCollapse: () => void
}

type ContentTab = 'basic' | ResumeSection
type Page = 'content' | 'features' | 'bank'

/** 这块还是空的就打个浅灰点，一眼看出哪块没填 */
const isEmptySection = (key: ContentTab, data: ResumeData): boolean => {
  if (key === 'basic') {
    const e = data.education
    const extras = data.extras ?? []
    return (
      !data.name &&
      !data.jobIntention &&
      !data.phone &&
      !data.email &&
      !e.school &&
      !e.major &&
      !e.graduation &&
      extras.every((x) => !x.label && !x.value)
    )
  }
  if (key === 'skills') return data.skills.length === 0
  if (key === 'jobs') return data.jobs.length === 0
  return data.projects.length === 0
}

const segStyle = (active: boolean): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '4px 18px',
  fontSize: 12,
  fontWeight: active ? 500 : 400,
  border: 'none',
  borderRadius: 999,
  background: active ? '#111' : 'transparent',
  color: active ? '#fff' : '#6b7280',
  cursor: 'pointer',
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
  lineHeight: 1.4,
})

const tabStyle = (active: boolean): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '8px 0',
  marginRight: 14,
  fontSize: 12,
  fontWeight: active ? 500 : 400,
  color: active ? '#111' : '#8a8a8a',
  background: 'none',
  border: 'none',
  borderBottom: active ? '1.5px solid #111' : '1.5px solid transparent',
  marginBottom: -1,
  cursor: 'pointer',
  fontFamily: 'inherit',
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
})

/** 内容页 tab 行末尾的「＋ 模块」按钮 */
const moduleToggleStyle: CSSProperties = {
  flexShrink: 0,
  padding: '2px 0 2px 6px',
  border: 'none',
  background: 'none',
  fontSize: 12,
  color: '#6b7280',
  cursor: 'pointer',
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
  lineHeight: 1.4,
}

/** 「＋ 模块」弹出的小清单：勾选即添加 / 取消即收起（内容保留） */
const moduleMenuStyle: CSSProperties = {
  position: 'absolute',
  top: '100%',
  right: 12,
  zIndex: 30,
  width: 190,
  marginTop: 4,
  padding: 8,
  background: '#fff',
  border: '1px solid #e5e7eb',
  borderRadius: 8,
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
  boxSizing: 'border-box',
}

const footerButton = (primary: boolean): CSSProperties => ({
  flex: 1,
  height: 34,
  borderRadius: 8,
  fontSize: 13,
  fontFamily: 'inherit',
  cursor: 'pointer',
  border: primary ? 'none' : '1px solid #d1d5db',
  background: primary ? '#111' : '#fff',
  color: primary ? '#fff' : '#111',
  fontWeight: primary ? 500 : 400,
})

const smallPill: CSSProperties = {
  flexShrink: 0,
  padding: '4px 10px',
  fontSize: 11,
  lineHeight: '18px',
  borderRadius: 999,
  border: '1px solid #111',
  background: '#fff',
  color: '#111',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

/**
 * 左栏：顶栏（版本 + 保存状态）→ 一级「内容 / 功能」+ 经历库入口 → 当前页 → 底栏。
 * 内容页一屏只看一个分区；功能页放版式、按岗位生成、岗位版本、账号；经历库是独立页。
 */
const EditorPanel = ({
  data,
  onChange,
  engine,
  onSave,
  saving,
  status,
  onExport,
  templateId,
  onTemplateChange,
  source,
  user,
  onOpenAuth,
  onLogout,
  guestDraftWaiting,
  onImportGuest,
  versions,
  currentId,
  onSwitchVersion,
  onCreateVersion,
  onDeleteVersion,
  bank,
  onBankChange,
  onSaveBank,
  bankSaving,
  bankStatus,
  bankLoading = false,
  onOpenGenerate,
  onOpenImport,
  dirty,
  onCollapse,
}: Props) => {
  const [tab, setTab] = useState<ContentTab>('basic')
  const [page, setPage] = useState<Page>('content')
  /** 「＋ 模块」清单开着没有 */
  const [moduleMenuOpen, setModuleMenuOpen] = useState(false)
  /** 启用的可选模块（专业技能 / 实习经历 / 项目经历），按固定顺序 */
  const enabled = enabledSections(data)
  /** 内容页 tab：基本信息永远在，后面跟着已启用的模块 */
  const contentTabs: { key: ContentTab; label: string }[] = [
    { key: 'basic', label: '基本信息' },
    ...enabled.map((key) => ({ key, label: SECTION_LABELS[key] })),
  ]

  /** 添加模块 = 记进 sections 并切到它；移除 = 只从 sections 拿掉，内容保留 */
  const toggleModule = (key: ResumeSection) => {
    const on = enabled.includes(key)
    const next = on
      ? enabled.filter((k) => k !== key)
      : SECTION_KEYS.filter((k) => k === key || enabled.includes(k))
    onChange({ ...data, sections: next })
    if (!on) setTab(key)
    else if (tab === key) setTab('basic')
    setModuleMenuOpen(false)
  }

  // 切版本 / 导入草稿后，原来停在的模块可能在新数据里没启用，回到基本信息
  const enabledKey = enabled.join(',')
  useEffect(() => {
    if (tab !== 'basic' && !enabled.includes(tab)) setTab('basic')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabledKey, tab])
  /** 从经历库返回时回到进来之前的那一页（内容 / 功能） */
  const [returnPage, setReturnPage] = useState<'content' | 'features'>('content')

  // 保存成功之类的提示显示一小会儿就收起来；失败提示常驻
  const [statusVisible, setStatusVisible] = useState(true)
  useEffect(() => {
    if (!status) return
    setStatusVisible(true)
    const isProblem = /失败|连不上|稍等|无法/.test(status)
    if (isProblem) return
    const timer = setTimeout(() => setStatusVisible(false), 2600)
    return () => clearTimeout(timer)
  }, [status])

  const openBank = () => {
    if (page !== 'bank') setReturnPage(page)
    setPage('bank')
  }

  const version = versions.find((v) => v.id === currentId)
  const title = version?.title || data.title || '我的简历'

  const dotColor =
    source === 'loading'
      ? '#9ca3af'
      : dirty
        ? '#b45309'
        : source === 'cloud'
          ? '#15803d'
          : '#b45309'

  const stateText =
    source === 'loading'
      ? '连接中…'
      : source === 'cloud'
        ? dirty
          ? '云端 · 有未保存修改'
          : '云端 · 已保存'
        : dirty
          ? '本机 · 有未保存修改'
          : '本机 · 已存在浏览器'

  return (
    <aside
      className="no-print"
      style={{
        width: PANEL,
        flexShrink: 0,
        background: '#fff',
        borderRight: '1px solid #e7e7e7',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      {/* 顶栏：这份简历叫什么、存到哪了、收起 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '12px 12px 8px 14px',
          flexShrink: 0,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: '#111',
              lineHeight: 1.3,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              color: '#8a8a8a',
              marginTop: 2,
            }}
          >
            <span
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: dotColor,
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            {stateText}
          </div>
        </div>

        {/* 收起面板：中间简历会自动居中占满 */}
        <button
          onClick={onCollapse}
          title="收起侧边栏"
          aria-label="收起侧边栏"
          style={{
            flexShrink: 0,
            width: 24,
            height: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 0,
            border: 'none',
            borderRadius: 4,
            background: 'transparent',
            color: '#6b7280',
            cursor: 'pointer',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M8.5 3.5 5 7l3.5 3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {page === 'bank' ? (
        /* ---------------- 经历库：独立页面 ---------------- */
        <>
          <div style={{ padding: '2px 14px 10px', flexShrink: 0 }}>
            <button
              onClick={() => setPage(returnPage)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                padding: 0,
                border: 'none',
                background: 'none',
                fontSize: 12,
                color: '#8a8a8a',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d="M8.5 3.5 5 7l3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              返回简历
            </button>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                marginTop: 9,
              }}
            >
              <span style={{ fontSize: 16, fontWeight: 500, color: '#111' }}>
                经历库
              </span>
              <span style={{ fontSize: 11, color: '#8a8a8a' }}>
                只放真事 · AI 只读
              </span>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '14px 14px 16px',
              borderTop: '1px solid #f0f0f0',
            }}
          >
            <ExperienceBankView
              bank={bank}
              onChange={onBankChange}
              onSave={onSaveBank}
              saving={bankSaving}
              status={bankStatus}
              loggedIn={!!user}
              loading={bankLoading}
            />
          </div>
        </>
      ) : (
        /* ---------------- 内容 / 功能 ---------------- */
        <>
          {/* 一级：内容 | 功能，右边是另一类东西「经历库」的入口 */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 14px 10px',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                padding: 2,
                borderRadius: 999,
                background: '#f3f4f6',
              }}
            >
              <button
                onClick={() => setPage('content')}
                style={segStyle(page === 'content')}
              >
                内容
              </button>
              <button
                onClick={() => setPage('features')}
                style={segStyle(page === 'features')}
              >
                功能
                {/* 空间进度条搬进功能页后，快满/超出时在这打个点，内容页也能察觉 */}
                {engine.measured.height > 0 && engine.remain <= 40 && (
                  <span
                    title={engine.remain < 0 ? '内容超出，需要删减' : '页面快满了'}
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      background: engine.remain < 0 ? '#b91c1c' : '#b45309',
                      display: 'inline-block',
                    }}
                  />
                )}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={onOpenImport}
                title="拖入旧简历或粘贴文字，自动识别并填入"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  fontSize: 12,
                  color: '#6b7280',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                }}
              >
                <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                  <path
                    d="M7 9V2.5M4.5 4.8 7 2.3l2.5 2.5M2.5 9.5v1.2a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V9.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                导入旧简历
              </button>

              <button
                onClick={openBank}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  fontSize: 12,
                  color: '#6b7280',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <ellipse
                    cx="6"
                    cy="3"
                    rx="4"
                    ry="1.6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                  <path
                    d="M2 3v3c0 .9 1.8 1.6 4 1.6s4-.7 4-1.6V3M2 6v3c0 .9 1.8 1.6 4 1.6s4-.7 4-1.6V6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                </svg>
                经历库
              </button>
            </div>
          </div>

          {page === 'content' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 14px',
                  borderBottom: '1px solid #eee',
                  flexShrink: 0,
                  position: 'relative',
                }}
              >
                <div
                  className="tab-scroll"
                  style={{
                    display: 'flex',
                    flex: 1,
                    minWidth: 0,
                    overflowX: 'auto',
                    overflowY: 'hidden',
                  }}
                >
                  {contentTabs.map((t) => {
                    const active = tab === t.key
                    return (
                      <button
                        key={t.key}
                        onClick={() => setTab(t.key)}
                        style={tabStyle(active)}
                      >
                        {t.label}
                        {isEmptySection(t.key, data) && (
                          <span
                            title="这块还没填"
                            style={{
                              width: 4,
                              height: 4,
                              borderRadius: '50%',
                              background: '#c4c4c4',
                              display: 'inline-block',
                            }}
                          />
                        )}
                      </button>
                    )
                  })}
                </div>

                <button
                  onClick={() => setModuleMenuOpen((v) => !v)}
                  title="添加或移除模块"
                  style={moduleToggleStyle}
                >
                  ＋ 模块
                </button>

                {moduleMenuOpen && (
                  <div style={moduleMenuStyle}>
                    <div
                      style={{
                        fontSize: 11,
                        color: '#8a8a8a',
                        marginBottom: 4,
                        padding: '0 4px',
                      }}
                    >
                      按需增删，移除后内容还留着
                    </div>
                    {SECTION_KEYS.map((key) => {
                      const on = enabled.includes(key)
                      return (
                        <button
                          key={key}
                          onClick={() => toggleModule(key)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '7px 6px',
                            border: 'none',
                            borderRadius: 6,
                            background: 'transparent',
                            color: on ? '#111' : '#6b7280',
                            fontSize: 12,
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            textAlign: 'left',
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 7,
                            }}
                          >
                            <span
                              style={{
                                width: 13,
                                height: 13,
                                borderRadius: 3,
                                border: on ? '1px solid #111' : '1px solid #d1d5db',
                                background: on ? '#111' : '#fff',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 9,
                                lineHeight: 1,
                                flexShrink: 0,
                              }}
                            >
                              {on ? '✓' : ''}
                            </span>
                            {SECTION_LABELS[key]}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              color: on ? '#9ca3af' : '#6b7280',
                            }}
                          >
                            {on ? '移除' : '添加'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {user && guestDraftWaiting && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 14px',
                    fontSize: 11,
                    lineHeight: 1.5,
                    color: '#1e40af',
                    background: '#eff6ff',
                    borderBottom: '1px solid #dbeafe',
                    flexShrink: 0,
                  }}
                >
                  检测到登录前填的草稿
                  <button
                    onClick={onImportGuest}
                    style={{ ...smallPill, borderColor: '#1e40af', color: '#1e40af' }}
                  >
                    导入到账号
                  </button>
                </div>
              )}

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '16px 14px',
                }}
              >
                {tab === 'basic' && <BasicForm data={data} onChange={onChange} />}

                {tab === 'skills' && (
                  <SkillsForm
                    skills={data.skills}
                    onChange={(skills) => onChange({ ...data, skills })}
                  />
                )}

                {tab === 'jobs' && (
                  <JobsForm
                    jobs={data.jobs}
                    onChange={(jobs) => onChange({ ...data, jobs })}
                    jobIntention={data.jobIntention}
                  />
                )}

                {tab === 'projects' && (
                  <ProjectsForm
                    projects={data.projects}
                    onChange={(projects) => onChange({ ...data, projects })}
                    jobIntention={data.jobIntention}
                  />
                )}
              </div>
            </>
          )}

          {page === 'features' && (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '14px 14px 16px',
              }}
            >
              <FeaturesPanel
                engine={engine}
                templateId={templateId}
                onTemplateChange={onTemplateChange}
                onOpenGenerate={onOpenGenerate}
                onOpenImport={onOpenImport}
                versions={versions}
                currentId={currentId}
                onSwitchVersion={onSwitchVersion}
                onCreateVersion={onCreateVersion}
                onDeleteVersion={onDeleteVersion}
                user={user}
                onOpenAuth={onOpenAuth}
                onLogout={onLogout}
              />
            </div>
          )}

          {/* 底栏：只留保存 / 导出，常驻；空间进度已移到「功能」页 */}
          <div
            style={{
              borderTop: '1px solid #eee',
              flexShrink: 0,
              padding: '10px 14px 12px',
            }}
          >
            {status && statusVisible && (
              <p
                style={{
                  margin: '0 0 8px',
                  fontSize: 11,
                  lineHeight: 1.5,
                  color: /失败|连不上|稍等|无法/.test(status)
                    ? '#b91c1c'
                    : '#6b7280',
                }}
              >
                {status}
              </p>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={onSave}
                disabled={saving}
                style={{
                  ...footerButton(true),
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving
                  ? '保存中…'
                  : user
                    ? `保存${dirty ? ' ●' : ''}`
                    : '保存到本机'}
              </button>
              <button onClick={onExport} style={footerButton(false)}>
                导出 PDF
              </button>
            </div>
          </div>
        </>
      )}
    </aside>
  )
}

export default EditorPanel
