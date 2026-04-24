# Curtailment Rate Display In Compare Tables Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在单项目多版本对比分析、多项目多版本对比分析的资源对比表中，按数据库“前x年限电n%，后y年限电m%”规则展示限电率，并在分段限电时将变化率显示为“-”。

**Architecture:** 抽取前端工具函数统一解析与格式化限电率；资源对比表格取数处改用该工具函数。分段限电返回字符串（文本），使变化率列保持“-”。

**Tech Stack:** React 18, Vite, Node tests (*.test.mjs)

---

### Task 1: Add shared formatter utility

**Files:**
- Create: `frontend/src/utils/curtailmentRateFormat.mjs`
- Test: `frontend/tests/curtailmentRateFormat.test.mjs`

**Step 1: Write the failing tests**

```js
import assert from 'node:assert/strict'
import { formatCurtailmentRateForCompare } from '../src/utils/curtailmentRateFormat.mjs'

assert.equal(
  formatCurtailmentRateForCompare('前20年限电10%，后0年限电0%'),
  10
)
assert.equal(
  formatCurtailmentRateForCompare('前15年限电8%，后5年限电3%'),
  '8%(前15年)，3%(后5年)'
)
assert.equal(
  formatCurtailmentRateForCompare('10%'),
  10
)
assert.equal(
  formatCurtailmentRateForCompare(0.1),
  10
)
```

**Step 2: Run test to verify it fails**

Run: `npm run test:unit` (from `frontend/`)
Expected: FAIL because the module/function does not exist.

**Step 3: Write minimal implementation**

- 实现 `formatCurtailmentRateForCompare(raw)`：
  - 若能从字符串解析出 `x,y,n,m`：
    - `x===20 && y===0` → 返回 number `n`
    - `x<20 && y!==0` → 返回 string `n%(前x年)，m%(后y年)`
  - 否则回退到旧百分比归一化：字符串带 `%` 取首个数字；否则 0~1 视为小数×100；其他直接数值化返回。

**Step 4: Run test to verify it passes**

Run: `npm run test:unit` (from `frontend/`)
Expected: PASS.

---

### Task 2: Wire into single-project multi-version resource table

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: Update resource value extraction**

- `curtailment_rate` 从 `home_metrics` 取 raw 后，改为 `formatCurtailmentRateForCompare(raw)`。
- 保持其他字段逻辑不变。

**Step 2: Verify behavior**

- 对于分段限电：限电率单元格为文本，变化率列显示 `-`。
- 对于 20/0：限电率为数字，变化率按现有规则正常计算与提示。

---

### Task 3: Wire into multi-project multi-version resource table

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: Update resource value extraction**

- `curtailment_rate` 同步改为 `formatCurtailmentRateForCompare(raw)`。

**Step 2: Verify behavior**

- 同 Task 2 的两类场景。

---

### Task 4: Verification

**Files:**
- Modify: `frontend/package.json` (only if needed to include the new test)

**Step 1: Ensure unit tests include new test file**

- 若现有 `test:unit` 是逐个列举测试文件，则把 `tests/curtailmentRateFormat.test.mjs` 加入 scripts。

**Step 2: Run full unit tests**

Run: `npm run test:unit` (from `frontend/`)
Expected: PASS.

