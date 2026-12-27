import { useEffect, useState } from 'react'
import type { CSSProperties, ComponentType, RefObject } from 'react'
import BasicForm from '../editor/BasicForm'
import SkillsForm from '../editor/SkillsForm'
import JobsForm from '../editor/JobsForm'
import ProjectsForm from '../editor/ProjectsForm'
import ExperienceBankView from '../editor/ExperienceBankView'
import StatusBar from '../components/StatusBar'
import CutPanel from '../components/CutPanel'
import PaperPreview from '../components/PaperPreview'
import { sourceBadge } from '../editor/common'
import { SECTION_KEYS, SECTION_LABELS, enabledSections } from '../data/sections'
import type { ExperienceBank, ResumeData, ResumeSection } from '../data/types'
import type { DataSource } from '../data/useResumeStore'
import type { FitEngine } from '../layout/useFitEngine'
import type { TemplateProps } from '../templates/types'
import { TEMPLATES } from '../templates/registry'

/**
 * 手机版外壳：顶栏 + 内容区 + 底栏，一屏内三块，不再有"左栏挤右栏"。
 *
 * 两条硬规矩，动之前先看：
 *
 * 1. **纸不能 display:none。** 排版引擎靠 `offsetHeight` 真量高度，
 *    一藏成 display:none 就量出 0，引擎会以为一整页空着，自适应和删减建议全废。
 *    所以编辑时纸只是 `visibility:hidden`——看不见，但还在排版。
 *
 * 2. **手机上一屏放不下 A4。** 794px 的纸塞进 390px 的屏，最多 46%，
 *    所以预览给两档：整页看版式 / 100% 看清楚，而不是指望一个比例两全。
 */

type Props = {
  data: ResumeData
  onChange: (next: ResumeData) => void
  engine: FitEngine
  onSave: () => void
  saving: boolean
  status: string
  onExport: () => void
  templateId: string
  onTemplateChange: (id: string) => void
  /** 当前模板的组件，来自注册表 */
  template: ComponentType<TemplateProps>
  source: DataSource
  user: string | null
  onOpenAuth: () => void
  onLogout: () => void
  guestDraftWaiting: boolean
  onImportGuest: () => void
  /** 整页档的缩放比，由 usePaperScale 按屏宽算好 */
  scale: number
  contentRef: RefObject<HTMLDivElement | null>
  /** 经历库：事实层 */
  bank: ExperienceBank
  onBankChange: (next: ExperienceBank) => void
  onSaveBank: () => void
  bankSaving: boolean
  bankStatus: string
  bankLoading: boolean
  /** 打开「导入旧简历」弹窗 */
  onOpenImport: () => void
}

/** 底栏左右两段的"分段开关" */
const segItem = (active: boolean): CSSProperties => ({
  flex: 1,
  padding: '9px 0',
  fontSize: 14,
  border: 'none',
  borderRadius: 6,
  background: active ? '#fff' : 'transparent',
  color: active ? '#111' : '#666',
  fontWeight: active ? 600 : 400,
  boxShadow: active ? '0 1px 3px rgba(0, 0, 0, 0.12)' : 'none',
  fontFamily: 'inherit',
  cursor: 'pointer',
})

/** 小节标签：手指点得准，比桌面的 12px 小按钮大一圈 */
const tabBtn = (active: boolean): CSSProperties => ({
  padding: '8px 12px',
  fontSize: 13,
  borderRadius: 16,
  border: 'none',
  background: active ? '#111' : '#f3f4f6',
  color: active ? '#fff' : '#555',
  whiteSpace: 'nowrap',
  fontFamily: 'inherit',
  cursor: 'pointer',
})

const pillBtn = (active: boolean): CSSProperties => ({
  padding: '5px 12px',
  fontSize: 13,
  borderRadius: 14,
  border: active ? '1px solid #111' : '1px solid #d1d5db',
  background: active ? '#111' : '#fff',
  color: active ? '#fff' : '#555',
  whiteSpace: 'nowrap',
  fontFamily: 'inherit',
  cursor: 'pointer',
})

const actionBtn = (primary: boolean): CSSProperties => ({
  padding: '0 16px',
  height: 44,
  fontSize: 14,
  borderRadius: 8,
  border: '1px solid #111',
  background: primary ? '#111' : '#fff',
  color: primary ? '#fff' : '#111',
  fontFamily: 'inherit',
  cursor: 'pointer',
})

/** 预览页顶部的缩放开关 */
const zoomChip = (active: boolean): CSSProperties => ({
  padding: '5px 12px',
  fontSize: 12,
  borderRadius: 14,
  border: active ? '1px solid #111' : '1px solid #d1d5db',
  background: active ? '#111' : '#fff',
  color: active ? '#fff' : '#555',
  fontFamily: 'inherit',
  cursor: 'pointer',
})

/** 手机版的 tab：基本信息 + 已启用的可选模块 + 经历库 */
type TabKey = 'basic' | ResumeSection | 'bank'

const MobileShell = (p: Props) => {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [zoom, setZoom] = useState<'fit' | 'actual'>('fit')
  const [tab, setTab] = useState<TabKey>('basic')
  /** 经历库也是页面级 tab，其余是内容页的可选模块 */
  const [moduleOpen, setModuleOpen] = useState(false)

  const enabled = enabledSections(p.data)
  const tabs: { key: TabKey; label: string }[] = [
    { key: 'basic', label: '基本信息' },
    ...enabled.map((key) => ({ key, label: SECTION_LABELS[key] })),
    { key: 'bank', label: '经历库' },
  ]

  /** 和桌面一致：移除只收起内容，保留数据；再点一次加回来 */
  const toggleModule = (key: ResumeSection) => {
    const on = enabled.includes(key)
    const next = on
      ? enabled.filter((k) => k !== key)
      : SECTION_KEYS.filter((k) => k === key || enabled.includes(k))
    p.onChange({ ...p.data, sections: next })
    if (!on) setTab(key)
    else if (tab === key) setTab('basic')
  }

  useEffect(() => {
    if (tab !== 'basic' && tab !== 'bank' && !enabled.includes(tab)) {
      setTab('basic')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled.join(','), tab])

  const badge = sourceBadge(p.source)
  const editing = mode === 'edit'
  /** 整页档用算好的比例，"看清楚"就是 100% */
  const paperScale = zoom === 'fit' ? p.scale : 1

  const handleExport = () => {
    // 先切到预览，用户看得见自己要打的是什么，再唤起打印
    setMode('preview')
    // 等 React 把 DOM 改完再打印，否则可能打到"编辑中"的那一帧
    setTimeout(p.onExport, 0)
  }

  const form =
    tab === 'basic' ? (
      <BasicForm data={p.data} onChange={p.onChange} />
    ) : tab === 'skills' ? (
      <SkillsForm
        skills={p.data.skills}
        onChange={(skills) => p.onChange({ ...p.data, skills })}
      />
    ) : tab === 'jobs' ? (
      <JobsForm
        jobs={p.data.jobs}
        onChange={(jobs) => p.onChange({ ...p.data, jobs })}
        jobIntention={p.data.jobIntention}
      />
    ) : tab === 'projects' ? (
      <ProjectsForm
        projects={p.data.projects}
        onChange={(projects) => p.onChange({ ...p.data, projects })}
        jobIntention={p.data.jobIntention}
      />
    ) : (
      // 经历库页签：编辑的是事实层，不是当前简历里的项目经历
      <ExperienceBankView
        bank={p.bank}
        onChange={p.onBankChange}
        onSave={p.onSaveBank}
        saving={p.bankSaving}
        status={p.bankStatus}
        loggedIn={!!p.user}
        loading={p.bankLoading}
      />
    )

  return (
    <div
      className="mobile-root"
      style={{ display: 'flex', flexDirection: 'column', background: '#f3f4f6' }}
    >
      {/* 顶栏：在做什么 + 东西存在哪 */}
      <header
        className="no-print"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 14px',
          paddingTop: 'calc(10px + env(safe-area-inset-top))',
          background: '#fff',
          borderBottom: '1px solid #e5e7eb',
          flexShrink: 0,
        }}
      >
        <strong
          style={{
            fontSize: 16,
            maxWidth: 160,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {p.data.name || '未命名简历'}
        </strong>

        <span
          style={{
            fontSize: 11,
            color: badge.color,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: badge.color,
              display: 'inline-block',
            }}
          />
          {badge.text}
        </span>

        <button
          onClick={p.user ? p.onLogout : p.onOpenAuth}
          title={p.user ?? ''}
          style={{
            marginLeft: 'auto',
            padding: '5px 12px',
            fontSize: 12,
            borderRadius: 12,
            border: p.user ? '1px solid #d1d5db' : '1px solid #111',
            background: p.user ? '#fff' : '#111',
            color: p.user ? '#555' : '#fff',
            fontFamily: 'inherit',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          {p.user ? '退出' : '登录 / 注册'}
        </button>
      </header>

      {/* 游客提示：手机上字要短，理儿要说明白 */}
      {!p.user && p.source === 'guest' && (
        <div
          className="no-print"
          style={{
            padding: '6px 14px',
            fontSize: 11,
            lineHeight: 1.5,
            color: '#92400e',
            background: '#fffbeb',
            borderBottom: '1px solid #fde68a',
            flexShrink: 0,
          }}
        >
          游客模式：内容只在这台设备上，换设备就没了。
          <button
            onClick={p.onOpenAuth}
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              marginLeft: 4,
              fontSize: 11,
              color: '#92400e',
              textDecoration: 'underline',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            登录保存
          </button>
        </div>
      )}

      {p.user && p.guestDraftWaiting && (
        <div
          className="no-print"
          style={{
            padding: '6px 14px',
            fontSize: 11,
            color: '#1e40af',
            background: '#eff6ff',
            borderBottom: '1px solid #bfdbfe',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          检测到登录前填的草稿
          <button
            onClick={p.onImportGuest}
            style={{
              padding: '2px 10px',
              fontSize: 11,
              borderRadius: 10,
              border: '1px solid #1e40af',
              background: '#fff',
              color: '#1e40af',
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            导入
          </button>
        </div>
      )}

      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {/* ---------- 编辑 ---------- */}
        <div
          className="mobile-edit"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            visibility: editing ? 'visible' : 'hidden',
            pointerEvents: editing ? 'auto' : 'none',
          }}
        >
          <div
            style={{
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              overflowX: 'auto',
              background: '#fff',
              borderBottom: '1px solid #eee',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 11, color: '#666', flexShrink: 0 }}>
              模板
            </span>
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                onClick={() => p.onTemplateChange(t.id)}
                style={pillBtn(t.id === p.templateId)}
              >
                {t.name}
              </button>
            ))}
          </div>

          <StatusBar
            compact
            measured={p.engine.measured}
            typo={p.engine.typo}
            level={p.engine.level}
            remain={p.engine.remain}
            overflow={p.engine.overflow}
            overflowLines={p.engine.overflowLines}
            atFloor={p.engine.atFloor}
          />

          <CutPanel
            compact
            overflow={p.engine.overflow}
            suggestions={p.engine.suggestions}
            onCut={p.engine.cut}
          />

          <div
            style={{
              display: 'flex',
              gap: 6,
              padding: '8px 14px',
              background: '#fff',
              borderBottom: '1px solid #eee',
              flexShrink: 0,
              overflowX: 'auto',
            }}
          >
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                style={tabBtn(tab === t.key)}
              >
                {t.label}
              </button>
            ))}
            <button
              onClick={() => setModuleOpen((v) => !v)}
              style={{
                ...tabBtn(false),
                background: '#fff',
                border: '1px dashed #d1d5db',
                color: '#6b7280',
              }}
            >
              {moduleOpen ? '收起模块' : '＋ 模块'}
            </button>
            <button
              onClick={p.onOpenImport}
              style={{
                ...tabBtn(false),
                background: '#fff',
                border: '1px dashed #d1d5db',
                color: '#6b7280',
              }}
            >
              导入旧简历
            </button>
          </div>

          {moduleOpen && (
            <div
              className="no-print"
              style={{
                display: 'flex',
                gap: 6,
                padding: '8px 14px',
                background: '#f9fafb',
                borderBottom: '1px solid #eee',
                flexShrink: 0,
                overflowX: 'auto',
              }}
            >
              {SECTION_KEYS.map((key) => {
                const on = enabled.includes(key)
                return (
                  <button
                    key={key}
                    onClick={() => toggleModule(key)}
                    style={{
                      ...pillBtn(on),
                      border: on ? '1px solid #111' : '1px dashed #d1d5db',
                    }}
                  >
                    {on ? '✓ ' : '＋ '}
                    {SECTION_LABELS[key]}
                  </button>
                )
              })}
            </div>
          )}

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '12px 14px 24px',
              background: '#fff',
            }}
          >
            {form}
          </div>
        </div>

        {/* ---------- 预览 ---------- */}
        {/* 关键：编辑时只把 visibility 关掉，DOM 还在排版，引擎才量得到高度 */}
        <div
          className="mobile-paper"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            visibility: editing ? 'hidden' : 'visible',
            pointerEvents: editing ? 'none' : 'auto',
          }}
        >
          <div
            className="no-print"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              background: '#f3f4f6',
              borderBottom: '1px solid #e5e7eb',
              flexShrink: 0,
            }}
          >
            <button
              onClick={() => setZoom('fit')}
              style={zoomChip(zoom === 'fit')}
            >
              整页 {Math.round(p.scale * 100)}%
            </button>
            <button
              onClick={() => setZoom('actual')}
              style={zoomChip(zoom === 'actual')}
            >
              看清楚 100%
            </button>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#888' }}>
              A4
            </span>
          </div>

          <PaperPreview
            data={p.data}
            typo={p.engine.typo}
            Template={p.template}
            scale={paperScale}
            contentRef={p.contentRef}
            overflow={p.engine.overflow}
            padding={12}
          />
        </div>
      </div>

      {p.status && (
        <div
          className="no-print"
          style={{
            padding: '4px 14px',
            fontSize: 11,
            lineHeight: '18px',
            color: '#666',
            background: '#fff',
            borderTop: '1px solid #f0f0f0',
            flexShrink: 0,
          }}
        >
          {p.status}
        </div>
      )}

      {/* ---------- 底栏 ---------- */}
      <footer
        className="no-print"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 12px',
          paddingBottom: 'calc(10px + env(safe-area-inset-bottom))',
          background: '#fff',
          borderTop: '1px solid #e5e7eb',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            flex: 1,
            minWidth: 0,
            background: '#f3f4f6',
            borderRadius: 8,
            padding: 3,
          }}
        >
          <button onClick={() => setMode('edit')} style={segItem(editing)}>
            编辑
          </button>
          <button onClick={() => setMode('preview')} style={segItem(!editing)}>
            预览
          </button>
        </div>

        <button
          onClick={p.onSave}
          disabled={p.saving}
          style={{ ...actionBtn(true), opacity: p.saving ? 0.6 : 1 }}
        >
          {p.saving ? '保存中…' : '保存'}
        </button>
        <button onClick={handleExport} style={actionBtn(false)}>
          导出
        </button>
      </footer>
    </div>
  )
}

export default MobileShell
