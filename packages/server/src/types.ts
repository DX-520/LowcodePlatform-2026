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
}

export type Job = {
  start: string
  end: string
  company: string
  role: string
  techStack?: string
  highlights: Highlight[]
}

export type Project = {
  start: string
  end: string
  name: string
  role: string
  techStack?: string
  link?: string
  url?: string
  highlights: Highlight[]
}

export type ResumeData = {
  name: string
  jobIntention: string
  phone: string
  email: string
  photo?: string
  education: {
    school: string
    major: string
    graduation: string
  }
  skills: Skill[]
  jobs: Job[]
  projects: Project[]
}
