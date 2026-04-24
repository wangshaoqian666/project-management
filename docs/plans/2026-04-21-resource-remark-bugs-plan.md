# 资源对比项目备注 Bugfix Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 修复资源对比“项目”行备注：支持可靠修改/清空删除；多项目多版本对比中每个选中项目列都可备注。

**Architecture:** 前端 `InlineRemarkCell` 在提交时读取输入框最新值，避免 state 时序导致提交旧值；多项目表格在“项目”行对每个项目列都渲染备注单元格，保存写入对应项目版本的 `resource_project_remark`。

**Tech Stack:** React 18, Ant Design 5, Axios, Vite

---

### Task 1: 修复备注提交不生效（可靠保存/可清空删除）

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)

**Step 1: 调整 InlineRemarkCell 提交接口**
- 将 `commit()` 改为 `commit(nextText)`，优先使用传入的 `nextText`，否则回退使用 state `draft`。

**Step 2: onBlur / Enter 提交读取输入框最新值**
- `onBlur={(e) => commit(e.target.value)}`
- Enter 提交时使用事件中的最新 value（并避免中文输入法组合态误触发）。

**Step 3: 支持“清空即删除”**
- 允许提交空字符串 `''`，保存成功后显示占位提示并可再次编辑。

**Step 4: 手动验证**
- 在两个页面分别：新增备注 → 修改 → 清空 → 刷新后仍保持。

---

### Task 2: 多项目多版本对比：每个项目列都可备注

**Files:**
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)

**Step 1: 去除“仅基准/对比列可编辑”的限制**
- 在“资源对比 / 项目”表头子行中，对 `projectIds.map(...)` 的每个项目列渲染 `InlineRemarkCell`。

**Step 2: 保持现有权限/版本号约束**
- 仅当用户非 viewer 且该项目有选中版本号时允许进入编辑态（无版本号不允许编辑）。
- 后端仍以 403 做最终权限兜底。

**Step 3: 手动验证**
- 勾选 3+ 个项目：每个项目列都能新增/修改/清空备注；刷新后仍回显。

---

### Task 3: 构建验证

**Files:**
- None

**Step 1: 前端构建**
Run: `npm run build`
Expected: build 成功，无报错退出。

