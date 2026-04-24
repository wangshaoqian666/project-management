# Version Diff Rate Hover Tooltip Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在“数据对比-版本变迁”的版本差异表中，对变化率（正/负）单元格悬停 >=0.5s 时，在鼠标位置弹出小提示框，显示“对比-基准=差值”与“(差值/基准)*100%=变化率”的完整公式与数值。

**Architecture:** 将延迟悬停与提示框渲染集中在 `VersionDiffTemplateTable.jsx` 的 `renderRateCell(base, target)` 入口，统一覆盖资源/成本/收益三块的变化率列。提示框使用 `position: fixed` 以 `clientX/clientY` 定位并通过 React state 控制显示/隐藏。

**Tech Stack:** React（hooks）、现有样式文件 `frontend/src/index.css`。

---

### Task 1: Add hover-tooltip state and handlers

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: Implement minimal state**
- 增加 `useState/useRef/useEffect` 引用
- 增加 `hoverTimerRef/cursorRef` 等 ref 以实现 0.5s 延迟与光标坐标缓存
- 增加 `tip` state 记录 `{ visible, x, y, lines[] }`

**Step 2: Wire into rate cell**
- 在 `renderRateCell(base, target)` 内：
  - 仅当 `r !== null && r !== 0` 才启用悬停
  - `onMouseEnter` 启动 `setTimeout(500ms)`，到时根据最新坐标显示提示框
  - `onMouseMove` 更新最新光标坐标
  - `onMouseLeave` 清理 timer 并隐藏提示框
- 提示内容：
  - `对比数据 - 基准数据 = 差值`
  - `(差值 / 基准数据) * 100% = 变化率`

**Step 3: Render tooltip container**
- 在组件根部增加提示框渲染（条件显示）

---

### Task 2: Add tooltip CSS

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: Add styles**
- 新增 `.vdtt-tip`（或同类命名）：
  - `position: fixed; z-index` 足够高
  - `background: #fff; border; box-shadow; padding; font-size` 小而清晰
  - `pointer-events: none` 避免干扰 hover
  - `white-space: nowrap`（或按需换行）

---

### Task 3: Manual verification

**Checks:**
- 悬停正/负变化率单元格 >=0.5s 出现提示，移出立即消失
- 变化率为 0 或 `-`（空值）不出现提示
- 提示内容数值与单元格变化率一致（保留 2 位）

---

### Task 4: Prevent tooltip from overflowing viewport

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/index.css`

**Step 1: Flip direction when overflowing**
- 显示/移动提示框时，根据 `window.innerWidth` 判断是否会超出右边界
- 若会溢出，则改为“向左侧显示”（在光标左侧展开），并做基础边界裁剪避免贴边/出界

**Step 2: Add CSS for left alignment**
- 新增 `.vdtt-tip-left`（或同类命名），用 `transform: translateX(-100%)` 实现向左展开

**Step 3: Manual checks**
- 最右侧变化率列悬停时，提示框不再向右溢出，内容可完整观察
