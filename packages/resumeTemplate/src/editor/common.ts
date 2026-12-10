import type { DataSource } from '../data/useResumeStore'

/**
 * 桌面左栏和手机版编辑页共用的两样东西：
 * 1. 四个小节的名字和顺序
 * 2. "数据存在哪"的小圆点文案
 *
 * 只共享这两件事，表单本身各画各的——手机和桌面的排版密度不一样。
 */

/** 左栏的分区。点哪个，就只显示哪个的表单 */
export type TabKey = 'basic' | 'skills' | 'jobs' | 'projects' | 'bank'

export const TABS: { key: TabKey; label: string }[] = [
  { key: 'basic', label: '基本信息' },
  { key: 'skills', label: '专业技能' },
  { key: 'jobs', label: '实习经历' },
  { key: 'projects', label: '项目经历' },
  // 经历库是"事实层"：只放真事，AI 只读
  { key: 'bank', label: '经历库' },
]

/** 数据存在哪：答辩时一眼看得出"这是从库里读的" */
export const sourceBadge = (source: DataSource) => {
  if (source === 'cloud') return { text: '云端', color: '#15803d' }
  if (source === 'guest') return { text: '本机', color: '#b45309' }
  return { text: '连接中…', color: '#6b7280' }
}
