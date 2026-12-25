import type { ResumeData, ResumeSection } from './types'

/** 三个可选模块的固定顺序：页签、模板、开关清单都按它来 */
export const SECTION_KEYS: ResumeSection[] = ['skills', 'jobs', 'projects']

export const SECTION_LABELS: Record<ResumeSection, string> = {
  skills: '专业技能',
  jobs: '实习经历',
  projects: '项目经历',
}

type SectionSource = Pick<ResumeData, 'sections' | 'skills' | 'jobs' | 'projects'>

/**
 * 这份简历启用了哪些模块。
 *
 * `sections` 是显式的开关表；没有这个字段的是老数据——按"有内容就算启用"推断，
 * 否则老简历升级后所有模块都会消失。
 */
export const enabledSections = (data: SectionSource): ResumeSection[] => {
  if (data.sections === undefined) {
    return SECTION_KEYS.filter((k) => data[k].length > 0)
  }
  return SECTION_KEYS.filter((k) => data.sections?.includes(k))
}

/**
 * 纸上要不要画这一节：启用了，而且真有内容。
 * 刚加进来还没填的模块（tab 上有，内容空）不能印出一个空标题。
 */
export const showSection = (data: SectionSource, key: ResumeSection): boolean =>
  enabledSections(data).includes(key) && data[key].length > 0
