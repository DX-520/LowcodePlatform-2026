import mysql from 'mysql2/promise'
import type { Connection, RowDataPacket } from 'mysql2/promise'
import { BASE, DB } from './db.js'

/**
 * 建库建表。
 *
 * 7 张表的结构：
 *   resumes           一份简历的"抬头"（姓名、联系方式、教育背景）
 *   skills            专业技能，按 sort 排
 *   jobs              实习经历
 *   job_highlights    实习里的每一条要点（靠 job_id 挂在某段实习下）
 *   projects          项目经历
 *   project_highlights 项目里的每一条要点
 *
 * 教育背景没有单独建表：单份简历只有一段本科经历，
 * 单独一张永远只有一行的表，意义不大，直接放在 resumes 里。
 */

const CREATE_TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email         VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS resumes (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id       INT UNSIGNED NULL,
    name          VARCHAR(50)  NOT NULL DEFAULT '',
    job_intention VARCHAR(100) NOT NULL DEFAULT '',
    phone         VARCHAR(30)  NOT NULL DEFAULT '',
    email         VARCHAR(100) NOT NULL DEFAULT '',
    -- 证件照存的是 base64 数据地址，varchar 装不下，用 MEDIUMTEXT
    photo         MEDIUMTEXT NULL,
    school        VARCHAR(100) NOT NULL DEFAULT '',
    major         VARCHAR(100) NOT NULL DEFAULT '',
    graduation    VARCHAR(50)  NOT NULL DEFAULT '',
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_resumes_user (user_id),
    CONSTRAINT fk_resumes_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS skills (
    id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id INT UNSIGNED NOT NULL,
    label     VARCHAR(50)  NULL,
    content   TEXT NOT NULL,
    sort      INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_skills_resume (resume_id, sort),
    CONSTRAINT fk_skills_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS jobs (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id  INT UNSIGNED NOT NULL,
    start_text VARCHAR(20)  NOT NULL DEFAULT '',
    end_text   VARCHAR(20)  NOT NULL DEFAULT '',
    company    VARCHAR(100) NOT NULL DEFAULT '',
    role       VARCHAR(100) NOT NULL DEFAULT '',
    tech_stack VARCHAR(255) NULL,
    sort       INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_jobs_resume (resume_id, sort),
    CONSTRAINT fk_jobs_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS job_highlights (
    id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    job_id  INT UNSIGNED NOT NULL,
    label   VARCHAR(100) NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    sort    INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_job_highlights_job (job_id, sort),
    CONSTRAINT fk_job_highlights_job FOREIGN KEY (job_id)
      REFERENCES jobs (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS projects (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id  INT UNSIGNED NOT NULL,
    start_text VARCHAR(20)  NOT NULL DEFAULT '',
    end_text   VARCHAR(20)  NOT NULL DEFAULT '',
    name       VARCHAR(100) NOT NULL DEFAULT '',
    role       VARCHAR(100) NOT NULL DEFAULT '',
    tech_stack VARCHAR(255) NULL,
    link       VARCHAR(255) NULL,
    url        VARCHAR(255) NULL,
    sort       INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_projects_resume (resume_id, sort),
    CONSTRAINT fk_projects_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS project_highlights (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id INT UNSIGNED NOT NULL,
    label      VARCHAR(100) NOT NULL DEFAULT '',
    content    TEXT NOT NULL,
    sort       INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_project_highlights_project (project_id, sort),
    CONSTRAINT fk_project_highlights_project FOREIGN KEY (project_id)
      REFERENCES projects (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
]

/** 建库 + 建表，可以反复执行（都用 IF NOT EXISTS） */
export async function initSchema(): Promise<void> {
  // 先连"没有指定库"的服务器，把库建出来
  const root = await mysql.createConnection({ ...BASE })
  await root.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB.database}\`
     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  )
  await root.end()

  const conn = await mysql.createConnection({
    ...BASE,
    database: DB.database,
  })
  for (const sql of CREATE_TABLES) await conn.query(sql)
  await ensureResumeUserId(conn)
  await ensureProjectUrl(conn)
  await ensurePhotoText(conn)
  await conn.end()
}

/**
 * 老库升级：2026-12-06 证件照改成"浏览器里裁剪 + base64 存库"。
 * 原来的 VARCHAR(255) 只够存个路径，装不下几万字符的 base64，撑炸了会截断成废数据。
 */
async function ensurePhotoText(conn: Connection): Promise<void> {
  const [cols] = await conn.query<RowDataPacket[]>(
    `SELECT DATA_TYPE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND COLUMN_NAME = 'photo'`,
    [DB.database],
  )
  if (cols.length === 0) return
  if (String(cols[0].DATA_TYPE).toLowerCase() === 'mediumtext') return

  await conn.query('ALTER TABLE resumes MODIFY COLUMN photo MEDIUMTEXT NULL')
}

/** 老库升级：2026-12-06 加的项目在线地址列 */
async function ensureProjectUrl(conn: Connection): Promise<void> {
  const [cols] = await conn.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'url'`,
    [DB.database],
  )
  if (cols.length > 0) return
  await conn.query('ALTER TABLE projects ADD COLUMN url VARCHAR(255) NULL AFTER link')
}

/**
 * 老库升级：2026-12-05 之前建的 resumes 表没有 user_id。
 * 这里补一列、加唯一索引和外键——`CREATE TABLE IF NOT EXISTS` 不会改已存在的表，
 * 所以升级要单独写一步。
 */
async function ensureResumeUserId(conn: Connection): Promise<void> {
  const [cols] = await conn.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND COLUMN_NAME = 'user_id'`,
    [DB.database],
  )
  if (cols.length > 0) return

  await conn.query('ALTER TABLE resumes ADD COLUMN user_id INT UNSIGNED NULL AFTER id')
  await conn.query('ALTER TABLE resumes ADD UNIQUE KEY uq_resumes_user (user_id)')
  await conn.query(
    `ALTER TABLE resumes ADD CONSTRAINT fk_resumes_user
       FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`,
  )
}
