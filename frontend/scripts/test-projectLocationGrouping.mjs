import assert from 'node:assert/strict'

import { groupProjectItemsByLocation } from '../src/utils/projectLocationGrouping.js'

{
  const grouped = groupProjectItemsByLocation([
    { label: 'P1', value: 1, maxVersion: 1, locationRaw: '郴州' }
  ])
  const hunan = grouped.find((g) => g.key === '湖南省内项目')
  assert.ok(hunan, 'should have 湖南省内项目 group')
  const titles = (hunan.children || []).map((c) => c.title)
  assert.ok(titles.includes('郴州市'), `expected to include 郴州市, got: ${titles.join(',')}`)
}

console.log('OK')

