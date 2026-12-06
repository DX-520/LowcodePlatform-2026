import { useState } from 'react'
import type { ChangeEvent, CSSProperties } from 'react'
import type { ResumeData } from '../data/types'
import { toPhotoDataUrl } from '../lib/photo'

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

const thumbStyle: CSSProperties = {
  width: 72,
  height: 96,
  flexShrink: 0,
  border: '1px dashed #d1d5db',
  borderRadius: 4,
  background: '#fafafa',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  overflow: 'hidden',
}

const uploadBtnStyle: CSSProperties = {
  display: 'inline-block',
  padding: '6px 12px',
  fontSize: 13,
  lineHeight: '20px',
  borderRadius: 4,
  border: '1px solid #111',
  background: '#111',
  color: '#fff',
  cursor: 'pointer',
}

const removeBtnStyle: CSSProperties = {
  padding: '6px 12px',
  fontSize: 13,
  lineHeight: '20px',
  borderRadius: 4,
  border: '1px solid #d1d5db',
  background: '#fff',
  color: '#555',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

type Props = {
  data: ResumeData
  onChange: (next: ResumeData) => void
}

const BasicForm = ({ data, onChange }: Props) => {
  /** 照片处理中 / 处理失败的提示 */
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')

  /** 改顶层字段 */
  const patch = (p: Partial<ResumeData>) => onChange({ ...data, ...p })

  /** 改教育背景里的字段 */
  const patchEdu = (p: Partial<ResumeData['education']>) =>
    onChange({ ...data, education: { ...data.education, ...p } })

  const handlePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // 清空 value：同一张照片选第二次也要能触发 onChange
    e.target.value = ''
    if (!file) return

    setPhotoError('')
    setPhotoBusy(true)
    try {
      patch({ photo: await toPhotoDataUrl(file) })
    } catch (err) {
      setPhotoError((err as Error).message)
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <div>
      {/* 证件照：手机上点"选择照片"可以直接拍照 */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'flex-start',
          marginBottom: 16,
        }}
      >
        <div style={thumbStyle}>
          {data.photo ? (
            <img
              src={data.photo}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span style={{ fontSize: 11, color: '#9ca3af' }}>3:4</span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <label style={uploadBtnStyle}>
              {photoBusy ? '处理中…' : data.photo ? '换一张' : '选择照片'}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhoto}
                style={{ display: 'none' }}
              />
            </label>
            {data.photo && (
              <button
                onClick={() => patch({ photo: '' })}
                style={removeBtnStyle}
              >
                删除
              </button>
            )}
          </div>
          <p
            style={{
              margin: '6px 0 0',
              fontSize: 11,
              lineHeight: 1.5,
              color: photoError ? '#b91c1c' : '#999',
            }}
          >
            {photoError || '自动裁成 3:4，存在简历里，跟着走'}
          </p>
        </div>
      </div>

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
