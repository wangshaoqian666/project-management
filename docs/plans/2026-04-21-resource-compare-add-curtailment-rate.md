# 资源对比表新增限电率(%) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“单项目多版本对比分析”和“多项目多版本对比分析”的资源对比表中新增“限电率”一行（单位 %），并从库数据填充展示，兼容 0-1 与 0-100 两种口径。

**Architecture:** 前端两张资源对比表均从 `row.home_metrics` 的 `{header, value}` 数组中按候选表头匹配取值；新增一条资源行与 picker，并增加百分比数值兼容解析函数（0-1 自动 *100；字符串包含 % 或普通数字均可解析）。

**Tech Stack:** React 18 + Vite + antd，表格为自定义 JSX 渲染；数值展示复用 `formatCellValue`。

---

### Task 1: 单项目多版本资源对比表新增“限电率(%)”

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: 先做最小改动让 UI 出现新行**
- 在 `RESOURCE_ROWS` 中新增 `{ key: 'curtailment_rate', label: '限电率', unit: '%' }`
- 在 `RESOURCE_PICKERS` 中新增 `curtailment_rate` 的候选表头与 fallbackKeywords

**Step 2: 增加兼容解析并接入渲染**
- 新增 `normalizePercentValue(raw)`，支持：
  - number：0-1 → *100；其他原样
  - string：抽取首个数字；0-1 → *100
- 在资源对比行渲染中，对 `curtailment_rate` 使用该解析再传给 `renderValueCell`

**Step 3: 手工验证**
- 启动前端，进入单项目多版本对比分析页，确认资源对比多一行“限电率”，数值合理显示为 %。

---

### Task 2: 多项目多版本资源对比表新增“限电率(%)”

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 先做最小改动让 UI 出现新行**
- 同 Task 1，补齐 `RESOURCE_ROWS` 与 `RESOURCE_PICKERS`

**Step 2: 增加兼容解析并接入渲染**
- 同 Task 1，新增/复用 `normalizePercentValue(raw)` 并在 `curtailment_rate` 行渲染中使用

**Step 3: 手工验证**
- 进入多项目多版本对比分析页，确认资源对比多一行“限电率”，每个项目/版本列都能正确填充。

---

### Task 3: 构建验证

**Files:**
- None (command only)

**Step 1: 运行前端构建**
- 运行 `npm run build`
- 若环境 Node 24 出现无报错崩溃，改用 Node 22 临时执行构建验证

