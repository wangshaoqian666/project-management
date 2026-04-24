# Table Hover Row/Col Glow Outline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 鼠标悬停任意表格单元格时，仅在当前表格区块内，为该单元格所在行与列绘制紫色荧光最外侧边框，提升行列定位效率。

**Architecture:** 采用“叠加描边层”的方式：在表格外包一层事件委托容器，计算当前 hover 的 `td/th`、其所属 `tr` 与 `table` 的 viewport 矩形，并用 `position: fixed` 的两块 overlay 绘制行/列外框（不改变原有表格布局与边框线）。

**Tech Stack:** React 18、Ant Design Table、原生 DOM `getBoundingClientRect`、全局 CSS（frontend/src/index.css）。

---

### Task 1: 提取纯函数计算逻辑 + 单元测试

**Files:**
- Create: `frontend/src/utils/tableHoverGlowOutline.mjs`
- Test: `frontend/tests/tableHoverGlowOutline.test.mjs`
- Modify: `frontend/package.json`

**Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { computeOutlineRects } from '../src/utils/tableHoverGlowOutline.mjs'

const r = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height })

{
  const out = computeOutlineRects({
    tableRect: r(10, 20, 300, 200),
    rowRect: r(15, 80, 250, 22),
    cellRect: r(60, 80, 40, 22)
  })
  assert.deepEqual(out.row, { left: 10, top: 80, width: 300, height: 22 })
  assert.deepEqual(out.col, { left: 60, top: 20, width: 40, height: 200 })
}
```

**Step 2: Run test to verify it fails**

Run: `node frontend/tests/tableHoverGlowOutline.test.mjs`
Expected: FAIL（找不到模块或 computeOutlineRects 未定义）

**Step 3: Write minimal implementation**

```js
export function computeOutlineRects({ tableRect, rowRect, cellRect }) {
  if (!tableRect || !rowRect || !cellRect) return { row: null, col: null }
  if (![tableRect, rowRect, cellRect].every(r => Number.isFinite(r.left) && Number.isFinite(r.top) && Number.isFinite(r.width) && Number.isFinite(r.height))) {
    return { row: null, col: null }
  }
  return {
    row: { left: tableRect.left, top: rowRect.top, width: tableRect.width, height: rowRect.height },
    col: { left: cellRect.left, top: tableRect.top, width: cellRect.width, height: tableRect.height }
  }
}
```

**Step 4: Run test to verify it passes**

Run: `node frontend/tests/tableHoverGlowOutline.test.mjs`
Expected: PASS（无输出/退出码 0）

**Step 5: Wire into test script**

Modify `frontend/package.json` script `test:unit` to include `node tests/tableHoverGlowOutline.test.mjs`

---

### Task 2: 新增可复用 Hover 外框包装组件

**Files:**
- Create: `frontend/src/components/table/TableHoverGlowOutline.jsx`
- Modify: `frontend/src/index.css`

**Step 1: Write the failing “smoke” check (manual)**

Run: `npm --prefix frontend run dev`
Expected: 悬停单元格时当前表格出现行/列紫色外框；不影响 tooltip、备注编辑、checkbox 点击。

**Step 2: Implement wrapper component**

Key behaviors:
- 事件委托：在容器上监听 `onMouseMove`，用 `e.target.closest('td,th')` 找单元格
- 区块隔离：以 `cell.closest('table')` 作为当前 block，外框只覆盖该 table 的 rect
- 行外框：以 `rowRect.top/height` + `tableRect.left/width`
- 列外框：以 `cellRect.left/width` + `tableRect.top/height`
- 清理：`onMouseLeave` 清空 state
- 稳定性：`onScrollCapture` 与 `window.resize` 时如仍有 active cell，则重新计算 rect
- overlay：`position: fixed; pointer-events: none;` 两个 div 分别画 row/col

---

### Task 3: 接入“单项目多版本对比 / 多项目多版本对比”模板表

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Steps:**
1. 在两文件顶部引入 `TableHoverGlowOutline`
2. 将原本的 `<div className="vdtt-scroll">...</div>` 包一层：
   - `<TableHoverGlowOutline> <div className="vdtt-scroll">...</div> </TableHoverGlowOutline>`
3. 手工验证：
   - 悬停普通数值单元格：行/列出现紫色外框
   - 悬停变化率 tooltip 单元格：外框存在且 tooltip 仍正常
   - 悬停备注可编辑表头：外框存在且双击编辑不受影响

---

### Task 4: 接入“单项目单版本内部分析”两张 antd Table

**Files:**
- Modify: `frontend/src/components/visualization/CostComposition.jsx`
- Modify: `frontend/src/components/visualization/ProfitStructure.jsx`

**Steps:**
1. 引入 `TableHoverGlowOutline`
2. 将 `<Table ... />` 用 `<TableHoverGlowOutline>...</TableHoverGlowOutline>` 包裹
3. 手工验证：
   - 悬停偏差高亮单元格：外框存在且 tooltip 正常
   - 悬停备注单元格并双击编辑：外框不挡交互

---

### Task 5: 样式实现（紫色荧光外框）

**Files:**
- Modify: `frontend/src/index.css`

**Steps:**
1. 新增 row/col overlay 基础样式（border + glow）
2. 确保 `z-index` 高于表格但低于 `.vdtt-tip`（tooltip）
3. 确保 overlay `pointer-events: none`

---

### Task 6: 验证

**Run:**
- `npm --prefix frontend run test:unit`
- `npm --prefix frontend run dev`（手工检查 3 个入口表格）

**Expected:**
- 单元测试通过
- 三处功能表格 hover 行/列仅在当前表格区块内出现紫色荧光外框
- 不影响现有 tooltip、滚动、编辑备注、checkbox 等交互

