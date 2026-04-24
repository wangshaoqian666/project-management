import assert from 'node:assert/strict'
import { filterBlockCols, filterBlockRows } from '../src/utils/compareTableExportModel.mjs'

function cell(v) {
  return { v }
}

function blockFixture() {
  return {
    title: '资源对比',
    startRowGap: 0,
    colCount: 4,
    rows: [
      [cell('H1'), cell('H2'), cell('H3'), cell('H4')],
      [cell('r1c1'), cell('r1c2'), cell('r1c3'), cell('r1c4')],
      [cell('r2c1'), cell('r2c2'), cell('r2c3'), cell('r2c4')],
      [cell('r3c1'), cell('r3c2'), cell('r3c3'), cell('r3c4')],
      [cell('r4c1'), cell('r4c2'), cell('r4c3'), cell('r4c4')]
    ],
    merges: [{ r1: 1, c1: 1, r2: 5, c2: 1 }],
    colWidths: [10, 20, 30, 40]
  }
}

{
  const b = blockFixture()
  const out = filterBlockRows(b, [true, true, false, true, true])
  assert.equal(out.rows.length, 4)
  assert.deepEqual(out.merges, [{ r1: 1, c1: 1, r2: 4, c2: 1 }])
  assert.equal(out.rows[0][0].v, 'H1')
  assert.equal(out.rows[1][0].v, 'r1c1')
  assert.equal(out.rows[2][0].v, 'r3c1')
  assert.equal(out.rows[3][0].v, 'r4c1')
}

{
  const b = blockFixture()
  const out = filterBlockCols(b, [true, false, true, false])
  assert.equal(out.colCount, 2)
  assert.equal(out.rows[0].length, 2)
  assert.deepEqual(out.colWidths, [10, 30])
  assert.deepEqual(out.merges, [{ r1: 1, c1: 1, r2: 5, c2: 1 }])
  assert.equal(out.rows[0][0].v, 'H1')
  assert.equal(out.rows[0][1].v, 'H3')
}

console.log('[compareTableExportModel.test] ok')

