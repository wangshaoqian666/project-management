const VERSION = 'v1'

export function buildProjectPickerCollapsePrefsKey(userId) {
  const id = userId === null || userId === undefined || userId === '' ? 'anonymous' : String(userId)
  return `projectPicker:collapse:${VERSION}:user:${id}`
}

export function readUserIdFromStorage(storage) {
  try {
    const raw = storage?.getItem?.('user')
    if (!raw) return ''
    const user = JSON.parse(raw)
    const id = user?.id
    if (id === null || id === undefined || id === '') return ''
    return String(id)
  } catch {
    return ''
  }
}

export function readProjectPickerCollapsePrefs({ storage, userId }) {
  const key = buildProjectPickerCollapsePrefsKey(userId)
  try {
    const raw = storage?.getItem?.(key)
    if (!raw) return { enabled: false, openKeys: [] }
    const parsed = JSON.parse(raw)
    const enabled = !!parsed?.enabled
    const openKeys = Array.isArray(parsed?.openKeys) ? parsed.openKeys.map(String) : []
    return { enabled, openKeys }
  } catch {
    return { enabled: false, openKeys: [] }
  }
}

export function writeProjectPickerCollapsePrefs({ storage, userId, prefs }) {
  const key = buildProjectPickerCollapsePrefsKey(userId)
  const enabled = !!prefs?.enabled
  const openKeys = Array.isArray(prefs?.openKeys) ? prefs.openKeys.map(String) : []
  const value = JSON.stringify({ enabled, openKeys })
  storage?.setItem?.(key, value)
}

export function resolveDefaultActiveKeys({ enabled, openKeys, groupedItems }) {
  const groups = Array.isArray(groupedItems) ? groupedItems : []
  const all = []
  groups.forEach((g1) => {
    const children = Array.isArray(g1?.children) ? g1.children : []
    children.forEach((g2) => {
      const k = g2?.key
      if (k) all.push(String(k))
    })
  })

  if (!enabled) return all

  const allow = new Set(all)
  return (Array.isArray(openKeys) ? openKeys : []).map(String).filter((k) => allow.has(k))
}

