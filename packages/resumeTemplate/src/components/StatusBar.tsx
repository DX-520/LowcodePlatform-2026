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
  /** 嵌在「功能」页的卡片里：不再自带外边距 */
  embedded?: boolean
}

/** 左栏底部常驻：内容多高、一页能放多少、还剩多少、系统压到了第几档 */
const StatusBar = ({
  measured,
  typo,
  level,
  remain,
  overflow,
  overflowLines,
  atFloor,
  compact = false,
  embedded = false,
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

  /** 桌面版：不做大色块，只用一条 4px 进度细条 + 一句短文案 */
  const ratio =
    measured.height === 0
      ? 0
      : Math.max(0, Math.min(1, measured.height / PAGE_CONTENT_HEIGHT))

  const rightText =
    measured.height === 0
      ? '正在测量…'
      : remain < 0
        ? atFloor
          ? `还差 ${overflow}px`
          : `超出 ${overflow}px · 压缩中`
        : `剩余 ${remain}px`

  /** 只在"快满了 / 超出"时才在细条上方多说一句 */
  const warnText =
    measured.height === 0 || remain > 40
      ? ''
      : remain < 0
        ? mainText
        : `快满了，只剩 ${remain}px`

  const tight = remain <= 40

  return (
    <div style={{ padding: embedded ? 0 : '10px 14px 0', flexShrink: 0 }}>
      {warnText && (
        <div
          style={{
            fontSize: 11,
            lineHeight: 1.5,
            color: color.text,
            marginBottom: 6,
          }}
        >
          {warnText}
          {level > 0 && (
            <span style={{ color: '#8a8a8a' }}>
              {' '}
              · 已压缩：{describeLevel(level)}
            </span>
          )}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <div
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            background: '#efefef',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${ratio * 100}%`,
              height: '100%',
              borderRadius: 2,
              background: tight ? color.text : '#15803d',
            }}
          />
        </div>
        <span
          style={{
            fontSize: 11,
            color: tight ? color.text : '#8a8a8a',
            whiteSpace: 'nowrap',
            fontWeight: remain < 0 ? 500 : 400,
          }}
        >
          {rightText}
        </span>
      </div>
    </div>
  )
}

export default StatusBar
