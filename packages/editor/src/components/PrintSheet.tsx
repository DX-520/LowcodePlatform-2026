// 打印专用渲染层：与屏幕预览共用同一套组件模块和当前模板，
// 但不带拖拽/选中装饰。通过 portal 挂到 body，打印时由 print.css 单独显示。
import { createPortal } from 'react-dom'
import { componentRegistry, getTemplate } from '@lowcode/components'
import type { ComponentSchema } from '@lowcode/types'
import { PAPER } from '../paper'
import { useEditorStore } from '../store'
import '../print.css'

export const PrintSheet = ({ components }: { components: ComponentSchema[] }) => {
  const templateId = useEditorStore((s) => s.templateId)
  const template = getTemplate(templateId)

  const renderItem = (comp: ComponentSchema) => {
    const module = componentRegistry[comp.type]
    if (module) return module.render(comp, { styles: template.styles })

    switch (comp.type) {
      case 'Title':
        return <h2 style={{ color: comp.props.color }}>{comp.props.title || '标题'}</h2>
      case 'Text':
        return <p>{comp.props.content || ''}</p>
      case 'Image':
        return comp.props.src ? <img src={comp.props.src} alt="" /> : null
      default:
        return null
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      id="print-root"
      data-template={template.id}
      style={{
        ...template.styles.page,
        width: PAPER.width,
        minHeight: PAPER.height,
        padding: PAPER.padding,
        boxSizing: 'border-box',
      }}
    >
      {components.map((comp) => (
        <div className="print-block" key={comp.id}>
          {renderItem(comp)}
        </div>
      ))}
    </div>,
    document.body,
  )
}
