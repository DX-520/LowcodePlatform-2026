/** 页面几何：屏幕上的纸、左栏宽度、页边距，全在这里，别处不要写魔法数字 */

/** A4 @96dpi */
export const A4 = { width: 794, height: 1123 } as const

/** 左侧编辑面板宽度 */
export const PANEL = 340

/** 纸张内边距（屏幕上）＝打印时的页边距 */
export const PAPER_PADDING = 40

/** 一页最多能放多少内容（CSS 像素） */
export const PAGE_CONTENT_HEIGHT = A4.height - PAPER_PADDING * 2

/** 纸上分页线的位置：纸张顶边 + 上内边距 + 一页的内容高度 */
export const BREAK_LINE_TOP = PAPER_PADDING + PAGE_CONTENT_HEIGHT

/** 剩余空间的颜色分档：够宽松 / 快满了 / 已经超了 */
export const fitColor = (remain: number) => {
  if (remain < 0) return { text: '#b91c1c', bg: '#fef2f2' }
  if (remain <= 40) return { text: '#b45309', bg: '#fffbeb' }
  return { text: '#15803d', bg: '#f6fbf7' }
}
