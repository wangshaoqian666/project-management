# 成本偏差分析按钮（方案B）Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将“单位千瓦指标 vs 地区均值偏差高亮”与表格加载拆分；表格先正常秒出，用户点击“成本偏差分析”按钮后才执行高亮；若无任何项偏差>±15%，显示短暂提示“各项成本与同地区其他项目偏差度均小于15%！”并自动消失。

**Architecture:** 前端增加“偏差分析激活开关 + 预取地区均值缓存”；表格加载阶段仅预取并缓存均值，不触发高亮；按钮点击后基于缓存应用高亮/提示。后端接口沿用已落库的地区均值查询，不改变统计口径。

**Tech Stack:** React 18 + Antd 5 + Vite；Flask + SQLAlchemy

---

### Task 1: 抽象可复用的“偏差分析状态与预取”工具（前端）

**Files:**
- Create: `frontend/src/utils/costDeviation.mjs`

**Step 1: 新增纯函数**
- `isDeviationHigh(value, avgValue, threshold=0.15)`：用于判断偏差是否超过阈值。
- `buildDeviationChecker({avgMap})`：返回 `(itemKey, value) => boolean`。

**Step 2: 新增缓存与预取工具**
- 模块级缓存：
  - `locationRaw -> {region_key, level1, level2}`
  - `region_key -> averages`
- `prefetchGeoRegionAverages({ locationRaws, getRegionCostKwAverages })`：
  - 仅请求未知 locationRaw
  - 仅补拉缺失 region_key 的 averages（使用后端 `regions` 入参批量查询）
  - 返回 `{ projectRegionKeyMap, regionAvgMapByKey }`

**Step 3: 单元测试（可选）**
- 如项目无测试框架则跳过；否则为 `isDeviationHigh` 添加边界用例（avg=0/空值/非数字）。

---

### Task 2: 单项目单版本（CostComposition）改为按钮触发

**Files:**
- Modify: `frontend/src/components/visualization/CostComposition.jsx`

**Step 1: 增加状态**
- `deviationEnabled`（默认 false）
- `noDeviationTipOpen`（用于控制顶部提示）

**Step 2: 仅预取，不自动高亮**
- 保留现有地区均值拉取逻辑，但不直接应用高亮。
- 表格 render 时若 `deviationEnabled===false` 则不加 `.kw-dev-high`。

**Step 3: 增加按钮与提示**
- 在卡片右上角（extra）增加按钮“成本偏差分析”，放在“灵动计算表”左侧。
- 点击后：
  - 置 `deviationEnabled=true` 并触发一次“扫描表格是否存在任何高亮单元格”的计算
  - 若不存在：用 `message.success('各项成本与同地区其他项目偏差度均小于15%！')`（或 Card 上方短条提示）并设置自动消失

**Step 4: 派生行/合计行规则**
- 维持现状：派生两行仍在“总价(万)”列高亮；其他行在“单位千瓦指标”列高亮。

---

### Task 3: 单项目多版本对比（版本差异表）改为按钮触发

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`（版本差异 Card 的工具栏）
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: 页面层增加按钮**
- 在“版本差异”Card 的 extra 中把按钮组改为：
  - “成本偏差分析”按钮（左）
  - “灵动计算表”按钮（右，维持现有逻辑）

**Step 2: 状态与提示**
- 页面层维护 `vdDeviationEnabled` 与“无偏差提示”。
- 点击按钮后启用 `vdDeviationEnabled=true`。

**Step 3: 组件层按开关应用高亮**
- `VersionDiffTemplateTable` 增加 props：`deviationEnabled`
- 组件内部仍可预取均值，但只有 `deviationEnabled` 时才对 kw 单元格加 `.kw-dev-high`
- 点击后扫描“本次渲染是否产生任意高亮”，若无则提示并自动消失。

---

### Task 4: 多项目多版本对比（详细数据对比表）改为按钮触发 + 静默预取

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`（详细数据对比 Card 的工具栏）
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 页面层增加按钮**
- 在“详细数据对比”Card 顶部按钮组中，把“成本偏差分析”加在“灵动计算表”左侧。
- 页面层维护 `pcDeviationEnabled` 与“无偏差提示”。

**Step 2: 表格加载阶段静默预取**
- 表格出现后 `ProjectCompareTemplateTable` 继续预取并缓存地区均值（现有缓存/去抖逻辑保留）。
- 但 render 只有在 `deviationEnabled` 为 true 时才加高亮 class。

**Step 3: 点击后扫描是否有高亮**
- 点击按钮后启用 `pcDeviationEnabled=true`，等待下一次渲染后用 DOM/数据扫描判定是否出现高亮（推荐数据扫描：遍历 costRows * projectCols 的 kw 值与 avg 值）。
- 若无高亮：提示“各项成本与同地区其他项目偏差度均小于15%！”并自动消失。

---

### Task 5: 验证

**Step 1: 前端构建**
- Run: `npm run build`
- Expected: 0 errors

**Step 2: 后端初始化**
- Run: `python -c "from app import create_app; create_app(); print('ok')"`（在 backend 目录）
- Expected: `ok`

