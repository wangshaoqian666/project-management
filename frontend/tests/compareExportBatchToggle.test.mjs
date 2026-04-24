import assert from 'node:assert/strict'
import {
  buildMatrix,
  getMatrixColumnTriState,
  getSideTriState,
  setMatrixRowAll,
  setMatrixColumnAll,
  setSideAll,
  toggleMatrixRowAll,
  toggleMatrixColumnAll,
  toggleSideAll
} from '../src/utils/compareExportBatchToggle.mjs'

{
  const prev = {}
  const out = toggleSideAll({ prevSel: prev, keys: ['a', 'b'], side: 'base', defaultValue: true })
  assert.deepEqual(out, {
    a: { base: false, target: true },
    b: { base: false, target: true }
  })
  assert.deepEqual(prev, {})
}

{
  const prev = { a: { base: false, target: true }, b: { base: false, target: false } }
  const out = toggleSideAll({ prevSel: prev, keys: ['a', 'b'], side: 'base', defaultValue: true })
  assert.deepEqual(out, {
    a: { base: true, target: true },
    b: { base: true, target: false }
  })
  assert.deepEqual(prev, { a: { base: false, target: true }, b: { base: false, target: false } })
}

{
  const prev = { r1: { p1: true }, r2: { p1: false } }
  const out = toggleMatrixColumnAll({ prevMatrix: prev, rowKeys: ['r1', 'r2'], colKey: 'p1', defaultValue: true })
  assert.deepEqual(out, { r1: { p1: true }, r2: { p1: true } })
  assert.deepEqual(prev, { r1: { p1: true }, r2: { p1: false } })
}

{
  const prev = { r1: { p1: true } }
  const out = toggleMatrixColumnAll({ prevMatrix: prev, rowKeys: ['r1', 'r2'], colKey: 'p1', defaultValue: true })
  assert.deepEqual(out, { r1: { p1: false }, r2: { p1: false } })
}

{
  const prev = { a: { base: true, target: true }, b: { base: true, target: false } }
  const out = setSideAll({ prevSel: prev, keys: ['a', 'b'], side: 'base', value: false, defaultValue: true })
  assert.deepEqual(out, { a: { base: false, target: true }, b: { base: false, target: false } })
}

{
  const prev = { r1: { p1: true }, r2: { p1: false } }
  const out = setMatrixColumnAll({ prevMatrix: prev, rowKeys: ['r1', 'r2'], colKey: 'p1', value: false, defaultValue: true })
  assert.deepEqual(out, { r1: { p1: false }, r2: { p1: false } })
}

{
  const s = getSideTriState({ sel: { a: { base: true }, b: { base: true } }, keys: ['a', 'b'], side: 'base', defaultValue: true })
  assert.deepEqual(s, { any: true, all: true, checked: true, indeterminate: false })
}

{
  const s = getSideTriState({ sel: { a: { base: true }, b: { base: false } }, keys: ['a', 'b'], side: 'base', defaultValue: true })
  assert.deepEqual(s, { any: true, all: false, checked: false, indeterminate: true })
}

{
  const s = getSideTriState({ sel: { a: { base: false }, b: { base: false } }, keys: ['a', 'b'], side: 'base', defaultValue: true })
  assert.deepEqual(s, { any: false, all: false, checked: false, indeterminate: false })
}

{
  const s = getMatrixColumnTriState({
    matrix: { r1: { p1: true }, r2: { p1: false } },
    rowKeys: ['r1', 'r2'],
    colKey: 'p1',
    defaultValue: true
  })
  assert.deepEqual(s, { any: true, all: false, checked: false, indeterminate: true })
}

{
  const prev = { r1: { p1: true, p2: true } }
  const out = toggleMatrixRowAll({ prevMatrix: prev, rowKey: 'r1', colKeys: ['p1', 'p2'], defaultValue: true })
  assert.deepEqual(out, { r1: { p1: false, p2: false } })
}

{
  const prev = { r1: { p1: true, p2: false } }
  const out = toggleMatrixRowAll({ prevMatrix: prev, rowKey: 'r1', colKeys: ['p1', 'p2'], defaultValue: true })
  assert.deepEqual(out, { r1: { p1: true, p2: true } })
}

{
  const prev = {}
  const out = setMatrixRowAll({ prevMatrix: prev, rowKey: 'r1', colKeys: ['p1', 'p2'], value: false, defaultValue: true })
  assert.deepEqual(out, { r1: { p1: false, p2: false } })
}

{
  const out = buildMatrix({ rowKeys: ['r1', 'r2'], colKeys: ['c1', 'c2'], value: false })
  assert.deepEqual(out, { r1: { c1: false, c2: false }, r2: { c1: false, c2: false } })
}

{
  const out = buildMatrix({ rowKeys: [1], colKeys: [2], value: true })
  assert.deepEqual(out, { '1': { '2': true } })
}

console.log('[compareExportBatchToggle.test] ok')
