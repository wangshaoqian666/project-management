# 成本构成分析合计改为分项求和（含资源费） Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“成本构成分析”中，合计用于占比/单位千瓦等计算时，始终采用“分项行求和”的口径，从而确保包含新增的“资源费”。

**Architecture:** 前端与后端的成本构成计算都存在“显式合计（Excel 建设投资/合计列）优先”的逻辑；将其改为始终使用分项行 `itemRows` 的 `computedTotal`。为避免行为变化不可见，保留显式合计读取仅用于未来校验（本次不展示 UI）。

**Tech Stack:** Frontend: `buildCostCompositionTableRows`；Backend: `build_cost_composition_rows`（影响地区均值/偏差分析）。

---

### Task 1: 前端合计口径改为分项求和

**Files:**
- Modify: [costCompositionTable.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/utils/costCompositionTable.mjs)
- Test: frontend/tests/costCompositionTable.test.mjs

**Step 1: 写一个失败的前端单测（显式合计存在但应使用分项求和）**
- 构造 `costDetails`：
  - 提供 `清障（万元）=100`、`资源费（万元）=500`、`不可预见费（万元）=200`
  - 同时提供 `建设投资（万元）=1000`（显式合计，故意与分项求和不一致）
- 构造 `homeMetrics`：提供 `项目容量`（保证 derived 行能算）
- 断言：
  - rows 中 `合计.totalWan === 800`（=100+500+200，而不是 1000）

**Step 2: 运行前端测试确认失败**
- Run: `node tests/costCompositionTable.test.mjs`
- Expected: FAIL（合计仍取显式合计）

**Step 3: 最小实现让测试通过**
- 在 `buildCostCompositionTableRows` 中将 `totalWan` 计算改为始终采用 `computedTotal`
- `explicitTotal` 仍可保留读取，但不参与 `totalWan` 选择

**Step 4: 运行前端测试确认通过**

---

### Task 2: 后端合计口径改为分项求和（地区均值/偏差分析一致）

**Files:**
- Modify: [cost_composition.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/utils/cost_composition.py)
- Test: backend/tests/test_cost_composition_resource_fee.py（或新增测试）

**Step 1: 写一个失败的后端单测（显式合计存在但应使用分项求和）**
- 构造 `cost_details`：
  - `清障（万元）=100`、`资源费（万元）=500`、`不可预见费（万元）=200`
  - `建设投资（万元）=1000`
- 构造 `home_metrics`：提供 `项目容量`
- 调用 `build_cost_composition_rows`
- 断言：`合计.totalWan == 800`

**Step 2: 运行后端测试确认失败**
- Run: `python -m unittest discover -s tests -p "test_*.py"`（backend 目录）

**Step 3: 最小实现让测试通过**
- 将 `total_wan` 计算改为始终使用分项求和 `computed_total`
- 保留 `explicit_total` 读取但不用于最终 total

**Step 4: 运行后端测试确认通过**

---

### Task 3: 回归验证

**Step 1: 跑后端全量测试**
- Run: `python -m unittest discover -s tests -p "test_*.py"`

**Step 2: 跑前端 utils 测试**
- Run: `node tests/costCompositionTable.test.mjs`

