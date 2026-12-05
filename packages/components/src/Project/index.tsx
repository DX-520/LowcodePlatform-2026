import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'
import { EntryHeader, SectionTitle } from '../layout'

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { title, startDate, endDate, project, position, works, hideTitle } = comp.props
  const list = Array.isArray(works) ? works : []

  return (
    <div>
      {!hideTitle && <SectionTitle styles={styles}>{title || '项目经历'}</SectionTitle>}

      <EntryHeader
        styles={styles}
        left={startDate || endDate ? `${startDate || ''} --- ${endDate || ''}` : null}
        center={project || '项目名称'}
        right={position || '职责'}
      />

      {list.map((work: any, index: number) => (
        <div key={index} style={styles.entryLine}>
          {work.workName ? (
            <span style={styles.strong}>{work.workName}：</span>
          ) : null}
          {work.workDesc || null}
        </div>
      ))}
    </div>
  )
}

const propDefs: PropDef[] = [
  { name: 'title', label: '模块标题', type: 'Input', placeholder: '项目经历' },
  { name: 'hideTitle', label: '隐藏标题（同段经历的第二条用）', type: 'Checkbox' },
  { name: 'project', label: '项目名称', type: 'Input' },
  { name: 'startDate', label: '开始时间', type: 'Input', placeholder: '2026.03' },
  { name: 'endDate', label: '结束时间', type: 'Input', placeholder: '2026.04' },
  { name: 'position', label: '职责', type: 'Input', placeholder: '前端开发' },
  {
    name: 'works',
    label: '项目内容',
    type: 'DynamicList',
    itemFields: [
      { name: 'workName', label: '小标题', type: 'Input', placeholder: '如 架构设计' },
      { name: 'workDesc', label: '描述', type: 'Input.TextArea' },
    ],
  },
]

export const ProjectModule: ComponentModule = {
  render,
  propDefs,
}
