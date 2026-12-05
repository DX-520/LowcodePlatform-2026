import { ConfigProvider, Modal, Input, Select, Tag } from 'antd'
import { useMemo, useState } from 'react'
import { useEditorStore } from '../store'
import type { ComponentSchema } from '@lowcode/types'
import { checkFacts, type FactCheckResult } from '../ai/factCheck'
import { rewriteOne } from '../ai/rewrite'
import styles from './AIRewriteModal.module.css'

interface TextField {
  path: string
  label: string
  text: string
}

const TYPE_LABEL: Record<string, string> = {
  Internship: '实习经历',
  Project: '项目经历',
  SkillStack: '专业技能',
  SelfEvaluation: '自我评价',
}

function collectFields(comp: ComponentSchema): TextField[] {
  const p = comp.props || {}

  if ((comp.type === 'Internship' || comp.type === 'Project') && Array.isArray(p.works)) {
    return p.works
      .map((w: any, i: number) => ({
        path: `works.${i}.workDesc`,
        label: `第 ${i + 1} 条 · ${w.workName || '工作内容'}`,
        text: String(w.workDesc || ''),
      }))
      .filter((f: TextField) => f.text.trim())
  }

  if (comp.type === 'SkillStack' && Array.isArray(p.items)) {
    return p.items
      .map((item: any, i: number) => ({
        path: `items.${i}.desc`,
        label: String(item.name || `技能 ${i + 1}`),
        text: String(item.desc || ''),
      }))
      .filter((f: TextField) => f.text.trim())
  }

  if (comp.type === 'SelfEvaluation' && p.content) {
    return [{ path: 'content', label: '自我评价', text: String(p.content) }]
  }

  return []
}

export const AIRewriteModal = ({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) => {
  const { components, updateComponentProps } = useEditorStore()
  const candidates = useMemo(
    () => components.map((c) => ({ comp: c, fields: collectFields(c) })).filter((x) => x.fields.length),
    [components]
  )

  const [targetId, setTargetId] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [rewrites, setRewrites] = useState<string[]>([])
  const [result, setResult] = useState<FactCheckResult | null>(null)
  const [mode, setMode] = useState<'model' | 'demo' | null>(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  const active = candidates.find((x) => x.comp.id === targetId) || candidates[0]
  const fields = active?.fields || []

  const generate = async () => {
    if (!fields.length) return
    setLoading(true)
    setNotice('')
    try {
      const responses = await Promise.all(
        fields.map((f) => rewriteOne(f.text, apiKey.trim() || undefined))
      )
      setRewrites(responses.map((r) => r.text))
      setMode(responses[0]?.mode || null)
      setNotice(responses.find((r) => r.error)?.error || '')
      setResult(
        checkFacts(
          fields.map((f) => f.text).join('\n'),
          responses.map((r) => r.text).join('\n')
        )
      )
    } finally {
      setLoading(false)
    }
  }

  const apply = () => {
    if (!active || !result) return
    const newProps: Record<string, any> = { ...active.comp.props }

    fields.forEach((f, i) => {
      const parts = f.path.split('.')
      if (parts[0] === 'content') {
        newProps.content = rewrites[i]
        return
      }
      const list = [...(newProps[parts[0]] || [])]
      const idx = Number(parts[1])
      list[idx] = { ...list[idx], [parts[2]]: rewrites[i] }
      newProps[parts[0]] = list
    })

    updateComponentProps(active.comp.id, newProps)
    onClose()
  }

  const label = (id: string) => {
    const comp = components.find((c) => c.id === id)
    return comp ? `${TYPE_LABEL[comp.type] || comp.type} · ${id.slice(-6)}` : id
  }

  return (
    <ConfigProvider
      theme={{
        token: {
          colorBgElevated: '#0b1b33',
          colorBgContainer: '#0b1b33',
          colorFillAlter: 'rgba(8, 28, 56, 0.65)',
          colorText: '#bfe6ff',
          colorTextHeading: '#58c6ff',
          colorTextPlaceholder: 'rgba(150, 200, 230, 0.55)',
          colorBorder: 'rgba(0, 170, 255, 0.35)',
          colorBorderSecondary: 'rgba(0, 170, 255, 0.25)',
          colorPrimary: '#1677ff',
        },
      }}
    >
      <Modal
        className={styles.modalRoot}
        open={open}
      onCancel={onClose}
      title="AI 改写 · 事实约束"
      width={760}
      footer={null}
      styles={{
        root: { background: '#0b1b33' },
        header: { background: '#0b1b33', borderBottom: '1px solid rgba(0,170,255,.25)' },
        body: { background: '#0b1b33', paddingTop: 12 },
        title: { color: '#58c6ff' },
      }}
    >
      <div className={styles.modal}>
        <div className={styles.row}>
          <span className={styles.label}>要改写的组件</span>
          <Select
            className={styles.select}
            popupClassName={styles.dropdown}
            value={active?.comp.id}
            onChange={setTargetId}
            options={candidates.map((x) => ({ value: x.comp.id, label: label(x.comp.id) }))}
            placeholder="选择组件"
          />
        </div>

        <div className={styles.row}>
          <span className={styles.label}>API Key（可选）</span>
          <Input.Password
            className={styles.input}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="留空则用演示模式（只做安全润色，不接模型）"
          />
        </div>

        <button
          className={styles.actionBtn}
          onClick={generate}
          disabled={loading || !fields.length}
        >
          {loading ? '生成中…' : '生成改写'}
        </button>

        {notice && <div className={styles.notice}>{notice}</div>}

        {!candidates.length && (
          <div className={styles.empty}>画布里还没有可改写的文本。先拖入实习、项目、专业技能或自我评价组件并填写内容。</div>
        )}

        {fields.map((f, i) => (
          <div className={styles.field} key={f.path}>
            <div className={styles.fieldTitle}>{f.label}</div>
            <div className={styles.original}>原文：{f.text}</div>
            <Input.TextArea
              className={styles.textarea}
              rows={3}
              value={rewrites[i] ?? ''}
              placeholder="点「生成改写」后出现在这里，也可以手动修改"
              onChange={(e) => {
                const next = [...rewrites]
                next[i] = e.target.value
                setRewrites(next)
              }}
            />
          </div>
        ))}

        {result && (
          <div className={styles.result}>
            {result.passed ? (
              <div className={styles.pass}>
                事实检查通过：改写没有引入原文之外的新事实（检查了 {result.totalFacts} 个事实点）。
                {mode === 'demo' && ' 当前为演示模式，润色由本地规则完成。'}
              </div>
            ) : (
              <>
                <div className={styles.fail}>
                  发现 {result.violations.length} 处事实新增（原文没有的内容），已标红：
                </div>
                <div className={styles.tags}>
                  {result.violations.map((v, i) => (
                    <Tag color="red" key={i}>{v.kind}：{v.value}</Tag>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className={styles.footer}>
          <button className={`${styles.actionBtn} ${styles.secondaryBtn}`} onClick={onClose}>
            取消
          </button>
          <button
            className={styles.actionBtn}
            onClick={apply}
            disabled={!result || !result.passed}
          >
            应用改写
          </button>
        </div>
      </div>
    </Modal>
    </ConfigProvider>
  )
}
