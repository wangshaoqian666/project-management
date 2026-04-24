import { useState, useEffect, useMemo, useRef } from 'react'
import { Table, Button, Modal, Form, Input, message, Tag, Tabs, Space } from 'antd'
import { PlusOutlined, EyeOutlined, DeleteOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { getProjects, createProject, bulkDeleteProjects } from '../services/api'
import { formatCellValue } from '../utils/format'
import { parseProfitRowsText } from '../utils/projectCreateData.mjs'

function ResizableHeaderCell({ width, onResize, style, children, ...restProps }) {
  const pointerDownRef = useRef(null)

  const handlePointerDown = (e) => {
    if (typeof onResize !== 'function' || typeof width !== 'number') return
    e.preventDefault()
    e.stopPropagation()

    const startX = e.clientX
    const startWidth = width
    pointerDownRef.current = { startX, startWidth }

    const handlePointerMove = (ev) => {
      const state = pointerDownRef.current
      if (!state) return
      const nextWidth = Math.max(60, state.startWidth + (ev.clientX - state.startX))
      onResize(nextWidth)
    }

    const handlePointerUp = () => {
      pointerDownRef.current = null
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
  }

  return (
    <th {...restProps} style={{ ...style, width, position: 'relative' }}>
      {children}
      <div
        onPointerDown={handlePointerDown}
        style={{
          position: 'absolute',
          top: 0,
          right: -4,
          height: '100%',
          width: 8,
          cursor: 'col-resize',
          userSelect: 'none',
          touchAction: 'none'
        }}
      />
    </th>
  )
}

function Projects() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [form] = Form.useForm()
  const navigate = useNavigate()
  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  const canBulkDelete = user?.role === 'admin' || user?.role === 'pm'
  const canCreateProject = user?.role !== 'viewer'
  const pageSize = 10
  const [colWidths, setColWidths] = useState(() => ({
    display_id: 60,
    action: 120,
    name: 220,
    current_version: 110,
    description: 260,
    created_at: 180
  }))

  useEffect(() => {
    loadProjects()
  }, [])

  const loadProjects = async () => {
    setLoading(true)
    try {
      const { data: list } = await getProjects()
      setData(list)
      const lastPage = Math.max(1, Math.ceil(list.length / pageSize))
      setCurrentPage((p) => Math.min(p, lastPage))
    } catch (err) {
      message.error('加载项目列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async (values) => {
    try {
      const homeMetricsRaw = Array.isArray(values?.home_metrics) ? values.home_metrics : []
      const costDetailsRaw = Array.isArray(values?.cost_details) ? values.cost_details : []
      const profitHeadersRaw = Array.isArray(values?.profit_headers) ? values.profit_headers : []
      const profitRowsText = values?.profit_rows_text

      const home_metrics = homeMetricsRaw
        .map((m) => ({
          header: typeof m?.header === 'string' ? m.header.trim() : '',
          value: typeof m?.value === 'string' ? m.value.trim() : (m?.value ?? '')
        }))
        .filter((m) => m.header || m.value)

      for (const m of home_metrics) {
        if (!m.header) {
          message.error('首页指标：指标名不能为空')
          return
        }
      }

      const cost_details = costDetailsRaw
        .map((m) => ({
          header: typeof m?.header === 'string' ? m.header.trim() : '',
          value: typeof m?.value === 'string' ? m.value.trim() : (m?.value ?? '')
        }))
        .filter((m) => m.header || m.value)

      for (const m of cost_details) {
        if (!m.header) {
          message.error('成本明细：分项不能为空')
          return
        }
      }

      const profit_headers = profitHeadersRaw
        .map((h) => (typeof h === 'string' ? h.trim() : ''))
        .filter((h) => h)

      let profit_details = null
      if (profit_headers.length > 0 || (typeof profitRowsText === 'string' && profitRowsText.trim())) {
        if (profit_headers.length === 0) {
          message.error('利润测算：请先填写表头')
          return
        }
        let rows = []
        try {
          rows = parseProfitRowsText(profit_headers, profitRowsText)
        } catch (e) {
          message.error('利润测算：行数据列数需与表头一致（支持逗号或 Tab 分隔）')
          return
        }
        profit_details = { headers: profit_headers, rows }
      }

      const dataPayload = {}
      if (home_metrics.length > 0) dataPayload.home_metrics = home_metrics
      if (cost_details.length > 0) dataPayload.cost_details = cost_details
      if (profit_details) dataPayload.profit_details = profit_details

      const payload = {
        name: values.name,
        description: values.description,
        data: dataPayload
      }

      await createProject(payload)
      message.success('创建项目成功')
      setModalVisible(false)
      form.resetFields()
      loadProjects()
    } catch (err) {
      message.error(err.response?.data?.error || '创建项目失败')
    }
  }

  const handleBulkDelete = () => {
    Modal.confirm({
      title: '确认删除所选项目？',
      content: `将删除 ${selectedRowKeys.length} 个项目及其相关数据，且不可恢复。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await bulkDeleteProjects(selectedRowKeys)
          message.success('删除成功')
          setSelectedRowKeys([])
          loadProjects()
        } catch (err) {
          message.error(err.response?.data?.error || '删除项目失败')
        }
      }
    })
  }

  const metricHeaders = useMemo(() => {
    const seen = new Set()
    const headers = []
    for (const p of data) {
      const metrics = Array.isArray(p?.home_metrics) ? p.home_metrics : []
      for (const m of metrics) {
        const h = m?.header
        if (typeof h === 'string' && h && !seen.has(h)) {
          seen.add(h)
          headers.push(h)
        }
      }
    }
    return headers
  }, [data])

  useEffect(() => {
    setColWidths((w) => {
      const next = { ...w }
      for (const h of metricHeaders) {
        const k = `home_metric_${h}`
        if (typeof next[k] !== 'number') next[k] = 140
      }
      return next
    })
  }, [metricHeaders])

  const metricColumns = useMemo(() => {
    return metricHeaders.map((h) => ({
      title: h,
      key: `home_metric_${h}`,
      width: colWidths[`home_metric_${h}`] || 140,
      ellipsis: true,
      render: (_, record) => {
        const metrics = Array.isArray(record?.home_metrics) ? record.home_metrics : []
        const v = metrics.find((m) => m?.header === h)?.value
        return formatCellValue(v)
      },
      onHeaderCell: () => ({
        width: colWidths[`home_metric_${h}`] || 140,
        onResize: (nextWidth) => setColWidths((w) => ({ ...w, [`home_metric_${h}`]: nextWidth }))
      })
    }))
  }, [metricHeaders, colWidths])

  const columns = useMemo(() => {
    return [
      {
        title: 'ID',
        key: 'display_id',
        width: colWidths.display_id,
        render: (_, __, index) => (currentPage - 1) * pageSize + index + 1
      },
      {
        title: '操作',
        key: 'action',
        width: colWidths.action,
        render: (_, record) => (
          <Button icon={<EyeOutlined />} type="link" onClick={() => navigate(`/projects/${record.id}`)}>
            查看详情
          </Button>
        )
      },
      { title: '项目名称', dataIndex: 'name', key: 'name', ellipsis: true },
      { 
        title: '当前版本', dataIndex: 'current_version', key: 'current_version', 
        render: (v) => <Tag color="blue">v{v}</Tag> 
      },
      ...metricColumns,
      { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
      { 
        title: '创建时间', dataIndex: 'created_at', key: 'created_at', 
        render: (t) => new Date(t).toLocaleString() 
      }
    ]
  }, [currentPage, pageSize, metricColumns, navigate, colWidths.display_id, colWidths.action])

  const columnsWithResize = useMemo(() => {
    const resizableKeys = new Set(['display_id', 'action', 'name', 'current_version', 'description', 'created_at'])
    const minWidth = 80
    return columns.map((col) => {
      if (!resizableKeys.has(col.key)) return col
      const width = colWidths[col.key] || col.width || minWidth
      return {
        ...col,
        width,
        onHeaderCell: () => ({
          width,
          onResize: (nextWidth) => setColWidths((w) => ({ ...w, [col.key]: nextWidth }))
        })
      }
    })
  }, [columns, colWidths])

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2>项目管理</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {canBulkDelete && (
            <Button
              danger
              icon={<DeleteOutlined />}
              disabled={selectedRowKeys.length === 0}
              onClick={handleBulkDelete}
            >
              删除所选项目
            </Button>
          )}
          {canCreateProject && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => {
              form.resetFields()
              setModalVisible(true)
            }}>
              新建项目
            </Button>
          )}
        </div>
      </div>
      <Table 
        components={{ header: { cell: ResizableHeaderCell } }}
        columns={columnsWithResize} 
        dataSource={data} 
        rowKey="id" 
        rowSelection={canBulkDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
        loading={loading} 
        pagination={{ current: currentPage, pageSize }}
        onChange={(pagination) => setCurrentPage(pagination?.current || 1)}
        scroll={{ x: 'max-content' }}
        tableLayout="fixed"
      />
      <Modal 
        title="新建项目" 
        open={modalVisible} 
        onCancel={() => {
          setModalVisible(false)
          form.resetFields()
        }} 
        onOk={() => form.submit()}
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} onFinish={handleCreate} layout="vertical">
          <Tabs
            items={[
              {
                key: 'base',
                label: '基础信息',
                children: (
                  <>
                    <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
                      <Input placeholder="输入项目名称" />
                    </Form.Item>
                    <Form.Item name="description" label="项目描述">
                      <Input.TextArea placeholder="输入项目描述" />
                    </Form.Item>
                  </>
                )
              },
              {
                key: 'home_metrics',
                label: '首页指标',
                children: (
                  <Form.List name="home_metrics">
                    {(fields, { add, remove }) => (
                      <>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          {fields.map((field) => (
                            <Space key={field.key} align="baseline" style={{ width: '100%', justifyContent: 'space-between' }}>
                              <Form.Item name={[field.name, 'header']} style={{ flex: 1, marginBottom: 0 }}>
                                <Input placeholder="指标名" />
                              </Form.Item>
                              <Form.Item name={[field.name, 'value']} style={{ flex: 1, marginBottom: 0 }}>
                                <Input placeholder="值" />
                              </Form.Item>
                              <Button danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} />
                            </Space>
                          ))}
                        </Space>
                        <Button type="dashed" icon={<PlusOutlined />} onClick={() => add()} style={{ marginTop: 12 }}>
                          新增指标
                        </Button>
                      </>
                    )}
                  </Form.List>
                )
              },
              {
                key: 'profit',
                label: '利润测算',
                children: (
                  <>
                    <Form.List name="profit_headers">
                      {(fields, { add, remove }) => (
                        <>
                          <div style={{ marginBottom: 12 }}>
                            <Space wrap>
                              {fields.map((field) => (
                                <Space key={field.key} align="baseline">
                                  <Form.Item name={field.name} style={{ marginBottom: 0 }}>
                                    <Input placeholder="表头" style={{ width: 160 }} />
                                  </Form.Item>
                                  <Button danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} />
                                </Space>
                              ))}
                            </Space>
                          </div>
                          <Button type="dashed" icon={<PlusOutlined />} onClick={() => add('')} style={{ marginBottom: 16 }}>
                            新增表头
                          </Button>
                        </>
                      )}
                    </Form.List>
                    <Form.Item
                      name="profit_rows_text"
                      label="行数据（可选）"
                      extra="每行一条记录；单元格用逗号或 Tab 分隔；列数需与表头一致。"
                    >
                      <Input.TextArea rows={6} placeholder="示例：\n100,200,300\n400,500,600" />
                    </Form.Item>
                  </>
                )
              },
              {
                key: 'cost',
                label: '成本明细',
                children: (
                  <Form.List name="cost_details">
                    {(fields, { add, remove }) => (
                      <>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          {fields.map((field) => (
                            <Space key={field.key} align="baseline" style={{ width: '100%', justifyContent: 'space-between' }}>
                              <Form.Item name={[field.name, 'header']} style={{ flex: 1, marginBottom: 0 }}>
                                <Input placeholder="分项" />
                              </Form.Item>
                              <Form.Item name={[field.name, 'value']} style={{ flex: 1, marginBottom: 0 }}>
                                <Input placeholder="值" />
                              </Form.Item>
                              <Button danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} />
                            </Space>
                          ))}
                        </Space>
                        <Button type="dashed" icon={<PlusOutlined />} onClick={() => add()} style={{ marginTop: 12 }}>
                          新增分项
                        </Button>
                      </>
                    )}
                  </Form.List>
                )
              }
            ]}
          />
        </Form>
      </Modal>
    </div>
  )
}

export default Projects
