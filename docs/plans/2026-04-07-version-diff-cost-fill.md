# Version Diff Cost Section Fill Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fill the “版本差异” template table’s 成本对比 section using the same mapping as the single-version 成本构成表 (excluding remarks), and compute per-cell change rates.

**Architecture:** Reuse the existing cost composition row builder to derive a normalized row set for base/target versions. Map template row keys to cost composition item names, render base/target values, and compute change rate as `(target-base)/base*100%` with 2 decimals and color coding.

**Tech Stack:** React 18, Vite, existing utils: `buildCostCompositionTableRows`, `formatCellValue`

---

### Task 1: Reuse cost composition row builder for base/target

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Steps:**
1. Import `buildCostCompositionTableRows` and `formatCellValue`.
2. Build base/target cost rows using `{ cost_details, home_metrics }` from the resolved base/target version rows.
3. Convert row arrays to `Map(item -> row)` for O(1) lookup.

### Task 2: Implement cost row key → item mapping

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`

**Steps:**
1. Create a constant mapping from `COST_ROWS.key` to the exact `item` strings used in `buildCostCompositionTableRows`.
2. Handle special derived/summary rows:
   - “合计” renders in the “总价(万)” column.
   - “单位千瓦造价/去除风机、塔筒单位千瓦造价” render in the “单位千瓦指标(元/kW)” column (value source is the derived row’s numeric value).

### Task 3: Compute and render change rates

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/index.css`

**Steps:**
1. Add a rate calculation helper:
   - Missing base/target -> render “-”
   - base=0 and target=0 -> 0.00%
   - base=0 and target!=0 -> render “-”
   - else compute `(target-base)/base*100` and keep 2 decimals
2. Apply color rules to rate cells:
   - positive green, negative red, zero black

### Task 4: Verify build

**Steps:**
1. Run `npm run build` in `frontend`.
2. Open the “版本差异” page and confirm cost section cells render correctly and rates are formatted and colored.
