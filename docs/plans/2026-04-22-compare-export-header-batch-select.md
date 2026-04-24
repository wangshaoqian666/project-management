# 导出自定义：按分类抬头批量勾选（不串分类）Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“自定义导出”模式下，点击单项目多版本的版本号抬头、或多项目多版本的项目号抬头时，仅批量切换该分类（资源/成本/收益）内对应列的子项勾选，不影响其它分类。

**Architecture:** 将导出自定义选择状态由“全页面共享”拆分为“按分类隔离”；抬头点击触发批量勾选/取消勾选，仅修改该分类内的 selection matrix（资源/成本按行，收益按电价列），不改列组本身是否导出的开关语义。

**Tech Stack:** React、Ant Design（Checkbox/Button/Dropdown）、现有 compare 导出 TableModel 生成逻辑

---

### Task 1: 明确现有状态与可插入点

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 定位当前“共享状态”来源**
- 查找单项目：`groupKeep`、`resourceSel/costSel/profitTierSel` 的 state 与使用点
- 查找多项目：`projectKeep`、`resourceSel/costSel/profitTierSel` 的 state 与使用点

**Step 2: 列出需要隔离的状态键**
- 单项目：`groupKeep` 拆为 `groupKeepByCat = { resource, cost, profit }` 且每个为 `{base,target}`
- 多项目：`projectKeep` 拆为 `projectKeepByCat = { resource, cost, profit }` 且每个为 `{[projectId]: boolean}`

---

### Task 2: 单项目多版本（VersionDiffTemplateTable）实现按分类隔离与抬头批量切换

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Test: `frontend/tests/compareExportHeaderBatchSelect.test.mjs` (新增)

**Step 1: 写失败用例（纯函数级别）**
- 新增一个小的纯函数（同文件内导出或单独 utils）用于“判断该列下是否全选、生成下一状态”
- 用例覆盖：
  - 当前该分类 base 列所有行都 true → 点击后全部变 false
  - 只要存在 false → 点击后全部变 true
  - 仅影响 resource，不影响 cost/profit

**Step 2: 运行用例验证失败**
- Run: `cd frontend && npm run test:unit`
- Expected: FAIL（函数未实现/行为不符合）

**Step 3: 最小实现**
- `groupKeep` 替换为 `groupKeepByCat`
- `initExportSelection()` 初始化三个分类的 keep 与各自 selection
- 资源/成本/收益表头处：
  - base/target 抬头内容改为可点击容器（仅在 `exportMode === 'custom'` 时生效）
  - 点击触发：批量切换该分类下对应 side（base 或 target）的子项 selection
  - Checkbox 点击做 `stopPropagation()`，避免触发批量切换
- 行内 checkbox 的 disabled 与 checked 改为读取该分类的 keep
- 导出 model 生成（`buildResourceBlock/buildCostBlock/buildProfitBlock`）：
  - 使用各自分类的 keep + selection 来计算 keepCols/keepRows

**Step 4: 运行用例验证通过**
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

---

### Task 3: 多项目多版本（ProjectCompareTemplateTable）实现按分类隔离与抬头批量切换

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`
- Test: `frontend/tests/compareExportHeaderBatchSelect.test.mjs` (扩展)

**Step 1: 扩展失败用例（纯函数级别）**
- 覆盖：
  - resource：点击某 projectId 抬头，仅切换该 projectId 在 resourceSel 的所有行
  - cost：同上，仅切换 costSel 的所有行
  - profit：点击某 projectId 抬头，仅切换 profitTierSel 的所有 tierKey
  - 不影响其它分类的 projectKeep 与 selection

**Step 2: 运行用例验证失败**
- Run: `cd frontend && npm run test:unit`
- Expected: FAIL

**Step 3: 最小实现**
- `projectKeep` 替换为 `projectKeepByCat`
- `updateProjectKeep(projectId, checked, category)` 变为按分类写入
- 表头“项目抬头”区域：
  - 标题容器在 `exportMode === 'custom'` 下增加 `onClick`，触发该分类、该 projectId 的子项批量切换
  - Checkbox 点击 `stopPropagation()`，仍只切换该分类的 projectKeep
- 行内 checkbox 的 disabled 改为读取对应分类的 `projectKeepByCat[cat][projectId]`
- 导出 model 生成（资源/成本/收益三个 block）：
  - 使用对应分类的 `projectKeepByCat` 与对应 selection matrix 计算 keepCols/keepRows

**Step 4: 运行用例验证通过**
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

---

### Task 4: UI 体验与回归验证

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: 可点击抬头的鼠标样式**
- 仅在自定义导出模式下，为抬头标题容器加 `cursor: pointer` 与轻微 hover（不影响表头配色）

**Step 2: 构建验证**
- Run: `cd frontend && npm run build`
- Expected: build 成功

