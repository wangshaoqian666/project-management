# Cost Composition Wind Qty From Capacity Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在成本构成/成本对比表中，“风机”这一行的“数量”稳定填充为该项目该版本的“项目容量（万kW/万千瓦）”。

**Architecture:** 前端所有成本构成/成本对比表都复用 `buildCostCompositionTableRows()`，该函数内部将 `风机.qty = capacity`。本次修复只增强 `capacity` 从 `home_metrics` 的取值鲁棒性（header 兼容与 value 解析），不改变业务映射关系。

**Tech Stack:** Frontend (React), Node tests (node:assert), plain JS utilities

---

### Task 1: 补充单测覆盖“项目容量 value 非纯数字字符串”场景

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/tests/costCompositionTable.test.mjs`

**Step 1: 写一个会失败的测试用例**

```js
{
  const rows = buildCostCompositionTableRows({
    costDetails: [{ header: '风机（万元）', value: 20741 }],
    homeMetrics: [{ header: '项目容量（万千瓦）', value: '13.02万千瓦' }]
  })
  const wind = rows.find((r) => r.item === '风机')
  assert.equal(wind.qty, 13.02)
}
```

**Step 2: 运行单测确认失败**

Run (Windows/PowerShell):
- `cd frontend; npm run test:unit`

Expected:
- FAIL，风机 qty 为 `null` 或未能等于 `13.02`

---

### Task 2: 增强成本构成表的容量取值与数字解析

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/utils/costCompositionTable.mjs`

**Step 1: 最小实现让 Task 1 通过**

- 在 `toNumber()` 中增加“提取首个数字”的回退解析（仅当 `Number(s)` 失败）

**Step 2: 补充 header 候选**

- 在 `HOME_METRIC_HEADER_MAP.风机台数` 中加入 `风机数量`
- 在 `HOME_METRIC_HEADER_MAP.项目容量` 中加入 `项目容量（万kW）/项目容量(万kW)`（大小写差异由 normalize 覆盖，但显式列出更直观）

**Step 3: 运行单测确认通过**

Run:
- `cd frontend; npm run test:unit`

Expected:
- PASS

---

### Task 3: 回归验证三个界面数据链路（无需改 UI）

**Files:**
- No file changes

**Step 1: 启动前端并打开三种页面验证**

Run:
- `cd frontend; npm run dev`

Check:
- 单项目单版本内部分析：成本构成表“风机-数量”= 项目容量
- 单项目多版本对比分析：成本对比表“风机-数量”= 各版本项目容量
- 多项目多版本对比分析：成本对比表“风机-数量”= 各项目各版本项目容量

---

### Task 4:（可选）提交

仅在用户明确要求时执行：

```bash
git add frontend/src/utils/costCompositionTable.mjs frontend/tests/costCompositionTable.test.mjs
git commit -m "fix: fill wind qty from project capacity"
```
