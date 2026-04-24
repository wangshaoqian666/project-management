# 单项目多版本分析未选定时整列显示“-” Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在单项目多版本分析（VersionDiffTemplateTable）中，当基准/对比任意一侧未选定项目/版本时，该侧成本对比表整列（数量/单价/总价/单位千瓦/合计等）统一显示 `-`，避免出现默认 0/1。

**Architecture:** `VersionDiffTemplateTable` 当前在未选定时仍构造 `costDetails/homeMetrics` 为空数组并调用 `buildCostCompositionTableRows`，导致“资源费默认 0、部分项默认 qty=1”。改为：未选定的一侧不构造 costMap（设为 `null`），渲染时对 `null` 统一走空占位渲染 `renderEmpty()`。

**Tech Stack:** React + antd；占位渲染使用现有 `renderEmpty` / `renderValueCell`。

---

### Task 1: 让未选定一侧不构造成本 Map

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)

**Step 1: 写一个最小的断言（可选）**
- 若项目无组件测试基础，则跳过，改为手工走查。

**Step 2: 修改 useMemo 生成 base/target costMap 的逻辑**
- 当 `baseRow`（或 `targetRow`）不存在时：
  - 直接返回 `null`，不调用 `buildCostCompositionTableRows`
- 当存在时：
  - 按原逻辑生成 `new Map(item -> row)`

**Step 3: 修改渲染取值时对 null map 做空保护**
- `const b = item && baseCostMap ? baseCostMap.get(item) : null`
- `const t = item && targetCostMap ? targetCostMap.get(item) : null`
- 这样该侧所有字段都会传入 `null`，最终显示 `-`。

---

### Task 2: 回归验证

**Step 1: 前端 build 校验**
- Run: `npm run build`

**Step 2: UI 走查**
- 进入单项目多版本分析页面，不选择项目/版本：
  - 成本对比表中基准列、对比列应全部为 `-`
- 选择项目与版本后：
  - “资源费”正常显示数值（无资源费字段则 0）

