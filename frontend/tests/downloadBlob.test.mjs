import assert from 'node:assert/strict'
import { parseContentDispositionFilename } from '../src/utils/downloadBlob.mjs'

{
  const h = "attachment; filename*=UTF-8''%E5%AF%BC%E5%87%BA%E6%A8%A1%E6%9D%BF.xlsx"
  const name = parseContentDispositionFilename(h, 'fallback.xlsx')
  assert.equal(name, '导出模板.xlsx')
}

{
  const h = 'attachment; filename="hello.xlsx"'
  const name = parseContentDispositionFilename(h, 'fallback.xlsx')
  assert.equal(name, 'hello.xlsx')
}

{
  const h = 'attachment'
  const name = parseContentDispositionFilename(h, 'fallback.xlsx')
  assert.equal(name, 'fallback.xlsx')
}

console.log('[downloadBlob.test] ok')

