# Resource Compare Project Remarks Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在“资源对比”大类中“项目”这一行的基准列/对比列单元格支持双击备注，并把备注写入对应项目版本库；导入去重时忽略备注差异，避免仅备注不同导致重复入库。

**Architecture:** 备注作为 `ProjectVersion.data` 的顶层字段保存（按项目+版本），通过新增后端 PUT 接口读写；前端在两张表（单项目多版本、多项目多版本）对“项目”行的基准/对比单元格提供双击编辑。导入去重指纹只基于核心业务数据字段，并过滤成本汇总表的“备注”列与任何顶层备注字段。

**Tech Stack:** React + antd（前端）；Flask + flask-jwt-extended + SQLAlchemy（后端）；pytest（后端测试）。

---

### Task 1: 后端 - 导入去重忽略备注

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/import_data.py`
- Test: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/test_import_excel_skip_identical.py`

**Step 1: 写失败测试（或扩展现有用例）**

在 `test_import_excel_skip_identical.py` 增加断言：当历史版本与导入数据除“备注”外完全一致、仅 `cost_details` 的 header=备注 的 value 不同，也应判定为“跳过(完全一致)”，不新增版本。

**Step 2: 运行测试确认失败**

Run: `pytest backend/tests/test_import_excel_skip_identical.py -q`
Expected: FAIL（现有指纹包含备注，导致未跳过）。

**Step 3: 实现最小改动**

- 将 `_fingerprint_data(data)` 调整为：
  - 仅取允许字段：`template_source/home_metrics/profit_details/cost_details`
  - 对 `cost_details` 过滤掉 `header` 规范化后等于 `REMARK_HEADER` 的项
  - 其它未知顶层字段（包括未来新增的备注字段）不参与指纹

**Step 4: 运行测试确认通过**

Run: `pytest backend/tests/test_import_excel_skip_identical.py -q`
Expected: PASS

---

### Task 2: 后端 - 新增资源对比项目备注接口

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/backend/app/routes/projects.py`
- Test: `d:/Trae_international_prj/04Economic Document Version Management System/backend/tests/`（新增一个 test 文件）

**Step 1: 写失败测试**

新增测试 `test_resource_project_remark.py`，覆盖：
- viewer 调用返回 403
- member 无 edit 权限返回 403
- 有 edit 权限时可保存 `remark`（string/空串），并落到指定 `ProjectVersion.data['resource_project_remark']`
- version 不存在返回 404

**Step 2: 运行测试确认失败**

Run: `pytest backend/tests/test_resource_project_remark.py -q`
Expected: FAIL（接口不存在）。

**Step 3: 实现最小接口**

新增路由：
- `PUT /api/projects/<project_id>/versions/<version>/resource-project-remark`
- body: `{ "remark": "..." }`
- 权限：与 `save_cost_composition_remarks` 一致（role=viewer 禁止；再校验 has_permission edit）
- 写入：`version_row.data = { ...existing, 'resource_project_remark': normalized_string }`

**Step 4: 运行测试确认通过**

Run: `pytest backend/tests/test_resource_project_remark.py -q`
Expected: PASS

---

### Task 3: 前端 - API 封装

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/services/api.js`

**Step 1: 添加 API 方法**

新增 `saveResourceProjectRemark(projectId, version, remark)` 调用新后端接口。

---

### Task 4: 前端 - 单项目多版本（VersionDiffTemplateTable）双击备注

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/pages/DashboardVisualization.jsx`（确保 compareVersions fields 包含 resource_project_remark）

**Step 1: 取数回显**

在发起 `compareVersions` 的地方，将 `fields` 追加 `resource_project_remark`，保证 `rows` 里有该字段用于展示。

**Step 2: UI 编辑交互**

在“资源对比”表格中“项目容量/机型/…”这些 rows 之外，额外在子表头“项目”这一行的基准列/对比列单元格展示备注（无备注显示 `--` 或空），并支持：
- 双击进入编辑态（Input/TextArea）
- 失焦或 Enter 保存（调用 `saveResourceProjectRemark`）
- 保存失败提示 message.error，并回退显示旧值
- 无编辑权限时（role=viewer）不进入编辑态

---

### Task 5: 前端 - 多项目多版本（ProjectCompareTemplateTable）双击备注

**Files:**
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`
- Modify: `d:/Trae_international_prj/04Economic Document Version Management System/frontend/src/pages/DashboardVisualization.jsx`（确保 compareProjects fields 包含 resource_project_remark）

**Step 1: 取数回显**

`compareProjects` 的 `fields` 追加 `resource_project_remark`，保证每个项目行数据携带备注。

**Step 2: 仅对基准/对比项目列开放编辑**

根据 `rateBaseProjectId/rateTargetProjectId`：
- 基准项目列：双击编辑保存到该项目的当前版本（`projectVersionMap[projectId]`）
- 对比项目列：同上
- 其它项目列：只展示，不可编辑

---

### Task 6: 验证

**Back-end**
- Run: `pytest backend/tests -q`
Expected: PASS

**Front-end**
- 启动前端并手动验证：
  - viewer 不可编辑
  - member/edit 可编辑并刷新后仍保留
  - 导入同样数据但备注不同，不新增版本（后端返回 skipped_identical 计数增加）

