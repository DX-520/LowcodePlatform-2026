import { Fragment } from 'react'
import type { ReactNode } from 'react'
import type { ResumeData } from '../data/types'
import { showSection } from '../data/sections'
import type { Typography } from '../layout/fit'

/**
 * 默认模板：整张 A4 由这个文件自己画完。
 *
 * 它只吃两样东西：
 * - data：内容（从哪来不关心）
 * - typo：排版档位（字号 / 行距 / 段距），由排版引擎挑好再传进来
 *
 * 模板之间不共享样式、不共享子组件——每个模板自己画自己的。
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

type Props = {
  data: ResumeData
  typo: Typography
}

const DefaultTemplate = ({ data, typo }: Props) => {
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

  /** 小节标题：字号跟着正文走，上下间距跟着段距走 */
  const sectionTitle = {
    fontSize: Math.round(fontSize * 1.14),
    borderBottom: '2px solid #111',
    paddingBottom: 4,
    margin: `${gap * 5}px 0 ${gap * 1.5}px`,
  }

  /** 一条经历的抬头（时间 / 单位 / 角色） */
  const entryHeader = {
    margin: `${gap * 2.5}px 0`,
    display: 'flex',
    justifyContent: 'space-between',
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
          <h2 style={sectionTitle}>专业技能</h2>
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
          <h2 style={sectionTitle}>实习经历</h2>

          {data.jobs.map((job, i) => (
            <Fragment key={i}>
              <div style={entryHeader}>
                <p style={{ margin: '0' }}>
                  {job.start} - {job.end}
                </p>
                <p style={{ margin: '0' }}>
                  <strong>{job.company}</strong>
                </p>
                <p style={{ margin: '0' }}>{job.role}</p>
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
          <h2 style={sectionTitle}>项目经历</h2>

          {data.projects.map((project, i) => (
            <Fragment key={i}>
              <div style={entryHeader}>
                <p style={{ margin: '0' }}>
                  {project.start} - {project.end}
                </p>
                <p style={{ margin: '0' }}>
                  <strong>{project.name}</strong>
                </p>
                <p style={{ margin: '0' }}>{project.role}</p>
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
                <p key={j} data-cut={`project:${i}:${j}`} style={{ margin: `${gap}px 0` }}>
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

export default DefaultTemplate
