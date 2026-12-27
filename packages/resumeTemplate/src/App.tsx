import { useEffect, useRef, useState } from 'react'
import EditorPanel from './editor/EditorPanel'
import PaperPreview from './components/PaperPreview'
import MobileShell from './mobile/MobileShell'
import AuthDialog from './components/AuthDialog'
import GenerateDialog from './components/GenerateDialog'
import ImportDialog from './components/ImportDialog'
import type { ResumeData } from './data/types'
import { useAuth } from './hooks/useAuth'
import { useResumeStore } from './data/useResumeStore'
import { useExperienceBank } from './data/useExperienceBank'
import { useFitEngine } from './layout/useFitEngine'
import { usePaperScale } from './hooks/usePaperScale'
import { useIsMobile } from './hooks/useIsMobile'
import { useTemplateChoice } from './hooks/useTemplateChoice'
import { useSidebarCollapsed } from './hooks/useSidebarCollapsed'
import { exportResumePdf } from './lib/exportPdf'
import { findTemplate } from './templates/registry'
import { PANEL } from './constants'

/**
 * 只做四件事：
 * 1. 持有数据（登录了在数据库，没登录在浏览器；点保存才落地）
 * 2. 持有经历库（事实层，登录后才有）
 * 3. 组装三块：编辑面板 / 排版引擎 / A4 预览
 * 4. 接上登录、保存、导出和「按岗位生成」
 */
function App() {
  const auth = useAuth()
  const store = useResumeStore({
    user: auth.user?.email ?? null,
    authReady: auth.ready,
  })
  const bankStore = useExperienceBank(auth.user?.email ?? null, auth.ready)
  const { data, setData } = store

  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  /** 全局拖进来的旧简历文件；有值时弹窗打开后直接开始识别 */
  const [importFile, setImportFile] = useState<File | null>(null)
  /** 正拖着文件悬在窗口上（还没松手）— 显示「松开导入」遮罩 */
  const [fileDragOver, setFileDragOver] = useState(false)
  const [bankSaving, setBankSaving] = useState(false)
  const [bankStatus, setBankStatus] = useState('')

  // 量尺容器：排版引擎从这里读内容高度
  const contentRef = useRef<HTMLDivElement>(null)
  // 左栏收起后预览区自动撑满，纸张靠 margin:auto 居中；缩放上限也跟着变宽
  const [sidebarCollapsed, setSidebarCollapsed] = useSidebarCollapsed()
  // 手机和桌面是同一份数据、同一个排版引擎，只是外壳不同
  const isMobile = useIsMobile()
  const scale = usePaperScale(isMobile, sidebarCollapsed)
  const engine = useFitEngine(data, setData, contentRef)

  // 模板选择和内容数据是两套独立的存储：换模板永远不碰内容
  const [templateId, setTemplateId] = useTemplateChoice()
  const template = findTemplate(templateId)

  const handleSave = async () => {
    setSaving(true)
    setStatus('')
    try {
      setStatus(await store.save())
    } catch (err) {
      setStatus(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveBank = async () => {
    setBankSaving(true)
    setBankStatus('')
    try {
      setBankStatus(await bankStore.save())
    } catch (err) {
      setBankStatus(`保存失败：${(err as Error).message}`)
    } finally {
      setBankSaving(false)
    }
  }

  // 旧简历导入：先把识别结果写入（立刻预览），再保存；返回一句结果给弹窗显示
  const handleImportApply = async (next: ResumeData, message: string): Promise<string> => {
    setData(next)
    try {
      const saved = await store.save(next)
      setStatus(`${message}（${saved}）`)
      return saved
    } catch (err) {
      const failed = `保存失败：${(err as Error).message}`
      setStatus(`${message}，但${failed}`)
      return failed
    }
  }

  const openImport = () => {
    setImportFile(null)
    setImportOpen(true)
  }

  // 拖旧简历文件到窗口任意位置 → 松手直接识别。拖进弹窗自己的拖放区不算（那里单独处理）
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) =>
      !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
    const insideDialog = (e: DragEvent) => {
      const t = e.target
      return t instanceof Element && !!t.closest('[data-import-dialog]')
    }
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e) || insideDialog(e)) return
      e.preventDefault()
      depth += 1
      setFileDragOver(true)
    }
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e) || insideDialog(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e) || insideDialog(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setFileDragOver(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e) || insideDialog(e)) return
      e.preventDefault()
      depth = 0
      setFileDragOver(false)
      const file = e.dataTransfer?.files?.[0]
      if (file) {
        setImportFile(file)
        setImportOpen(true)
      }
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  // 有未保存改动时，关闭/刷新页面前让浏览器提醒一下
  const hasUnsaved = store.dirty || bankStore.dirty
  useEffect(() => {
    if (!hasUnsaved) return
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [hasUnsaved])

  const handleLogout = async () => {
    if (
      hasUnsaved &&
      !window.confirm('当前有还没保存的改动，退出后会丢失。确定退出？')
    ) {
      return
    }
    await auth.logout()
    setStatus('已退出登录')
  }

  const handleSwitchVersion = async (id: number) => {
    try {
      await store.switchVersion(id)
      setStatus('')
    } catch (err) {
      setStatus(`切换版本失败：${(err as Error).message}`)
    }
  }

  const handleImportGuest = async () => {
    try {
      await store.importGuestDraft()
      setStatus('游客内容已存入账号')
    } catch (err) {
      setStatus(`导入失败：${(err as Error).message}`)
    }
  }

  /** 两块外壳共用的那堆 props，写一遍省得两边对不齐 */
  const shared = {
    data,
    onChange: setData,
    engine,
    onSave: handleSave,
    saving,
    status,
    onExport: () => exportResumePdf(data),
    templateId,
    onTemplateChange: setTemplateId,
    source: store.source,
    user: auth.user?.email ?? null,
    onOpenAuth: () => setAuthOpen(true),
    onLogout: handleLogout,
    guestDraftWaiting: store.guestDraftWaiting,
    onImportGuest: handleImportGuest,
    onOpenImport: openImport,
  }

  return (
    <div
      className={`print-root${isMobile ? ' app-mobile' : ''}`}
      style={{
        display: isMobile ? 'block' : 'flex',
        minHeight: isMobile ? undefined : '100vh',
        overflow: isMobile ? 'hidden' : undefined,
        background: '#e5e7eb',
        position: 'relative',
      }}
    >
      {isMobile ? (
        <MobileShell
          {...shared}
          template={template.Component}
          scale={scale}
          contentRef={contentRef}
          bank={bankStore.bank}
          onBankChange={bankStore.update}
          onSaveBank={handleSaveBank}
          bankSaving={bankSaving}
          bankStatus={bankStatus}
          bankLoading={bankStore.loading}
        />
      ) : (
        <>
          {/* 收起时宽度过渡到 0，面板保持挂载（表单状态/滚动位置不丢） */}
          {/* no-print 必须加在这层壳上：里面还撑着 100vh，只隐藏 EditorPanel 会在打印时留下整页空白 */}
          <div
            className="no-print"
            style={{
              width: sidebarCollapsed ? 0 : PANEL,
              flexShrink: 0,
              overflow: 'hidden',
              transition: 'width 180ms ease',
            }}
            aria-hidden={sidebarCollapsed}
            inert={sidebarCollapsed}
          >
            <div style={{ width: PANEL, height: '100vh' }}>
              <EditorPanel
                {...shared}
                versions={store.versions}
                currentId={store.currentId}
                onSwitchVersion={handleSwitchVersion}
                onCreateVersion={store.createVersion}
                onDeleteVersion={store.removeVersion}
                bank={bankStore.bank}
                onBankChange={bankStore.update}
                onSaveBank={handleSaveBank}
                bankSaving={bankSaving}
                bankStatus={bankStatus}
                bankLoading={bankStore.loading}
                onOpenGenerate={() => setGenerateOpen(true)}
                dirty={store.dirty}
                onCollapse={() => setSidebarCollapsed(true)}
              />
            </div>
          </div>
          <PaperPreview
            data={data}
            typo={engine.typo}
            Template={template.Component}
            scale={scale}
            contentRef={contentRef}
            overflow={engine.overflow}
          />
          {sidebarCollapsed && (
            <button
              className="no-print"
              onClick={() => setSidebarCollapsed(false)}
              title="展开侧边栏"
              aria-label="展开侧边栏"
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                zIndex: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                height: 32,
                padding: '0 12px',
                fontSize: 12,
                color: '#374151',
                background: '#fff',
                border: '1px solid #d1d5db',
                borderRadius: 8,
                boxShadow: '0 1px 4px rgba(0, 0, 0, 0.08)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d="M5.5 3.5 9 7l-3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              编辑
            </button>
          )}
        </>
      )}

      {fileDragOver && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(17, 24, 39, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              padding: '28px 38px',
              background: '#fff',
              borderRadius: 14,
              textAlign: 'center',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.3)',
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 600, color: '#111' }}>
              松开鼠标，导入旧简历
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: '#6b7280' }}>
              支持 PDF / Word(.docx) / TXT / Markdown，识别后自动填入
            </div>
          </div>
        </div>
      )}

      <ImportDialog
        open={importOpen}
        resume={data}
        initialFile={importFile}
        onClose={() => {
          setImportOpen(false)
          setImportFile(null)
        }}
        onApply={handleImportApply}
      />

      {authOpen && (
        <AuthDialog
          onLogin={auth.login}
          onRegister={auth.register}
          onClose={() => setAuthOpen(false)}
        />
      )}

      <GenerateDialog
        open={generateOpen}
        resume={data}
        bank={bankStore.bank}
        bankLoading={bankStore.loading}
        loggedIn={!!auth.user}
        onClose={() => setGenerateOpen(false)}
        onApply={(next) => {
          setData(next)
          // 生成结果只在内存里，不立刻存的话，一切版本或刷新就没了
          void store
            .save(next)
            .then((msg) => setStatus(`已生成，${msg}`))
            .catch((err: unknown) =>
              setStatus(`已生成，但保存失败：${(err as Error).message}`),
            )
        }}
        onNeedLogin={() => {
          setGenerateOpen(false)
          setAuthOpen(true)
        }}
      />
    </div>
  )
}

export default App
