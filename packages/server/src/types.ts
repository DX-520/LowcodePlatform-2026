/**
 * 前后端的数据契约。
 *
 * 这份类型必须和 `packages/resumeTemplate/src/data/types.ts` 保持一致：
 * 前端发什么，这里就收什么；这里回什么，前端就渲染什么。
 * 两边各自维护一份，改一处就要改另一处——这是手写契约的代价，
 * 换来的是服务端不需要依赖任何前端代码（改前端不会把服务端编译带崩）。
 */

export type Skill = {
  label?: string
  content: string
}

export type Highlight = {
  label: string
  content: string
  /** 经历库里的要点 id（只在经历库里有） */
  id?: number
  /** 这条表述来自经历库的哪一条事实 */
  sourceBulletId?: number
  rewriteMode?: 'demo' | 'model'
  factPassed?: boolean
}

export type Job = {
  /** 经历库里的经历 id（只在经历库/溯源时出现） */
  id?: number
  /** 简历这一行来自经历库的哪一段经历 */
  sourceExperienceId?: number
  start: string
  end: string
  company: string
  role: string
  techStack?: string
  highlights: Highlight[]
}

export type Project = {
  id?: number
  sourceExperienceId?: number
  start: string
  end: string
  name: string
  role: string
  techStack?: string
  link?: string
  url?: string
  highlights: Highlight[]
}

/** 基本信息里自己加的补充行，如「微信：lsq_520」 */
export type Extra = {
  label: string
  value: string
}

/** 基本信息里的固定行；被删掉的记在这里（内容同时清空） */
export type CoreField =
  | 'name'
  | 'jobIntention'
  | 'phone'
  | 'email'
  | 'education'

/** 可按需加 / 减的三个模块；基本信息不在此列，永远在 */
export type ResumeSection = 'skills' | 'jobs' | 'projects'

export type ResumeData = {
  /** 数据库里的版本 id；前端新建时没有 */
  id?: number
  /** 版本名，如「前端实习版」 */
  title?: string
  /** 投递时贴的 JD 原文，可空 */
  jdText?: string
  isDefault?: boolean
  name: string
  jobIntention: string
  phone: string
  email: string
  photo?: string
  /** 补充行；不带这个字段表示"这次不动它"（老前端不认识它） */
  extras?: Extra[]
  /** 被删掉的固定行；不带这个字段同样表示"这次不动它" */
  hiddenFields?: CoreField[]
  /**
   * 启用的可选模块（专业技能 / 实习经历 / 项目经历）。
   * 没有这个字段 = 老数据（库里为 NULL），前端按"有内容就算启用"推断；
   * 带空数组 = 用户把三个模块都移除了。移除只改这张表，不动下面的内容数组。
   */
  sections?: ResumeSection[]
  education: {
    school: string
    major: string
    graduation: string
  }
  skills: Skill[]
  jobs: Job[]
  projects: Project[]
}

/** 版本列表里的一行，不带宽重的正文 */
export type ResumeSummary = {
  id: number
  title: string
  jobIntention: string
  isDefault: boolean
  updatedAt: string
}

/** 经历库：只装真事，AI 只读 */
export type ExperienceBank = {
  jobs: Job[]
  projects: Project[]
}
