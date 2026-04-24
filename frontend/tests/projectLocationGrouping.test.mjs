import assert from 'node:assert/strict'
import { getProjectLocationRawFromHomeMetrics } from '../src/utils/projectLocationGrouping.js'

assert.equal(
  getProjectLocationRawFromHomeMetrics([
    { header: '项目所在地', value: '旧口径' },
    { header: '城市', value: '永州' },
    { header: '市县区', value: '蓝山县' }
  ]),
  '永州 蓝山县'
)

assert.equal(
  getProjectLocationRawFromHomeMetrics([{ header: '项目所在地', value: '永州' }]),
  '永州'
)

console.log('projectLocationGrouping.test.mjs passed')

