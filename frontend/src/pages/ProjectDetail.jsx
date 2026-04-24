import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Card, Tabs, Table, Button, Modal, Form, Input, Select, message, Tag, Descriptions, Checkbox, Space } from 'antd'
import { PlusOutlined, HistoryOutlined, ProjectOutlined, DownloadOutlined } from '@ant-design/icons'
import { getProject, getTasks, createTask, updateTask, deleteTask, exportProjectExcel } from '../services/api'
import ResizableHeaderCell from '../components/table/ResizableHeaderCell'
import { formatCellValue } from '../utils/format'
import { filterMeaningfulProfitRows } from '../utils/profitRows.mjs'
import {
  applyColumnWidths,
  buildVersionedWidths,
  PROJECT_DETAIL_COMPACT_TABLE_CLASS,
  PROJECT_DETAIL_FIRST_COL_CELL_STYLE,
  PROJECT_DETAIL_FIRST_COL_LOCK_STYLE,
  PROJECT_DETAIL_FIRST_COL_WIDTH,
  readColumnWidths,
  writeColumnWidths
} from '../utils/tableColumnResize.mjs'
import { formatUploadedAt } from '../utils/versionHeader.mjs'

function ProjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const enableTasksTab = false
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(false)
  const [taskModalVisible, setTaskModalVisible] = useState(false)
  const [form] = Form.useForm()

  const [exportMode, setExportMode] = useState(null)
  const [selectedCells, setSelectedCells] = useState({})

  useEffect(() => {
    loadData()
  }, [id])

  const loadData = async () => {
    setLoading(true)
    try {
      if (enableTasksTab) {
        const [projectRes, tasksRes] = await Promise.all([getProject(id), getTasks(id)])
        setProject(projectRes.data)
        setTasks(tasksRes.data)
      } else {
        const projectRes = await getProject(id)
        setProject(projectRes.data)
        setTasks([])
      }
    } catch (err) {
      message.error('加载项目详情失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateTask = async (values) => {
    try {
      await createTask({ ...values, project_id: parseInt(id) })
      message.success('创建任务成功')
      setTaskModalVisible(false)
      form.resetFields()
      loadData()
    } catch (err) {
      message.error('创建任务失败')
    }
  }

  const handleUpdateTaskStatus = async (taskId, status) => {
    try {
      await updateTask(taskId, { status })
      message.success('状态更新成功')
      loadData()
    } catch (err) {
      message.error('状态更新失败')
    }
  }

  const taskColumns = [
    { title: '标题', dataIndex: 'title', key: 'title' },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (status, record) => (
        <Select
          value={status}
          onChange={(val) => handleUpdateTaskStatus(record.id, val)}
          options={[
            { label: '待处理', value: 'todo' },
            { label: '进行中', value: 'in_progress' },
            { label: '已完成', value: 'done' }
          ]}
          style={{ width: 100 }}
        />
      )
    },
    {
      title: '优先级', dataIndex: 'priority', key: 'priority',
      render: (p) => {
        const colors = { low: 'blue', medium: 'orange', high: 'red' }
        return <Tag color={colors[p]}>{p.toUpperCase()}</Tag>
      }
    },
    {
      title: '截止日期', dataIndex: 'due_date', key: 'due_date',
      render: (d) => d || '未设置'
    },
    {
      title: '操作', key: 'action',
      render: (_, record) => (
        <Button danger type="link" onClick={() => {
          Modal.confirm({
            title: '确认删除任务?',
            onOk: async () => {
              await deleteTask(record.id)
              message.success('删除成功')
              loadData()
            }
          })
        }}>删除</Button>
      )
    }
  ]

  const versionColumns = [
    { title: '版本', dataIndex: 'version', key: 'version', render: (v) => <Tag color="blue">v{v}</Tag> },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', render: (t) => new Date(t).toLocaleString() },
    { title: '上传人', dataIndex: 'uploader', key: 'uploader', render: (v) => v || '-' },
    {
      title: '操作', key: 'action',
      render: (_, record) => (
        <Button type="link" onClick={() => {
          const data = record?.data && typeof record.data === 'object' ? record.data : {}
          const homeMetrics = Array.isArray(data.home_metrics) ? data.home_metrics : []
          const costDetails = Array.isArray(data.cost_details) ? data.cost_details : []
          const profitDetails = data.profit_details && typeof data.profit_details === 'object' ? data.profit_details : {}
          const profitHeaders = Array.isArray(profitDetails.headers) ? profitDetails.headers : []
          const profitRows = Array.isArray(profitDetails.rows) ? profitDetails.rows : []

          const kvColumns = [
            { title: '分项', dataIndex: 'header', key: 'header', width: 260, render: (v) => <span style={{ whiteSpace: 'pre-line' }}>{v}</span> },
            { title: '数据值', dataIndex: 'value', key: 'value', render: (v) => formatCellValue(v) }
          ]

          const profitColumns = profitHeaders.map((h, idx) => ({
            title: <span style={{ whiteSpace: 'pre-line' }}>{h}</span>,
            dataIndex: `c${idx}`,
            key: `c${idx}`,
            width: 160,
            render: (v) => formatCellValue(v)
          }))

          const profitDataSource = profitRows.map((row, rIdx) => {
            const obj = { key: rIdx }
            for (let cIdx = 0; cIdx < profitHeaders.length; cIdx += 1) {
              obj[`c${cIdx}`] = Array.isArray(row) ? row[cIdx] : undefined
            }
            return obj
          })

          Modal.info({
            title: `版本 v${record.version} 数据详情`,
            width: 980,
            content: (
              <Tabs
                defaultActiveKey="home"
                items={[
                  {
                    key: 'home',
                    label: '首页分项',
                    children: (
                      <Table
                        columns={kvColumns}
                        dataSource={homeMetrics}
                        size="small"
                        pagination={false}
                        rowKey={(r, i) => `${r?.header || 'row'}-${i}`}
                      />
                    )
                  },
                  {
                    key: 'profit',
                    label: '销售利润',
                    children: (
                      <Table
                        columns={profitColumns}
                        dataSource={profitDataSource}
                        size="small"
                        pagination={false}
                        scroll={{ x: 'max-content' }}
                      />
                    )
                  },
                  {
                    key: 'cost',
                    label: '成本',
                    children: (
                      <Table
                        columns={kvColumns}
                        dataSource={costDetails}
                        size="small"
                        pagination={false}
                        rowKey={(r, i) => `${r?.header || 'row'}-${i}`}
                      />
                    )
                  },
                  {
                    key: 'other',
                    label: '其他',
                    children: (
                      <Descriptions bordered column={1} size="small">
                        <Descriptions.Item label="模板来源">
                          {data.template_source || '-'}
                        </Descriptions.Item>
                      </Descriptions>
                    )
                  }
                ]}
              />
            )
          })
        }}>查看数据内容</Button>
      )
    }
  ]

  const versionsDesc = useMemo(() => {
    const vs = Array.isArray(project?.versions) ? project.versions : []
    return [...vs].sort((a, b) => (b?.version || 0) - (a?.version || 0))
  }, [project?.versions])

  const projectStoragePrefix = useMemo(() => `project-detail:${id || 'unknown'}:table-widths:v4`, [id])

  const homeMetricsByVersion = useMemo(() => {
    const headers = []
    const seen = new Set()
    const valuesByVersion = {}

    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const metrics = Array.isArray(data.home_metrics) ? data.home_metrics : []
      const map = {}
      for (const m of metrics) {
        const h = m?.header
        if (typeof h === 'string' && h) {
          if (!seen.has(h)) {
            seen.add(h)
            headers.push(h)
          }
          map[h] = m?.value
        }
      }
      valuesByVersion[versionNo] = map
    }

    return { headers, valuesByVersion }
  }, [versionsDesc])

  const profitHeaders = useMemo(() => {
    for (const v of versionsDesc) {
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const pd = data.profit_details && typeof data.profit_details === 'object' ? data.profit_details : {}
      const headers = Array.isArray(pd.headers) ? pd.headers : []
      if (headers.length) return headers
    }
    return Array.isArray(project?.profit_details?.headers) ? project.profit_details.headers : []
  }, [project?.profit_details?.headers, versionsDesc])

  const homeDefaultWidths = useMemo(() => {
    return buildVersionedWidths(
      versionsDesc.map((v) => v?.version).filter((n) => typeof n === 'number'),
      { firstKey: 'header', firstWidth: PROJECT_DETAIL_FIRST_COL_WIDTH, versionKeyPrefix: 'v', versionWidth: 160 }
    )
  }, [versionsDesc])

  const profitDefaultWidths = useMemo(() => {
    const widths = { versionLabel: PROJECT_DETAIL_FIRST_COL_WIDTH }
    for (let index = 0; index < profitHeaders.length; index += 1) {
      widths[`c${index}`] = 30
    }
    return widths
  }, [profitHeaders])

  const costDefaultWidths = useMemo(() => {
    return buildVersionedWidths(
      versionsDesc.map((v) => v?.version).filter((n) => typeof n === 'number'),
      { firstKey: 'header', firstWidth: PROJECT_DETAIL_FIRST_COL_WIDTH, versionKeyPrefix: 'v', versionWidth: 160 }
    )
  }, [versionsDesc])

  const homeColumnKeys = useMemo(() => Object.keys(homeDefaultWidths), [homeDefaultWidths])
  const profitColumnKeys = useMemo(() => Object.keys(profitDefaultWidths), [profitDefaultWidths])
  const costColumnKeys = useMemo(() => Object.keys(costDefaultWidths), [costDefaultWidths])

  const homeStorageKey = `${projectStoragePrefix}:home`
  const profitStorageKey = `${projectStoragePrefix}:profit`
  const costStorageKey = `${projectStoragePrefix}:cost`

  const [homeColumnWidths, setHomeColumnWidths] = useState({})
  const [profitColumnWidths, setProfitColumnWidths] = useState({})
  const [costColumnWidths, setCostColumnWidths] = useState({})

  useEffect(() => {
    setHomeColumnWidths(readColumnWidths(homeStorageKey, homeColumnKeys, homeDefaultWidths))
  }, [homeDefaultWidths, homeColumnKeys, homeStorageKey])

  useEffect(() => {
    setProfitColumnWidths(readColumnWidths(profitStorageKey, profitColumnKeys, profitDefaultWidths))
  }, [profitDefaultWidths, profitColumnKeys, profitStorageKey])

  useEffect(() => {
    setCostColumnWidths(readColumnWidths(costStorageKey, costColumnKeys, costDefaultWidths))
  }, [costDefaultWidths, costColumnKeys, costStorageKey])

  const updateHomeColumnWidth = (key, width) => {
    setHomeColumnWidths((prev) => {
      const next = { ...prev, [key]: width }
      writeColumnWidths(homeStorageKey, next, homeColumnKeys)
      return next
    })
  }

  const updateProfitColumnWidth = (key, width) => {
    setProfitColumnWidths((prev) => {
      const next = { ...prev, [key]: width }
      writeColumnWidths(profitStorageKey, next, profitColumnKeys)
      return next
    })
  }

  const updateCostColumnWidth = (key, width) => {
    setCostColumnWidths((prev) => {
      const next = { ...prev, [key]: width }
      writeColumnWidths(costStorageKey, next, costColumnKeys)
      return next
    })
  }

  const homeMetricColumns = useMemo(() => {
    const cols = [
      {
        title: '分项',
        dataIndex: 'header',
        key: 'header',
        width: PROJECT_DETAIL_FIRST_COL_WIDTH,
        onHeaderCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        onCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        render: (v) => <span style={PROJECT_DETAIL_FIRST_COL_CELL_STYLE} title={v}>{v}</span>
      }
    ]

    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      const uploadedAt = formatUploadedAt(v?.created_at)
      cols.push({
        title: (
          <div style={{ lineHeight: 1.1 }}>
            <div>{`V${versionNo}`}</div>
            <div style={{ fontSize: 12, fontWeight: 400, color: '#8c8c8c' }}>{uploadedAt}</div>
          </div>
        ),
        dataIndex: `v${versionNo}`,
        key: `v${versionNo}`,
        width: 160,
        render: (val, record) => {
          if (exportMode === 'home') {
            return (
              <Space>
                <Checkbox
                  checked={selectedCells[`home_${record.header}_${versionNo}`]}
                  onChange={(e) => {
                    const key = `home_${record.header}_${versionNo}`
                    setSelectedCells(prev => ({
                      ...prev,
                      [key]: e.target.checked
                    }))
                  }}
                />
                <span>{formatCellValue(val)}</span>
              </Space>
            )
          }
          return formatCellValue(val)
        }
      })
    }

    return applyColumnWidths(cols, homeColumnWidths, updateHomeColumnWidth)
  }, [homeColumnWidths, versionsDesc, exportMode, selectedCells])

  const homeMetricDataSource = useMemo(() => {
    return homeMetricsByVersion.headers.map((h) => {
      const row = { key: h, header: h }
      for (const v of versionsDesc) {
        const versionNo = v?.version
        if (typeof versionNo !== 'number') continue
        row[`v${versionNo}`] = homeMetricsByVersion.valuesByVersion?.[versionNo]?.[h]
      }
      return row
    })
  }, [homeMetricsByVersion, versionsDesc])

  const profitDetailColumns = useMemo(() => {
    const dynamicColumns = profitHeaders.map((header, index) => ({
      title: header || `分项${index + 1}`,
      dataIndex: `c${index}`,
      key: `c${index}`,
      width: 140,
      render: (v, record) => {
        if (exportMode === 'profit') {
          const versionNo = record.versionNo || 0
          return (
            <Space>
              <Checkbox
                checked={selectedCells[`profit_${versionNo}_${index}`]}
                onChange={(e) => {
                  const key = `profit_${versionNo}_${index}`
                  setSelectedCells(prev => ({
                    ...prev,
                    [key]: e.target.checked
                  }))
                }}
              />
              <span>{formatCellValue(v)}</span>
            </Space>
          )
        }
        return formatCellValue(v)
      }
    }))

    return applyColumnWidths([
      {
        title: '版本号',
        dataIndex: 'versionLabel',
        key: 'versionLabel',
        fixed: 'left',
        width: PROJECT_DETAIL_FIRST_COL_WIDTH,
        onHeaderCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        onCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        render: (val, record) => {
          if (record.versionRowSpan === 0) {
            return { children: null, props: { rowSpan: 0 } }
          }
          return { children: val, props: { rowSpan: record.versionRowSpan } }
        }
      },
      ...dynamicColumns
    ], profitColumnWidths, updateProfitColumnWidth)
  }, [profitColumnWidths, profitHeaders, exportMode, selectedCells])

  const profitDetailDataSource = useMemo(() => {
    const all = []
    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const pd = data.profit_details && typeof data.profit_details === 'object' ? data.profit_details : {}
      const rows = Array.isArray(pd.rows) ? pd.rows : []
      const versionRows = filterMeaningfulProfitRows(rows)
      if (!versionRows.length) continue
      for (let r = 0; r < versionRows.length; r += 1) {
        const row = versionRows[r]
        const item = {
          key: `${versionNo}-${r}`,
          versionLabel: `V${versionNo}`,
          versionNo: versionNo,
          versionRowSpan: r === 0 ? versionRows.length : 0
        }
        for (let i = 0; i < profitHeaders.length; i += 1) {
          item[`c${i}`] = Array.isArray(row) ? row[i] : undefined
        }
        all.push(item)
      }
    }
    return all
  }, [profitHeaders, versionsDesc])

  const costDetailColumns = useMemo(() => {
    const cols = [
      {
        title: '分项',
        dataIndex: 'header',
        key: 'header',
        width: PROJECT_DETAIL_FIRST_COL_WIDTH,
        onHeaderCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        onCell: () => ({ className: 'project-detail-first-col', style: PROJECT_DETAIL_FIRST_COL_LOCK_STYLE }),
        render: (v) => <span style={PROJECT_DETAIL_FIRST_COL_CELL_STYLE} title={v}>{v}</span>
      }
    ]

    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      cols.push({
        title: `V${versionNo}`,
        dataIndex: `v${versionNo}`,
        key: `v${versionNo}`,
        width: 160,
        render: (val, record) => {
          if (exportMode === 'cost') {
            return (
              <Space>
                <Checkbox
                  checked={selectedCells[`cost_${record.header}_${versionNo}`]}
                  onChange={(e) => {
                    const key = `cost_${record.header}_${versionNo}`
                    setSelectedCells(prev => ({
                      ...prev,
                      [key]: e.target.checked
                    }))
                  }}
                />
                <span>{formatCellValue(val)}</span>
              </Space>
            )
          }
          return formatCellValue(val)
        }
      })
    }

    return applyColumnWidths(cols, costColumnWidths, updateCostColumnWidth)
  }, [costColumnWidths, versionsDesc, exportMode, selectedCells])

  const costDetailsByVersion = useMemo(() => {
    const headers = []
    const seen = new Set()
    const valuesByVersion = {}
    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const details = Array.isArray(data.cost_details) ? data.cost_details : []
      const map = {}
      for (const m of details) {
        const h = m?.header
        if (typeof h === 'string' && h) {
          if (!seen.has(h)) {
            seen.add(h)
            headers.push(h)
          }
          map[h] = m?.value
        }
      }
      valuesByVersion[versionNo] = map
    }
    return { headers, valuesByVersion }
  }, [versionsDesc])

  const costDetailDataSource = useMemo(() => {
    return costDetailsByVersion.headers.map((h) => {
      const row = { key: h, header: h }
      for (const v of versionsDesc) {
        const versionNo = v?.version
        if (typeof versionNo !== 'number') continue
        row[`v${versionNo}`] = costDetailsByVersion.valuesByVersion?.[versionNo]?.[h]
      }
      return row
    })
  }, [costDetailsByVersion, versionsDesc])

  const exportVersionOptions = useMemo(() => {
    return (project?.versions || []).map(v => ({
      label: `V${v.version} (${formatUploadedAt(v?.created_at)})`,
      value: v.version
    })).sort((a, b) => b.value - a.value)
  }, [project?.versions])

  const getSelectedCount = () => {
    return Object.values(selectedCells).filter(Boolean).length
  }

  const startExportMode = (tabType) => {
    setExportMode(tabType)
    setSelectedCells(prev => exportMode ? prev : {})
  }

  const cancelExportMode = () => {
    setExportMode(null)
    setSelectedCells({})
  }

  const handleExport = async () => {
    const selectedKeys = Object.entries(selectedCells)
      .filter(([_, selected]) => selected)
      .map(([key]) => key)

    if (selectedKeys.length === 0) {
      message.warning('请至少选择一项数据')
      return
    }

    setLoading(true)
    try {
      const homeKeys = [...new Set(
        selectedKeys
          .filter(k => k.startsWith('home_'))
          .map(k => k.replace('home_', '').split('_').slice(0, -1).join('_'))
      )]
      const costKeys = [...new Set(
        selectedKeys
          .filter(k => k.startsWith('cost_'))
          .map(k => k.replace('cost_', '').split('_').slice(0, -1).join('_'))
      )]
      const profitSelected = selectedKeys.filter(k => k.startsWith('profit_'))

      const homeVersions = [...new Set(selectedKeys.filter(k => k.startsWith('home_')).map(k => parseInt(k.split('_').pop())))]
      const costVersions = [...new Set(selectedKeys.filter(k => k.startsWith('cost_')).map(k => parseInt(k.split('_').pop())))]
      const profitVersions = [...new Set(profitSelected.map(k => parseInt(k.split('_')[1])))]

      const payload = {}

      if (homeKeys.length > 0 && homeVersions.length > 0) {
        payload.home_metrics = {
          versions: homeVersions,
          keys: homeKeys
        }
      }

      if (profitVersions.length > 0) {
        payload.profit_details = {
          versions: profitVersions
        }
      }

      if (costKeys.length > 0 && costVersions.length > 0) {
        payload.cost_details = {
          versions: costVersions,
          keys: costKeys
        }
      }

      if (Object.keys(payload).length === 0) {
        message.warning('请至少选择一项数据')
        return
      }

      const response = await exportProjectExcel(id, payload)
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const contentDisposition = response.headers['content-disposition']
      let filename = `${project?.name || 'export'}.xlsx`
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].replace(/['"]/g, '')
        }
      }
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      setExportMode(null)
      setSelectedCells({})
      message.success('导出成功')
    } catch (err) {
      message.error('导出失败')
    } finally {
      setLoading(false)
    }
  }

  const tabsItems = [
    { key: 'info',
      label: '项目概览',
      children: (
        <Card>
          <Descriptions bordered column={1} style={{ marginBottom: 16 }}>
            <Descriptions.Item label="项目名称">{project?.name}</Descriptions.Item>
            <Descriptions.Item label="项目描述">{project?.description || '暂无描述'}</Descriptions.Item>
            <Descriptions.Item label="当前版本">v{project?.current_version}</Descriptions.Item>
          </Descriptions>
          <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 600 }}>首页展示数据（收益测算表 B-L）</div>
            {exportMode === 'home' ? (
              <Space>
                <span style={{ color: '#1890ff' }}>已选 {getSelectedCount()} 项</span>
                <Button size="small" onClick={cancelExportMode}>取消</Button>
                <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={handleExport} loading={loading}>确认导出</Button>
              </Space>
            ) : (
              <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={() => startExportMode('home')}>导出数据</Button>
            )}
          </div>
          <Table
            columns={homeMetricColumns}
            dataSource={homeMetricDataSource}
            components={{ header: { cell: ResizableHeaderCell } }}
            className={PROJECT_DETAIL_COMPACT_TABLE_CLASS}
            size="small"
            pagination={false}
            scroll={{ x: 'max-content' }}
            tableLayout="fixed"
            style={{ marginBottom: 16 }}
          />
        </Card>
      )
    }
  ]

  tabsItems.push({
    key: 'profit_detail',
    label: '销售利润测算详情',
    children: (
      <Card>
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 600 }}>销售利润测算详情</div>
          {exportMode === 'profit' ? (
            <Space>
              <span style={{ color: '#1890ff' }}>已选 {getSelectedCount()} 项</span>
              <Button size="small" onClick={cancelExportMode}>取消</Button>
              <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={handleExport} loading={loading}>确认导出</Button>
            </Space>
          ) : (
            <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={() => startExportMode('profit')}>导出数据</Button>
          )}
        </div>
        <Table
          columns={profitDetailColumns}
          dataSource={profitDetailDataSource}
          components={{ header: { cell: ResizableHeaderCell } }}
          className={PROJECT_DETAIL_COMPACT_TABLE_CLASS}
          loading={loading}
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          tableLayout="fixed"
          locale={{ emptyText: '暂无利润测算数据' }}
        />
      </Card>
    )
  })

  tabsItems.push({
    key: 'cost_detail',
    label: '项目分项成本详情',
    children: (
      <Card>
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 600 }}>项目分项成本详情</div>
          {exportMode === 'cost' ? (
            <Space>
              <span style={{ color: '#1890ff' }}>已选 {getSelectedCount()} 项</span>
              <Button size="small" onClick={cancelExportMode}>取消</Button>
              <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={handleExport} loading={loading}>确认导出</Button>
            </Space>
          ) : (
            <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={() => startExportMode('cost')}>导出数据</Button>
          )}
        </div>
        <Table
          columns={costDetailColumns}
          dataSource={costDetailDataSource}
          components={{ header: { cell: ResizableHeaderCell } }}
          className={PROJECT_DETAIL_COMPACT_TABLE_CLASS}
          loading={loading}
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          tableLayout="fixed"
          locale={{ emptyText: '暂无项目分项成本数据' }}
        />
      </Card>
    )
  })

  if (enableTasksTab) {
    tabsItems.push({
      key: 'tasks',
      label: <span><ProjectOutlined /> 任务管理</span>,
      children: (
        <>
          <div style={{ marginBottom: 16 }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setTaskModalVisible(true)}>新建任务</Button>
          </div>
          <Table columns={taskColumns} dataSource={tasks} rowKey="id" loading={loading} />
        </>
      )
    })
  }

  tabsItems.push({
    key: 'versions',
    label: <span><HistoryOutlined /> 版本历史</span>,
    children: <Table columns={versionColumns} dataSource={project?.versions || []} rowKey="version" loading={loading} />
  })

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>{project?.name} <Tag color="blue">v{project?.current_version}</Tag></h2>
      <Tabs
        defaultActiveKey="info"
        items={tabsItems}
      />
      {enableTasksTab && (
        <Modal
          title="新建任务"
          open={taskModalVisible}
          onCancel={() => setTaskModalVisible(false)}
          onOk={() => form.submit()}
          okText="创建"
          cancelText="取消"
        >
          <Form form={form} onFinish={handleCreateTask} layout="vertical">
            <Form.Item name="title" label="任务标题" rules={[{ required: true, message: '请输入任务标题' }]}>
              <Input placeholder="输入任务标题" />
            </Form.Item>
            <Form.Item name="description" label="描述">
              <Input.TextArea placeholder="输入任务描述" />
            </Form.Item>
            <Form.Item name="status" label="状态" initialValue="todo">
              <Select options={[
                { label: '待处理', value: 'todo' },
                { label: '进行中', value: 'in_progress' },
                { label: '已完成', value: 'done' }
              ]} />
            </Form.Item>
            <Form.Item name="priority" label="优先级" initialValue="medium">
              <Select options={[
                { label: '低', value: 'low' },
                { label: '中', value: 'medium' },
                { label: '高', value: 'high' }
              ]} />
            </Form.Item>
            <Form.Item name="due_date" label="截止日期">
              <Input type="date" />
            </Form.Item>
          </Form>
        </Modal>
      )}
    </div>
  )
}

export default ProjectDetail
