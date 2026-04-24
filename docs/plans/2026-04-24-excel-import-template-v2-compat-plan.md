# Excel Import Template V2 Compatibility Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make Excel import use cost sheet as the source of truth for project name and map cost rows to income rows by (canonical project name + 建设投资) with multi-version splitting by 限电率.

**Architecture:** Parse the workbook into `cost_entries` and `income_entries`. Drive import by iterating cost entries, matching income entries by a composite key, then emitting one or more `version_data` payloads per matched limit-rate group. Continue using fingerprint-based skip logic for full duplicates.

**Tech Stack:** Flask, SQLAlchemy, openpyxl, pytest

---

### Task 1: Add fixture-based failing tests for Template V2 parsing

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/test_excel_template_import.py`
- Create: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/test_import_excel_template_v2_cost_driven.py`
- Fixture: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/fixtures/湖南资源摸排成本估算（模板文件V2）.xlsx`

**Step 1: Write failing tests**
- Load the fixture workbook.
- Assert we can locate required headers for:
  - cost sheet: 项目名称, 建设投资（万元） (or 建设投资)
  - income sheet: 项目名称, 建设投资（万元） (or 建设投资), 限电率 (or 限电率（%） variants)
- Assert the parser returns at least 1 cost entry and at least as many income entries.

**Step 2: Run tests to verify failure**
Run: `pytest backend/tests/test_import_excel_template_v2_cost_driven.py -q`
Expected: FAIL because parser/matcher APIs do not exist yet.

---

### Task 2: Implement robust header detection helpers

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/import_data.py`

**Step 1: Write failing unit tests**
- Add tests for `_normalize_header_key` and a new helper that can find a header column by candidates and optional row scan depth.

**Step 2: Implement minimal code**
- Add `_find_header_column_in_rows(workbook, ws, candidates, row_indices)` returning a column index.
- Add `_extract_numeric(value)` to normalize numbers from int/float/Decimal/str with commas and spaces.

**Step 3: Run tests**
Run: `pytest backend/tests -q`
Expected: PASS for helper tests.

---

### Task 3: Parse Template V2 into cost_entries and income_entries

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/import_data.py`
- Test: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/test_import_excel_template_v2_cost_driven.py`

**Step 1: Write failing tests**
- Ensure we can extract:
  - For each cost entry: raw_cost_name, canonical_name_key, official_name_candidate, investment_value, cost_items
  - For each income entry: raw_income_name, canonical_name_key, investment_value, limit_rate_signature, overview_items, profit_details

**Step 2: Implement minimal code**
- Introduce a new internal function `extract_template_v2_entries(workbook)` returning `{cost_entries, income_entries}`.
- Keep the existing `extract_template_projects` for backward compatibility; update preview/import to use the new entries when the workbook matches Template V2 features.

**Step 3: Run tests**
Run: `pytest backend/tests/test_import_excel_template_v2_cost_driven.py -q`
Expected: PASS.

---

### Task 4: Implement cost-driven mapping and multi-version emission in import_excel

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/import_data.py`
- Test: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/test_import_excel_template_v2_cost_driven.py`

**Step 1: Write failing tests**
- Using a temporary database (existing test setup pattern), import the fixture:
  - Assert the created Project uses the most complete official name.
  - Assert multiple versions are created when the same (canonical name + investment) has multiple limit rates.
  - Assert bracket-annotated income names map into the same Project.

**Step 2: Implement minimal code**
- Add `canonical_project_key(name)` removing bracket annotations and normalizing punctuation/spaces.
- Select official name as the longest candidate seen in cost sheet for the canonical key.
- Build mapping key `(canonical_key, investment_value)`; match income entries accordingly.
- For each limit_rate group, build `version_data` with cost_details from cost entry and home/profit from income entry.
- Preserve fingerprint skip logic; append results per emitted version.

**Step 3: Run tests**
Run: `pytest backend/tests -q`
Expected: PASS.

---

### Task 5: Update preview endpoint to reflect cost-driven import

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/import_data.py`
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/pages/Import.jsx` (optional, if preview response schema changes)

**Step 1: Write failing tests**
- Preview returns cost-based headers like 项目名称, 建设投资（万元）, 匹配收益条数, 限电率摘要.

**Step 2: Implement minimal code**
- If V2 template detected, compute preview rows from cost_entries and matched income_entries.
- Keep old preview behavior for old templates.

**Step 3: Run tests**
Run: `pytest backend/tests -q`
Expected: PASS.

