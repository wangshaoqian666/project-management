import assert from 'node:assert/strict'
import { computeOutlineRects } from '../src/utils/tableHoverGlowOutline.mjs'

const r = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height })

{
  const out = computeOutlineRects({
    tableRect: r(10, 20, 300, 200),
    rowRect: r(15, 80, 250, 22),
    cellRect: r(60, 80, 40, 22)
  })
  assert.deepEqual(out.row, { left: 10, top: 80, width: 300, height: 22 })
  assert.deepEqual(out.col, { left: 60, top: 20, width: 40, height: 200 })
}

{
  const out = computeOutlineRects({ tableRect: null, rowRect: null, cellRect: null })
  assert.deepEqual(out, { row: null, col: null })
}

