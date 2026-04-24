export function toggleSideAll({ prevSel, keys, side, defaultValue = true }) {
  const s = prevSel && typeof prevSel === 'object' ? prevSel : {}
  const list = Array.isArray(keys) ? keys : []
  const sk = String(side ?? '')
  if (sk !== 'base' && sk !== 'target') return s

  const keyList = list.map((k) => String(k ?? '')).filter(Boolean)
  if (!keyList.length) return s

  const isAll = keyList.every((k) => (s?.[k]?.[sk] ?? defaultValue) === true)
  const nextVal = !isAll

  const out = { ...s }
  keyList.forEach((k) => {
    const curRaw = out[k]
    const cur =
      curRaw && typeof curRaw === 'object' ? { base: curRaw.base ?? defaultValue, target: curRaw.target ?? defaultValue } : null
    const next = cur || { base: defaultValue, target: defaultValue }
    next[sk] = nextVal
    out[k] = next
  })

  return out
}

export function setSideAll({ prevSel, keys, side, value, defaultValue = true }) {
  const s = prevSel && typeof prevSel === 'object' ? prevSel : {}
  const list = Array.isArray(keys) ? keys : []
  const sk = String(side ?? '')
  if (sk !== 'base' && sk !== 'target') return s

  const keyList = list.map((k) => String(k ?? '')).filter(Boolean)
  if (!keyList.length) return s

  const nextVal = !!value
  const out = { ...s }
  keyList.forEach((k) => {
    const curRaw = out[k]
    const cur =
      curRaw && typeof curRaw === 'object' ? { base: curRaw.base ?? defaultValue, target: curRaw.target ?? defaultValue } : null
    const next = cur || { base: defaultValue, target: defaultValue }
    next[sk] = nextVal
    out[k] = next
  })

  return out
}

export function getSideTriState({ sel, keys, side, defaultValue = true }) {
  const s = sel && typeof sel === 'object' ? sel : {}
  const list = Array.isArray(keys) ? keys : []
  const sk = String(side ?? '')
  if (sk !== 'base' && sk !== 'target') return { any: false, all: false, checked: false, indeterminate: false }

  const keyList = list.map((k) => String(k ?? '')).filter(Boolean)
  if (!keyList.length) return { any: false, all: false, checked: false, indeterminate: false }

  let any = false
  let all = true
  for (const k of keyList) {
    const v = (s?.[k]?.[sk] ?? defaultValue) === true
    any = any || v
    all = all && v
  }
  return { any, all, checked: all, indeterminate: any && !all }
}

export function toggleMatrixRowAll({ prevMatrix, rowKey, colKeys, defaultValue = true }) {
  const s = prevMatrix && typeof prevMatrix === 'object' ? prevMatrix : {}
  const rk = String(rowKey ?? '')
  if (!rk) return s
  const cols = Array.isArray(colKeys) ? colKeys : []
  const ckList = cols.map((k) => String(k ?? '')).filter(Boolean)
  if (!ckList.length) return s

  const row = s?.[rk] && typeof s?.[rk] === 'object' ? s[rk] : {}
  const isAll = ckList.every((ck) => (row?.[ck] ?? defaultValue) === true)
  const nextVal = !isAll

  const out = { ...s }
  const nextRow = { ...(row || {}) }
  ckList.forEach((ck) => {
    nextRow[ck] = nextVal
  })
  out[rk] = nextRow
  return out
}

export function setMatrixRowAll({ prevMatrix, rowKey, colKeys, value, defaultValue = true }) {
  const s = prevMatrix && typeof prevMatrix === 'object' ? prevMatrix : {}
  const rk = String(rowKey ?? '')
  if (!rk) return s
  const cols = Array.isArray(colKeys) ? colKeys : []
  const ckList = cols.map((k) => String(k ?? '')).filter(Boolean)
  if (!ckList.length) return s

  const row = s?.[rk] && typeof s?.[rk] === 'object' ? s[rk] : {}
  const nextVal = !!value

  const out = { ...s }
  const nextRow = { ...(row || {}) }
  ckList.forEach((ck) => {
    nextRow[ck] = nextVal
  })
  out[rk] = nextRow
  return out
}

export function toggleMatrixColumnAll({ prevMatrix, rowKeys, colKey, defaultValue = true }) {
  const s = prevMatrix && typeof prevMatrix === 'object' ? prevMatrix : {}
  const rows = Array.isArray(rowKeys) ? rowKeys : []
  const ck = String(colKey ?? '')
  if (!ck) return s

  const rkList = rows.map((k) => String(k ?? '')).filter(Boolean)
  if (!rkList.length) return s

  const isAll = rkList.every((rk) => (s?.[rk]?.[ck] ?? defaultValue) === true)
  const nextVal = !isAll

  const out = { ...s }
  rkList.forEach((rk) => {
    const curRaw = out[rk]
    const cur = curRaw && typeof curRaw === 'object' ? { ...curRaw } : {}
    cur[ck] = nextVal
    out[rk] = cur
  })

  return out
}

export function setMatrixColumnAll({ prevMatrix, rowKeys, colKey, value, defaultValue = true }) {
  const s = prevMatrix && typeof prevMatrix === 'object' ? prevMatrix : {}
  const rows = Array.isArray(rowKeys) ? rowKeys : []
  const ck = String(colKey ?? '')
  if (!ck) return s

  const rkList = rows.map((k) => String(k ?? '')).filter(Boolean)
  if (!rkList.length) return s

  const nextVal = !!value
  const out = { ...s }
  rkList.forEach((rk) => {
    const curRaw = out[rk]
    const cur = curRaw && typeof curRaw === 'object' ? { ...curRaw } : {}
    cur[ck] = nextVal
    out[rk] = cur
  })

  return out
}

export function getMatrixColumnTriState({ matrix, rowKeys, colKey, defaultValue = true }) {
  const s = matrix && typeof matrix === 'object' ? matrix : {}
  const rows = Array.isArray(rowKeys) ? rowKeys : []
  const ck = String(colKey ?? '')
  if (!ck) return { any: false, all: false, checked: false, indeterminate: false }

  const rkList = rows.map((k) => String(k ?? '')).filter(Boolean)
  if (!rkList.length) return { any: false, all: false, checked: false, indeterminate: false }

  let any = false
  let all = true
  for (const rk of rkList) {
    const v = (s?.[rk]?.[ck] ?? defaultValue) === true
    any = any || v
    all = all && v
  }
  return { any, all, checked: all, indeterminate: any && !all }
}

export function buildMatrix({ rowKeys, colKeys, value }) {
  const rows = Array.isArray(rowKeys) ? rowKeys : []
  const cols = Array.isArray(colKeys) ? colKeys : []

  const rkList = rows.map((k) => String(k ?? '')).filter(Boolean)
  const ckList = cols.map((k) => String(k ?? '')).filter(Boolean)
  const nextVal = !!value

  const out = {}
  rkList.forEach((rk) => {
    const row = {}
    ckList.forEach((ck) => {
      row[ck] = nextVal
    })
    out[rk] = row
  })
  return out
}
