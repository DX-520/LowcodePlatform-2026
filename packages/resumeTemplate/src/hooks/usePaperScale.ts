import { useEffect, useState } from 'react'
import { A4, PANEL } from '../constants'

/**
 * 窗口变小或变窄时，整张纸等比缩小，保证一屏看全。
 * 注意：缩放只影响"看起来多大"，不影响布局尺寸，所以测量永远以 CSS 像素为准。
 */
export function usePaperScale() {
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const fit = () => {
      const availableHeight = window.innerHeight - 64
      const availableWidth = window.innerWidth - PANEL - 64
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
  }, [])

  return scale
}
