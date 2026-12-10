import { useState } from 'react'
import type { CSSProperties } from 'react'
import BasicForm from './BasicForm'
import SkillsForm from './SkillsForm'
import JobsForm from './JobsForm'
import ProjectsForm from './ProjectsForm'
import ExperienceBankView from './ExperienceBankView'
import StatusBar from '../components/StatusBar'
import CutPanel from '../components/CutPanel'
import VersionBar from '../components/VersionBar'
import type { ExperienceBank, ResumeData, ResumeSummary } from '../data/types'
import type { DataSource } from '../data/useResumeStore'
import type { FitEngine } from '../layout/useFitEngine'
import { PANEL } from '../constants'
import { TEMPLATES } from '../templates/registry'
import { TABS, sourceBadge } from './common'
import type { TabKey } from './common'

const buttonBase: CSSProperties = {
  flex: 1,
  padding: '8px 0',
  fontSize: 14,
  borderRadius: 4,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const tabStyle = (active: boolean): CSSProperties => ({
  flex: 1,
  padding: '7px 0',
  fontSize: 12,
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  background: active ? '#111' : '#f3f4f6',
  color: active ? '#fff' : '#555',
})

const pillStyle = (active: boolean): CSSProperties => ({
  padding: '3px 12px',
  fontSize: 12,
  borderRadius: 12,
  border: active ? '1px solid #111' : '1px solid #d1d5db',
  background: active ? '#111' : '#fff',
  color: active ? '#fff' : '#555',
  cursor: 'pointer',
})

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
  /** 按岗位生成 */
  onOpenGenerate: () => void
  /** 有没保存的改动 */
  dirty: boolean
}

/**
 * 左栏：模板切换 → 状态条 → 删减建议 → 分区表单 → 保存/导出。
 * 它只管"编辑"，不知道排版引擎内部怎么算的。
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
  onOpenGenerate,
  dirty,
}: Props) => {
  const [tab, setTab] = useState<TabKey>('basic')
  const badge = sourceBadge(source)

  return (
    <aside
      className="no-print"
      style={{
        width: PANEL,
        flexShrink: 0,
        background: '#fff',
        borderRight: '1px solid #e5e7eb',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      {/* 模板切换：只换画法，内容一个字不动 */}
      <div
        style={{
          padding: '10px 20px',
          borderBottom: '1px solid #eee',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 12, color: '#666', marginRight: 2 }}>
          模板
        </span>
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => onTemplateChange(t.id)}
            style={pillStyle(t.id === templateId)}
          >
            {t.name}
          </button>
        ))}

        {/* 右边：数据存哪 + 登录状态 */}
        <div
          style={{
            marginLeft: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              fontSize: 11,
              color: badge.color,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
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

          {user ? (
            <button
              onClick={onLogout}
              title={user}
              style={{
                padding: '2px 8px',
                fontSize: 11,
                borderRadius: 10,
                border: '1px solid #d1d5db',
                background: '#fff',
                color: '#555',
                cursor: 'pointer',
                maxWidth: 120,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              退出
            </button>
          ) : (
            <button
              onClick={onOpenAuth}
              style={{
                padding: '2px 10px',
                fontSize: 11,
                borderRadius: 10,
                border: '1px solid #111',
                background: '#111',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              登录 / 注册
            </button>
          )}
        </div>
      </div>

      {/* 岗位版本：一个岗位一份简历 */}
      <VersionBar
        versions={versions}
        currentId={currentId}
        onSwitch={onSwitchVersion}
        onCreate={onCreateVersion}
        onDelete={onDeleteVersion}
        loggedIn={!!user}
      />

      {/* 按岗位生成：从经历库挑条目 + 改写 + 事实校验 */}
      <div
        style={{
          padding: '6px 20px',
          borderBottom: '1px solid #eee',
          flexShrink: 0,
        }}
      >
        <button
          onClick={onOpenGenerate}
          style={{
            width: '100%',
            padding: '6px 0',
            fontSize: 12,
            border: '1px solid #15803d',
            borderRadius: 4,
            background: '#f0fdf4',
            color: '#15803d',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          按岗位生成简历
        </button>
      </div>

      {/* 游客提示：说清楚东西存在哪、会丢在哪 */}
      {!user && source === 'guest' && (
        <div
          style={{
            padding: '8px 20px',
            fontSize: 11,
            lineHeight: 1.5,
            color: '#92400e',
            background: '#fffbeb',
            borderBottom: '1px solid #fde68a',
            flexShrink: 0,
          }}
        >
          游客模式：内容只存在这台电脑的浏览器里，换电脑或清缓存就没了。
          <button
            onClick={onOpenAuth}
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
            登录后可长期保存
          </button>
        </div>
      )}

      {/* 新账号里空着，但这台电脑上还有游客草稿 */}
      {user && guestDraftWaiting && (
        <div
          style={{
            padding: '8px 20px',
            fontSize: 11,
            lineHeight: 1.5,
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
            onClick={onImportGuest}
            style={{
              padding: '1px 8px',
              fontSize: 11,
              borderRadius: 10,
              border: '1px solid #1e40af',
              background: '#fff',
              color: '#1e40af',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            导入到账号
          </button>
        </div>
      )}

      <StatusBar
        measured={engine.measured}
        typo={engine.typo}
        level={engine.level}
        remain={engine.remain}
        overflow={engine.overflow}
        overflowLines={engine.overflowLines}
        atFloor={engine.atFloor}
      />

      <CutPanel
        overflow={engine.overflow}
        suggestions={engine.suggestions}
        onCut={engine.cut}
      />

      {/* 可滚动的表单区 */}
      <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={tabStyle(tab === t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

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

        {tab === 'bank' && (
          <ExperienceBankView
            bank={bank}
            onChange={onBankChange}
            onSave={onSaveBank}
            saving={bankSaving}
            status={bankStatus}
            loggedIn={!!user}
          />
        )}
      </div>

      {/* 固定的保存区 */}
      <div
        style={{
          padding: '12px 20px 16px',
          borderTop: '1px solid #eee',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onSave}
            disabled={saving}
            style={{
              ...buttonBase,
              background: '#111',
              color: '#fff',
              border: 'none',
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? '保存中…' : user ? (dirty ? '保存到云端 ●' : '保存到云端') : '保存到本机'}
          </button>
          <button
            onClick={onExport}
            style={{
              ...buttonBase,
              background: '#fff',
              color: '#111',
              border: '1px solid #111',
            }}
          >
            导出 PDF
          </button>
        </div>

        {status && (
          <p style={{ fontSize: 12, color: '#666', margin: '8px 0 0' }}>
            {status}
          </p>
        )}
      </div>
    </aside>
  )
}

export default EditorPanel
