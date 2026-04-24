# 资源费参与成本构成分析 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 让“资源费（万元）”参与成本构成分析：在前端成本构成主表/饼图与后端地区均值/偏差分析的口径中都纳入“资源费”，并按缺省 0 处理历史缺字段版本，排序放在“清障”之后。

**Architecture:** 同步修改前端 `costCompositionTable.mjs` 与后端 `cost_composition.py` 的“成本项定义列表 + 表头候选映射”，新增逻辑项 `资源费`，从 `cost_details` 中读取 `资源费（万元）`（含别名）作为总额（万元）。当缺失时用 0 参与计算；确保行顺序固定（清障后、不可预见费前）。

**Tech Stack:** Frontend: React + antd + 自研 `buildCostCompositionTableRows`；Backend: Flask + SQLAlchemy + `build_cost_composition_rows`（用于地区均值）。

---

### Task 1: 前端成本构成分析加入“资源费”行

**Files:**
- Modify: [costCompositionTable.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/utils/costCompositionTable.mjs)
- Test: frontend/tests/costCompositionTable.test.mjs

**Step 1: 写一个失败的前端单测（资源费缺省为 0 且位置正确）**
- 在 `buildCostCompositionTableRows` 的输入中：
  - `homeMetrics` 提供项目容量/风机台数（保证能算 kw 指标）
  - `costDetails` **不提供** 资源费字段，但提供 `清障（万元）`、`不可预见费（万元）`（用于验证插入位置）
- 断言：
  - 输出 rows 中存在 `item === '资源费'`
  - 该行 `totalWan === 0`
  - 该行在 `清障` 之后、在 `不可预见费` 之前

**Step 2: 运行前端测试确认失败**
- Run: `npm test`（或项目现有测试命令）
- Expected: FAIL（资源费行不存在/顺序不满足）

**Step 3: 最小实现让测试通过**
- 在 `COST_TOTAL_HEADER_MAP` 中新增：
  - `资源费: ['资源费（万元）', '资源费(万元)', '资源费']`
- 在 `COST_ROW_DEFS` 中新增一行 `{ item: '资源费', unit: '项' }`，插入位置：紧跟 `清障` 之后。
- 在行计算处：对 `资源费` 的 `totalWan` 若取不到（null）则视为 0（仅对该项做缺省 0，避免影响其他项既有“缺值”为 null 的显示行为）。

**Step 4: 运行前端测试确认通过**
- Expected: PASS

---

### Task 2: 后端成本构成（用于地区均值）加入“资源费”行

**Files:**
- Modify: [cost_composition.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/utils/cost_composition.py)
- Test: backend/tests/test_cost_composition_remarks.py（或新建专用测试文件）

**Step 1: 写一个失败的后端单测（资源费缺省为 0 且参与计算）**
- 构造 `home_metrics`：
  - 包含 `项目容量`（例如 100）与 `风机台数`
- 构造 `cost_details`：
  - **不提供**资源费字段
  - 提供清障/不可预见费等若干项（便于验证顺序）
- 调用 `build_cost_composition_rows(cost_details, home_metrics)`
- 断言：
  - rows 中存在 `item == '资源费'`
  - 该行 `totalWan == 0`，且 `kwIndicatorYuanPerKw == 0`（容量存在时）
  - 该行在 `清障` 后、`不可预见费` 前

**Step 2: 运行后端测试确认失败**
- Run: `python -m unittest discover -s tests -p "test_*.py"`（在 backend 目录）
- Expected: FAIL（资源费行不存在/顺序不满足）

**Step 3: 最小实现让测试通过**
- 在 `COST_TOTAL_HEADER_MAP` 增加 `资源费` 候选表头（同前端）
- 在 `COST_ROW_DEFS` 增加 `资源费`（unit '项'），位置同前端
- 在 `build_cost_composition_rows` 中：当 item 为 `资源费` 且 `total_wan is None` 时，将其置为 0（保证会进入地区均值统计，而不是被跳过）

**Step 4: 运行后端测试确认通过**
- Expected: PASS

---

### Task 3: 回归验证（指定 Excel 文件）

**Files:**
- Use existing: backend/verify_import_cost_headers.py

**Step 1: 确认 Excel 已能导入资源费（万元）**
- Run: `python verify_import_cost_headers.py`
- Expected: 输出中 `resourceFeeValue` 为 0 或实际值，且 `resourceFeePos < remarkPos`

**Step 2: 前端成本构成页面手工验证（可选）**
- 在 UI 中打开任一含资源费值的项目版本
- 预期：成本构成表出现“资源费”行（清障后），占比/单位千瓦指标正常；饼图分项包含资源费（若饼图使用 itemRows）。

