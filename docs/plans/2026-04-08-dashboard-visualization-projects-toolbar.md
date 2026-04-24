# Dashboard Visualization（Projects）工具条调整 Implementation Plan

> **Goal:** 在“项目对比（projects）”Tab 中移除电价筛选相关控件与“雷达对比”下拉，并将“选择维度指标 + 生成图表”移动到原电价筛选输入框位置，同时将按钮文案改为“绘制雷达图”。

## Scope
- 仅调整前端展示与布局，不改接口与数据结构。
- 仅影响 `activeTab === 'projects'` 的 UI 与相关状态逻辑。

## Tasks

### Task 1: 移除电价筛选 UI 与状态

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Steps:**
1. 删除 projects Tab 下电价筛选 Row（输入框、应用/清除按钮、Tag）。
2. 移除 `projectPriceDraft` / `projectPriceApplied` 两个 state 与对应的 effect 依赖。
3. 将 `compareProjects` 调用中的 `filters` 逻辑改为不传筛选条件（始终全量）。

### Task 2: 隐藏“雷达对比”下拉

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Steps:**
1. 删除 projects Tab 顶部 Row 中的“雷达对比”`Select` 列（对应 `projectCompareView` 的 UI）。
2. 保持 `projectCompareView` 默认值为 `radar`，确保图表仍按雷达逻辑绘制。

### Task 3: 移动按钮并改文案

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Steps:**
1. 将 projects Tab 顶部 Row 中的“选择维度指标（雷达图）”按钮与主按钮移除。
2. 在原电价筛选 Row 的位置新增一行，将上述两按钮放入原输入框所在列（优先横向并排；空间不足可自动换行）。
3. 将 projects Tab 的主按钮文案从“生成图表”改为“绘制雷达图”，点击仍调用 `handleRun`。

### Task 4: 验证

**Steps:**
1. 启动/使用现有开发服务，打开“数据对比可视化看板”页面切到“项目对比”Tab，确认：
   - 电价筛选输入与“应用/清除/未设置筛选”不再显示
   - “雷达对比”下拉不再显示
   - “选择维度指标”与“绘制雷达图”出现在原电价筛选区域
2. 执行一次前端构建，确保无语法/未使用变量导致的构建错误。

