# 灵动计算表 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在 3 个可视化子功能的“成本表格”右上角新增“灵动计算表”，支持在母表格中勾选明细行的总价并在二级 Modal 中生成仅包含勾选项的新表格与小计行。

**Architecture:** 采用方案 B：对比类（versions/projects）由父页面 `DashboardVisualization` 控制右上角按钮区与二级 Modal；表格组件仅负责在“成本对比”的“总价(万)”单元格前展示勾选框并将选中行数据回传。单版本成本构成表由 `CostComposition` 组件内部实现按钮区、勾选与 Modal（因为它的右上角按钮区在组件内）。

**Tech Stack:** React（hooks）、Ant Design（Button/Modal/Table/Checkbox/Space）、现有表格数据构建 `buildCostCompositionTableRows`。

---

## 统一交互约束（来自确认）

- 二级子页面以 `Modal` 呈现
- 仅允许勾选“明细行”（不含 合计/总计/派生行）
- 对比页取值“跟随勾选列”
- 对比页不允许跨来源混选：
  - 单项目多版本：一旦选择基准侧，则对比侧 checkbox 置灰（反之亦然）
  - 多项目多版本：一旦选择某个项目列，则其他项目列 checkbox 置灰
- 二级表仅展示字段：项目、单位、数量、单价（万）、总价（万）、单位千瓦指标（元/kw）
- 小计行：项目=小计；总价=所选总价之和；单位千瓦指标=所选单位千瓦指标之和（不做加权）

---

## 数据结构（建议实现）

### SelectedCostItem

- `item: string`
- `unit: string | null`
- `qty: number | string | null`
- `unitPriceWan: number | string | null`
- `totalWan: number | null`
- `kwIndicatorYuanPerKw: number | null`

### SelectionLock（对比页用）

- versions：`lock = { kind: 'versions', side: 'base' | 'target' } | null`
- projects：`lock = { kind: 'projects', projectId: number | string } | null`

---

## Task 1: 新增通用二级表格 Modal 组件

**Files:**
- Create: `frontend/src/components/visualization/DynamicCalcTableModal.jsx`

**Step 1: 写组件骨架**
- Props：
  - `open: boolean`
  - `title: string`
  - `items: SelectedCostItem[]`
  - `onCancel: () => void`
  - `onOk: () => void`（仅用于关闭；也可省略，采用 footer 自定义）
- 使用 antd `Modal + Table` 渲染 items
- Table columns 固定 6 列：项目/单位/数量/单价（万）/总价（万）/单位千瓦指标（元/kW）
- 末尾追加一行小计：
  - `item: '小计'`
  - `totalWan = sum(items.totalWan)`
  - `kwIndicatorYuanPerKw = sum(items.kwIndicatorYuanPerKw)`

**Step 2: 数值格式**
- 复用 `formatCellValue`（若需要）以与母表风格一致
- `totalWan`、`kwIndicatorYuanPerKw` 若为 null 显示空或 `-`（与现有表格一致风格优先）

**Step 3: 最小验证**
- 在组件文件内用 `console` 不允许（不加任何注释/日志）
- 仅确保组件能渲染空数组（显示 Empty 或空表格均可）

---

## Task 2: 单项目单版本（成本构成）加入“灵动计算表”

**Files:**
- Modify: `frontend/src/components/visualization/CostComposition.jsx`
- Use: `frontend/src/components/visualization/DynamicCalcTableModal.jsx`

**Step 1: 增加状态**
- `dynamicMode`：是否处于勾选模式
- `selectedKeys`：使用明细行的稳定 key（优先用 `record.item`）
- `modalOpen`

**Step 2: 在 Card.extra 扩展按钮区**
- 保留现有“保存更改”
- 新增：
  - 非 dynamicMode：显示 `灵动计算表` 按钮
  - dynamicMode：显示 `确定`、`取消`（以及可选“已选 N 项”）
- 确定：若未选中任何项，提示 message 并不打开 Modal；否则打开 Modal
- 取消：退出 dynamicMode + 清空 selectedKeys

**Step 3: 在“总价（万）”列渲染 checkbox**
- 仅当：
  - dynamicMode 为 true
  - record.rowType === 'item'（明细行）
  - 且 `totalWan` 为可用数值（null/空不显示 checkbox）
- checkbox 放在数字前方（紧凑间距）
- 勾选变化只影响 selectedKeys

**Step 4: 生成二级表 items**
- 由 `tableRows` 过滤：
  - `rowType === 'item'`
  - `selectedKeys` 命中
- 映射为 SelectedCostItem 字段（使用 record 里已有的 `unit/qty/unitPriceWan/totalWan/kwIndicatorYuanPerKw`）
- 传入 `DynamicCalcTableModal`

**Step 5: 最小验证**
- 运行前端单测/构建（若仓库已有脚本）
- 手工：进入单版本成本构成表，切换灵动模式，勾选，确认弹窗展示与小计正确

---

## Task 3: 单项目多版本对比（版本差异）加入“灵动计算表”

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Use: `frontend/src/components/visualization/DynamicCalcTableModal.jsx`

**Step 1: 父页面添加状态（versions 专用）**
- `vdDynamicMode`
- `vdLockSide`（base/target）
- `vdSelectedKeys`（建议 `COST_ROWS` 的 key 或 item 名称；实现时以 item 字符串为主）
- `vdModalOpen`
- `vdModalItems`

**Step 2: 在“版本差异” Card.extra 增加按钮区**
- 当前已有基准/对比 Select
- 在同一 `Space` 内追加：
  - 非 vdDynamicMode：`灵动计算表`
  - vdDynamicMode：`确定` `取消`
- 确定：无选中则 message；否则打开 Modal
- 取消：重置 vdDynamicMode + lock + selection

**Step 3: 给 VersionDiffTemplateTable 增加 props**
- `dynamicMode: boolean`
- `lockSide: 'base' | 'target' | null`
- `selectedItems: string[]`（或 Set）
- `onLockSideChange: (side) => void`
- `onSelectedItemsChange: (items) => void`
- 仅在“成本对比”表区渲染 checkbox：
  - 明细行判定：排除 `total` 与派生行 `unit_kw_cost` / `unit_kw_cost_wo_turbine`
  - checkbox 仅出现在 “总价(万)” 单元格前（基准侧或对比侧）
  - 当 lockSide 已锁定时，另一侧 checkbox disabled
  - 勾选第一次发生时设置 lockSide

**Step 4: 由子组件回传选中项的完整数据**
- 回传的数据应包含 SelectedCostItem（取对应侧的 qty/unitPrice/total/kw）
- DashboardVisualization 直接将回传 items 存入 `vdModalItems`，避免重复从子组件内部 map

**Step 5: 最小验证**
- 进入 versions Tab，开启灵动模式
- 在基准总价列勾选若干行，确认对比侧置灰；确定后 Modal 展示与小计正确
- 取消后恢复正常无 checkbox

---

## Task 4: 多项目多版本对比（详细数据对比）加入“灵动计算表”

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`
- Use: `frontend/src/components/visualization/DynamicCalcTableModal.jsx`

**Step 1: 父页面添加状态（projects 专用）**
- `pcDynamicMode`
- `pcLockProjectId`
- `pcModalOpen`
- `pcModalItems`

**Step 2: 在“详细数据对比”右侧工具条追加按钮区**
- 该区域在 DashboardVisualization 里自定义 `div + Space`
- 在现有基准/对比 Select 后追加：
  - 非 pcDynamicMode：`灵动计算表`
  - pcDynamicMode：`确定` `取消`

**Step 3: 给 ProjectCompareTemplateTable 增加 props**
- `dynamicMode: boolean`
- `lockProjectId: string | number | null`
- `onLockProjectIdChange: (id) => void`
- `onSelectedItemsChange: (items: SelectedCostItem[]) => void`
- 在“成本对比”表区渲染 checkbox：
  - 明细行判定：排除 total 与派生行（与现有 isTotal/isDerived 逻辑一致）
  - checkbox 出现在“各项目列”的“总价(万)”单元格前
  - 当 lockProjectId 已锁定时，其他项目列 checkbox disabled
  - 首次勾选时锁定 lockProjectId

**Step 4: 最小验证**
- 进入 projects Tab，选择≥2 项目生成详细数据对比
- 开启灵动模式，在某一项目列勾选，确认其他列置灰
- 确定后 Modal 展示与小计正确

---

## Task 5: 回归与脚本验证

**Files:**
- 仅修改上述文件

**Step 1: 类型/语法检查**
- `npm`/`pnpm`/`yarn` 以仓库实际为准：运行 lint/build/test（若存在）

**Step 2: 关键回归点**
- 未开启灵动模式时，表格渲染不变化
- 备注编辑/保存功能不受影响（CostComposition 原有功能）
- 对比页原有 hover tip、变化率、滚动表格不受影响

