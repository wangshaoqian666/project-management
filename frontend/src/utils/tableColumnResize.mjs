const DEFAULT_MIN_WIDTH = 20
export const PROJECT_DETAIL_FIRST_COL_WIDTH = 20
export const PROJECT_DETAIL_COMPACT_TABLE_CLASS = 'project-detail-compact-table'
export const PROJECT_DETAIL_FIRST_COL_LOCK_STYLE = {
  width: `${PROJECT_DETAIL_FIRST_COL_WIDTH}px`,
  minWidth: `${PROJECT_DETAIL_FIRST_COL_WIDTH}px`,
  maxWidth: `${PROJECT_DETAIL_FIRST_COL_WIDTH}px`,
  paddingLeft: 4,
  paddingRight: 4
}
export const PROJECT_DETAIL_FIRST_COL_CELL_STYLE = {
  display: 'block',
  width: '100%',
  whiteSpace: 'normal',
  wordBreak: 'break-all',
  overflowWrap: 'anywhere',
  lineHeight: 1.1
}

function normalizeWidth(value, minWidth = DEFAULT_MIN_WIDTH) {
  const width = Number(value)
  if (!Number.isFinite(width)) return null
  return Math.max(minWidth, Math.round(width))
}

export function filterStoredWidths(storedWidths, validKeys, minWidth = DEFAULT_MIN_WIDTH) {
  if (!storedWidths || typeof storedWidths !== 'object') return {}
  const keySet = new Set(Array.isArray(validKeys) ? validKeys : [])
  const out = {}

  for (const [key, value] of Object.entries(storedWidths)) {
    if (!keySet.has(key)) continue
    const normalized = normalizeWidth(value, minWidth)
    if (normalized !== null) {
      out[key] = normalized
    }
  }

  return out
}

export function mergeStoredWidths(defaultWidths, storedWidths, validKeys, minWidth = DEFAULT_MIN_WIDTH) {
  return {
    ...(defaultWidths && typeof defaultWidths === 'object' ? defaultWidths : {}),
    ...filterStoredWidths(storedWidths, validKeys, minWidth)
  }
}

export function buildVersionedWidths(
  versionNos,
  { firstKey = 'header', firstWidth = 180, versionKeyPrefix = 'v', versionWidth = 160 } = {}
) {
  const out = { [firstKey]: firstWidth }
  const list = Array.isArray(versionNos) ? versionNos : []
  for (const v of list) {
    if (typeof v !== 'number') continue
    out[`${versionKeyPrefix}${v}`] = versionWidth
  }
  return out
}

export function applyColumnWidths(columns, widths, onResize, minWidth = DEFAULT_MIN_WIDTH) {
  return (Array.isArray(columns) ? columns : []).map((column) => {
    const key = typeof column?.key === 'string' ? column.key : null
    if (!key) return column

    const width = normalizeWidth(widths?.[key] ?? column.width, minWidth)
    if (width === null) return column

    return {
      ...column,
      width,
      onHeaderCell: (...args) => {
        const base = typeof column.onHeaderCell === 'function' ? (column.onHeaderCell(...args) || {}) : {}
        return {
          ...base,
          width,
          style: {
            ...(base.style || {})
          },
          onResize: (nextWidth) => onResize?.(key, normalizeWidth(nextWidth, minWidth) ?? width)
        }
      }
    }
  })
}

export function readColumnWidths(storageKey, validKeys, defaultWidths, minWidth = DEFAULT_MIN_WIDTH) {
  if (typeof window === 'undefined') {
    return { ...(defaultWidths || {}) }
  }

  try {
    const raw = window.localStorage.getItem(storageKey)
    const parsed = raw ? JSON.parse(raw) : {}
    return mergeStoredWidths(defaultWidths, parsed, validKeys, minWidth)
  } catch {
    return { ...(defaultWidths || {}) }
  }
}

export function writeColumnWidths(storageKey, widths, validKeys, minWidth = DEFAULT_MIN_WIDTH) {
  if (typeof window === 'undefined') return

  try {
    const filtered = filterStoredWidths(widths, validKeys, minWidth)
    window.localStorage.setItem(storageKey, JSON.stringify(filtered))
  } catch {
    return
  }
}
