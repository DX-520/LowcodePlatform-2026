/**
 * 前后端之间唯一的一种错误：带状态码、带业务错误码。
 *
 * 上层靠 `status` / `code` 决定怎么办——401 去登录，
 * `NO_RESUME` 说明账号还是空的（不是出错），其它才是真失败。
 */
export class HttpError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** 把后端的错误体翻译成 HttpError；后端没按约定返回 JSON 时兜底 */
export async function parseError(res: Response): Promise<HttpError> {
  try {
    const body = (await res.json()) as { error?: string; code?: string }
    return new HttpError(res.status, body.error ?? `HTTP ${res.status}`, body.code)
  } catch {
    return new HttpError(res.status, `HTTP ${res.status}`)
  }
}
