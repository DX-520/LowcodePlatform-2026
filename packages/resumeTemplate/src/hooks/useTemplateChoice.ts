import { useEffect, useState } from 'react'
import { DEFAULT_TEMPLATE_ID } from '../templates/registry'

const STORAGE_KEY = 'resume.template'

/**
 * 当前用哪套模板。选择存在本机浏览器里，刷新和关掉再开都还在。
 * 注意：它和内容数据是两个独立的存储，换模板永远不会碰内容。
 */
export function useTemplateChoice() {
  const [templateId, setTemplateId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_TEMPLATE_ID
    } catch {
      return DEFAULT_TEMPLATE_ID
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, templateId)
    } catch {
      // 隐私模式下存不进去，不影响使用
    }
  }, [templateId])

  return [templateId, setTemplateId] as const
}
