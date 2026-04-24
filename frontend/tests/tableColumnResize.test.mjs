import assert from 'node:assert/strict'
import {
  applyColumnWidths,
  buildVersionedWidths,
  filterStoredWidths,
  mergeStoredWidths,
  PROJECT_DETAIL_FIRST_COL_CELL_STYLE,
  PROJECT_DETAIL_FIRST_COL_WIDTH,
  PROJECT_DETAIL_COMPACT_TABLE_CLASS
} from '../src/utils/tableColumnResize.mjs'

{
  const columns = [
    { key: 'header', width: 260 },
    { key: 'v2', width: 160 }
  ]
  const widths = { header: 320, v2: 180 }
  const next = applyColumnWidths(columns, widths, () => {})

  assert.equal(next[0].width, 320)
  assert.equal(next[1].width, 180)
  assert.equal(typeof next[0].onHeaderCell, 'function')
}

{
  const stored = {
    header: 320,
    v2: 180,
    invalid: 'abc',
    missing: 90
  }
  const filtered = filterStoredWidths(stored, ['header', 'v2'])

  assert.deepEqual(filtered, { header: 320, v2: 180 })
}

{
  const merged = mergeStoredWidths(
    { header: 260, v2: 160 },
    { header: 320, old: 999 },
    ['header', 'v2']
  )

  assert.deepEqual(merged, { header: 320, v2: 160 })
}

{
  const widths = buildVersionedWidths([2, 1], { firstKey: 'header', firstWidth: 180, versionKeyPrefix: 'v', versionWidth: 160 })
  assert.deepEqual(widths, { header: 180, v2: 160, v1: 160 })
}

{
  assert.equal(PROJECT_DETAIL_FIRST_COL_WIDTH, 20)
}

{
  assert.equal(PROJECT_DETAIL_COMPACT_TABLE_CLASS, 'project-detail-compact-table')
}

{
  assert.equal(PROJECT_DETAIL_FIRST_COL_CELL_STYLE.whiteSpace, 'normal')
  assert.equal(PROJECT_DETAIL_FIRST_COL_CELL_STYLE.wordBreak, 'break-all')
  assert.equal(PROJECT_DETAIL_FIRST_COL_CELL_STYLE.overflowWrap, 'anywhere')
  assert.equal(PROJECT_DETAIL_FIRST_COL_CELL_STYLE.display, 'block')
}

{
  const columns = [{ key: 'header', width: 20 }]
  const widths = { header: 20 }
  const next = applyColumnWidths(columns, widths, () => {})
  assert.equal(next[0].width, 20)
}

{
  const columns = [{
    key: 'header',
    width: 20,
    onHeaderCell: () => ({
      className: 'project-detail-first-col',
      style: { minWidth: '20px', maxWidth: '20px' }
    })
  }]
  const widths = { header: 20 }
  const next = applyColumnWidths(columns, widths, () => {})
  const headerCell = next[0].onHeaderCell()

  assert.equal(headerCell.className, 'project-detail-first-col')
  assert.equal(headerCell.style.minWidth, '20px')
  assert.equal(headerCell.style.maxWidth, '20px')
  assert.equal(headerCell.width, 20)
}
