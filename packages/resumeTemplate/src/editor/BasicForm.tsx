import { useState } from 'react'
import type { ChangeEvent, CSSProperties, ReactNode } from 'react'
import type { CoreField, Extra, ResumeData } from '../data/types'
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

const addButtonStyle: CSSProperties = {
  fontSize: 12,
  padding: '4px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 4,
  background: '#fff',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const removeButtonStyle: CSSProperties = {
  flexShrink: 0,
  fontSize: 11,
  padding: '4px 6px',
  border: 'none',
  background: 'none',
  color: '#b91c1c',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const hintStyle: CSSProperties = {
  margin: '0 0 8px',
  fontSize: 11,
  lineHeight: 1.6,
  color: '#999',
}

/** 固定行的中文名，恢复按钮和提示里都要用 */
const CORE_LABEL: Record<CoreField, string> = {
  name: '姓名',
  jobIntention: '求职意向',
  phone: '电话',
  email: '邮箱',
  education: '教育背景',
}

/**
 * 删掉一行 = 内容清空 + 记进 hiddenFields。
 * 只靠"内容为空"判断不出是"删了"还是"还没填"——新简历全是空的，
 * 所以必须单独记一笔，否则刷新后删掉的行又空着冒出来。
 */
const CLEARED: Record<CoreField, Partial<ResumeData>> = {
  name: { name: '' },
  jobIntention: { jobIntention: '' },
  phone: { phone: '' },
  email: { email: '' },
  education: { education: { school: '', major: '', graduation: '' } },
}

const rowDeleteStyle: CSSProperties = {
  border: 'none',
  background: 'none',
  padding: 0,
  fontSize: 11,
  color: '#b91c1c',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const restoreBtnStyle: CSSProperties = {
  padding: '2px 8px',
  marginRight: 6,
  fontSize: 11,
  borderRadius: 10,
  border: '1px solid #d1d5db',
  background: '#fff',
  color: '#555',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

/** 一行固定字段：标签 + 右侧「删除」+ 下面的输入框 */
const FieldRow = ({
  label,
  onDelete,
  children,
}: {
  label: string
  onDelete: () => void
  children: ReactNode
}) => (
  <div style={rowStyle}>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <label style={labelStyle}>{label}</label>
      <button onClick={onDelete} style={rowDeleteStyle}>
        删除
      </button>
    </div>
    {children}
  </div>
)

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

  /** 补充行：老数据里没有这个字段，当空数组看 */
  const extras = data.extras ?? []

  const patchExtra = (i: number, p: Partial<Extra>) =>
    patch({ extras: extras.map((e, idx) => (idx === i ? { ...e, ...p } : e)) })

  const removeExtra = (i: number) =>
    patch({ extras: extras.filter((_, idx) => idx !== i) })

  const addExtra = () => patch({ extras: [...extras, { label: '', value: '' }] })

  /** 被删掉的固定行 */
  const hidden = data.hiddenFields ?? []

  const hideField = (key: CoreField) =>
    patch({ ...CLEARED[key], hiddenFields: [...hidden, key] })

  const restoreField = (key: CoreField) =>
    patch({ hiddenFields: hidden.filter((k) => k !== key) })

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

      {!hidden.includes('name') && (
        <FieldRow label="姓名" onDelete={() => hideField('name')}>
          <input
            style={inputStyle}
            value={data.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </FieldRow>
      )}

      {!hidden.includes('jobIntention') && (
        <FieldRow label="求职意向" onDelete={() => hideField('jobIntention')}>
          <input
            style={inputStyle}
            value={data.jobIntention}
            onChange={(e) => patch({ jobIntention: e.target.value })}
          />
        </FieldRow>
      )}

      {!hidden.includes('phone') && (
        <FieldRow label="电话" onDelete={() => hideField('phone')}>
          <input
            style={inputStyle}
            value={data.phone}
            onChange={(e) => patch({ phone: e.target.value })}
          />
        </FieldRow>
      )}

      {!hidden.includes('email') && (
        <FieldRow label="邮箱" onDelete={() => hideField('email')}>
          <input
            style={inputStyle}
            value={data.email}
            onChange={(e) => patch({ email: e.target.value })}
          />
        </FieldRow>
      )}

      <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '16px 0' }} />

      {/* 教育背景在纸上是并成一行画的，所以三格共用一个「删除」 */}
      {!hidden.includes('education') && (
        <FieldRow label="教育背景" onDelete={() => hideField('education')}>
          <div style={{ marginTop: 6 }}>
            <label style={labelStyle}>学校</label>
            <input
              style={{ ...inputStyle, marginBottom: 8 }}
              value={data.education.school}
              onChange={(e) => patchEdu({ school: e.target.value })}
            />
            <label style={labelStyle}>专业</label>
            <input
              style={{ ...inputStyle, marginBottom: 8 }}
              value={data.education.major}
              onChange={(e) => patchEdu({ major: e.target.value })}
            />
            <label style={labelStyle}>毕业时间</label>
            <input
              style={inputStyle}
              value={data.education.graduation}
              onChange={(e) => patchEdu({ graduation: e.target.value })}
            />
          </div>
        </FieldRow>
      )}

      {/* 补充行：微信 / GitHub / 个人主页这些，自己加自己删 */}
      <div style={{ ...rowStyle, marginTop: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 4,
          }}
        >
          <label style={{ ...labelStyle, marginBottom: 0 }}>补充信息</label>
          <button onClick={addExtra} style={addButtonStyle}>
            + 添加一行
          </button>
        </div>

        <p style={hintStyle}>
          微信、GitHub、个人主页这些，一条一组：标题写名字，内容写具体信息；空着的不印在纸上。
        </p>

        {extras.map((extra, i) => (
          <div key={i} style={{ marginBottom: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label style={labelStyle}>标题</label>
              <button onClick={() => removeExtra(i)} style={removeButtonStyle}>
                删除
              </button>
            </div>
            <input
              style={{ ...inputStyle, marginBottom: 8 }}
              value={extra.label}
              placeholder="微信"
              onChange={(e) => patchExtra(i, { label: e.target.value })}
            />
            <label style={labelStyle}>内容</label>
            <textarea
              style={{
                ...inputStyle,
                minHeight: 64,
                lineHeight: 1.5,
                resize: 'vertical',
              }}
              value={extra.value}
              placeholder="lsq_520"
              onChange={(e) => patchExtra(i, { value: e.target.value })}
            />
          </div>
        ))}
      </div>

      {/* 删掉的固定行在这里躺着，点一下就恢复（空的，重新填） */}
      {hidden.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            marginTop: 4,
          }}
        >
          <span style={{ fontSize: 11, color: '#999' }}>已删除</span>
          {hidden.map((key) => (
            <button
              key={key}
              onClick={() => restoreField(key)}
              style={{ ...restoreBtnStyle, marginRight: 0 }}
            >
              ＋ {CORE_LABEL[key]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default BasicForm
