import dayjs from 'dayjs'

export function formatWatermarkText(username, date = new Date()) {
  if (!username) return ''
  return `${username} ${dayjs(date).format('YYYY-MM-DD HH:mm')}`
}

