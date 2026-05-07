# Watermark Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 用户登录后，在系统主界面（AppLayout 内所有页面）显示水印：斜线排列、RGB(252,252,252)，内容为“用户名 + 当前时间（分钟级）”，例如：`PC 2026-05-07 20:07`。

**Architecture:** React 组件 `Watermark` 生成 canvas 平铺背景图并以 fixed 覆盖层渲染；每分钟刷新一次文字；挂载在 `AppLayout` 中以覆盖所有主界面页面且不覆盖 Antd 弹窗。

**Tech Stack:** React 18、react-router-dom、Antd、dayjs

---

### Task 1: Add watermark text formatter util (TDD)

**Files:**
- Create: `frontend/src/utils/watermarkText.mjs`
- Create: `frontend/tests/watermarkText.test.mjs`
- Modify: `frontend/package.json`

**Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { formatWatermarkText } from '../src/utils/watermarkText.mjs'

const d = new Date('2026-05-07T20:07:59')
assert.equal(formatWatermarkText('PC', d), 'PC 2026-05-07 20:07')
```

**Step 2: Run test to verify it fails**

Run: `npm run test:unit`
Expected: FAIL (module not found / export missing)

**Step 3: Write minimal implementation**

```js
export function formatWatermarkText(username, date = new Date()) {
  // uses dayjs internally
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:unit`
Expected: PASS

---

### Task 2: Implement Watermark component

**Files:**
- Create: `frontend/src/components/Watermark.jsx`
- Modify: `frontend/src/index.css`

**Step 1: Write minimal component**

- Props: `text` (string), `enabled` (boolean)
- Behavior: `enabled=false` returns `null`
- Render: fixed overlay div with `pointer-events: none`

**Step 2: Add canvas -> dataURL background**

- Build a small canvas (e.g., 320x240)
- Rotate context (e.g., -25deg) and draw text in `rgba(252,252,252,0.18)`
- Set overlay style:
  - `backgroundImage: url(dataURL)`
  - `backgroundRepeat: repeat`

**Step 3: Add minute-level refresh**

- In component state, update every minute boundary then every 60s
- Re-generate `text` in parent (AppLayout) or inside Watermark based on username

---

### Task 3: Mount watermark in AppLayout

**Files:**
- Modify: `frontend/src/App.jsx`

**Step 1: Read username from localStorage user**

- `const username = user?.username`
- Watermark enabled only when username exists

**Step 2: Ensure not covering Modal/Drawer**

- Set `z-index` to a value lower than Antd modal default (1000), e.g. 900

---

### Task 4: Verification

**Step 1: Run frontend unit tests**

Run: `npm run test:unit`
Expected: PASS

**Step 2: Manual smoke check**

Run: `npm run dev`
Expected:
- 登录后任一主界面页面都出现斜向平铺水印
- 打开弹窗/抽屉时，弹窗位于水印之上

