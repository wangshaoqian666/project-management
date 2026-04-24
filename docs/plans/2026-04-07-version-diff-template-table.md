# Version Diff Template Table Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the “版本差异” table with a fixed template table matching the provided screenshot, without requiring users to pick metrics.

**Architecture:** Create a new React component that renders three stacked HTML tables (资源对比/成本对比/收益对比). Keep version selectors and upstream compare API unchanged. Dynamically determine profit “电价” columns from uploaded `profit_details.headers`.

**Tech Stack:** React 18, Vite, Ant Design (layout only), plain HTML `<table>` + CSS

---

### Task 1: Add new template component

**Files:**
- Create: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/index.css`

**Steps:**
1. Implement a component that accepts `{ rows, baseVersion, targetVersion }`.
2. Resolve base/target rows from `rows` by `version`.
3. Derive profit price headers from `profit_details.headers` (prefer headers containing “电价”; fallback to all headers; if still empty, use a small default list).
4. Render three stacked HTML tables with proper `rowSpan/colSpan` headers and left colored section cells.
5. Add CSS for borders, header backgrounds, alignment, vertical section titles, and seamless stacked borders.

### Task 2: Wire it into “版本差异” card

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Steps:**
1. Replace `VersionDiffTable` import/usage with `VersionDiffTemplateTable`.
2. Keep existing “基准/对比” version `<Select>` controls unchanged.
3. Ensure the diff table renders even if no versions are selected or rows are empty.

### Task 3: Verify build

**Steps:**
1. Run `npm run build` in `frontend`.
2. Manually open the compare page and confirm the template table renders and profit columns are dynamic.

