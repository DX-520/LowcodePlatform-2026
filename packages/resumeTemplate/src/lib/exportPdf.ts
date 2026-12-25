import type { ResumeData } from '../data/types'

/**
 * 导出 PDF：走浏览器打印，打印样式由 index.css 的 @media print 控制。
 *
 * 打印对话框里的默认文件名取的是 document.title，
 * 所以先在打印前改成「姓名-求职意向-简历」，打完再改回来。
 */
export function exportResumePdf(data: ResumeData) {
  const previousTitle = document.title
  // 名字/意向可能还没填，别导出成 "-简历"
  const label = [data.name, data.jobIntention].map((s) => s.trim()).filter(Boolean)
  document.title = label.length ? `${label.join('-')}-简历` : '我的简历'

  window.addEventListener(
    'afterprint',
    () => {
      document.title = previousTitle
    },
    { once: true },
  )

  window.print()
}
