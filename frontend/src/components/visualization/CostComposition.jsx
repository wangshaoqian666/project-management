import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Checkbox, Input, Space, Table, message } from 'antd'
import BaseChart, { buildChartOption } from '../charts/BaseChart'
import TableHoverGlowOutline from '../table/TableHoverGlowOutline'
import { formatCellValue } from '../../utils/format'
import { buildCostCompositionTableRows } from '../../utils/costCompositionTable.mjs'
import { getRegionCostKwAverages, saveCostCompositionRemarks } from '../../services/api'
import DynamicCalcTableModal from './DynamicCalcTableModal'
import { getProjectLocationRawFromHomeMetrics } from '../../utils/projectLocationGrouping'
import { isDeviationHigh as isDeviationHighBase } from '../../utils/costDeviation.mjs'

const normalizeRemarks = (remarks) => {
  if (!remarks || typeof remarks !== 'object') return {}
  const out = {}
  for (const [k, v] of Object.entries(remarks)) {
    const key = String(k ?? '').trim()
    if (!key) continue
    out[key] = v === null || v === undefined ? '' : String(v)
  }
  return out
}

const stableStringify = (obj) => {
  const entries = Object.entries(obj || {}).sort((a, b) => a[0].localeCompare(b[0]))
  return JSON.stringify(entries)
}

function CostComposition({
  projectId,
  projectName,
  versionId,
  costDetails,
  homeMetrics,
  costCompositionRemarks,
  showChart = true,
  hideTable = false
}) {
  const [remarksDraft, setRemarksDraft] = useState({})
  const [remarksSaved, setRemarksSaved] = useState({})
  const [editingItem, setEditingItem] = useState(null)
  const [editingValue, setEditingValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [dynamicMode, setDynamicMode] = useState(false)
  const [dynamicSelectedItems, setDynamicSelectedItems] = useState([])
  const [dynamicModalOpen, setDynamicModalOpen] = useState(false)
  const [regionAvgMap, setRegionAvgMap] = useState(null)
  const [deviationEnabled, setDeviationEnabled] = useState(false)
  const [hoverTip, setHoverTip] = useState(null)

  useEffect(() => {
    const normalized = normalizeRemarks(costCompositionRemarks)
    setRemarksDraft(normalized)
    setRemarksSaved(normalized)
    setEditingItem(null)
    setEditingValue('')
    setDynamicMode(false)
    setDynamicSelectedItems([])
    setDynamicModalOpen(false)
    setDeviationEnabled(false)
    setHoverTip(null)
  }, [costCompositionRemarks, projectId, versionId])

  const locationRaw = useMemo(() => getProjectLocationRawFromHomeMetrics(homeMetrics), [homeMetrics])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setRegionAvgMap(null)
      if (!locationRaw) return
      try {
        const resp = await getRegionCostKwAverages([locationRaw], 'geo')
        const region = resp?.data?.regions?.[0]
        const averages = region?.averages && typeof region.averages === 'object' ? region.averages : null
        if (!cancelled) setRegionAvgMap(averages)
      } catch {
        if (!cancelled) setRegionAvgMap(null)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [locationRaw])

  const tableRows = buildCostCompositionTableRows({
    costDetails: Array.isArray(costDetails) ? costDetails : [],
    homeMetrics: Array.isArray(homeMetrics) ? homeMetrics : [],
    remarkOverrides: remarksDraft
  })

  const pieData = tableRows
    .filter((r) => r?.rowType === 'item')
    .map((r) => ({ name: r.item, value: typeof r.totalWan === 'number' ? r.totalWan : 0 }))
    .filter((d) => d.value > 0)

  const option = buildChartOption({
    chartType: 'pie',
    data: pieData
  })

  const renderBlankable = (v) => {
    if (v === null || v === undefined || v === '') return ''
    return formatCellValue(v)
  }

  const isDeviationHigh = (value, avgValue) => isDeviationHighBase(value, avgValue, 0.15)

  const tipOffset = 12
  const tipViewportMargin = 8
  const tipMaxWidthEstimate = 360
  const hoverTimerRef = useRef(0)
  const hoverKeyRef = useRef('')
  const hoverPosRef = useRef({ x: 0, y: 0 })
  const hoverActiveRef = useRef(false)

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
    }
  }, [])

  const calcTipPos = (x, y) => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 0
    const h = typeof window !== 'undefined' ? window.innerHeight : 0
    const overflowRight = w ? x + tipOffset + tipMaxWidthEstimate > w - tipViewportMargin : false
    const align = overflowRight ? 'left' : 'right'
    const rawLeft = align === 'left' ? x - tipOffset : x + tipOffset
    const rawTop = y + tipOffset
    const leftMin = tipViewportMargin + (align === 'left' ? tipMaxWidthEstimate : 0)
    const leftMax = w ? w - tipViewportMargin : rawLeft
    const topMin = tipViewportMargin
    const topMax = h ? h - tipViewportMargin : rawTop
    const left = Math.min(Math.max(rawLeft, leftMin), leftMax)
    const top = Math.min(Math.max(rawTop, topMin), topMax)
    return { x: left, y: top, align }
  }

  const clearHoverTimer = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = 0
    }
  }

  const hideHoverTip = () => {
    setHoverTip(null)
  }

  const formatSignedPct = (n) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) return ''
    const s = n.toFixed(2)
    return n > 0 ? `+${s}%` : `${s}%`
  }

  const calcDeviationRate = (value, avgValue) => {
    if (value === null || value === undefined || value === '') return null
    if (avgValue === null || avgValue === undefined || avgValue === '') return null
    const v = typeof value === 'number' ? value : Number(value)
    const a = typeof avgValue === 'number' ? avgValue : Number(avgValue)
    if (!Number.isFinite(v) || !Number.isFinite(a)) return null
    if (a === 0) return null
    const r = ((v - a) / a) * 100
    if (!Number.isFinite(r)) return null
    return Math.round((r + Number.EPSILON) * 100) / 100
  }

  const buildDeviationTipLines = (value, avgValue) => {
    const v = typeof value === 'number' ? value : Number(value)
    const a = typeof avgValue === 'number' ? avgValue : Number(avgValue)
    if (!Number.isFinite(v) || !Number.isFinite(a) || a === 0) return null
    const diff = v - a
    const r = calcDeviationRate(v, a)
    if (r === null) return null

    const fmt = (n) => {
      if (typeof n === 'number' && Number.isFinite(n)) return Number.isInteger(n) ? String(n) : n.toFixed(2)
      return String(formatCellValue(n))
    }

    return [
      '项目值 - 地区均值 = 差值',
      `${fmt(v)} - ${fmt(a)} = ${fmt(diff)}`,
      '(差值 / 地区均值) * 100% = 偏差率',
      `(${fmt(diff)} / ${fmt(a)}) * 100% = ${formatSignedPct(r)}`,
      '|偏差率| > 15% → 高亮'
    ]
  }

  const getDeviationClassName = (value, avgValue, dev) => {
    if (!dev) return ''
    const v = typeof value === 'number' ? value : Number(value)
    const a = typeof avgValue === 'number' ? avgValue : Number(avgValue)
    if (!Number.isFinite(v) || !Number.isFinite(a)) return ''
    return v > a ? 'kw-dev-high-pos' : 'kw-dev-high-neg'
  }

  const attachDeviationTipHandlers = (value, avgValue, shouldTip) => {
    const onMouseEnter = (e) => {
      if (!shouldTip) return
      const lines = buildDeviationTipLines(value, avgValue)
      if (!lines) return
      hoverActiveRef.current = true
      hoverPosRef.current = { x: e.clientX, y: e.clientY }
      const key = `dev|${String(value)}|${String(avgValue)}`
      hoverKeyRef.current = key
      clearHoverTimer()
      hoverTimerRef.current = window.setTimeout(() => {
        if (!hoverActiveRef.current) return
        if (hoverKeyRef.current !== key) return
        const pos = calcTipPos(hoverPosRef.current.x, hoverPosRef.current.y)
        setHoverTip({ x: pos.x, y: pos.y, align: pos.align, lines })
      }, 500)
    }

    const onMouseMove = (e) => {
      if (!shouldTip) return
      hoverPosRef.current = { x: e.clientX, y: e.clientY }
      if (!hoverTip) return
      setHoverTip((prev) => {
        if (!prev) return prev
        const pos = calcTipPos(hoverPosRef.current.x, hoverPosRef.current.y)
        if (prev.x === pos.x && prev.y === pos.y && prev.align === pos.align) return prev
        return { ...prev, x: pos.x, y: pos.y, align: pos.align }
      })
    }

    const onMouseLeave = () => {
      if (!shouldTip) return
      hoverActiveRef.current = false
      clearHoverTimer()
      hideHoverTip()
    }

    return { onMouseEnter, onMouseMove, onMouseLeave }
  }

  const hasAnyDeviation = useMemo(() => {
    if (!deviationEnabled) return false
    const rows = Array.isArray(tableRows) ? tableRows : []
    for (const r of rows) {
      const itemKey = String(r?.item ?? '')
      if (!itemKey) continue
      const avgValue = regionAvgMap?.[itemKey]?.avg_value
      const value = r?.rowType === 'derived' ? r?.totalWan : r?.kwIndicatorYuanPerKw
      if (isDeviationHigh(value, avgValue)) return true
    }
    return false
  }, [deviationEnabled, isDeviationHigh, regionAvgMap, tableRows])

  const canSave = projectId !== null && projectId !== undefined && versionId !== null && versionId !== undefined && !saving
  const isDirty = useMemo(() => {
    return stableStringify(remarksDraft) !== stableStringify(remarksSaved)
  }, [remarksDraft, remarksSaved])

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      await saveCostCompositionRemarks(projectId, versionId, remarksDraft)
      setRemarksSaved(remarksDraft)
      message.success('备注已保存')
    } catch (e) {
      message.error('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const canDeviationAnalyze = !deviationEnabled && regionAvgMap !== null && !!locationRaw

  return (
    <Card
      title="成本构成分析"
      extra={
        hideTable ? null : (
        <Space>
          <Button
            onClick={() => {
              setDeviationEnabled(true)
              window.setTimeout(() => {
                const any =
                  document.querySelector('.cost-composition-table .kw-dev-high-pos') ||
                  document.querySelector('.cost-composition-table .kw-dev-high-neg')
                if (any) {
                  message.success('存在偏差超过15%的成本项')
                } else {
                  message.success('各项成本与同地区其他项目偏差度均小于15%！')
                }
              }, 0)
            }}
            disabled={!canDeviationAnalyze}
          >
            成本偏差分析
          </Button>
          {!dynamicMode ? (
            <Button
              onClick={() => {
                setDynamicMode(true)
                setDynamicSelectedItems([])
              }}
            >
              灵动计算表
            </Button>
          ) : (
            <>
              <Button
                type="primary"
                onClick={() => {
                  if (!dynamicSelectedItems.length) {
                    message.warning('请先勾选需要计算的项目')
                    return
                  }
                  setDynamicModalOpen(true)
                }}
              >
                确定
              </Button>
              <Button
                onClick={() => {
                  setDynamicMode(false)
                  setDynamicSelectedItems([])
                }}
              >
                取消
              </Button>
            </>
          )}
          <Button type="primary" onClick={handleSave} disabled={!canSave || !isDirty} loading={saving}>
            保存更改
          </Button>
        </Space>
        )
      }
    >
      {!hideTable ? (
        <>
          <DynamicCalcTableModal
            open={dynamicModalOpen}
            title="灵动计算表"
            headerText={
              projectName && versionId !== null && versionId !== undefined && versionId !== ''
                ? `${String(projectName)}V${String(versionId)}部分成本小计表`
                : projectName
                  ? `${String(projectName)}部分成本小计表`
                  : ''
            }
            items={dynamicSelectedItems}
            onCancel={() => setDynamicModalOpen(false)}
          />
          {hoverTip ? (
            <div
              className={`vdtt-tip ${hoverTip.align === 'left' ? 'vdtt-tip-left' : ''}`}
              style={{ left: hoverTip.x, top: hoverTip.y }}
            >
              {hoverTip.lines.map((line, i) => (
                <div key={i} className="vdtt-tip-line">
                  {line}
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
      {showChart ? <BaseChart option={option} height={1000} /> : null}
      {!hideTable ? (
        <TableHoverGlowOutline>
          <Table
            style={{ marginTop: 16 }}
            className="cost-composition-table viz-compact-table"
            dataSource={tableRows}
            pagination={false}
            bordered
            size="small"
            rowClassName={(record) => {
              if (record?.rowType === 'summary') return 'cost-composition-row-summary'
              if (record?.rowType === 'derived') return 'cost-composition-row-derived'
              return ''
            }}
            columns={[
              {
                title: '项目',
                dataIndex: 'item',
                key: 'item',
                width: 100,
                render: (v, record) => {
                  const isItem = record?.rowType === 'item'
                  return {
                    props: { style: isItem ? { background: '#ffef57', textAlign: 'center' } : { textAlign: 'center' } },
                    children: <span style={{ whiteSpace: 'pre-line', display: 'inline-block', width: '100%' }}>{v}</span>
                  }
                }
              },
              { title: '单位', dataIndex: 'unit', key: 'unit', width: 60, render: renderBlankable },
              { title: '数量', dataIndex: 'qty', key: 'qty', width: 60, render: renderBlankable },
              { title: '单价(万)', dataIndex: 'unitPriceWan', key: 'unitPriceWan', width: 110, render: renderBlankable },
              {
                title: '总价（万）',
                dataIndex: 'totalWan',
                key: 'totalWan',
                width: 110,
                render: (v, record) => {
                  if (v === null || v === undefined || v === '') return ''
                  const isBoldRow = record?.rowType === 'summary' || record?.rowType === 'derived'
                  const text = record?.rowType === 'derived' ? Number(v).toFixed(2) : formatCellValue(v)
                  const showCheckbox = dynamicMode && record?.rowType === 'item'
                  const checked = dynamicSelectedItems.some((it) => String(it?.item) === String(record?.item))
                  const content = isBoldRow ? <span style={{ fontWeight: 700 }}>{text}</span> : text
                  if (!showCheckbox) {
                    const avgValue = regionAvgMap?.[String(record?.item ?? '')]?.avg_value
                    const dev = deviationEnabled && record?.rowType === 'derived' && isDeviationHigh(v, avgValue)
                    const cls = getDeviationClassName(v, avgValue, dev)
                    if (!cls) return content
                    const handlers = attachDeviationTipHandlers(v, avgValue, dev)
                    return {
                      props: { className: cls },
                      children: (
                        <span style={{ display: 'inline-block', width: '100%' }} {...handlers}>
                          {content}
                        </span>
                      )
                    }
                  }
                  return (
                    <span style={{ display: 'grid', gridTemplateColumns: '18px 1fr', alignItems: 'center', width: '100%' }}>
                      <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                        <Checkbox
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked
                            setDynamicSelectedItems((prev) => {
                              const list = Array.isArray(prev) ? prev : []
                              const itemKey = String(record?.item ?? '')
                              const exists = list.some((it) => String(it?.item) === itemKey)
                              if (nextChecked) {
                                if (exists) return list
                                return [
                                  ...list,
                                  {
                                    item: record?.item ?? '',
                                    unit: record?.unit ?? '',
                                    qty: record?.qty ?? null,
                                    unitPriceWan: record?.unitPriceWan ?? null,
                                    totalWan: typeof record?.totalWan === 'number' ? record.totalWan : null,
                                    kwIndicatorYuanPerKw:
                                      typeof record?.kwIndicatorYuanPerKw === 'number' ? record.kwIndicatorYuanPerKw : null
                                  }
                                ]
                              }
                              if (!exists) return list
                              return list.filter((it) => String(it?.item) !== itemKey)
                            })
                          }}
                        />
                      </span>
                      <span style={{ textAlign: 'center' }}>{content}</span>
                    </span>
                  )
                }
              },
              {
                title: '单位千瓦指标（元/kW）',
                dataIndex: 'kwIndicatorYuanPerKw',
                key: 'kwIndicatorYuanPerKw',
                width: 110,
                render: (v, record) => {
                  const avgValue = regionAvgMap?.[String(record?.item ?? '')]?.avg_value
                  const dev = deviationEnabled && record?.rowType !== 'derived' && isDeviationHigh(v, avgValue)
                  const cls = getDeviationClassName(v, avgValue, dev)
                  if (!cls) return { props: { className: '' }, children: renderBlankable(v) }
                  const handlers = attachDeviationTipHandlers(v, avgValue, dev)
                  return {
                    props: { className: cls },
                    children: (
                      <span style={{ display: 'inline-block', width: '100%' }} {...handlers}>
                        {renderBlankable(v)}
                      </span>
                    )
                  }
                }
              },
              {
                title: '费用占比（%）',
                dataIndex: 'costPct',
                key: 'costPct',
                width: 110,
                render: (v, record) => {
                  if (record?.rowType === 'derived') return ''
                  if (v === null || v === undefined || v === '') return ''
                  return `${Number(v).toFixed(2)}%`
                }
              },
              {
                title: '备注',
                dataIndex: 'remark',
                key: 'remark',
                width: 160,
                render: (v, record) => {
                  if (record?.rowType !== 'item') return ''
                  const current = v === null || v === undefined ? '' : String(v)
                  if (editingItem === record.item) {
                    return (
                      <Input.TextArea
                        value={editingValue}
                        autoSize={{ minRows: 1, maxRows: 3 }}
                        onChange={(e) => {
                          const next = e.target.value
                          setEditingValue(next)
                          setRemarksDraft((prev) => ({ ...prev, [record.item]: next }))
                        }}
                        onBlur={() => setEditingItem(null)}
                      />
                    )
                  }
                  return (
                    <div
                      style={{ width: '100%', minHeight: 22, cursor: 'text' }}
                      onDoubleClick={() => {
                        setEditingItem(record.item)
                        setEditingValue(current)
                      }}
                    >
                      {current}
                    </div>
                  )
                }
              }
            ]}
            onHeaderRow={() => ({ style: { textAlign: 'center' } })}
          />
        </TableHoverGlowOutline>
      ) : null}
    </Card>
  )
}

export default CostComposition
