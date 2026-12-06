import { useEffect, useState } from 'react'

/**
 * 是不是手机/窄屏。
 *
 * 用 matchMedia 而不是只看一次 innerWidth：把电脑窗口拖窄也会实时切成手机版，
 * 这样改样式时不用真拿手机测。阈值 768px 是"平板竖屏"和"手机横屏"的分界。
 */
const QUERY = '(max-width: 768px)'

export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches,
  )

  useEffect(() => {
    const mql = window.matchMedia(QUERY)
    const onChange = () => setMobile(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return mobile
}
