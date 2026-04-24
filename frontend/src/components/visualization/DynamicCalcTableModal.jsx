import { Button, Modal, Table } from 'antd'
import { useMemo } from 'react'
import { formatCellValue } from '../../utils/format'

const toNumberLoose = (v) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = typeof v === 'string' ? v.trim().replaceAll(',', '') : String(v).trim()
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function DynamicCalcTableModal({ open, title, headerText, items, onCancel, onAcknowledge }) {
  const dataSource = useMemo(() => {
    const list = Array.isArray(items) ? items : []
    let totalSum = 0
    let totalFound = false
    let kwSum = 0
    let kwFound = false

    list.forEach((it) => {
      const t = toNumberLoose(it?.totalWan)
      if (t !== null) {
        totalFound = true
        totalSum += t
      }
      const k = toNumberLoose(it?.kwIndicatorYuanPerKw)
      if (k !== null) {
        kwFound = true
        kwSum += k
      }
    })

    const subtotal = {
      key: '__subtotal__',
      item: '小计',
      unit: '',
      qty: '',
      unitPriceWan: '',
      totalWan: totalFound ? totalSum : null,
      kwIndicatorYuanPerKw: kwFound ? kwSum : null
    }

    return [
      ...list.map((it, idx) => ({ key: `it-${idx}`, ...it })),
      subtotal
    ]
  }, [items])

  return (
    <Modal
      open={open}
      title={title || '灵动计算表'}
      width={980}
      onCancel={onCancel}
      footer={
        <Button type="primary" onClick={typeof onAcknowledge === 'function' ? onAcknowledge : onCancel}>
          已获悉
        </Button>
      }
      destroyOnHidden
    >
      {headerText ? <div style={{ textAlign: 'center', fontWeight: 600, marginBottom: 8 }}>{headerText}</div> : null}
      <Table
        className="viz-compact-table"
        dataSource={dataSource}
        pagination={false}
        bordered
        size="small"
        columns={[
          { title: '项目', dataIndex: 'item', key: 'item', width: 120, align: 'center' },
          { title: '单位', dataIndex: 'unit', key: 'unit', width: 80, align: 'center', render: (v) => (v ? String(v) : '') },
          {
            title: '数量',
            dataIndex: 'qty',
            key: 'qty',
            width: 80,
            align: 'center',
            render: (v) => (v === null || v === undefined ? '' : formatCellValue(v))
          },
          {
            title: '单价（万）',
            dataIndex: 'unitPriceWan',
            key: 'unitPriceWan',
            width: 120,
            align: 'center',
            render: (v) => (v === null || v === undefined ? '' : formatCellValue(v))
          },
          {
            title: '总价（万）',
            dataIndex: 'totalWan',
            key: 'totalWan',
            width: 120,
            align: 'center',
            render: (v, record) => {
              if (v === null || v === undefined || v === '') return ''
              const text = formatCellValue(v)
              return record?.item === '小计' ? <span style={{ fontWeight: 700 }}>{text}</span> : text
            }
          },
          {
            title: '单位千瓦指标（元/kW）',
            dataIndex: 'kwIndicatorYuanPerKw',
            key: 'kwIndicatorYuanPerKw',
            width: 160,
            align: 'center',
            render: (v, record) => {
              if (v === null || v === undefined || v === '') return ''
              const text = formatCellValue(v)
              return record?.item === '小计' ? <span style={{ fontWeight: 700 }}>{text}</span> : text
            }
          }
        ]}
      />
    </Modal>
  )
}

export default DynamicCalcTableModal
