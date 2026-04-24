import { useEffect, useMemo, useState } from 'react'
import { Card, Select, Table, Button, DatePicker, Radio, Space, message, Tag } from 'antd'
import dayjs from 'dayjs'
import { getProjects, getPermissionUsers, getUserProjects, saveUserProjects } from '../services/api'

const { RangePicker } = DatePicker

const roleLabel = (role) => {
  if (role === 'viewer') return '观察员'
  if (role === 'member') return '普通成员'
  return role || '-'
}

function UserPermissions() {
  const [users, setUsers] = useState([])
  const [projects, setProjects] = useState([])
  const [userId, setUserId] = useState(null)
  const [selectedUserRole, setSelectedUserRole] = useState(null)
  const [selectedProjectIds, setSelectedProjectIds] = useState([])
  const [timePreset, setTimePreset] = useState('custom')
  const [range, setRange] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const projectColumns = useMemo(() => ([
    { title: '项目名称', dataIndex: 'name', key: 'name' },
    { title: '描述', dataIndex: 'description', key: 'description', render: (v) => v || '-' }
  ]), [])

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      try {
        const [{ data: usersData }, { data: projectsData }] = await Promise.all([
          getPermissionUsers('viewer,member'),
          getProjects()
        ])
        setUsers(usersData || [])
        setProjects(projectsData || [])
      } catch (err) {
        message.error(err.response?.data?.error || '加载数据失败')
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  useEffect(() => {
    const loadScope = async () => {
      if (!userId) return
      setLoading(true)
      try {
        const { data } = await getUserProjects(userId)
        setSelectedProjectIds(data?.project_ids || [])
        setSelectedUserRole(data?.role || null)
        if (data?.valid_from && data?.valid_until) {
          setRange([dayjs(data.valid_from), dayjs(data.valid_until)])
        } else {
          setRange(null)
        }
        setTimePreset('custom')
      } catch (err) {
        message.error(err.response?.data?.error || '加载用户权限失败')
      } finally {
        setLoading(false)
      }
    }
    loadScope()
  }, [userId])

  const applyPreset = (days) => {
    const start = dayjs()
    const end = dayjs().add(days, 'day')
    setRange([start, end])
  }

  const handlePresetChange = (e) => {
    const v = e.target.value
    setTimePreset(v)
    if (v === 3 || v === 7 || v === 30) {
      applyPreset(v)
    }
    if (v === 'custom' && !range) {
      setRange([dayjs(), dayjs().add(7, 'day')])
    }
  }

  const handleUserChange = (val) => {
    setUserId(val || null)
    const u = users.find(x => x.id === val)
    setSelectedUserRole(u?.role || null)
  }

  const handleSave = async () => {
    if (!userId) {
      message.error('请选择用户')
      return
    }
    setSaving(true)
    try {
      const payload = {
        project_ids: selectedProjectIds,
        valid_from: range?.[0] ? range[0].toISOString() : null,
        valid_until: range?.[1] ? range[1].toISOString() : null
      }
      await saveUserProjects(userId, payload)
      message.success('保存成功')
    } catch (err) {
      message.error(err.response?.data?.error || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const permissionHint = () => {
    if (selectedUserRole === 'viewer') return '所选项目将授予观察权限'
    if (selectedUserRole === 'member') return '所选项目将授予观察与编辑权限'
    return '请选择用户后配置权限'
  }

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>用户权限管理</h2>
      <Card loading={loading}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap>
            <div>选择用户：</div>
            <Select
              style={{ width: 320 }}
              value={userId}
              placeholder="请选择用户"
              onChange={handleUserChange}
              allowClear
              options={users.map(u => ({ label: `${u.username}（${roleLabel(u.role)}）`, value: u.id }))}
            />
            {selectedUserRole ? <Tag>{roleLabel(selectedUserRole)}</Tag> : null}
          </Space>

          <Space direction="vertical" style={{ width: '100%' }}>
            <div>可访问时间范围：</div>
            <Space wrap>
              <Radio.Group value={timePreset} onChange={handlePresetChange}>
                <Radio.Button value={3}>3天</Radio.Button>
                <Radio.Button value={7}>7天</Radio.Button>
                <Radio.Button value={30}>30天</Radio.Button>
                <Radio.Button value="custom">自定义</Radio.Button>
              </Radio.Group>
              <RangePicker
                showTime
                value={range}
                onChange={(val) => setRange(val)}
                allowClear
              />
            </Space>
          </Space>

          <div>{permissionHint()}：</div>
          <Table
            columns={projectColumns}
            dataSource={projects}
            rowKey="id"
            pagination={{ pageSize: 8 }}
            rowSelection={{
              selectedRowKeys: selectedProjectIds,
              onChange: (keys) => setSelectedProjectIds(keys)
            }}
          />

          <Space>
            <Button type="primary" onClick={handleSave} loading={saving} disabled={!userId}>
              保存
            </Button>
          </Space>
        </Space>
      </Card>
    </div>
  )
}

export default UserPermissions

