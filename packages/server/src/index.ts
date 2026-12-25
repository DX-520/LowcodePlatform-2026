import express from 'express'
import cookieParser from 'cookie-parser'
import type { NextFunction, Request, Response } from 'express'
import authRouter from './routes/auth.js'
import experiencesRouter from './routes/experiences.js'
import { resumeRouter, resumesRouter } from './routes/resume.js'
import { DB, pool } from './db.js'
import { BadRequestError, NotFoundError } from './store.js'

/**
 * 服务端入口：一个只管简历的 Express 应用。
 *
 * 地址固定 127.0.0.1:3001，前端 dev server（5173）通过 Vite 代理把 /api 转过来，
 * 所以浏览器看到的还是同一个域，不用处理跨域。
 */
const app = express()
app.disable('x-powered-by')

// 简历正文可能有几万字，2MB 足够；再大就是有人在用它干别的
app.use(express.json({ limit: '2mb' }))
// 登录令牌放在 httpOnly Cookie 里，读 Cookie 需要它
app.use(cookieParser())

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({
    ok: true,
    db: `${DB.host}:${DB.port}/${DB.database}`,
  })
})

app.use('/api/auth', authRouter)
app.use('/api/experiences', experiencesRouter)
// 顺序无所谓：两条路径前缀不同，Express 不会互相抢
app.use('/api/resumes', resumesRouter)
app.use('/api/resume', resumeRouter)

app.use((_req, res) => {
  res.status(404).json({ error: '没有这个接口' })
})

// 所有错误的唯一出口：参数错 400、找不到 404，其余 500，并把原因回给前端
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : String(err)
  if (err instanceof BadRequestError) {
    res.status(400).json({ error: message })
    return
  }
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: message })
    return
  }

  // express.json() 抛出的请求体错误（非法 JSON / 太大）自带 4xx 状态码
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN
  if (status === 400) {
    res.status(400).json({ error: '请求体不是合法的 JSON' })
    return
  }
  if (status === 413) {
    res.status(413).json({ error: '请求内容太大了' })
    return
  }

  // 真正的内部错误只写日志，不把 SQL / 堆栈细节回给客户端
  console.error('[server]', err)
  res.status(500).json({ error: '服务器内部错误' })
})

const PORT = Number(process.env.PORT ?? 3001)

app.listen(PORT, '127.0.0.1', () => {
  console.log(`简历服务端已启动：http://127.0.0.1:${PORT}`)
  console.log(`数据库：${DB.host}:${DB.port}/${DB.database}`)
})
