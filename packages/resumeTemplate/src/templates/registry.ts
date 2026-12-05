import type { ComponentType } from 'react'
import DefaultTemplate from './DefaultTemplate'
import BlackBarTemplate from './BlackBarTemplate'
import type { TemplateProps } from './types'

export type TemplateEntry = {
  id: string
  name: string
  Component: ComponentType<TemplateProps>
}

/**
 * 模板注册表：加一套模板 = 加一行。
 * 切换只换这个 Component，数据一个字都不动。
 */
export const TEMPLATES: TemplateEntry[] = [
  { id: 'default', name: '默认', Component: DefaultTemplate },
  { id: 'black-bar', name: '商务黑', Component: BlackBarTemplate },
]

export const DEFAULT_TEMPLATE_ID = TEMPLATES[0].id

export const findTemplate = (id: string): TemplateEntry =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
