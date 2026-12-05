import fs from 'node:fs/promises'
import path from 'node:path'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** 简历数据的唯一真身 */
const DATA_FILE = 'src/data/resume.json'

/**
 * 一个只有两个动作的"文件接口"：GET 读、PUT 写。
 * 不是数据库，就是一个 JSON 文件。
 * 只在 dev 时存在；build 出来的静态站没有它。
 */
export const resumeFileApi = (): Plugin => ({
  name: 'resume-file-api',
  configureServer(server) {
    server.middlewares.use('/api/resume', (req, res) => {
      const file = path.resolve(server.config.root, DATA_FILE)

      const sendJson = (code: number, body: unknown) => {
        res.statusCode = code
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(body))
      }

      if (req.method === 'GET') {
        fs.readFile(file, 'utf-8')
          .then((text) => {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(text)
          })
          .catch((err) => sendJson(500, { error: String(err) }))
        return
      }

      if (req.method === 'PUT') {
        const chunks: Buffer[] = []
        req.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
        req.on('end', async () => {
          try {
            const text = Buffer.concat(chunks).toString('utf-8')
            // 先验证是不是合法 JSON，坏了就不写，避免把数据文件写废
            const data = JSON.parse(text)
            await fs.writeFile(
              file,
              JSON.stringify(data, null, 2) + '\n',
              'utf-8',
            )
            sendJson(200, { ok: true, file: DATA_FILE })
          } catch (err) {
            sendJson(400, { error: String(err) })
          }
        })
        return
      }

      sendJson(405, { error: `不支持的方法：${req.method}` })
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  // 2026-12-05 起 /api 改走后端（packages/server → MySQL）。
  // resumeFileApi 保留在这里没有注册：万一哪天要离线演示、后端起不来，
  // 把它加回 plugins 数组就能退回"写 JSON 文件"的老办法。
  plugins: [react()],
  server: {
    proxy: {
      // 只代理自己人，别的路径不碰
      '/api': {
        target: 'http://127.0.0.1:3001',
        // 后端明确监听 127.0.0.1，这里也写 IP，避免 localhost 解析成 IPv6 连不上
        changeOrigin: false,
      },
    },
  },
})
