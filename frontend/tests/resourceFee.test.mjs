import assert from 'node:assert/strict'
import { extractResourceFeeWan, formatResourceFeeHintText } from '../src/utils/resourceFee.mjs'

{
  assert.equal(extractResourceFeeWan(null), 0)
  assert.equal(extractResourceFeeWan([]), 0)
}

{
  const cost = [{ header: '资源费（万元）', value: 0 }]
  assert.equal(extractResourceFeeWan(cost), 0)
}

{
  const cost = [{ header: '资源费(万元)', value: '100' }]
  assert.equal(extractResourceFeeWan(cost), 100)
}

{
  const cost = [{ header: '资源费', value: '12.50' }]
  assert.equal(extractResourceFeeWan(cost), 12.5)
}

{
  assert.equal(formatResourceFeeHintText(0), '（不含资源费）')
  assert.equal(formatResourceFeeHintText(null), '（不含资源费）')
  assert.equal(formatResourceFeeHintText(100), '（含资源费100万元）')
  assert.equal(formatResourceFeeHintText(12.5), '（含资源费12.5万元）')
  assert.equal(formatResourceFeeHintText(12.345), '（含资源费12.35万元）')
}

{
  assert.equal(formatResourceFeeHintText(0, 'loading'), '（资源费加载中）')
  assert.equal(formatResourceFeeHintText(0, 'error'), '（资源费获取失败）')
}

