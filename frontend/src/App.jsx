import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { ConfigProvider, Layout, Menu, Button, Dropdown, Space, Result } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { 
  ProjectOutlined, 
  ImportOutlined, 
  BarChartOutlined,
  LogoutOutlined,
  UserOutlined,
  EyeOutlined,
  KeyOutlined,
  DownOutlined
} from '@ant-design/icons'
import Login from './pages/Login'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import ProfitDetail from './pages/ProfitDetail'
import CostDetail from './pages/CostDetail'
import Import from './pages/Import'
import Compare from './pages/Compare'
import Users from './pages/Users'
import UserPermissions from './pages/UserPermissions'
import ChangePasswordModal from './components/ChangePasswordModal'
import Watermark from './components/Watermark'
import { APP_TITLE } from './utils/appMeta.mjs'

const { Header, Content, Sider } = Layout

function AppLayout({ children }) {
  const location = useLocation()
  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  const [passwordModalVisible, setPasswordModalVisible] = useState(false)
  const mustChangePassword = localStorage.getItem('must_change_password') === 'true'

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('must_change_password')
    window.dispatchEvent(new Event('logout'))
    window.location.href = '/login'
  }

  const userMenu = [
    {
      key: 'change-password',
      label: '修改密码',
      icon: <KeyOutlined />,
      onClick: () => setPasswordModalVisible(true)
    },
    {
      key: 'logout',
      label: '退出登录',
      icon: <LogoutOutlined />,
      onClick: handleLogout
    }
  ]

  const menuItems = [
    { key: '/projects', icon: <ProjectOutlined />, label: <Link to="/projects">项目管理</Link> },
    { key: '/compare', icon: <BarChartOutlined />, label: <Link to="/compare">数据详情</Link> }
  ]
  if (user?.role !== 'viewer') {
    menuItems.splice(1, 0, { key: '/import', icon: <ImportOutlined />, label: <Link to="/import">数据导入</Link> })
  }

  if (user?.role === 'admin') {
    menuItems.push({ key: '/users', icon: <UserOutlined />, label: <Link to="/users">用户管理</Link> })
  }

  if (user?.role === 'admin' || user?.role === 'pm') {
    menuItems.push({ key: '/user-permissions', icon: <EyeOutlined />, label: <Link to="/user-permissions">用户权限管理</Link> })
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Watermark username={user?.username} enabled={!!user?.username} />
      <Sider breakpoint="lg" collapsedWidth="0" className="app-sider">
        <div
          style={{
            margin: 16,
            padding: '6px 10px',
            minHeight: 32,
            background: 'rgba(255, 255, 255, 0.12)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            borderRadius: 12,
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.18)',
            color: 'white',
            textAlign: 'center',
            fontWeight: 'bold',
            lineHeight: 1.25,
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {APP_TITLE}
        </div>
        <Menu className="app-sider-menu" theme="dark" mode="inline" selectedKeys={[location.pathname]} items={mustChangePassword ? [] : menuItems} />
      </Sider>
      <Layout>
        <Header className="app-header" style={{ padding: '0 24px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
          <div style={{ marginRight: 16 }}>
            <Dropdown menu={{ items: userMenu }}>
              <a onClick={(e) => e.preventDefault()}>
                <Space>
                  <UserOutlined />
                  {user?.username} ({user?.role})
                  <DownOutlined />
                </Space>
              </a>
            </Dropdown>
          </div>
        </Header>
        <Content style={{ margin: '24px 16px', padding: 24, background: '#fff', minHeight: 280 }}>
          {mustChangePassword ? (
            <Result
              status="warning"
              title="必须先修改默认密码"
              subTitle="为确保系统安全，请先修改默认密码。未修改前无法执行其他操作。"
              extra={[
                <Button type="primary" key="change" onClick={() => setPasswordModalVisible(true)}>修改密码</Button>,
                <Button key="logout" onClick={handleLogout}>退出系统</Button>
              ]}
            />
          ) : (
            children
          )}
        </Content>
      </Layout>
      <ChangePasswordModal 
        visible={mustChangePassword || passwordModalVisible} 
        onClose={() => {
          if (mustChangePassword) return
          setPasswordModalVisible(false)
        }}
        force={mustChangePassword}
      />
    </Layout>
  )
}

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'))
  const [mustChangePassword, setMustChangePassword] = useState(localStorage.getItem('must_change_password') === 'true')
  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  
  useEffect(() => {
    document.title = APP_TITLE
  }, [])
  
  // 监听 storage 事件（跨标签页）或自定义事件（同页）
  useEffect(() => {
    const handleStorageChange = () => {
      setToken(localStorage.getItem('token'))
      setMustChangePassword(localStorage.getItem('must_change_password') === 'true')
    }
    
    window.addEventListener('storage', handleStorageChange)
    // 重写 pushState/replaceState 或自定义事件来监听同页面 storage 变化比较麻烦
    // 简单起见，Login 组件登录成功后最好触发一个自定义事件或直接强制刷新
    // 这里我们采用更 React 的方式：Login 组件通过 props 或 context 更新状态
    // 但为了改动最小，我们在 Login 成功后 window.location.reload() 或者 window.dispatchEvent
    
    // 监听自定义事件
    window.addEventListener('login-success', handleStorageChange)
    window.addEventListener('logout', handleStorageChange)
    window.addEventListener('password-change-required', handleStorageChange)

    return () => {
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('login-success', handleStorageChange)
      window.removeEventListener('logout', handleStorageChange)
      window.removeEventListener('password-change-required', handleStorageChange)
    }
  }, [])
  
  return (
    <ConfigProvider locale={zhCN}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={token ? <Navigate to="/projects" replace /> : <Navigate to="/login" />} />
          <Route path="/projects" element={token ? <AppLayout><Projects /></AppLayout> : <Navigate to="/login" />} />
          <Route path="/projects/:id" element={token ? <AppLayout><ProjectDetail /></AppLayout> : <Navigate to="/login" />} />
          <Route path="/projects/:id/profit-detail" element={token ? <AppLayout><ProfitDetail /></AppLayout> : <Navigate to="/login" />} />
          <Route path="/projects/:id/cost-detail" element={token ? <AppLayout><CostDetail /></AppLayout> : <Navigate to="/login" />} />
          <Route path="/import" element={token && user?.role !== 'viewer' ? <AppLayout><Import /></AppLayout> : <Navigate to={token ? "/projects" : "/login"} />} />
          <Route path="/compare" element={token ? <AppLayout><Compare /></AppLayout> : <Navigate to="/login" />} />
          <Route path="/users" element={token && user?.role === 'admin' ? <AppLayout><Users /></AppLayout> : <Navigate to={token ? "/projects" : "/login"} />} />
          <Route path="/user-permissions" element={token && (user?.role === 'admin' || user?.role === 'pm') ? <AppLayout><UserPermissions /></AppLayout> : <Navigate to={token ? "/projects" : "/login"} />} />
          <Route path="/viewer-scope" element={token && (user?.role === 'admin' || user?.role === 'pm') ? <Navigate to="/user-permissions" replace /> : <Navigate to={token ? "/projects" : "/login"} />} />
          <Route path="*" element={token ? <Navigate to="/projects" replace /> : <Navigate to="/login" />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  )
}

export default App
