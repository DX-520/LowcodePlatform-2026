import type { ComponentType, RefObject } from 'react'
import type { ResumeData } from '../data/types'
import type { Typography } from '../layout/fit'
import type { TemplateProps } from '../templates/types'
import { A4, BREAK_LINE_TOP, PAPER_PADDING } from '../constants'

type Props = {
  data: ResumeData
  typo: Typography
  /** 当前模板（来自注册表），换模板只换这个组件 */
  Template: ComponentType<TemplateProps>
  scale: number
  /** 量尺容器：排版引擎从这里读内容高度 */
  contentRef: RefObject<HTMLDivElement | null>
  /** 超出安全区的高度（0 表示没超） */
  overflow: number
  /** 纸四周留多少白：桌面 32，手机 12（屏幕本来就窄） */
  padding?: number
}

/**
 * 右边的 A4 预览。屏幕上带缩放和阴影，打印时由 index.css 还原成真实 A4。
 * 纸上的分页线和红色蒙层是 no-print 的，不会进 PDF。
 */
const PaperPreview = ({
  data,
  typo,
  Template,
  scale,
  contentRef,
  overflow,
  padding = 32,
}: Props) => (
  <main
    className="print-main"
    style={{
      flex: 1,
      display: 'flex',
      // 用子元素的 margin:auto 居中，而不是 justifyContent:center——
      // 后者在"纸张比容器宽"（手机上点"看清楚"）时会把左边挤到滚不到的地方
      justifyContent: 'flex-start',
      alignItems: 'flex-start',
      padding,
      overflow: 'auto',
    }}
  >
    <div
      className="print-scaler"
      style={{
        width: A4.width * scale,
        height: A4.height * scale,
        flexShrink: 0,
        margin: '0 auto',
      }}
    >
      <div
        className="print-paper"
        style={{
          width: A4.width,
          height: A4.height,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          background: '#fff',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.18)',
          padding: PAPER_PADDING,
          boxSizing: 'border-box',
          position: 'relative',
        }}
      >
        {/* flow-root：把段落的外边距关在容器里，否则量出来的高度会少几个像素 */}
        <div ref={contentRef} style={{ display: 'flow-root' }}>
          <Template data={data} typo={typo} />
        </div>

        {/* 分页线 + 超出部分蒙红 */}
        <div
          className="no-print"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: BREAK_LINE_TOP,
              borderTop: overflow ? '1px dashed #dc2626' : '1px dashed #e5e7eb',
            }}
          />

          {overflow > 0 && (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: BREAK_LINE_TOP,
                  height: Math.min(overflow, 400),
                  background: 'rgba(220, 38, 38, 0.10)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: 8,
                  top: BREAK_LINE_TOP + 4,
                  fontSize: 12,
                  lineHeight: '20px',
                  height: 20,
                  color: '#dc2626',
                  background: '#fff',
                  padding: '0 6px',
                  borderRadius: 3,
                  border: '1px solid #fecaca',
                }}
              >
                分页线 · 下面这 {overflow}px 会跑到第 2 页
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  </main>
)

export default PaperPreview
