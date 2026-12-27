import { Fragment } from 'react'
import type { ReactNode } from 'react'
import type { TemplateProps } from './types'
import { showSection } from '../data/sections'

/**
 * 商务黑：以默认模板为基础，唯一区别是
 * 实习 / 项目每段经历的抬头（时间 · 单位 · 角色）变成黑底白字的横条。
 *
 * 按契约，这个文件自己画完整张 A4，不 import DefaultTemplate、不共享样式。
 */

/** 把 "熟练掌握**HTML,CSS**" 渲染成：熟练掌握 + 加粗的 HTML,CSS */
const renderRich = (text: string): ReactNode =>
  text.split('**').map((seg, i) =>
    i % 2 === 1 ? (
      <strong key={i}>{seg}</strong>
    ) : (
      <Fragment key={i}>{seg}</Fragment>
    ),
  )

const BlackBarTemplate = ({ data, typo }: TemplateProps) => {
  const { fontSize, lineHeight, gap } = typo

  /** 用户删掉的固定行 */
  const hidden = data.hiddenFields ?? []
  /** 教育背景三格拼成一句；删了哪格就少哪格，不留空杠 */
  const eduText = [
    data.education.school,
    data.education.major,
    data.education.graduation,
  ]
    .filter(Boolean)
    .join(' - ')

  /** 小节标题：保留下划线，标题文字本身再套一块黑底白字，色标直接压在下划线上 */
  const sectionTitle = {
    fontSize: Math.round(fontSize * 1.14),
    borderBottom: '2px solid #111',
    margin: `${gap * 5}px 0 ${gap * 1.5}px`,
  }

  const titleChip = {
    background: '#111',
    color: '#fff',
    padding: '2px 10px',
    borderRadius: 2,
  }

  /** 一条经历的抬头：三块文字各自带黑底白字，不拉通整行 */
  const entryHeader = {
    margin: `${gap * 2.5}px 0`,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  }

  /** 只包住文字的黑底色标 */
  const chip = {
    background: '#111',
    color: '#fff',
    padding: '1px 6px',
    borderRadius: 2,
  }

  return (
    <div style={{ fontSize, lineHeight }}>
      {/* 顶部：左边姓名，右边照片框 */}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div>
          {!hidden.includes('name') && data.name && (
            <h1 style={{ fontSize: fontSize * 2, fontWeight: 800, margin: 0 }}>
              {data.name}
            </h1>
          )}
          {!hidden.includes('jobIntention') && data.jobIntention && (
            <p style={{ margin: `${gap * 2}px 0 0`, color: '#555' }}>
              求职意向：{data.jobIntention}
            </p>
          )}
          {!hidden.includes('phone') && data.phone && (
            <p style={{ margin: `${gap}px 0 0`, color: '#555' }}>
              电话：{data.phone}
            </p>
          )}
          {!hidden.includes('email') && data.email && (
            <p style={{ margin: `${gap}px 0 0`, color: '#555' }}>
              邮箱：{data.email}
            </p>
          )}
          {/* 自己加的补充行；加了没填的不印 */}
          {(data.extras ?? []).map((extra, i) =>
            extra.label || extra.value ? (
              <p
                key={i}
                style={{
                  margin: `${gap}px 0 0`,
                  color: '#555',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {extra.label && `${extra.label}：`}
                {extra.value}
              </p>
            ) : null,
          )}
          {!hidden.includes('education') && eduText && (
            <p style={{ margin: `${gap}px 0 0`, color: '#555' }}>
              教育背景：{eduText}
            </p>
          )}
        </div>

        {data.photo && (
          <div
            style={{
              width: 96,
              height: 128,
              border: '1px dashed #ccc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#bbb',
              fontSize: 12,
            }}
          >
            <img src={data.photo} alt="" style={{ width: '100%' }} />
          </div>
        )}
      </div>

      {/* 三个模块都是可选件：没启用、或启用了还没填，都不印标题 */}
      {showSection(data, 'skills') && (
        <>
          <h2 style={sectionTitle}>
            <span style={titleChip}>专业技能</span>
          </h2>
          {data.skills.map((skill, i) => (
            <p key={i} style={{ margin: `${gap}px 0` }}>
              {skill.label && <strong>{skill.label}：</strong>}
              {renderRich(skill.content)}
            </p>
          ))}
        </>
      )}

      {showSection(data, 'jobs') && (
        <>
          <h2 style={sectionTitle}>
            <span style={titleChip}>实习经历</span>
          </h2>

          {data.jobs.map((job, i) => (
            <Fragment key={i}>
              <div style={entryHeader}>
                <span style={chip}>
                  {job.start} - {job.end}
                </span>
                <span style={chip}>
                  <strong>{job.company}</strong>
                </span>
                <span style={chip}>{job.role}</span>
              </div>
              {job.techStack && (
                <p style={{ margin: `${gap}px 0` }}>
                  <strong>技术栈：</strong>
                  {job.techStack}
                </p>
              )}
              {job.highlights.map((h, j) => (
                <p key={j} data-cut={`job:${i}:${j}`} style={{ margin: `${gap}px 0` }}>
                  {h.label && <strong>{h.label}：</strong>}
                  {h.content}
                </p>
              ))}
            </Fragment>
          ))}
        </>
      )}

      {showSection(data, 'projects') && (
        <>
          <h2 style={sectionTitle}>
            <span style={titleChip}>项目经历</span>
          </h2>

          {data.projects.map((project, i) => (
            <Fragment key={i}>
              <div style={entryHeader}>
                <span style={chip}>
                  {project.start} - {project.end}
                </span>
                <span style={chip}>
                  <strong>{project.name}</strong>
                </span>
                <span style={chip}>{project.role}</span>
              </div>
              {project.techStack && (
                <p style={{ margin: `${gap}px 0` }}>
                  <strong>技术栈：</strong>
                  {project.techStack}
                </p>
              )}
              {project.link && (
                <p style={{ margin: `${gap}px 0` }}>
                  <strong>GitHub仓库：</strong>
                  {project.link}
                </p>
              )}
              {project.url && (
                <p style={{ margin: `${gap}px 0` }}>
                  <strong>项目地址：</strong>
                  {project.url}
                </p>
              )}
              {project.highlights.map((h, j) => (
                <p
                  key={j}
                  data-cut={`project:${i}:${j}`}
                  style={{ margin: `${gap}px 0` }}
                >
                  {h.label && <strong>{h.label}：</strong>}
                  {h.content}
                </p>
              ))}
            </Fragment>
          ))}
        </>
      )}
    </div>
  )
}

export default BlackBarTemplate
