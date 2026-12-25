import type { RowDataPacket } from 'mysql2'
import { pool } from './db.js'
import type {
  CoreField,
  ExperienceBank,
  Highlight,
  Job,
  Project,
  ResumeData,
  ResumeSection,
  ResumeSummary,
} from './types.js'

/** 基本信息里那几行固定字段；库里按逗号存 */
const CORE_FIELDS = ['name', 'jobIntention', 'phone', 'email', 'education'] as const

const parseHiddenFields = (raw: string | null): CoreField[] =>
  String(raw ?? '')
    .split(',')
    .filter((k): k is CoreField => (CORE_FIELDS as readonly string[]).includes(k))

/** 可选模块白名单；库里按逗号存，NULL 表示老数据（没存过，前端按内容推断） */
const RESUME_SECTIONS = ['skills', 'jobs', 'projects'] as const

const parseSections = (raw: string | null): ResumeSection[] =>
  String(raw ?? '')
    .split(',')
    .filter((k): k is ResumeSection =>
      (RESUME_SECTIONS as readonly string[]).includes(k),
    )

/**
 * 存 / 取。
 *
 * 2026-12-08 起分两层：
 *
 *   事实层（经历库）  experiences / experience_bullets —— AI 只读
 *   表述层（简历）    resumes + 子表 —— 一个岗位一份，可多份
 *
 * 归属关系：`resumes.user_id` / `experiences.user_id` 说明是谁的，
 * 子表顺着父表 id 走，不再冗余存 user_id。
 *
 * 存的时候是"整份覆盖"：先删旧的子表，再按传进来的顺序重新插。
 * 简历数据量小（几十行），整份覆盖只有一条代码路径，
 * 不会出现"删了一半失败"——这由事务保证。
 */

/* ------------------------------------------------------------------ */
/* 简历版本                                                            */
/* ------------------------------------------------------------------ */

export async function listResumes(userId: number): Promise<ResumeSummary[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, title, job_intention, is_default, updated_at
       FROM resumes WHERE user_id = ?
      ORDER BY is_default DESC, updated_at DESC, id DESC`,
    [userId],
  )
  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title ?? ''),
    jobIntention: String(r.job_intention ?? ''),
    isDefault: Boolean(r.is_default),
    updatedAt: String(r.updated_at ?? ''),
  }))
}

/** 默认版本：is_default 优先，其次最近改过的 */
export async function findDefaultResumeId(userId: number): Promise<number | null> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM resumes WHERE user_id = ?
      ORDER BY is_default DESC, updated_at DESC, id DESC LIMIT 1`,
    [userId],
  )
  return rows.length ? Number(rows[0].id) : null
}

type ResumeRow = RowDataPacket & {
  id: number
  title: string
  jd_text: string | null
  is_default: number
  name: string
  job_intention: string
  phone: string
  email: string
  photo: string | null
  /** 被删掉的固定行，逗号分隔 */
  hidden_fields: string | null
  /** 启用的可选模块，逗号分隔；NULL = 老数据（按内容推断） */
  sections: string | null
  school: string
  major: string
  graduation: string
}

type SkillRow = RowDataPacket & { id: number; label: string | null; content: string }
type JobRow = RowDataPacket & {
  id: number
  start_text: string
  end_text: string
  company: string
  role: string
  tech_stack: string | null
  source_experience_id: number | null
}
type ProjectRow = RowDataPacket & {
  id: number
  start_text: string
  end_text: string
  name: string
  role: string
  tech_stack: string | null
  link: string | null
  url: string | null
  source_experience_id: number | null
}
type HighlightRow = RowDataPacket & {
  id: number
  job_id?: number
  project_id?: number
  label: string
  content: string
  source_bullet_id: number | null
  rewrite_mode: string | null
  fact_passed: number | null
}

/** 读一份简历；不传 resumeId 就读默认版本。没有就返回 null */
export async function readResume(
  userId: number,
  resumeId?: number,
): Promise<ResumeData | null> {
  let id = resumeId
  if (id === undefined) {
    const found = await findDefaultResumeId(userId)
    if (found === null) return null
    id = found
  }

  const [resumeRows] = await pool.query<ResumeRow[]>(
    'SELECT * FROM resumes WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (resumeRows.length === 0) return null
  const r = resumeRows[0]

  const [skillRows] = await pool.query<SkillRow[]>(
    'SELECT id, label, content FROM skills WHERE resume_id = ? ORDER BY sort, id',
    [r.id],
  )
  const [extraRows] = await pool.query<RowDataPacket[]>(
    'SELECT label, value_text FROM resume_extras WHERE resume_id = ? ORDER BY sort, id',
    [r.id],
  )
  const [jobRows] = await pool.query<JobRow[]>(
    `SELECT id, start_text, end_text, company, role, tech_stack, source_experience_id
       FROM jobs WHERE resume_id = ? ORDER BY sort, id`,
    [r.id],
  )
  const [projectRows] = await pool.query<ProjectRow[]>(
    `SELECT id, start_text, end_text, name, role, tech_stack, link, url, source_experience_id
       FROM projects WHERE resume_id = ? ORDER BY sort, id`,
    [r.id],
  )
  const [jobHlRows] = await pool.query<HighlightRow[]>(
    `SELECT h.id, h.job_id, h.label, h.content, h.source_bullet_id, h.rewrite_mode, h.fact_passed
       FROM job_highlights h JOIN jobs j ON j.id = h.job_id
      WHERE j.resume_id = ? ORDER BY h.job_id, h.sort, h.id`,
    [r.id],
  )
  const [projectHlRows] = await pool.query<HighlightRow[]>(
    `SELECT h.id, h.project_id, h.label, h.content, h.source_bullet_id, h.rewrite_mode, h.fact_passed
       FROM project_highlights h JOIN projects p ON p.id = h.project_id
      WHERE p.resume_id = ? ORDER BY h.project_id, h.sort, h.id`,
    [r.id],
  )

  const toHighlight = (row: HighlightRow): Highlight => ({
    label: row.label,
    content: row.content,
    ...(row.id ? { id: Number(row.id) } : {}),
    ...(row.source_bullet_id ? { sourceBulletId: Number(row.source_bullet_id) } : {}),
    ...(row.rewrite_mode ? { rewriteMode: row.rewrite_mode as 'demo' | 'model' } : {}),
    ...(row.fact_passed === null ? {} : { factPassed: Boolean(row.fact_passed) }),
  })

  const group = (rows: HighlightRow[], key: 'job_id' | 'project_id') => {
    const map = new Map<number, Highlight[]>()
    for (const row of rows) {
      const k = Number(row[key])
      const list = map.get(k) ?? []
      list.push(toHighlight(row))
      map.set(k, list)
    }
    return map
  }
  const jobHl = group(jobHlRows, 'job_id')
  const projectHl = group(projectHlRows, 'project_id')

  return {
    id: Number(r.id),
    title: r.title,
    ...(r.jd_text ? { jdText: r.jd_text } : {}),
    isDefault: Boolean(r.is_default),
    name: r.name,
    jobIntention: r.job_intention,
    phone: r.phone,
    email: r.email,
    ...(r.photo ? { photo: r.photo } : {}),
    ...(parseHiddenFields(r.hidden_fields).length > 0
      ? { hiddenFields: parseHiddenFields(r.hidden_fields) }
      : {}),
    // NULL = 老数据，不返回这个字段，让前端按"有内容就算启用"推断；
    // '' = 用户明确把三个模块都移除了，要返回空数组
    ...(r.sections != null ? { sections: parseSections(r.sections) } : {}),
    extras: extraRows.map((e) => ({
      label: String(e.label ?? ''),
      value: String(e.value_text ?? ''),
    })),
    education: {
      school: r.school,
      major: r.major,
      graduation: r.graduation,
    },
    skills: skillRows.map((s) => ({
      ...(s.label ? { label: s.label } : {}),
      content: s.content,
    })),
    jobs: jobRows.map((j) => ({
      id: Number(j.id),
      ...(j.source_experience_id
        ? { sourceExperienceId: Number(j.source_experience_id) }
        : {}),
      start: j.start_text,
      end: j.end_text,
      company: j.company,
      role: j.role,
      ...(j.tech_stack ? { techStack: j.tech_stack } : {}),
      highlights: jobHl.get(j.id) ?? [],
    })),
    projects: projectRows.map((p) => ({
      id: Number(p.id),
      ...(p.source_experience_id
        ? { sourceExperienceId: Number(p.source_experience_id) }
        : {}),
      start: p.start_text,
      end: p.end_text,
      name: p.name,
      role: p.role,
      ...(p.tech_stack ? { techStack: p.tech_stack } : {}),
      ...(p.link ? { link: p.link } : {}),
      ...(p.url ? { url: p.url } : {}),
      highlights: projectHl.get(p.id) ?? [],
    })),
  }
}

/**
 * 新建一个岗位版本。copyFromId 有值时把那边的正文整份复制过来。
 * 第一个版本自动设成默认。
 */
export async function createResume(
  userId: number,
  options: { title?: string; copyFromId?: number } = {},
): Promise<number> {
  // 先把要复制的来源读出来并确认它属于这个用户：
  // 来源不存在就不该留下一个空壳版本
  let source: ResumeData | null = null
  if (options.copyFromId !== undefined) {
    source = await readResume(userId, options.copyFromId)
    if (!source) throw new NotFoundError('要复制的简历不存在')
  }

  // 新建的这份就是"当前在改的"，设成默认；老的默认让位。
  // 不这么做的话，刷新页面会跳回最老的那份，用户会以为刚建的生丢了。
  // 清旧默认 + 插入在同一个事务里：失败时不会出现"一个默认都没有"的中间态。
  const conn = await pool.getConnection()
  let newId: number
  try {
    await conn.beginTransaction()
    await conn.execute('UPDATE resumes SET is_default = 0 WHERE user_id = ?', [userId])
    const [ins] = await conn.execute(
      `INSERT INTO resumes (user_id, title, is_default) VALUES (?, ?, 1)`,
      [userId, options.title ?? '新版本'],
    )
    newId = Number((ins as { insertId: number }).insertId)
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }

  if (source) {
    try {
      await replaceResume(userId, newId, {
        ...source,
        id: newId,
        title: options.title ?? source.title,
        isDefault: true,
      })
    } catch (err) {
      // 复制失败就把刚建的空版本删掉，别留半成品
      await deleteResume(userId, newId).catch(() => {})
      throw err
    }
  }

  return newId
}

export async function deleteResume(userId: number, resumeId: number): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, is_default FROM resumes WHERE id = ? AND user_id = ?',
    [resumeId, userId],
  )
  if (rows.length === 0) throw new NotFoundError('没有这份简历')

  await pool.execute('DELETE FROM resumes WHERE id = ? AND user_id = ?', [
    resumeId,
    userId,
  ])

  // 删掉的正好是默认版本，就再挑一份顶上
  if (Boolean(rows[0].is_default)) {
    const next = await findDefaultResumeId(userId)
    if (next !== null) await setDefaultResume(userId, next)
  }
}

export async function setDefaultResume(userId: number, resumeId: number): Promise<void> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await conn.execute('UPDATE resumes SET is_default = 0 WHERE user_id = ?', [userId])
    const [res] = await conn.execute(
      'UPDATE resumes SET is_default = 1 WHERE id = ? AND user_id = ?',
      [resumeId, userId],
    )
    if ((res as { affectedRows: number }).affectedRows === 0) {
      throw new NotFoundError('没有这份简历')
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/**
 * 整份覆盖某个版本；传进来的数据必须已经过 validateResume。
 *
 * userId 传 null 是给种子数据用的（"待认领"的简历），这时候只校验版本存在。
 */
export async function replaceResume(
  userId: number | null,
  resumeId: number,
  data: ResumeData,
): Promise<void> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [rows] = await conn.query<RowDataPacket[]>(
      userId === null
        ? 'SELECT id, title, jd_text, is_default, hidden_fields, sections FROM resumes WHERE id = ?'
        : 'SELECT id, title, jd_text, is_default, hidden_fields, sections FROM resumes WHERE id = ? AND user_id = ?',
      userId === null ? [resumeId] : [resumeId, userId],
    )
    if (rows.length === 0) throw new NotFoundError('没有这份简历')
    const current = rows[0]

    /*
     * is_default 只允许"升"不允许"降"：
     * - 显式传 true：把同一用户其它版本的默认清掉，再把自己设成默认；
     * - 传 false 或没传：保持数据库里的原值。
     * 前端保存时带上的是加载那一刻的旧值（可能是 false），如果照单全收，
     * 会把当前默认版本清成 0 条默认；反过来传 true 又不清别人，就会出现多条默认。
     */
    const wantsDefault = data.isDefault === true
    if (wantsDefault && userId !== null) {
      await conn.execute(
        'UPDATE resumes SET is_default = 0 WHERE user_id = ? AND id <> ?',
        [userId, resumeId],
      )
    }

    await conn.execute(
      `UPDATE resumes SET
         title = ?, jd_text = ?, is_default = ?,
         name = ?, job_intention = ?, phone = ?, email = ?, photo = ?,
         hidden_fields = ?,
         sections = ?,
         school = ?, major = ?, graduation = ?
       WHERE id = ?`,
      [
        data.title !== undefined ? data.title : String(current.title ?? ''),
        data.jdText !== undefined ? data.jdText : (current.jd_text as string | null),
        wantsDefault ? 1 : Number(current.is_default),
        data.name,
        data.jobIntention,
        data.phone,
        data.email,
        data.photo ?? null,
        // 不传就原样保留：老前端不认识这个字段，整份覆盖会把删除记录抹掉
        data.hiddenFields !== undefined
          ? data.hiddenFields.join(',')
          : String(current.hidden_fields ?? ''),
        // 同样"不传就保留"：老缓存前端 PUT 不带 sections，不能把用户加的模块冲掉；
        // 值保持 NULL 或原样时也别把它变成空串（NULL 和 '' 语义不同）
        data.sections !== undefined
          ? data.sections.join(',')
          : (current.sections as string | null),
        data.education.school,
        data.education.major,
        data.education.graduation,
        resumeId,
      ],
    )

    // 清掉旧的子表（要点先删，再删父表）
    await conn.execute(
      `DELETE h FROM project_highlights h
         JOIN projects p ON p.id = h.project_id
        WHERE p.resume_id = ?`,
      [resumeId],
    )
    await conn.execute(
      `DELETE h FROM job_highlights h
         JOIN jobs j ON j.id = h.job_id
        WHERE j.resume_id = ?`,
      [resumeId],
    )
    await conn.execute('DELETE FROM projects WHERE resume_id = ?', [resumeId])
    await conn.execute('DELETE FROM jobs WHERE resume_id = ?', [resumeId])
    await conn.execute('DELETE FROM skills WHERE resume_id = ?', [resumeId])

    // extras 是唯一"不传就保留"的子表：整份覆盖是别的字段的语义，
    // 但老版本前端不认识 extras，它 PUT 上来会把用户自己加的行抹掉。
    if (data.extras !== undefined) {
      await conn.execute('DELETE FROM resume_extras WHERE resume_id = ?', [resumeId])
    }

    for (const [i, skill] of data.skills.entries()) {
      await conn.execute(
        'INSERT INTO skills (resume_id, label, content, sort) VALUES (?, ?, ?, ?)',
        [resumeId, skill.label ?? null, skill.content, i],
      )
    }

    for (const [i, extra] of (data.extras ?? []).entries()) {
      await conn.execute(
        'INSERT INTO resume_extras (resume_id, label, value_text, sort) VALUES (?, ?, ?, ?)',
        [resumeId, extra.label, extra.value, i],
      )
    }

    for (const [i, job] of data.jobs.entries()) {
      const [result] = await conn.execute(
        `INSERT INTO jobs
           (resume_id, start_text, end_text, company, role, tech_stack,
            source_experience_id, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          resumeId,
          job.start,
          job.end,
          job.company,
          job.role,
          job.techStack ?? null,
          job.sourceExperienceId ?? null,
          i,
        ],
      )
      const jobId = (result as { insertId: number }).insertId
      for (const [k, h] of job.highlights.entries()) {
        await conn.execute(
          `INSERT INTO job_highlights
             (job_id, label, content, source_bullet_id, rewrite_mode, fact_passed, sort)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            jobId,
            h.label,
            h.content,
            h.sourceBulletId ?? null,
            h.rewriteMode ?? null,
            h.factPassed === undefined ? null : h.factPassed ? 1 : 0,
            k,
          ],
        )
      }
    }

    for (const [i, project] of data.projects.entries()) {
      const [result] = await conn.execute(
        `INSERT INTO projects
           (resume_id, start_text, end_text, name, role, tech_stack, link, url,
            source_experience_id, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          resumeId,
          project.start,
          project.end,
          project.name,
          project.role,
          project.techStack ?? null,
          project.link ?? null,
          project.url ?? null,
          project.sourceExperienceId ?? null,
          i,
        ],
      )
      const projectId = (result as { insertId: number }).insertId
      for (const [k, h] of project.highlights.entries()) {
        await conn.execute(
          `INSERT INTO project_highlights
             (project_id, label, content, source_bullet_id, rewrite_mode, fact_passed, sort)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            projectId,
            h.label,
            h.content,
            h.sourceBulletId ?? null,
            h.rewriteMode ?? null,
            h.factPassed === undefined ? null : h.factPassed ? 1 : 0,
            k,
          ],
        )
      }
    }

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/* ------------------------------------------------------------------ */
/* 经历库（事实层）                                                     */
/* ------------------------------------------------------------------ */

export async function readExperiences(userId: number): Promise<ExperienceBank> {
  const [expRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, kind, org, role, start_text, end_text, tech_stack, link, url
       FROM experiences WHERE user_id = ? ORDER BY kind, sort, id`,
    [userId],
  )
  const [bulletRows] = await pool.query<RowDataPacket[]>(
    `SELECT b.id, b.experience_id, b.label, b.content
       FROM experience_bullets b
       JOIN experiences e ON e.id = b.experience_id
      WHERE e.user_id = ? ORDER BY b.experience_id, b.sort, b.id`,
    [userId],
  )

  const byExp = new Map<number, Highlight[]>()
  for (const b of bulletRows) {
    const k = Number(b.experience_id)
    const list = byExp.get(k) ?? []
    list.push({ id: Number(b.id), label: b.label, content: b.content })
    byExp.set(k, list)
  }

  const jobs: Job[] = []
  const projects: Project[] = []
  for (const e of expRows) {
    const highlights = byExp.get(Number(e.id)) ?? []
    if (e.kind === 'project') {
      projects.push({
        id: Number(e.id),
        start: e.start_text,
        end: e.end_text,
        name: e.org,
        role: e.role,
        ...(e.tech_stack ? { techStack: e.tech_stack } : {}),
        ...(e.link ? { link: e.link } : {}),
        ...(e.url ? { url: e.url } : {}),
        highlights,
      })
    } else {
      jobs.push({
        id: Number(e.id),
        start: e.start_text,
        end: e.end_text,
        company: e.org,
        role: e.role,
        ...(e.tech_stack ? { techStack: e.tech_stack } : {}),
        highlights,
      })
    }
  }
  return { jobs, projects }
}

/**
 * 整库覆盖，但**尽量保 id**：
 * 带 id 且属于自己的行原地更新，没有 id 的插入，列表里消失的删除。
 *
 * 为什么不一删了之？因为简历里的 source_bullet_id 指着这些 id，
 * 每次保存经历库都重发一遍新 id，历史简历的"来源"就全断了。
 */
export async function replaceExperiences(
  userId: number,
  bank: ExperienceBank,
): Promise<void> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    // 现有的经历 / 要点，用来判断"这个 id 是不是我的"
    const [existingExp] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM experiences WHERE user_id = ?',
      [userId],
    )
    const ownedExp = new Set(existingExp.map((r) => Number(r.id)))

    // 要点 id 与所属经历的对应关系（按经历校验，不能跨经历套用别人的 id）
    const [existingBullets] = await conn.query<RowDataPacket[]>(
      `SELECT b.id, b.experience_id FROM experience_bullets b
         JOIN experiences e ON e.id = b.experience_id
        WHERE e.user_id = ?`,
      [userId],
    )
    const ownedBullets = new Map<number, number>(
      existingBullets.map((r) => [Number(r.id), Number(r.experience_id)]),
    )

    const keepExp = new Set<number>()

    const writeEntry = async (
      kind: 'job' | 'project',
      item: Job | Project,
      sort: number,
    ): Promise<number> => {
      const org = kind === 'job' ? (item as Job).company : (item as Project).name
      const link = kind === 'project' ? ((item as Project).link ?? null) : null
      const url = kind === 'project' ? ((item as Project).url ?? null) : null
      const values = [
        org,
        item.role,
        item.start,
        item.end,
        item.techStack ?? null,
        link,
        url,
        sort,
      ]

      if (item.id !== undefined && ownedExp.has(item.id)) {
        await conn.execute(
          `UPDATE experiences SET
             kind = ?, org = ?, role = ?, start_text = ?, end_text = ?,
             tech_stack = ?, link = ?, url = ?, sort = ?
           WHERE id = ? AND user_id = ?`,
          [kind, ...values, item.id, userId],
        )
        return item.id
      }

      const [ins] = await conn.execute(
        `INSERT INTO experiences
           (user_id, kind, org, role, start_text, end_text,
            tech_stack, link, url, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, kind, ...values],
      )
      return Number((ins as { insertId: number }).insertId)
    }

    const writeBullets = async (experienceId: number, highlights: Highlight[]) => {
      const keepBullet = new Set<number>()
      for (const [i, h] of highlights.entries()) {
        if (h.id !== undefined && ownedBullets.get(h.id) === experienceId) {
          await conn.execute(
            `UPDATE experience_bullets SET label = ?, content = ?, sort = ?
              WHERE id = ? AND experience_id = ?`,
            [h.label, h.content, i, h.id, experienceId],
          )
          keepBullet.add(h.id)
        } else {
          const [ins] = await conn.execute(
            'INSERT INTO experience_bullets (experience_id, label, content, sort) VALUES (?, ?, ?, ?)',
            [experienceId, h.label, h.content, i],
          )
          keepBullet.add(Number((ins as { insertId: number }).insertId))
        }
      }
      // 删掉这次没带上的旧要点
      const ids = [...keepBullet]
      if (ids.length === 0) {
        await conn.execute('DELETE FROM experience_bullets WHERE experience_id = ?', [
          experienceId,
        ])
      } else {
        await conn.execute(
          `DELETE FROM experience_bullets
            WHERE experience_id = ? AND id NOT IN (${ids.map(() => '?').join(',')})`,
          [experienceId, ...ids],
        )
      }
    }

    for (const [i, job] of bank.jobs.entries()) {
      const id = await writeEntry('job', job, i)
      keepExp.add(id)
      await writeBullets(id, job.highlights)
    }
    for (const [i, project] of bank.projects.entries()) {
      const id = await writeEntry('project', project, i)
      keepExp.add(id)
      await writeBullets(id, project.highlights)
    }

    // 经历库里已经没有的，整段删掉（要点靠外键级联）
    const keep = [...keepExp]
    if (keep.length === 0) {
      await conn.execute('DELETE FROM experiences WHERE user_id = ?', [userId])
    } else {
      await conn.execute(
        `DELETE FROM experiences
          WHERE user_id = ? AND id NOT IN (${keep.map(() => '?').join(',')})`,
        [userId, ...keep],
      )
    }

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/* ------------------------------------------------------------------ */
/* 校验                                                                */
/* ------------------------------------------------------------------ */

/** 校验失败时抛的都是这一种，路由统一转成 400 */
export class BadRequestError extends Error {}
/** 找不到目标时抛这一种，路由统一转成 404 */
export class NotFoundError extends Error {}

export function validateResume(input: unknown): ResumeData {
  const o = requireObject(input, '简历')
  const education = requireObject(o.education, 'education')

  return {
    ...(o.id === undefined ? {} : { id: requireNumber(o.id, 'id') }),
    ...(o.title === undefined ? {} : { title: requireString(o.title, 'title') }),
    ...(o.jdText === undefined ? {} : { jdText: requireString(o.jdText, 'jdText') }),
    ...(o.isDefault === undefined ? {} : { isDefault: Boolean(o.isDefault) }),
    name: requireString(o.name, 'name'),
    jobIntention: requireString(o.jobIntention, 'jobIntention'),
    phone: requireString(o.phone, 'phone'),
    email: requireString(o.email, 'email'),
    ...(o.photo ? { photo: requireString(o.photo, 'photo') } : {}),
    // 不带 hiddenFields 就原样保留（理由同 extras）
    ...(o.hiddenFields === undefined
      ? {}
      : {
          hiddenFields: requireArray(o.hiddenFields, 'hiddenFields')
            .map((k, i) => requireString(k, `hiddenFields[${i}]`))
            .filter((k): k is CoreField =>
              (CORE_FIELDS as readonly string[]).includes(k),
            ),
        }),
    // 不带 extras 就原样保留（见 replaceResume 里的说明）
    ...(o.extras === undefined
      ? {}
      : {
          extras: requireArray(o.extras, 'extras').map((e, i) => {
            const item = requireObject(e, `extras[${i}]`)
            return {
              label: item.label === undefined ? '' : requireString(item.label, `extras[${i}].label`),
              value: item.value === undefined ? '' : requireString(item.value, `extras[${i}].value`),
            }
          }),
        }),
    // 不带 sections 也原样保留（老前端 / 老草稿不认识它）
    ...(o.sections === undefined
      ? {}
      : {
          sections: requireArray(o.sections, 'sections')
            .map((k, i) => requireString(k, `sections[${i}]`))
            .filter((k): k is ResumeSection =>
              (RESUME_SECTIONS as readonly string[]).includes(k),
            ),
        }),
    education: {
      school: requireString(education.school, 'education.school'),
      major: requireString(education.major, 'education.major'),
      graduation: requireString(education.graduation, 'education.graduation'),
    },
    skills: requireArray(o.skills, 'skills').map((s, i) => {
      const item = requireObject(s, `skills[${i}]`)
      return {
        ...(item.label ? { label: requireString(item.label, `skills[${i}].label`) } : {}),
        content: requireString(item.content, `skills[${i}].content`),
      }
    }),
    jobs: requireArray(o.jobs, 'jobs').map((j, i) =>
      validateJobLike(j, `jobs[${i}]`, 'company'),
    ) as Job[],
    projects: requireArray(o.projects, 'projects').map((p, i) =>
      validateJobLike(p, `projects[${i}]`, 'name'),
    ) as Project[],
  }
}

export function validateBank(input: unknown): ExperienceBank {
  const o = requireObject(input, '经历库')
  return {
    jobs: requireArray(o.jobs, 'jobs').map((j, i) =>
      validateJobLike(j, `jobs[${i}]`, 'company'),
    ) as Job[],
    projects: requireArray(o.projects, 'projects').map((p, i) =>
      validateJobLike(p, `projects[${i}]`, 'name'),
    ) as Project[],
  }
}

function validateJobLike(v: unknown, path: string, nameKey: 'company' | 'name') {
  const item = requireObject(v, path)
  return {
    ...(item.id === undefined ? {} : { id: requireNumber(item.id, `${path}.id`) }),
    ...(item.sourceExperienceId === undefined
      ? {}
      : { sourceExperienceId: requireNumber(item.sourceExperienceId, `${path}.sourceExperienceId`) }),
    start: requireString(item.start, `${path}.start`),
    end: requireString(item.end, `${path}.end`),
    [nameKey]: requireString(item[nameKey], `${path}.${nameKey}`),
    role: requireString(item.role, `${path}.role`),
    ...(item.techStack
      ? { techStack: requireString(item.techStack, `${path}.techStack`) }
      : {}),
    ...(item.link ? { link: requireString(item.link, `${path}.link`) } : {}),
    ...(item.url ? { url: requireString(item.url, `${path}.url`) } : {}),
    highlights: requireArray(item.highlights, `${path}.highlights`).map((h, k) => {
      const hl = requireObject(h, `${path}.highlights[${k}]`)
      return {
        ...(hl.id === undefined
          ? {}
          : { id: requireNumber(hl.id, `${path}.highlights[${k}].id`) }),
        ...(hl.sourceBulletId === undefined
          ? {}
          : {
              sourceBulletId: requireNumber(
                hl.sourceBulletId,
                `${path}.highlights[${k}].sourceBulletId`,
              ),
            }),
        ...(hl.rewriteMode === undefined
          ? {}
          : {
              rewriteMode: requireString(
                hl.rewriteMode,
                `${path}.highlights[${k}].rewriteMode`,
              ) as 'demo' | 'model',
            }),
        ...(hl.factPassed === undefined ? {} : { factPassed: Boolean(hl.factPassed) }),
        label: requireString(hl.label, `${path}.highlights[${k}].label`),
        content: requireString(hl.content, `${path}.highlights[${k}].content`),
      }
    }),
  }
}

function requireObject(v: unknown, name: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new BadRequestError(`${name} 必须是一个对象`)
  }
  return v as Record<string, unknown>
}

function requireArray(v: unknown, name: string): unknown[] {
  if (!Array.isArray(v)) throw new BadRequestError(`${name} 必须是数组`)
  return v
}

function requireString(v: unknown, name: string): string {
  if (typeof v !== 'string') throw new BadRequestError(`${name} 必须是字符串`)
  return v
}

function requireNumber(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new BadRequestError(`${name} 必须是数字`)
  }
  return v
}
