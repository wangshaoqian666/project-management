# 单/多项目多版本成本对比新增资源费 & 合计包含资源费 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“单项目多版本分析”和“多项目多版本分析”的成本对比表中新增“资源费”一行（位置：清障后、不可预见费前），并确保这些表的“合计/单位千瓦”等派生值包含资源费。

**Architecture:** 两处成本对比表都通过 `buildCostCompositionTableRows` 生成 `item -> row` 的 Map，然后按硬编码的 `COST_ROWS` 列表渲染。新增资源费需要补齐两处 `COST_ROWS` 与 `COST_KEY_TO_ITEM` 映射；合计口径已在 `buildCostCompositionTableRows` 中改为分项求和（含资源费），因此表格侧无需再写第二套合计逻辑。

**Tech Stack:** React + antd；数据源来自 `/api/compare/versions` 返回的 `home_metrics` 与 `cost_details`。

---

### Task 1: 单项目多版本分析（VersionDiffTemplateTable）新增资源费行

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)
- Test: frontend/scripts 或新增一个轻量测试（可选）

**Step 1: 写一个最小的失败断言（可选）**
- 用一个最小输入构造 cost map，验证渲染 keys 中应包含 `resource_fee`（若现有项目无组件测试则跳过）。

**Step 2: 修改成本行配置**
- 在 `COST_ROWS` 中新增：
  - `{ key: 'resource_fee', label: '资源费', unit: '项' }`
- 插入位置：紧跟在 `clearance`（清障）之后，位于 `unforeseen`（不可预见费）之前。

**Step 3: 修改 key->item 映射**
- 在 `COST_KEY_TO_ITEM` 中新增：
  - `resource_fee: '资源费'`

**Step 4: 本地手工验证**
- 进入单项目多版本分析的成本对比区：应出现“资源费”行，且“合计/单位千瓦”已包含资源费（合计口径来自 `buildCostCompositionTableRows`）。

---

### Task 2: 多项目多版本分析（ProjectCompareTemplateTable）新增资源费行

**Files:**
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)

**Step 1: 修改成本行配置**
- 在 `COST_ROWS` 中新增：
  - `{ key: 'resource_fee', label: '资源费', unit: '项' }`
- 插入位置：紧跟 `clearance`（清障）之后，位于 `unforeseen`（不可预见费）之前。

**Step 2: 修改 key->item 映射**
- 在 `COST_KEY_TO_ITEM` 中新增：
  - `resource_fee: '资源费'`

**Step 3: 本地手工验证**
- 进入多项目多版本分析的成本对比区：应出现“资源费”行，且合计/单位千瓦包含资源费。

---

### Task 3: 回归验证

**Step 1: 跑前端 utils 测试**
- Run: `node tests/costCompositionTable.test.mjs`
- Expected: PASS

**Step 2: 本地 UI 走查（推荐）**
- 用你提供的 Excel 导入后的项目（例如“横山岭/莲台”资源费=500）：
  - 单项目多版本：成本对比中资源费显示 500，合计增加相应额度
  - 多项目多版本：对应项目列资源费显示 500

