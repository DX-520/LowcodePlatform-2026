import { useEffect, useState } from 'react'

const STORAGE_KEY = 'resume.sidebarCollapsed'

/**
 * 左侧编辑面板收没收起。记在本机浏览器里，刷新后保持上次的状态。
 * 只影响桌面端的"编辑面板 / 预览"布局，不碰任何简历数据。
 */
export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0')
    } catch {
      // 隐私模式下存不进去，不影响使用
    }
  }, [collapsed])

  return [collapsed, setCollapsed] as const
}
