import { Card, Select, Space, Table } from 'antd'
import { useMemo, useState } from 'react'
import BaseChart, { buildChartOption } from '../charts/BaseChart'
import TableHoverGlowOutline from '../table/TableHoverGlowOutline'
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

function ProfitStructure({ profitDetails, showChart = true, hideTable = false }) {
  const [tierFilter, setTierFilter] = useState('ALL')

  const { headers, rows } = useMemo(() => {
    const h = Array.isArray(profitDetails?.headers) ? profitDetails.headers : []
    const r = Array.isArray(profitDetails?.rows) ? profitDetails.rows : []
    return { headers: h, rows: r }
  }, [profitDetails])

  const groupIdx = useMemo(() => {
    const idx = headers.findIndex(h => String(h).includes('电价'))
    return idx >= 0 ? idx : 0
  }, [headers])

  const numericIndices = useMemo(() => {
    const idxs = []
    headers.forEach((h, i) => {
      if (i === groupIdx) return
      const hasNumeric = rows.some(row => toNumber(row?.[i]) !== null)
      if (hasNumeric) idxs.push(i)
    })
    return idxs
  }, [headers, rows, groupIdx])

  const tiers = useMemo(() => {
    const set = new Set()
    rows.forEach(r => {
      const t = r?.[groupIdx]
      if (t !== null && t !== undefined && String(t).trim() !== '') set.add(String(t))
    })
    return Array.from(set)
  }, [rows, groupIdx])

  const filteredRows = useMemo(() => {
    if (tierFilter === 'ALL') return rows
    return rows.filter(r => String(r?.[groupIdx]) === tierFilter)
  }, [rows, tierFilter, groupIdx])

  const chart = useMemo(() => {
    if (!tiers.length || !numericIndices.length) return null

    const bucket = new Map()
    rows.forEach(r => {
      const tier = String(r?.[groupIdx] ?? '')
      if (!tier) return
      const cur = bucket.get(tier) || {}
      numericIndices.forEach(i => {
        const v = toNumber(r?.[i])
        if (v === null) return
        cur[i] = (cur[i] || 0) + v
      })
      bucket.set(tier, cur)
    })

    const categories = tiers
    const series = numericIndices.map(i => ({
      name: String(headers[i] ?? `列${i + 1}`),
      type: 'bar',
      stack: 'total',
      data: categories.map(t => bucket.get(t)?.[i] ?? 0)
    }))

    return buildChartOption({ chartType: 'bar', categories, series })
  }, [tiers, rows, numericIndices, groupIdx, headers])

  const tableData = useMemo(() => {
    return filteredRows.map((r, idx) => {
      const obj = { key: idx }
      headers.forEach((h, i) => {
        obj[`c${i}`] = r?.[i]
      })
      return obj
    })
  }, [filteredRows, headers])

  const columns = useMemo(() => {
    return headers.map((h, i) => ({
      title: String(h ?? `列${i + 1}`),
      dataIndex: `c${i}`,
      key: `c${i}`,
      render: (v) => formatCellValue(v)
    }))
  }, [headers])

  return (
    <Card
      title="收益结构分析"
      extra={
        <Space>
          <span>电价档位</span>
          <Select
            value={tierFilter}
            onChange={setTierFilter}
            options={[{ label: '全部', value: 'ALL' }, ...tiers.map(t => ({ label: t, value: t }))]}
            style={{ width: 180 }}
          />
        </Space>
      }
    >
      {showChart ? <BaseChart option={chart} height={360} /> : null}
      {!hideTable ? (
        <TableHoverGlowOutline>
          <Table
            style={{ marginTop: 16 }}
            className="viz-compact-table"
            dataSource={tableData}
            columns={columns}
            pagination={false}
            scroll={{ x: true }}
          />
        </TableHoverGlowOutline>
      ) : null}
    </Card>
  )
}

export default ProfitStructure
