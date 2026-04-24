# 导出自定义：大表头三态联动（取消不置灰）Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“自定义导出”模式下，当用户取消某分类下某个版本/项目的大表头勾选框时，自动取消该列组下所有子项小勾选框且不置灰；用户随后勾选任一子项时，大表头自动显示半选（方块）以表示“部分选择”，全选时显示对勾。

**Architecture:** 以“子项选择矩阵”为唯一数据源推导大表头三态（全选/半选/全不选），移除用 keep 状态控制 disabled 的方式；大表头勾选框的 onChange 直接 setAll(true/false)，标题点击沿用 toggleAll 便于快速全选/全不选；导出时按“该列组是否存在任一子项被选中”决定是否保留整列组。

**Tech Stack:** React、Ant Design Checkbox（indeterminate）、现有导出 TableModel 生成与 filterBlockCols/filterBlockRows

---

### Task 1: 工具函数补齐（三态计算 + setAll）

**Files:**
- Modify: `frontend/src/utils/compareExportBatchToggle.mjs`
- Modify: `frontend/tests/compareExportBatchToggle.test.mjs`

**Step 1: 写失败用例**
- 增加 tri-state 计算用例：
  - sideSel：全 true => checked=true, indeterminate=false
  - sideSel：部分 true => checked=false, indeterminate=true
  - sideSel：全 false => checked=false, indeterminate=false
- 增加 setAll 用例：
  - setSideAll(keys, side, false) => 全部 false
  - setMatrixColumnAll(rowKeys, colKey, false) => 全部 false

**Step 2: 运行单测确认失败**
- Run: `cd frontend && npm run test:unit`
- Expected: FAIL

**Step 3: 最小实现并复跑**
- 实现：`setSideAll`、`setMatrixColumnAll`、`getSideTriState`、`getMatrixColumnTriState`
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

---

### Task 2: 单项目多版本（VersionDiffTemplateTable）改为三态推导

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: 移除/停用“按分类 keep”状态对 disabled 的影响**
- 子项小勾选框不再 disabled

**Step 2: 大表头三态**
- 资源/成本/收益：base/target 大表头 Checkbox 使用 tri-state
- Checkbox onChange：setAll(true/false) 同步子项
- 标题点击：toggleAll（便捷全选/全不选）

**Step 3: 导出范围**
- build*Block：按 side 是否存在任一子项选中决定是否保留该 side 列；行过滤逻辑基于子项选择

---

### Task 3: 多项目多版本（ProjectCompareTemplateTable）改为三态推导

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 移除/停用 projectKeepByCat**
- 子项小勾选框不再 disabled

**Step 2: 项目大表头三态**
- 资源/成本：按行选择矩阵推导每个项目列组的 tri-state
- 收益：按电价列选择矩阵推导 tri-state
- Checkbox onChange：setMatrixColumnAll(rowKeys, projectId, true/false)
- 标题点击：toggleMatrixColumnAll（便捷全选/全不选）

**Step 3: 导出范围**
- filterBlockCols：仅保留“该项目列组存在任一子项选中”的列组
- filterBlockRows：资源/成本行过滤基于“任一项目在该行被选中”

---

### Task 4: 回归验证

**Step 1: 单测与构建**
- Run: `cd frontend && npm run test:unit`
- Run: `cd frontend && npm run build`
- Expected: PASS

**Step 2: 诊断**
- 运行 IDE 诊断确保无新增错误

