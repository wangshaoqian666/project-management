# Profit Compare Hide 5% Rows Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在“单项目多版本对比分析 / 多项目多版本对比分析”的收益对比表中，当后端未提供 5% 档位列时，不显示 5% 三行，且不再误把 5% 映射到 5.5%。

**Architecture:**  
收益对比表的行是前端固定行定义（`PROFIT_ROWS`）+ 按 `profit_details.headers` 的列索引映射取值。修复分两段：  
1）修正列索引映射：5% 只匹配“5%”列，不再被“5.5%”误命中；  
2）渲染/导出时按映射结果判断是否存在 5% 列，若不存在则过滤掉 `p5_*` 三行。

**Tech Stack:** React 18 + Vite；Node 脚本测试（`frontend/tests/*.test.mjs`）。

---

### Task 1: 修正 5% 表头匹配不误命中 5.5%

**Files:**
- Modify: `frontend/src/utils/profitHeaderMapping.mjs`
- Test: `frontend/tests/profitHeaderMapping.test.mjs`

**Step 1: Write the failing test**

在 `profitHeaderMapping.test.mjs` 增加用例：仅提供 5.5% 三列（无 5%）时：
- `idx.p55_*` 指向正确索引
- `idx.p5_*` 全为 `-1`

**Step 2: Run test to verify it fails**

Run: `npm run test:unit` (cwd: `frontend`)  
Expected: FAIL（当前实现会让 `p5_*` 误匹配到 5.5%）

**Step 3: Write minimal implementation**

在 `profitHeaderMapping.mjs` 中把“按关键字 fallbackKeywords 包含 pct”替换为“百分比精确边界匹配 + 业务关键字匹配”，保证：
- pct=`5%` 不会在 `5.5%` 中被命中
- pct=`5.5%` 不会在 `15.5%` 之类中误命中

**Step 4: Run test to verify it passes**

Run: `npm run test:unit` (cwd: `frontend`)  
Expected: PASS

---

### Task 2: 动态隐藏收益对比表中的 5% 三行（含导出）

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: Implement row visibility decision**

在两个组件中增加 memo：
- `showP5ProfitRows`：任一参与对比的 `profitInfo.idx` 中 `p5_price/p5_profit/p5_unit_price` 存在（>=0）则为 true
- `profitRowsToRender`：当 `showP5ProfitRows` 为 false 时过滤掉 `key` 以 `p5_` 开头的三行

**Step 2: Apply to table rendering**

把收益对比表 `tbody` 的 `PROFIT_ROWS.map(...)` 改为 `profitRowsToRender.map(...)`。

**Step 3: Apply to export model**

把导出块 `buildProfitBlock` 里涉及：
- `totalRows = PROFIT_ROWS.length + 2`
- `PROFIT_ROWS.forEach(...)`

替换为基于 `profitRowsToRender` 的长度与遍历，确保导出也不会出现 5% 三行（当后端没 5% 时）。

**Step 4: Manual check**

在页面（单项目/多项目对比）确认：
- 当前仅有 5.5% 的数据库下，收益对比表不再出现 5% 三行
- 若后端未来补齐 5% 列，收益对比表自动出现 5% 三行且取值正确

---

### Task 3: 全量验证

**Step 1: Run unit tests**

Run: `npm run test:unit` (cwd: `frontend`)  
Expected: 全部输出 ok，退出码为 0

