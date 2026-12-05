import type { CSSProperties } from 'react'
import type { ResumeData } from '../data/types'

/**
 * 基本信息表单：只改顶部的几个字段。
 * 改的是内存里的数据，右边预览立刻变；点"保存到文件"才落盘。
 */

const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: '#666',
  marginBottom: 4,
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  borderRadius: 4,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const rowStyle: CSSProperties = { marginBottom: 12 }

type Props = {
  data: ResumeData
  onChange: (next: ResumeData) => void
}

const BasicForm = ({ data, onChange }: Props) => {
  /** 改顶层字段 */
  const patch = (p: Partial<ResumeData>) => onChange({ ...data, ...p })

  /** 改教育背景里的字段 */
  const patchEdu = (p: Partial<ResumeData['education']>) =>
    onChange({ ...data, education: { ...data.education, ...p } })

  return (
    <div>
      <div style={rowStyle}>
        <label style={labelStyle}>姓名</label>
        <input
          style={inputStyle}
          value={data.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>求职意向</label>
        <input
          style={inputStyle}
          value={data.jobIntention}
          onChange={(e) => patch({ jobIntention: e.target.value })}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>电话</label>
        <input
          style={inputStyle}
          value={data.phone}
          onChange={(e) => patch({ phone: e.target.value })}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>邮箱</label>
        <input
          style={inputStyle}
          value={data.email}
          onChange={(e) => patch({ email: e.target.value })}
        />
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '16px 0' }} />

      <div style={rowStyle}>
        <label style={labelStyle}>学校</label>
        <input
          style={inputStyle}
          value={data.education.school}
          onChange={(e) => patchEdu({ school: e.target.value })}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>专业</label>
        <input
          style={inputStyle}
          value={data.education.major}
          onChange={(e) => patchEdu({ major: e.target.value })}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>毕业时间</label>
        <input
          style={inputStyle}
          value={data.education.graduation}
          onChange={(e) => patchEdu({ graduation: e.target.value })}
        />
      </div>
    </div>
  )
}

export default BasicForm
