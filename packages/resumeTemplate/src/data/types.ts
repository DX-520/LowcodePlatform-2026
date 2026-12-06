/**
 * 简历数据：一份全集，所有模板共享。
 *
 * 原则：数据是货架，模板是来挑货的客人。
 * - 数据里有的字段，模板可以不读（比如某个模板不要照片，就不读 photo）
 * - 模板想多要什么，等那个模板真做了再加字段，老模板不受影响
 *
 * 所以这里尽量"宽"——字段宁可有而不用，也不要为了某个模板量身裁剪。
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
}

/** 实习经历 */
export type Job = {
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

/** 整份简历 */
export type ResumeData = {
  name: string
  /** "前端开发工程师" */
  jobIntention: string
  phone: string
  email: string
  /** 证件照：现在存的是 base64 数据地址（浏览器里裁好 3:4 再转），没有就不画照片框 */
  photo?: string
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
