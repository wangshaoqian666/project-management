import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Table, Tag, message } from 'antd'
import { getProject } from '../services/api'
import { formatCellValue } from '../utils/format'

function CostDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    loadProject()
  }, [id])

  const loadProject = async () => {
    setLoading(true)
    try {
      const { data } = await getProject(id)
      setProject(data)
    } catch (err) {
      message.error('加载项目分项成本详情失败')
    } finally {
      setLoading(false)
    }
  }

  const versionsDesc = useMemo(() => {
    const vs = Array.isArray(project?.versions) ? project.versions : []
    return [...vs].sort((a, b) => (b?.version || 0) - (a?.version || 0))
  }, [project?.versions])

  const costByVersion = useMemo(() => {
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

  const columns = useMemo(() => {
    const cols = [
      {
        title: '分项',
        dataIndex: 'header',
        key: 'header',
        width: 260,
        render: (v) => <span style={{ whiteSpace: 'pre-line' }}>{v}</span>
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
        render: (val) => formatCellValue(val)
      })
    }

    return cols
  }, [versionsDesc])

  const dataSource = useMemo(() => {
    return costByVersion.headers.map((h) => {
      const row = { key: h, header: h }
      for (const v of versionsDesc) {
        const versionNo = v?.version
        if (typeof versionNo !== 'number') continue
        row[`v${versionNo}`] = costByVersion.valuesByVersion?.[versionNo]?.[h]
      }
      return row
    })
  }, [costByVersion, versionsDesc])

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>
          项目分项成本详情 <Tag color="blue">{project?.name}</Tag>
        </h2>
        <Button onClick={() => navigate(`/projects/${id}`)}>返回项目首页</Button>
      </div>
      <Card>
        <Table
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          pagination={false}
          scroll={{ x: 'max-content' }}
          tableLayout="fixed"
          locale={{ emptyText: '暂无项目分项成本数据' }}
        />
      </Card>
    </div>
  )
}

export default CostDetail
