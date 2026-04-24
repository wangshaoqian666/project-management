# 自定义导出：Ctrl+点击行 批量全选/全取消 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在自定义导出模式下，用户按住 Ctrl 键点击某一行（资源/成本/收益），可一键“全选/全取消”该行内所有版本/所有项目列组对应的子项勾选。

**Architecture:** 将“行级批量切换”抽象为纯函数：给定 selection matrix、行 key（以及需要覆盖的列范围：单项目为 base/target，多项目为 projectIds），计算该行是否已全选并生成下一状态；UI 上仅在行标题单元格（左侧项目/类别）捕获 Ctrl+Click，避免误触数值单元格。

**Tech Stack:** React、Ant Design Checkbox、现有 selection matrix（resourceSel/costSel/profitTierSel）

---

### Task 1: 新增工具函数与单测（TDD）

**Files:**
- Modify: `frontend/src/utils/compareExportBatchToggle.mjs`
- Modify: `frontend/tests/compareExportBatchToggle.test.mjs`

**Step 1: 写失败用例**
- 新增 `toggleMatrixRowAll`：
  - 输入：prevMatrix, colKeys[], rowKey
  - 逻辑：若该 row 在 colKeys 范围内“全部为 true”则全部置 false，否则全部置 true
  - 覆盖缺省值（defaultValue=true）与 prevMatrix 缺项场景
- 新增 `setMatrixRowAll`（用于未来扩展，或直接只做 toggle 也可）：
  - value=true/false 强制设置整行

**Step 2: 运行单测确认失败**
- Run: `cd frontend && node tests/compareExportBatchToggle.test.mjs`
- Expected: FAIL（无导出/实现）

**Step 3: 最小实现并复跑**
- Run: `cd frontend && node tests/compareExportBatchToggle.test.mjs`
- Expected: PASS

---

### Task 2: 单项目多版本（VersionDiffTemplateTable）接入 Ctrl+点击行

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: 定义行 key 映射**
- 资源：`r.key`
- 成本：`r.key`
- 收益：`r.key`（指标行）

**Step 2: 在行标题单元格加 onClick**
- 条件：`exportMode === 'custom' && e.ctrlKey`
- 行为：
  - 资源/成本：切换该行 `base` 与 `target` 两侧选择（相当于对 rowKey 的两侧同时 toggle）
  - 收益：对该指标行，切换所有电价列（tierKeys）的 base+target（因为收益子项在列上）
    - 注意：收益当前选择矩阵以 tierKey 为 row、side 为列，因此这里需要对“所有 tierKey”的 base/target 同步切换；实现可复用 setProfitTierSel 的批量更新逻辑

---

### Task 3: 多项目多版本（ProjectCompareTemplateTable）接入 Ctrl+点击行

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 在行标题单元格加 onClick**
- 条件：`exportMode === 'custom' && e.ctrlKey`
- 行为：
  - 资源：toggle `resourceSel[rowKey][projectId]` for all projectIds
  - 成本：toggle `costSel[rowKey][projectId]` for all projectIds
  - 收益：对指标行 r.key，toggle 该行对应所有“电价列”子项 across projectIds
    - 由于收益选择矩阵是 `profitTierSel[tierKey][projectId]`，需要对所有 tierKey 在该 projectId 维度上同时切换

---

### Task 4: 回归验证

**Step 1: 单测**
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

**Step 2: 构建**
- Run: `cd frontend && npm run build`
- Expected: PASS

**Step 3: 诊断**
- 确认 IDE diagnostics 无新增错误

