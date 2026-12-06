import type { Typography } from '../layout/fit'
import { describeLevel } from '../layout/fit'
import { PAGE_CONTENT_HEIGHT, fitColor } from '../constants'
import type { Measured } from '../layout/useFitEngine'

type Props = {
  measured: Measured
  typo: Typography
  level: number
  remain: number
  overflow: number
  overflowLines: number
  atFloor: boolean
  /** 手机版：压成一行，别把屏幕吃掉 */
  compact?: boolean
}

/** 左栏顶部常驻：内容多高、一页能放多少、还剩多少、系统压到了第几档 */
const StatusBar = ({
  measured,
  typo,
  level,
  remain,
  overflow,
  overflowLines,
  atFloor,
  compact = false,
}: Props) => {
  const color = fitColor(remain)

  const mainText =
    measured.height === 0
      ? '正在测量…'
      : remain < 0
        ? atFloor
          ? `已到可读性下限（${typo.fontSize}px），还差 ${overflow}px（约 ${overflowLines} 行）· 建议删掉一条要点`
          : `超出 ${overflow}px · 正在压缩…`
        : remain <= 40
          ? `快满了，只剩 ${remain}px`
          : `还剩 ${remain}px`

  /** 手机上屏幕窄，同一句话得说短：只留结论，细节到桌面上看 */
  const shortText =
    measured.height === 0
      ? '正在测量…'
      : remain < 0
        ? atFloor
          ? `还差 ${overflow}px · 建议删一条`
          : `超出 ${overflow}px · 正在压缩`
        : `还剩 ${remain}px`

  if (compact) {
    return (
      <div
        style={{
          padding: '5px 14px',
          borderBottom: '1px solid #eee',
          background: color.bg,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 11,
          lineHeight: '18px',
        }}
      >
        <span style={{ fontWeight: 600, color: color.text }}>{shortText}</span>
        <span style={{ marginLeft: 'auto', color: '#888' }}>
          {level > 0 ? `已压缩 · 第 ${level + 1} 档` : '第 1 档'}
        </span>
      </div>
    )
  }

  return (
    <div
      style={{
        padding: '10px 20px',
        borderBottom: '1px solid #eee',
        background: color.bg,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12,
          color: '#666',
        }}
      >
        <span>内容 {measured.height}px</span>
        <span>可容纳 {PAGE_CONTENT_HEIGHT}px</span>
      </div>

      <div
        style={{
          marginTop: 4,
          fontSize: 12,
          fontWeight: 600,
          color: color.text,
        }}
      >
        {mainText}
      </div>

      {level > 0 && (
        <div style={{ marginTop: 2, fontSize: 11, color: '#888' }}>
          已自动压缩：{describeLevel(level)}
        </div>
      )}
    </div>
  )
}

export default StatusBar
