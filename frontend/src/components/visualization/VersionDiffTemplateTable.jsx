import { Button, Checkbox, Dropdown, Input, Space, message } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import TableHoverGlowOutline from '../table/TableHoverGlowOutline'
import { buildCostCompositionTableRows } from '../../utils/costCompositionTable.mjs'
import { formatCellValue } from '../../utils/format'
import { formatCurtailmentRateForCompare } from '../../utils/curtailmentRateFormat.mjs'
import { exportCompareTableXlsx, getRegionCostKwAverages, saveCostCompositionRemarks, saveResourceProjectRemark } from '../../services/api'
import { getProjectLocationRawFromHomeMetrics } from '../../utils/projectLocationGrouping'
import { filterBlockCols, filterBlockRows } from '../../utils/compareTableExportModel.mjs'
import { buildProfitHeaderIndexMap } from '../../utils/profitHeaderMapping.mjs'
import { buildMatrix, getSideTriState, setSideAll, toggleMatrixRowAll, toggleSideAll } from '../../utils/compareExportBatchToggle.mjs'
import { downloadAxiosBlobResponse, getAxiosErrorMessage } from '../../utils/downloadBlob.mjs'

const SINGLE_TABLE_WIDTH_SCALE = 0.5

const RESOURCE_ROWS = [
  { key: 'project_capacity', label: '项目容量', unit: '万千瓦' },
  { key: 'turbine_model', label: '机型', unit: '/' },
  { key: 'turbine_count', label: '风机台数', unit: '台' },
  { key: 'generation_hours', label: '发电小时数', unit: 'h' },
  { key: 'wind_speed', label: '风速', unit: 'm/s' },
  { key: 'curtailment_rate', label: '限电率', unit: '%' }
]

const normalizeHeader = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .toLowerCase()

const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const s = v.trim().replaceAll(',', '')
    if (!s) return null
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }
  return null
}

const findRawByCandidates = ({ items, candidates, fallbackKeywords }) => {
  const rows = Array.isArray(items) ? items : []
  const normalizedCandidates = (Array.isArray(candidates) ? candidates : [candidates])
    .map(normalizeHeader)
    .filter(Boolean)

  for (const c of normalizedCandidates) {
    const found = rows.find((it) => normalizeHeader(it?.header) === c)
    if (!found) continue
    return found?.value
  }

  const keywords = (Array.isArray(fallbackKeywords) ? fallbackKeywords : [fallbackKeywords])
    .map((k) => normalizeHeader(k))
    .filter(Boolean)
  if (!keywords.length) return null

  for (const r of rows) {
    const h = normalizeHeader(r?.header)
    if (!h) continue
    if (!keywords.every((k) => h.includes(k))) continue
    return r?.value
  }

  return null
}

const parseFirstNumberWithNote = (raw) => {
  if (raw === null || raw === undefined || raw === '') return { value: null, note: '' }
  if (typeof raw === 'number') return { value: Number.isFinite(raw) ? raw : null, note: '' }
  const s = typeof raw === 'string' ? raw.trim() : String(raw).trim()
  if (!s) return { value: null, note: '' }
  const m = s.match(/-?(?:\d+\.?\d*|\.\d+)/)
  if (!m) return { value: null, note: '' }
  const n = Number(m[0])
  const value = Number.isFinite(n) ? n : null
  const rest = s.replace(m[0], '').trim()
  const note = rest
    .replace(/^[\s,，:：;；/\\(（\[【]+/u, '')
    .replace(/[\s,，:：;；/\\)）\]】]+$/u, '')
    .trim()
  return { value, note }
}

const toNumberLoose = (v) => {
  const n = toNumber(v)
  if (n !== null) return n
  return parseFirstNumberWithNote(v).value
}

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

const scaleColWidths = (widths, scale) => {
  const ws = Array.isArray(widths) ? widths.map((w) => (typeof w === 'number' && Number.isFinite(w) ? w : 0)) : []
  const s = typeof scale === 'number' && Number.isFinite(scale) ? scale : 1
  const total = ws.reduce((sum, w) => sum + w, 0)
  if (!ws.length) return []
  if (total <= 0) return ws.map(() => 0)

  const raw = ws.map((w) => w * s)
  const base = raw.map((v) => Math.floor(v))
  const targetSum = Math.max(0, Math.round(total * s))
  const baseSum = base.reduce((sum, v) => sum + v, 0)
  let rem = targetSum - baseSum
  if (rem <= 0) return base

  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)

  const out = base.slice()
  for (let k = 0; k < rem; k += 1) {
    out[order[k % order.length].i] += 1
  }
  return out
}

const normalizePercentValue = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null
  const hasPct = typeof raw === 'string' && raw.includes('%')
  const n = toNumberLoose(raw)
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  if (hasPct) return n
  if (n >= 0 && n <= 1) return n * 100
  return n
}

const pickByCandidates = ({ items, candidates, mode, fallbackKeywords }) => {
  const rows = Array.isArray(items) ? items : []
  const normalizedCandidates = (Array.isArray(candidates) ? candidates : [candidates])
    .map(normalizeHeader)
    .filter(Boolean)

  for (const c of normalizedCandidates) {
    const found = rows.find((it) => normalizeHeader(it?.header) === c)
    if (!found) continue
    const raw = found?.value
    if (mode === 'number') {
      const n = toNumber(raw)
      if (n !== null) return n
      continue
    }
    const s = raw === null || raw === undefined ? '' : String(raw)
    if (s.trim()) return s
  }

  const keywords = (Array.isArray(fallbackKeywords) ? fallbackKeywords : [fallbackKeywords])
    .map((k) => normalizeHeader(k))
    .filter(Boolean)
  if (!keywords.length) return null

  for (const r of rows) {
    const h = normalizeHeader(r?.header)
    if (!h) continue
    if (!keywords.every((k) => h.includes(k))) continue
    const raw = r?.value
    if (mode === 'number') {
      const n = toNumber(raw)
      if (n !== null) return n
      continue
    }
    const s = raw === null || raw === undefined ? '' : String(raw)
    if (s.trim()) return s
  }

  return null
}

const RESOURCE_PICKERS = {
  project_capacity: {
    mode: 'number',
    candidates: ['项目容量（万千瓦）', '项目容量(万千瓦)', '项目容量'],
    fallbackKeywords: ['项目', '容量']
  },
  turbine_model: {
    mode: 'text',
    candidates: ['机型', '风机机型'],
    fallbackKeywords: ['机型']
  },
  turbine_count: {
    mode: 'number',
    candidates: ['风机台数', '风机数量'],
    fallbackKeywords: ['风机', '台数']
  },
  generation_hours: {
    mode: 'number',
    candidates: ['发电小时数（h）', '发电小时数(h)', '发电小时数'],
    fallbackKeywords: ['发电', '小时']
  },
  wind_speed: {
    mode: 'number',
    candidates: ['风速（m/s）', '风速(m/s)', '风速'],
    fallbackKeywords: ['风速']
  },
  curtailment_rate: {
    mode: 'number',
    candidates: ['限电率（%）', '限电率(%)', '限电率%', '限电率'],
    fallbackKeywords: ['限电', '率']
  }
}

const COST_ROWS = [
  { key: 'land', label: '征租地费及征租地相关费', unit: '项' },
  { key: 'early', label: '手续费办理费+前期营销费', unit: '项' },
  { key: 'turbine', label: '风机', unit: '万千瓦' },
  { key: 'tower', label: '塔筒', unit: '项' },
  { key: 'foundation_pile', label: '锚栓', unit: '项' },
  { key: 'box', label: '箱变', unit: '个' },
  { key: 'traction', label: '牵引费', unit: '项' },
  { key: 'foundation', label: '风机基础', unit: '个' },
  { key: 'hoist', label: '吊装', unit: '台' },
  { key: 'new_road', label: '新建道路', unit: 'km' },
  { key: 'renovate_road', label: '改造道路', unit: 'km' },
  { key: 'platform', label: '平台', unit: '个' },
  { key: 'water', label: '水保', unit: '项' },
  { key: 'collector', label: '集电线路', unit: '项' },
  { key: 'booster', label: '升压站', unit: '站' },
  { key: 'design', label: '设计费', unit: '项' },
  { key: 'manage', label: '管理费', unit: '项' },
  { key: 'supervise', label: '监理费', unit: '项' },
  { key: 'out_line', label: '外送线路', unit: 'km' },
  { key: 'cleanup', label: '清障', unit: '项' },
  { key: 'contingency', label: '不可预见费', unit: '项' },
  { key: 'hub_apportion', label: '汇集站分摊费', unit: '项' },
  { key: 'outline_apportion', label: '外线分摊费', unit: '项' },
  { key: 'resource_fee', label: '资源费', unit: '项' },
  { key: 'total', label: '合计', unit: '' },
  { key: 'unit_kw_cost', label: '单位千瓦造价（元/kW）', unit: '' },
  { key: 'unit_kw_cost_wo_turbine', label: '去除风机、塔筒单位千瓦造价（元/kW）', unit: '' }
]

const COST_KEY_TO_ITEM = {
  land: '征租地费及征租地相关费',
  early: '手续办理费用+前期营销费',
  turbine: '风机',
  tower: '塔筒',
  foundation_pile: '锚栓',
  box: '箱变',
  traction: '牵引费',
  foundation: '风机基础',
  hoist: '吊装',
  new_road: '新建道路',
  renovate_road: '改造道路',
  platform: '平台',
  water: '水保',
  collector: '集电线路',
  booster: '升压站',
  design: '设计费',
  manage: '管理费',
  supervise: '监理费',
  out_line: '外送线路',
  cleanup: '清障',
  resource_fee: '资源费',
  contingency: '不可预见费',
  hub_apportion: '汇集站分摊费',
  outline_apportion: '外线分摊费',
  total: '合计',
  unit_kw_cost: '单位千瓦造价（元/kW）',
  unit_kw_cost_wo_turbine: '去除风机、塔筒单位千瓦造价（元/kW）'
}

const PROFIT_ROWS = [
  { key: 'lcoe', label: '度电成本', unit: '元/kWh' },
  { key: 'irr_total', label: '全投资后收益率', unit: '%' },
  { key: 'irr_equity', label: '资本金收益率', unit: '%' },
  { key: 'p7_price', label: '7%反算售价', unit: '万元' },
  { key: 'p7_profit', label: '7%销售利润', unit: '万元' },
  { key: 'p7_unit_price', label: '7%反算销售单价', unit: '元/kW' },
  { key: 'p6_price', label: '6%反算售价', unit: '万元' },
  { key: 'p6_profit', label: '6%销售利润', unit: '万元' },
  { key: 'p6_unit_price', label: '6%反算销售单价', unit: '元/kW' },
  { key: 'p55_price', label: '5.5%反算售价', unit: '万元' },
  { key: 'p55_profit', label: '5.5%销售利润', unit: '万元' },
  { key: 'p55_unit_price', label: '5.5%反算销售单价', unit: '元/kW' },
  { key: 'p5_price', label: '5%反算售价', unit: '万元' },
  { key: 'p5_profit', label: '5%销售利润', unit: '万元' },
  { key: 'p5_unit_price', label: '5%反算销售单价', unit: '元/kW' }
]

const isPriceHeader = (h) => {
  const s = String(h ?? '')
  if (!s) return false
  if (s.includes('电价')) return true
  if (s.includes('元/kWh')) return true
  return false
}

const findHeaderIndex = ({ headers, candidates, fallbackKeywords }) => {
  const hs = Array.isArray(headers) ? headers : []
  const normalizedCandidates = (Array.isArray(candidates) ? candidates : [candidates])
    .map(normalizeHeader)
    .filter(Boolean)
  for (const c of normalizedCandidates) {
    const idx = hs.findIndex((h) => normalizeHeader(h) === c)
    if (idx >= 0) return idx
  }

  const keywords = (Array.isArray(fallbackKeywords) ? fallbackKeywords : [fallbackKeywords])
    .map((k) => normalizeHeader(k))
    .filter(Boolean)
  if (!keywords.length) return -1
  for (let i = 0; i < hs.length; i += 1) {
    const h = normalizeHeader(hs[i])
    if (!h) continue
    if (keywords.every((k) => h.includes(k))) return i
  }
  return -1
}

const findNextSalesProfitIndex = ({ headers, startIdx }) => {
  const hs = Array.isArray(headers) ? headers : []
  const from = typeof startIdx === 'number' && startIdx >= 0 ? startIdx + 1 : 0
  for (let i = from; i < hs.length; i += 1) {
    const h = normalizeHeader(hs[i])
    if (!h) continue
    if (h.includes('销售利润')) return i
  }
  return -1
}

const buildProfitInfo = (versionRow) => {
  const headers = Array.isArray(versionRow?.profit_details?.headers) ? versionRow.profit_details.headers : []
  const rows = Array.isArray(versionRow?.profit_details?.rows) ? versionRow.profit_details.rows : []
  const groupIdxRaw = headers.findIndex((h) => String(h ?? '').includes('电价'))
  const groupIdx = groupIdxRaw >= 0 ? groupIdxRaw : 0

  const tierMap = new Map()
  for (const r of rows) {
    const tierRaw = Array.isArray(r) ? r[groupIdx] : null
    const tierNum = toNumberLoose(tierRaw)
    const tierKey = tierNum !== null ? tierNum.toFixed(2) : String(tierRaw ?? '').trim()
    if (!tierKey) continue
    if (!tierMap.has(tierKey)) tierMap.set(tierKey, r)
  }

  return {
    headers,
    groupIdx,
    tierKeys: Array.from(tierMap.keys()),
    tierMap,
    idx: buildProfitHeaderIndexMap(headers)
  }
}

const sortTierKeys = (keys) => {
  const list = Array.isArray(keys) ? keys.slice() : []
  list.sort((a, b) => {
    const na = toNumberLoose(a)
    const nb = toNumberLoose(b)
    if (na !== null && nb !== null) return na - nb
    if (na !== null) return -1
    if (nb !== null) return 1
    return String(a).localeCompare(String(b), 'zh-CN')
  })
  return list
}

const formatPriceHeader = (tierKey) => {
  const s = String(tierKey ?? '').trim()
  if (!s) return ''
  const n = toNumberLoose(s)
  if (n !== null) return `电价${n.toFixed(2)}元/kWh`
  if (s.includes('电价')) return s
  return `电价${s}`
}

function InlineRemarkCell({ value, canEdit, placeholder, onSave }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!editing) return
    const t = window.setTimeout(() => {
      try {
        ref.current?.focus?.()
      } catch {}
    }, 0)
    return () => window.clearTimeout(t)
  }, [editing])

  const start = () => {
    if (!canEdit) return
    setDraft(typeof value === 'string' ? value : String(value ?? ''))
    setEditing(true)
  }

  const cancel = () => {
    setEditing(false)
    setDraft('')
  }

  const commit = async (nextText) => {
    if (!editing) return
    if (saving) return
    const text = typeof nextText === 'string' ? nextText : draft
    setSaving(true)
    try {
      await onSave(text)
      setEditing(false)
      setDraft('')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <Input.TextArea
        ref={ref}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        autoSize={{ minRows: 1, maxRows: 4 }}
        disabled={saving}
        onBlur={(e) => commit(e?.target?.value)}
        onKeyDown={(e) => {
          if (e?.nativeEvent?.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            cancel()
            return
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            commit(e?.currentTarget?.value)
          }
        }}
      />
    )
  }

  const text = typeof value === 'string' ? value : String(value ?? '')
  const show = text ? text : canEdit ? placeholder : ''
  const isPlaceholder = !text && !!canEdit
  return (
    <div
      onDoubleClick={start}
      style={{
        minHeight: 22,
        width: '100%',
        cursor: canEdit ? 'text' : 'default',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        color: isPlaceholder ? '#8c8c8c' : undefined,
        fontStyle: isPlaceholder ? 'italic' : 'normal'
      }}
      className={!text ? 'vdtt-empty' : undefined}
    >
      {show}
    </div>
  )
}

function VersionDiffTemplateTable({
  rows,
  projectId,
  mode = 'versions',
  baseVersion,
  targetVersion,
  deviationEnabled = false,
  dynamicMode = false,
  lockSide = null,
  onLockSideChange,
  selectedItems = [],
  onSelectedItemsChange,
  exportSlotId = null
}) {
  const isSingleMode = mode === 'single'

  const rcColWidths = useMemo(() => {
    if (isSingleMode) {
      const left = [36, 220, 70]
      const total = 96 * 12
      const base = Math.floor(total / 4)
      const rem = total - base * 4
      const data = Array.from({ length: 4 }, (_, i) => base + (i < rem ? 1 : 0))
      return [...left, ...scaleColWidths(data, SINGLE_TABLE_WIDTH_SCALE)]
    }
    return [36, 220, 70, ...Array.from({ length: 12 }, () => 96)]
  }, [isSingleMode])

  const rcDataWidth = useMemo(() => {
    return rcColWidths.slice(3).reduce((sum, w) => sum + w, 0)
  }, [rcColWidths])

  const baseRow = useMemo(
    () => (Array.isArray(rows) ? rows.find(r => r?.version === baseVersion) : null) || null,
    [rows, baseVersion]
  )
  const targetRow = useMemo(
    () => (isSingleMode ? null : (Array.isArray(rows) ? rows.find(r => r?.version === targetVersion) : null) || null),
    [isSingleMode, rows, targetVersion]
  )

  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  const canEditByRole = user?.role !== 'viewer'

  const [projectRemark, setProjectRemark] = useState({ base: '', target: '' })

  useEffect(() => {
    const baseText = typeof baseRow?.resource_project_remark === 'string' ? baseRow.resource_project_remark : ''
    const targetText = typeof targetRow?.resource_project_remark === 'string' ? targetRow.resource_project_remark : ''
    setProjectRemark({ base: baseText, target: targetText })
  }, [baseRow, targetRow])

  const [costRemarksDraft, setCostRemarksDraft] = useState({})
  const [costRemarksSaved, setCostRemarksSaved] = useState({})
  const [costRemarksSaving, setCostRemarksSaving] = useState(false)

  useEffect(() => {
    if (!isSingleMode) return
    const normalized = normalizeRemarks(baseRow?.cost_composition_remarks)
    setCostRemarksDraft(normalized)
    setCostRemarksSaved(normalized)
    setCostRemarksSaving(false)
  }, [isSingleMode, baseRow, projectId, baseVersion])

  const [regionAvgMap, setRegionAvgMap] = useState(null)

  const [exportSlotEl, setExportSlotEl] = useState(null)
  useEffect(() => {
    if (isSingleMode) {
      setExportSlotEl((prev) => (prev === null ? prev : null))
      return
    }
    if (!exportSlotId) {
      setExportSlotEl((prev) => (prev === null ? prev : null))
      return
    }
    const el = document.getElementById(exportSlotId)
    setExportSlotEl((prev) => (prev === el ? prev : el))
  }, [exportSlotId, dynamicMode, isSingleMode])

  const locationRaw = useMemo(() => {
    const baseRaw = getProjectLocationRawFromHomeMetrics(baseRow?.home_metrics)
    if (baseRaw) return baseRaw
    return getProjectLocationRawFromHomeMetrics(targetRow?.home_metrics)
  }, [baseRow, targetRow])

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

  const baseCostMap = useMemo(() => {
    if (!baseRow) return null
    const costDetails = Array.isArray(baseRow?.cost_details) ? baseRow.cost_details : []
    const homeMetrics = Array.isArray(baseRow?.home_metrics) ? baseRow.home_metrics : []
    const built = buildCostCompositionTableRows({
      costDetails,
      homeMetrics,
      remarkOverrides: isSingleMode ? costRemarksDraft : undefined
    })
    return new Map((Array.isArray(built) ? built : []).map((r) => [String(r?.item ?? ''), r]))
  }, [baseRow, costRemarksDraft, isSingleMode])

  const targetCostMap = useMemo(() => {
    if (!targetRow) return null
    const costDetails = Array.isArray(targetRow?.cost_details) ? targetRow.cost_details : []
    const homeMetrics = Array.isArray(targetRow?.home_metrics) ? targetRow.home_metrics : []
    const built = buildCostCompositionTableRows({ costDetails, homeMetrics })
    return new Map((Array.isArray(built) ? built : []).map((r) => [String(r?.item ?? ''), r]))
  }, [targetRow])

  const baseProfitInfo = useMemo(() => buildProfitInfo(baseRow), [baseRow])
  const targetProfitInfo = useMemo(() => buildProfitInfo(targetRow), [targetRow])

  const showP5ProfitRows = useMemo(() => {
    const baseIdx = baseProfitInfo?.idx
    const targetIdx = targetProfitInfo?.idx
    return (
      (baseIdx?.p5_price ?? -1) >= 0 ||
      (baseIdx?.p5_profit ?? -1) >= 0 ||
      (baseIdx?.p5_unit_price ?? -1) >= 0 ||
      (targetIdx?.p5_price ?? -1) >= 0 ||
      (targetIdx?.p5_profit ?? -1) >= 0 ||
      (targetIdx?.p5_unit_price ?? -1) >= 0
    )
  }, [baseProfitInfo, targetProfitInfo])

  const profitRowsToRender = useMemo(() => {
    if (showP5ProfitRows) return PROFIT_ROWS
    return PROFIT_ROWS.filter((r) => !String(r?.key ?? '').startsWith('p5_'))
  }, [showP5ProfitRows])

  const tierKeys = useMemo(() => {
    const set = new Set()
    baseProfitInfo.tierKeys.forEach((k) => set.add(k))
    targetProfitInfo.tierKeys.forEach((k) => set.add(k))
    const sorted = sortTierKeys(Array.from(set))
    return sorted.length ? sorted : ['0.32', '0.33', '0.34', '0.35']
  }, [baseProfitInfo.tierKeys, targetProfitInfo.tierKeys])

  const priceHeaders = useMemo(() => {
    return tierKeys.map(formatPriceHeader)
  }, [tierKeys])

  const profitColWidths = useMemo(() => {
    const n = isSingleMode ? priceHeaders.length : priceHeaders.length * 3
    if (!n) return []
    const base = Math.floor(rcDataWidth / n)
    const rem = rcDataWidth - base * n
    return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0))
  }, [isSingleMode, priceHeaders.length, rcDataWidth])

  const singleLabel = baseVersion ? `V${baseVersion}` : 'V'
  const baseLabel = baseVersion ? `V${baseVersion}(基准)` : 'V（基准）'
  const targetLabel = targetVersion ? `V${targetVersion}(对比)` : 'V（对比）'
  const changeGroupTitle =
    baseVersion && targetVersion
      ? `V${targetVersion}较V${baseVersion}变化率(%)`
      : 'V（对比）较V（基准）变化率(%)'

  const tipOffset = 12
  const tipViewportMargin = 8
  const tipMaxWidthEstimate = 360

  const hoverTimerRef = useRef(0)
  const hoverKeyRef = useRef('')
  const hoverPosRef = useRef({ x: 0, y: 0 })
  const hoverActiveRef = useRef(false)
  const [hoverTip, setHoverTip] = useState(null)

  const clearHoverTimer = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = 0
    }
  }

  const hideHoverTip = () => {
    setHoverTip(null)
  }

  useEffect(() => {
    return () => {
      clearHoverTimer()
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

  const renderEmpty = () => <span className="vdtt-empty">-</span>

  const renderValueCell = (v) => {
    if (v === null || v === undefined || v === '') return renderEmpty()
    return formatCellValue(v)
  }

  const isDeviationHigh = (value, avgValue) => {
    if (!deviationEnabled) return false
    if (value === null || value === undefined || value === '') return false
    if (avgValue === null || avgValue === undefined || avgValue === '') return false
    const v = typeof value === 'number' ? value : Number(value)
    const a = typeof avgValue === 'number' ? avgValue : Number(avgValue)
    if (!Number.isFinite(v) || !Number.isFinite(a)) return false
    if (a === 0) return false
    return Math.abs((v - a) / a) > 0.15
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
    const onEnter = (e) => {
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

    const onMove = (e) => {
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

    const onLeave = () => {
      if (!shouldTip) return
      hoverActiveRef.current = false
      clearHoverTimer()
      hideHoverTip()
    }

    return { onMouseEnter: onEnter, onMouseMove: onMove, onMouseLeave: onLeave }
  }

  const selectedSet = useMemo(() => new Set((Array.isArray(selectedItems) ? selectedItems : []).map(String)), [selectedItems])

  const updateSelected = (itemKey, nextChecked, nextLockSide) => {
    const key = String(itemKey ?? '')
    if (!key) return
    const list = Array.isArray(selectedItems) ? selectedItems.slice() : []
    const exists = list.some((it) => String(it) === key)
    const nextList = nextChecked ? (exists ? list : [...list, key]) : exists ? list.filter((it) => String(it) !== key) : list
    if (typeof onSelectedItemsChange === 'function') onSelectedItemsChange(nextList)
    if (nextLockSide && typeof onLockSideChange === 'function') onLockSideChange(nextLockSide)
    if (!nextList.length && typeof onLockSideChange === 'function') onLockSideChange(null)
  }

  const renderDynamicCell = ({ itemKey, record, side, show }) => {
    const isItem = record?.rowType === 'item'
    if (!dynamicMode || !isItem || !show) return null
    const isLocked = lockSide && lockSide !== side
    const checked = selectedSet.has(String(itemKey ?? ''))
    return (
      <Checkbox
        checked={checked}
        disabled={isLocked}
        onChange={(e) => updateSelected(itemKey, e.target.checked, lockSide || side)}
      />
    )
  }

  const calcRate = (base, target) => {
    if (base === null || base === undefined || base === '') return null
    if (target === null || target === undefined || target === '') return null
    if (typeof base !== 'number' || typeof target !== 'number') return null
    if (!Number.isFinite(base) || !Number.isFinite(target)) return null
    if (base === 0) return target === 0 ? 0 : null
    const r = ((target - base) / base) * 100
    if (!Number.isFinite(r)) return null
    return Math.round((r + Number.EPSILON) * 100) / 100
  }

  const [exportMode, setExportMode] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [resourceSel, setResourceSel] = useState({})
  const [costSel, setCostSel] = useState({})
  const [profitTierSel, setProfitTierSel] = useState({})

  const initExportSelection = () => {
    setResourceSel(() => {
      const out = {}
      RESOURCE_ROWS.forEach((r) => {
        out[String(r.key)] = { base: true, target: true }
      })
      return out
    })
    setCostSel(() => {
      const out = {}
      COST_ROWS.forEach((r) => {
        out[String(r.key)] = { base: true, target: true }
      })
      return out
    })
    setProfitTierSel(() => {
      const out = {}
      tierKeys.forEach((k) => {
        out[String(k)] = { base: true, target: true }
      })
      return out
    })
  }

  const clearExportSelection = () => {
    setResourceSel(() => buildMatrix({ rowKeys: RESOURCE_ROWS.map((r) => r.key), colKeys: ['base', 'target'], value: false }))
    setCostSel(() => buildMatrix({ rowKeys: COST_ROWS.map((r) => r.key), colKeys: ['base', 'target'], value: false }))
    setProfitTierSel(() => buildMatrix({ rowKeys: tierKeys, colKeys: ['base', 'target'], value: false }))
  }

  const updateRowSel = (setter, rowKey, groupKey, checked) => {
    setter((prev) => {
      const key = String(rowKey ?? '')
      const next = { ...(prev || {}) }
      const cur = next[key] && typeof next[key] === 'object' ? { ...next[key] } : { base: true, target: true }
      cur[groupKey] = !!checked
      if (groupKey !== 'base' && groupKey !== 'target') return prev
      next[key] = cur
      return next
    })
  }

  const toggleCategorySideAll = (catKey, sideKey) => {
    const cat = String(catKey ?? '')
    const side = String(sideKey ?? '')
    if (exportMode !== 'custom') return

    if (cat === 'resource') {
      setResourceSel((prev) => toggleSideAll({ prevSel: prev, keys: RESOURCE_ROWS.map((r) => r.key), side, defaultValue: true }))
      return
    }
    if (cat === 'cost') {
      setCostSel((prev) => toggleSideAll({ prevSel: prev, keys: COST_ROWS.map((r) => r.key), side, defaultValue: true }))
      return
    }
    if (cat === 'profit') {
      setProfitTierSel((prev) => toggleSideAll({ prevSel: prev, keys: tierKeys, side, defaultValue: true }))
    }
  }

  const exportMenus = useMemo(() => {
    return [
      { key: 'all', label: '全部导出' },
      { key: 'custom', label: '自定义导出' }
    ]
  }, [])

  const makeCell = (v) => ({ v: v === undefined ? null : v })

  const calcRateText = (base, target) => {
    if (base === null || base === undefined || base === '') return '-'
    if (target === null || target === undefined || target === '') return '-'
    if (typeof base !== 'number' || typeof target !== 'number') return '-'
    if (!Number.isFinite(base) || !Number.isFinite(target)) return '-'
    if (base === 0) return target === 0 ? '0.00%' : '-'
    const r = ((target - base) / base) * 100
    if (!Number.isFinite(r)) return '-'
    const rounded = Math.round((r + Number.EPSILON) * 100) / 100
    return `${rounded.toFixed(2)}%`
  }

  const blankCellRange = (rowsArr, r, cStart, cEnd) => {
    for (let c = cStart; c <= cEnd; c += 1) {
      if (!rowsArr[r - 1] || !rowsArr[r - 1][c - 1]) continue
      rowsArr[r - 1][c - 1] = makeCell(null)
    }
  }

  const buildResourceBlock = (mode) => {
    const colCount = 11
    const totalRows = RESOURCE_ROWS.length + 2
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('资源对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })

    rowsArr[0][1] = makeCell('类别')
    merges.push({ r1: 1, c1: 2, r2: 1, c2: 3 })

    rowsArr[0][3] = makeCell(baseLabel)
    merges.push({ r1: 1, c1: 4, r2: 1, c2: 7 })
    rowsArr[0][7] = makeCell(targetLabel)
    merges.push({ r1: 1, c1: 8, r2: 1, c2: 11 })

    rowsArr[1][1] = makeCell('项目')
    rowsArr[1][2] = makeCell('单位')

    rowsArr[1][3] = makeCell(projectRemark.base || '')
    merges.push({ r1: 2, c1: 4, r2: 2, c2: 7 })
    rowsArr[1][7] = makeCell(projectRemark.target || '')
    merges.push({ r1: 2, c1: 8, r2: 2, c2: 11 })

    RESOURCE_ROWS.forEach((r, idx) => {
      const rowNo = 3 + idx
      const isWindSpeed = r.key === 'wind_speed'
      const label = (() => {
        if (!isWindSpeed) return r.label
        const picker = RESOURCE_PICKERS.wind_speed
        const baseRaw = findRawByCandidates({
          items: baseRow?.home_metrics,
          candidates: picker.candidates,
          fallbackKeywords: picker.fallbackKeywords
        })
        const targetRaw = findRawByCandidates({
          items: targetRow?.home_metrics,
          candidates: picker.candidates,
          fallbackKeywords: picker.fallbackKeywords
        })
        const baseNote = parseFirstNumberWithNote(baseRaw).note
        const targetNote = parseFirstNumberWithNote(targetRaw).note
        const note =
          baseNote && targetNote && baseNote !== targetNote ? `${baseNote}/${targetNote}` : baseNote || targetNote
        return note ? `${r.label}（${note}）` : r.label
      })()

      rowsArr[rowNo - 1][1] = makeCell(label)
      rowsArr[rowNo - 1][2] = makeCell(r.unit)

      const picker = RESOURCE_PICKERS[r.key]
      const isCurtailmentRate = r.key === 'curtailment_rate'
      const baseVal = (() => {
        if (!picker) return null
        if (isWindSpeed) {
          const raw = findRawByCandidates({
            items: baseRow?.home_metrics,
            candidates: picker.candidates,
            fallbackKeywords: picker.fallbackKeywords
          })
          return parseFirstNumberWithNote(raw).value
        }
        if (isCurtailmentRate) {
          const raw = findRawByCandidates({
            items: baseRow?.home_metrics,
            candidates: picker.candidates,
            fallbackKeywords: picker.fallbackKeywords
          })
          return formatCurtailmentRateForCompare(raw)
        }
        return pickByCandidates({
          items: baseRow?.home_metrics,
          candidates: picker.candidates,
          mode: picker.mode === 'number' ? 'number' : 'text',
          fallbackKeywords: picker.fallbackKeywords
        })
      })()
      const targetVal = (() => {
        if (!picker) return null
        if (isWindSpeed) {
          const raw = findRawByCandidates({
            items: targetRow?.home_metrics,
            candidates: picker.candidates,
            fallbackKeywords: picker.fallbackKeywords
          })
          return parseFirstNumberWithNote(raw).value
        }
        if (isCurtailmentRate) {
          const raw = findRawByCandidates({
            items: targetRow?.home_metrics,
            candidates: picker.candidates,
            fallbackKeywords: picker.fallbackKeywords
          })
          return formatCurtailmentRateForCompare(raw)
        }
        return pickByCandidates({
          items: targetRow?.home_metrics,
          candidates: picker.candidates,
          mode: picker.mode === 'number' ? 'number' : 'text',
          fallbackKeywords: picker.fallbackKeywords
        })
      })()

      rowsArr[rowNo - 1][3] = makeCell(formatCellValue(baseVal))
      merges.push({ r1: rowNo, c1: 4, r2: rowNo, c2: 7 })
      rowsArr[rowNo - 1][7] = makeCell(formatCellValue(targetVal))
      merges.push({ r1: rowNo, c1: 8, r2: rowNo, c2: 11 })

      if (mode !== 'custom') return
      const sel = resourceSel?.[String(r.key)] || { base: true, target: true }
      if (!sel.base) blankCellRange(rowsArr, rowNo, 4, 7)
      if (!sel.target) blankCellRange(rowsArr, rowNo, 8, 11)
    })

    let out = { title: '资源对比', startRowGap: 0, colCount, rows: rowsArr, merges, colWidths: rcColWidths.slice(0, colCount) }
    if (mode === 'custom') {
      const baseActive = RESOURCE_ROWS.some((r) => (resourceSel?.[String(r.key)]?.base ?? true) === true)
      const targetActive = RESOURCE_ROWS.some((r) => (resourceSel?.[String(r.key)]?.target ?? true) === true)
      const keepCols = new Array(colCount).fill(true)
      if (!baseActive) for (let i = 4; i <= 7; i += 1) keepCols[i - 1] = false
      if (!targetActive) for (let i = 8; i <= 11; i += 1) keepCols[i - 1] = false
      out = filterBlockCols(out, keepCols)

      const keepRows = new Array(totalRows).fill(true)
      RESOURCE_ROWS.forEach((r, idx) => {
        const sel = resourceSel?.[String(r.key)] || { base: true, target: true }
        const any = (baseActive && sel.base) || (targetActive && sel.target)
        keepRows[2 + idx] = any
      })
      out = filterBlockRows(out, keepRows)
    }
    return out
  }

  const buildCostBlock = (mode) => {
    const colCount = 11
    const totalRows = COST_ROWS.length + 2
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('成本对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })

    rowsArr[0][1] = makeCell('项目')
    merges.push({ r1: 1, c1: 2, r2: 2, c2: 2 })
    rowsArr[0][2] = makeCell('单位')
    merges.push({ r1: 1, c1: 3, r2: 2, c2: 3 })

    rowsArr[0][3] = makeCell(baseLabel)
    merges.push({ r1: 1, c1: 4, r2: 1, c2: 7 })
    rowsArr[0][7] = makeCell(targetLabel)
    merges.push({ r1: 1, c1: 8, r2: 1, c2: 11 })

    ;['数量', '单价(万)', '总价(万)', '单位千瓦指标(元/kW)'].forEach((h, i) => {
      rowsArr[1][3 + i] = makeCell(h)
      rowsArr[1][7 + i] = makeCell(h)
    })

    COST_ROWS.forEach((r, idx) => {
      const rowNo = 3 + idx
      rowsArr[rowNo - 1][1] = makeCell(r.label)
      rowsArr[rowNo - 1][2] = makeCell(r.unit)

      const item = COST_KEY_TO_ITEM[r.key] || ''
      const b = item && baseCostMap ? baseCostMap.get(item) : null
      const t = item && targetCostMap ? targetCostMap.get(item) : null
      const isTotal = r.key === 'total'
      const isDerived = r.key === 'unit_kw_cost' || r.key === 'unit_kw_cost_wo_turbine'

      const baseQty = !isTotal && !isDerived ? b?.qty ?? null : null
      const baseUnitPrice = !isTotal && !isDerived ? b?.unitPriceWan ?? null : null
      const baseTotal = isTotal ? b?.totalWan ?? null : !isTotal && !isDerived ? b?.totalWan ?? null : null
      const baseKw = isDerived ? b?.totalWan ?? null : isTotal ? b?.kwIndicatorYuanPerKw ?? null : b?.kwIndicatorYuanPerKw ?? null

      const targetQty = !isTotal && !isDerived ? t?.qty ?? null : null
      const targetUnitPrice = !isTotal && !isDerived ? t?.unitPriceWan ?? null : null
      const targetTotal = isTotal ? t?.totalWan ?? null : !isTotal && !isDerived ? t?.totalWan ?? null : null
      const targetKw = isDerived ? t?.totalWan ?? null : isTotal ? t?.kwIndicatorYuanPerKw ?? null : t?.kwIndicatorYuanPerKw ?? null

      rowsArr[rowNo - 1][3] = makeCell(formatCellValue(baseQty))
      rowsArr[rowNo - 1][4] = makeCell(formatCellValue(baseUnitPrice))
      rowsArr[rowNo - 1][5] = makeCell(formatCellValue(baseTotal))
      rowsArr[rowNo - 1][6] = makeCell(formatCellValue(baseKw))

      rowsArr[rowNo - 1][7] = makeCell(formatCellValue(targetQty))
      rowsArr[rowNo - 1][8] = makeCell(formatCellValue(targetUnitPrice))
      rowsArr[rowNo - 1][9] = makeCell(formatCellValue(targetTotal))
      rowsArr[rowNo - 1][10] = makeCell(formatCellValue(targetKw))

      if (mode !== 'custom') return
      const sel = costSel?.[String(r.key)] || { base: true, target: true }
      if (!sel.base) blankCellRange(rowsArr, rowNo, 4, 7)
      if (!sel.target) blankCellRange(rowsArr, rowNo, 8, 11)
    })

    let out = { title: '成本对比', startRowGap: 1, colCount, rows: rowsArr, merges, colWidths: rcColWidths.slice(0, colCount) }
    if (mode === 'custom') {
      const baseActive = COST_ROWS.some((r) => (costSel?.[String(r.key)]?.base ?? true) === true)
      const targetActive = COST_ROWS.some((r) => (costSel?.[String(r.key)]?.target ?? true) === true)
      const keepCols = new Array(colCount).fill(true)
      if (!baseActive) for (let i = 4; i <= 7; i += 1) keepCols[i - 1] = false
      if (!targetActive) for (let i = 8; i <= 11; i += 1) keepCols[i - 1] = false
      out = filterBlockCols(out, keepCols)

      const keepRows = new Array(totalRows).fill(true)
      COST_ROWS.forEach((r, idx) => {
        const sel = costSel?.[String(r.key)] || { base: true, target: true }
        const any = (baseActive && sel.base) || (targetActive && sel.target)
        keepRows[2 + idx] = any
      })
      out = filterBlockRows(out, keepRows)
    }
    return out
  }

  const buildProfitBlock = (mode) => {
    const tierCount = priceHeaders.length
    const colCount = 3 + tierCount * 2
    const totalRows = profitRowsToRender.length + 2
    const widths = [rcColWidths[0], rcColWidths[1], rcColWidths[2], ...profitColWidths.slice(0, tierCount * 2)]
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('收益对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })

    rowsArr[0][1] = makeCell('项目')
    merges.push({ r1: 1, c1: 2, r2: 2, c2: 2 })
    rowsArr[0][2] = makeCell('单位')
    merges.push({ r1: 1, c1: 3, r2: 2, c2: 3 })

    const baseStart = 4
    const targetStart = baseStart + tierCount

    rowsArr[0][baseStart - 1] = makeCell(baseLabel)
    merges.push({ r1: 1, c1: baseStart, r2: 1, c2: baseStart + tierCount - 1 })
    rowsArr[0][targetStart - 1] = makeCell(targetLabel)
    merges.push({ r1: 1, c1: targetStart, r2: 1, c2: targetStart + tierCount - 1 })

    priceHeaders.forEach((h, i) => {
      rowsArr[1][baseStart - 1 + i] = makeCell(h)
      rowsArr[1][targetStart - 1 + i] = makeCell(h)
    })

    profitRowsToRender.forEach((r, idx) => {
      const rowNo = 3 + idx
      rowsArr[rowNo - 1][1] = makeCell(r.label)
      rowsArr[rowNo - 1][2] = makeCell(r.unit)

      const getLcoe = (row) => {
        const raw = findRawByCandidates({
          items: row?.home_metrics,
          candidates: ['度电成本（元/kWh）', '度电成本(元/kWh)', '度电成本', '度电成本（元/kwh）', '度电成本(元/kwh)'],
          fallbackKeywords: ['度电成本']
        })
        return toNumberLoose(raw)
      }

      const pickFromProfit = (info, tierKey, idx2) => {
        if (!info || typeof info !== 'object') return null
        if (typeof idx2 !== 'number' || idx2 < 0) return null
        const rowArr = info.tierMap.get(tierKey)
        if (!Array.isArray(rowArr)) return null
        return toNumberLoose(rowArr?.[idx2])
      }

      const baseVals = tierKeys.map((tierKey) => {
        if (r.key === 'lcoe') return getLcoe(baseRow)
        return pickFromProfit(baseProfitInfo, tierKey, baseProfitInfo.idx?.[r.key])
      })
      const targetVals = tierKeys.map((tierKey) => {
        if (r.key === 'lcoe') return getLcoe(targetRow)
        return pickFromProfit(targetProfitInfo, tierKey, targetProfitInfo.idx?.[r.key])
      })

      baseVals.forEach((v, i) => {
        rowsArr[rowNo - 1][baseStart - 1 + i] = makeCell(formatCellValue(v))
      })
      targetVals.forEach((v, i) => {
        rowsArr[rowNo - 1][targetStart - 1 + i] = makeCell(formatCellValue(v))
      })

      if (mode !== 'custom') return
      tierKeys.forEach((tierKey, i) => {
        const sel = profitTierSel?.[String(tierKey)] || { base: true, target: true }
        if (!sel.base) rowsArr[rowNo - 1][baseStart - 1 + i] = makeCell(null)
        if (!sel.target) rowsArr[rowNo - 1][targetStart - 1 + i] = makeCell(null)
      })
    })

    let out = { title: '收益对比', startRowGap: 1, colCount, rows: rowsArr, merges, colWidths: widths }
    if (mode === 'custom') {
      const baseActive = tierKeys.some((k) => (profitTierSel?.[String(k)]?.base ?? true) === true)
      const targetActive = tierKeys.some((k) => (profitTierSel?.[String(k)]?.target ?? true) === true)
      const keepCols = new Array(colCount).fill(true)
      if (!baseActive) for (let i = baseStart; i <= baseStart + tierCount - 1; i += 1) keepCols[i - 1] = false
      if (!targetActive) for (let i = targetStart; i <= targetStart + tierCount - 1; i += 1) keepCols[i - 1] = false
      out = filterBlockCols(out, keepCols)
    }
    return out
  }

  const doExport = async (mode) => {
    if (isSingleMode) return
    setExportLoading(true)
    try {
      const blocks = [buildResourceBlock(mode), buildCostBlock(mode), buildProfitBlock(mode)]
      const payload = { sheetName: '对比分析导出', blocks }
      const resp = await exportCompareTableXlsx(payload)
      downloadAxiosBlobResponse(resp, '对比分析导出.xlsx')
      message.success('导出成功')
      setExportMode(null)
    } catch (e) {
      message.error(await getAxiosErrorMessage(e, '导出失败'))
    } finally {
      setExportLoading(false)
    }
  }

  const renderRateCell = (base, target) => {
    const r = calcRate(base, target)
    if (r === null) return renderEmpty()
    const cls = r > 0 ? 'vdtt-rate-pos' : r < 0 ? 'vdtt-rate-neg' : 'vdtt-rate-zero'
    const arrow = r > 0 ? '▲' : r < 0 ? '▼' : ''
    const shouldTip = r !== 0

    const onEnter = (e) => {
      if (!shouldTip) return
      hoverActiveRef.current = true
      hoverPosRef.current = { x: e.clientX, y: e.clientY }
      const key = `${String(base)}|${String(target)}|${String(r)}`
      hoverKeyRef.current = key
      clearHoverTimer()
      hoverTimerRef.current = window.setTimeout(() => {
        if (!hoverActiveRef.current) return
        if (hoverKeyRef.current !== key) return
        if (typeof base !== 'number' || typeof target !== 'number') return
        const diff = target - base
        const pos = calcTipPos(hoverPosRef.current.x, hoverPosRef.current.y)
        setHoverTip({
          x: pos.x,
          y: pos.y,
          align: pos.align,
          lines: [
            `对比数据 - 基准数据 = 差值`,
            `${String(formatCellValue(target))} - ${String(formatCellValue(base))} = ${String(formatCellValue(diff))}`,
            `(差值 / 基准数据) * 100% = 变化率`,
            `(${String(formatCellValue(diff))} / ${String(formatCellValue(base))}) * 100% = ${r.toFixed(2)}%`
          ]
        })
      }, 500)
    }

    const onMove = (e) => {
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

    const onLeave = () => {
      if (!shouldTip) return
      hoverActiveRef.current = false
      clearHoverTimer()
      hideHoverTip()
    }

    return (
      <span className={`vdtt-rate ${cls}`} onMouseEnter={onEnter} onMouseMove={onMove} onMouseLeave={onLeave}>
        {`${r.toFixed(2)}%`}
        {arrow ? <span className="vdtt-rate-arrow">{arrow}</span> : null}
      </span>
    )
  }

  if (isSingleMode) {
    const canSave =
      projectId !== null &&
      projectId !== undefined &&
      baseVersion !== null &&
      baseVersion !== undefined &&
      baseVersion !== '' &&
      canEditByRole &&
      !costRemarksSaving
    const isDirty = stableStringify(costRemarksDraft) !== stableStringify(costRemarksSaved)

    return (
      <div className="vdtt-wrap">
        <div className="vdtt-exportbar">
          <div className="vdtt-exportbar-left">
            <Space>
              <Button
                type="primary"
                size="small"
                disabled={!canSave || !isDirty}
                loading={costRemarksSaving}
                onClick={async () => {
                  if (!canSave) return
                  setCostRemarksSaving(true)
                  try {
                    await saveCostCompositionRemarks(projectId, baseVersion, costRemarksDraft)
                    setCostRemarksSaved(costRemarksDraft)
                    message.success('备注已保存')
                  } catch (e) {
                    if (e?.response?.status === 403) message.error('无编辑权限')
                    else message.error('保存失败')
                  } finally {
                    setCostRemarksSaving(false)
                  }
                }}
              >
                保存更改
              </Button>
              <span className="vdtt-exportbar-tip">提示：双击成本项下方备注区域可编辑</span>
            </Space>
          </div>
        </div>
        <TableHoverGlowOutline>
          <div className="vdtt-scroll">
            <table className="vdtt-table vdtt-single-table vdtt-resource">
              <colgroup>
                {rcColWidths.map((w, i) => (
                  <col key={i} style={{ width: w }} />
                ))}
              </colgroup>
              <tbody>
                <tr className="vdtt-head-main">
                  <td className="vdtt-section vdtt-section-resource" rowSpan={RESOURCE_ROWS.length + 2}>
                    资源信息
                  </td>
                  <th colSpan={2}>类别</th>
                  <th colSpan={4}>{singleLabel}</th>
                </tr>
                <tr className="vdtt-head-sub">
                  <th>项目</th>
                  <th>单位</th>
                  <th colSpan={4} />
                </tr>
                {RESOURCE_ROWS.map((r) => {
                  const isWindSpeed = r.key === 'wind_speed'
                  const label = (() => {
                    if (!isWindSpeed) return r.label
                    const picker = RESOURCE_PICKERS.wind_speed
                    const baseRaw = findRawByCandidates({
                      items: baseRow?.home_metrics,
                      candidates: picker.candidates,
                      fallbackKeywords: picker.fallbackKeywords
                    })
                    const baseNote = parseFirstNumberWithNote(baseRaw).note
                    return baseNote ? `${r.label}（${baseNote}）` : r.label
                  })()

                  const picker = RESOURCE_PICKERS[r.key]
                  const isCurtailmentRate = r.key === 'curtailment_rate'
                  const baseVal = (() => {
                    if (!picker) return null
                    if (isWindSpeed) {
                      const raw = findRawByCandidates({
                        items: baseRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return parseFirstNumberWithNote(raw).value
                    }
                    if (isCurtailmentRate) {
                      const raw = findRawByCandidates({
                        items: baseRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return formatCurtailmentRateForCompare(raw)
                    }
                    return pickByCandidates({
                      items: baseRow?.home_metrics,
                      candidates: picker.candidates,
                      mode: picker.mode === 'number' ? 'number' : 'text',
                      fallbackKeywords: picker.fallbackKeywords
                    })
                  })()

                  return (
                    <tr key={r.key}>
                      <td className="vdtt-left">{label}</td>
                      <td className="vdtt-unit">{r.unit}</td>
                      <td colSpan={4}>
                        <span style={{ textAlign: 'center', display: 'inline-block', width: '100%' }}>
                          {renderValueCell(baseVal)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <table className="vdtt-table vdtt-single-table vdtt-cost">
              <colgroup>
                {rcColWidths.map((w, i) => (
                  <col key={i} style={{ width: w }} />
                ))}
              </colgroup>
              <tbody>
                <tr className="vdtt-head-main">
                  <td className="vdtt-section vdtt-section-cost" rowSpan={COST_ROWS.length + 2}>
                    成本
                  </td>
                  <th rowSpan={2}>项目</th>
                  <th rowSpan={2}>单位</th>
                  <th colSpan={4}>{singleLabel}</th>
                </tr>
                <tr className="vdtt-head-sub">
                  <th>数量</th>
                  <th>单价(万)</th>
                  <th>总价(万)</th>
                  <th>单位千瓦指标(元/kW)</th>
                </tr>
                {COST_ROWS.map((r) => {
                  const item = COST_KEY_TO_ITEM[r.key] || ''
                  const b = item && baseCostMap ? baseCostMap.get(item) : null
                  const isTotal = r.key === 'total'
                  const isDerived = r.key === 'unit_kw_cost' || r.key === 'unit_kw_cost_wo_turbine'
                  const baseQty = !isTotal && !isDerived ? b?.qty ?? null : null
                  const baseUnitPrice = !isTotal && !isDerived ? b?.unitPriceWan ?? null : null
                  const baseTotal = isTotal ? b?.totalWan ?? null : !isTotal && !isDerived ? b?.totalWan ?? null : null
                  const baseKw = isDerived ? b?.totalWan ?? null : isTotal ? b?.kwIndicatorYuanPerKw ?? null : b?.kwIndicatorYuanPerKw ?? null
                  const isItem = b?.rowType === 'item'
                  const remarkValue = item ? costRemarksDraft?.[String(item)] ?? '' : ''
                  return (
                    <tr key={r.key}>
                      <td className="vdtt-left">
                        <div>{r.label}</div>
                        {isItem ? (
                          <div style={{ marginTop: 4 }}>
                            <InlineRemarkCell
                              value={remarkValue}
                              canEdit={!!projectId && !!baseVersion && canEditByRole}
                              placeholder="双击添加备注"
                              onSave={async (text) => {
                                const next = text === null || text === undefined ? '' : String(text)
                                setCostRemarksDraft((prev) => ({ ...(prev || {}), [String(item)]: next }))
                              }}
                            />
                          </div>
                        ) : null}
                      </td>
                      <td className="vdtt-unit">{r.unit}</td>
                      <td>{renderValueCell(baseQty)}</td>
                      <td>{renderValueCell(baseUnitPrice)}</td>
                      <td>{renderValueCell(baseTotal)}</td>
                      <td>{renderValueCell(baseKw)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <table className="vdtt-table vdtt-single-table vdtt-profit">
              <colgroup>
                <col style={{ width: rcColWidths[0] }} />
                <col style={{ width: rcColWidths[1] }} />
                <col style={{ width: rcColWidths[2] }} />
                {profitColWidths.map((w, i) => (
                  <col key={i} style={{ width: w }} />
                ))}
              </colgroup>
              <tbody>
                <tr className="vdtt-head-main">
                  <td className="vdtt-section vdtt-section-profit" rowSpan={profitRowsToRender.length + 2}>
                    收益
                  </td>
                  <th rowSpan={2}>项目</th>
                  <th rowSpan={2}>单位</th>
                  <th colSpan={priceHeaders.length}>{singleLabel}</th>
                </tr>
                <tr className="vdtt-head-sub">
                  {tierKeys.map((tierKey, i) => (
                    <th key={`b-${String(tierKey)}`}>
                      <span className="vdtt-head-wrap">{priceHeaders[i]}</span>
                    </th>
                  ))}
                </tr>
                {profitRowsToRender.map((r) => (
                  <tr key={r.key}>
                    <td className="vdtt-left">{r.label}</td>
                    <td className="vdtt-unit">{r.unit}</td>
                    {(() => {
                      const getLcoe = (row) => {
                        const raw = findRawByCandidates({
                          items: row?.home_metrics,
                          candidates: ['度电成本（元/kWh）', '度电成本(元/kWh)', '度电成本', '度电成本（元/kwh）', '度电成本(元/kwh)'],
                          fallbackKeywords: ['度电成本']
                        })
                        return toNumberLoose(raw)
                      }

                      const pickFromProfit = (info, tierKey, idx) => {
                        if (!info || typeof info !== 'object') return null
                        if (typeof idx !== 'number' || idx < 0) return null
                        const rowArr = info.tierMap.get(tierKey)
                        if (!Array.isArray(rowArr)) return null
                        return toNumberLoose(rowArr?.[idx])
                      }

                      const baseVals = tierKeys.map((tierKey) => {
                        if (r.key === 'lcoe') return getLcoe(baseRow)
                        return pickFromProfit(baseProfitInfo, tierKey, baseProfitInfo.idx?.[r.key])
                      })

                      return baseVals.map((v, i) => <td key={`b-${i}`}>{renderValueCell(v)}</td>)
                    })()}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TableHoverGlowOutline>
      </div>
    )
  }

  const exportButtonSize = exportSlotEl ? undefined : 'small'
  const exportActions =
    exportMode === 'custom' ? (
      <Space size={8}>
        <Button danger size={exportButtonSize} onClick={() => setExportMode(null)} disabled={exportLoading}>
          取消导出
        </Button>
        <Button size={exportButtonSize} onClick={clearExportSelection} disabled={exportLoading}>
          取消全选
        </Button>
        <Button type="primary" size={exportButtonSize} onClick={() => doExport('custom')} loading={exportLoading}>
          确定导出
        </Button>
      </Space>
    ) : (
      <Dropdown
        menu={{
          items: exportMenus,
          onClick: ({ key }) => {
            if (key === 'all') doExport('all')
            if (key === 'custom') {
              initExportSelection()
              setExportMode('custom')
            }
          }
        }}
      >
        <Button size={exportButtonSize}>数据表导出</Button>
      </Dropdown>
    )

  return (
    <div className="vdtt-wrap">
      {exportSlotEl ? createPortal(exportActions, exportSlotEl) : null}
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
      {exportSlotEl ? (
        exportMode === 'custom' ? (
          <div className="vdtt-exportbar">
            <div className="vdtt-exportbar-left">
              <div className="vdtt-exportbar-tip">勾选控制：列组是否导出 + 该列组下该行是否导出</div>
            </div>
          </div>
        ) : null
      ) : (
        <div className="vdtt-exportbar">
          <div className="vdtt-exportbar-left">{exportActions}</div>
          {exportMode === 'custom' ? (
            <div className="vdtt-exportbar-tip">勾选控制：列组是否导出 + 该列组下该行是否导出</div>
          ) : null}
        </div>
      )}
      <TableHoverGlowOutline>
        <div className="vdtt-scroll">
          <table className="vdtt-table vdtt-resource">
            <colgroup>
              {rcColWidths.map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <tbody>
            <tr className="vdtt-head-main">
              <td
                className="vdtt-section vdtt-section-resource"
                rowSpan={RESOURCE_ROWS.length + 2}
              >
                资源对比
              </td>
              <th colSpan={2}>类别</th>
              <th colSpan={4}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('resource', 'base')}
                  >
                    {(() => {
                      const s = getSideTriState({
                        sel: resourceSel,
                        keys: RESOURCE_ROWS.map((r) => r.key),
                        side: 'base',
                        defaultValue: true
                      })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setResourceSel((prev) =>
                          setSideAll({
                            prevSel: prev,
                            keys: RESOURCE_ROWS.map((r) => r.key),
                            side: 'base',
                            value: e.target.checked,
                            defaultValue: true
                          })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{baseLabel}</span>
                  </span>
                ) : (
                  baseLabel
                )}
              </th>
              <th colSpan={4}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('resource', 'target')}
                  >
                    {(() => {
                      const s = getSideTriState({
                        sel: resourceSel,
                        keys: RESOURCE_ROWS.map((r) => r.key),
                        side: 'target',
                        defaultValue: true
                      })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setResourceSel((prev) =>
                          setSideAll({
                            prevSel: prev,
                            keys: RESOURCE_ROWS.map((r) => r.key),
                            side: 'target',
                            value: e.target.checked,
                            defaultValue: true
                          })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{targetLabel}</span>
                  </span>
                ) : (
                  targetLabel
                )}
              </th>
              <th colSpan={4}>
                {changeGroupTitle}
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              <th>项目</th>
              <th>单位</th>
              <th colSpan={4}>
                <InlineRemarkCell
                  value={projectRemark.base}
                  canEdit={!!projectId && !!baseVersion && canEditByRole}
                  placeholder="双击单元格添加备注"
                  onSave={async (text) => {
                    try {
                      await saveResourceProjectRemark(projectId, baseVersion, text)
                      setProjectRemark((prev) => ({ ...prev, base: text }))
                    } catch (e) {
                      if (e?.response?.status === 403) message.error('无编辑权限')
                      else message.error('保存失败')
                      throw e
                    }
                  }}
                />
              </th>
              <th colSpan={4}>
                <InlineRemarkCell
                  value={projectRemark.target}
                  canEdit={!!projectId && !!targetVersion && canEditByRole}
                  placeholder="双击单元格添加备注"
                  onSave={async (text) => {
                    try {
                      await saveResourceProjectRemark(projectId, targetVersion, text)
                      setProjectRemark((prev) => ({ ...prev, target: text }))
                    } catch (e) {
                      if (e?.response?.status === 403) message.error('无编辑权限')
                      else message.error('保存失败')
                      throw e
                    }
                  }}
                />
              </th>
              <th colSpan={4} />
            </tr>
            {RESOURCE_ROWS.map((r) => (
              <tr key={r.key}>
                {(() => {
                  const isWindSpeed = r.key === 'wind_speed'
                  if (!isWindSpeed)
                    return (
                      <td
                        className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                        title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                        onClick={(e) => {
                          if (exportMode !== 'custom' || !e.ctrlKey) return
                          setResourceSel((prev) =>
                            toggleMatrixRowAll({
                              prevMatrix: prev,
                              rowKey: r.key,
                              colKeys: ['base', 'target'],
                              defaultValue: true
                            })
                          )
                        }}
                      >
                        {r.label}
                      </td>
                    )

                  const picker = RESOURCE_PICKERS.wind_speed
                  const baseRaw = findRawByCandidates({
                    items: baseRow?.home_metrics,
                    candidates: picker.candidates,
                    fallbackKeywords: picker.fallbackKeywords
                  })
                  const targetRaw = findRawByCandidates({
                    items: targetRow?.home_metrics,
                    candidates: picker.candidates,
                    fallbackKeywords: picker.fallbackKeywords
                  })
                  const baseParsed = parseFirstNumberWithNote(baseRaw)
                  const targetParsed = parseFirstNumberWithNote(targetRaw)
                  const baseNote = baseParsed.note
                  const targetNote = targetParsed.note
                  const note =
                    baseNote && targetNote && baseNote !== targetNote ? `${baseNote}/${targetNote}` : baseNote || targetNote
                  const label = note ? `${r.label}（${note}）` : r.label
                  return (
                    <td
                      className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                      title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                      onClick={(e) => {
                        if (exportMode !== 'custom' || !e.ctrlKey) return
                        setResourceSel((prev) =>
                          toggleMatrixRowAll({
                            prevMatrix: prev,
                            rowKey: r.key,
                            colKeys: ['base', 'target'],
                            defaultValue: true
                          })
                        )
                      }}
                    >
                      {label}
                    </td>
                  )
                })()}
                <td className="vdtt-unit">{r.unit}</td>
                {(() => {
                  const picker = RESOURCE_PICKERS[r.key]
                  const isWindSpeed = r.key === 'wind_speed'
                  const isCurtailmentRate = r.key === 'curtailment_rate'
                  const baseVal = (() => {
                    if (!picker) return null
                    if (isWindSpeed) {
                      const raw = findRawByCandidates({
                        items: baseRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return parseFirstNumberWithNote(raw).value
                    }
                    if (isCurtailmentRate) {
                      const raw = findRawByCandidates({
                        items: baseRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return formatCurtailmentRateForCompare(raw)
                    }
                    return pickByCandidates({
                      items: baseRow?.home_metrics,
                      candidates: picker.candidates,
                      mode: picker.mode === 'number' ? 'number' : 'text',
                      fallbackKeywords: picker.fallbackKeywords
                    })
                  })()
                  const targetVal = (() => {
                    if (!picker) return null
                    if (isWindSpeed) {
                      const raw = findRawByCandidates({
                        items: targetRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return parseFirstNumberWithNote(raw).value
                    }
                    if (isCurtailmentRate) {
                      const raw = findRawByCandidates({
                        items: targetRow?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return formatCurtailmentRateForCompare(raw)
                    }
                    return pickByCandidates({
                      items: targetRow?.home_metrics,
                      candidates: picker.candidates,
                      mode: picker.mode === 'number' ? 'number' : 'text',
                      fallbackKeywords: picker.fallbackKeywords
                    })
                  })()

                  return (
                    <>
                      <td colSpan={4}>
                        {exportMode === 'custom' ? (
                          <span
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '18px 1fr',
                              alignItems: 'center',
                              width: '100%'
                            }}
                          >
                            <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                              <Checkbox
                                checked={!!resourceSel?.[String(r.key)]?.base}
                                onChange={(e) => updateRowSel(setResourceSel, r.key, 'base', e.target.checked)}
                              />
                            </span>
                            <span style={{ textAlign: 'center' }}>{renderValueCell(baseVal)}</span>
                          </span>
                        ) : (
                          renderValueCell(baseVal)
                        )}
                      </td>
                      <td colSpan={4}>
                        {exportMode === 'custom' ? (
                          <span
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '18px 1fr',
                              alignItems: 'center',
                              width: '100%'
                            }}
                          >
                            <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                              <Checkbox
                                checked={!!resourceSel?.[String(r.key)]?.target}
                                onChange={(e) => updateRowSel(setResourceSel, r.key, 'target', e.target.checked)}
                              />
                            </span>
                            <span style={{ textAlign: 'center' }}>{renderValueCell(targetVal)}</span>
                          </span>
                        ) : (
                          renderValueCell(targetVal)
                        )}
                      </td>
                      <td colSpan={4}>
                        {renderRateCell(baseVal, targetVal)}
                      </td>
                    </>
                  )
                })()}
              </tr>
            ))}
            </tbody>
          </table>

        <table className="vdtt-table vdtt-cost">
          <colgroup>
            {rcColWidths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            <tr className="vdtt-head-main">
              <td
                className="vdtt-section vdtt-section-cost"
                rowSpan={COST_ROWS.length + 2}
              >
                成本对比
              </td>
              <th rowSpan={2}>项目</th>
              <th rowSpan={2}>单位</th>
              <th colSpan={4}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('cost', 'base')}
                  >
                    {(() => {
                      const s = getSideTriState({
                        sel: costSel,
                        keys: COST_ROWS.map((r) => r.key),
                        side: 'base',
                        defaultValue: true
                      })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setCostSel((prev) =>
                          setSideAll({
                            prevSel: prev,
                            keys: COST_ROWS.map((r) => r.key),
                            side: 'base',
                            value: e.target.checked,
                            defaultValue: true
                          })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{baseLabel}</span>
                  </span>
                ) : (
                  baseLabel
                )}
              </th>
              <th colSpan={4}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('cost', 'target')}
                  >
                    {(() => {
                      const s = getSideTriState({
                        sel: costSel,
                        keys: COST_ROWS.map((r) => r.key),
                        side: 'target',
                        defaultValue: true
                      })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setCostSel((prev) =>
                          setSideAll({
                            prevSel: prev,
                            keys: COST_ROWS.map((r) => r.key),
                            side: 'target',
                            value: e.target.checked,
                            defaultValue: true
                          })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{targetLabel}</span>
                  </span>
                ) : (
                  targetLabel
                )}
              </th>
              <th colSpan={4}>
                {changeGroupTitle}
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              <th>数量</th>
              <th>单价(万)</th>
              <th>总价(万)</th>
              <th>单位千瓦指标(元/kW)</th>
              <th>数量</th>
              <th>单价(万)</th>
              <th>总价(万)</th>
              <th>单位千瓦指标(元/kW)</th>
              <th>数量变化率</th>
              <th>单价变化率</th>
              <th>总价变化率</th>
              <th>单位千瓦指标变化率</th>
            </tr>
            {COST_ROWS.map((r) => (
              <tr key={r.key}>
                <td
                  className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                  title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                  onClick={(e) => {
                    if (exportMode !== 'custom' || !e.ctrlKey) return
                    setCostSel((prev) =>
                      toggleMatrixRowAll({ prevMatrix: prev, rowKey: r.key, colKeys: ['base', 'target'], defaultValue: true })
                    )
                  }}
                >
                  {r.label}
                </td>
                <td className="vdtt-unit">{r.unit}</td>
                {(() => {
                  const item = COST_KEY_TO_ITEM[r.key] || ''
                  const b = item && baseCostMap ? baseCostMap.get(item) : null
                  const t = item && targetCostMap ? targetCostMap.get(item) : null

                  const isTotal = r.key === 'total'
                  const isDerived =
                    r.key === 'unit_kw_cost' || r.key === 'unit_kw_cost_wo_turbine'

                  const baseQty = !isTotal && !isDerived ? b?.qty ?? null : null
                  const baseUnitPrice = !isTotal && !isDerived ? b?.unitPriceWan ?? null : null
                  const baseTotal = isTotal ? b?.totalWan ?? null : !isTotal && !isDerived ? b?.totalWan ?? null : null
                  const baseKw = isDerived ? b?.totalWan ?? null : isTotal ? b?.kwIndicatorYuanPerKw ?? null : b?.kwIndicatorYuanPerKw ?? null

                  const targetQty = !isTotal && !isDerived ? t?.qty ?? null : null
                  const targetUnitPrice = !isTotal && !isDerived ? t?.unitPriceWan ?? null : null
                  const targetTotal = isTotal ? t?.totalWan ?? null : !isTotal && !isDerived ? t?.totalWan ?? null : null
                  const targetKw = isDerived ? t?.totalWan ?? null : isTotal ? t?.kwIndicatorYuanPerKw ?? null : t?.kwIndicatorYuanPerKw ?? null

                  const avgValue = regionAvgMap?.[String(item ?? '')]?.avg_value
                  const baseDev = isDeviationHigh(baseKw, avgValue)
                  const targetDev = isDeviationHigh(targetKw, avgValue)
                  const baseKwCls = getDeviationClassName(baseKw, avgValue, baseDev)
                  const targetKwCls = getDeviationClassName(targetKw, avgValue, targetDev)

                  return (
                    <>
                      <td>{renderValueCell(baseQty)}</td>
                      <td>{renderValueCell(baseUnitPrice)}</td>
                      <td>
                        {(() => {
                          const exportOn = exportMode === 'custom'
                          const exportChecked = !!costSel?.[String(r.key)]?.base
                          const dynamicOn =
                            dynamicMode && b?.rowType === 'item' && baseTotal !== null && baseTotal !== undefined && baseTotal !== ''
                          const cols = exportOn && dynamicOn ? '18px 18px 1fr' : exportOn || dynamicOn ? '18px 1fr' : null
                          if (!cols) return renderValueCell(baseTotal)
                          return (
                            <span
                              style={{
                                display: 'grid',
                                gridTemplateColumns: cols,
                                alignItems: 'center',
                                width: '100%'
                              }}
                            >
                              {exportOn ? (
                                <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                  <Checkbox
                                    checked={exportChecked}
                                    onChange={(e) => updateRowSel(setCostSel, r.key, 'base', e.target.checked)}
                                  />
                                </span>
                              ) : null}
                              {dynamicOn ? (
                                <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                  {renderDynamicCell({
                                    itemKey: item,
                                    record: b,
                                    side: 'base',
                                    show: true
                                  })}
                                </span>
                              ) : null}
                              <span style={{ textAlign: 'center' }}>{renderValueCell(baseTotal)}</span>
                            </span>
                          )
                        })()}
                      </td>
                      <td className={baseKwCls} {...attachDeviationTipHandlers(baseKw, avgValue, baseDev)}>
                        {renderValueCell(baseKw)}
                      </td>
                      <td>{renderValueCell(targetQty)}</td>
                      <td>{renderValueCell(targetUnitPrice)}</td>
                      <td>
                        {(() => {
                          const exportOn = exportMode === 'custom'
                          const exportChecked = !!costSel?.[String(r.key)]?.target
                          const dynamicOn =
                            dynamicMode && t?.rowType === 'item' && targetTotal !== null && targetTotal !== undefined && targetTotal !== ''
                          const cols = exportOn && dynamicOn ? '18px 18px 1fr' : exportOn || dynamicOn ? '18px 1fr' : null
                          if (!cols) return renderValueCell(targetTotal)
                          return (
                            <span
                              style={{
                                display: 'grid',
                                gridTemplateColumns: cols,
                                alignItems: 'center',
                                width: '100%'
                              }}
                            >
                              {exportOn ? (
                                <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                  <Checkbox
                                    checked={exportChecked}
                                    onChange={(e) => updateRowSel(setCostSel, r.key, 'target', e.target.checked)}
                                  />
                                </span>
                              ) : null}
                              {dynamicOn ? (
                                <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                  {renderDynamicCell({
                                    itemKey: item,
                                    record: t,
                                    side: 'target',
                                    show: true
                                  })}
                                </span>
                              ) : null}
                              <span style={{ textAlign: 'center' }}>{renderValueCell(targetTotal)}</span>
                            </span>
                          )
                        })()}
                      </td>
                      <td className={targetKwCls} {...attachDeviationTipHandlers(targetKw, avgValue, targetDev)}>
                        {renderValueCell(targetKw)}
                      </td>
                      <td>{renderRateCell(baseQty, targetQty)}</td>
                      <td>{renderRateCell(baseUnitPrice, targetUnitPrice)}</td>
                      <td>{renderRateCell(baseTotal, targetTotal)}</td>
                      <td>{renderRateCell(baseKw, targetKw)}</td>
                    </>
                  )
                })()}
              </tr>
            ))}
          </tbody>
        </table>

        <table className="vdtt-table vdtt-profit">
          <colgroup>
            <col style={{ width: rcColWidths[0] }} />
            <col style={{ width: rcColWidths[1] }} />
            <col style={{ width: rcColWidths[2] }} />
            {profitColWidths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            <tr className="vdtt-head-main">
              <td
                className="vdtt-section vdtt-section-profit"
                rowSpan={PROFIT_ROWS.length + 2}
              >
                收益对比
              </td>
              <th rowSpan={2}>项目</th>
              <th rowSpan={2}>单位</th>
              <th colSpan={priceHeaders.length}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('profit', 'base')}
                  >
                    {(() => {
                      const s = getSideTriState({ sel: profitTierSel, keys: tierKeys, side: 'base', defaultValue: true })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setProfitTierSel((prev) =>
                          setSideAll({ prevSel: prev, keys: tierKeys, side: 'base', value: e.target.checked, defaultValue: true })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{baseLabel}</span>
                  </span>
                ) : (
                  baseLabel
                )}
              </th>
              <th colSpan={priceHeaders.length}>
                {exportMode === 'custom' ? (
                  <span
                    className="vdtt-head-batch"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => toggleCategorySideAll('profit', 'target')}
                  >
                    {(() => {
                      const s = getSideTriState({ sel: profitTierSel, keys: tierKeys, side: 'target', defaultValue: true })
                      return (
                    <Checkbox
                      checked={s.checked}
                      indeterminate={s.indeterminate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setProfitTierSel((prev) =>
                          setSideAll({
                            prevSel: prev,
                            keys: tierKeys,
                            side: 'target',
                            value: e.target.checked,
                            defaultValue: true
                          })
                        )
                      }
                    />
                      )
                    })()}
                    <span>{targetLabel}</span>
                  </span>
                ) : (
                  targetLabel
                )}
              </th>
              <th colSpan={priceHeaders.length}>
                {changeGroupTitle}
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              {tierKeys.map((tierKey, i) => (
                <th key={`b-${String(tierKey)}`}>
                  {exportMode === 'custom' ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Checkbox
                        checked={!!profitTierSel?.[String(tierKey)]?.base}
                        onChange={(e) => updateRowSel(setProfitTierSel, tierKey, 'base', e.target.checked)}
                      />
                      <span className="vdtt-head-wrap">{priceHeaders[i]}</span>
                    </span>
                  ) : (
                    <span className="vdtt-head-wrap">{priceHeaders[i]}</span>
                  )}
                </th>
              ))}
              {tierKeys.map((tierKey, i) => (
                <th key={`t-${String(tierKey)}`}>
                  {exportMode === 'custom' ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Checkbox
                        checked={!!profitTierSel?.[String(tierKey)]?.target}
                        onChange={(e) => updateRowSel(setProfitTierSel, tierKey, 'target', e.target.checked)}
                      />
                      <span className="vdtt-head-wrap">{priceHeaders[i]}</span>
                    </span>
                  ) : (
                    <span className="vdtt-head-wrap">{priceHeaders[i]}</span>
                  )}
                </th>
              ))}
              {tierKeys.map((tierKey, i) => (
                <th key={`c-${String(tierKey)}`}>
                  <span className="vdtt-head-wrap">{`${priceHeaders[i]}变化率`}</span>
                </th>
              ))}
            </tr>
            {profitRowsToRender.map((r) => (
              <tr key={r.key}>
                <td
                  className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                  title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                  onClick={(e) => {
                    if (exportMode !== 'custom' || !e.ctrlKey) return
                    setProfitTierSel((prev) => {
                      const all = tierKeys.every(
                        (tierKey) => (prev?.[String(tierKey)]?.base ?? true) === true && (prev?.[String(tierKey)]?.target ?? true) === true
                      )
                      const nextVal = !all
                      let out = setSideAll({ prevSel: prev, keys: tierKeys, side: 'base', value: nextVal, defaultValue: true })
                      out = setSideAll({ prevSel: out, keys: tierKeys, side: 'target', value: nextVal, defaultValue: true })
                      return out
                    })
                  }}
                >
                  {r.label}
                </td>
                <td className="vdtt-unit">{r.unit}</td>
                {(() => {
                  const getLcoe = (row) => {
                    const raw = findRawByCandidates({
                      items: row?.home_metrics,
                      candidates: ['度电成本（元/kWh）', '度电成本(元/kWh)', '度电成本', '度电成本（元/kwh）', '度电成本(元/kwh)'],
                      fallbackKeywords: ['度电成本']
                    })
                    return toNumberLoose(raw)
                  }

                  const pickFromProfit = (info, tierKey, idx) => {
                    if (!info || typeof info !== 'object') return null
                    if (typeof idx !== 'number' || idx < 0) return null
                    const rowArr = info.tierMap.get(tierKey)
                    if (!Array.isArray(rowArr)) return null
                    return toNumberLoose(rowArr?.[idx])
                  }

                  const baseVals = tierKeys.map((tierKey) => {
                    if (r.key === 'lcoe') return getLcoe(baseRow)
                    return pickFromProfit(baseProfitInfo, tierKey, baseProfitInfo.idx?.[r.key])
                  })
                  const targetVals = tierKeys.map((tierKey) => {
                    if (r.key === 'lcoe') return getLcoe(targetRow)
                    return pickFromProfit(targetProfitInfo, tierKey, targetProfitInfo.idx?.[r.key])
                  })

                  return (
                    <>
                      {baseVals.map((v, i) => (
                        <td key={`b-${i}`}>{renderValueCell(v)}</td>
                      ))}
                      {targetVals.map((v, i) => (
                        <td key={`t-${i}`}>{renderValueCell(v)}</td>
                      ))}
                      {baseVals.map((bv, i) => (
                        <td key={`c-${i}`}>{renderRateCell(bv, targetVals[i])}</td>
                      ))}
                    </>
                  )
                })()}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </TableHoverGlowOutline>
    </div>
  )
}

export default VersionDiffTemplateTable
