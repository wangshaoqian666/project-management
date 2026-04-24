export function normalizeBlock(block) {
  const colCount = Number(block?.colCount ?? 0)
  const rows = Array.isArray(block?.rows) ? block.rows : []
  const normalizedRows = rows.map((r) => {
    const row = Array.isArray(r) ? r : []
    const out = new Array(Math.max(0, colCount))
    for (let i = 0; i < out.length; i += 1) {
      const cell = row[i]
      if (cell && typeof cell === 'object' && 'v' in cell) out[i] = { v: cell.v ?? null }
      else out[i] = { v: null }
    }
    return out
  })
  return {
    title: block?.title ?? '',
    startRowGap: Number(block?.startRowGap ?? 0) || 0,
    colCount,
    rows: normalizedRows,
    merges: Array.isArray(block?.merges) ? block.merges.slice() : [],
    colWidths: Array.isArray(block?.colWidths) ? block.colWidths.slice() : undefined
  }
}

export function buildKeepMap(keepFlags) {
  const flags = Array.isArray(keepFlags) ? keepFlags : []
  const map = new Array(flags.length).fill(null)
  let next = 0
  for (let i = 0; i < flags.length; i += 1) {
    if (!flags[i]) continue
    map[i] = next
    next += 1
  }
  return { map, count: next }
}

function remapMerges(merges, rowMap, colMap) {
  const out = []
  const list = Array.isArray(merges) ? merges : []
  for (const m of list) {
    const r1 = Number(m?.r1) - 1
    const c1 = Number(m?.c1) - 1
    const r2 = Number(m?.r2) - 1
    const c2 = Number(m?.c2) - 1
    if (r1 < 0 || c1 < 0 || r2 < 0 || c2 < 0) continue
    const nr1 = rowMap?.[r1]
    const nc1 = colMap?.[c1]
    const nr2 = rowMap?.[r2]
    const nc2 = colMap?.[c2]
    if (nr1 === null || nr1 === undefined) continue
    if (nc1 === null || nc1 === undefined) continue
    if (nr2 === null || nr2 === undefined) continue
    if (nc2 === null || nc2 === undefined) continue
    if (nr1 > nr2 || nc1 > nc2) continue
    if (nr1 === nr2 && nc1 === nc2) continue
    out.push({ r1: nr1 + 1, c1: nc1 + 1, r2: nr2 + 1, c2: nc2 + 1 })
  }
  return out
}

export function filterBlockRows(block, keepRowFlags) {
  const b = normalizeBlock(block)
  const { map: rowMap, count: newRowCount } = buildKeepMap(keepRowFlags)
  const colMap = new Array(b.colCount).fill(null).map((_, i) => i)

  const newRows = []
  for (let i = 0; i < b.rows.length; i += 1) {
    const ni = rowMap[i]
    if (ni === null || ni === undefined) continue
    newRows.push(b.rows[i])
  }
  if (newRows.length !== newRowCount) {
    while (newRows.length < newRowCount) newRows.push(new Array(b.colCount).fill({ v: null }))
  }

  return {
    ...b,
    rows: newRows,
    merges: remapMerges(b.merges, rowMap, colMap)
  }
}

export function filterBlockCols(block, keepColFlags) {
  const b = normalizeBlock(block)
  const { map: colMap, count: newColCount } = buildKeepMap(keepColFlags)
  const rowMap = new Array(b.rows.length).fill(null).map((_, i) => i)

  const newRows = b.rows.map((row) => {
    const out = new Array(newColCount)
    for (let i = 0; i < row.length; i += 1) {
      const ni = colMap[i]
      if (ni === null || ni === undefined) continue
      out[ni] = row[i]
    }
    for (let i = 0; i < out.length; i += 1) {
      if (!out[i]) out[i] = { v: null }
    }
    return out
  })

  const newColWidths = Array.isArray(b.colWidths)
    ? b.colWidths.filter((_, i) => !!keepColFlags?.[i])
    : undefined

  return {
    ...b,
    colCount: newColCount,
    rows: newRows,
    merges: remapMerges(b.merges, rowMap, colMap),
    colWidths: newColWidths
  }
}

