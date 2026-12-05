// 纸张尺寸统一常量：屏幕预览与打印导出共用，保证所见即所得
// 794 × 1123 px ≈ A4 (210 × 297 mm) @96dpi
export const PAPER = {
  width: 794,
  height: 1123,
  padding: 24,
} as const
