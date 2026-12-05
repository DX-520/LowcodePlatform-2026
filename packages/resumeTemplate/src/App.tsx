import { useRef, useState } from 'react'
import EditorPanel from './editor/EditorPanel'
import PaperPreview from './components/PaperPreview'
import AuthDialog from './components/AuthDialog'
import { useAuth } from './hooks/useAuth'
import { useResumeStore } from './data/useResumeStore'
import { useFitEngine } from './layout/useFitEngine'
import { usePaperScale } from './hooks/usePaperScale'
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
  const scale = usePaperScale()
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

  return (
    <div
      className="print-root"
      style={{ display: 'flex', minHeight: '100vh', background: '#e5e7eb' }}
    >
      <EditorPanel
        data={data}
        onChange={setData}
        engine={engine}
        onSave={handleSave}
        saving={saving}
        status={status}
        onExport={() => exportResumePdf(data)}
        templateId={templateId}
        onTemplateChange={setTemplateId}
        source={store.source}
        user={auth.user?.email ?? null}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        guestDraftWaiting={store.guestDraftWaiting}
        onImportGuest={async () => {
          try {
            await store.importGuestDraft()
            setStatus('游客内容已存入账号')
          } catch (err) {
            setStatus(`导入失败：${(err as Error).message}`)
          }
        }}
      />

      <PaperPreview
        data={data}
        typo={engine.typo}
        Template={template.Component}
        scale={scale}
        contentRef={contentRef}
        overflow={engine.overflow}
      />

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
