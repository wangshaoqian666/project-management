export function parseProfitRowsText(headers, text) {
  const cols = Array.isArray(headers) ? headers.length : 0
  const raw = typeof text === 'string' ? text : ''
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0)

  if (lines.length === 0) return []
  if (cols <= 0) throw new Error('missing headers')

  return lines.map((line) => {
    const parts = (line.includes('\t') ? line.split('\t') : line.split(',')).map((p) => p.trim())
    if (parts.length !== cols) throw new Error('columns mismatch')
    return parts
  })
}
