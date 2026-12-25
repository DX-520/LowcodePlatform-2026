import mysql from 'mysql2/promise'
import type { Connection, RowDataPacket } from 'mysql2/promise'
import { BASE, DB } from './db.js'

/**
 * 建库建表。
 *
 * 2026-12-08 起从"一人一份简历"改成"经历库 + 多岗位版本"：
 *
 *   事实层（只读）
 *     experiences          一段实习或项目
 *     experience_bullets   这段经历里的每一条要点，AI 只读不改
 *
 *   表述层（可改、可回溯）
 *     resumes              一份简历 = 一个岗位版本
 *     skills / jobs / projects / *_highlights
 *       jobs/projects 记 source_experience_id
 *       *_highlights 记 source_bullet_id / rewrite_mode / fact_passed
 *
 * 快照语义：简历里存的是自己那份文本，不实时 join 经历库。
 * 以后改经历库，不会悄悄改旧简历。
 */

const CREATE_TABLES = [
  // 一次性数据迁移的完成标记：initSchema() 会被反复执行（每次部署/建库），
  // 数据搬运类迁移只能做一次，靠这张表记住"做过了"
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    name       VARCHAR(100) NOT NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS users (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email         VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // 事实层：经历库
  `CREATE TABLE IF NOT EXISTS experiences (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id    INT UNSIGNED NOT NULL,
    kind       VARCHAR(10) NOT NULL DEFAULT 'job',
    org        VARCHAR(100) NOT NULL DEFAULT '',
    role       VARCHAR(100) NOT NULL DEFAULT '',
    start_text VARCHAR(20)  NOT NULL DEFAULT '',
    end_text   VARCHAR(20)  NOT NULL DEFAULT '',
    tech_stack VARCHAR(255) NULL,
    link       VARCHAR(255) NULL,
    url        VARCHAR(255) NULL,
    sort       INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                          ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_experiences_user (user_id, kind, sort),
    CONSTRAINT fk_experiences_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS experience_bullets (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    experience_id INT UNSIGNED NOT NULL,
    label         VARCHAR(100) NOT NULL DEFAULT '',
    content       TEXT NOT NULL,
    sort          INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_experience_bullets (experience_id, sort),
    CONSTRAINT fk_experience_bullets FOREIGN KEY (experience_id)
      REFERENCES experiences (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // 表述层：一份简历 = 一个岗位版本
  `CREATE TABLE IF NOT EXISTS resumes (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id       INT UNSIGNED NULL,
    title         VARCHAR(100) NOT NULL DEFAULT '',
    jd_text       TEXT NULL,
    is_default    TINYINT(1) NOT NULL DEFAULT 0,
    name          VARCHAR(50)  NOT NULL DEFAULT '',
    job_intention VARCHAR(100) NOT NULL DEFAULT '',
    phone         VARCHAR(30)  NOT NULL DEFAULT '',
    email         VARCHAR(100) NOT NULL DEFAULT '',
    photo         MEDIUMTEXT NULL,
    -- 被删掉的固定行，逗号分隔（name,jobIntention,phone,email,education）
    hidden_fields VARCHAR(300) NOT NULL DEFAULT '',
    -- 启用的可选模块，逗号分隔（skills,jobs,projects）；NULL = 老数据按内容推断
    sections      VARCHAR(120) NULL,
    school        VARCHAR(100) NOT NULL DEFAULT '',
    major         VARCHAR(100) NOT NULL DEFAULT '',
    graduation    VARCHAR(50)  NOT NULL DEFAULT '',
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_resumes_user (user_id),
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

  // 基本信息里自己加的补充行（微信 / GitHub / 个人主页…）。
  // 没做成 resumes 上的 JSON 列，是因为它本质是"一行的列表"，
  // 和 skills 同一种形状，用子表能直接 ORDER BY sort。
  `CREATE TABLE IF NOT EXISTS resume_extras (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id  INT UNSIGNED NOT NULL,
    label      VARCHAR(30)  NOT NULL DEFAULT '',
    value_text VARCHAR(200) NOT NULL DEFAULT '',
    sort       INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_resume_extras_resume (resume_id, sort),
    CONSTRAINT fk_resume_extras_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS jobs (
    id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id            INT UNSIGNED NOT NULL,
    start_text           VARCHAR(20)  NOT NULL DEFAULT '',
    end_text             VARCHAR(20)  NOT NULL DEFAULT '',
    company              VARCHAR(100) NOT NULL DEFAULT '',
    role                 VARCHAR(100) NOT NULL DEFAULT '',
    tech_stack           VARCHAR(255) NULL,
    source_experience_id INT UNSIGNED NULL,
    sort                 INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_jobs_resume (resume_id, sort),
    CONSTRAINT fk_jobs_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS job_highlights (
    id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
    job_id           INT UNSIGNED NOT NULL,
    label            VARCHAR(100) NOT NULL DEFAULT '',
    content          TEXT NOT NULL,
    source_bullet_id INT UNSIGNED NULL,
    rewrite_mode     VARCHAR(10) NULL,
    fact_passed      TINYINT(1) NULL,
    sort             INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_job_highlights_job (job_id, sort),
    CONSTRAINT fk_job_highlights_job FOREIGN KEY (job_id)
      REFERENCES jobs (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS projects (
    id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    resume_id            INT UNSIGNED NOT NULL,
    start_text           VARCHAR(20)  NOT NULL DEFAULT '',
    end_text             VARCHAR(20)  NOT NULL DEFAULT '',
    name                 VARCHAR(100) NOT NULL DEFAULT '',
    role                 VARCHAR(100) NOT NULL DEFAULT '',
    tech_stack           VARCHAR(255) NULL,
    link                 VARCHAR(255) NULL,
    url                  VARCHAR(255) NULL,
    source_experience_id INT UNSIGNED NULL,
    sort                 INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_projects_resume (resume_id, sort),
    CONSTRAINT fk_projects_resume FOREIGN KEY (resume_id)
      REFERENCES resumes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS project_highlights (
    id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id       INT UNSIGNED NOT NULL,
    label            VARCHAR(100) NOT NULL DEFAULT '',
    content          TEXT NOT NULL,
    source_bullet_id INT UNSIGNED NULL,
    rewrite_mode     VARCHAR(10) NULL,
    fact_passed      TINYINT(1) NULL,
    sort             INT NOT NULL DEFAULT 0,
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
  await ensureHiddenFields(conn)
  await ensureSections(conn)
  // 2026-12-08：一人多份 + 经历库
  await dropSingleResumeUnique(conn)
  await ensureMultiResumeColumns(conn)
  await ensureSourceColumns(conn)
  await migrateToExperienceBank(conn)
  // 老库可能因为旧 PUT 语义留下多条 is_default=1，补一次"每人恰好一个默认版本"
  await ensureSingleDefault(conn)
  await conn.end()
}

/**
 * 每个用户恰好有一个默认版本。
 *
 * 旧版 replaceResume 直接把前端传来的 isDefault 写进库，前端手里的旧值
 * 会把别的版本也设成默认（2026-12-10 本地库里就出现了同一个用户两条 is_default=1）。
 * 这里保留"最新更新的那个默认版本"；如果一个默认都没有，就把最近更新的那份设为默认。
 */
async function ensureSingleDefault(conn: Connection): Promise<void> {
  const [users] = await conn.query<RowDataPacket[]>(
    'SELECT DISTINCT user_id FROM resumes WHERE user_id IS NOT NULL',
  )
  for (const u of users) {
    const userId = Number(u.user_id)
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, is_default FROM resumes WHERE user_id = ?
        ORDER BY is_default DESC, updated_at DESC, id DESC`,
      [userId],
    )
    const keep = rows[0]
    if (!keep) continue
    await conn.execute('UPDATE resumes SET is_default = 1 WHERE id = ?', [keep.id])
    await conn.execute(
      'UPDATE resumes SET is_default = 0 WHERE user_id = ? AND id <> ? AND is_default <> 0',
      [userId, keep.id],
    )
  }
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

/** 老库升级：2026-12-25 加的"可选模块开关"列（NULL = 老数据，前端按内容推断） */
async function ensureSections(conn: Connection): Promise<void> {
  const [cols] = await conn.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND COLUMN_NAME = 'sections'`,
    [DB.database],
  )
  if (cols.length > 0) return
  await conn.query(
    'ALTER TABLE resumes ADD COLUMN sections VARCHAR(120) NULL AFTER hidden_fields',
  )
}

/** 老库升级：2026-12-10 加的"被删掉的固定行"列 */
async function ensureHiddenFields(conn: Connection): Promise<void> {
  const [cols] = await conn.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND COLUMN_NAME = 'hidden_fields'`,
    [DB.database],
  )
  if (cols.length > 0) return
  await conn.query(
    `ALTER TABLE resumes ADD COLUMN hidden_fields VARCHAR(300) NOT NULL DEFAULT '' AFTER photo`,
  )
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
 * 这里补一列、加索引和外键——`CREATE TABLE IF NOT EXISTS` 不会改已存在的表，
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
  await conn.query('ALTER TABLE resumes ADD KEY idx_resumes_user (user_id)')
  await conn.query(
    `ALTER TABLE resumes ADD CONSTRAINT fk_resumes_user
       FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`,
  )
}

/**
 * 老库升级：2026-12-08 从"一人一份"改成"一人多份"。
 * 老表上有 UNIQUE KEY uq_resumes_user，必须删掉，否则第二份插不进去。
 */
async function dropSingleResumeUnique(conn: Connection): Promise<void> {
  const [idx] = await conn.query<RowDataPacket[]>(
    `SELECT INDEX_NAME FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND INDEX_NAME = 'uq_resumes_user'`,
    [DB.database],
  )
  if (idx.length === 0) return

  // 这个唯一索引同时被外键 fk_resumes_user 使用，直接 DROP 会报
  // "Cannot drop index: needed in a foreign key constraint"。
  // 顺序：先拆外键 → 删唯一索引 → 补普通索引 → 建回外键。
  const [fk] = await conn.query<RowDataPacket[]>(
    `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes'
        AND CONSTRAINT_NAME = 'fk_resumes_user' AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
    [DB.database],
  )
  if (fk.length > 0) {
    await conn.query('ALTER TABLE resumes DROP FOREIGN KEY fk_resumes_user')
  }

  await conn.query('ALTER TABLE resumes DROP INDEX uq_resumes_user')

  const [plain] = await conn.query<RowDataPacket[]>(
    `SELECT INDEX_NAME FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND INDEX_NAME = 'idx_resumes_user'`,
    [DB.database],
  )
  if (plain.length === 0) {
    await conn.query('ALTER TABLE resumes ADD KEY idx_resumes_user (user_id)')
  }

  if (fk.length > 0) {
    await conn.query(
      `ALTER TABLE resumes ADD CONSTRAINT fk_resumes_user
         FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`,
    )
  }
}

/** 老库升级：resumes 加 title / jd_text / is_default */
async function ensureMultiResumeColumns(conn: Connection): Promise<void> {
  const need: Array<[string, string]> = [
    ['title', `ALTER TABLE resumes ADD COLUMN title VARCHAR(100) NOT NULL DEFAULT '' AFTER user_id`],
    ['jd_text', 'ALTER TABLE resumes ADD COLUMN jd_text TEXT NULL AFTER title'],
    ['is_default', 'ALTER TABLE resumes ADD COLUMN is_default TINYINT(1) NOT NULL DEFAULT 0 AFTER jd_text'],
  ]
  for (const [col, sql] of need) {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'resumes' AND COLUMN_NAME = ?`,
      [DB.database, col],
    )
    if (rows.length === 0) await conn.query(sql)
  }

  // 老库里已有的那份，设成默认版本
  await conn.query(
    `UPDATE resumes SET is_default = 1
      WHERE user_id IS NOT NULL
        AND is_default = 0
        AND id IN (SELECT id FROM (SELECT MIN(id) AS id FROM resumes
                                    WHERE user_id IS NOT NULL GROUP BY user_id) t)`,
  )
  await conn.query(
    `UPDATE resumes SET title = CONCAT('版本 ', id) WHERE title = ''`,
  )
}

/** 老库升级：接上经历库的溯源列 */
async function ensureSourceColumns(conn: Connection): Promise<void> {
  const specs: Array<{ table: string; column: string; sql: string }> = [
    {
      table: 'jobs',
      column: 'source_experience_id',
      sql: 'ALTER TABLE jobs ADD COLUMN source_experience_id INT UNSIGNED NULL AFTER tech_stack',
    },
    {
      table: 'projects',
      column: 'source_experience_id',
      sql: 'ALTER TABLE projects ADD COLUMN source_experience_id INT UNSIGNED NULL AFTER url',
    },
    {
      table: 'job_highlights',
      column: 'source_bullet_id',
      sql: 'ALTER TABLE job_highlights ADD COLUMN source_bullet_id INT UNSIGNED NULL AFTER content',
    },
    {
      table: 'job_highlights',
      column: 'rewrite_mode',
      sql: 'ALTER TABLE job_highlights ADD COLUMN rewrite_mode VARCHAR(10) NULL AFTER source_bullet_id',
    },
    {
      table: 'job_highlights',
      column: 'fact_passed',
      sql: 'ALTER TABLE job_highlights ADD COLUMN fact_passed TINYINT(1) NULL AFTER rewrite_mode',
    },
    {
      table: 'project_highlights',
      column: 'source_bullet_id',
      sql: 'ALTER TABLE project_highlights ADD COLUMN source_bullet_id INT UNSIGNED NULL AFTER content',
    },
    {
      table: 'project_highlights',
      column: 'rewrite_mode',
      sql: 'ALTER TABLE project_highlights ADD COLUMN rewrite_mode VARCHAR(10) NULL AFTER source_bullet_id',
    },
    {
      table: 'project_highlights',
      column: 'fact_passed',
      sql: 'ALTER TABLE project_highlights ADD COLUMN fact_passed TINYINT(1) NULL AFTER rewrite_mode',
    },
  ]

  for (const s of specs) {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [DB.database, s.table, s.column],
    )
    if (rows.length === 0) await conn.query(s.sql)
  }
}

/**
 * 一次性迁移：把现有简历里的 jobs / projects 灌进经历库。
 *
 * 幂等靠 `source_experience_id IS NULL` 判断：迁过的行会被填上，下次跳过。
 * 迁移顺序：先建 experience → 再建它的 bullets → 回填 job/project 的来源
 * → 按 sort 顺序回填每条 highlight 的 source_bullet_id。
 */
async function migrateToExperienceBank(conn: Connection): Promise<void> {
  const MIGRATION = '2026-12-08_experience_bank'
  const [done] = await conn.query<RowDataPacket[]>(
    'SELECT name FROM schema_migrations WHERE name = ?',
    [MIGRATION],
  )
  if (done.length > 0) return

  const [resumes] = await conn.query<RowDataPacket[]>(
    'SELECT id, user_id FROM resumes WHERE user_id IS NOT NULL',
  )

  for (const r of resumes) {
    const resumeId = Number(r.id)
    const userId = Number(r.user_id)

    // ---- 实习 ----
    const [jobs] = await conn.query<RowDataPacket[]>(
      `SELECT id, start_text, end_text, company, role, tech_stack
         FROM jobs WHERE resume_id = ? AND source_experience_id IS NULL ORDER BY sort, id`,
      [resumeId],
    )
    for (const j of jobs) {
      const expId = await insertExperience(conn, userId, 'job', {
        org: j.company,
        role: j.role,
        start: j.start_text,
        end: j.end_text,
        techStack: j.tech_stack,
      })
      const [hls] = await conn.query<RowDataPacket[]>(
        'SELECT id, label, content FROM job_highlights WHERE job_id = ? ORDER BY sort, id',
        [j.id],
      )
      const bulletIds: number[] = []
      for (const [i, h] of hls.entries()) {
        bulletIds.push(await insertBullet(conn, expId, h.label, h.content, i))
      }
      await conn.execute('UPDATE jobs SET source_experience_id = ? WHERE id = ?', [
        expId,
        j.id,
      ])
      for (const [i, h] of hls.entries()) {
        await conn.execute(
          'UPDATE job_highlights SET source_bullet_id = ? WHERE id = ?',
          [bulletIds[i], h.id],
        )
      }
    }

    // ---- 项目 ----
    const [projects] = await conn.query<RowDataPacket[]>(
      `SELECT id, start_text, end_text, name, role, tech_stack, link, url
         FROM projects WHERE resume_id = ? AND source_experience_id IS NULL ORDER BY sort, id`,
      [resumeId],
    )
    for (const p of projects) {
      const expId = await insertExperience(conn, userId, 'project', {
        org: p.name,
        role: p.role,
        start: p.start_text,
        end: p.end_text,
        techStack: p.tech_stack,
        link: p.link,
        url: p.url,
      })
      const [hls] = await conn.query<RowDataPacket[]>(
        'SELECT id, label, content FROM project_highlights WHERE project_id = ? ORDER BY sort, id',
        [p.id],
      )
      const bulletIds: number[] = []
      for (const [i, h] of hls.entries()) {
        bulletIds.push(await insertBullet(conn, expId, h.label, h.content, i))
      }
      await conn.execute('UPDATE projects SET source_experience_id = ? WHERE id = ?', [
        expId,
        p.id,
      ])
      for (const [i, h] of hls.entries()) {
        await conn.execute(
          'UPDATE project_highlights SET source_bullet_id = ? WHERE id = ?',
          [bulletIds[i], h.id],
        )
      }
    }
  }

  // 标记完成：以后 initSchema() 再跑不会把用户新建的手填经历再次搬进经历库
  await conn.query('INSERT IGNORE INTO schema_migrations (name) VALUES (?)', [
    MIGRATION,
  ])
}

function insertExperience(
  conn: Connection,
  userId: number,
  kind: 'job' | 'project',
  v: {
    org: string
    role: string
    start: string
    end: string
    techStack: string | null
    link?: string | null
    url?: string | null
  },
): Promise<number> {
  return conn
    .execute(
      `INSERT INTO experiences
         (user_id, kind, org, role, start_text, end_text, tech_stack, link, url, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        userId,
        kind,
        v.org ?? '',
        v.role ?? '',
        v.start ?? '',
        v.end ?? '',
        v.techStack ?? null,
        v.link ?? null,
        v.url ?? null,
      ],
    )
    .then(([res]) => Number((res as { insertId: number }).insertId))
}

function insertBullet(
  conn: Connection,
  experienceId: number,
  label: string,
  content: string,
  sort: number,
): Promise<number> {
  return conn
    .execute(
      'INSERT INTO experience_bullets (experience_id, label, content, sort) VALUES (?, ?, ?, ?)',
      [experienceId, label ?? '', content ?? '', sort],
    )
    .then(([res]) => Number((res as { insertId: number }).insertId))
}
