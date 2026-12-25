import { useEffect, useState } from 'react'
import { A4, PANEL } from '../constants'

/**
 * 纸张在屏幕上缩放多少。
 * 注意：缩放只影响"看起来多大"，不影响布局尺寸，所以测量永远以 CSS 像素为准。
 *
 * 桌面：纸放在右边那块地方，宽和高都要塞得下，所以取两者的更小值。
 * 手机：纸独占整屏，宽度是唯一的瓶颈，高度靠上下滚动解决——
 *       所以手机上只按宽度算，否则竖着算出来的比例会让纸小得没法看。
 */
export function usePaperScale(mobile = false, sidebarCollapsed = false) {
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const fit = () => {
      if (mobile) {
        // 左右各留 12px 白边
        setScale(Math.min(1, (window.innerWidth - 24) / A4.width))
        return
      }

      const availableHeight = window.innerHeight - 64
      // 左栏收起后整屏都归预览区，不再扣掉面板宽度
      const availableWidth =
        window.innerWidth - (sidebarCollapsed ? 0 : PANEL) - 64
      setScale(
        Math.min(
          1,
          availableHeight / A4.height,
          Math.max(0.3, availableWidth / A4.width),
        ),
      )
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [mobile, sidebarCollapsed])

  return scale
}
