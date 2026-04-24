export function computeOutlineRects({ tableRect, rowRect, cellRect }) {
  if (!tableRect || !rowRect || !cellRect) return { row: null, col: null }
  const rects = [tableRect, rowRect, cellRect]
  const ok = rects.every(
    (r) => Number.isFinite(r.left) && Number.isFinite(r.top) && Number.isFinite(r.width) && Number.isFinite(r.height)
  )
  if (!ok) return { row: null, col: null }

  return {
    row: { left: tableRect.left, top: rowRect.top, width: tableRect.width, height: rowRect.height },
    col: { left: cellRect.left, top: tableRect.top, width: cellRect.width, height: tableRect.height }
  }
}

