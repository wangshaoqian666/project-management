# Projects Radar Wind Speed Mapping Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 修复“多项目多版本对比分析”雷达图中风速无法识别的问题，使其映射逻辑与表格一致并能正确取值。

**Architecture:** 在前端雷达图页面对“风速”这一指标引入候选名/归一化匹配；在指标目录（交集）阶段将风速 header 折叠为统一维度 `风速`，取值阶段对 `home::风速` 做宽松数值解析。

**Tech Stack:** React 18 + Vite + Ant Design + ECharts

---

### Task 1: 定位雷达图的指标目录与取值入口

**Files:**
- Review: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 确认指标目录生成逻辑**

- 关注 `projectMetricCatalog` 内的 `homePerProject` / `homeCommon` / `home` 选项生成。
- 目标：明确哪里需要对风速做“折叠为统一维度”。

**Step 2: 确认取值逻辑**

- 关注 `getHomeMetricValue()`、`getMetricValueFromRow()` 与雷达图 `getMetric()` 的调用路径。
- 目标：明确哪里需要对风速做“候选名查找 + 宽松数值解析”。

---

### Task 2: 在 DashboardVisualization 中实现风速的归一化与候选匹配

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 添加风速相关常量与归一化函数**

在文件顶部（现有 `toNumber` 下方附近）添加以下能力：

- `normalizeHeader(s)`：trim、去空格、中文括号转英文括号、lowercase。
- `WIND_SPEED_CANONICAL = '风速'`
- `WIND_SPEED_CANDIDATES = ['风速（m/s）', '风速(m/s)', '风速']`
- `isWindSpeedHeader(h)`：比较归一化 header 是否命中候选；并提供包含关键词的兜底（关键词：`风速`）。

**Step 2: 添加宽松数值解析（仅用于风速）**

添加 `parseFirstNumber(raw)` 能从字符串中提取第一个数字并转为 number；返回 `null` 表示无法解析。

约束：
- 不改变现有 `toNumber()` 行为（避免影响其它指标）。
- 风速解析仅在 `home::风速` 路径使用。

**Step 3: 改造 getHomeMetricValue 对风速做特殊处理**

将 `getHomeMetricValue(row, header)` 修改为：

- 当 `header` 是规范维度 `风速` 时：
  - 在 `row.home_metrics` 里按候选名（归一化相等）优先查找；
  - 若没找到，再按关键词包含（归一化 header 包含 `风速`）兜底；
  - 命中后对 `value` 做宽松数值解析并返回 number/null。
- 否则维持原来的“精确 header 文本一致”匹配并返回原值。

---

### Task 3: 修复指标目录（catalog）阶段的风速交集与展示

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 折叠 homePerProject 的风速 header**

将 `homePerProject` 的 set 构造改为：

- 读取每个项目的 `home_metrics.header`；
- 对每个 header：
  - 若 `isWindSpeedHeader(header)` 为真，放入 `WIND_SPEED_CANONICAL`；
  - 否则放入原始 header 字符串；
- 形成 per-project set 后再做交集。

预期效果：
- 即使不同项目风速 header 写法不同，也能在交集中保留 `风速`。

**Step 2: 生成 home 选项时用规范维度输出**

改造 `home` 选项生成逻辑，确保：

- 如果 `firstHome` 中存在任意风速候选 header，则在输出序列中仅输出一次 `风速`；
- 最终 `value` 必须是 `home::风速`。

---

### Task 4: 前端验证（手工验收）

**Files:**
- Manual verify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 启动前端**

Run (from `frontend/`):
- `npm install`
- `npm run dev`

**Step 2: 验证“风速”出现在雷达图维度中**

在页面进入：
- 数据对比可视化看板 → 多项目多版本对比分析

操作：
- 选择至少 2 个项目（项目的风速 header 允许不一致，例如一个是 `风速（m/s）` 另一个是 `风速(m/s)`）
- 打开“选择雷达图维度指标”并确认存在 `风速`

期望：
- 维度列表包含 `风速`

**Step 3: 验证风速取值与表格一致**

操作：
- 选择包含 `风速` 的维度
- 观察雷达图各项目该维度的数值变化
- 切换到表格（同一批数据）对照“风速”展示

期望：
- 雷达图风速维度的取值不再恒为 0（在有数据前提下）
- 与表格识别到的风速数值一致（允许原始字符串包含单位/备注）

---

### Task 5: 文档更新

**Files:**
- Update (optional): `docs/plans/2026-04-09-projects-radar-wind-speed-mapping-design.md`

**Step 1: 补充实现结果**

在设计文档末尾补充：
- 实际落地方式（风速折叠 + 取值宽松解析）
- 若遇到非标准 header（如 `平均风速`）是否需要扩充候选集的结论

