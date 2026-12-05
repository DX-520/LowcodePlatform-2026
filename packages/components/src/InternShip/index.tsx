import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'
import { EntryHeader, SectionTitle } from '../layout'

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { title, startDate, endDate, company, position, works, hideTitle } = comp.props
  const list = Array.isArray(works) ? works : []

  return (
    <div>
      {!hideTitle && <SectionTitle styles={styles}>{title || '实习经历'}</SectionTitle>}

      <EntryHeader
        styles={styles}
        left={startDate || endDate ? `${startDate || ''} --- ${endDate || ''}` : null}
        center={company || '公司名称'}
        right={position || '职位'}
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
  { name: 'title', label: '模块标题', type: 'Input', placeholder: '实习经历' },
  { name: 'hideTitle', label: '隐藏标题（同段经历的第二条用）', type: 'Checkbox' },
  { name: 'company', label: '公司名称', type: 'Input' },
  { name: 'startDate', label: '开始时间', type: 'Input', placeholder: '2026.06' },
  { name: 'endDate', label: '结束时间', type: 'Input', placeholder: '2026.09' },
  { name: 'position', label: '职位名称', type: 'Input', placeholder: '前端开发实习生' },
  {
    name: 'works',
    label: '工作内容',
    type: 'DynamicList',
    itemFields: [
      { name: 'workName', label: '小标题', type: 'Input', placeholder: '如 告警功能开发' },
      { name: 'workDesc', label: '描述', type: 'Input.TextArea' },
    ],
  },
]

export const InternshipModule: ComponentModule = {
  render,
  propDefs,
}
