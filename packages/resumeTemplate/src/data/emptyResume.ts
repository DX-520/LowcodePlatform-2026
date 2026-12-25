import type { ResumeData } from './types'

/**
 * 一张空白简历。
 *
 * 注册完的新账号、或者游客第一次打开，都从这里开始——
 * 空白不是错误，是"还没写"的正常状态，模板照样能画出来。
 */
export const emptyResume = (): ResumeData => ({
  name: '',
  jobIntention: '',
  phone: '',
  email: '',
  education: { school: '', major: '', graduation: '' },
  // 三个可选模块默认一个都不摆，用户点「＋ 模块」按需添加
  sections: [],
  skills: [],
  jobs: [],
  projects: [],
})
