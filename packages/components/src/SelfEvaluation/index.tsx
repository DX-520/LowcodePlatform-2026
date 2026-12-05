import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'
import { SectionTitle } from '../layout'

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { title, content } = comp.props

  return (
    <div>
      <SectionTitle styles={styles}>{title || '自我评价'}</SectionTitle>
      <div style={{ whiteSpace: 'pre-wrap' }}>{content || ''}</div>
    </div>
  )
}

const propDefs: PropDef[] = [
  { name: 'title', label: '模块标题', type: 'Input', placeholder: '自我评价' },
  { name: 'content', label: '内容', type: 'Input.TextArea' },
]

export const SelfEvaluationModule: ComponentModule = {
  render,
  propDefs,
}
