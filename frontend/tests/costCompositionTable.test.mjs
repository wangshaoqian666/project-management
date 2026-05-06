import assert from 'node:assert/strict'
import { buildCostCompositionTableRows } from '../src/utils/costCompositionTable.mjs'

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '征租地（万元）', value: 4457 },
      { header: '手续+前期营销费（万元）', value: 1936 },
      { header: '风机（万元）', value: 20741 },
      { header: '箱变（万元）', value: 834 },
      { header: '风机基础（万元）', value: 2489 },
      { header: '吊装（万元）', value: 1470 },
      { header: '平台（万元）', value: 880 },
      { header: '新建道路（万元）', value: 6530 },
      { header: '改造道路（万元）', value: 1200 },
      { header: '外送（万元）', value: 8535 },
      { header: '建设投资（万元）', value: 67040 },
      { header: '外送线路备注', value: '含间隔扩建' }
    ],
    homeMetrics: [
      { header: '项目容量', value: 13.02 },
      { header: '风机台数', value: 21 },
      { header: '新建道路长度', value: 22 },
      { header: '改造道路长度', value: 3.5 },
      { header: '外送线路长度', value: 40 }
    ]
  })

  const wind = rows.find((r) => r.item === '风机')
  assert.equal(wind.unit, '万千瓦')
  assert.equal(wind.qty, 13.02)
  assert.equal(wind.unitPriceWan, 1593)
  assert.equal(wind.kwIndicatorYuanPerKw, 1593)

  const transformer = rows.find((r) => r.item === '箱变')
  assert.equal(transformer.unit, '个')
  assert.equal(transformer.qty, 21)
  assert.equal(transformer.unitPriceWan, 40)

  const hoist = rows.find((r) => r.item === '吊装')
  assert.equal(hoist.unit, '台')
  assert.equal(hoist.qty, 21)
  assert.equal(hoist.unitPriceWan, 70)

  const newRoad = rows.find((r) => r.item === '新建道路')
  assert.equal(newRoad.unit, 'km')
  assert.equal(newRoad.qty, 22)
  assert.equal(newRoad.unitPriceWan, 297)
  assert.equal(newRoad.kwIndicatorYuanPerKw, 502)

  const outLine = rows.find((r) => r.item === '外送线路')
  assert.equal(outLine.qty, 40)
  assert.equal(outLine.remark, '含间隔扩建')
  assert.equal(outLine.costPct, 17.39)

  const total = rows.find((r) => r.item === '合计')
  assert.equal(total.totalWan, 49072)
  assert.equal(total.costPct, 100)

  const kwTotal = rows.find((r) => r.item === '单位千瓦造价（元/kW）')
  assert.equal(kwTotal.totalWan, 3768.97)
  assert.equal(kwTotal.costPct, null)

  const kwWithoutWind = rows.find((r) => r.item === '去除风机、塔筒单位千瓦造价（元/kW）')
  assert.equal(kwWithoutWind.totalWan, 2175.96)
  assert.equal(kwWithoutWind.costPct, null)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '清障（万元）', value: 100 },
      { header: '不可预见费（万元）', value: 200 },
      { header: '建设投资（万元）', value: 300 }
    ],
    homeMetrics: [
      { header: '项目容量', value: 10 },
      { header: '风机台数', value: 5 }
    ]
  })

  const items = rows.filter((r) => r.rowType === 'item').map((r) => r.item)
  assert.ok(items.includes('清障'))
  assert.ok(items.includes('汇集站分摊费'))
  assert.ok(items.includes('外线分摊费'))
  assert.ok(items.includes('资源费'))
  assert.ok(items.includes('不可预见费'))
  assert.ok(items.indexOf('清障') < items.indexOf('不可预见费'))
  assert.ok(items.indexOf('不可预见费') < items.indexOf('汇集站分摊费'))
  assert.ok(items.indexOf('汇集站分摊费') < items.indexOf('外线分摊费'))
  assert.ok(items.indexOf('外线分摊费') < items.indexOf('资源费'))

  const hub = rows.find((r) => r.item === '汇集站分摊费')
  assert.ok(hub)
  assert.equal(hub.totalWan, 0)

  const outline = rows.find((r) => r.item === '外线分摊费')
  assert.ok(outline)
  assert.equal(outline.totalWan, 0)

  const rf = rows.find((r) => r.item === '资源费')
  assert.ok(rf)
  assert.equal(rf.totalWan, 0)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '风机（万元）', value: 200 },
      { header: '塔筒（万元）', value: 50 },
      { header: '清障（万元）', value: 100 },
      { header: '建设投资（万元）', value: 1000 }
    ],
    homeMetrics: [{ header: '项目容量', value: 10 }]
  })

  const total = rows.find((r) => r.item === '合计')
  assert.equal(total.totalWan, 350)

  const kwWithoutWindAndTower = rows.find((r) => r.item === '去除风机、塔筒单位千瓦造价（元/kW）')
  assert.equal(kwWithoutWindAndTower.totalWan, 10)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '清障（万元）', value: 100 },
      { header: '汇集站分摊费（万元）', value: 10 },
      { header: '外线分摊费（万元）', value: 20 },
      { header: '资源费（万元）', value: 500 },
      { header: '不可预见费（万元）', value: 200 },
      { header: '建设投资（万元）', value: 1000 }
    ],
    homeMetrics: [{ header: '项目容量', value: 10 }]
  })

  const total = rows.find((r) => r.item === '合计')
  assert.equal(total.totalWan, 830)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '风机（万元）', value: 20741 },
      { header: '外送（万元）', value: 8535 },
      { header: '建设投资（万元）', value: 67040 }
    ],
    homeMetrics: [
      { header: '项目容量（万千瓦）', value: 13.02 },
      { header: '外送长度长度（km）', value: 40 },
      { header: '新建道路（km）', value: 22 },
      { header: '改造道路（km）', value: 3.5 }
    ]
  })

  const wind = rows.find((r) => r.item === '风机')
  assert.equal(wind.qty, 13.02)

  const outLine = rows.find((r) => r.item === '外送线路')
  assert.equal(outLine.qty, 40)

  const newRoad = rows.find((r) => r.item === '新建道路')
  assert.equal(newRoad.qty, 22)

  const retroRoad = rows.find((r) => r.item === '改造道路')
  assert.equal(retroRoad.qty, 3.5)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [{ header: '风机（万元）', value: 20741 }],
    homeMetrics: [{ header: '项目容量（万千瓦）', value: '13.02万千瓦' }]
  })
  const wind = rows.find((r) => r.item === '风机')
  assert.equal(wind.qty, 13.02)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '新建道路（KM）', value: 22 },
      { header: '改造道路(kM)', value: 3.5 },
      { header: '外送长度长度（KM）', value: 40 },
      { header: '外送线径', value: 999 }
    ],
    homeMetrics: [{ header: '项目容量（万千瓦）', value: 13.02 }]
  })

  assert.equal(rows.find((r) => r.item === '新建道路').qty, 22)
  assert.equal(rows.find((r) => r.item === '改造道路').qty, 3.5)
  assert.equal(rows.find((r) => r.item === '外送线路').qty, 40)
}

{
  const rows = buildCostCompositionTableRows({
    costDetails: [{ header: '风机（万元）', value: 100 }],
    homeMetrics: []
  })
  const wind = rows.find((r) => r.item === '风机')
  assert.equal(wind.qty, null)
  assert.equal(wind.unitPriceWan, null)
  assert.equal(wind.kwIndicatorYuanPerKw, null)

  const kwTotal = rows.find((r) => r.item === '单位千瓦造价（元/kW）')
  assert.equal(kwTotal.totalWan, null)
}
