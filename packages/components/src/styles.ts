import type { CSSProperties } from 'react'

/**
 * 简历正文的统一样式（照着 李思琪-前端开发.pdf 的版式抽出来的）。
 * 组件模块都用这里的 token，保证五个模块的标题、行距、字号一致。
 * 注意：antd 的 reset 会清掉 ul 的 list-style，所以列表用「圆点 + flex」画，不依赖浏览器默认样式。
 */

export const FONT_FAMILY =
  '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Source Han Sans SC", "Noto Sans CJK SC", sans-serif'

export const INK = '#111827'
export const MUTED = '#4b5563'

/** 挂在纸张最外层，所有模块继承 */
export const resumeBase: CSSProperties = {
  fontFamily: FONT_FAMILY,
  fontSize: 14.5,
  lineHeight: 1.75,
  color: INK,
  wordBreak: 'break-word',
}

/** 模块标题：粗体 + 深色下划线 */
export const sectionTitle: CSSProperties = {
  fontSize: 17,
  fontWeight: 700,
  letterSpacing: 0.5,
  color: INK,
  lineHeight: 1.3,
  margin: '16px 0 8px',
  paddingBottom: 5,
  borderBottom: `1.5px solid ${INK}`,
}

/** 一条经历的表头：时间 / 单位 / 角色，三等分 */
export const entryHeader: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr 1fr',
  alignItems: 'baseline',
  gap: 8,
  fontWeight: 700,
  color: INK,
  margin: '4px 0 2px',
}

export const entryCellLeft: CSSProperties = { textAlign: 'left' }
export const entryCellCenter: CSSProperties = { textAlign: 'center' }
export const entryCellRight: CSSProperties = { textAlign: 'right' }

/** 正文里的一个条目（经历描述） */
export const entryLine: CSSProperties = {
  marginBottom: 3,
  lineHeight: 1.7,
}

/** 圆点列表的一行 */
export const bulletRow: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  marginBottom: 4,
  lineHeight: 1.7,
}

export const bulletDot: CSSProperties = {
  flexShrink: 0,
  width: 4,
  height: 4,
  borderRadius: '50%',
  background: INK,
  marginTop: 10,
}
