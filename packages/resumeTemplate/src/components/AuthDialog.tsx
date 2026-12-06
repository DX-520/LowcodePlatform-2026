import { useState } from 'react'
import type { CSSProperties } from 'react'

type Props = {
  onLogin: (email: string, password: string) => Promise<unknown>
  onRegister: (email: string, password: string) => Promise<unknown>
  onClose: () => void
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  fontSize: 14,
  border: '1px solid #d1d5db',
  borderRadius: 4,
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: '#666',
  marginBottom: 4,
}

/**
 * 登录 / 注册弹窗。
 *
 * 不用邮箱验证、不用找回密码——这是毕设范围内的取舍（见 00-项目概况 的边界），
 * 但密码本身是 scrypt 加盐存储的，不是明文。
 */
const AuthDialog = ({ onLogin, onRegister, onClose }: Props) => {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setError('')
    setLoading(true)
    try {
      if (mode === 'login') await onLogin(email.trim(), password)
      else await onRegister(email.trim(), password)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const switchMode = () => {
    setMode(mode === 'login' ? 'register' : 'login')
    setError('')
  }

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          // 手机上别顶满屏，两边各留 12px
          width: 'min(380px, calc(100vw - 24px))',
          background: '#fff',
          borderRadius: 8,
          padding: 24,
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <strong style={{ fontSize: 16 }}>
            {mode === 'login' ? '登录' : '注册'}
          </strong>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'none',
              fontSize: 18,
              cursor: 'pointer',
              color: '#999',
            }}
          >
            ×
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>邮箱</label>
            <input
              style={inputStyle}
              type="email"
              value={email}
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>密码</label>
            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 6 位"
            />
          </div>

          {error && (
            <p style={{ fontSize: 12, color: '#b91c1c', margin: '0 0 10px' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '9px 0',
              fontSize: 14,
              borderRadius: 4,
              border: 'none',
              background: '#111',
              color: '#fff',
              cursor: loading ? 'default' : 'pointer',
              opacity: loading ? 0.6 : 1,
              fontFamily: 'inherit',
            }}
          >
            {loading ? '请稍等…' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>

        <p style={{ fontSize: 12, color: '#666', margin: '12px 0 0' }}>
          {mode === 'login' ? '还没有账号？' : '已经有账号了？'}
          <button
            onClick={switchMode}
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              marginLeft: 4,
              fontSize: 12,
              color: '#111',
              textDecoration: 'underline',
              cursor: 'pointer',
            }}
          >
            {mode === 'login' ? '注册一个' : '去登录'}
          </button>
        </p>
      </div>
    </div>
  )
}

export default AuthDialog
