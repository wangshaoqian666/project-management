# 项目对比「详细数据对比」表格改造 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在「数据对比/项目对比」中，将“详细数据对比”改为截图所示的模板表格结构（动态项目列、版本选择、变化率口径选择），本阶段仅完成表格骨架与 UI 状态。

**Architecture:** 新增一个原生 table 模板组件，复用现有版本差异表的布局/样式（rowspan/colspan + 分区拆表）。DashboardVisualization 负责提供已选项目、版本状态与变化率口径状态，并渲染模板表。

**Tech Stack:** React + Ant Design（Select）+ 现有全局 CSS（index.css 中 vdtt-* 样式）

---

### Task 1: 新增项目对比模板表组件（骨架）

**Files:**
- Create: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 组件 API 设计**

- Props：
  - `selectedProjectIds: number[]`
  - `projectLabelMap: Map<number, string>`
  - `projectCurrentVersionMap: Map<number, number>`（用于生成 v1..vN）
  - `projectVersionMap: Record<string, number | null>`（每项目选择的版本）
  - `onChangeProjectVersion(projectId, version): void`
  - `rateBaseProjectId: number | null`
  - `rateTargetProjectId: number | null`
  - `onChangeRateBaseProjectId(id): void`
  - `onChangeRateTargetProjectId(id): void`

**Step 2: 实现表格结构**

- 输出 3 个 `table`：
  - 资源对比：项目列单值跨 4 子列
  - 成本对比：每项目 4 子列 + 变化率 4 子列
  - 收益对比：电价 0.32/0.33/0.34/0.35 + 变化率对应 4 子列
- 所有数据单元格渲染 `-` 占位
- 项目大列表头渲染“项目名 + 版本 Select”
- 变化率表头渲染“基准项目/对比项目 Select”

**Step 3: 样式与列宽**

- 复用 `vdtt-*` 样式：边框、分区竖排标题、表头底色
- 给项目列增加交替底色（绿/黄）以匹配截图观感（新增少量 `pcdt-*` 样式）

---

### Task 2: 接入 DashboardVisualization（替换旧的详细数据对比表）

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 新增状态**

- `projectVersionMap`：默认每个已选项目=当前版本
- `rateBaseProjectId` / `rateTargetProjectId`：默认取已选项目的前两个

**Step 1.1: 调整交互放置**

- “选择项目”抽屉升级为“选择项目及版本”：每个项目勾选时同时选择版本
- 基准/对比项目下拉从表头移到“详细数据对比”区域右上角

**Step 2: 替换“详细数据对比”渲染**

- 移除/不再使用旧的 `projectRadarMatrixTable`（或保留但不渲染）
- 在 projects tab 中展示 `ProjectCompareTemplateTable`
- 维度指标勾选保留，仅用于雷达图，不影响模板表

---

### Task 3: 补充 CSS

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: 新增最少样式类**

- 项目列交替底色类
- 表头内 Select 的布局类（保证不撑破单元格）

---

### Task 4: 手工验证

**Files:**
- None

**Step 1: 启动前端并打开数据对比看板**

- 进入「数据对比」-「项目对比」
- 勾选 2 个以上项目
- 确认模板表出现且列数随项目数变化
- 确认每个项目表头有版本下拉、右侧有变化率口径下拉
- 确认资源区项目值单元格为“跨 4 列”
