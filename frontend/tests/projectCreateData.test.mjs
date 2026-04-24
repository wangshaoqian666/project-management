import assert from 'node:assert/strict'
import { parseProfitRowsText } from '../src/utils/projectCreateData.mjs'

const headers = ['A', 'B', 'C']

{
  const rows = parseProfitRowsText(headers, '1,2,3\n4,5,6')
  assert.deepEqual(rows, [['1', '2', '3'], ['4', '5', '6']])
}

{
  const rows = parseProfitRowsText(headers, '1\t2\t3')
  assert.deepEqual(rows, [['1', '2', '3']])
}

{
  const rows = parseProfitRowsText(headers, '\n\n')
  assert.deepEqual(rows, [])
}

{
  let threw = false
  try {
    parseProfitRowsText(headers, '1,2')
  } catch (e) {
    threw = true
  }
  assert.equal(threw, true)
}
