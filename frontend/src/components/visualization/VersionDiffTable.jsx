import { Table, Tag } from 'antd'
import { useMemo } from 'react'
import { formatCellValue } from '../../utils/format'

const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const s = v.trim().replaceAll(',', '')
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function VersionDiffTable({ rows, metricKeys, baseVersion, targetVersion, getValue, getLabel }) {
  const baseRow = useMemo(() => rows?.find(r => r.version === baseVersion) || null, [rows, baseVersion])
  const targetRow = useMemo(() => rows?.find(r => r.version === targetVersion) || null, [rows, targetVersion])

  const data = useMemo(() => {
    if (!baseRow || !targetRow) return []
    return (metricKeys || []).map((k, idx) => {
      const a = getValue ? getValue(baseRow, k) : null
      const b = getValue ? getValue(targetRow, k) : null
      const na = toNumber(a)
      const nb = toNumber(b)
      const diff = na !== null && nb !== null ? nb - na : null
      const rate = na !== null && na !== 0 && diff !== null ? diff / na : null
      return { key: idx, metric: getLabel ? getLabel(k) : String(k), base: a, target: b, diff, rate }
    })
  }, [baseRow, targetRow, metricKeys, getValue, getLabel])

  return (
    <Table
      dataSource={data}
      pagination={false}
      rowKey="key"
      columns={[
        { title: '指标', dataIndex: 'metric', key: 'metric' },
        {
          title: `v${baseVersion}`,
          dataIndex: 'base',
          key: 'base',
          render: (v) => formatCellValue(v)
        },
        {
          title: `v${targetVersion}`,
          dataIndex: 'target',
          key: 'target',
          render: (v) => formatCellValue(v)
        },
        {
          title: '变化量',
          dataIndex: 'diff',
          key: 'diff',
          render: (v) => {
            const n = toNumber(v)
            if (n === null) return '-'
            const color = n > 0 ? 'green' : n < 0 ? 'red' : 'default'
            return <Tag color={color}>{formatCellValue(n)}</Tag>
          }
        },
        {
          title: '变化率',
          dataIndex: 'rate',
          key: 'rate',
          render: (v) => {
            const n = toNumber(v)
            if (n === null) return '-'
            const color = n > 0 ? 'green' : n < 0 ? 'red' : 'default'
            return <Tag color={color}>{`${formatCellValue(n * 100)}%`}</Tag>
          }
        }
      ]}
    />
  )
}

export default VersionDiffTable
