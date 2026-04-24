import assert from 'node:assert/strict'
import { filterMeaningfulProfitRows } from '../src/utils/profitRows.mjs'

{
  assert.deepEqual(filterMeaningfulProfitRows(null), [])
  assert.deepEqual(filterMeaningfulProfitRows(undefined), [])
  assert.deepEqual(filterMeaningfulProfitRows([]), [])
}

{
  const rows = [
    [],
    [null, undefined, ''],
    ['  ', null],
    [0, null, ''],
    [0.32, 'x', null]
  ]
  assert.equal(filterMeaningfulProfitRows(rows).length, 2)
  assert.deepEqual(filterMeaningfulProfitRows(rows)[0], [0, null, ''])
  assert.deepEqual(filterMeaningfulProfitRows(rows)[1], [0.32, 'x', null])
}

