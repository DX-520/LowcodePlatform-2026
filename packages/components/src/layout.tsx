import type { ReactNode } from 'react'
import { entryCellCenter, entryCellLeft, entryCellRight } from './styles'
import type { ResumeStyles } from './templates'

/** 模块标题：具体长什么样由模板决定 */
export const SectionTitle = ({ children, styles }: { children: ReactNode; styles: ResumeStyles }) => (
  <div style={styles.sectionTitle}>{children}</div>
)

/** 一条经历的表头：时间 / 单位 / 角色 */
export const EntryHeader = ({
  left,
  center,
  right,
  styles,
}: {
  left?: ReactNode
  center?: ReactNode
  right?: ReactNode
  styles: ResumeStyles
}) => (
  <div style={styles.entryHeader}>
    <span style={entryCellLeft}>{left}</span>
    <span style={entryCellCenter}>{center}</span>
    <span style={entryCellRight}>{right}</span>
  </div>
)

/** 圆点列表的一行（不依赖 ul 默认样式，打印也稳定） */
export const Bullet = ({ children, styles }: { children: ReactNode; styles: ResumeStyles }) => (
  <div style={styles.bulletRow}>
    <span style={styles.bulletDot} />
    <div style={{ flex: 1 }}>{children}</div>
  </div>
)
