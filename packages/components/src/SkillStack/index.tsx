import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'
import { Bullet, SectionTitle } from '../layout'

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { title, items } = comp.props
  const list = Array.isArray(items) ? items : []

  return (
    <div>
      <SectionTitle styles={styles}>{title || '专业技能'}</SectionTitle>
      <div>
        {list.map((item: any, index: number) => (
          <Bullet key={index} styles={styles}>
            {item.name ? (
              <span style={styles.strong}>{item.desc ? `${item.name}：` : item.name}</span>
            ) : null}
            {item.desc || null}
          </Bullet>
        ))}
      </div>
    </div>
  )
}

const propDefs: PropDef[] = [
  {
    name: 'title',
    label: '模块标题',
    type: 'Input',
    placeholder: '专业技能',
  },
  {
    name: 'items',
    label: '技能列表',
    type: 'DynamicList',
    itemFields: [
      { name: 'name', label: '技术名称', type: 'Input', placeholder: '如 React 生态' },
      { name: 'desc', label: '描述', type: 'Input.TextArea', placeholder: '如 熟悉 Hooks / Zustand / Ant Design，能独立完成组件封装' },
    ],
  },
]

export const SkillStackModule: ComponentModule = {
  render,
  propDefs,
}
