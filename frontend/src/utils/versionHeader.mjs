import dayjs from 'dayjs'

export function formatUploadedAt(t) {
  const s = String(t || '').trim()
  if (!s) return '-'
  const d = dayjs(s)
  if (!d.isValid()) return '-'
  return d.format('YYYY-MM-DD HH:mm')
}

