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

const formatWanNumber = (n) => {
  if (!Number.isFinite(n)) return '0'
  if (Number.isInteger(n)) return String(n)
  const fixed = n.toFixed(2)
  return fixed.replace(/\.?0+$/, '')
}

export function extractResourceFeeWan(costDetails) {
  const rows = Array.isArray(costDetails) ? costDetails : []
  const candidates = ['资源费(万元)', '资源费（万元）', '资源费']
  const normalizedCandidates = candidates.map(normalizeHeader)
  const found = rows.find((it) => normalizedCandidates.includes(normalizeHeader(it?.header)))
  const v = found ? toNumber(found?.value) : null
  return v === null ? 0 : v
}

export function formatResourceFeeHintText(feeWan, status = 'ready') {
  if (status === 'loading') return '（资源费加载中）'
  if (status === 'error') return '（资源费获取失败）'
  const n = Number(feeWan)
  if (!Number.isFinite(n) || n <= 0) return '（不含资源费）'
  return `（含资源费${formatWanNumber(n)}万元）`
}

