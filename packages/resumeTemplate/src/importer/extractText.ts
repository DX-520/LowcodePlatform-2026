/**
 * 从拖进来的旧简历文件里抽纯文本。
 *
 * - .pdf：先用 pdfjs-dist 读文字层；没有文字层（扫描件，或文字被转成曲线的 PDF）
 *   就把页面渲染成高清图，走本地 OCR（importer/ocr.ts）。
 * - 图片（png / jpg / webp / bmp）：直接走本地 OCR。
 * - .docx：jszip 读 word/document.xml（段落 + 表格）。
 * - .txt / .md：UTF-8，乱码时回退 GBK。
 * - 老 .doc、heic / tif 这类浏览器解不了的图片：给可操作提示。
 *
 * pdfjs、jszip、tesseract 都是用到时才动态加载，不拖慢首屏。
 */

import { openOcrSession } from './ocr'

export type ExtractedFile = {
  text: string
  kind: 'pdf' | 'docx' | 'text' | 'image'
  fileName: string
  pageCount?: number
  /** 文字来自图片识别（OCR），可能有个别错字 */
  ocr?: boolean
}

export type ExtractOptions = {
  /** 进度文案（读取文件、加载识别引擎、识别到第几页 / 百分之几） */
  onStage?: (message: string) => void
}

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024

export const ACCEPT_ATTR =
  '.pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.bmp,' +
  'application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'text/plain,text/markdown,image/png,image/jpeg,image/webp,image/bmp'

const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'text'])
/** 浏览器能解码、也适合做文字识别的图片格式 */
const OCR_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp'])
/** 认识但浏览器原生解不了的图片格式 */
const OTHER_IMAGE_EXTS = new Set(['gif', 'heic', 'tif', 'tiff'])

export const getFileExt = (name: string): string => {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : ''
}

/** 文件选择 / 拖入前的检查；返回错误文案，没问题返回空串 */
export const checkImportFile = (file: File): string => {
  if (file.size === 0) return '这个文件是空的'
  if (file.size > MAX_IMPORT_BYTES) {
    return `文件有点大（${(file.size / 1024 / 1024).toFixed(1)}MB），请控制在 10MB 以内`
  }
  const ext = getFileExt(file.name)
  if (ext === 'doc') return '老版 .doc 暂不支持，请在 Word 里另存为 .docx，或直接复制文字粘贴'
  if (OTHER_IMAGE_EXTS.has(ext)) return '这种图片格式浏览器解不开，请另存为 PNG / JPG 后再导入'
  if (OCR_IMAGE_EXTS.has(ext)) return ''
  if (!TEXT_EXTS.has(ext) && ext !== 'pdf' && ext !== 'docx') {
    return `暂不支持 .${ext || '未知'} 文件，支持 PDF / Word(.docx) / TXT / Markdown / 图片(PNG、JPG)`
  }
  return ''
}

/** 先按 UTF-8 解码；出现大量替换符时再试 GBK（Windows 记事本老文件常见） */
export function decodeTextBuffer(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  }
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  const bad = (utf8.match(/\ufffd/g) ?? []).length
  if (bad > 2) {
    try {
      const gbk = new TextDecoder('gbk').decode(bytes)
      if ((gbk.match(/\ufffd/g) ?? []).length < bad) return gbk
    } catch {
      // 某些环境不支持 gbk 解码器，就继续用 utf-8 的结果
    }
  }
  return utf8
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/** pdfjs 传回来的文本片段（只取用得到的字段，方便单测） */
export type PdfTextItem = {
  str?: string
  transform?: number[]
  width?: number
  hasEOL?: boolean
}

/**
 * 把 pdfjs 的文本片段拼成「一行一行」的文字。
 *
 * pdfjs 的一个 item 可能只是一个词或半个句子，行尾靠 hasEOL 或 y 坐标变化判断。
 * 同一行里两块之间有明显空隙时，只在两边都是英文/数字时补空格，
 * 避免把中文词硬拆开（"前端 开发"）。
 */
export function pdfItemsToLines(items: PdfTextItem[]): string[] {
  const lines: string[] = []
  let cur = ''
  let prevY: number | null = null
  let prevX = 0
  let prevW = 0
  let prevSize = 10

  const pushLine = () => {
    const t = cur.replace(/\s+$/, '').trimStart()
    if (t.trim()) lines.push(t)
    cur = ''
  }

  for (const item of items) {
    const s = item.str
    if (s === undefined) continue
    const tf = item.transform
    const x = tf ? tf[4] ?? 0 : 0
    const y = tf ? tf[5] ?? 0 : 0
    const size = tf ? Math.abs(tf[3] || tf[0] || 10) : prevSize

    if (prevY !== null && tf && Math.abs(y - prevY) > Math.max(2, size * 0.5)) {
      pushLine()
    } else if (cur && tf) {
      const gap = x - (prevX + prevW)
      const last = cur.slice(-1)
      const first = s.charAt(0)
      if (gap > 0) {
        // 中文之间要隔大半个字宽才补空格，英文/数字之间按小间隙补：
        // 既能把「张三」和「求职意向」这种分栏拼开，又不会把中文词拆成「前端 开发」
        const cjk = /[\u4e00-\u9fff]/
        const threshold = cjk.test(last) && cjk.test(first) ? size * 0.9 : size * 0.45
        if (gap > threshold && !/[，。；：、,.;:]/.test(last) && !/[，。；：、,.;:]/.test(first)) {
          cur += ' '
        }
      }
    }
    cur += s
    if (tf) {
      prevY = y
      prevX = x
      prevW = item.width ?? s.length * size * 0.5
      prevSize = size
    }
    if (item.hasEOL) pushLine()
  }
  pushLine()
  return lines
}

/**
 * pdfjs-dist v6 用到了几个 ES2025 才有的 API（Promise.try / Uint8Array.toHex / Math.sumPrecise）。
 * 2024 年以前的浏览器内核没有它们，PDF 会直接读失败；这里补小垫片，补完不影响现代浏览器。
 */
function ensurePdfPolyfills() {
  const P = Promise as unknown as {
    try?: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => Promise<unknown>
  }
  if (typeof P.try !== 'function') {
    P.try = (fn, ...args) => new Promise((resolve) => resolve(fn(...args)))
  }
  const U8 = Uint8Array.prototype as unknown as { toHex?: () => string }
  if (typeof U8.toHex !== 'function') {
    U8.toHex = function (this: Uint8Array) {
      let s = ''
      for (let i = 0; i < this.length; i++) s += this[i].toString(16).padStart(2, '0')
      return s
    }
  }
  const M = Math as unknown as { sumPrecise?: (values: Iterable<number>) => number }
  if (typeof M.sumPrecise !== 'function') {
    M.sumPrecise = (values) => {
      let sum = 0
      for (const v of values) sum += v
      return sum
    }
  }
}

/* ------------------------------------------------------------------ */
/* 无文字层 PDF / 图片 → 本地 OCR                                       */
/* ------------------------------------------------------------------ */

/** PDF 做 OCR 时最多识别几页（简历一般 1–2 页，扫描件太长的部分不读了） */
const OCR_PDF_MAX_PAGES = 3
/** 渲染分辨率：A4 在 scale=3 时约 1786×2526（约 228 DPI），小字号也认得清 */
const OCR_PDF_SCALE = 3
const OCR_RENDER_MAX_PIXELS = 6_000_000
/** 图片统一缩放到这个宽度再做 OCR（截图一般只有 700–800px 宽，小字直接认会糊） */
const OCR_IMAGE_TARGET_WIDTH = 1600
const OCR_IMAGE_MAX_SIDE = 5000

type RenderablePdfPage = {
  getViewport: (params: { scale: number }) => { width: number; height: number }
  render: (params: { canvas: HTMLCanvasElement; viewport: unknown }) => { promise: Promise<void> }
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>
}

type ImageRect = { x: number; y: number; w: number; h: number }

const multiplyMatrix = (m: number[], n: number[]): number[] => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

/**
 * 找出页面上画的位图（证件照、图标、装饰图）在页面上的矩形范围。
 * OCR 前把这些区域涂白：否则 tesseract 会从照片边缘读出"wy""E绍"这类乱码，
 * 粘在旁边的文字后面（求职意向、邮箱那几行就在证件照旁边）。
 * 返回坐标是 PDF 页面坐标（单位 pt，原点在左下角）；解析失败返回空数组。
 */
async function findPdfImageRects(page: unknown, pdfjs: typeof import('pdfjs-dist')): Promise<ImageRect[]> {
  const p = page as RenderablePdfPage
  if (typeof p.getOperatorList !== 'function') return []
  let ops: { fnArray: number[]; argsArray: unknown[][] }
  try {
    ops = await p.getOperatorList()
  } catch {
    return []
  }
  const OPS = (pdfjs as unknown as { OPS?: Record<string, number> }).OPS
  if (!OPS) return []
  const paintFns = new Set(
    [
      'paintImageXObject',
      'paintInlineImageXObject',
      'paintImageMaskXObject',
      'paintImageXObjectRepeat',
      'paintInlineImageXObjectGroup',
      'paintImageMaskXObjectGroup',
    ]
      .map((k) => OPS[k])
      .filter((v): v is number => typeof v === 'number'),
  )
  const rects: ImageRect[] = []
  let ctm = [1, 0, 0, 1, 0, 0]
  const stack: number[][] = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    if (fn === OPS.save) {
      stack.push(ctm)
    } else if (fn === OPS.restore) {
      ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
    } else if (fn === OPS.transform) {
      const a = ops.argsArray[i] as number[] | undefined
      if (a && a.length >= 6) ctm = multiplyMatrix(ctm, a.slice(0, 6))
    } else if (paintFns.has(fn)) {
      // 图片按 1×1 单位正方形绘制，经当前变换矩阵映射到页面坐标
      const corners = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([ux, uy]) => [ctm[0] * ux + ctm[2] * uy + ctm[4], ctm[1] * ux + ctm[3] * uy + ctm[5]])
      const xs = corners.map((c) => c[0])
      const ys = corners.map((c) => c[1])
      const x0 = Math.min(...xs)
      const x1 = Math.max(...xs)
      const y0 = Math.min(...ys)
      const y1 = Math.max(...ys)
      if (x1 - x0 >= 4 && y1 - y0 >= 4) rects.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
    }
  }
  return rects
}

async function renderPdfPageToCanvas(
  page: unknown,
  pdfjs: typeof import('pdfjs-dist'),
): Promise<HTMLCanvasElement> {
  const p = page as RenderablePdfPage
  const base = p.getViewport({ scale: 1 })
  const area = base.width * base.height
  const scale =
    area * OCR_PDF_SCALE * OCR_PDF_SCALE > OCR_RENDER_MAX_PIXELS
      ? Math.sqrt(OCR_RENDER_MAX_PIXELS / area)
      : OCR_PDF_SCALE
  const viewport = p.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(viewport.width))
  canvas.height = Math.max(1, Math.round(viewport.height))
  // willReadFrequently：让浏览器用 CPU 栅格化这张 canvas——不同显卡 / 有无 GPU 渲染出来的
  // 抗锯齿像素会略有差别，OCR 结果就会飘；统一走软件栅格后每次识别更稳定，顺带省掉 GPU 回读
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (ctx) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  await p.render({ canvas, viewport }).promise

  // 把页面上的位图区域涂白，避免 OCR 把照片里的纹理读成乱码粘到正文上
  if (ctx) {
    const rects = await findPdfImageRects(page, pdfjs)
    for (const r of rects) {
      const x = r.x * scale
      const y = (base.height - r.y - r.h) * scale
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x - 4, y - 4, r.w * scale + 8, r.h * scale + 8)
    }
  }
  return canvas
}

function formatStage(prefix: string, percent: number, withPercent: boolean): string {
  return withPercent ? `${prefix}… ${percent}%` : `${prefix}…`
}

async function ocrPdfWithDoc(
  fileName: string,
  doc: { numPages: number; getPage: (n: number) => Promise<unknown> },
  pdfjs: typeof import('pdfjs-dist'),
  onStage: (message: string) => void,
): Promise<ExtractedFile> {
  const pageCount = doc.numPages
  const pages = Math.min(pageCount, OCR_PDF_MAX_PAGES)
  onStage(`这份 PDF 没有文字层（扫描件或文字被转成了图形），正在加载图片文字识别…`)
  const session = await openOcrSession(onStage)
  try {
    const parts: string[] = []
    for (let i = 1; i <= pages; i++) {
      const prefix =
        pages > 1 ? `正在识别图片文字（第 ${i}/${pages} 页）` : '正在识别图片文字'
      onStage(`${prefix}…`)
      const page = await doc.getPage(i)
      const canvas = await renderPdfPageToCanvas(page, pdfjs)
      let lastStep = -1
      const text = await session.recognize(canvas, (pct) => {
        const step = Math.floor(pct / 10) * 10
        if (step !== lastStep && step > 0) {
          lastStep = step
          onStage(formatStage(prefix, pct, true))
        }
      })
      canvas.width = 0
      canvas.height = 0
      if (text) parts.push(text)
    }
    const text = parts.join('\n\n').trim()
    if (text.replace(/\s/g, '').length < 10) {
      throw new Error(
        '这份 PDF 没有文字层，图片文字识别也没认出内容。请确认文件清晰正放，或直接把文字复制粘贴进来',
      )
    }
    return { text, kind: 'pdf', fileName, pageCount, ocr: true }
  } finally {
    await session.terminate()
  }
}

/**
 * 裁掉图片四周的大片空白（只留内容外一圈白边）。
 * 截图往往带着半屏空白，整张丢给 tesseract 既慢又容易出现整行漏识；裁完内容占满画面，识别更稳。
 */
function trimWhiteMargins(canvas: HTMLCanvasElement, pad = 28): HTMLCanvasElement {
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const W = canvas.width
  const H = canvas.height
  if (W * H > 40_000_000) return canvas
  const data = ctx.getImageData(0, 0, W, H).data
  let minX = W
  let minY = H
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < H; y++) {
    const row = y * W * 4
    for (let x = 0; x < W; x++) {
      const p = row + x * 4
      if (data[p] < 235 || data[p + 1] < 235 || data[p + 2] < 235) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return canvas
  const x0 = Math.max(0, minX - pad)
  const y0 = Math.max(0, minY - pad)
  const x1 = Math.min(W, maxX + pad + 1)
  const y1 = Math.min(H, maxY + pad + 1)
  if (x0 === 0 && y0 === 0 && x1 === W && y1 === H) return canvas
  const out = document.createElement('canvas')
  out.width = x1 - x0
  out.height = y1 - y0
  const octx = out.getContext('2d')
  if (!octx) return canvas
  octx.fillStyle = '#ffffff'
  octx.fillRect(0, 0, out.width, out.height)
  octx.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}

async function extractImage(file: File, onStage: (message: string) => void): Promise<ExtractedFile> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('这张图片打不开，请另存为 PNG / JPG 后再导入')
  }
  const canvas = document.createElement('canvas')
  try {
    // 统一缩放到 1600px 宽（窄截图放大、大图缩小），字高合适 tesseract 才认得准
    const scale = Math.min(OCR_IMAGE_TARGET_WIDTH / bitmap.width, 2.5)
    const scaledW = bitmap.width * scale
    const scaledH = bitmap.height * scale
    const fit = Math.min(1, OCR_IMAGE_MAX_SIDE / Math.max(scaledW, scaledH))
    const w = Math.max(1, Math.round(scaledW * fit))
    const h = Math.max(1, Math.round(scaledH * fit))
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持图片处理，请换一个浏览器再试')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, w, h)
  } finally {
    bitmap.close?.()
  }

  const target = trimWhiteMargins(canvas)
  const session = await openOcrSession(onStage)
  try {
    const prefix = '正在识别图片里的文字'
    onStage(`${prefix}…`)
    let lastStep = -1
    const text = await session.recognize(target, (pct) => {
      const step = Math.floor(pct / 10) * 10
      if (step !== lastStep && step > 0) {
        lastStep = step
        onStage(formatStage(prefix, pct, true))
      }
    })
    if (text.replace(/\s/g, '').length < 10) {
      throw new Error('这张图片里没认出文字。请换一张更清晰的截图，或直接把文字复制粘贴进来')
    }
    return { text, kind: 'image', fileName: file.name, ocr: true }
  } finally {
    await session.terminate()
    canvas.width = 0
    canvas.height = 0
    if (target !== canvas) {
      target.width = 0
      target.height = 0
    }
  }
}

async function extractPdf(file: File, onStage: (message: string) => void): Promise<ExtractedFile> {
  ensurePdfPolyfills()
  const pdfjs = await import('pdfjs-dist')
  const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  // 加 ?v= 绕过旧缓存：线上曾因 nginx 缺 .mjs MIME 把 worker 当 octet-stream 返回，
  // 浏览器把那次失败/错误的响应缓存住后，页面刷新仍会命中旧缓存；换 URL 强制重新取。
  pdfjs.GlobalWorkerOptions.workerSrc = `${workerMod.default}?v=2`

  const data = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data })
  const doc = await task.promise
  try {
    const pages: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const lines = pdfItemsToLines(content.items as PdfTextItem[])
      if (lines.length) pages.push(lines.join('\n'))
    }
    const text = pages.join('\n\n').trim()
    if (text.replace(/\s/g, '').length >= 20) {
      return { text, kind: 'pdf', fileName: file.name, pageCount: doc.numPages }
    }
    // 没有文字层：扫描件，或打印时文字被转成曲线的 PDF → 渲染成图后本地 OCR
    return await ocrPdfWithDoc(file.name, doc, pdfjs, onStage)
  } finally {
    // v6 里 destroy 挂在 loadingTask 上（PDFDocumentProxy 只有 cleanup）
    await task.destroy()
  }
}

/* ------------------------------------------------------------------ */
/* DOCX                                                                */
/* ------------------------------------------------------------------ */

const localName = (el: Element): string => el.localName || el.nodeName.replace(/^.*:/, '')

async function extractDocx(file: File): Promise<ExtractedFile> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const xmlFile = zip.file('word/document.xml')
  if (!xmlFile) throw new Error('这个文件不是有效的 .docx（读不到正文），请确认文件没有损坏')
  const xml = await xmlFile.async('string')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const body = doc.getElementsByTagName('w:body')[0]
  if (!body) throw new Error('这个 Word 文档读不到正文')

  const lines: string[] = []

  const paragraphText = (p: Element): string => {
    let out = ''
    const walk = (node: Node) => {
      if (node.nodeType !== 1) return
      const el = node as Element
      const name = localName(el)
      if (name === 't') {
        out += el.textContent ?? ''
        return
      }
      if (name === 'tab') {
        out += '\t'
        return
      }
      if (name === 'br' || name === 'cr') {
        out += '\n'
        return
      }
      if (name === 'delText' || name === 'instrText') return
      for (const child of Array.from(el.childNodes)) walk(child)
    }
    for (const child of Array.from(p.childNodes)) walk(child)
    return out
  }

  const walkBlocks = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const name = localName(child)
      if (name === 'p') {
        const t = paragraphText(child)
          .split('\n')
          .map((s) => s.replace(/\t+/g, '  ').trim())
          .filter(Boolean)
        lines.push(...t)
      } else if (name === 'tbl') {
        for (const tr of Array.from(child.children)) {
          if (localName(tr) !== 'tr') continue
          const cells: string[] = []
          for (const tc of Array.from(tr.children)) {
            if (localName(tc) !== 'tc') continue
            const texts: string[] = []
            for (const p of Array.from(tc.getElementsByTagName('w:p'))) {
              const t = paragraphText(p).replace(/\t+/g, ' ').trim()
              if (t) texts.push(t)
            }
            const cellText = texts.join(' ')
            if (cellText) cells.push(cellText)
          }
          if (cells.length) lines.push(cells.join(' | '))
        }
      } else if (name === 'sdt' || name === 'sdtContent' || name === 'body') {
        walkBlocks(child)
      }
    }
  }

  walkBlocks(body)
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (text.replace(/\s/g, '').length < 10) throw new Error('这个 Word 文档里没有读到文字')
  return { text, kind: 'docx', fileName: file.name }
}

/* ------------------------------------------------------------------ */
/* 入口                                                                */
/* ------------------------------------------------------------------ */

export async function extractTextFromFile(
  file: File,
  options: ExtractOptions = {},
): Promise<ExtractedFile> {
  const problem = checkImportFile(file)
  if (problem) throw new Error(problem)

  const onStage = options.onStage ?? (() => {})
  const ext = getFileExt(file.name)
  if (ext === 'pdf') return extractPdf(file, onStage)
  if (ext === 'docx') return extractDocx(file)
  if (OCR_IMAGE_EXTS.has(ext)) return extractImage(file, onStage)

  const text = decodeTextBuffer(await file.arrayBuffer()).trim()
  if (!text) throw new Error('这个文件里没有文字')
  return { text, kind: 'text', fileName: file.name }
}
