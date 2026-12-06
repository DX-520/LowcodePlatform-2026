import { useRef, useState } from 'react'
import EditorPanel from './editor/EditorPanel'
import PaperPreview from './components/PaperPreview'
import MobileShell from './mobile/MobileShell'
import AuthDialog from './components/AuthDialog'
import { useAuth } from './hooks/useAuth'
import { useResumeStore } from './data/useResumeStore'
import { useFitEngine } from './layout/useFitEngine'
import { usePaperScale } from './hooks/usePaperScale'
import { useIsMobile } from './hooks/useIsMobile'
import { useTemplateChoice } from './hooks/useTemplateChoice'
import { exportResumePdf } from './lib/exportPdf'
import { findTemplate } from './templates/registry'

/**
 * 只做三件事：
 * 1. 持有数据（登录了在数据库，没登录在浏览器；点保存才落地）
 * 2. 组装三块：编辑面板 / 排版引擎 / A4 预览
 * 3. 接上登录、保存和导出
 */
function App() {
  const auth = useAuth()
  const store = useResumeStore({
    user: auth.user?.email ?? null,
    authReady: auth.ready,
  })
  const { data, setData } = store

  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [authOpen, setAuthOpen] = useState(false)

  // 量尺容器：排版引擎从这里读内容高度
  const contentRef = useRef<HTMLDivElement>(null)
  // 手机和桌面是同一份数据、同一个排版引擎，只是外壳不同
  const isMobile = useIsMobile()
  const scale = usePaperScale(isMobile)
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

  const handleLogout = async () => {
    await auth.logout()
    setStatus('已退出登录')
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
  }

  return (
    <div
      className={`print-root${isMobile ? ' app-mobile' : ''}`}
      style={{
        display: isMobile ? 'block' : 'flex',
        minHeight: isMobile ? undefined : '100vh',
        overflow: isMobile ? 'hidden' : undefined,
        background: '#e5e7eb',
      }}
    >
      {isMobile ? (
        <MobileShell
          {...shared}
          template={template.Component}
          scale={scale}
          contentRef={contentRef}
        />
      ) : (
        <>
          <EditorPanel {...shared} />
          <PaperPreview
            data={data}
            typo={engine.typo}
            Template={template.Component}
            scale={scale}
            contentRef={contentRef}
            overflow={engine.overflow}
          />
        </>
      )}

      {authOpen && (
        <AuthDialog
          onLogin={auth.login}
          onRegister={auth.register}
          onClose={() => setAuthOpen(false)}
        />
      )}
    </div>
  )
}

export default App
