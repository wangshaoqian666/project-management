# Compare Cost Rows V3 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在单项目多版本对比分析、多项目多版本对比分析的“成本对比表”中新增两项成本（汇集站分摊费、外线分摊费），并将末尾顺序调整为“清障-不可预见费-汇集站分摊费-外线分摊费-资源费-合计”，确保合计累加包含两项新增成本；导出模型同步生效。

**Architecture:** 两个对比表组件通过各自的 `COST_ROWS` 决定渲染/导出顺序，通过 `COST_KEY_TO_ITEM` 从 `buildCostCompositionTableRows()` 的结果中按 `item` 取行数据；合计由 `buildCostCompositionTableRows` 对所有 `rowType:'item'` 行求和得到，因此只需确保新增两项被包含为 item 行并参与求和。

**Tech Stack:** React, Node-based unit tests (mjs), Vite build

---

### Task 1: 单测先行（TDD）

**Files:**
- Modify Test: [costCompositionTable.test.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/tests/costCompositionTable.test.mjs)

**Step 1: 写失败断言（顺序 + 合计包含新增两项）**

在已有的“清障/资源费/不可预见费”测试块中：
- 更新顺序断言为：清障 < 不可预见费 < 汇集站分摊费 < 外线分摊费 < 资源费
- 增加一组 costDetails 输入包含三项数值，断言合计 totalWan 为三项之和

示例（嵌入到现有测试结构中）：

```js
{
  const rows = buildCostCompositionTableRows({
    costDetails: [
      { header: '清障（万元）', value: 100 },
      { header: '不可预见费（万元）', value: 200 },
      { header: '汇集站分摊费（万元）', value: 10 },
      { header: '外线分摊费（万元）', value: 20 },
      { header: '资源费（万元）', value: 500 },
      { header: '建设投资（万元）', value: 999999 }
    ],
    homeMetrics: [{ header: '项目容量', value: 10 }]
  })
  const total = rows.find((r) => r.item === '合计')
  assert.equal(total.totalWan, 100 + 200 + 10 + 20 + 500)
}
```

**Step 2: 运行单测确保失败**

Run: `npm run test:unit`
Expected: FAIL（当前测试顺序断言不匹配）

---

### Task 2: 单项目多版本对比表新增两行并调整顺序

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)

**Step 1: 调整 COST_ROWS**
- 在 `cleanup/contingency/resource_fee/total` 这一段插入两行并重排为：
  - cleanup(清障)
  - contingency(不可预见费)
  - hub_apportion(汇集站分摊费)
  - outline_apportion(外线分摊费)
  - resource_fee(资源费)
  - total(合计)

**Step 2: 更新 COST_KEY_TO_ITEM**
- 新增 key 映射：
  - `hub_apportion: '汇集站分摊费'`
  - `outline_apportion: '外线分摊费'`

**Step 3: 确认导出/筛选等逻辑使用 COST_ROWS 自动同步**
- 该组件多处 `COST_ROWS.forEach/map`，无需额外改导出逻辑

---

### Task 3: 多项目多版本对比表新增两行并调整顺序

**Files:**
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)

**Step 1: 调整 COST_ROWS 与 COST_KEY_TO_ITEM（同 Task 2）**

---

### Task 4: 修复单测并全量验证

**Files:**
- Verify: frontend tests and build

**Step 1: 运行单测**

Run: `npm run test:unit`
Expected: PASS（包含 costCompositionTable.test 与 compare 导出模型相关 test）

**Step 2: 运行构建**

Run: `npm run build`
Expected: build 成功（exit code 0）

