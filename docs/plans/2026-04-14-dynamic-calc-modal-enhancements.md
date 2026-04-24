# 灵动计算表弹窗增强 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为“灵动计算表”的二级弹窗增加：表格数据全居中、表格上方标题“{项目名}V{版本号}部分成本小计表”、右下角“已获悉”按钮关闭弹窗。

**Architecture:** 扩展通用组件 `DynamicCalcTableModal`：新增 `headerText` 与 `onAcknowledge`（或复用 onCancel），统一设置 columns 对齐；在各调用处（单版本/多版本/多项目）计算并传入 `headerText`。

**Tech Stack:** React、Ant Design Modal/Table/Button、现有 `projectLabelMap`/`projectVersionMap` 状态。

---

### Task 1: 扩展 DynamicCalcTableModal

**Files:**
- Modify: `frontend/src/components/visualization/DynamicCalcTableModal.jsx`

**Step 1: 增加 props**
- `headerText?: string`
- `onAcknowledge?: () => void`（不传则使用 onCancel）

**Step 2: 标题与按钮**
- 在表格上方渲染居中的 `headerText`（不传则不显示）
- `footer` 渲染单按钮：`已获悉`（primary），点击触发关闭
- 右上角 X 保持默认可用

**Step 3: 表格居中**
- 所有列设置 `align: 'center'`
- 表头居中（默认即可，显式 align 更稳）

**Step 4: 验证**
- `npm run build` 通过

---

### Task 2: 单项目单版本传入 headerText

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`
- Modify: `frontend/src/components/visualization/CostComposition.jsx`

**Step 1: 传入项目名**
- `DashboardVisualization` 渲染 `CostComposition` 时增加 `projectName={projectLabelMap.get(singleProjectId) || ''}`

**Step 2: 组装 headerText**
- `CostComposition` 生成 `headerText = {projectName}V{versionId}部分成本小计表`（versionId 为空则不打开灵动模式或显示占位按现状）
- 传给 `DynamicCalcTableModal`

**Step 3: 验证**
- `npm run build` 通过

---

### Task 3: 多版本/多项目场景传入 headerText

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 多版本**
- headerText：
  - 项目名：`projectLabelMap.get(versionsProjectId)`
  - 版本号：`vdLockSide === 'base' ? diffBaseVersion : diffTargetVersion`
  - 拼接：`{name}V{ver}部分成本小计表`
- 传给 versions 的 `DynamicCalcTableModal`

**Step 2: 多项目**
- headerText：
  - 项目名：`projectLabelMap.get(pcLockProjectId)`
  - 版本号：`projectVersionMap[String(pcLockProjectId)]`
  - 拼接：`{name}V{ver}部分成本小计表`
- 传给 projects 的 `DynamicCalcTableModal`

**Step 3: 验证**
- `npm run build` 通过

