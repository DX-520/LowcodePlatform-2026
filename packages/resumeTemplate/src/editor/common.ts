import type { DataSource } from '../data/useResumeStore'

/**
 * 桌面左栏和手机版共用的「数据存在哪」文案。
 * 可选模块（专业技能 / 实习经历 / 项目经历）的元数据在 data/sections.ts。
 */

/** 数据存在哪：答辩时一眼看得出"这是从库里读的" */
export const sourceBadge = (source: DataSource) => {
  if (source === 'cloud') return { text: '云端', color: '#15803d' }
  if (source === 'guest') return { text: '本机', color: '#b45309' }
  return { text: '连接中…', color: '#6b7280' }
}
