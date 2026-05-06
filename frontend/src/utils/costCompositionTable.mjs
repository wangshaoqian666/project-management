const normalizeHeader = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .toLowerCase()

const parseFirstNumber = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const s = typeof raw === 'string' ? raw.trim().replaceAll(',', '') : String(raw).trim().replaceAll(',', '')
  if (!s) return null
  const m = s.match(/-?(?:\d+\.?\d*|\.\d+)/)
  if (!m) return null
  const n = Number(m[0])
  return Number.isFinite(n) ? n : null
}

const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const s = v.trim().replaceAll(',', '')
    if (!s) return null
    const n = Number(s)
    if (Number.isFinite(n)) return n
    return parseFirstNumber(s)
  }
  return null
}

const roundInt = (n) => {
  if (n === null || n === undefined) return null
  if (!Number.isFinite(n)) return null
  return Math.round(n)
}

const round2 = (n) => {
  if (n === null || n === undefined) return null
  if (!Number.isFinite(n)) return null
  return Math.round((n + Number.EPSILON) * 100) / 100
}

const pickValue = (items, headerText) => {
  const h = normalizeHeader(headerText)
  const found = (Array.isArray(items) ? items : []).find((it) => normalizeHeader(it?.header) === h)
  return found ? toNumber(found?.value) : null
}

const pickText = (items, headerText) => {
  const h = normalizeHeader(headerText)
  const found = (Array.isArray(items) ? items : []).find((it) => normalizeHeader(it?.header) === h)
  const v = found?.value
  if (v === null || v === undefined || v === '') return ''
  return typeof v === 'string' ? v : String(v)
}

const COST_TOTAL_HEADER_MAP = {
  征租地费及征租地相关费: ['征租地（万元）', '征租地'],
  '手续办理费用+前期营销费': ['手续+前期营销费（万元）', '手续+前期营销费'],
  风机: ['风机（万元）', '风机'],
  塔筒: ['塔筒（万元）', '塔筒'],
  锚栓: ['锚栓（万元）', '锚栓'],
  箱变: ['箱变（万元）', '箱变'],
  牵引费: ['牵引费', '牵引费（万元）'],
  风机基础: ['风机基础（万元）', '风机基础'],
  吊装: ['吊装（万元）', '吊装'],
  新建道路: ['新建道路（万元）', '新建道路'],
  改造道路: ['改造道路（万元）', '改造道路'],
  平台: ['平台（万元）', '平台'],
  水保: ['水保（万元）', '水保'],
  集电线路: ['集电线路（万元）', '集电线路'],
  升压站: ['升压站（万元）', '升压站'],
  设计费: ['设计费（万元）', '设计费'],
  管理费: ['管理费（万元）', '管理费'],
  监理费: ['监理费（万元）', '监理费'],
  外送线路: ['外送（万元）', '外送', '外送线路（万元）', '外送线路'],
  清障: ['清障（万元）', '清障'],
  资源费: ['资源费（万元）', '资源费(万元)', '资源费'],
  汇集站分摊费: ['汇集站分摊费（万元）', '汇集站分摊费(万元)', '汇集站分摊费'],
  外线分摊费: ['外线分摊费（万元）', '外线分摊费(万元)', '外线分摊费'],
  不可预见费: ['不可预计费', '不可预计费（万元）', '不可预见费', '不可预见费（万元）'],
  合计: ['建设投资（万元）', '建设投资', '合计']
}

const pickCostTotalWan = (costDetails, item) => {
  const candidates = COST_TOTAL_HEADER_MAP[item] || [item]
  for (const headerText of candidates) {
    const v = pickValue(costDetails, headerText)
    if (v !== null) return v
  }
  return null
}

const HOME_METRIC_HEADER_MAP = {
  项目容量: ['项目容量', '项目容量（万千瓦）', '项目容量(万千瓦)', '项目容量（万kW）', '项目容量(万kW)'],
  风机台数: ['风机台数', '风机数量'],
  新建道路长度: ['新建道路长度', '新建道路（km）', '新建道路(km)'],
  改造道路长度: ['改造道路长度', '改造道路（km）', '改造道路(km)'],
  外送线路长度: ['外送线路长度', '外送长度长度（km）', '外送长度长度(km)', '外送长度（km）', '外送长度(km)']
}

const pickHomeMetricValue = (homeMetrics, logicalKey) => {
  const candidates = HOME_METRIC_HEADER_MAP[logicalKey] || [logicalKey]
  for (const headerText of candidates) {
    const v = pickValue(homeMetrics, headerText)
    if (v !== null) return v
  }
  return null
}

const pickKmValueFromItems = (items, keywordTexts) => {
  const keywords = (Array.isArray(keywordTexts) ? keywordTexts : [keywordTexts])
    .map((k) => normalizeHeader(k))
    .filter(Boolean)
  if (!keywords.length) return null

  const rows = Array.isArray(items) ? items : []
  for (const r of rows) {
    const h = normalizeHeader(r?.header)
    if (!h.includes('km')) continue
    if (!keywords.every((k) => h.includes(k))) continue
    const v = toNumber(r?.value)
    if (v !== null) return v
  }
  return null
}

const COST_ROW_DEFS = [
  { item: '征租地费及征租地相关费', unit: '项' },
  { item: '手续办理费用+前期营销费', unit: '项' },
  { item: '风机', unit: '万千瓦' },
  { item: '塔筒', unit: '项' },
  { item: '锚栓', unit: '项' },
  { item: '箱变', unit: '个' },
  { item: '牵引费', unit: '项' },
  { item: '风机基础', unit: '个' },
  { item: '吊装', unit: '台' },
  { item: '新建道路', unit: 'km' },
  { item: '改造道路', unit: 'km' },
  { item: '平台', unit: '个' },
  { item: '水保', unit: '项' },
  { item: '集电线路', unit: '项' },
  { item: '升压站', unit: '站' },
  { item: '设计费', unit: '项' },
  { item: '管理费', unit: '项' },
  { item: '监理费', unit: '项' },
  { item: '外送线路', unit: 'km' },
  { item: '清障', unit: '项' },
  { item: '不可预见费', unit: '项' },
  { item: '汇集站分摊费', unit: '项' },
  { item: '外线分摊费', unit: '项' },
  { item: '资源费', unit: '项' }
]

const buildBaseRow = ({
  item,
  unit,
  qty,
  totalWan,
  unitPriceWan,
  costPct,
  kwIndicatorYuanPerKw,
  remark,
  rowType
}) => ({
  key: item,
  item,
  unit: unit ?? '',
  qty: qty ?? null,
  unitPriceWan: unitPriceWan ?? null,
  totalWan: totalWan ?? null,
  costPct: costPct ?? null,
  kwIndicatorYuanPerKw: kwIndicatorYuanPerKw ?? null,
  remark: remark ?? '',
  rowType: rowType ?? 'item'
})

export function buildCostCompositionTableRows({ costDetails, homeMetrics, remarkOverrides }) {
  const remarkMap = remarkOverrides && typeof remarkOverrides === 'object' ? remarkOverrides : null
  const capacity = pickHomeMetricValue(homeMetrics, '项目容量')
  const turbineCount = pickHomeMetricValue(homeMetrics, '风机台数')
  const newRoadKm =
    pickHomeMetricValue(homeMetrics, '新建道路长度') ??
    pickKmValueFromItems(homeMetrics, ['新建道路']) ??
    pickKmValueFromItems(costDetails, ['新建道路'])
  const retroRoadKm =
    pickHomeMetricValue(homeMetrics, '改造道路长度') ??
    pickKmValueFromItems(homeMetrics, ['改造道路']) ??
    pickKmValueFromItems(costDetails, ['改造道路'])
  const outLineKm =
    pickHomeMetricValue(homeMetrics, '外送线路长度') ??
    pickKmValueFromItems(homeMetrics, ['外送长度']) ??
    pickKmValueFromItems(homeMetrics, ['外送']) ??
    pickKmValueFromItems(costDetails, ['外送长度']) ??
    pickKmValueFromItems(costDetails, ['外送'])

  const itemRows = COST_ROW_DEFS.map(({ item, unit }) => {
    let totalWan = pickCostTotalWan(costDetails, item)
    if ((item === '资源费' || item === '汇集站分摊费' || item === '外线分摊费') && totalWan === null) totalWan = 0
    let qty = null
    if (unit === '项' || unit === '站') qty = 1
    if (item === '风机') qty = capacity
    if (item === '箱变' || item === '风机基础' || item === '吊装' || item === '平台') qty = turbineCount
    if (item === '新建道路') qty = newRoadKm
    if (item === '改造道路') qty = retroRoadKm
    if (item === '外送线路') qty = outLineKm

    const unitPriceWan =
      item === '风机' || item === '新建道路' || item === '改造道路' || item === '外送线路' || unit === '个' || unit === '台'
        ? roundInt(qty && totalWan !== null ? totalWan / qty : null)
        : roundInt(qty && totalWan !== null ? totalWan / qty : null)

    const kwIndicatorYuanPerKw = roundInt(
      capacity && totalWan !== null ? totalWan / capacity : null
    )

    const baseRemark =
      pickText(costDetails, `${item}备注`) ||
      pickText(costDetails, `${item}说明`) ||
      ''
    const remark = remarkMap && Object.prototype.hasOwnProperty.call(remarkMap, item) ? remarkMap[item] : baseRemark

    return buildBaseRow({
      item,
      unit,
      qty,
      totalWan,
      unitPriceWan,
      kwIndicatorYuanPerKw,
      remark,
      rowType: 'item'
    })
  })

  const computedTotal = itemRows.reduce((sum, r) => sum + (r.totalWan ?? 0), 0)
  const totalWan = computedTotal

  const withPct = itemRows.map((r) => {
    const total = r.totalWan
    const pct = totalWan > 0 && typeof total === 'number' ? round2((total / totalWan) * 100) : null
    return { ...r, costPct: pct }
  })

  const windTotal = pickCostTotalWan(costDetails, '风机') ?? 0
  const towerTotal = pickCostTotalWan(costDetails, '塔筒') ?? 0

  const kwTotal = round2(capacity ? totalWan / capacity : null)
  const kwWithoutWind = round2(capacity ? (totalWan - windTotal - towerTotal) / capacity : null)
  const totalKwIndicatorYuanPerKw = roundInt(capacity && totalWan !== null ? totalWan / capacity : null)

  return [
    ...withPct,
    buildBaseRow({ item: '合计', unit: '', qty: null, totalWan, unitPriceWan: null, costPct: 100, kwIndicatorYuanPerKw: totalKwIndicatorYuanPerKw, remark: '', rowType: 'summary' }),
    buildBaseRow({ item: '单位千瓦造价（元/kW）', unit: '', qty: null, totalWan: kwTotal, unitPriceWan: null, kwIndicatorYuanPerKw: null, remark: '', rowType: 'derived' }),
    buildBaseRow({ item: '去除风机、塔筒单位千瓦造价（元/kW）', unit: '', qty: null, totalWan: kwWithoutWind, unitPriceWan: null, kwIndicatorYuanPerKw: null, remark: '', rowType: 'derived' })
  ]
}
