# Excel Import Template V3 Cost Columns Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 支持模板 V3 在“成本汇总表”新增两列（汇集站分摊费、外线分摊费）顺利入库，并在项目分项成本详情与成本构成/成本汇总表中按顺序展示。

**Architecture:** 仍以 `ProjectVersion.data.cost_details` 保存成本明细（[{header,value}]）。后端统一做表头归一化与缺失补齐，并强制插入顺序；前后端成本构成表扩展固定行定义与表头映射。

**Tech Stack:** Python (Flask + openpyxl), React, antd Table

---

### Task 1: 后端导入支持新增列（TDD）

**Files:**
- Modify: [import_data.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/routes/import_data.py)
- Create/Modify Test: `backend/tests/test_import_template_v3_cost_columns.py`
- Fixture: `backend/tests/fixtures/湖南资源摸排成本估算（模板文件V3）.xlsx`

**Step 1: 写失败测试（导入解析后 cost_details 含两列且顺序正确）**

```python
from openpyxl import load_workbook

def _headers(cost_details):
    return [it.get("header") for it in cost_details if isinstance(it, dict)]

def test_import_template_v3_cost_columns_headers_and_order():
    wb = load_workbook("backend/tests/fixtures/湖南资源摸排成本估算（模板文件V3）.xlsx", data_only=False)
    projects = extract_template_projects(wb)
    assert projects, "fixture should contain at least one project row"
    cost_details = projects[0]["cost"]
    hs = _headers(cost_details)
    assert "汇集站分摊费（万元）" in hs
    assert "外线分摊费（万元）" in hs
    idx_unseen = hs.index("不可预见费（万元）") if "不可预见费（万元）" in hs else hs.index("不可预计费（万元）")
    idx_hub = hs.index("汇集站分摊费（万元）")
    idx_line = hs.index("外线分摊费（万元）")
    idx_res = hs.index("资源费（万元）")
    assert idx_unseen < idx_hub < idx_line < idx_res
```

**Step 2: 运行测试确保失败**

Run: `pytest -q backend/tests/test_import_template_v3_cost_columns.py::test_import_template_v3_cost_columns_headers_and_order`
Expected: FAIL（缺少表头或顺序不满足）

**Step 3: 最小实现**
- 在导入层扩展成本表头别名映射，新增两列的 canonical header（带“（万元）”）
- 将 `_ensure_resource_fee_before_remark()` 升级为通用规范化函数，负责：
  - 补齐缺失：汇集站分摊费（万元）、外线分摊费（万元）、资源费（万元）默认值 0
  - 保证顺序：不可预见费（或不可预计费）→ 汇集站分摊费 → 外线分摊费 → 资源费 → 备注
- 让 `extract_template_projects()` / 相关导入路径落库前调用该规范化函数

**Step 4: 运行测试确保通过**

Run: `pytest -q backend/tests/test_import_template_v3_cost_columns.py::test_import_template_v3_cost_columns_headers_and_order`
Expected: PASS

---

### Task 2: 项目详情接口返回兼容历史版本顺序（TDD）

**Files:**
- Modify: [projects.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/routes/projects.py)
- Create/Modify Test: `backend/tests/test_projects_cost_details_normalization.py`

**Step 1: 写失败测试（规范化函数可对缺失列补 0 并插入顺序）**

```python
def test_projects_cost_details_normalization_inserts_new_columns_in_order():
    cost_details = [
        {"header": "不可预见费（万元）", "value": 1},
        {"header": "资源费（万元）", "value": 2},
        {"header": "备注", "value": "x"},
    ]
    fixed = _normalize_cost_details_for_display(cost_details)
    hs = [it.get("header") for it in fixed if isinstance(it, dict)]
    assert hs.index("不可预见费（万元）") < hs.index("汇集站分摊费（万元）") < hs.index("外线分摊费（万元）") < hs.index("资源费（万元）") < hs.index("备注")
```

**Step 2: 运行测试确保失败**

Run: `pytest -q backend/tests/test_projects_cost_details_normalization.py::test_projects_cost_details_normalization_inserts_new_columns_in_order`
Expected: FAIL（函数不存在/行为不符合）

**Step 3: 最小实现**
- 在 `projects.py` 增加 `_normalize_cost_details_for_display()`（或复用同名逻辑）并替换现有 `_ensure_resource_fee_before_remark()` 调用点
- 对 latest 与 versions 全部应用规范化，确保旧数据也按顺序显示

**Step 4: 运行测试确保通过**

Run: `pytest -q backend/tests/test_projects_cost_details_normalization.py::test_projects_cost_details_normalization_inserts_new_columns_in_order`
Expected: PASS

---

### Task 3: 后端成本构成工具支持新增项（TDD）

**Files:**
- Modify: [cost_composition.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/utils/cost_composition.py)
- Create/Modify Test: `backend/tests/test_cost_composition_v3_columns.py`

**Step 1: 写失败测试（build_cost_composition_rows 输出含新增两行且顺序正确）**

```python
def test_cost_composition_rows_include_new_cost_items_in_order():
    cost_details = [
        {"header": "不可预见费（万元）", "value": 1},
        {"header": "汇集站分摊费（万元）", "value": 3},
        {"header": "外线分摊费（万元）", "value": 4},
        {"header": "资源费（万元）", "value": 2},
    ]
    rows = build_cost_composition_rows(cost_details, home_metrics=[])
    items = [r.get("item") for r in rows if r.get("rowType") == "item"]
    assert "汇集站分摊费" in items
    assert "外线分摊费" in items
    assert items.index("不可预见费") < items.index("汇集站分摊费") < items.index("外线分摊费") < items.index("资源费")
```

**Step 2: 运行测试确保失败**

Run: `pytest -q backend/tests/test_cost_composition_v3_columns.py::test_cost_composition_rows_include_new_cost_items_in_order`
Expected: FAIL（未包含新 item 或顺序不对）

**Step 3: 最小实现**
- 在 `COST_TOTAL_HEADER_MAP` 增加两项：汇集站分摊费、外线分摊费
- 在 `COST_ROW_DEFS` 中将其插入“不可预见费”与“资源费”之间

**Step 4: 运行测试确保通过**

Run: `pytest -q backend/tests/test_cost_composition_v3_columns.py::test_cost_composition_rows_include_new_cost_items_in_order`
Expected: PASS

---

### Task 4: 前端成本构成表支持新增项并按顺序显示（TDD/验证）

**Files:**
- Modify: [costCompositionTable.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/utils/costCompositionTable.mjs)
- (Optional) Create/Modify Test: `frontend/src/utils/__tests__/costCompositionTable.test.*`

**Step 1: 写失败测试或最小验证用例（新增两行存在且顺序正确）**

```js
const rows = buildCostCompositionTableRows({
  costDetails: [
    { header: '不可预见费（万元）', value: 1 },
    { header: '汇集站分摊费（万元）', value: 3 },
    { header: '外线分摊费（万元）', value: 4 },
    { header: '资源费（万元）', value: 2 }
  ],
  homeMetrics: []
})
const items = rows.filter(r => r.rowType === 'item').map(r => r.item)
expect(items.indexOf('不可预见费')).toBeLessThan(items.indexOf('汇集站分摊费'))
```

**Step 2: 实现**
- 扩展 `COST_TOTAL_HEADER_MAP`
- 调整 `COST_ROW_DEFS` 插入两行并保证顺序

**Step 3: 运行前端测试/构建验证**
- 若已有前端测试框架：运行对应 test
- 否则至少运行：`npm test` 或 `npm run build`（按项目实际脚本）

---

### Task 5: 项目分项成本详情（明细表）顺序验证

**Files:**
- Verify: [CostDetail.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/pages/CostDetail.jsx)
- Verify: [ProjectDetail.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/pages/ProjectDetail.jsx)

**Step 1: 通过接口返回顺序保证 headers 顺序**
- 确保后端 `get_project` 返回的 `cost_details` 及每个 version 的 `cost_details` 已规范化
- 前端现有“首次出现顺序”收集 headers 的逻辑会自然保持顺序，无需额外排序

**Step 2: 手工验证**
- 导入 fixture 对应项目后，打开项目详情与项目分项成本详情页面，确认两列存在且顺序正确

