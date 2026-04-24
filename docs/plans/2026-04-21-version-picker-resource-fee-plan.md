# Version Picker Resource Fee Display Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在单项目单版本、单项目多版本、多项目多版本对比分析中，版本下拉选项与已选值均显示“资源费”提示（灰色斜体）。

**Architecture:** 采用方案 A：前端在版本选择器内复用 `POST /api/compare/versions` 预取各版本 `cost_details`，解析“资源费（万元）”并缓存到 `projectId -> version -> feeWan`；下拉 option 的 `label` 使用 ReactNode 拼接提示文案并应用全局 CSS class。

**Tech Stack:** React 18, Ant Design 5, Vite 8, Axios

---

### Task 1: 新增资源费解析与展示格式工具

**Files:**
- Create: `frontend/src/utils/resourceFee.mjs`
- Create: `frontend/scripts/test-resourceFee.mjs`
- Modify: `frontend/package.json`（增加 `test:unit` 脚本）

**Step 1: Write the failing test**

创建 `frontend/scripts/test-resourceFee.mjs`，覆盖：
- 能从 `cost_details` 里识别 `资源费（万元）/资源费(万元)/资源费`
- 不存在资源费时返回 `0`
- `formatResourceFeeHintText(0) -> （不含资源费）`
- `formatResourceFeeHintText(100) -> （含资源费100万元）`

**Step 2: Run test to verify it fails**

Run:
```bash
cd frontend
npm run test:unit
```
Expected: FAIL（找不到模块或断言失败）

**Step 3: Write minimal implementation**

在 `frontend/src/utils/resourceFee.mjs` 实现：
- `extractResourceFeeWan(costDetails): number | null`（取到数值返回 number，取不到返回 0）
- `formatResourceFeeHintText(feeWan, status): string`（`status` 支持 `ready|loading|error`）

**Step 4: Run test to verify it passes**

Run:
```bash
cd frontend
npm run test:unit
```
Expected: PASS（无输出或显示 OK）

---

### Task 2: 增加全局样式（灰色斜体）

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: Add CSS class**

新增 `.version-fee-hint`：
- `color: rgba(0,0,0,0.45)`（与 Antd 次要文字接近）
- `font-style: italic`

**Step 2: Verify in dev**

Run:
```bash
cd frontend
npm run dev
```
Expected: 页面可加载（后续任务会出现该样式）

---

### Task 3: 单项目（单版本/多版本）版本选择器展示资源费

**Files:**
- Modify: `frontend/src/components/visualization/SingleProjectVersionDrawer.jsx`
- Modify: `frontend/src/services/api.js`（若需要新导出则跳过；优先直接复用已有 `compareVersions`）

**Step 1: Wire cache + prefetch**

在 drawer 内新增缓存 state：
- `resourceFeeCacheByProject: { [projectId]: { [version]: { feeWan, status } } }`

触发预取：
- 选中项目（Radio 改变）后预取 `1..maxVersion` 的资源费
- drawer 打开且已有 `valueProjectId` 时也进行预取

**Step 2: Render options with hint**

版本 options 的 `label` 改为 ReactNode：
- `v${version}` + `<span className="version-fee-hint">（…）</span>`
并保证已选值展示一致（使用 `label` 作为展示文本）。

**Step 3: Verify manually**

打开：
- 单项目单版本：选择项目后展开版本下拉，能看到 “（不含资源费）/（含资源费100万元）”
- 单项目多版本：多选 tag 也显示同样提示

---

### Task 4: 多项目版本选择器展示资源费

**Files:**
- Modify: `frontend/src/components/visualization/ProjectPickerWithVersionDrawer.jsx`

**Step 1: Wire cache + prefetch**

在 drawer 内新增缓存 state（同 Task 3）并在：
- 勾选项目时预取该项目 `1..maxVersion`
- drawer 打开且已有勾选项时批量预取

**Step 2: Render options with hint**

每个项目的版本下拉 options 使用同一套 label 生成逻辑。

**Step 3: Verify manually**

打开多项目对比抽屉：
- 勾选项目后版本下拉能看到资源费提示
- 选择某版本后输入框显示同样提示

---

### Task 5: versions tab 的“基准/对比版本”下拉同步展示资源费（可选但推荐）

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: Build options with hint**

基于 `versionsResult.rows` 中每个版本的 `cost_details` 解析资源费并拼接 label，使基准/对比版本下拉展示与抽屉一致。

**Step 2: Verify manually**

选择项目与多个版本并加载数据后：
- 基准版本 / 对比版本下拉也显示资源费提示

---

### Task 6: 统一版本下拉宽度以完整显示资源费提示

**Goal:** 单项目单版本内部分析、多项目多版本对比分析的版本下拉宽度与单项目多版本对比分析一致，并确保“（含/不含资源费…）”不易被截断。

**Files:**
- Modify: `frontend/src/components/visualization/SingleProjectVersionDrawer.jsx`
- Modify: `frontend/src/components/visualization/ProjectPickerWithVersionDrawer.jsx`

**Step 1: Write verification steps**

在本地打开三种分析页，分别进入“选择项目及版本”抽屉：
- 单项目单版本：版本下拉与已选值能完整显示资源费提示
- 单项目多版本：多选 tag 与下拉能完整显示资源费提示
- 多项目多版本：每个项目的版本下拉与已选值能完整显示资源费提示

**Step 2: Implement width unification**

在两处抽屉组件内统一版本 Select 的宽度为 `320px`：
- 单项目抽屉：单选/多选两种模式都使用同一宽度
- 多项目抽屉：每个项目的版本下拉使用同一宽度

**Step 3: Run unit tests**

Run:
```bash
cd frontend
npm run test:unit
```
Expected: PASS
