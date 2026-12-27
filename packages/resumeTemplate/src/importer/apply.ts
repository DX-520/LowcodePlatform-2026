import type { ResumeData, ResumeSection } from '../data/types'
import type { ParsedResume } from './ruleParser'

/**
 * 把识别结果填进当前简历。
 *
 * 语义是「用这份旧简历替换当前简历的内容」：
 * - 姓名 / 联系方式 / 教育 / 补充信息 / 技能 / 实习 / 项目 全部以识别结果为准；
 *   旧简历里没有的板块就清空，不会把上一份内容残留下来（填错了有「撤销导入」）；
 * - 照片、版本 id、标题、JD 这些不属于旧简历正文的东西原样保留；
 * - 模块开关按识别结果里有内容的模块重新启用；
 * - 之前被删掉的固定行，如果这次识别出了值，就恢复显示。
 */

const ALL_SECTIONS: ResumeSection[] = ['skills', 'jobs', 'projects']

export function buildImportedResume(current: ResumeData, parsed: ParsedResume): ResumeData {
  const next: ResumeData = {
    ...current,
    name: parsed.name,
    jobIntention: parsed.jobIntention,
    phone: parsed.phone,
    email: parsed.email,
    education: { ...parsed.education },
    extras: parsed.extras,
    skills: parsed.skills,
    jobs: parsed.jobs,
    projects: parsed.projects,
    sections: ALL_SECTIONS.filter((k) => parsed[k].length > 0),
  }

  // 被删掉的固定行：现在有值了，恢复显示
  const hidden = current.hiddenFields ?? []
  const filled = {
    name: !!next.name,
    jobIntention: !!next.jobIntention,
    phone: !!next.phone,
    email: !!next.email,
    education: !!(next.education.school || next.education.major || next.education.graduation),
  }
  const remaining = hidden.filter((k) => !filled[k])
  if (remaining.length > 0) next.hiddenFields = remaining
  else delete next.hiddenFields

  return next
}
