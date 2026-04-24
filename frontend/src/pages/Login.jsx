import { useEffect, useState } from 'react'
import { Form, Input, Button, message } from 'antd'
import { UserOutlined, LockOutlined, SafetyOutlined, ReloadOutlined } from '@ant-design/icons'
import { login } from '../services/api'
import { useNavigate } from 'react-router-dom'

import './Login.css'

function Login() {
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const [captcha, setCaptcha] = useState('')
  const year = new Date().getFullYear()

  const brandTitle = '三一新能源工程造价管理平台'

  const refreshCaptcha = () => {
    const next = String(Math.floor(1000 + Math.random() * 9000))
    setCaptcha(next)
  }

  useEffect(() => {
    refreshCaptcha()
  }, [])

  const handleLogin = async (values) => {
    if (String(values.captcha || '').trim() !== captcha) {
      message.error('验证码错误')
      refreshCaptcha()
      return
    }

    setLoading(true)
    try {
      const { username, password } = values
      const { data } = await login({ username, password })
      localStorage.setItem('token', data.access_token)
      localStorage.setItem('user', JSON.stringify(data.user))
      localStorage.setItem('must_change_password', data.must_change_password ? 'true' : 'false')
      window.dispatchEvent(new Event('login-success'))
      message.success('登录成功')
      navigate('/')
    } catch (err) {
      message.error(err.response?.data?.error || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-left">
        <img className="login-illustration" src="/生成风电场风景图.png" alt="" />
      </div>

      <div className="login-right">
        <div className="login-panel">
          <div className="login-brand">
            <img className="login-logo" src="/logo.png" alt="logo" />
            <div className="login-title">{brandTitle}</div>
          </div>

          <Form onFinish={handleLogin} layout="vertical" requiredMark={false} className="login-form">
            <Form.Item name="username" rules={[{ required: true, message: '请输入帐户名称' }]}>
              <Input
                size="large"
                prefix={<UserOutlined />}
                placeholder="请输入帐户名称"
                autoComplete="username"
              />
            </Form.Item>

            <Form.Item name="password" rules={[{ required: true, message: '请输入帐户密码' }]}>
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder="请输入帐户密码"
                autoComplete="current-password"
              />
            </Form.Item>

            <Form.Item name="captcha" rules={[{ required: true, message: '请输入验证码' }]}>
              <Input
                size="large"
                prefix={<SafetyOutlined />}
                placeholder="请输入验证码"
                autoComplete="off"
                suffix={(
                  <div className="login-captcha">
                    <div className="login-captcha-code" aria-label="captcha">
                      {captcha}
                    </div>
                    <button
                      type="button"
                      className="login-captcha-refresh"
                      onClick={refreshCaptcha}
                      aria-label="刷新验证码"
                    >
                      <ReloadOutlined />
                    </button>
                  </div>
                )}
              />
            </Form.Item>

            <Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                block
                size="large"
                className="login-submit"
              >
                登 录
              </Button>
            </Form.Item>
          </Form>
        </div>

        <div className="login-footer">Copyright © {year} 三一新能源</div>
      </div>
    </div>
  )
}

export default Login
