/**
 * 把用户选的照片处理成"证件照"。
 *
 * 要做两件事，都是被现实逼的：
 * 1. **居中裁成 3:4**——模板里的照片框是 96×128，照片不是 3:4 就会被拉变形
 * 2. **缩到 360×480**——手机原图动辄三四 MB，直接塞进数据库既慢又撑字段；
 *    360×480 大约是打印精度的 4 倍，够清楚，转成 JPEG 只占二三十 KB
 *
 * 全程在浏览器里做，服务器只收结果，不需要装图像库（1G 内存的机器装不起）。
 */

const OUT_W = 360
const OUT_H = 480

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      // 常见的失败原因：iPhone 的 HEIC、或后缀对但内容不是图片
      reject(new Error('这张图片浏览器打不开，换一张试试（JPG/PNG 最稳）'))
    }
    img.src = url
  })
}

export async function toPhotoDataUrl(file: File): Promise<string> {
  const img = await loadImage(file)
  const ratio = OUT_W / OUT_H
  const srcRatio = img.width / img.height

  // 从原图正中间切一块 3:4 出来
  let sx = 0
  let sy = 0
  let sw = img.width
  let sh = img.height
  if (srcRatio > ratio) {
    sw = img.height * ratio
    sx = (img.width - sw) / 2
  } else if (srcRatio < ratio) {
    sh = img.width / ratio
    sy = (img.height - sh) / 2
  }

  const canvas = document.createElement('canvas')
  canvas.width = OUT_W
  canvas.height = OUT_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('这台设备的浏览器画不了图，换台设备试试')

  // 透明 PNG 转 JPEG 会变黑底，先铺一层白
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, OUT_W, OUT_H)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H)

  return canvas.toDataURL('image/jpeg', 0.85)
}
