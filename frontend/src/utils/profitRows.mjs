const hasMeaningfulCell = (v) => {
  if (v === null || v === undefined) return false
  if (typeof v === 'string') return Boolean(v.trim())
  return true
}

export function filterMeaningfulProfitRows(rows) {
  const list = Array.isArray(rows) ? rows : []
  return list.filter((row) => Array.isArray(row) && row.some(hasMeaningfulCell))
}

