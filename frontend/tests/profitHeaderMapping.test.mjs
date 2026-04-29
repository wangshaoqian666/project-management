import assert from 'node:assert/strict'
import { buildProfitHeaderIndexMap } from '../src/utils/profitHeaderMapping.mjs'

{
  const headers = [
    '电价(元/kWh)',
    '全投资后收益率(%)',
    '资本金收益率(%)',
    '7%反算-销售价格（万元）',
    '7%反算-销售利润（万元）',
    '7%反算-销售单价（元/kW）',
    '6%反算-销售价格（万元）',
    '6%反算-销售利润（万元）',
    '6%反算-销售单价（元/kW）',
    '5.5%反算-销售价格（万元）',
    '5.5%反算-销售利润（万元）',
    '5.5%反算-销售单价（元/kW）',
    '5%反算-销售价格（万元）',
    '5%反算-销售利润（万元）',
    '5%反算-销售单价（元/kW）'
  ]
  const idx = buildProfitHeaderIndexMap(headers)
  assert.equal(idx.p7_price, 3)
  assert.equal(idx.p7_profit, 4)
  assert.equal(idx.p7_unit_price, 5)
  assert.equal(idx.p6_price, 6)
  assert.equal(idx.p6_profit, 7)
  assert.equal(idx.p6_unit_price, 8)
  assert.equal(idx.p55_price, 9)
  assert.equal(idx.p55_profit, 10)
  assert.equal(idx.p55_unit_price, 11)
  assert.equal(idx.p5_price, 12)
  assert.equal(idx.p5_profit, 13)
  assert.equal(idx.p5_unit_price, 14)
}

{
  const headers = [
    '电价(元/kWh)',
    '全投资后收益率(%)',
    '资本金收益率(%)',
    '5.5%反算-销售价格（万元）',
    '5.5%反算-销售利润（万元）',
    '5.5%反算-销售单价（元/kW）'
  ]
  const idx = buildProfitHeaderIndexMap(headers)
  assert.equal(idx.p55_price, 3)
  assert.equal(idx.p55_profit, 4)
  assert.equal(idx.p55_unit_price, 5)
  assert.equal(idx.p5_price, -1)
  assert.equal(idx.p5_profit, -1)
  assert.equal(idx.p5_unit_price, -1)
}

{
  const headers = [
    '电价(元/kWh)',
    '7%反算 - 销售价格（万元）',
    '7%反算 — 销售利润（万元）',
    '7%反算－销售单价（元/kw）'
  ]
  const idx = buildProfitHeaderIndexMap(headers)
  assert.equal(idx.p7_price, 1)
  assert.equal(idx.p7_profit, 2)
  assert.equal(idx.p7_unit_price, 3)
}

{
  const headers = ['电价(元/kWh)', '7%反算售价（万元）', '7%销售利润（万元）', '6%反算售价(万元)', '6%销售利润(万元)']
  const idx = buildProfitHeaderIndexMap(headers)
  assert.equal(idx.p7_price, 1)
  assert.equal(idx.p7_profit, 2)
  assert.equal(idx.p7_unit_price, -1)
  assert.equal(idx.p6_price, 3)
  assert.equal(idx.p6_profit, 4)
  assert.equal(idx.p6_unit_price, -1)
}
