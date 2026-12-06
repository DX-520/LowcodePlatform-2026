import type { RowDataPacket } from 'mysql2'
import { pool } from './db.js'
import type { Highlight, ResumeData } from './types.js'

/**
 * 存 / 取一份简历。
 *
 * 归属关系只有一层：`resumes.user_id` 说明"这份简历是谁的"，
 * 技能、实习、项目都挂在 resume_id 下面。子表不再冗余存 user_id——
 * 多存一份就会多一份不一致的可能，查的时候顺着 resume_id 走就够了。
 *
 * 存的时候是"整份覆盖"：先把旧的子表全删了，再按传进来的顺序重新插一遍。
 * 为什么不用逐条 diff 更新？因为简历的数据量很小（几十行），
 * 整份覆盖只有一条代码路径，不会出现"删了一半失败"的中间状态——
 * 这由事务保证：要么全成，要么回到存之前的样子。
 */

/** 每人一份简历（表上有 UNIQUE(user_id) 兜底，就算并发也插不进第二份） */
export async function findResumeId(userId: number): Promise<number | null> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM resumes WHERE user_id = ?',
    [userId],
  )
  return rows.length ? Number(rows[0].id) : null
}

type ResumeRow = RowDataPacket & {
  id: number
  name: string
  job_intention: string
  phone: string
  email: string
  photo: string | null
  school: string
  major: string
  graduation: string
}

type SkillRow = RowDataPacket & {
  id: number
  label: string | null
  content: string
}

type JobRow = RowDataPacket & {
  id: number
  start_text: string
  end_text: string
  company: string
  role: string
  tech_stack: string | null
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
}

type HighlightRow = RowDataPacket & {
  job_id?: number
  project_id?: number
  label: string
  content: string
}

/** 读某个用户的简历；还没建过就返回 null（前端会当成"空白简历"） */
export async function readResume(userId: number): Promise<ResumeData | null> {
  const [resumeRows] = await pool.query<ResumeRow[]>(
    'SELECT * FROM resumes WHERE user_id = ?',
    [userId],
  )
  if (resumeRows.length === 0) return null
  const r = resumeRows[0]

  const [skillRows] = await pool.query<SkillRow[]>(
    'SELECT id, label, content FROM skills WHERE resume_id = ? ORDER BY sort, id',
    [r.id],
  )
  const [jobRows] = await pool.query<JobRow[]>(
    `SELECT id, start_text, end_text, company, role, tech_stack
       FROM jobs WHERE resume_id = ? ORDER BY sort, id`,
    [r.id],
  )
  const [projectRows] = await pool.query<ProjectRow[]>(
    `SELECT id, start_text, end_text, name, role, tech_stack, link, url
       FROM projects WHERE resume_id = ? ORDER BY sort, id`,
    [r.id],
  )
  const [jobHlRows] = await pool.query<HighlightRow[]>(
    `SELECT h.job_id, h.label, h.content
       FROM job_highlights h JOIN jobs j ON j.id = h.job_id
      WHERE j.resume_id = ? ORDER BY h.job_id, h.sort, h.id`,
    [r.id],
  )
  const [projectHlRows] = await pool.query<HighlightRow[]>(
    `SELECT h.project_id, h.label, h.content
       FROM project_highlights h JOIN projects p ON p.id = h.project_id
      WHERE p.resume_id = ? ORDER BY h.project_id, h.sort, h.id`,
    [r.id],
  )

  const group = (rows: HighlightRow[], key: 'job_id' | 'project_id') => {
    const map = new Map<number, Highlight[]>()
    for (const row of rows) {
      const k = Number(row[key])
      const list = map.get(k) ?? []
      list.push({ label: row.label, content: row.content })
      map.set(k, list)
    }
    return map
  }
  const jobHl = group(jobHlRows, 'job_id')
  const projectHl = group(projectHlRows, 'project_id')

  return {
    name: r.name,
    jobIntention: r.job_intention,
    phone: r.phone,
    email: r.email,
    ...(r.photo ? { photo: r.photo } : {}),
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
      start: j.start_text,
      end: j.end_text,
      company: j.company,
      role: j.role,
      ...(j.tech_stack ? { techStack: j.tech_stack } : {}),
      highlights: jobHl.get(j.id) ?? [],
    })),
    projects: projectRows.map((p) => ({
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

/** 整份覆盖某个用户的简历；传进来的数据必须已经过 validateResume */
export async function replaceResume(
  userId: number | null,
  data: ResumeData,
): Promise<void> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    // 1. 找到这个人的简历行，没有就新建一行——归属信息只在这里写一次
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM resumes WHERE user_id <=> ?',
      [userId],
    )
    let resumeId: number
    if (rows.length > 0) {
      resumeId = Number(rows[0].id)
      await conn.execute(
        `UPDATE resumes SET
           name = ?, job_intention = ?, phone = ?, email = ?, photo = ?,
           school = ?, major = ?, graduation = ?
         WHERE id = ?`,
        [
          data.name,
          data.jobIntention,
          data.phone,
          data.email,
          data.photo ?? null,
          data.education.school,
          data.education.major,
          data.education.graduation,
          resumeId,
        ],
      )
    } else {
      const [ins] = await conn.execute(
        `INSERT INTO resumes
           (user_id, name, job_intention, phone, email, photo, school, major, graduation)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          data.name,
          data.jobIntention,
          data.phone,
          data.email,
          data.photo ?? null,
          data.education.school,
          data.education.major,
          data.education.graduation,
        ],
      )
      resumeId = (ins as { insertId: number }).insertId
    }

    // 2. 清掉旧的子表（要点先删，再删父表）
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

    // 3. 技能
    for (const [i, skill] of data.skills.entries()) {
      await conn.execute(
        'INSERT INTO skills (resume_id, label, content, sort) VALUES (?, ?, ?, ?)',
        [resumeId, skill.label ?? null, skill.content, i],
      )
    }

    // 4. 实习 + 要点（要点要用刚插出来的 job.id）
    for (const [i, job] of data.jobs.entries()) {
      const [result] = await conn.execute(
        `INSERT INTO jobs
           (resume_id, start_text, end_text, company, role, tech_stack, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          resumeId,
          job.start,
          job.end,
          job.company,
          job.role,
          job.techStack ?? null,
          i,
        ],
      )
      const jobId = (result as { insertId: number }).insertId
      for (const [k, h] of job.highlights.entries()) {
        await conn.execute(
          'INSERT INTO job_highlights (job_id, label, content, sort) VALUES (?, ?, ?, ?)',
          [jobId, h.label, h.content, k],
        )
      }
    }

    // 5. 项目 + 要点
    for (const [i, project] of data.projects.entries()) {
      const [result] = await conn.execute(
        `INSERT INTO projects
           (resume_id, start_text, end_text, name, role, tech_stack, link, url, sort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          resumeId,
          project.start,
          project.end,
          project.name,
          project.role,
          project.techStack ?? null,
          project.link ?? null,
          project.url ?? null,
          i,
        ],
      )
      const projectId = (result as { insertId: number }).insertId
      for (const [k, h] of project.highlights.entries()) {
        await conn.execute(
          'INSERT INTO project_highlights (project_id, label, content, sort) VALUES (?, ?, ?, ?)',
          [projectId, h.label, h.content, k],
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

/**
 * 校验并规整前端传来的数据。
 *
 * 只做"能不能安全写进库"这一层检查：字段类型对不对、必填有没有。
 * 不做业务校验（比如手机号格式），那是前端表单的事——
 * 服务端如果把业务规则也实现一遍，两边规则不一致时很难排查。
 */
export function validateResume(input: unknown): ResumeData {
  const o = requireObject(input, '简历')

  const education = requireObject(o.education, 'education')

  const skills = requireArray(o.skills, 'skills').map((s, i) => {
    const item = requireObject(s, `skills[${i}]`)
    return {
      ...(item.label ? { label: requireString(item.label, `skills[${i}].label`) } : {}),
      content: requireString(item.content, `skills[${i}].content`),
    }
  })

  const jobs = requireArray(o.jobs, 'jobs').map((j, i) => {
    const item = requireObject(j, `jobs[${i}]`)
    return {
      start: requireString(item.start, `jobs[${i}].start`),
      end: requireString(item.end, `jobs[${i}].end`),
      company: requireString(item.company, `jobs[${i}].company`),
      role: requireString(item.role, `jobs[${i}].role`),
      ...(item.techStack
        ? { techStack: requireString(item.techStack, `jobs[${i}].techStack`) }
        : {}),
      highlights: requireArray(item.highlights, `jobs[${i}].highlights`).map((h, k) => {
        const hl = requireObject(h, `jobs[${i}].highlights[${k}]`)
        return {
          label: requireString(hl.label, `jobs[${i}].highlights[${k}].label`),
          content: requireString(hl.content, `jobs[${i}].highlights[${k}].content`),
        }
      }),
    }
  })

  const projects = requireArray(o.projects, 'projects').map((p, i) => {
    const item = requireObject(p, `projects[${i}]`)
    return {
      start: requireString(item.start, `projects[${i}].start`),
      end: requireString(item.end, `projects[${i}].end`),
      name: requireString(item.name, `projects[${i}].name`),
      role: requireString(item.role, `projects[${i}].role`),
      ...(item.techStack
        ? { techStack: requireString(item.techStack, `projects[${i}].techStack`) }
        : {}),
      ...(item.link ? { link: requireString(item.link, `projects[${i}].link`) } : {}),
      ...(item.url ? { url: requireString(item.url, `projects[${i}].url`) } : {}),
      highlights: requireArray(item.highlights, `projects[${i}].highlights`).map((h, k) => {
        const hl = requireObject(h, `projects[${i}].highlights[${k}]`)
        return {
          label: requireString(hl.label, `projects[${i}].highlights[${k}].label`),
          content: requireString(hl.content, `projects[${i}].highlights[${k}].content`),
        }
      }),
    }
  })

  return {
    name: requireString(o.name, 'name'),
    jobIntention: requireString(o.jobIntention, 'jobIntention'),
    phone: requireString(o.phone, 'phone'),
    email: requireString(o.email, 'email'),
    ...(o.photo ? { photo: requireString(o.photo, 'photo') } : {}),
    education: {
      school: requireString(education.school, 'education.school'),
      major: requireString(education.major, 'education.major'),
      graduation: requireString(education.graduation, 'education.graduation'),
    },
    skills,
    jobs,
    projects,
  }
}

/** 校验失败时抛的都是这一种，路由统一转成 400 */
export class BadRequestError extends Error {}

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
