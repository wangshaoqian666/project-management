import { useEffect, useMemo, useState } from 'react'
import { formatWatermarkText } from '../utils/watermarkText.mjs'

function buildWatermarkDataUrl(text) {
  const cssWidth = 340
  const cssHeight = 240
  const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1))
  const canvas = document.createElement('canvas')
  canvas.width = cssWidth * dpr
  canvas.height = cssHeight * dpr

  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, cssWidth, cssHeight)
  ctx.font = "16px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', 'Liberation Sans', sans-serif"
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  ctx.translate(cssWidth / 2, cssHeight / 2)
  ctx.rotate((-25 * Math.PI) / 180)
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.strokeStyle = 'rgba(97, 95, 95, 0.14)'
  ctx.strokeText(text, 0, 0)

  ctx.shadowColor = 'rgba(124, 120, 120, 0.12)'
  ctx.shadowBlur = 2
  ctx.shadowOffsetX = 1
  ctx.shadowOffsetY = 1
  ctx.fillStyle = 'rgba(252, 252, 252, 0.32)'
  ctx.fillText(text, 0, 0)

  return canvas.toDataURL('image/png')
}

export default function Watermark({ username, enabled = true }) {
  const [minuteKey, setMinuteKey] = useState(() => Math.floor(Date.now() / 60000))

  useEffect(() => {
    if (!enabled || !username) return

    let intervalId = null
    const update = () => setMinuteKey(Math.floor(Date.now() / 60000))

    const now = new Date()
    const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds()
    const timeoutId = window.setTimeout(() => {
      update()
      intervalId = window.setInterval(update, 60000)
    }, Math.max(50, msToNextMinute))

    return () => {
      window.clearTimeout(timeoutId)
      if (intervalId) window.clearInterval(intervalId)
    }
  }, [enabled, username])

  const text = useMemo(() => {
    if (!enabled || !username) return ''
    return formatWatermarkText(username, new Date(minuteKey * 60000))
  }, [enabled, username, minuteKey])

  const dataUrl = useMemo(() => {
    if (!text) return ''
    return buildWatermarkDataUrl(text)
  }, [text])

  if (!enabled || !username || !dataUrl) return null

  return (
    <div
      className="app-watermark"
      style={{
        backgroundImage: `url(${dataUrl})`
      }}
    />
  )
}
