import type { CSSProperties } from 'react'
import type { ComponentSchema } from '@lowcode/types'
import type { ComponentModule, PropDef } from '../index'

const PhoneIcon = ({ style }: { style: CSSProperties }) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" style={style}>
    <path d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.4 0 .8-.2 1l-2.3 2.2z" />
  </svg>
)

const MailIcon = ({ style }: { style: CSSProperties }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={style}>
    <path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4.2-8 5-8-5V6l8 5 8-5v2.2z" />
  </svg>
)

const render: ComponentModule['render'] = (comp: ComponentSchema, { styles }) => {
  const { avatar, name, title, startTime, github, phone, email } = comp.props
  const h = styles.header

  return (
    <div style={h.container}>
      {/* 左侧：姓名 + 一行行信息 */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={h.name}>{name || '你的姓名'}</div>

        <div style={h.contact}>
          {title ? (
            <div>
              <span style={h.label}>求职意向：</span>
              {title}
            </div>
          ) : null}
          {startTime ? (
            <div>
              <span style={h.label}>到岗时间：</span>
              {startTime}
            </div>
          ) : null}
          {github ? (
            <div>
              <span style={h.label}>GitHub：</span>
              {github}
            </div>
          ) : null}

          {(phone || email) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 20px', marginTop: 2 }}>
              {phone ? (
                <span>
                  <PhoneIcon style={h.icon} />
                  {phone}
                </span>
              ) : null}
              {email ? (
                <span>
                  <MailIcon style={h.icon} />
                  {email}
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* 右侧：证件照，3:4 */}
      <div style={{ flexShrink: 0, width: 96, height: 128 }}>
        {avatar ? (
          <img
            src={avatar}
            alt="头像"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              border: `1px dashed ${h.avatarPlaceholderBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: h.avatarPlaceholderText,
              fontSize: 12,
            }}
          >
            照片
          </div>
        )}
      </div>
    </div>
  )
}

const propDefs: PropDef[] = [
  { name: 'name', label: '姓名', type: 'Input', placeholder: '你的姓名' },
  { name: 'title', label: '求职意向', type: 'Input', placeholder: '2027届秋招前端开发工程师' },
  { name: 'startTime', label: '到岗时间', type: 'Input', placeholder: '2027年7月毕业可入职，可提前实习' },
  { name: 'github', label: 'GitHub', type: 'Input', placeholder: 'https://github.com/xxx' },
  { name: 'phone', label: '电话', type: 'Input', placeholder: '手机号码' },
  { name: 'email', label: '邮箱', type: 'Input', placeholder: 'example@email.com' },
  { name: 'avatar', label: '头像', type: 'Upload', placeholder: '点击上传头像' },
]

export const PersonalInfoModule: ComponentModule = {
  render,
  propDefs,
}
