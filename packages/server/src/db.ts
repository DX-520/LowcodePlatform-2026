import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'
import mysql from 'mysql2/promise'
import type { Pool } from 'mysql2/promise'

/**
 * 按"这个文件旁边"找 .env，而不是按启动目录找。
 *
 * 开发时进程在 packages/server 下跑，生产时 PM2 可能在 /opt/resume 下起，
 * 两者的 cwd 不一样。写死相对位置，两种跑法都读得到同一个 .env。
 * 路径是 ../.env：src/db.ts 和 dist/db.js 都会指向 packages/server/.env。
 */
loadEnv({ path: fileURLToPath(new URL('../.env', import.meta.url)) })

/**
 * 数据库连接的唯一出口。
 *
 * 账号密码只从 .env 读，代码里永远不出现明文——
 * .env 已经被 .gitignore 挡住，不会进仓库，也不会被截图进论文。
 */
export const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? 'resume_maker',
} as const

/**
 * 所有连接共用的基础参数。
 *
 * allowPublicKeyRetrieval：MySQL 8 以后默认用 caching_sha2_password 认证，
 * 不走 TLS 时客户端要先向服务器要公钥才能加密密码。这里连的是本机 127.0.0.1，
 * 网络路径上没有第三个人，允许取公钥是安全的；换成远程数据库就该上 TLS，别用这个开关。
 */
export const BASE = {
  host: DB.host,
  port: DB.port,
  user: DB.user,
  password: DB.password,
  allowPublicKeyRetrieval: true,
} as const

/** 连接池：一个进程里复用几条连接，不用每次请求都握手 */
export const pool: Pool = mysql.createPool({
  ...BASE,
  database: DB.database,
  waitForConnections: true,
  connectionLimit: 5,
  charset: 'utf8mb4',
  timezone: '+08:00',
})
