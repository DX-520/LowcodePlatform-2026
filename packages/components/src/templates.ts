import type { CSSProperties } from 'react'
import {
  INK,
  MUTED,
  bulletDot,
  bulletRow,
  entryHeader,
  entryLine,
  resumeBase,
  sectionTitle,
} from './styles'

/**
 * 模板机制：把「内容」和「样式」彻底分开。
 *
 * - 模块只认 ResumeStyles，不直接读 styles.ts；
 * - 画布和打印层拿到当前模板后，把 styles 传下去；
 * - 切换模板只换 id，components 数据一个字节都不动。
 *
 * 这是论文里「内容与样式分离的模板机制」那一节的实际实现。
 */

/** 简历头部（姓名 + 联系方式 + 照片）的样式 */
export interface HeaderStyles {
  container: CSSProperties
  name: CSSProperties
  contact: CSSProperties
  label: CSSProperties
  icon: CSSProperties
  avatarPlaceholderBorder: string
  avatarPlaceholderText: string
}

/** 一套模板能影响的全部样式入口 */
export interface ResumeStyles {
  /** 纸张根元素：字体、字号、行距、正文颜色 */
  page: CSSProperties
  /** 模块标题（教育背景、项目经历…） */
  sectionTitle: CSSProperties
  /** 一条经历的表头（时间 / 单位 / 角色） */
  entryHeader: CSSProperties
  /** 经历描述里的普通一行 */
  entryLine: CSSProperties
  /** 圆点列表行 */
  bulletRow: CSSProperties
  /** 圆点本身 */
  bulletDot: CSSProperties
  /** 条目里的粗体主语（公司名、技术名等） */
  strong: CSSProperties
  /** 头部区域 */
  header: HeaderStyles
}

export type TemplateId = 'minimal' | 'business'

export interface ResumeTemplate {
  id: TemplateId
  name: string
  /** 给用户看的一句话说明，切模板时显示 */
  description: string
  styles: ResumeStyles
}

// --------------------------------------------------
// 模板一：简约（就是当前线上这套，原样保留）
// --------------------------------------------------
const minimal: ResumeTemplate = {
  id: 'minimal',
  name: '简约',
  description: '白底细线标题，克制耐看，适合互联网 / 技术岗位',
  styles: {
    page: { ...resumeBase },
    sectionTitle: { ...sectionTitle },
    entryHeader: { ...entryHeader },
    entryLine: { ...entryLine },
    bulletRow: { ...bulletRow },
    bulletDot: { ...bulletDot },
    strong: { fontWeight: 700, color: INK },
    header: {
      container: { display: 'flex', alignItems: 'flex-start', gap: 24 },
      name: {
        fontSize: 28,
        fontWeight: 800,
        letterSpacing: 1,
        lineHeight: 1.2,
        color: INK,
      },
      contact: {
        marginTop: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        fontSize: 14.5,
        lineHeight: 1.6,
        color: MUTED,
      },
      label: { color: INK, fontWeight: 700 },
      icon: { verticalAlign: '-2px', marginRight: 5, color: MUTED },
      avatarPlaceholderBorder: '#d9d9d9',
      avatarPlaceholderText: '#bfbfbf',
    },
  },
}

// --------------------------------------------------
// 模板二：商务蓝（拉开差异用：深色页眉 + 蓝色小节标题）
// --------------------------------------------------
const ACCENT = '#1d4ed8'
const NAVY = '#0f2a5c'

const business: ResumeTemplate = {
  id: 'business',
  name: '商务蓝',
  description: '深蓝色块页眉、蓝色分隔标题，适合金融 / 国企 / 管理类岗位',
  styles: {
    page: { ...resumeBase, fontSize: 14, lineHeight: 1.7, color: '#1f2937' },
    sectionTitle: {
      fontSize: 16,
      fontWeight: 700,
      letterSpacing: 0.5,
      lineHeight: 1.4,
      color: NAVY,
      margin: '18px 0 8px',
      padding: '4px 10px',
      background: '#eef4ff',
      borderLeft: `4px solid ${ACCENT}`,
    },
    entryHeader: {
      ...entryHeader,
      color: NAVY,
      paddingBottom: 2,
      borderBottom: '1px solid #dbeafe',
      margin: '4px 0 4px',
    },
    entryLine: { ...entryLine, marginBottom: 4 },
    bulletRow: { ...bulletRow },
    bulletDot: { ...bulletDot, background: ACCENT },
    strong: { fontWeight: 700, color: ACCENT },
    header: {
      container: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 24,
        background: NAVY,
        color: '#ffffff',
        padding: '18px 20px',
        margin: '-4px 0 8px',
        borderRadius: 4,
      },
      name: {
        fontSize: 30,
        fontWeight: 800,
        letterSpacing: 1.5,
        lineHeight: 1.2,
        color: '#ffffff',
      },
      contact: {
        marginTop: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        fontSize: 14,
        lineHeight: 1.6,
        color: 'rgba(255, 255, 255, 0.82)',
      },
      label: { color: '#ffffff', fontWeight: 700 },
      icon: { verticalAlign: '-2px', marginRight: 5, color: 'rgba(255, 255, 255, 0.7)' },
      avatarPlaceholderBorder: 'rgba(255, 255, 255, 0.5)',
      avatarPlaceholderText: 'rgba(255, 255, 255, 0.6)',
    },
  },
}

export const templates: Record<TemplateId, ResumeTemplate> = {
  minimal,
  business,
}

/** 按展示顺序排好的模板列表，给选择器用 */
export const templateList: ResumeTemplate[] = [minimal, business]

export const defaultTemplateId: TemplateId = 'minimal'

/** 容错：未知 id（老数据 / 手改 localStorage）一律回落到默认模板 */
export const getTemplate = (id?: string | null): ResumeTemplate => {
  if (id === 'minimal' || id === 'business') return templates[id]
  return templates[defaultTemplateId]
}
