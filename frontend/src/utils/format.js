export function formatCellValue(value) {
  if (value === null || value === undefined || value === '') return '-'

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    const rounded = Math.round((value + Number.EPSILON) * 100) / 100
    if (Math.abs(value - rounded) < 1e-12) return value
    return stripTrailingZeros(rounded.toFixed(2))
  }

  if (typeof value === 'string') {
    const s = value.trim()
    if (!s) return '-'
    if (!isNumericString(s)) return value
    const decimals = decimalPlaces(s)
    if (decimals <= 2) return value
    const n = Number(s)
    if (!Number.isFinite(n)) return value
    const rounded = Math.round((n + Number.EPSILON) * 100) / 100
    return stripTrailingZeros(rounded.toFixed(2))
  }

  return value
}

function isNumericString(s) {
  return /^-?\d+(\.\d+)?$/.test(s)
}

function decimalPlaces(s) {
  const idx = s.indexOf('.')
  if (idx === -1) return 0
  return s.length - idx - 1
}

function stripTrailingZeros(s) {
  return s.replace(/(\.\d*?[1-9])0+$/u, '$1').replace(/\.0+$/u, '')
}

