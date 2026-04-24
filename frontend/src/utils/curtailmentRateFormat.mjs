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

const normalizePercentNumber = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null
  const hasPct = typeof raw === 'string' && raw.includes('%')
  const n = toNumber(raw) ?? parseFirstNumber(raw)
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  if (hasPct) return n
  if (n >= 0 && n <= 1) return n * 100
  return n
}

const parseCurtailmentTwoStage = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null
  const s = typeof raw === 'string' ? raw.trim() : String(raw).trim()
  if (!s) return null

  const normalized = s.replace(/\s+/g, '')
  const re =
    /前(\d+(?:\.\d+)?)年限电(-?(?:\d+\.?\d*|\.\d+))%?[,，]?后(\d+(?:\.\d+)?)年限电(-?(?:\d+\.?\d*|\.\d+))%?/u
  const m = normalized.match(re)
  if (!m) return null

  const x = Number(m[1])
  const n = Number(m[2])
  const y = Number(m[3])
  const mm = Number(m[4])

  if (![x, n, y, mm].every((v) => Number.isFinite(v))) return null
  return { x, y, n, m: mm }
}

export const formatCurtailmentRateForCompare = (raw) => {
  const twoStage = parseCurtailmentTwoStage(raw)
  if (twoStage) {
    const { x, y, n, m } = twoStage
    if (x === 20 && y === 0) return n
    if (x < 20 && y !== 0) return `${n}%(前${x}年)，${m}%(后${y}年)`
  }

  return normalizePercentNumber(raw)
}

