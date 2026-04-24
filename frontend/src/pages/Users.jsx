import { useState, useEffect } from 'react'
import { Table, Button, Select, message, Card, Tag, Modal, Space, Input, Form } from 'antd'
import { getUsers, createUser, updateUserRole, resetUserPassword, deleteUser } from '../services/api'

function Users() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [createForm] = Form.useForm()
  const userStr = localStorage.getItem('user')
  const currentUser = userStr ? JSON.parse(userStr) : null
  const currentUserId = currentUser?.id

  useEffect(() => {
    loadUsers()
  }, [])

  const loadUsers = async () => {
    setLoading(true)
    try {
      const { data } = await getUsers()
      setData(data)
    } catch (err) {
      message.error('加载用户列表失败')
    } finally {
      setLoading(false)
    }
  }

  const promptKey = ({ title }) => {
    let keyValue = ''
    return new Promise((resolve, reject) => {
      Modal.confirm({
        title,
        content: (
          <Input.Password
            placeholder="请输入密钥"
            onChange={(e) => {
              keyValue = e.target.value
            }}
          />
        ),
        okText: '确认',
        cancelText: '取消',
        onOk: async () => {
          if (!keyValue) {
            message.error('请输入密钥')
            return Promise.reject(new Error('missing key'))
          }
          resolve(keyValue)
        },
        onCancel: () => {
          resolve(null)
        }
      })
    })
  }

  const handleRoleChange = async (record, newRole) => {
    try {
      if (record.role !== 'admin' && newRole === 'admin') {
        const key = await promptKey({ title: '提升为管理员需要密钥' })
        if (!key) return
        await updateUserRole(record.id, newRole, key)
      } else if (record.role === 'admin' && newRole !== 'admin') {
        const key = await promptKey({ title: '降低管理员需要密钥' })
        if (!key) return
        await updateUserRole(record.id, newRole, key)
      } else {
        await updateUserRole(record.id, newRole)
      }
      message.success('角色更新成功')
      loadUsers()
    } catch (err) {
      if (err?.message === 'missing key') return
      message.error(err.response?.data?.error || '角色更新失败')
    }
  }

  const isProtected = (record) => record.username === 'admin' || record.id === currentUserId || record.role === 'admin'

  const openCreateModal = () => {
    createForm.resetFields()
    setCreateModalOpen(true)
  }

  const closeCreateModal = () => {
    setCreateModalOpen(false)
    setCreateLoading(false)
    createForm.resetFields()
  }

  const handleCreateUser = async () => {
    try {
      await createForm.validateFields()
      const values = createForm.getFieldsValue()

      setCreateLoading(true)
      const payload = {
        username: values.username,
        role: values.role
      }
      if (values.role === 'admin') payload.key = values.key
      if (values.password) payload.password = values.password

      await createUser(payload)
      message.success(values.password ? '用户已新增' : '用户已新增，默认密码：Sany318318')
      closeCreateModal()
      loadUsers()
    } catch (err) {
      if (err?.errorFields) return
      message.error(err.response?.data?.error || '新增用户失败')
    } finally {
      setCreateLoading(false)
    }
  }

  const handleResetPassword = (record) => {
    Modal.confirm({
      title: '确认重置密码？',
      content: '将把该用户密码重置为默认密码：Sany318318',
      okText: '重置',
      cancelText: '取消',
      onOk: async () => {
        try {
          await resetUserPassword(record.id)
          message.success('密码已重置为默认密码')
        } catch (err) {
          message.error(err.response?.data?.error || '重置密码失败')
          return Promise.reject(err)
        } finally {
          loadUsers()
        }
      }
    })
  }

  const handleDeleteUser = (record) => {
    Modal.confirm({
      title: '确认删除用户？',
      content: '删除后无法恢复。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteUser(record.id)
          message.success('用户已删除')
        } catch (err) {
          message.error(err.response?.data?.error || '删除失败')
          return Promise.reject(err)
        } finally {
          loadUsers()
        }
      }
    })
  }

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    { 
      title: '角色', dataIndex: 'role', key: 'role',
      render: (role, record) => (
        <Select 
          value={role} 
          style={{ width: 120 }} 
          onChange={(val) => handleRoleChange(record, val)}
          disabled={record.username === 'admin'}
        >
          <Select.Option value="admin">管理员</Select.Option>
          <Select.Option value="pm">项目经理</Select.Option>
          <Select.Option value="member">普通成员</Select.Option>
          <Select.Option value="viewer">观察员</Select.Option>
        </Select>
      )
    },
    { 
      title: '注册时间', dataIndex: 'created_at', key: 'created_at', 
      render: (t) => t ? new Date(t).toLocaleString() : '-' 
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => {
        if (isProtected(record)) {
          return <Tag>不可操作</Tag>
        }
        return (
          <Space>
            <Button onClick={() => handleResetPassword(record)}>重置密码</Button>
            <Button danger onClick={() => handleDeleteUser(record)}>删除</Button>
          </Space>
        )
      }
    }
  ]

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>用户管理</h2>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="primary" onClick={openCreateModal}>新增用户</Button>
        </div>
        <Table 
          columns={columns} 
          dataSource={data} 
          rowKey="id" 
          loading={loading}
          pagination={{ pageSize: 10 }}
        />
      </Card>
      <Modal
        title="新增用户"
        open={createModalOpen}
        onOk={handleCreateUser}
        onCancel={closeCreateModal}
        confirmLoading={createLoading}
        okText="创建"
        cancelText="取消"
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input placeholder="请输入用户名" />
          </Form.Item>

          <Form.Item
            name="role"
            label="角色"
            rules={[{ required: true, message: '请选择角色' }]}
          >
            <Select
              placeholder="请选择角色"
              options={[
                { label: '管理员', value: 'admin' },
                { label: '项目经理', value: 'pm' },
                { label: '普通成员', value: 'member' },
                { label: '观察员', value: 'viewer' }
              ]}
            />
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(p, c) => p.role !== c.role}>
            {({ getFieldValue }) => {
              if (getFieldValue('role') !== 'admin') return null
              return (
                <Form.Item
                  name="key"
                  label="管理员密钥"
                  rules={[{ required: true, message: '请输入管理员密钥' }]}
                >
                  <Input.Password placeholder="请输入管理员密钥" />
                </Form.Item>
              )
            }}
          </Form.Item>

          <Form.Item
            name="password"
            label="初始密码（可选）"
            rules={[
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve()
                  if (value.length < 8) return Promise.reject(new Error('至少8位，且包含大小写字母和数字'))
                  if (!/[a-z]/.test(value)) return Promise.reject(new Error('至少8位，且包含大小写字母和数字'))
                  if (!/[A-Z]/.test(value)) return Promise.reject(new Error('至少8位，且包含大小写字母和数字'))
                  if (!/\d/.test(value)) return Promise.reject(new Error('至少8位，且包含大小写字母和数字'))
                  return Promise.resolve()
                }
              }
            ]}
          >
            <Input.Password placeholder="不填写则默认 Sany318318" />
          </Form.Item>

          <Form.Item
            name="confirm_password"
            label="确认密码"
            dependencies={['password']}
            rules={[
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  const pwd = getFieldValue('password')
                  if (!pwd && !value) return Promise.resolve()
                  if (!pwd && value) return Promise.reject(new Error('请先输入初始密码'))
                  if (pwd && !value) return Promise.reject(new Error('请确认密码'))
                  if (pwd === value) return Promise.resolve()
                  return Promise.reject(new Error('两次输入的密码不一致'))
                }
              })
            ]}
          >
            <Input.Password placeholder="请再次输入初始密码" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default Users
