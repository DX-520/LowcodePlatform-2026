/**
 * 本地图片文字识别（tesseract.js + 内置中文/英文模型）。
 *
 * 只在两种情况下用到：
 * - PDF 没有文字层（扫描件，或者用「Microsoft Print To PDF」导出导致文字被转成曲线）；
 * - 用户直接拖进来一张简历截图 / 照片。
 *
 * worker、wasm 核心、语言模型都放在 public/tess/ 下随站点一起发布，
 * 运行时不访问外网（模型首次加载后会缓存在 IndexedDB 里）。
 * 这个文件本身也是用到时才动态 import，不进首屏包。
 */

import { detectHeading } from './ruleParser'

export type OcrStage = (message: string) => void

const TESS_BASE = `${import.meta.env.BASE_URL || '/'}tess/`

/** 中文简体 + 英文：简历里经常夹着 Java、Spring Boot 这类英文词 */
const OCR_LANGS = 'chi_sim+eng'

type OcrBbox = { x0: number; y0: number; x1: number; y1: number }
type OcrBlock = { paragraphs?: Array<{ lines?: Array<{ text?: string; bbox?: OcrBbox }> }> }
type OcrPageData = { text?: string; blocks?: OcrBlock[] | null }

type TesseractWorker = {
  recognize: (
    image: HTMLCanvasElement,
    options?: Record<string, unknown>,
    output?: { text?: boolean; blocks?: boolean },
  ) => Promise<{ data: OcrPageData }>
  terminate: () => Promise<unknown>
}

export type OcrSession = {
  /** 识别一张画布上的文字，返回清理过的纯文本 */
  recognize: (canvas: HTMLCanvasElement, onProgress?: (percent: number) => void) => Promise<string>
  terminate: () => Promise<void>
}

export const OCR_UNAVAILABLE_HINT =
  '本地文字识别引擎没能启动（可能是浏览器版本太旧或页面资源没加载全）。请刷新页面重试；仍然不行就复制文字粘贴进来'

/** 打开一个识别会话（加载引擎 + 语言模型）。用完记得 terminate，释放内存 */
export async function openOcrSession(onStage?: OcrStage): Promise<OcrSession> {
  onStage?.('正在准备文字识别引擎…')
  const { createWorker } = await import('tesseract.js')

  let reportProgress: ((percent: number) => void) | null = null
  const logger = (m: { status?: string; progress?: number }) => {
    if (m.status === 'recognizing text' && reportProgress) {
      reportProgress(Math.round((m.progress ?? 0) * 100))
    }
  }

  let worker: TesseractWorker
  try {
    worker = (await createWorker(OCR_LANGS, 1, {
      workerPath: `${TESS_BASE}worker.min.js`,
      corePath: `${TESS_BASE}core`,
      langPath: `${TESS_BASE}lang`,
      gzip: true,
      logger,
    })) as unknown as TesseractWorker
  } catch (err) {
    console.warn('[ocr] 识别引擎启动失败：', err)
    throw new Error(OCR_UNAVAILABLE_HINT)
  }

  return {
    recognize: async (canvas, onProgress) => {
      reportProgress = onProgress ?? null
      try {
        invertDarkBlocks(canvas)
        const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
        const lines = collectOcrLines(data)
        const stitched = lines.length > 0 ? stitchWrappedLines(lines, canvas.width) : ''
        return cleanOcrText(stitched || data.text || '')
      } finally {
        reportProgress = null
      }
    },
    terminate: async () => {
      try {
        await worker.terminate()
      } catch {
        // 收尾失败无所谓，页面关掉进程就没了
      }
    },
  }
}

/* ------------------------------------------------------------------ */
/* 深色块局部反色                                                      */
/* ------------------------------------------------------------------ */

/**
 * OCR 前预处理：把「深色底 + 浅色字」的块（黑底白字的栏目标题条、时间 / 公司标签）
 * 局部反色成「浅底深字」。
 *
 * tesseract 对反白字识别率很低（整条标题经常读成乱码或者干脆漏掉）。
 * 做法：按亮度取深色像素 → 四连通找色块 → 只有面积够大、又不高的块才是标题条 / 标签
 * （普通文字的笔画一块很小，证件照这种大块高度超限，都不动）→ 把块在每一行占的
 * 左右范围整段翻色。翻完标题条变白底黑字，正文黑字白底保持不变，一次 OCR 全读出来。
 */
export function invertDarkBlocks(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  const W = canvas.width
  const H = canvas.height
  const n = W * H
  if (n < 10_000) return

  const img = ctx.getImageData(0, 0, W, H)
  const data = img.data

  const dark = new Uint8Array(n)
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    dark[i] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114 < 110 ? 1 : 0
  }

  // 尺寸阈值都按 A4 宽 595pt 换算，适配任意渲染倍率
  const unit = W / 595
  const minArea = Math.round(240 * unit * unit)
  const maxHeight = Math.round(0.085 * H)
  const minHeight = Math.max(3, Math.round(4 * unit))

  const label = new Int32Array(n)
  const stack: number[] = []
  let compId = 0
  let flipped = 0

  for (let start = 0; start < n; start++) {
    if (!dark[start] || label[start]) continue
    compId += 1
    stack.length = 0
    stack.push(start)
    label[start] = compId
    const pixels: number[] = []
    let minX = W
    let maxX = 0
    let minY = H
    let maxY = 0

    while (stack.length > 0) {
      const idx = stack.pop() as number
      pixels.push(idx)
      const y = (idx / W) | 0
      const x = idx - y * W
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      if (x > 0 && dark[idx - 1] && !label[idx - 1]) {
        label[idx - 1] = compId
        stack.push(idx - 1)
      }
      if (x < W - 1 && dark[idx + 1] && !label[idx + 1]) {
        label[idx + 1] = compId
        stack.push(idx + 1)
      }
      if (y > 0 && dark[idx - W] && !label[idx - W]) {
        label[idx - W] = compId
        stack.push(idx - W)
      }
      if (y < H - 1 && dark[idx + W] && !label[idx + W]) {
        label[idx + W] = compId
        stack.push(idx + W)
      }
    }

    const height = maxY - minY + 1
    if (pixels.length < minArea || height > maxHeight || height < minHeight) continue

    // 色块在每一行占的左右边界 → 整段翻色（顺带把它包围的浅色字一起翻成深色）
    const rows = height
    const rowMin = new Int32Array(rows).fill(W)
    const rowMax = new Int32Array(rows).fill(-1)
    for (const idx of pixels) {
      const y = (idx / W) | 0
      const x = idx - y * W
      const r = y - minY
      if (x < rowMin[r]) rowMin[r] = x
      if (x > rowMax[r]) rowMax[r] = x
    }
    // 很多模板的栏目标题条是一条深色胶囊 + 一根通栏细分隔线，两者在二值图上会连成一块。
    // 逐行看跨度：某一行突然横跨大半页、而整体中位跨度远小于它，这行其实是分隔线，
    // 直接涂白（分隔线本来就不该进 OCR），不要跟着翻色，免得翻出一条通栏黑带影响旁边文字。
    const spans: number[] = []
    for (let r = 0; r < rows; r++) if (rowMax[r] >= 0) spans.push(rowMax[r] - rowMin[r] + 1)
    spans.sort((a, b) => a - b)
    const medianSpan = spans.length > 0 ? spans[spans.length >> 1] : 0
    // 只有连续一小段（薄）的通栏行才是分隔线，整段涂白不翻色；
    // 要是连成一大片的通栏区域（比如横跨整页的标题条 / 胶囊被误合并），照常翻色，不能把它抹掉。
    const thinLimit = Math.max(4, Math.round(H * 0.006))
    const wide: boolean[] = new Array(rows).fill(false)
    for (let r = 0; r < rows; r++) {
      if (rowMax[r] < 0) continue
      const span = rowMax[r] - rowMin[r] + 1
      wide[r] = span > W * 0.7 && span > medianSpan * 3
    }
    for (let r = 0; r < rows; ) {
      if (!wide[r]) {
        r++
        continue
      }
      let end = r
      while (end < rows && wide[end]) end++
      const isThinLine = end - r <= thinLimit
      for (let k = r; k < end; k++) {
        const base = (minY + k) * W
        for (let x = rowMin[k]; x <= rowMax[k]; x++) {
          const p = (base + x) * 4
          if (isThinLine) {
            data[p] = 255
            data[p + 1] = 255
            data[p + 2] = 255
          } else {
            data[p] = 255 - data[p]
            data[p + 1] = 255 - data[p + 1]
            data[p + 2] = 255 - data[p + 2]
          }
        }
      }
      r = end
    }
    for (let r = 0; r < rows; r++) {
      if (rowMax[r] < 0 || wide[r]) continue
      const base = (minY + r) * W
      for (let x = rowMin[r]; x <= rowMax[r]; x++) {
        const p = (base + x) * 4
        data[p] = 255 - data[p]
        data[p + 1] = 255 - data[p + 1]
        data[p + 2] = 255 - data[p + 2]
      }
    }
    flipped += 1
  }

  if (flipped > 0) ctx.putImageData(img, 0, 0)
}

/* ------------------------------------------------------------------ */
/* 折行拼接                                                            */
/* ------------------------------------------------------------------ */

type OcrLine = { text: string; x0: number; y0: number; x1: number; y1: number }

function collectOcrLines(data: OcrPageData): OcrLine[] {
  const out: OcrLine[] = []
  for (const block of data.blocks ?? []) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        const text = (line.text ?? '').replace(/\s+/g, ' ').trim()
        if (!text || !line.bbox) continue
        out.push({ text, ...line.bbox })
      }
    }
  }
  return out
}

/** 一眼就是新条目的行：要点符号开头、短「标签：」开头、日期开头 */
const NEW_ITEM_RE =
  /^(?:[·•●○▪▫◆◇■□▸▹►➢➤✓✔★☆※❖*\-–—]\s*|\d{1,2}\s*[.、)）]\s*|\d{4}\s*[.\-/年]|[^:：]{1,10}[:：])/

/**
 * OCR 把日期里的数字认成相近字母（2O26.O6 / 2O26.Ol / 2O26.O9）时，行首也要算「日期开头」，
 * 否则这种日期行会被当成上一句折行的尾巴拼到别的板块最后一行后面（日期就跟着丢了）。
 */
const MANGLED_DATE_HEAD_RE = /^\d{4}\s*[.\-/年]|^\d{1,2}\s*[.\-/年]\s*\d{1,2}\s*[-–—~～至到]/
const looksLikeDateHead = (text: string): boolean => {
  const s = text.trim().replace(/^[^0-9A-Za-z\u4e00-\u9fff]+/, '')
  const fixed = s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1')
  return MANGLED_DATE_HEAD_RE.test(fixed)
}
/** 句末不该被当成「话没说完」的收尾（含右括号 / 引号） */
const LINE_END_STOP_RE = /[。.;；!！?？:：,，、)）\]】」』"”]$/

/**
 * tesseract 会把一条长要点按页面宽度折成多行，每行都是独立的一行文字。
 * 这里用行的位置信息把「上一行顶到右边界、话还没说完、下一行又和它左对齐、
 * 离得很近」的折行拼回一行，免得一段话被拆成好几条要点。
 */
export function stitchWrappedLines(lines: OcrLine[], canvasWidth: number): string {
  if (lines.length === 0) return ''

  const rights = lines
    .filter((l) => l.text.length >= 8)
    .map((l) => l.x1)
    .sort((a, b) => a - b)
  const rightEdge = rights.length > 0 ? rights[Math.floor(rights.length * 0.9)] : canvasWidth
  const rightTol = canvasWidth * 0.035

  const heights = lines
    .map((l) => l.y1 - l.y0)
    .filter((h) => h > 0)
    .sort((a, b) => a - b)
  const lineHeight = heights[Math.floor(heights.length / 2)] || canvasWidth * 0.02

  const out: string[] = []
  let prev: OcrLine | null = null

  for (const line of lines) {
    const text = line.text
    const prevText = out[out.length - 1]
    const join =
      prev !== null &&
      !!prevText &&
      prev.x1 >= rightEdge - rightTol &&
      !LINE_END_STOP_RE.test(prevText) &&
      !NEW_ITEM_RE.test(text) &&
      !looksLikeDateHead(text) &&
      !detectHeading(prevText) &&
      !detectHeading(text) &&
      line.y0 - prev.y1 <= lineHeight * 1.15 &&
      Math.abs(line.x0 - prev.x0) <= canvasWidth * 0.045

    if (join) {
      const needSpace = /[A-Za-z0-9]$/.test(prevText) && /^[A-Za-z0-9]/.test(text)
      out[out.length - 1] = `${prevText}${needSpace ? ' ' : ''}${text}`
    } else {
      out.push(text)
    }
    prev = line
  }

  return out.join('\n')
}

/* ------------------------------------------------------------------ */
/* 文字清理                                                            */
/* ------------------------------------------------------------------ */

const CJK = '\\u3400-\\u4dbf\\u4e00-\\u9fff'
const CJK_PUNCT = '\\u3000-\\u303f\\uff00-\\uffef'
const CJK_LIKE = `${CJK}${CJK_PUNCT}`

const CJK_GAP_RE = new RegExp(`([${CJK_LIKE}])[ \\t]+(?=[${CJK_LIKE}])`, 'g')
const CJK_TO_ASCII_GAP_RE = new RegExp(`([${CJK}])[ \\t]+(?=[A-Za-z0-9])`, 'g')
const ASCII_TO_CJK_GAP_RE = new RegExp(`([A-Za-z0-9])[ \\t]+(?=[${CJK}])`, 'g')
const CJK_COLON_RE = new RegExp(`([${CJK}])[ \\t]*[:：][ \\t]*`, 'g')
const CJK_COMMA_RE = new RegExp(`([${CJK}])[ \\t]*,[ \\t]*(?=[${CJK}])`, 'g')
const CJK_SEMI_RE = new RegExp(`([${CJK}])[ \\t]*;[ \\t]*(?=[${CJK}])`, 'g')

/** OCR 常见字形混淆（只收会直接影响字段识别的） */
const OCR_FIXES: Array<[RegExp, string]> = [
  [/^由话\s*(?=[：:])/, '电话'],
  [/(^|[\s（(])Al(?=[\s\u4e00-\u9fff])/g, '$1AI'],
  [/\b(Node)\s*[:：]\s*js\b/gi, 'Nodejs'],
]

/**
 * 清理 OCR 出来的文字：
 * - 中文词之间被硬塞的空格去掉（tesseract 对中文常在字间加空格）；
 * - 中文之间夹的逗号 / 分号 / 冒号规整成全角并去空格
 *   （"数据 , 告警" → "数据，告警"；"求职意向 : 前端" → "求职意向：前端"）；
 * - 英文单词之间的空格保留（"Spring Boot" 别拆坏）；
 * - 行首被认成「。」「°」的圆点还原成要点符号；
 * - 常见字形混淆纠正（Al → AI、由话 → 电话）、https;// → https://；
 * - 压掉多余空行。
 */
export function cleanOcrText(raw: string): string {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/\f/g, '\n').split('\n')
  const out: string[] = []

  for (let line of lines) {
    line = line.replace(/[\u00a0\u3000\t]/g, ' ').replace(/ {2,}/g, ' ').trim()
    if (!line) {
      // 最多留一个空行
      if (out.length && out[out.length - 1] !== '') out.push('')
      continue
    }

    // 行首圆点被认成句号 / 度数符号：还原成「·」要点
    line = line.replace(/^[。°]\s*(?=\S)/, '· ')

    // 链接里的冒号被认成 ; 或多了冒号
    line = line.replace(/\b(https?)\s*[:：;]+\s*\/\s*\//gi, '$1://')

    for (const [re, rep] of OCR_FIXES) line = line.replace(re, rep)

    // 中文（含中文标点）之间的空格去掉；中文与英文 / 数字之间的空格也去掉
    line = line.replace(CJK_GAP_RE, '$1')
    line = line.replace(CJK_TO_ASCII_GAP_RE, '$1')
    line = line.replace(ASCII_TO_CJK_GAP_RE, '$1')

    // 中文后面的冒号 / 逗号 / 分号统一成全角，去掉两边的空格
    line = line.replace(CJK_COLON_RE, '$1：')
    line = line.replace(CJK_COMMA_RE, '$1，')
    line = line.replace(CJK_SEMI_RE, '$1；')
    // 全角标点前的空格、左括号后的空格
    line = line.replace(/\s+([，。、；：！？）】」』])/g, '$1')
    line = line.replace(/([（【「『])\s+/g, '$1')

    out.push(line)
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
