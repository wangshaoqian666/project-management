import React, { useCallback, useEffect, useRef, useState } from 'react'
import { computeOutlineRects } from '../../utils/tableHoverGlowOutline.mjs'

const roundRect = (r) => {
  if (!r) return r
  const left = Math.round(r.left)
  const top = Math.round(r.top)
  const width = Math.round(r.width)
  const height = Math.round(r.height)
  return { left, top, width, height }
}

const computeFromCell = (cell) => {
  if (!cell || !cell.isConnected) return { row: null, col: null }
  const row = cell.closest('tr')
  const table = cell.closest('table')
  if (!row || !table) return { row: null, col: null }
  const tableRect = table.getBoundingClientRect()
  const rowRect = row.getBoundingClientRect()
  const cellRect = cell.getBoundingClientRect()
  const out = computeOutlineRects({
    tableRect: roundRect(tableRect),
    rowRect: roundRect(rowRect),
    cellRect: roundRect(cellRect)
  })
  return out
}

const findCell = (target) => {
  if (!target) return null
  if (target instanceof HTMLElement) return target.closest('td,th')
  return null
}

export default function TableHoverGlowOutline({ children, className = '' }) {
  const rootRef = useRef(null)
  const activeCellRef = useRef(null)
  const rafRef = useRef(0)
  const [outline, setOutline] = useState({ row: null, col: null })

  const syncOutline = useCallback(() => {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0
      const next = computeFromCell(activeCellRef.current)
      setOutline((prev) => {
        const sameRow =
          prev.row &&
          next.row &&
          prev.row.left === next.row.left &&
          prev.row.top === next.row.top &&
          prev.row.width === next.row.width &&
          prev.row.height === next.row.height
        const sameCol =
          prev.col &&
          next.col &&
          prev.col.left === next.col.left &&
          prev.col.top === next.col.top &&
          prev.col.width === next.col.width &&
          prev.col.height === next.col.height
        if ((prev.row === null && next.row === null) || sameRow) {
          if ((prev.col === null && next.col === null) || sameCol) return prev
        }
        return next
      })
    })
  }, [])

  const clear = useCallback(() => {
    activeCellRef.current = null
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    setOutline({ row: null, col: null })
  }, [])

  useEffect(() => {
    const onResize = () => {
      if (!activeCellRef.current) return
      syncOutline()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
  }, [syncOutline])

  return (
    <div
      ref={rootRef}
      className={`thgo-scope ${className}`}
      onMouseMove={(e) => {
        const cell = findCell(e.target)
        if (!cell) return
        const root = rootRef.current
        if (!root) return
        if (!root.contains(cell)) return
        if (activeCellRef.current === cell) return
        activeCellRef.current = cell
        syncOutline()
      }}
      onMouseLeave={() => clear()}
      onScrollCapture={() => {
        if (!activeCellRef.current) return
        syncOutline()
      }}
    >
      {children}
      {outline.row ? (
        <div
          className="thgo-outline thgo-outline-row"
          style={{ left: outline.row.left, top: outline.row.top, width: outline.row.width, height: outline.row.height }}
        />
      ) : null}
      {outline.col ? (
        <div
          className="thgo-outline thgo-outline-col"
          style={{ left: outline.col.left, top: outline.col.top, width: outline.col.width, height: outline.col.height }}
        />
      ) : null}
    </div>
  )
}

