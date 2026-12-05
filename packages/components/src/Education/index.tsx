import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'
import { EntryHeader, SectionTitle } from '../layout'

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { title, startDate, endDate, school, major, hideTitle } = comp.props

  return (
    <div>
      {!hideTitle && <SectionTitle styles={styles}>{title || '教育背景'}</SectionTitle>}

      <EntryHeader
        styles={styles}
        left={startDate || endDate ? `${startDate || ''} - ${endDate || ''}` : null}
        center={school || '学校名称'}
        right={major || '专业'}
      />
    </div>
  )
}

const propDefs: PropDef[] = [
  { name: 'title', label: '模块标题', type: 'Input', placeholder: '教育背景' },
  { name: 'hideTitle', label: '隐藏标题（第二段学历用）', type: 'Checkbox' },
  { name: 'school', label: '学校', type: 'Input', placeholder: '江西农业大学' },
  { name: 'startDate', label: '入学时间', type: 'Input', placeholder: '2023.09' },
  { name: 'endDate', label: '毕业时间', type: 'Input', placeholder: '2027.07' },
  { name: 'major', label: '专业 / 学历', type: 'Input', placeholder: '软件工程' },
]

export const EducationModule: ComponentModule = {
  render,
  propDefs,
}
