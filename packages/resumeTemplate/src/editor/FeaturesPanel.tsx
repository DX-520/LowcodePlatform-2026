import type { CSSProperties } from 'react'
import type { ResumeSummary } from '../data/types'
import type { FitEngine } from '../layout/useFitEngine'
import VersionBar from '../components/VersionBar'
import StatusBar from '../components/StatusBar'
import CutPanel from '../components/CutPanel'
import { TEMPLATES } from '../templates/registry'

/**
 * 「功能」页：不属于简历内容、但编辑时要用的东西集中放这里。
 * 只放五块：页面空间 / 版式 / 按岗位生成 / 岗位版本 / 账号。
 * 保存、导出常驻底栏，不在这里重复。
 */

type Props = {
  /** 排版引擎：占了多少、还剩多少、删减建议 */
  engine: FitEngine
  templateId: string
  onTemplateChange: (id: string) => void
  onOpenGenerate: () => void
  onOpenImport: () => void
  versions: ResumeSummary[]
  currentId: number | null
  onSwitchVersion: (id: number) => void
  onCreateVersion: (title: string, copyFromId?: number) => Promise<unknown>
  onDeleteVersion: (id: number) => Promise<unknown>
  user: string | null
  onOpenAuth: () => void
  onLogout: () => void
}

const sectionStyle: CSSProperties = { marginBottom: 20 }

const sectionLabel: CSSProperties = {
  fontSize: 11,
  color: '#8a8a8a',
  marginBottom: 8,
}

/** 模板缩略图：用几根线示意版式差别，不加载真组件 */
const TemplateThumb = ({ id }: { id: string }) => {
  if (id === 'black-bar') {
    return (
      <div
        style={{
          height: 46,
          borderRadius: 4,
          background: '#fff',
          border: '1px solid #ececec',
          overflow: 'hidden',
        }}
      >
        <div style={{ height: 14, background: '#111' }} />
        <div style={{ padding: '6px 6px 0' }}>
          <div style={{ width: '100%', height: 3, borderRadius: 1, background: '#e5e7eb' }} />
          <div
            style={{
              width: '64%',
              height: 3,
              borderRadius: 1,
              background: '#e5e7eb',
              marginTop: 4,
            }}
          />
        </div>
      </div>
    )
  }
  return (
    <div
      style={{
        height: 46,
        borderRadius: 4,
        background: '#fff',
        border: '1px solid #ececec',
        padding: 6,
      }}
    >
      <div style={{ width: 22, height: 4, borderRadius: 1, background: '#111', opacity: 0.8 }} />
      <div
        style={{
          width: '100%',
          height: 3,
          borderRadius: 1,
          background: '#e5e7eb',
          marginTop: 6,
        }}
      />
      <div
        style={{
          width: '70%',
          height: 3,
          borderRadius: 1,
          background: '#e5e7eb',
          marginTop: 4,
        }}
      />
    </div>
  )
}

const FeaturesPanel = ({
  engine,
  templateId,
  onTemplateChange,
  onOpenGenerate,
  onOpenImport,
  versions,
  currentId,
  onSwitchVersion,
  onCreateVersion,
  onDeleteVersion,
  user,
  onOpenAuth,
  onLogout,
}: Props) => {
  return (
    <div>
      {/* 页面空间：这份简历占了多少、还剩多少；只有放不下时才出删减建议 */}
      <div style={sectionStyle}>
        <div style={sectionLabel}>页面空间</div>
        <div
          style={{
            border: '1px solid #ececec',
            borderRadius: 10,
            padding: '10px 12px',
          }}
        >
          <StatusBar
            embedded
            measured={engine.measured}
            typo={engine.typo}
            level={engine.level}
            remain={engine.remain}
            overflow={engine.overflow}
            overflowLines={engine.overflowLines}
            atFloor={engine.atFloor}
          />
          {engine.suggestions.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <CutPanel
                embedded
                overflow={engine.overflow}
                suggestions={engine.suggestions}
                onCut={engine.cut}
              />
            </div>
          )}
        </div>
      </div>

      {/* 版式：换模板不碰内容 */}
      <div style={sectionStyle}>
        <div style={sectionLabel}>版式</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {TEMPLATES.map((t) => {
            const active = t.id === templateId
            return (
              <button
                key={t.id}
                onClick={() => onTemplateChange(t.id)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: 6,
                  borderRadius: 10,
                  border: active ? '1px solid #111' : '1px solid #ececec',
                  background: '#fff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                }}
              >
                <TemplateThumb id={t.id} />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: 6,
                    fontSize: 11,
                    lineHeight: 1.4,
                    color: active ? '#111' : '#6b7280',
                    fontWeight: active ? 500 : 400,
                  }}
                >
                  <span>{t.name}</span>
                  {active && <span>当前</span>}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 导入旧简历 */}
      <div style={sectionStyle}>
        <div style={sectionLabel}>导入旧简历</div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            border: '1px solid #ececec',
            borderRadius: 10,
            padding: '10px 12px',
          }}
        >
          <span style={{ fontSize: 11, color: '#8a8a8a', lineHeight: 1.6 }}>
            拖入 PDF / Word，或粘贴文字，自动识别并填入
          </span>
          <button
            onClick={onOpenImport}
            style={{
              flexShrink: 0,
              padding: '4px 12px',
              fontSize: 11,
              lineHeight: '18px',
              border: '1px solid #111',
              borderRadius: 999,
              background: '#fff',
              color: '#111',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            导入
          </button>
        </div>
      </div>

      {/* 按岗位生成 */}
      <div style={sectionStyle}>
        <div style={sectionLabel}>按岗位生成</div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            border: '1px solid #ececec',
            borderRadius: 10,
            padding: '10px 12px',
          }}
        >
          <span style={{ fontSize: 11, color: '#8a8a8a', lineHeight: 1.6 }}>
            从经历库挑条目，AI 改写并校验事实
          </span>
          <button
            onClick={onOpenGenerate}
            style={{
              flexShrink: 0,
              padding: '4px 12px',
              fontSize: 11,
              lineHeight: '18px',
              border: '1px solid #111',
              borderRadius: 999,
              background: '#fff',
              color: '#111',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            开始
          </button>
        </div>
      </div>

      {/* 岗位版本 */}
      <div style={sectionStyle}>
        <div style={sectionLabel}>岗位版本</div>
        {user ? (
          <VersionBar
            versions={versions}
            currentId={currentId}
            onSwitch={onSwitchVersion}
            onCreate={onCreateVersion}
            onDelete={onDeleteVersion}
            loggedIn={!!user}
          />
        ) : (
          <div style={{ fontSize: 11, color: '#8a8a8a', lineHeight: 1.6 }}>
            登录后可保存多个岗位版本，一个岗位一份。
          </div>
        )}
      </div>

      {/* 账号 */}
      <div style={{ marginBottom: 4 }}>
        <div style={sectionLabel}>账号</div>
        {user ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: '#111',
                minWidth: 0,
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  flexShrink: 0,
                  borderRadius: '50%',
                  border: '1px solid #e5e7eb',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                }}
              >
                {user.slice(0, 1).toUpperCase()}
              </span>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user}
              </span>
            </span>
            <button
              onClick={onLogout}
              style={{
                flexShrink: 0,
                border: 'none',
                background: 'none',
                padding: 0,
                fontSize: 11,
                color: '#8a8a8a',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              退出
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, color: '#8a8a8a', lineHeight: 1.6 }}>
              未登录，内容只存在这台浏览器里
            </span>
            <button
              onClick={onOpenAuth}
              style={{
                flexShrink: 0,
                padding: '4px 12px',
                fontSize: 11,
                lineHeight: '18px',
                border: '1px solid #111',
                borderRadius: 999,
                background: '#111',
                color: '#fff',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              登录 / 注册
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default FeaturesPanel
