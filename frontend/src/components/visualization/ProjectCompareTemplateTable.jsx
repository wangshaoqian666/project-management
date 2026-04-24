import { Button, Checkbox, Dropdown, Input, Space, message } from 'antd'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import TableHoverGlowOutline from '../table/TableHoverGlowOutline'
import { buildCostCompositionTableRows } from '../../utils/costCompositionTable.mjs'
import { formatCellValue } from '../../utils/format'
import { exportCompareTableXlsx, getRegionCostKwAverages, saveResourceProjectRemark } from '../../services/api'
import { getProjectLocationRawFromHomeMetrics } from '../../utils/projectLocationGrouping'
import { filterBlockCols, filterBlockRows } from '../../utils/compareTableExportModel.mjs'
import {
  buildMatrix,
  getMatrixColumnTriState,
  setMatrixColumnAll,
  setMatrixRowAll,
  toggleMatrixColumnAll,
  toggleMatrixRowAll
} from '../../utils/compareExportBatchToggle.mjs'
import { downloadAxiosBlobResponse, getAxiosErrorMessage } from '../../utils/downloadBlob.mjs'

const geoLocationCache = new Map()
const geoRegionAvgCache = new Map()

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
  { key: 'resource_fee', label: '资源费', unit: '项' },
  { key: 'contingency', label: '不可预见费', unit: '项' },
  { key: 'total', label: '合计', unit: '' },
  { key: 'unit_kw_cost', label: '单位千瓦造价（元/kW）', unit: '' },
  { key: 'unit_kw_cost_wo_turbine', label: '去除风机单位千瓦造价（元/kW）', unit: '' }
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
  total: '合计',
  unit_kw_cost: '单位千瓦造价（元/kW）',
  unit_kw_cost_wo_turbine: '去除风机单位千瓦造价（元/kW）'
}

const PROFIT_ROWS = [
  { key: 'lcoe', label: '度电成本', unit: '元/kWh' },
  { key: 'irr_total', label: '全投资后收益率', unit: '%' },
  { key: 'irr_equity', label: '资本金收益率', unit: '%' },
  { key: 'p7_price', label: '7%反算售价', unit: '万元' },
  { key: 'p7_profit', label: '7%销售利润', unit: '万元' },
  { key: 'p6_price', label: '6%反算售价', unit: '万元' },
  { key: 'p6_profit', label: '6%销售利润', unit: '万元' },
  { key: 'p55_price', label: '5.5%反算售价', unit: '万元' },
  { key: 'p55_profit', label: '5.5%销售利润', unit: '万元' },
  { key: 'p5_price', label: '5%反算售价', unit: '万元' },
  { key: 'p5_profit', label: '5%销售利润', unit: '万元' }
]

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

  const irrTotalIdx = findHeaderIndex({
    headers,
    candidates: ['全投税后收益率（%）', '全投税后收益率(%)', '全投资后收益率（%）', '全投资后收益率(%)'],
    fallbackKeywords: ['全投', '收益率']
  })
  const irrEquityIdx = findHeaderIndex({
    headers,
    candidates: ['资本金收益率（%）', '资本金收益率(%)'],
    fallbackKeywords: ['资本金', '收益率']
  })

  const p7PriceIdx = findHeaderIndex({
    headers,
    candidates: ['7%反算售价（万元）', '7%反算售价(万元)', '7%反算售价'],
    fallbackKeywords: ['7%', '反算售价']
  })
  const p7ProfitIdx = findNextSalesProfitIndex({ headers, startIdx: p7PriceIdx })

  const p6PriceIdx = findHeaderIndex({
    headers,
    candidates: ['6%反算售价（万元）', '6%反算售价(万元)', '6%反算售价'],
    fallbackKeywords: ['6%', '反算售价']
  })
  const p6ProfitIdx = findNextSalesProfitIndex({ headers, startIdx: p6PriceIdx })

  const p55PriceIdx = findHeaderIndex({
    headers,
    candidates: ['5.5%反算售价（万元）', '5.5%反算售价(万元)', '5.5%反算售价'],
    fallbackKeywords: ['5.5%', '反算售价']
  })
  const p55ProfitIdx = findNextSalesProfitIndex({ headers, startIdx: p55PriceIdx })

  const p5PriceIdx = findHeaderIndex({
    headers,
    candidates: ['5%反算售价（万元）', '5%反算售价(万元)', '5%反算售价'],
    fallbackKeywords: ['5%', '反算售价']
  })
  const p5ProfitIdx = findNextSalesProfitIndex({ headers, startIdx: p5PriceIdx })

  return {
    headers,
    groupIdx,
    tierKeys: Array.from(tierMap.keys()),
    tierMap,
    idx: {
      irr_total: irrTotalIdx,
      irr_equity: irrEquityIdx,
      p7_price: p7PriceIdx,
      p7_profit: p7ProfitIdx,
      p6_price: p6PriceIdx,
      p6_profit: p6ProfitIdx,
      p55_price: p55PriceIdx,
      p55_profit: p55ProfitIdx,
      p5_price: p5PriceIdx,
      p5_profit: p5ProfitIdx
    }
  }
}

function ProjectCompareTemplateTable({
  selectedProjectIds,
  projectLabelMap,
  projectVersionMap,
  rateBaseProjectId,
  rateTargetProjectId,
  projectRows,
  deviationEnabled = false,
  dynamicMode = false,
  lockProjectId = null,
  onLockProjectIdChange,
  selectedItems = [],
  onSelectedItemsChange,
  exportSlotId = null
}) {
  const projectIds = Array.isArray(selectedProjectIds) ? selectedProjectIds.filter(Boolean) : []
  const projectCount = projectIds.length

  const renderEmpty = () => <span className="vdtt-empty">-</span>

  const [exportSlotEl, setExportSlotEl] = useState(null)
  useEffect(() => {
    if (!exportSlotId) {
      setExportSlotEl((prev) => (prev === null ? prev : null))
      return
    }
    const el = document.getElementById(exportSlotId)
    setExportSlotEl((prev) => (prev === el ? prev : el))
  }, [exportSlotId, dynamicMode])

  const rowMap = useMemo(() => {
    const list = Array.isArray(projectRows) ? projectRows : []
    return new Map(list.map((r) => [r?.project_id, r]))
  }, [projectRows])

  const orderedRows = useMemo(() => {
    return projectIds.map((id) => rowMap.get(id)).filter(Boolean)
  }, [projectIds, rowMap])

  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  const canEditByRole = user?.role !== 'viewer'

  const [projectRemarkById, setProjectRemarkById] = useState({})

  useEffect(() => {
    const list = Array.isArray(projectRows) ? projectRows : []
    const next = {}
    list.forEach((r) => {
      const pid = r?.project_id
      if (pid === null || pid === undefined) return
      next[String(pid)] = typeof r?.resource_project_remark === 'string' ? r.resource_project_remark : ''
    })
    setProjectRemarkById(next)
  }, [projectRows])

  const [regionAvgMapByKey, setRegionAvgMapByKey] = useState({})
  const [projectRegionKeyMap, setProjectRegionKeyMap] = useState({})

  useEffect(() => {
    let cancelled = false
    let timer = null
    const run = async () => {
      const locationRaws = orderedRows.map((row) => getProjectLocationRawFromHomeMetrics(row?.home_metrics))
      if (!locationRaws.length) return
      try {
        const nextProjectRegionKeyMap = {}
        const unknownLocationRaws = []
        const unknownSet = new Set()
        const regionKeySet = new Set()
        orderedRows.forEach((row, index) => {
          const raw = locationRaws[index]
          const cached = geoLocationCache.get(raw)
          const regionKey = cached?.region_key || ''
          if (row?.project_id) nextProjectRegionKeyMap[row.project_id] = regionKey
          if (!cached && raw && !unknownSet.has(raw)) {
            unknownSet.add(raw)
            unknownLocationRaws.push(raw)
          }
          if (regionKey) regionKeySet.add(regionKey)
        })

        if (unknownLocationRaws.length) {
          const resp = await getRegionCostKwAverages(unknownLocationRaws, 'geo')
          const regions = Array.isArray(resp?.data?.regions) ? resp.data.regions : []
          const resolvedLocations = Array.isArray(resp?.data?.resolved_locations) ? resp.data.resolved_locations : []
          resolvedLocations.forEach((r) => {
            const raw = String(r?.location_raw ?? '')
            const regionKey = r?.region_key || ''
            const level1 = r?.level1 || ''
            const level2 = r?.level2 || ''
            if (raw && regionKey && level1 && level2) geoLocationCache.set(raw, { region_key: regionKey, level1, level2 })
          })
          regions.forEach((region) => {
            const regionKey = String(region?.region_key ?? '')
            if (!regionKey) return
            const averages = region?.averages && typeof region.averages === 'object' ? region.averages : {}
            geoRegionAvgCache.set(regionKey, averages)
          })
        }

        orderedRows.forEach((row, index) => {
          const raw = locationRaws[index]
          const cached = geoLocationCache.get(raw)
          const regionKey = cached?.region_key || ''
          if (row?.project_id) nextProjectRegionKeyMap[row.project_id] = regionKey
          if (regionKey) regionKeySet.add(regionKey)
        })

        const missingRegions = []
        regionKeySet.forEach((rk) => {
          if (geoRegionAvgCache.has(rk)) return
          const sample = Array.from(geoLocationCache.values()).find((v) => v?.region_key === rk)
          if (!sample) return
          missingRegions.push({ level1: sample.level1, level2: sample.level2 })
        })

        if (missingRegions.length) {
          const resp = await getRegionCostKwAverages(missingRegions, 'geo')
          const regions = Array.isArray(resp?.data?.regions) ? resp.data.regions : []
          regions.forEach((region) => {
            const regionKey = String(region?.region_key ?? '')
            if (!regionKey) return
            const averages = region?.averages && typeof region.averages === 'object' ? region.averages : {}
            geoRegionAvgCache.set(regionKey, averages)
          })
        }

        const nextRegionAvgMapByKey = {}
        regionKeySet.forEach((rk) => {
          nextRegionAvgMapByKey[rk] = geoRegionAvgCache.get(rk) || {}
        })
        if (!cancelled) {
          setRegionAvgMapByKey(nextRegionAvgMapByKey)
          setProjectRegionKeyMap(nextProjectRegionKeyMap)
        }
      } catch {
        if (!cancelled) setProjectRegionKeyMap((prev) => prev)
      }
    }
    timer = setTimeout(run, 120)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [orderedRows])

  const costMaps = useMemo(() => {
    const m = new Map()
    orderedRows.forEach((r) => {
      const costDetails = Array.isArray(r?.cost_details) ? r.cost_details : []
      const homeMetrics = Array.isArray(r?.home_metrics) ? r.home_metrics : []
      const built = buildCostCompositionTableRows({ costDetails, homeMetrics })
      m.set(r.project_id, new Map((Array.isArray(built) ? built : []).map((it) => [String(it?.item ?? ''), it])))
    })
    return m
  }, [orderedRows])

  const profitInfos = useMemo(() => {
    const m = new Map()
    orderedRows.forEach((r) => {
      m.set(r.project_id, buildProfitInfo(r))
    })
    return m
  }, [orderedRows])

  const tierKeys = useMemo(() => {
    const set = new Set()
    profitInfos.forEach((info) => {
      ;(info?.tierKeys || []).forEach((k) => set.add(k))
    })
    const sorted = sortTierKeys(Array.from(set))
    return sorted.length ? sorted : ['0.32', '0.33', '0.34', '0.35']
  }, [profitInfos])

  const priceHeaders = useMemo(() => tierKeys.map(formatPriceHeader), [tierKeys])

  const splitWidth = (total, parts) => {
    const n = Number(parts) || 0
    if (n <= 0) return []
    const base = Math.floor(total / n)
    const rem = total - base * n
    return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0))
  }

  const colWidthsResourceCost = useMemo(() => {
    const dynamic = projectCount * 4 + 4
    return [36, 220, 70, ...Array.from({ length: Math.max(0, dynamic) }, () => 96)]
  }, [projectCount])

  const colWidthsProfit = useMemo(() => {
    const tierCount = tierKeys.length
    const groupWidths = splitWidth(96 * 4, tierCount)
    return [36, 220, 70, ...Array.from({ length: projectCount + 1 }, () => groupWidths).flat()]
  }, [projectCount, tierKeys, tierKeys.length])

  const baseRow = useMemo(() => (rateBaseProjectId ? rowMap.get(rateBaseProjectId) : null) || null, [rateBaseProjectId, rowMap])
  const targetRow = useMemo(
    () => (rateTargetProjectId ? rowMap.get(rateTargetProjectId) : null) || null,
    [rateTargetProjectId, rowMap]
  )

  const baseCostMap = useMemo(() => (baseRow ? costMaps.get(baseRow.project_id) : null) || null, [baseRow, costMaps])
  const targetCostMap = useMemo(() => (targetRow ? costMaps.get(targetRow.project_id) : null) || null, [targetRow, costMaps])

  const baseProfitInfo = useMemo(() => (baseRow ? profitInfos.get(baseRow.project_id) : buildProfitInfo(null)), [baseRow, profitInfos])
  const targetProfitInfo = useMemo(
    () => (targetRow ? profitInfos.get(targetRow.project_id) : buildProfitInfo(null)),
    [targetRow, profitInfos]
  )

  const rateGroupTitle = useMemo(() => {
    const baseLabel = rateBaseProjectId ? projectLabelMap?.get(rateBaseProjectId) || String(rateBaseProjectId) : '项目（基准）'
    const targetLabel = rateTargetProjectId
      ? projectLabelMap?.get(rateTargetProjectId) || String(rateTargetProjectId)
      : '项目（对比）'
    const baseV = rateBaseProjectId ? projectVersionMap?.[String(rateBaseProjectId)] : null
    const targetV = rateTargetProjectId ? projectVersionMap?.[String(rateTargetProjectId)] : null
    const base = baseV ? `${baseLabel}（V${baseV}）` : baseLabel
    const target = targetV ? `${targetLabel}（V${targetV}）` : targetLabel
    return `${target}较${base}变化率(%)`
  }, [projectLabelMap, projectVersionMap, rateBaseProjectId, rateTargetProjectId])

  const projClass = (idx) => (idx % 2 === 0 ? 'pcdt-proj-odd' : 'pcdt-proj-even')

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

  const [exportMode, setExportMode] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [resourceSel, setResourceSel] = useState({})
  const [costSel, setCostSel] = useState({})
  const [profitTierSel, setProfitTierSel] = useState({})

  const initExportSelection = () => {
    setResourceSel(() => {
      const out = {}
      RESOURCE_ROWS.forEach((r) => {
        const row = {}
        projectIds.forEach((id) => {
          row[String(id)] = true
        })
        out[String(r.key)] = row
      })
      return out
    })
    setCostSel(() => {
      const out = {}
      COST_ROWS.forEach((r) => {
        const row = {}
        projectIds.forEach((id) => {
          row[String(id)] = true
        })
        out[String(r.key)] = row
      })
      return out
    })
    setProfitTierSel(() => {
      const out = {}
      tierKeys.forEach((tierKey) => {
        const row = {}
        projectIds.forEach((id) => {
          row[String(id)] = true
        })
        out[String(tierKey)] = row
      })
      return out
    })
  }

  const clearExportSelection = () => {
    setResourceSel(() => buildMatrix({ rowKeys: RESOURCE_ROWS.map((r) => r.key), colKeys: projectIds, value: false }))
    setCostSel(() => buildMatrix({ rowKeys: COST_ROWS.map((r) => r.key), colKeys: projectIds, value: false }))
    setProfitTierSel(() => buildMatrix({ rowKeys: tierKeys, colKeys: projectIds, value: false }))
  }

  const toggleProjectSelectionAll = (catKey, projectId) => {
    const cat = String(catKey ?? '')
    const pid = String(projectId ?? '')
    if (exportMode !== 'custom') return
    if (!cat || !pid) return

    if (cat === 'resource') {
      setResourceSel((prev) =>
        toggleMatrixColumnAll({ prevMatrix: prev, rowKeys: RESOURCE_ROWS.map((r) => r.key), colKey: pid, defaultValue: true })
      )
      return
    }
    if (cat === 'cost') {
      setCostSel((prev) =>
        toggleMatrixColumnAll({ prevMatrix: prev, rowKeys: COST_ROWS.map((r) => r.key), colKey: pid, defaultValue: true })
      )
      return
    }
    if (cat === 'profit') {
      setProfitTierSel((prev) => toggleMatrixColumnAll({ prevMatrix: prev, rowKeys: tierKeys, colKey: pid, defaultValue: true }))
    }
  }

  const updateMatrixSel = (setter, rowKey, projectId, checked) => {
    setter((prev) => {
      const rk = String(rowKey ?? '')
      const pk = String(projectId ?? '')
      if (!rk || !pk) return prev
      const next = { ...(prev || {}) }
      const cur = next[rk] && typeof next[rk] === 'object' ? { ...next[rk] } : {}
      cur[pk] = !!checked
      next[rk] = cur
      return next
    })
  }

  const exportMenus = useMemo(() => {
    return [
      { key: 'all', label: '全部导出' },
      { key: 'custom', label: '自定义导出' }
    ]
  }, [])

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
    const exportColWidths = colWidthsResourceCost.slice(0, Math.max(0, colWidthsResourceCost.length - 4))
    const colCount = exportColWidths.length
    const totalRows = RESOURCE_ROWS.length + 2
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('资源对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })
    rowsArr[0][1] = makeCell('类别')
    merges.push({ r1: 1, c1: 2, r2: 1, c2: 3 })

    const groupStart = 4
    projectIds.forEach((id, idx) => {
      const label = projectLabelMap?.get(id) || String(id)
      const v = projectVersionMap?.[String(id)]
      const title = v ? `${label}（V${v}）` : `${label}（V）`
      const start = groupStart + idx * 4
      rowsArr[0][start - 1] = makeCell(title)
      merges.push({ r1: 1, c1: start, r2: 1, c2: start + 3 })
    })

    rowsArr[1][1] = makeCell('项目')
    rowsArr[1][2] = makeCell('单位')
    projectIds.forEach((id, idx) => {
      const start = groupStart + idx * 4
      rowsArr[1][start - 1] = makeCell(projectRemarkById?.[String(id)] ?? '')
      merges.push({ r1: 2, c1: start, r2: 2, c2: start + 3 })
    })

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

      projectIds.forEach((id, pIdx) => {
        const row = rowMap.get(id)
        const picker = RESOURCE_PICKERS[r.key]
        const isCurtailmentRate = r.key === 'curtailment_rate'
        const val = (() => {
          if (!picker) return null
          if (isWindSpeed) {
            const raw = findRawByCandidates({
              items: row?.home_metrics,
              candidates: picker.candidates,
              fallbackKeywords: picker.fallbackKeywords
            })
            return parseFirstNumberWithNote(raw).value
          }
          if (isCurtailmentRate) {
            const raw = findRawByCandidates({
              items: row?.home_metrics,
              candidates: picker.candidates,
              fallbackKeywords: picker.fallbackKeywords
            })
            return normalizePercentValue(raw)
          }
          return pickByCandidates({
            items: row?.home_metrics,
            candidates: picker.candidates,
            mode: picker.mode === 'number' ? 'number' : 'text',
            fallbackKeywords: picker.fallbackKeywords
          })
        })()

        const start = groupStart + pIdx * 4
        rowsArr[rowNo - 1][start - 1] = makeCell(formatCellValue(val))
        merges.push({ r1: rowNo, c1: start, r2: rowNo, c2: start + 3 })
        if (mode === 'custom') {
          const sel = !!resourceSel?.[String(r.key)]?.[String(id)]
          if (!sel) blankCellRange(rowsArr, rowNo, start, start + 3)
        }
      })

    })

    let out = { title: '资源对比', startRowGap: 0, colCount, rows: rowsArr, merges, colWidths: exportColWidths }
    if (mode === 'custom') {
      const keepCols = new Array(colCount).fill(true)
      projectIds.forEach((id, idx) => {
        const active = RESOURCE_ROWS.some((r) => (resourceSel?.[String(r.key)]?.[String(id)] ?? true) === true)
        if (active) return
        const start = groupStart + idx * 4
        for (let c = start; c <= start + 3; c += 1) keepCols[c - 1] = false
      })
      out = filterBlockCols(out, keepCols)

      const keepRows = new Array(totalRows).fill(true)
      RESOURCE_ROWS.forEach((r, idx) => {
        const any = projectIds.some((id) => resourceSel?.[String(r.key)]?.[String(id)])
        keepRows[2 + idx] = any
      })
      out = filterBlockRows(out, keepRows)
    }
    return out
  }

  const buildCostBlock = (mode) => {
    const exportColWidths = colWidthsResourceCost.slice(0, Math.max(0, colWidthsResourceCost.length - 4))
    const colCount = exportColWidths.length
    const totalRows = COST_ROWS.length + 2
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('成本对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })
    rowsArr[0][1] = makeCell('项目')
    merges.push({ r1: 1, c1: 2, r2: 2, c2: 2 })
    rowsArr[0][2] = makeCell('单位')
    merges.push({ r1: 1, c1: 3, r2: 2, c2: 3 })

    const groupStart = 4
    projectIds.forEach((id, idx) => {
      const label = projectLabelMap?.get(id) || String(id)
      const v = projectVersionMap?.[String(id)]
      const title = v ? `${label}（V${v}）` : `${label}（V）`
      const start = groupStart + idx * 4
      rowsArr[0][start - 1] = makeCell(title)
      merges.push({ r1: 1, c1: start, r2: 1, c2: start + 3 })
      ;['数量', '单价(万)', '总价(万)', '单位千瓦指标(元/kW)'].forEach((h, i) => {
        rowsArr[1][start - 1 + i] = makeCell(h)
      })
    })

    COST_ROWS.forEach((r, idx) => {
      const rowNo = 3 + idx
      rowsArr[rowNo - 1][1] = makeCell(r.label)
      rowsArr[rowNo - 1][2] = makeCell(r.unit)

      projectIds.forEach((id, pIdx) => {
        const item = COST_KEY_TO_ITEM[r.key] || ''
        const m = item ? costMaps.get(id) : null
        const row = m ? m.get(item) : null
        const isTotal = r.key === 'total'
        const isDerived = r.key === 'unit_kw_cost' || r.key === 'unit_kw_cost_wo_turbine'
        const qty = !isTotal && !isDerived ? row?.qty ?? null : null
        const unitPrice = !isTotal && !isDerived ? row?.unitPriceWan ?? null : null
        const total = isTotal ? row?.totalWan ?? null : !isTotal && !isDerived ? row?.totalWan ?? null : null
        const kw = isDerived ? row?.totalWan ?? null : isTotal ? row?.kwIndicatorYuanPerKw ?? null : row?.kwIndicatorYuanPerKw ?? null

        const start = groupStart + pIdx * 4
        rowsArr[rowNo - 1][start - 1] = makeCell(formatCellValue(qty))
        rowsArr[rowNo - 1][start - 1 + 1] = makeCell(formatCellValue(unitPrice))
        rowsArr[rowNo - 1][start - 1 + 2] = makeCell(formatCellValue(total))
        rowsArr[rowNo - 1][start - 1 + 3] = makeCell(formatCellValue(kw))

        if (mode === 'custom') {
          const sel = !!costSel?.[String(r.key)]?.[String(id)]
          if (!sel) blankCellRange(rowsArr, rowNo, start, start + 3)
        }
      })

    })

    let out = { title: '成本对比', startRowGap: 1, colCount, rows: rowsArr, merges, colWidths: exportColWidths }
    if (mode === 'custom') {
      const keepCols = new Array(colCount).fill(true)
      projectIds.forEach((id, idx) => {
        const active = COST_ROWS.some((r) => (costSel?.[String(r.key)]?.[String(id)] ?? true) === true)
        if (active) return
        const start = groupStart + idx * 4
        for (let c = start; c <= start + 3; c += 1) keepCols[c - 1] = false
      })
      out = filterBlockCols(out, keepCols)

      const keepRows = new Array(totalRows).fill(true)
      COST_ROWS.forEach((r, idx) => {
        const any = projectIds.some((id) => costSel?.[String(r.key)]?.[String(id)])
        keepRows[2 + idx] = any
      })
      out = filterBlockRows(out, keepRows)
    }
    return out
  }

  const buildProfitBlock = (mode) => {
    const tierCount = tierKeys.length
    const exportColWidths = colWidthsProfit.slice(0, Math.max(0, colWidthsProfit.length - tierCount))
    const colCount = exportColWidths.length
    const totalRows = PROFIT_ROWS.length + 2
    const rowsArr = Array.from({ length: totalRows }, () => Array.from({ length: colCount }, () => makeCell(null)))
    const merges = []

    rowsArr[0][0] = makeCell('收益对比')
    merges.push({ r1: 1, c1: 1, r2: totalRows, c2: 1 })
    rowsArr[0][1] = makeCell('项目')
    merges.push({ r1: 1, c1: 2, r2: 2, c2: 2 })
    rowsArr[0][2] = makeCell('单位')
    merges.push({ r1: 1, c1: 3, r2: 2, c2: 3 })

    const groupStart = 4
    projectIds.forEach((id, idx) => {
      const label = projectLabelMap?.get(id) || String(id)
      const v = projectVersionMap?.[String(id)]
      const title = v ? `${label}（V${v}）` : `${label}（V）`
      const start = groupStart + idx * tierCount
      rowsArr[0][start - 1] = makeCell(title)
      merges.push({ r1: 1, c1: start, r2: 1, c2: start + tierCount - 1 })
      tierKeys.forEach((tierKey, i) => {
        rowsArr[1][start - 1 + i] = makeCell(priceHeaders[i])
      })
    })

    const getLcoe = (row) => {
      const raw = findRawByCandidates({
        items: row?.home_metrics,
        candidates: [
          '度电成本（元/kWh）',
          '度电成本(元/kWh)',
          '度电成本',
          '度电成本（元/kwh）',
          '度电成本(元/kwh)'
        ],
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

    PROFIT_ROWS.forEach((r, idx) => {
      const rowNo = 3 + idx
      rowsArr[rowNo - 1][1] = makeCell(r.label)
      rowsArr[rowNo - 1][2] = makeCell(r.unit)

      projectIds.forEach((id, pIdx) => {
        const row = rowMap.get(id)
        const info = profitInfos.get(id) || buildProfitInfo(row)
        const start = groupStart + pIdx * tierCount
        tierKeys.forEach((tierKey, i) => {
          const v =
            r.key === 'lcoe' ? getLcoe(row) : pickFromProfit(info, tierKey, info.idx?.[r.key])
          rowsArr[rowNo - 1][start - 1 + i] = makeCell(formatCellValue(v))
          if (mode === 'custom') {
            const sel = !!profitTierSel?.[String(tierKey)]?.[String(id)]
            if (!sel) rowsArr[rowNo - 1][start - 1 + i] = makeCell(null)
          }
        })
      })

    })

    let out = { title: '收益对比', startRowGap: 1, colCount, rows: rowsArr, merges, colWidths: exportColWidths }
    if (mode === 'custom') {
      const keepCols = new Array(colCount).fill(true)
      projectIds.forEach((id, idx) => {
        const active = tierKeys.some((tierKey) => (profitTierSel?.[String(tierKey)]?.[String(id)] ?? true) === true)
        if (active) return
        const start = groupStart + idx * tierCount
        for (let c = start; c <= start + tierCount - 1; c += 1) keepCols[c - 1] = false
      })
      out = filterBlockCols(out, keepCols)
    }
    return out
  }

  const doExport = async (mode) => {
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

  const updateSelected = (itemKey, nextChecked, nextLockProjectId) => {
    const key = String(itemKey ?? '')
    if (!key) return
    const list = Array.isArray(selectedItems) ? selectedItems.slice() : []
    const exists = list.some((it) => String(it) === key)
    const nextList = nextChecked ? (exists ? list : [...list, key]) : exists ? list.filter((it) => String(it) !== key) : list
    if (typeof onSelectedItemsChange === 'function') onSelectedItemsChange(nextList)
    if (nextLockProjectId && typeof onLockProjectIdChange === 'function') onLockProjectIdChange(nextLockProjectId)
    if (!nextList.length && typeof onLockProjectIdChange === 'function') onLockProjectIdChange(null)
  }

  const renderDynamicCell = ({ itemKey, record, projectId, show }) => {
    const isItem = record?.rowType === 'item'
    if (!dynamicMode || !isItem || !show) return null
    const isLocked = lockProjectId && String(lockProjectId) !== String(projectId)
    const checked = selectedSet.has(String(itemKey ?? ''))
    return (
      <Checkbox
        checked={checked}
        disabled={isLocked}
        onChange={(e) => updateSelected(itemKey, e.target.checked, lockProjectId || projectId)}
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

  const renderProjectGroupHead = (projectId, idx, colSpan = 4) => {
    const label = projectLabelMap?.get(projectId) || String(projectId)
    const v = projectVersionMap?.[String(projectId)]
    const title = v ? `${label}（V${v}）` : `${label}（V）`
    return (
      <th key={String(projectId)} colSpan={colSpan} className={projClass(idx)}>
        <div className="pcdt-head">
          <div className="pcdt-head-title">{title}</div>
        </div>
      </th>
    )
  }

  if (projectCount < 2) return null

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
              <div className="vdtt-exportbar-tip">勾选控制：项目列组是否导出 + 该项目列组下该行/电价列是否导出</div>
            </div>
          </div>
        ) : null
      ) : (
        <div className="vdtt-exportbar">
          <div className="vdtt-exportbar-left">{exportActions}</div>
          {exportMode === 'custom' ? (
            <div className="vdtt-exportbar-tip">勾选控制：项目列组是否导出 + 该项目列组下该行/电价列是否导出</div>
          ) : null}
        </div>
      )}
      <TableHoverGlowOutline>
        <div className="vdtt-scroll">
          <table className="vdtt-table vdtt-resource">
            <colgroup>
              {colWidthsResourceCost.map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <tbody>
            <tr className="vdtt-head-main">
              <td className="vdtt-section vdtt-section-resource" rowSpan={RESOURCE_ROWS.length + 2}>
                资源对比
              </td>
              <th colSpan={2}>类别</th>
              {projectIds.map((id, idx) => (
                <th key={String(id)} colSpan={4} className={projClass(idx)}>
                  <div className="pcdt-head">
                    <div
                      className={`pcdt-head-title${exportMode === 'custom' ? ' pcdt-head-batch' : ''}`}
                      onClick={exportMode === 'custom' ? () => toggleProjectSelectionAll('resource', id) : undefined}
                    >
                      {(() => {
                        const label = projectLabelMap?.get(id) || String(id)
                        const v = projectVersionMap?.[String(id)]
                        const title = v ? `${label}（V${v}）` : `${label}（V）`
                        return title
                      })()}
                    </div>
                    {exportMode === 'custom' ? (
                      (() => {
                        const s = getMatrixColumnTriState({
                          matrix: resourceSel,
                          rowKeys: RESOURCE_ROWS.map((r) => r.key),
                          colKey: id,
                          defaultValue: true
                        })
                        return (
                          <Checkbox
                            checked={s.checked}
                            indeterminate={s.indeterminate}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setResourceSel((prev) =>
                                setMatrixColumnAll({
                                  prevMatrix: prev,
                                  rowKeys: RESOURCE_ROWS.map((r) => r.key),
                                  colKey: id,
                                  value: e.target.checked,
                                  defaultValue: true
                                })
                              )
                            }
                          />
                        )
                      })()
                    ) : null}
                  </div>
                </th>
              ))}
              <th colSpan={4} className="pcdt-rate">
                <div className="pcdt-head">
                  <div className="pcdt-head-title">{rateGroupTitle}</div>
                </div>
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              <th>项目</th>
              <th>单位</th>
              {projectIds.map((id, idx) => {
                const ver = projectVersionMap?.[String(id)] ?? null
                const canSave = canEditByRole && ver !== null && ver !== undefined && ver !== ''
                const value = projectRemarkById?.[String(id)] ?? ''
                return (
                  <th key={`sub-${String(id)}`} colSpan={4} className={projClass(idx)}>
                    <InlineRemarkCell
                      value={value}
                      canEdit={!!canSave}
                      placeholder="双击单元格添加备注"
                      onSave={async (text) => {
                        try {
                          await saveResourceProjectRemark(id, ver, text)
                          setProjectRemarkById((prev) => ({ ...(prev || {}), [String(id)]: text }))
                        } catch (e) {
                          if (e?.response?.status === 403) message.error('无编辑权限')
                          else message.error('保存失败')
                          throw e
                        }
                      }}
                    />
                  </th>
                )
              })}
              <th colSpan={4} className="pcdt-rate" />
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
                            toggleMatrixRowAll({ prevMatrix: prev, rowKey: r.key, colKeys: projectIds, defaultValue: true })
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
                          toggleMatrixRowAll({ prevMatrix: prev, rowKey: r.key, colKeys: projectIds, defaultValue: true })
                        )
                      }}
                    >
                      {label}
                    </td>
                  )
                })()}
                <td className="vdtt-unit">{r.unit}</td>
                {projectIds.map((id, idx) => {
                  const row = rowMap.get(id)
                  const picker = RESOURCE_PICKERS[r.key]
                  const isWindSpeed = r.key === 'wind_speed'
                  const isCurtailmentRate = r.key === 'curtailment_rate'
                  const val = (() => {
                    if (!picker) return null
                    if (isWindSpeed) {
                      const raw = findRawByCandidates({
                        items: row?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return parseFirstNumberWithNote(raw).value
                    }
                    if (isCurtailmentRate) {
                      const raw = findRawByCandidates({
                        items: row?.home_metrics,
                        candidates: picker.candidates,
                        fallbackKeywords: picker.fallbackKeywords
                      })
                      return normalizePercentValue(raw)
                    }
                    return pickByCandidates({
                      items: row?.home_metrics,
                      candidates: picker.candidates,
                      mode: picker.mode === 'number' ? 'number' : 'text',
                      fallbackKeywords: picker.fallbackKeywords
                    })
                  })()
                  return (
                    <td key={`v-${String(id)}`} colSpan={4} className={projClass(idx)}>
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
                              checked={!!resourceSel?.[String(r.key)]?.[String(id)]}
                              onChange={(e) => updateMatrixSel(setResourceSel, r.key, id, e.target.checked)}
                            />
                          </span>
                          <span style={{ textAlign: 'center' }}>{renderValueCell(val)}</span>
                        </span>
                      ) : (
                        renderValueCell(val)
                      )}
                    </td>
                  )
                })}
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
                      return normalizePercentValue(raw)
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
                      return normalizePercentValue(raw)
                    }
                    return pickByCandidates({
                      items: targetRow?.home_metrics,
                      candidates: picker.candidates,
                      mode: picker.mode === 'number' ? 'number' : 'text',
                      fallbackKeywords: picker.fallbackKeywords
                    })
                  })()
                  return (
                    <td colSpan={4} className="pcdt-rate">
                      {renderRateCell(baseVal, targetVal)}
                    </td>
                  )
                })()}
              </tr>
            ))}
          </tbody>
        </table>

        <table className="vdtt-table vdtt-cost">
          <colgroup>
            {colWidthsResourceCost.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            <tr className="vdtt-head-main">
              <td className="vdtt-section vdtt-section-cost" rowSpan={COST_ROWS.length + 2}>
                成本对比
              </td>
              <th rowSpan={2}>项目</th>
              <th rowSpan={2}>单位</th>
              {projectIds.map((id, idx) => (
                <th key={String(id)} colSpan={4} className={projClass(idx)}>
                  <div className="pcdt-head">
                    <div
                      className={`pcdt-head-title${exportMode === 'custom' ? ' pcdt-head-batch' : ''}`}
                      onClick={exportMode === 'custom' ? () => toggleProjectSelectionAll('cost', id) : undefined}
                    >
                      {(() => {
                        const label = projectLabelMap?.get(id) || String(id)
                        const v = projectVersionMap?.[String(id)]
                        const title = v ? `${label}（V${v}）` : `${label}（V）`
                        return title
                      })()}
                    </div>
                    {exportMode === 'custom' ? (
                      (() => {
                        const s = getMatrixColumnTriState({
                          matrix: costSel,
                          rowKeys: COST_ROWS.map((r) => r.key),
                          colKey: id,
                          defaultValue: true
                        })
                        return (
                          <Checkbox
                            checked={s.checked}
                            indeterminate={s.indeterminate}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setCostSel((prev) =>
                                setMatrixColumnAll({
                                  prevMatrix: prev,
                                  rowKeys: COST_ROWS.map((r) => r.key),
                                  colKey: id,
                                  value: e.target.checked,
                                  defaultValue: true
                                })
                              )
                            }
                          />
                        )
                      })()
                    ) : null}
                  </div>
                </th>
              ))}
              <th colSpan={4} className="pcdt-rate">
                <div className="pcdt-head">
                  <div className="pcdt-head-title">{rateGroupTitle}</div>
                </div>
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              {projectIds.map((id, idx) => (
                <Fragment key={String(id)}>
                  <th className={projClass(idx)}>数量</th>
                  <th className={projClass(idx)}>单价(万)</th>
                  <th className={projClass(idx)}>总价(万)</th>
                  <th className={projClass(idx)}>单位千瓦指标(元/kW)</th>
                </Fragment>
              ))}
              <th className="pcdt-rate">数量变化率</th>
              <th className="pcdt-rate">单价变化率</th>
              <th className="pcdt-rate">总价变化率</th>
              <th className="pcdt-rate">单位千瓦指标变化率</th>
            </tr>
            {COST_ROWS.map((r) => (
              <tr key={r.key}>
                <td
                  className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                  title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                  onClick={(e) => {
                    if (exportMode !== 'custom' || !e.ctrlKey) return
                    setCostSel((prev) =>
                      toggleMatrixRowAll({ prevMatrix: prev, rowKey: r.key, colKeys: projectIds, defaultValue: true })
                    )
                  }}
                >
                  {r.label}
                </td>
                <td className="vdtt-unit">{r.unit}</td>
                {projectIds.map((id, idx) => (
                  <Fragment key={String(id)}>
                    {(() => {
                      const item = COST_KEY_TO_ITEM[r.key] || ''
                      const m = item ? costMaps.get(id) : null
                      const row = m ? m.get(item) : null
                      const isTotal = r.key === 'total'
                      const isDerived = r.key === 'unit_kw_cost' || r.key === 'unit_kw_cost_wo_turbine'
                      const qty = !isTotal && !isDerived ? row?.qty ?? null : null
                      const unitPrice = !isTotal && !isDerived ? row?.unitPriceWan ?? null : null
                      const total = isTotal ? row?.totalWan ?? null : !isTotal && !isDerived ? row?.totalWan ?? null : null
                      const kw = isDerived ? row?.totalWan ?? null : isTotal ? row?.kwIndicatorYuanPerKw ?? null : row?.kwIndicatorYuanPerKw ?? null
                      const regionKey = projectRegionKeyMap?.[id] || ''
                      const avgMap = regionKey ? regionAvgMapByKey?.[regionKey] : null
                      const avgValue = avgMap?.[String(item ?? '')]?.avg_value
                      const dev = isDeviationHigh(kw, avgValue)
                      const kwCls = getDeviationClassName(kw, avgValue, dev)
                      return (
                        <>
                          <td className={projClass(idx)}>{renderValueCell(qty)}</td>
                          <td className={projClass(idx)}>{renderValueCell(unitPrice)}</td>
                          <td className={projClass(idx)}>
                            {(() => {
                              const exportOn = exportMode === 'custom'
                              const exportChecked = !!costSel?.[String(r.key)]?.[String(id)]
                              const dynamicOn =
                                dynamicMode && row?.rowType === 'item' && total !== null && total !== undefined && total !== ''
                              const cols = exportOn && dynamicOn ? '18px 18px 1fr' : exportOn || dynamicOn ? '18px 1fr' : null
                              if (!cols) return renderValueCell(total)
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
                                        onChange={(e) => updateMatrixSel(setCostSel, r.key, id, e.target.checked)}
                                      />
                                    </span>
                                  ) : null}
                                  {dynamicOn ? (
                                    <span style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                      {renderDynamicCell({
                                        itemKey: item,
                                        record: row,
                                        projectId: id,
                                        show: true
                                      })}
                                    </span>
                                  ) : null}
                                  <span style={{ textAlign: 'center' }}>{renderValueCell(total)}</span>
                                </span>
                              )
                            })()}
                          </td>
                          <td
                            className={`${projClass(idx)} ${kwCls}`.trim()}
                            {...attachDeviationTipHandlers(kw, avgValue, dev)}
                          >
                            {renderValueCell(kw)}
                          </td>
                        </>
                      )
                    })()}
                  </Fragment>
                ))}
                {(() => {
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
                  return (
                    <>
                      <td className="pcdt-rate">{renderRateCell(baseQty, targetQty)}</td>
                      <td className="pcdt-rate">{renderRateCell(baseUnitPrice, targetUnitPrice)}</td>
                      <td className="pcdt-rate">{renderRateCell(baseTotal, targetTotal)}</td>
                      <td className="pcdt-rate">{renderRateCell(baseKw, targetKw)}</td>
                    </>
                  )
                })()}
              </tr>
            ))}
          </tbody>
        </table>

        <table className="vdtt-table vdtt-profit">
          <colgroup>
            {colWidthsProfit.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            <tr className="vdtt-head-main">
              <td className="vdtt-section vdtt-section-profit" rowSpan={PROFIT_ROWS.length + 2}>
                收益对比
              </td>
              <th rowSpan={2}>项目</th>
              <th rowSpan={2}>单位</th>
              {projectIds.map((id, idx) => (
                <th key={String(id)} colSpan={tierKeys.length} className={projClass(idx)}>
                  <div className="pcdt-head">
                    <div
                      className={`pcdt-head-title${exportMode === 'custom' ? ' pcdt-head-batch' : ''}`}
                      onClick={exportMode === 'custom' ? () => toggleProjectSelectionAll('profit', id) : undefined}
                    >
                      {(() => {
                        const label = projectLabelMap?.get(id) || String(id)
                        const v = projectVersionMap?.[String(id)]
                        const title = v ? `${label}（V${v}）` : `${label}（V）`
                        return title
                      })()}
                    </div>
                    {exportMode === 'custom' ? (
                      (() => {
                        const s = getMatrixColumnTriState({
                          matrix: profitTierSel,
                          rowKeys: tierKeys,
                          colKey: id,
                          defaultValue: true
                        })
                        return (
                          <Checkbox
                            checked={s.checked}
                            indeterminate={s.indeterminate}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setProfitTierSel((prev) =>
                                setMatrixColumnAll({
                                  prevMatrix: prev,
                                  rowKeys: tierKeys,
                                  colKey: id,
                                  value: e.target.checked,
                                  defaultValue: true
                                })
                              )
                            }
                          />
                        )
                      })()
                    ) : null}
                  </div>
                </th>
              ))}
              <th colSpan={tierKeys.length} className="pcdt-rate">
                <div className="pcdt-head">
                  <div className="pcdt-head-title">{rateGroupTitle}</div>
                </div>
              </th>
            </tr>
            <tr className="vdtt-head-sub">
              {projectIds.map((id, idx) => (
                <Fragment key={String(id)}>
                  {priceHeaders.map((h, i) => (
                    <th key={`p-${String(id)}-${i}`} className={projClass(idx)}>
                      {exportMode === 'custom' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Checkbox
                            checked={!!profitTierSel?.[String(tierKeys[i])]?.[String(id)]}
                            onChange={(e) => updateMatrixSel(setProfitTierSel, tierKeys[i], id, e.target.checked)}
                          />
                          <span className="vdtt-head-wrap">{h}</span>
                        </span>
                      ) : (
                        <span className="vdtt-head-wrap">{h}</span>
                      )}
                    </th>
                  ))}
                </Fragment>
              ))}
              {priceHeaders.map((h, i) => (
                <th key={`r-${i}`} className="pcdt-rate">
                  <span className="vdtt-head-wrap">{`${h}变化率`}</span>
                </th>
              ))}
            </tr>
            {PROFIT_ROWS.map((r) => (
              <tr key={r.key}>
                <td
                  className={`vdtt-left${exportMode === 'custom' ? ' vdtt-row-batch' : ''}`}
                  title={exportMode === 'custom' ? 'Ctrl+点击：全选/全取消此行' : undefined}
                  onClick={(e) => {
                    if (exportMode !== 'custom' || !e.ctrlKey) return
                    setProfitTierSel((prev) => {
                      const all = tierKeys.every((tierKey) =>
                        projectIds.every((id) => (prev?.[String(tierKey)]?.[String(id)] ?? true) === true)
                      )
                      const nextVal = !all
                      let out = prev
                      tierKeys.forEach((tierKey) => {
                        out = setMatrixRowAll({
                          prevMatrix: out,
                          rowKey: tierKey,
                          colKeys: projectIds,
                          value: nextVal,
                          defaultValue: true
                        })
                      })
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
                      candidates: [
                        '度电成本（元/kWh）',
                        '度电成本(元/kWh)',
                        '度电成本',
                        '度电成本（元/kwh）',
                        '度电成本(元/kwh)'
                      ],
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

                  const baseValsForRate = tierKeys.map((tierKey) => {
                    if (r.key === 'lcoe') return getLcoe(baseRow)
                    return pickFromProfit(baseProfitInfo, tierKey, baseProfitInfo.idx?.[r.key])
                  })
                  const targetValsForRate = tierKeys.map((tierKey) => {
                    if (r.key === 'lcoe') return getLcoe(targetRow)
                    return pickFromProfit(targetProfitInfo, tierKey, targetProfitInfo.idx?.[r.key])
                  })

                  return (
                    <>
                      {projectIds.map((id, idx) => {
                        const row = rowMap.get(id)
                        const info = profitInfos.get(id) || buildProfitInfo(row)
                        const vals = tierKeys.map((tierKey) => {
                          if (r.key === 'lcoe') return getLcoe(row)
                          return pickFromProfit(info, tierKey, info.idx?.[r.key])
                        })
                        return (
                          <Fragment key={String(id)}>
                            {vals.map((v, i) => (
                              <td key={`${String(id)}-${i}`} className={projClass(idx)}>
                                {renderValueCell(v)}
                              </td>
                            ))}
                          </Fragment>
                        )
                      })}
                      {baseValsForRate.map((bv, i) => (
                        <td key={`rr-${i}`} className="pcdt-rate">
                          {renderRateCell(bv, targetValsForRate[i])}
                        </td>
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

export default ProjectCompareTemplateTable
