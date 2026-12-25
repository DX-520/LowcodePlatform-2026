/**
 * 简历数据：一份全集，所有模板共享。
 *
 * 原则：数据是货架，模板是来挑货的客人。
 * - 数据里有的字段，模板可以不读（比如某个模板不要照片，就不读 photo）
 * - 模板想多要什么，等那个模板真做了再加字段，老模板不受影响
 *
 * 所以这里尽量"宽"——字段宁可有而不用，也不要为了某个模板量身裁剪。
 *
 * 2026-12-08：分出「经历库」（事实层）。简历里的 jobs/projects 可以带
 * sourceExperienceId / sourceBulletId，指回经历库的那一条事实。
 */

/** 技能行：冒号前的引子词加粗，冒号后的正文常规字重 */
export type Skill = {
  /** "Vue生态"、"React生态"。没有引子词的技能行留空 */
  label?: string
  /**
   * 冒号后的正文。
   * 支持 **加粗** 标记，用于行内局部强调，例如：
   * "熟练掌握**HTML,CSS,JavaScript,TypeScript**"
   */
  content: string
}

/** 实习 / 项目里的一条要点："告警功能开发：独立完成……" */
export type Highlight = {
  /** "告警功能开发"、"架构设计"，渲染时自动补全角冒号并加粗 */
  label: string
  content: string
  /** 经历库里的要点 id（只在经历库里有） */
  id?: number
  /** 这条表述来自经历库的哪一条事实 */
  sourceBulletId?: number
  /** 这条有没有经过 AI 改写、事实校验过没过 */
  rewriteMode?: 'demo' | 'model'
  factPassed?: boolean
}

/** 实习经历 */
export type Job = {
  /** 经历库里的经历 id（只在经历库里有） */
  id?: number
  /** 简历这一行来自经历库的哪一段 */
  sourceExperienceId?: number
  /** "2026.06"，只用于展示，模板自己决定怎么拼 */
  start: string
  /** "2026.09" */
  end: string
  company: string
  /** "前端开发实习生" */
  role: string
  /** 有值才画"技术栈：…"这一行 */
  techStack?: string
  highlights: Highlight[]
}

/** 项目经历 */
export type Project = {
  id?: number
  sourceExperienceId?: number
  start: string
  end: string
  /** "拖拽式简历生成器" */
  name: string
  /** "开发" */
  role: string
  techStack?: string
  /** 仓库地址，有值才画"GitHub仓库：…" */
  link?: string
  /** 在线演示地址，有值和 link 并排画在同一行 */
  url?: string
  highlights: Highlight[]
}

/**
 * 基本信息里自己加的补充行，例如「微信：lsq_520」「个人主页：xxx」。
 * 固定那几行（姓名/电话/邮箱/教育背景）不在这里——它们是每份简历都有的骨架；
 * 这里装的是"这个岗位想露出来、那个岗位不必露"的可选项。
 */
export type Extra = {
  /** 冒号前那几个字 */
  label: string
  /** 冒号后正文 */
  value: string
}

/**
 * 基本信息里那几个"固定行"的名字。
 * 删掉一个固定行 = 内容清空 + 记进 hiddenFields，纸上不再画它。
 * 只记"删没删"，不记内容——内容清空后本来就没得记，恢复时重新填。
 */
export type CoreField = 'name' | 'jobIntention' | 'phone' | 'email' | 'education'

/**
 * 可按需加/减的三个模块。
 * 基本信息不是模块（姓名、联系方式这些是简历的骨架，永远在）；
 * 实习经历、项目经历不是每个人都有，所以按模块开关来。
 */
export type ResumeSection = 'skills' | 'jobs' | 'projects'

/** 整份简历 */
export type ResumeData = {
  /** 数据库里的版本 id */
  id?: number
  /** 版本名，如「前端实习版」 */
  title?: string
  /** 投递时贴的 JD 原文 */
  jdText?: string
  isDefault?: boolean
  name: string
  /** "前端开发工程师" */
  jobIntention: string
  phone: string
  email: string
  /** 证件照：现在存的是 base64 数据地址（浏览器里裁好 3:4 再转），没有就不画照片框 */
  photo?: string
  /** 自己加的补充行（微信 / GitHub / 个人主页…）；没有或空数组就不画 */
  extras?: Extra[]
  /** 被删掉的固定行。没这个字段 = 一行都没删 */
  hiddenFields?: CoreField[]
  /**
   * 启用了哪些可选模块（专业技能 / 实习经历 / 项目经历）。
   * - 有这个字段（哪怕是空数组）：按它来，空数组 = 一个模块都没加（新建简历就是这样）
   * - 没有这个字段：老数据，按"该模块有内容就算启用"推断，避免老简历内容失踪
   * 移除模块只是从这张表里拿掉，skills / jobs / projects 里的内容并不清空。
   */
  sections?: ResumeSection[]
  education: {
    /** "江西农业大学" */
    school: string
    /** "软件工程" */
    major: string
    /** "2027届毕业生" */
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
