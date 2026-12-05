import type { ResumeData } from './types'
import raw from './resume.json'

/**
 * 简历数据。
 *
 * 唯一的真身是 ./resume.json —— 纯数据文件，人和程序都直接改它。
 * 这个文件只负责给它套上类型，本身不含任何内容。
 */
export const resume: ResumeData = raw
