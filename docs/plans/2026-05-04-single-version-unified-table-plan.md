# Single Version Unified Analysis Table Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Reuse the multi-version template table UI for “单项目单版本内部分析”, showing a single-version unified table (资源/成本/收益) without “对比列/变化率列”, and remove the manual “成本/收益” selector while keeping charts.

**Architecture:** Extend `VersionDiffTemplateTable` with a `mode="single"` rendering path that uses the same visual template but only renders one version column group. In the single-version tab, always render the unified table, and keep charts as an optional section. Cost composition remarks remain editable and are saved via the existing `saveCostCompositionRemarks` API.

**Tech Stack:** React 18, Vite, Ant Design, plain HTML `<table>` template + existing CSS.

---

### Task 1: Add single-mode rendering to VersionDiffTemplateTable

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Step 1: Add a new prop and derive “single” view model**
- Add prop `mode` with default `'versions'`.
- In `mode === 'single'`, treat `baseVersion` as the selected single version, ignore `targetVersion`, and only compute `baseRow`.
- Compute column widths for single-mode so the table uses the full available width (4 data columns in resource/cost).

**Step 2: Render “资源/成本/收益” blocks without target/change columns**
- Resource block:
  - Section title uses a single-mode label (e.g. “资源信息”).
  - Only render one merged value group (colSpan=4) for the selected version.
- Cost block:
  - Section title uses a single-mode label (e.g. “成本”).
  - Only render one set of cost columns: 数量 / 单价(万) / 总价(万) / 单位千瓦指标(元/kW).
  - Show cost item remarks inline (under the cost item label) for `rowType === 'item'`.
- Profit block:
  - Section title uses a single-mode label (e.g. “收益”).
  - Only render one set of tier columns (no “变化率” columns).

**Step 3: Keep cost remarks editable & saveable**
- Initialize remarks draft from `baseRow.cost_composition_remarks`.
- Provide editing UI (double-click to edit) for each cost item.
- Add a “保存更改” button (single-mode only) that calls:
  - `saveCostCompositionRemarks(projectId, baseVersion, remarksDraft)`
- Disable editing for viewer role and when `projectId`/`baseVersion` is missing.

**Step 4: Ensure versions-mode behavior is unchanged**
- Keep all existing props and behaviors in versions-mode, including export, deviation analysis, dynamic calc mode, and existing remark behavior for resource project remarks.

---

### Task 2: Update single-version tab UI to always show unified table

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: Remove the manual “成本构成/收益结构” selector**
- Remove `metricGroup` state and its `<Select>` UI in the `activeTab === 'single'` toolbar.

**Step 2: Add the unified single-version table**
- When `singleResult` is loaded, render a unified table using:
  - `<VersionDiffTemplateTable mode="single" rows={[singleResult.row]} projectId={singleProjectId} baseVersion={singleVersion} />`
- Render a placeholder card when there is no loaded single version row.

**Step 3: Keep charts as an optional section**
- Change the single-tab action button label to “绘制图表”.
- When `singleChartDrawn` is true, render:
  - `CostComposition` (chart only)
  - `ProfitStructure` (chart only)

---

### Task 3: Add chart-only support to existing chart components (avoid duplicate tables)

**Files:**
- Modify: `frontend/src/components/visualization/CostComposition.jsx`
- Modify: `frontend/src/components/visualization/ProfitStructure.jsx`

**Step 1: Add a prop to hide tables**
- Add `hideTable = false` prop to both components.
- When `hideTable` is true:
  - Keep chart rendering as-is.
  - Do not render the data table portion.
  - For `CostComposition`, hide table-only controls (e.g. deviation/dynamic calc/save buttons) to avoid confusion.

---

### Task 4: Verification

**Step 1: Run unit tests**
- Run: `npm run test:unit` (in `frontend`)
- Expected: All node-based tests pass.

**Step 2: Run build**
- Run: `npm run build` (in `frontend`)
- Note: If Node 24 crashes, temporarily run build with Node 22 as the existing project workaround.

**Step 3: Manual UI sanity check**
- Open `/compare` page.
- In “单项目单版本内部分析”:
  - Selecting a project+version loads the unified table containing 资源/成本/收益 blocks.
  - No “对比列/变化率列” exist.
  - Cost item remarks can be edited and saved.
  - Clicking “绘制图表” shows both charts, without duplicating tables.

