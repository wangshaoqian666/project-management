import { useEffect, useMemo, useState } from 'react'
import { Card, Select, Table, Button, DatePicker, Radio, Space, message } from 'antd'
import dayjs from 'dayjs'
import { getProjects, getViewers, getViewerProjects, saveViewerProjects } from '../services/api'

const { RangePicker } = DatePicker

function ViewerScope() {
  const [viewers, setViewers] = useState([])
  const [projects, setProjects] = useState([])
  const [viewerId, setViewerId] = useState(null)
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
        const [{ data: viewersData }, { data: projectsData }] = await Promise.all([
          getViewers(),
          getProjects()
        ])
        setViewers(viewersData || [])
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
    const loadViewerScope = async () => {
      if (!viewerId) return
      setLoading(true)
      try {
        const { data } = await getViewerProjects(viewerId)
        setSelectedProjectIds(data?.project_ids || [])
        if (data?.valid_from && data?.valid_until) {
          setRange([dayjs(data.valid_from), dayjs(data.valid_until)])
        } else {
          setRange(null)
        }
        setTimePreset('custom')
      } catch (err) {
        message.error(err.response?.data?.error || '加载观察员权限失败')
      } finally {
        setLoading(false)
      }
    }
    loadViewerScope()
  }, [viewerId])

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

  const handleSave = async () => {
    if (!viewerId) {
      message.error('请选择观察员')
      return
    }
    setSaving(true)
    try {
      const payload = {
        project_ids: selectedProjectIds,
        valid_from: range?.[0] ? range[0].toISOString() : null,
        valid_until: range?.[1] ? range[1].toISOString() : null
      }
      await saveViewerProjects(viewerId, payload)
      message.success('保存成功')
    } catch (err) {
      message.error(err.response?.data?.error || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>观察员权限</h2>
      <Card loading={loading}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap>
            <div>选择观察员：</div>
            <Select
              style={{ width: 260 }}
              value={viewerId}
              placeholder="请选择观察员"
              onChange={(v) => setViewerId(v)}
              options={viewers.map(v => ({ label: v.username, value: v.id }))}
              allowClear
            />
          </Space>

          <Space direction="vertical" style={{ width: '100%' }}>
            <div>可查看时间范围：</div>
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

          <div>可查看项目范围：</div>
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
            <Button type="primary" onClick={handleSave} loading={saving} disabled={!viewerId}>
              保存
            </Button>
          </Space>
        </Space>
      </Card>
    </div>
  )
}

export default ViewerScope

