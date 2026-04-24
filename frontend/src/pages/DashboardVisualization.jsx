import { useEffect, useMemo, useState } from 'react'
import { Button, Card, Col, Divider, Row, Select, Space, Spin, Tabs, Tag, message } from 'antd'
import { getProjects, compareProjects, compareVersions } from '../services/api'
import BaseChart, { buildChartOption } from '../components/charts/BaseChart'
import CostComposition from '../components/visualization/CostComposition'
import ProfitStructure from '../components/visualization/ProfitStructure'
import VersionDiffTemplateTable from '../components/visualization/VersionDiffTemplateTable'
import ProjectCompareTemplateTable from '../components/visualization/ProjectCompareTemplateTable'
import ProjectPickerWithVersionDrawer from '../components/visualization/ProjectPickerWithVersionDrawer'
import SingleProjectVersionDrawer from '../components/visualization/SingleProjectVersionDrawer'
import VersionMetricPickerModal from '../components/visualization/VersionMetricPickerModal'
import ProjectMetricPickerModal from '../components/visualization/ProjectMetricPickerModal'
import DynamicCalcTableModal from '../components/visualization/DynamicCalcTableModal'
import { formatCellValue } from '../utils/format'
import { getProjectLocationRawFromHomeMetrics } from '../utils/projectLocationGrouping'
import { buildCostCompositionTableRows } from '../utils/costCompositionTable.mjs'
import { extractResourceFeeWan, formatResourceFeeHintText } from '../utils/resourceFee.mjs'

const TAB_ITEMS = [
  { key: 'single', label: '单项目单版本内部分析' },
  { key: 'versions', label: '单项目多版本对比分析' },
  { key: 'projects', label: '多项目多版本对比分析' }
]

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

const normalizeHeader = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .toLowerCase()

const WIND_SPEED_CANONICAL = '风速'
const WIND_SPEED_CANDIDATES = ['风速（m/s）', '风速(m/s)', '风速']
const PROJECT_RADAR_DEFAULT_LABELS = ['项目容量（万千瓦）', '建设投资（万元）', '风机台数', '风速', '发电小时数（h）']

const parseFirstNumber = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const s = typeof raw === 'string' ? raw.trim() : String(raw).trim()
  if (!s) return null
  const m = s.match(/-?(?:\d+\.?\d*|\.\d+)/)
  if (!m) return null
  const n = Number(m[0])
  return Number.isFinite(n) ? n : null
}

const isWindSpeedHeader = (header) => {
  const h = normalizeHeader(header)
  if (!h) return false
  const candidates = WIND_SPEED_CANDIDATES.map(normalizeHeader).filter(Boolean)
  if (candidates.includes(h)) return true
  return h.includes(normalizeHeader(WIND_SPEED_CANONICAL))
}

const parseMetricKey = (key) => {
  const s = String(key ?? '')
  const idx = s.indexOf('::')
  if (idx < 0) return { source: 'home', id: s }
  return { source: s.slice(0, idx), id: s.slice(idx + 2) }
}

const getHomeMetricValue = (row, header) => {
  const list = Array.isArray(row?.home_metrics) ? row.home_metrics : []
  if (String(header) === WIND_SPEED_CANONICAL) {
    const normalizedCandidates = WIND_SPEED_CANDIDATES.map(normalizeHeader).filter(Boolean)
    for (const c of normalizedCandidates) {
      const found = list.find((it) => normalizeHeader(it?.header) === c)
      if (!found) continue
      const v = toNumber(found?.value)
      return v !== null ? v : parseFirstNumber(found?.value)
    }
    const found = list.find((it) => normalizeHeader(it?.header).includes(normalizeHeader(WIND_SPEED_CANONICAL)))
    if (!found) return null
    const v = toNumber(found?.value)
    return v !== null ? v : parseFirstNumber(found?.value)
  }
  const item = list.find(it => String(it?.header) === String(header))
  return item ? item.value : null
}

const getCostMetricValue = (row, header) => {
  const list = Array.isArray(row?.cost_details) ? row.cost_details : []
  const item = list.find(it => String(it?.header) === String(header))
  return item ? item.value : null
}

const getProfitColumnSum = (row, colIdxOrHeader) => {
  const headers = Array.isArray(row?.profit_details?.headers) ? row.profit_details.headers : []
  const rows = Array.isArray(row?.profit_details?.rows) ? row.profit_details.rows : []
  if (!headers.length || !rows.length) return null
  const idx = (() => {
    const maybe = Number(colIdxOrHeader)
    if (Number.isInteger(maybe) && maybe >= 0 && maybe < headers.length) return maybe
    const header = String(colIdxOrHeader ?? '')
    if (!header) return null
    const i = headers.findIndex(h => String(h) === header)
    return i >= 0 ? i : null
  })()
  if (idx === null) return null
  const groupIdx = (() => {
    const i = headers.findIndex(h => String(h).includes('电价'))
    return i >= 0 ? i : 0
  })()
  if (idx === groupIdx) return null
  let sum = 0
  let found = false
  rows.forEach(r => {
    const v = toNumber(r?.[idx])
    if (v === null) return
    found = true
    sum += v
  })
  return found ? sum : null
}

const getMetricValueFromRow = (row, metricKey) => {
  const { source, id } = parseMetricKey(metricKey)
  if (source === 'home') return getHomeMetricValue(row, id)
  if (source === 'cost') return getCostMetricValue(row, id)
  if (source === 'profit') return getProfitColumnSum(row, id)
  return null
}

const getMetricLabelFromRow = (row, metricKey) => {
  const { source, id } = parseMetricKey(metricKey)
  if (source === 'home') return id
  if (source === 'cost') return id
  if (source === 'profit') {
    const headers = Array.isArray(row?.profit_details?.headers) ? row.profit_details.headers : []
    const idx = Number(id)
    if (Number.isInteger(idx) && idx >= 0 && idx < headers.length) return String(headers[idx] ?? `列${idx + 1}`)
    return String(id ?? '')
  }
  return String(metricKey ?? '')
}

const getMetricLabelFromKey = (metricKey) => {
  const { id } = parseMetricKey(metricKey)
  return String(id ?? '')
}

function DashboardVisualization({ embedded = false }) {
  const [activeTab, setActiveTab] = useState('single')
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(false)
  const [singleChartDrawn, setSingleChartDrawn] = useState(false)
  const [versionsChartDrawn, setVersionsChartDrawn] = useState(false)

  const [singleResult, setSingleResult] = useState(null)
  const [versionsResult, setVersionsResult] = useState(null)
  const [projectsResult, setProjectsResult] = useState(null)

  const [singleProjectId, setSingleProjectId] = useState(null)
  const [versionsProjectId, setVersionsProjectId] = useState(null)
  const [versionIds, setVersionIds] = useState([])
  const [selectedProjects, setSelectedProjects] = useState([])
  const [singleVersion, setSingleVersion] = useState(null)
  const [metricGroup, setMetricGroup] = useState('cost')
  const [versionMetricKeys, setVersionMetricKeys] = useState([])
  const [versionMetricCatalog, setVersionMetricCatalog] = useState(null)
  const [metricCatalogLoading, setMetricCatalogLoading] = useState(false)
  const [metricPickerOpen, setMetricPickerOpen] = useState(false)
  const [diffBaseVersion, setDiffBaseVersion] = useState(null)
  const [diffTargetVersion, setDiffTargetVersion] = useState(null)
  const [vdDynamicMode, setVdDynamicMode] = useState(false)
  const [vdLockSide, setVdLockSide] = useState(null)
  const [vdSelectedItems, setVdSelectedItems] = useState([])
  const [vdModalOpen, setVdModalOpen] = useState(false)
  const [vdModalItems, setVdModalItems] = useState([])
  const [vdDeviationEnabled, setVdDeviationEnabled] = useState(false)
  const [projectCompareView, setProjectCompareView] = useState('radar')
  const [projectRankMetric, setProjectRankMetric] = useState(null)
  const [projectRadarMetrics, setProjectRadarMetrics] = useState([])
  const [projectPickerOpen, setProjectPickerOpen] = useState(false)
  const [projectRadarPickerOpen, setProjectRadarPickerOpen] = useState(false)
  const [singleProjectPickerOpen, setSingleProjectPickerOpen] = useState(false)
  const [versionsProjectPickerOpen, setVersionsProjectPickerOpen] = useState(false)
  const [projectMetricSourceRows, setProjectMetricSourceRows] = useState(null)
  const [projectMetricLoading, setProjectMetricLoading] = useState(false)
  const [projectVersionMap, setProjectVersionMap] = useState({})
  const [rateBaseProjectId, setRateBaseProjectId] = useState(null)
  const [rateTargetProjectId, setRateTargetProjectId] = useState(null)
  const [projectTableLoading, setProjectTableLoading] = useState(false)
  const [projectTableError, setProjectTableError] = useState('')
  const [projectTableRows, setProjectTableRows] = useState([])
  const [pcDynamicMode, setPcDynamicMode] = useState(false)
  const [pcLockProjectId, setPcLockProjectId] = useState(null)
  const [pcSelectedItems, setPcSelectedItems] = useState([])
  const [pcModalOpen, setPcModalOpen] = useState(false)
  const [pcModalItems, setPcModalItems] = useState([])
  const [pcDeviationEnabled, setPcDeviationEnabled] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await getProjects()
        setProjects(data)
      } catch (e) {
        message.error('加载项目列表失败')
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (activeTab !== 'projects') {
      setProjectMetricSourceRows(null)
      setProjectMetricLoading(false)
      setPcDynamicMode(false)
      setPcLockProjectId(null)
      setPcSelectedItems([])
      setPcModalOpen(false)
      setPcModalItems([])
      setPcDeviationEnabled(false)
    }
  }, [activeTab])

  useEffect(() => {
    if (activeTab !== 'projects') return
    if (projectCompareView === 'radar') return
    setProjectCompareView('radar')
  }, [activeTab, projectCompareView])

  useEffect(() => {
    if (activeTab !== 'versions') return
    setVersionMetricKeys([])
    setVersionMetricCatalog(null)
    setDiffBaseVersion(null)
    setDiffTargetVersion(null)
    setVersionsChartDrawn(false)
    setVdDynamicMode(false)
    setVdLockSide(null)
    setVdSelectedItems([])
    setVdModalOpen(false)
    setVdModalItems([])
    setVdDeviationEnabled(false)
  }, [activeTab, versionsProjectId])

  useEffect(() => {
    if (activeTab !== 'versions') return
    setVdLockSide(null)
    setVdSelectedItems([])
    setVdModalOpen(false)
    setVdModalItems([])
  }, [activeTab, diffBaseVersion, diffTargetVersion])

  const projectOptions = useMemo(
    () => projects.map(p => ({ label: p.name, value: p.id })),
    [projects]
  )

  const projectLabelMap = useMemo(() => new Map(projectOptions.map(o => [o.value, o.label])), [projectOptions])
  const projectPickerItems = useMemo(() => {
    return (projects || []).map((p) => ({
      label: p.name,
      value: p.id,
      maxVersion: Number(p.current_version || 0),
      locationRaw: getProjectLocationRawFromHomeMetrics(p?.home_metrics)
    }))
  }, [projects])

  useEffect(() => {
    if (activeTab !== 'projects') return
    setPcLockProjectId(null)
    setPcSelectedItems([])
    setPcModalOpen(false)
    setPcModalItems([])
    const keep = new Set((selectedProjects || []).map((id) => String(id)))
    setProjectVersionMap((prev) => {
      const next = { ...(prev || {}) }
      Object.keys(next).forEach((k) => {
        if (!keep.has(k)) delete next[k]
      })
      return next
    })
    setProjectTableRows((prev) => (Array.isArray(prev) ? prev.filter((r) => keep.has(String(r?.project_id))) : []))
  }, [activeTab, selectedProjects])

  useEffect(() => {
    if (activeTab !== 'projects') return
    if (!selectedProjects.length) {
      setRateBaseProjectId(null)
      setRateTargetProjectId(null)
      return
    }
    setRateBaseProjectId((prev) => {
      if (prev && selectedProjects.includes(prev)) return prev
      return selectedProjects[0]
    })
  }, [activeTab, selectedProjects])

  useEffect(() => {
    if (activeTab !== 'projects') return
    if (selectedProjects.length < 2) {
      setRateTargetProjectId(null)
      return
    }
    const base = rateBaseProjectId && selectedProjects.includes(rateBaseProjectId) ? rateBaseProjectId : selectedProjects[0]
    setRateTargetProjectId((prev) => {
      if (prev && selectedProjects.includes(prev) && prev !== base) return prev
      return selectedProjects.find((id) => id !== base) || null
    })
  }, [activeTab, rateBaseProjectId, selectedProjects])

  useEffect(() => {
    if (activeTab !== 'projects') return
    setProjectMetricSourceRows(null)
  }, [activeTab, selectedProjects])

  useEffect(() => {
    if (activeTab !== 'versions') return
    if (!versionsProjectId) return
    const max = projects.find(p => p.id === versionsProjectId)?.current_version || 0
    if (!max) return
    let cancelled = false
    const run = async () => {
      setMetricCatalogLoading(true)
      try {
        const res = await compareVersions({
          project_id: versionsProjectId,
          version_ids: [max],
          fields: ['home_metrics', 'profit_details', 'cost_details']
        })
        const row = res.data?.[0] || null
        const home = Array.isArray(row?.home_metrics) ? row.home_metrics : []
        const cost = Array.isArray(row?.cost_details) ? row.cost_details : []
        const profitHeaders = Array.isArray(row?.profit_details?.headers) ? row.profit_details.headers : []
        const profitRows = Array.isArray(row?.profit_details?.rows) ? row.profit_details.rows : []
        const profitGroupIdx = (() => {
          const i = profitHeaders.findIndex(h => String(h).includes('电价'))
          return i >= 0 ? i : 0
        })()
        const profitNumericIndices = (() => {
          const idxs = []
          profitHeaders.forEach((h, i) => {
            if (i === profitGroupIdx) return
            const hasNumeric = profitRows.some(r => toNumber(r?.[i]) !== null)
            if (hasNumeric) idxs.push(i)
          })
          return idxs
        })()

        const homeOptions = Array.from(
          new Set(home.map(it => String(it?.header ?? '')).filter(Boolean))
        ).map(h => ({ label: h, value: `home::${h}` }))
        const costOptions = Array.from(
          new Set(cost.map(it => String(it?.header ?? '')).filter(Boolean))
        ).map(h => ({ label: h, value: `cost::${h}` }))
        const profitOptions = profitNumericIndices.map(i => ({
          label: String(profitHeaders[i] ?? `列${i + 1}`),
          value: `profit::${i}`
        }))

        if (cancelled) return
        setVersionMetricCatalog({ home: homeOptions, cost: costOptions, profit: profitOptions })
      } catch (e) {
        if (!cancelled) setVersionMetricCatalog({ home: [], cost: [], profit: [] })
      } finally {
        if (!cancelled) setMetricCatalogLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [activeTab, projects, versionsProjectId])

  useEffect(() => {
    if (!projectRadarPickerOpen) return
    if (activeTab !== 'projects') return
    if (projectMetricLoading) return
    if (selectedProjects.length < 2) return
    const hasFromResult =
      projectsResult?.type === 'projects' &&
      (projectsResult.rows || []).length &&
      (projectsResult.rows?.[0]?.home_metrics ||
        projectsResult.rows?.[0]?.profit_details ||
        projectsResult.rows?.[0]?.cost_details)
    if (hasFromResult) return
    if (projectMetricSourceRows !== null) return
    let cancelled = false
    const run = async () => {
      setProjectMetricLoading(true)
      try {
        const res = await compareProjects({
          project_ids: selectedProjects,
          fields: ['home_metrics', 'profit_details', 'cost_details']
        })
        if (!cancelled) setProjectMetricSourceRows(res.data || [])
      } catch (e) {
        if (!cancelled) setProjectMetricSourceRows([])
      } finally {
        setProjectMetricLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
      setProjectMetricLoading(false)
    }
  }, [
    activeTab,
    projectMetricSourceRows,
    projectRadarPickerOpen,
    projectsResult,
    selectedProjects
  ])

  const projectMetricCatalog = useMemo(() => {
    if (activeTab !== 'projects') return { home: [], profit: [], cost: [] }
    const rows = projectsResult?.type === 'projects' ? projectsResult.rows || [] : projectMetricSourceRows || []
    if (!rows.length) return { home: [], profit: [], cost: [] }

    const rowMap = new Map(rows.map(r => [r.project_id, r]))
    const orderedRows = selectedProjects.map(id => rowMap.get(id)).filter(Boolean)
    const list = orderedRows.length ? orderedRows : rows
    if (list.length < 2) return { home: [], profit: [], cost: [] }

    const intersectSets = (sets) => {
      if (!sets.length) return new Set()
      const base = new Set(sets[0])
      for (let i = 1; i < sets.length; i++) {
        const s = sets[i]
        for (const v of base) {
          if (!s.has(v)) base.delete(v)
        }
      }
      return base
    }

    const homePerProject = list.map(r => {
      const m = Array.isArray(r?.home_metrics) ? r.home_metrics : []
      return new Set(
        m.map(it => {
          const h = String(it?.header ?? '').trim()
          if (!h) return ''
          if (isWindSpeedHeader(h)) return WIND_SPEED_CANONICAL
          return h
        }).filter(Boolean)
      )
    })
    const costPerProject = list.map(r => {
      const m = Array.isArray(r?.cost_details) ? r.cost_details : []
      return new Set(m.map(it => String(it?.header ?? '')).filter(Boolean))
    })
    const profitPerProject = list.map(r => {
      const headers = Array.isArray(r?.profit_details?.headers) ? r.profit_details.headers : []
      const rows = Array.isArray(r?.profit_details?.rows) ? r.profit_details.rows : []
      const groupIdx = (() => {
        const i = headers.findIndex(h => String(h).includes('电价'))
        return i >= 0 ? i : 0
      })()
      const set = new Set()
      headers.forEach((h, i) => {
        if (i === groupIdx) return
        const label = String(h ?? '').trim()
        if (!label) return
        const hasNumeric = rows.some(rr => toNumber(rr?.[i]) !== null)
        if (hasNumeric) set.add(label)
      })
      return set
    })

    const homeCommon = intersectSets(homePerProject)
    const costCommon = intersectSets(costPerProject)
    const profitCommon = intersectSets(profitPerProject)

    const firstHome = Array.isArray(list[0]?.home_metrics) ? list[0].home_metrics : []
    const firstCost = Array.isArray(list[0]?.cost_details) ? list[0].cost_details : []
    const firstProfitHeaders = Array.isArray(list[0]?.profit_details?.headers) ? list[0].profit_details.headers : []
    const firstProfitGroupIdx = (() => {
      const i = firstProfitHeaders.findIndex(h => String(h).includes('电价'))
      return i >= 0 ? i : 0
    })()

    const home = Array.from(
      new Set(
        firstHome
          .map(it => {
            const h = String(it?.header ?? '').trim()
            if (!h) return ''
            if (isWindSpeedHeader(h)) return WIND_SPEED_CANONICAL
            return h
          })
          .filter(Boolean)
          .filter(h => homeCommon.has(h))
      )
    ).map(h => ({ label: h, value: `home::${h}` }))

    const cost = Array.from(
      new Set(firstCost.map(it => String(it?.header ?? '')).filter(Boolean).filter(h => costCommon.has(h)))
    ).map(h => ({ label: h, value: `cost::${h}` }))

    const profit = Array.from(
      new Set(
        firstProfitHeaders
          .map(h => String(h ?? '').trim())
          .filter(Boolean)
          .filter((h, i) => i !== firstProfitGroupIdx && profitCommon.has(h))
      )
    ).map(h => ({ label: h, value: `profit::${h}` }))

    return { home, profit, cost }
  }, [activeTab, projectMetricSourceRows, projectsResult, selectedProjects])

  const projectMetricLabelMap = useMemo(() => {
    const c = projectMetricCatalog || { home: [], profit: [], cost: [] }
    const list = [...(c.home || []), ...(c.profit || []), ...(c.cost || [])]
    return new Map(list.map(o => [o.value, o.label]))
  }, [projectMetricCatalog])

  useEffect(() => {
    if (activeTab !== 'projects') return
    const c = projectMetricCatalog || { home: [], profit: [], cost: [] }
    const all = [...(c.home || []), ...(c.profit || []), ...(c.cost || [])]
    const allowed = new Set(all.map(o => o.value))

    if ((!projectRankMetric || !allowed.has(projectRankMetric)) && all.length) setProjectRankMetric(all[0].value)

    const filtered = (Array.isArray(projectRadarMetrics) ? projectRadarMetrics : []).filter(k => allowed.has(k))
    const preferred = (() => {
      const seen = new Set()
      const out = []
      PROJECT_RADAR_DEFAULT_LABELS.forEach((label) => {
        const full = normalizeHeader(label)
        if (!full) return
        const exact = all.find((o) => normalizeHeader(o?.label) === full)
        const base = full.replace(/\(.*\)$/, '')
        const fuzzy =
          exact || (base && base !== full ? all.find((o) => normalizeHeader(o?.label).startsWith(base)) : null)
        if (!fuzzy) return
        const v = fuzzy.value
        if (!v || seen.has(v)) return
        seen.add(v)
        out.push(v)
      })
      return out
    })()
    const nextRadar = filtered.length ? filtered : preferred.length ? preferred : all.slice(0, 5).map(o => o.value)
    const same =
      nextRadar.length === projectRadarMetrics.length && nextRadar.every((v, i) => v === projectRadarMetrics[i])
    if (!same) setProjectRadarMetrics(nextRadar)
  }, [activeTab, projectMetricCatalog, projectRankMetric, projectRadarMetrics])

  const versionSelectOptions = useMemo(() => {
    if (versionsResult?.type !== 'versions') return []
    const sorted = [...(versionsResult.rows || [])].sort((a, b) => a.version - b.version)
    return sorted.map((r) => {
      const v = Number(r?.version)
      const feeWan = extractResourceFeeWan(r?.cost_details)
      const hint = formatResourceFeeHintText(feeWan, 'ready')
      return {
        label: (
          <span>
            {`v${Number.isFinite(v) ? v : ''}`}
            <span className="version-fee-hint">{hint}</span>
          </span>
        ),
        value: v
      }
    })
  }, [versionsResult])

  useEffect(() => {
    if (versionsResult?.type !== 'versions') return
    const sorted = [...(versionsResult.rows || [])].sort((a, b) => a.version - b.version)
    if (sorted.length < 2) return
    if (!diffBaseVersion) setDiffBaseVersion(sorted[0].version)
    if (!diffTargetVersion) setDiffTargetVersion(sorted[sorted.length - 1].version)
  }, [versionsResult, diffBaseVersion, diffTargetVersion])

  const handleRun = async () => {
    try {
      if (activeTab === 'projects') {
        setLoading(true)
        if (selectedProjects.length < 2) {
          message.warning('请选择至少2个项目进行对比')
          return
        }
        const rows = await Promise.all(
          selectedProjects.map(async (pid) => {
            const v = projectVersionMap?.[String(pid)] || null
            const res = await compareVersions({
              project_id: pid,
              version_ids: v ? [v] : [],
              fields: ['home_metrics', 'profit_details', 'cost_details']
            })
            const row = res.data?.[0] || null
            return {
              project_id: pid,
              project_name: projectLabelMap.get(pid) || String(pid),
              version: v || null,
              home_metrics: row?.home_metrics,
              cost_details: row?.cost_details,
              profit_details: row?.profit_details
            }
          })
        )
        setProjectsResult({ type: 'projects', rows })
        return
      }

      if (activeTab === 'versions') {
        if (!(versionsResult?.type === 'versions' && (versionsResult.rows || []).length)) {
          message.warning('请先选择项目及版本以加载表格数据')
          return
        }
        setVersionsChartDrawn(true)
        return
      }

      if (!(singleResult?.type === 'single' && singleResult.row)) {
        message.warning('请先选择项目及版本以加载表格数据')
        return
      }
      setSingleChartDrawn(true)
    } catch (e) {
      message.error('加载对比数据失败')
    } finally {
      setLoading(false)
    }
  }

  const chart = useMemo(() => {
    if (!(projectsResult?.type === 'projects')) return { option: null, title: '' }
    const rows = projectsResult.rows || []
      const getMetric = (row, metricKey) => toNumber(getMetricValueFromRow(row, metricKey))
      const getLabel = (metricKey) => projectMetricLabelMap.get(metricKey) || getMetricLabelFromKey(metricKey)

      if (projectCompareView === 'radar') {
        const dims = projectRadarMetrics.length ? projectRadarMetrics : []
        const indicators = dims.map(m => {
          const max = Math.max(
            0,
            ...rows.map(r => {
              const v = getMetric(r, m)
              return v === null ? 0 : v
            })
          )
          return { name: getLabel(m), max: max > 0 ? max * 1.1 : 1 }
        })
        const series = rows.map(r => ({
          name: r.project_name,
          value: dims.map(m => getMetric(r, m) ?? 0)
        }))
        return {
          title: '跨项目：综合指标雷达图',
          option: buildChartOption({ chartType: 'radar', indicators, series })
        }
      }

      const metric = projectRankMetric
      const list = rows
        .map(r => ({ name: r.project_name, value: getMetric(r, metric) }))
        .filter(r => r.value !== null)
        .sort((a, b) => b.value - a.value)
      const values = list.map(r => r.value)
      const max = values.length ? Math.max(...values) : null
      const min = values.length ? Math.min(...values) : null
      const categories = list.map(r => r.name)
      const series = [
        {
          name: getLabel(metric) || '指标',
          type: 'bar',
          label: { show: categories.length <= 30, position: 'right', formatter: (p) => formatCellValue(p.value) },
          data: list.map(r => ({
            value: r.value,
            itemStyle: {
              color: r.value === max ? '#52c41a' : r.value === min ? '#f5222d' : '#1677ff'
            }
          }))
        }
      ]
      return {
        title: '跨项目：单指标排名对比',
        option: buildChartOption({ chartType: 'bar', barLayout: 'horizontal', categories, series })
      }
  }, [projectMetricLabelMap, projectCompareView, projectRankMetric, projectRadarMetrics, projectsResult])

  const versionCharts = useMemo(() => {
    if (versionsResult?.type !== 'versions') return []
    const sorted = [...(versionsResult.rows || [])].sort((a, b) => a.version - b.version)
    const categories = sorted.map(r => `v${r.version}`)
    const labelRow = sorted[0] || null
    const keys = versionMetricKeys || []
    return keys.map(k => {
      const title = labelRow ? getMetricLabelFromRow(labelRow, k) : String(k)
      const series = [
        {
          name: title,
          type: 'line',
          data: sorted.map(r => toNumber(getMetricValueFromRow(r, k))),
          showSymbol: sorted.length <= 60,
          label: {
            show: sorted.length <= 20,
            formatter: (p) => formatCellValue(p.value)
          }
        }
      ]
      return {
        key: String(k),
        title,
        option: buildChartOption({ chartType: 'line', categories, series })
      }
    })
  }, [versionMetricKeys, versionsResult])

  return (
    <div>
      {!embedded && <h2 style={{ marginBottom: 24 }}>数据对比可视化看板</h2>}

      <Card style={{ marginBottom: 24 }}>
        <Tabs activeKey={activeTab} onChange={setActiveTab} items={TAB_ITEMS} />

        <Divider style={{ margin: '12px 0 20px' }} />

        <Row
          gutter={[16, 16]}
          align="top"
          style={activeTab === 'projects' ? { minHeight: 30 } : undefined}
        >
          {activeTab === 'projects' && (
            <>
              <Col span={10}>
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <Row gutter={8}>
                    <Col flex="auto">
                      <Button type="primary" block onClick={() => setProjectPickerOpen(true)}>
                        {`选择项目及版本（已选${selectedProjects.length}个）`}
                      </Button>
                    </Col>
                    <Col flex="140px">
                      <Button
                        type="primary"
                        danger={!!selectedProjects.length}
                        disabled={!selectedProjects.length}
                        block
                        onClick={() => {
                          setSelectedProjects([])
                          setProjectVersionMap({})
                          setProjectsResult(null)
                          setProjectTableRows([])
                          setProjectTableError('')
                          setProjectTableLoading(false)
                          setRateBaseProjectId(null)
                          setRateTargetProjectId(null)
                        }}
                      >
                        清除勾选
                      </Button>
                    </Col>
                  </Row>
                  {!!selectedProjects.length && (
                    <Space wrap size={[4, 4]}>
                      {selectedProjects.map(id => (
                        <Tag key={String(id)}>
                          {`${projectLabelMap.get(id) || id}${projectVersionMap?.[String(id)] ? `（V${projectVersionMap[String(id)]}）` : ''}`}
                        </Tag>
                      ))}
                    </Space>
                  )}
                </Space>
              </Col>
              <ProjectPickerWithVersionDrawer
                open={projectPickerOpen}
                title="选择项目及版本"
                items={projectPickerItems}
                valueProjectIds={selectedProjects}
                valueProjectVersionMap={projectVersionMap}
                minSelected={2}
                searchPlaceholder="搜索项目"
                onCancel={() => setProjectPickerOpen(false)}
                onConfirm={(payload) => {
                  const ids = Array.isArray(payload?.selectedProjectIds) ? payload.selectedProjectIds : []
                  const map = payload?.projectVersionMap && typeof payload.projectVersionMap === 'object' ? payload.projectVersionMap : {}
                  setSelectedProjects(ids)
                  setProjectVersionMap(map)
                  setProjectTableError('')
                  setProjectTableLoading(true)
                  setProjectTableRows([])
                  setPcDeviationEnabled(false)
                  ;(async () => {
                    try {
                      const rows = await Promise.all(
                        ids.map(async (pid) => {
                          const v = map?.[String(pid)] || null
                          const res = await compareVersions({
                            project_id: pid,
                            version_ids: v ? [v] : [],
                            fields: ['home_metrics', 'profit_details', 'cost_details', 'resource_project_remark']
                          })
                          const row = res.data?.[0] || null
                          return {
                            project_id: pid,
                            project_name: projectLabelMap.get(pid) || String(pid),
                            version: v || null,
                            home_metrics: row?.home_metrics,
                            cost_details: row?.cost_details,
                            profit_details: row?.profit_details,
                            resource_project_remark: row?.resource_project_remark
                          }
                        })
                      )
                      setProjectTableRows(rows)
                    } catch (e) {
                      setProjectTableError('加载项目对比数据失败')
                      message.error('加载项目对比数据失败')
                    } finally {
                      setProjectTableLoading(false)
                    }
                  })()
                  setProjectPickerOpen(false)
                }}
              />
              <ProjectMetricPickerModal
                open={projectRadarPickerOpen}
                onCancel={() => setProjectRadarPickerOpen(false)}
                onOk={(v) => {
                  setProjectRadarMetrics(Array.isArray(v) ? v : [])
                  setProjectRadarPickerOpen(false)
                }}
                catalog={projectMetricCatalog}
                valueKeys={projectRadarMetrics}
              />
            </>
          )}

          {activeTab === 'versions' && (
            <>
              <Col span={14}>
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <Row gutter={8}>
                    <Col flex="auto">
                      <Button type="primary" block onClick={() => setVersionsProjectPickerOpen(true)}>
                        {(() => {
                          if (!versionsProjectId) return '选择项目及版本'
                          const name = projectLabelMap.get(versionsProjectId) || String(versionsProjectId)
                          const vs = Array.isArray(versionIds) ? Array.from(new Set(versionIds)).sort((a, b) => a - b) : []
                          if (!vs.length) return `选择项目及版本（${name}）`
                          return `选择项目及版本（${name}：${vs.map(v => `v${v}`).join(', ')}）`
                        })()}
                      </Button>
                    </Col>
                    <Col flex="140px">
                      <Button
                        type="primary"
                        danger={!!versionsProjectId || !!versionIds.length}
                        disabled={!versionsProjectId && !versionIds.length}
                        block
                        onClick={() => {
                          setVersionsProjectId(null)
                          setVersionIds([])
                          setVersionsResult(null)
                          setVersionsChartDrawn(false)
                          setVersionMetricKeys([])
                          setVersionMetricCatalog(null)
                          setDiffBaseVersion(null)
                          setDiffTargetVersion(null)
                        }}
                      >
                        清除勾选
                      </Button>
                    </Col>
                  </Row>
                  <Row gutter={8}>
                    <Col flex="auto">
                      <Button
                        onClick={() => setMetricPickerOpen(true)}
                        loading={metricCatalogLoading}
                        disabled={!versionsProjectId}
                        block
                      >
                        {`选择指标（已选${versionMetricKeys.length}个）`}
                      </Button>
                    </Col>
                    <Col flex="auto">
                      <Button
                        type="primary"
                        onClick={handleRun}
                        loading={loading}
                        disabled={
                          !versionsProjectId ||
                          (Array.isArray(versionIds) ? versionIds.length : 0) < 2 ||
                          !versionMetricKeys.length
                        }
                        block
                      >
                        {!versionsProjectId ||
                        (Array.isArray(versionIds) ? versionIds.length : 0) < 2 ||
                        !versionMetricKeys.length
                          ? '绘制图表'
                          : '绘制指标版本折线图'}
                      </Button>
                    </Col>
                  </Row>
                </Space>
              </Col>
              <SingleProjectVersionDrawer
                open={versionsProjectPickerOpen}
                title="选择项目及版本"
                items={projectPickerItems}
                mode="multiple"
                minSelectedVersions={2}
                valueProjectId={versionsProjectId}
                valueVersions={versionIds}
                onCancel={() => setVersionsProjectPickerOpen(false)}
                onConfirm={(payload) => {
                  const pid = payload?.projectId ?? null
                  const vs = Array.isArray(payload?.versions) ? payload.versions : []
                  const projectChanged = pid !== versionsProjectId
                  setVersionsResult(null)
                  setVersionsProjectId(pid)
                  setVersionIds(vs)
                  if (projectChanged) {
                    setVersionMetricKeys([])
                    setVersionMetricCatalog(null)
                  }
                  setDiffBaseVersion(null)
                  setDiffTargetVersion(null)
                  setVersionsChartDrawn(false)
                  setVersionsProjectPickerOpen(false)
                  if (!pid || vs.length < 2) return
                  setLoading(true)
                  ;(async () => {
                    try {
                      const res = await compareVersions({
                        project_id: pid,
                        version_ids: vs,
                        fields: ['home_metrics', 'profit_details', 'cost_details', 'resource_project_remark']
                      })
                      setVersionsResult({ type: 'versions', rows: res.data })
                    } catch (e) {
                      message.error('加载对比数据失败')
                      setVersionsResult(null)
                    } finally {
                      setLoading(false)
                    }
                  })()
                }}
              />
            </>
          )}

          {activeTab === 'single' && (
            <>
              <Col span={12}>
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <Row gutter={8}>
                    <Col flex="auto">
                      <Button type="primary" block onClick={() => setSingleProjectPickerOpen(true)}>
                        {(() => {
                          if (!singleProjectId) return '选择项目及版本'
                          const name = projectLabelMap.get(singleProjectId) || String(singleProjectId)
                          if (!singleVersion) return `选择项目及版本（${name}）`
                          return `选择项目及版本（${name}：v${singleVersion}）`
                        })()}
                      </Button>
                    </Col>
                    <Col flex="140px">
                      <Button
                        type="primary"
                        danger={!!singleProjectId || !!singleVersion}
                        disabled={!singleProjectId && !singleVersion}
                        block
                        onClick={() => {
                          setSingleProjectId(null)
                          setSingleVersion(null)
                          setSingleResult(null)
                          setSingleChartDrawn(false)
                        }}
                      >
                        清除勾选
                      </Button>
                    </Col>
                  </Row>
                  <Row gutter={8}>
                    <Col flex="auto">
                      <Select
                        value={metricGroup}
                        onChange={(v) => {
                          setMetricGroup(v)
                          setSingleChartDrawn(false)
                        }}
                        options={[
                          { label: '成本构成', value: 'cost' },
                          { label: '收益结构', value: 'profit' }
                        ]}
                        style={{ width: '100%' }}
                      />
                    </Col>
                    <Col flex="auto">
                      <Button type="primary" onClick={handleRun} loading={loading} block>
                        {metricGroup === 'cost' ? '绘制成本饼状图' : '绘制收益结构柱状图'}
                      </Button>
                    </Col>
                  </Row>
                </Space>
              </Col>
              <SingleProjectVersionDrawer
                open={singleProjectPickerOpen}
                title="选择项目及版本"
                items={projectPickerItems}
                mode="single"
                valueProjectId={singleProjectId}
                valueVersion={singleVersion}
                onCancel={() => setSingleProjectPickerOpen(false)}
                onConfirm={(payload) => {
                  const pid = payload?.projectId ?? null
                  const v = payload?.version ?? null
                  const projectChanged = pid !== singleProjectId
                  setSingleResult(null)
                  setSingleProjectId(pid)
                  setSingleVersion(v)
                  setSingleChartDrawn(false)
                  setSingleProjectPickerOpen(false)
                  if (!pid || !v) return
                  setLoading(true)
                  ;(async () => {
                    try {
                      const res = await compareVersions({
                        project_id: pid,
                        version_ids: [v],
                        fields: ['cost_details', 'profit_details', 'home_metrics', 'cost_composition_remarks']
                      })
                      setSingleResult({ type: 'single', row: res.data?.[0] || null })
                    } catch (e) {
                      message.error('加载对比数据失败')
                      setSingleResult(null)
                    } finally {
                      setLoading(false)
                    }
                  })()
                }}
              />
            </>
          )}
        </Row>

        {activeTab === 'projects' && (
          <Row gutter={[16, 16]} align="top" style={{ marginTop: 8 }}>
            <Col span={10}>
              <Space direction="vertical" style={{ width: '100%' }} size={8}>
                <Row gutter={8}>
                  <Col flex="auto">
                    <Button
                      block
                      disabled={selectedProjects.length < 2}
                      loading={projectMetricLoading}
                      onClick={() => setProjectRadarPickerOpen(true)}
                    >
                      {`选择维度指标（雷达图，已选${projectRadarMetrics.length}个）`}
                    </Button>
                  </Col>
                  <Col flex="auto">
                    <Button
                      type="primary"
                      onClick={handleRun}
                      loading={loading}
                      disabled={selectedProjects.length < 2}
                      block
                    >
                      绘制雷达图
                    </Button>
                  </Col>
                </Row>
                {!!projectRadarMetrics.length && (
                  <Space wrap size={[4, 4]}>
                    {projectRadarMetrics.map(k => (
                      <Tag key={String(k)}>{projectMetricLabelMap.get(k) || getMetricLabelFromKey(k)}</Tag>
                    ))}
                  </Space>
                )}
              </Space>
            </Col>
          </Row>
        )}
      </Card>

      {activeTab === 'single' ? (
        singleResult?.type === 'single' && singleResult.row ? (
          metricGroup === 'cost' ? (
            <CostComposition
              projectId={singleProjectId}
              projectName={singleProjectId ? projectLabelMap.get(singleProjectId) || String(singleProjectId) : ''}
              versionId={singleVersion}
              costDetails={singleResult.row.cost_details}
              homeMetrics={singleResult.row.home_metrics}
              costCompositionRemarks={singleResult.row.cost_composition_remarks}
              showChart={singleChartDrawn}
            />
          ) : (
            <ProfitStructure profitDetails={singleResult.row.profit_details} showChart={singleChartDrawn} />
          )
        ) : (
          <Card title="可视化结果">
            <BaseChart option={null} loading={loading} height={420} />
          </Card>
        )
      ) : activeTab === 'versions' ? (
        <>
          {versionsChartDrawn && versionsResult?.type === 'versions' && versionCharts.length ? (
            versionCharts.map(c => (
              <Card key={c.key} title={c.title} style={{ marginBottom: 24 }}>
                <BaseChart option={c.option} loading={loading} height={320} />
              </Card>
            ))
          ) : (
            <Card title="可视化结果" style={{ marginBottom: 24 }}>
              <BaseChart option={null} loading={loading} height={320} />
            </Card>
          )}
          <Card
            title="版本差异"
            extra={
              <Space>
                <span>基准</span>
                <Select
                  value={diffBaseVersion}
                  onChange={setDiffBaseVersion}
                  options={versionSelectOptions}
                  style={{ width: 120 }}
                />
                <span>对比</span>
                <Select
                  value={diffTargetVersion}
                  onChange={setDiffTargetVersion}
                  options={versionSelectOptions}
                  style={{ width: 120 }}
                />
                <Button
                  onClick={() => {
                    setVdDeviationEnabled(true)
                    window.setTimeout(() => {
                      const any =
                        document.querySelector('.vdtt-cost .kw-dev-high-pos') ||
                        document.querySelector('.vdtt-cost .kw-dev-high-neg')
                      if (any) {
                        message.success('存在偏差超过15%的成本项')
                      } else {
                        message.success('各项成本与同地区其他项目偏差度均小于15%！')
                      }
                    }, 0)
                  }}
                  disabled={vdDeviationEnabled}
                >
                  成本偏差分析
                </Button>
                {!vdDynamicMode ? (
                  <Button
                    onClick={() => {
                      setVdDynamicMode(true)
                      setVdLockSide(null)
                      setVdSelectedItems([])
                    }}
                  >
                    灵动计算表
                  </Button>
                ) : (
                  <>
                    <Button
                      type="primary"
                      onClick={() => {
                        if (!vdSelectedItems.length) {
                          message.warning('请先勾选需要计算的项目')
                          return
                        }
                        if (!vdLockSide) {
                          message.warning('请在基准或对比列中勾选项目')
                          return
                        }

                        const rows = versionsResult?.type === 'versions' ? versionsResult.rows : []
                        const baseRow = Array.isArray(rows) ? rows.find((r) => r?.version === diffBaseVersion) : null
                        const targetRow = Array.isArray(rows) ? rows.find((r) => r?.version === diffTargetVersion) : null
                        const srcRow = vdLockSide === 'base' ? baseRow : targetRow
                        if (!srcRow) {
                          message.error('未找到对应版本数据')
                          return
                        }

                        const built = buildCostCompositionTableRows({
                          costDetails: Array.isArray(srcRow?.cost_details) ? srcRow.cost_details : [],
                          homeMetrics: Array.isArray(srcRow?.home_metrics) ? srcRow.home_metrics : []
                        })
                        const map = new Map((Array.isArray(built) ? built : []).map((r) => [String(r?.item ?? ''), r]))
                        const items = vdSelectedItems
                          .map((k) => map.get(String(k)))
                          .filter((r) => r?.rowType === 'item')
                          .map((r) => ({
                            item: r?.item ?? '',
                            unit: r?.unit ?? '',
                            qty: r?.qty ?? null,
                            unitPriceWan: r?.unitPriceWan ?? null,
                            totalWan: typeof r?.totalWan === 'number' ? r.totalWan : null,
                            kwIndicatorYuanPerKw: typeof r?.kwIndicatorYuanPerKw === 'number' ? r.kwIndicatorYuanPerKw : null
                          }))

                        setVdModalItems(items)
                        setVdModalOpen(true)
                      }}
                    >
                      确定
                    </Button>
                    <Button
                      onClick={() => {
                        setVdDynamicMode(false)
                        setVdLockSide(null)
                        setVdSelectedItems([])
                        setVdModalOpen(false)
                        setVdModalItems([])
                      }}
                    >
                      取消
                    </Button>
                  </>
                )}
                <span id="vd-export-slot" key="vd-export-slot" />
              </Space>
            }
          >
            <DynamicCalcTableModal
              open={vdModalOpen}
              title={`灵动计算表${vdLockSide === 'base' ? '（基准）' : vdLockSide === 'target' ? '（对比）' : ''}`}
              headerText={(() => {
                const name = versionsProjectId ? projectLabelMap.get(versionsProjectId) || String(versionsProjectId) : ''
                const ver = vdLockSide === 'base' ? diffBaseVersion : vdLockSide === 'target' ? diffTargetVersion : null
                if (!name && (ver === null || ver === undefined || ver === '')) return ''
                if (ver === null || ver === undefined || ver === '') return `${String(name)}部分成本小计表`
                return `${String(name)}V${String(ver)}部分成本小计表`
              })()}
              items={vdModalItems}
              onCancel={() => setVdModalOpen(false)}
            />
            <VersionDiffTemplateTable
              rows={versionsResult?.type === 'versions' ? versionsResult.rows : []}
              projectId={versionsProjectId}
              baseVersion={diffBaseVersion}
              targetVersion={diffTargetVersion}
              deviationEnabled={vdDeviationEnabled}
              dynamicMode={vdDynamicMode}
              lockSide={vdLockSide}
              onLockSideChange={setVdLockSide}
              selectedItems={vdSelectedItems}
              onSelectedItemsChange={setVdSelectedItems}
              exportSlotId="vd-export-slot"
            />
          </Card>
        </>
      ) : (
        <Card title={chart.title || '可视化结果'}>
          <BaseChart
            option={chart.option}
            loading={loading}
            height={activeTab === 'projects' && projectCompareView === 'radar' ? 520 : 420}
          />
          {activeTab === 'projects' && selectedProjects.length >= 2 ? (
            <>
              <Divider style={{ margin: '16px 0 12px' }} />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 8
                }}
              >
                <div style={{ fontWeight: 500 }}>详细数据对比</div>
                <Space>
                  <span>基准</span>
                  <Select
                    value={rateBaseProjectId}
                    onChange={(v) => {
                      setRateBaseProjectId(v)
                      if (v && rateTargetProjectId === v) {
                        const alt = selectedProjects.find((id) => id !== v) || null
                        setRateTargetProjectId(alt)
                      }
                    }}
                    options={selectedProjects.map((id) => {
                      const label = projectLabelMap.get(id) || String(id)
                      const v = projectVersionMap?.[String(id)]
                      return { label: v ? `${label}（V${v}）` : label, value: id }
                    })}
                    style={{ width: 220 }}
                  />
                  <span>对比</span>
                  <Select
                    value={rateTargetProjectId}
                    onChange={(v) => {
                      setRateTargetProjectId(v)
                      if (v && rateBaseProjectId === v) {
                        const alt = selectedProjects.find((id) => id !== v) || null
                        setRateBaseProjectId(alt)
                      }
                    }}
                    options={selectedProjects.map((id) => {
                      const label = projectLabelMap.get(id) || String(id)
                      const v = projectVersionMap?.[String(id)]
                      return { label: v ? `${label}（V${v}）` : label, value: id }
                    })}
                    style={{ width: 220 }}
                  />
                  <Button
                    onClick={() => {
                      setPcDeviationEnabled(true)
                      window.setTimeout(() => {
                        const any =
                          document.querySelector('.vdtt-cost .kw-dev-high-pos') ||
                          document.querySelector('.vdtt-cost .kw-dev-high-neg')
                        if (any) {
                          message.success('存在偏差超过15%的成本项')
                        } else {
                          message.success('各项成本与同地区其他项目偏差度均小于15%！')
                        }
                      }, 0)
                    }}
                    disabled={pcDeviationEnabled}
                  >
                    成本偏差分析
                  </Button>
                  {!pcDynamicMode ? (
                    <Button
                      onClick={() => {
                        setPcDynamicMode(true)
                        setPcLockProjectId(null)
                        setPcSelectedItems([])
                      }}
                    >
                      灵动计算表
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="primary"
                        onClick={() => {
                          if (!pcSelectedItems.length) {
                            message.warning('请先勾选需要计算的项目')
                            return
                          }
                          if (!pcLockProjectId) {
                            message.warning('请在某一项目列中勾选项目')
                            return
                          }

                          const srcRow = (Array.isArray(projectTableRows) ? projectTableRows : []).find(
                            (r) => String(r?.project_id) === String(pcLockProjectId)
                          )
                          if (!srcRow) {
                            message.error('未找到对应项目数据')
                            return
                          }

                          const built = buildCostCompositionTableRows({
                            costDetails: Array.isArray(srcRow?.cost_details) ? srcRow.cost_details : [],
                            homeMetrics: Array.isArray(srcRow?.home_metrics) ? srcRow.home_metrics : []
                          })
                          const map = new Map((Array.isArray(built) ? built : []).map((r) => [String(r?.item ?? ''), r]))
                          const items = pcSelectedItems
                            .map((k) => map.get(String(k)))
                            .filter((r) => r?.rowType === 'item')
                            .map((r) => ({
                              item: r?.item ?? '',
                              unit: r?.unit ?? '',
                              qty: r?.qty ?? null,
                              unitPriceWan: r?.unitPriceWan ?? null,
                              totalWan: typeof r?.totalWan === 'number' ? r.totalWan : null,
                              kwIndicatorYuanPerKw:
                                typeof r?.kwIndicatorYuanPerKw === 'number' ? r.kwIndicatorYuanPerKw : null
                            }))

                          setPcModalItems(items)
                          setPcModalOpen(true)
                        }}
                      >
                        确定
                      </Button>
                      <Button
                        onClick={() => {
                          setPcDynamicMode(false)
                          setPcLockProjectId(null)
                          setPcSelectedItems([])
                          setPcModalOpen(false)
                          setPcModalItems([])
                        }}
                      >
                        取消
                      </Button>
                    </>
                  )}
                  <span id="pc-export-slot" key="pc-export-slot" />
                </Space>
              </div>
              <DynamicCalcTableModal
                open={pcModalOpen}
                title={`灵动计算表${pcLockProjectId ? `（${projectLabelMap.get(pcLockProjectId) || String(pcLockProjectId)}）` : ''}`}
                headerText={(() => {
                  const name = pcLockProjectId ? projectLabelMap.get(pcLockProjectId) || String(pcLockProjectId) : ''
                  const ver = pcLockProjectId ? projectVersionMap?.[String(pcLockProjectId)] ?? null : null
                  if (!name && (ver === null || ver === undefined || ver === '')) return ''
                  if (ver === null || ver === undefined || ver === '') return `${String(name)}部分成本小计表`
                  return `${String(name)}V${String(ver)}部分成本小计表`
                })()}
                items={pcModalItems}
                onCancel={() => setPcModalOpen(false)}
              />
              {projectTableLoading ? (
                <div style={{ padding: '12px 0', textAlign: 'center' }}>
                  <Spin />
                </div>
              ) : projectTableError ? (
                <div style={{ padding: '12px 0', textAlign: 'center', color: '#cf1322' }}>{projectTableError}</div>
              ) : (
                <ProjectCompareTemplateTable
                  selectedProjectIds={selectedProjects}
                  projectLabelMap={projectLabelMap}
                  projectVersionMap={projectVersionMap}
                  rateBaseProjectId={rateBaseProjectId}
                  rateTargetProjectId={rateTargetProjectId}
                  projectRows={projectTableRows}
                  deviationEnabled={pcDeviationEnabled}
                  dynamicMode={pcDynamicMode}
                  lockProjectId={pcLockProjectId}
                  onLockProjectIdChange={setPcLockProjectId}
                  selectedItems={pcSelectedItems}
                  onSelectedItemsChange={setPcSelectedItems}
                  exportSlotId="pc-export-slot"
                />
              )}
            </>
          ) : null}
        </Card>
      )}

      <VersionMetricPickerModal
        open={metricPickerOpen}
        onCancel={() => setMetricPickerOpen(false)}
        onOk={(keys) => {
          setVersionMetricKeys(Array.isArray(keys) ? keys : [])
          setMetricPickerOpen(false)
        }}
        catalog={versionMetricCatalog || { home: [], profit: [], cost: [] }}
        valueKeys={versionMetricKeys}
      />
    </div>
  )
}

export default DashboardVisualization
