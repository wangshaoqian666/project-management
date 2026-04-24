export function parseContentDispositionFilename(contentDisposition, fallbackName = 'export.xlsx') {
  const header = typeof contentDisposition === 'string' ? contentDisposition : ''
  const fallback = typeof fallbackName === 'string' && fallbackName.trim() ? fallbackName.trim() : 'export.xlsx'
  if (!header) return fallback

  const star = header.match(/filename\*\s*=\s*([^;]+)/i)
  if (star && star[1]) {
    const raw = star[1].trim().replace(/^["']|["']$/g, '')
    const m = raw.match(/^([^']*)'[^']*'(.*)$/)
    const encoded = m ? m[2] : raw
    try {
      const decoded = decodeURIComponent(encoded)
      if (decoded.trim()) return decoded.trim()
    } catch {}
  }

  const normal = header.match(/filename\s*=\s*([^;]+)/i)
  if (normal && normal[1]) {
    const name = normal[1].trim().replace(/^["']|["']$/g, '')
    if (name.trim()) return name.trim()
  }

  return fallback
}

export function downloadAxiosBlobResponse(response, fallbackName) {
  if (!response) throw new Error('response required')
  const data = response.data
  const headers = response.headers || {}
  const contentDisposition = headers['content-disposition'] || headers['Content-Disposition']

  const blob = new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = parseContentDispositionFilename(contentDisposition, fallbackName || 'export.xlsx')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

export async function getAxiosErrorMessage(error, fallback = '导出失败') {
  const f = typeof fallback === 'string' && fallback.trim() ? fallback.trim() : '导出失败'
  const resp = error?.response
  const data = resp?.data
  if (data && typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text()
      const s = typeof text === 'string' ? text.trim() : ''
      if (!s) return f
      const lower = s.slice(0, 2000).toLowerCase()
      if (lower.includes('<!doctype html') || lower.includes('<html')) {
        const title = s.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : ''
        if (cleanTitle) return `导出失败：${cleanTitle}`
        return '导出失败：后端返回HTML错误页，请查看后端控制台日志'
      }
      try {
        const j = JSON.parse(s)
        if (j && typeof j === 'object' && typeof j.error === 'string' && j.error.trim()) return j.error.trim()
      } catch {}
      return s
    } catch {}
  }

  const errMsg = resp?.data?.error
  if (typeof errMsg === 'string' && errMsg.trim()) return errMsg.trim()
  if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim()
  return f
}
