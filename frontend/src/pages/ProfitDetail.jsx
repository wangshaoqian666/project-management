import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Table, Tag, message } from 'antd'
import { getProject } from '../services/api'
import { formatCellValue } from '../utils/format'
import { filterMeaningfulProfitRows } from '../utils/profitRows.mjs'

function ProfitDetail() {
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
      message.error('加载销售利润测算详情失败')
    } finally {
      setLoading(false)
    }
  }

  const versionsDesc = useMemo(() => {
    const vs = Array.isArray(project?.versions) ? project.versions : []
    return [...vs].sort((a, b) => (b?.version || 0) - (a?.version || 0))
  }, [project?.versions])

  const headers = useMemo(() => {
    for (const v of versionsDesc) {
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const profitDetails = data.profit_details && typeof data.profit_details === 'object' ? data.profit_details : {}
      const hs = Array.isArray(profitDetails.headers) ? profitDetails.headers : []
      if (hs.length) return hs
    }
    return []
  }, [versionsDesc])

  const columns = useMemo(() => {
    const dynamicColumns = headers.map((header, index) => ({
      title: header || `分项${index + 1}`,
      dataIndex: `c${index}`,
      key: `c${index}`,
      width: 140,
      render: (v) => formatCellValue(v)
    }))
    return [
      {
        title: '版本号',
        dataIndex: 'versionLabel',
        key: 'versionLabel',
        fixed: 'left',
        width: 100,
        render: (val, record) => {
          if (record.versionRowSpan === 0) {
            return { children: null, props: { rowSpan: 0 } }
          }
          return { children: val, props: { rowSpan: record.versionRowSpan } }
        }
      },
      ...dynamicColumns
    ]
  }, [headers])

  const dataSource = useMemo(() => {
    const all = []
    for (const v of versionsDesc) {
      const versionNo = v?.version
      if (typeof versionNo !== 'number') continue
      const data = v?.data && typeof v.data === 'object' ? v.data : {}
      const profitDetails = data.profit_details && typeof data.profit_details === 'object' ? data.profit_details : {}
      const rows = Array.isArray(profitDetails.rows) ? profitDetails.rows : []
      const versionRows = filterMeaningfulProfitRows(rows)
      if (!versionRows.length) continue

      for (let r = 0; r < versionRows.length; r += 1) {
        const row = versionRows[r]
        const item = {
          key: `${versionNo}-${r}`,
          versionLabel: `V${versionNo}`,
          versionRowSpan: r === 0 ? versionRows.length : 0
        }
        for (let i = 0; i < headers.length; i += 1) {
          item[`c${i}`] = Array.isArray(row) ? row[i] : undefined
        }
        all.push(item)
      }
    }
    return all
  }, [versionsDesc, headers])

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>
          销售利润测算详情 <Tag color="blue">{project?.name}</Tag>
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
          locale={{ emptyText: '暂无利润测算数据' }}
        />
      </Card>
    </div>
  )
}

export default ProfitDetail
