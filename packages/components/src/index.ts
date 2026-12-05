import type { ComponentSchema } from '@lowcode/types'
import type { ReactElement } from 'react'
import type { ResumeStyles } from './templates'
import { PersonalInfoModule } from './PersonalInfo'
import { EducationModule } from './Education'
import { SkillStackModule } from './SkillStack'
import { InternshipModule } from './InternShip'
import { ProjectModule } from './Project'
import { SelfEvaluationModule } from './SelfEvaluation'

export interface PropDef {
    name:string,
    label:string,
    type: 'Input' | 'Input.TextArea' | 'Upload' | 'DynamicList' | 'Checkbox',
    placeholder?:string //问号何意味
    itemFields?: Array <{
        name: string
        label:string
        type: 'Input' | 'Input.TextArea'
        placeholder?:string
    }>
}

/** 渲染上下文：目前只带样式，以后加排版参数也放这里 */
export interface RenderContext {
    styles: ResumeStyles
}

export interface ComponentModule {
    render: (comp: ComponentSchema, ctx: RenderContext) => ReactElement | null
    propDefs?: PropDef[]
}
export const componentRegistry: Record<string,ComponentModule> = {
    PersonalInfo : PersonalInfoModule ,
    Education : EducationModule,
    SkillStack : SkillStackModule,
    Internship : InternshipModule,
    Project : ProjectModule,
    SelfEvaluation : SelfEvaluationModule
}

// 模板对外暴露：编辑器和打印层从这里拿模板列表 / 取模板
export { templates, templateList, defaultTemplateId, getTemplate } from './templates'
export type { ResumeStyles, ResumeTemplate, TemplateId, HeaderStyles } from './templates'

// 版式 token 对外暴露（保留旧导出，兼容老代码）
export { resumeBase, sectionTitle, FONT_FAMILY, INK } from './styles'
