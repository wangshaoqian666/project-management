# Excel Import Template V2 Adaptation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 适配新版 xlsx 模板（收益测算表 1-3 行表头、合并单元格、电价分组；新增城市/市县区等字段；度电成本拆分；更细化限电率文本），确保导入正确入库并在各详情页面正常展示，老数据保持兼容。

**Architecture:** 后端导入解析在 `extract_template_projects` 内完成。新增“多行表头 + 合并单元格展开”解析器，识别“电价0.xx元/kWh”分组并把电价值作为利润明细第一列写入。基础字段范围从固定列改为“电价分组起始列之前的所有列”。前后端所在地提取逻辑改为优先读取“城市+市县区”，回退“项目所在地”。

**Tech Stack:** Python (Flask, openpyxl), React (Ant Design)

---

### Task 1: 添加多行表头工具函数（后端）

**Files:**
- Modify: [import_data.py](file:///e:/trae_prj/project-management-sany/backend/app/routes/import_data.py)
- Test: [test_excel_template_import.py](file:///e:/trae_prj/project-management-sany/backend/tests/test_excel_template_import.py)

**Step 1: 写失败用例（多行表头合并单元格）**

在 `test_excel_template_import.py` 新增用例：
- 构造 `收益测算表`：row1 设 `电价0.32元/kWh`，合并 `W1:AG1`
- row2/row3 设置子表头（包含横向合并、纵向合并）
- 在 row2（项目数据行）填充 `W-AG` 的 11 列值
- 期望：解析出来的 `profit_headers` 与 `profit_rows` 不错位，且能生成稳定列名（不为一堆空字符串）

**Step 2: 运行单测确认失败**

Run: `python -m unittest backend.tests.test_excel_template_import -v`
Expected: FAIL（当前仅读第 1 行表头，且 profit_price_col 识别不到，会走固定列 14~24 的旧路径）

**Step 3: 实现：合并单元格取左上角值 + 多行表头展开**

在 `import_data.py` 增加：
- `_get_merged_master_cell(ws, row, col)`：若 (row,col) 在合并区域内，返回合并区域左上角坐标；否则返回自身
- `_resolve_cell_value(..., use_merged_master=True)`：读取 value 前先映射到 master cell
- `_build_header_matrix(workbook, ws, header_rows, start_col, end_col)`：读取多行表头文本矩阵（比如 1-3 行）
- `_compose_leaf_headers(matrix)`：按列把上层非空标题向下继承并组合成最终列名（用分隔符拼接，例如 `电价0.32元/kWh | 7%反算 | 销售价格(万元)`），并对重复/空做兜底

**Step 4: 运行单测确认通过**

Run: `python -m unittest backend.tests.test_excel_template_import -v`
Expected: PASS

---

### Task 2: 适配收益测算表解析（后端）

**Files:**
- Modify: [import_data.py](file:///e:/trae_prj/project-management-sany/backend/app/routes/import_data.py)
- Test: [test_excel_template_import.py](file:///e:/trae_prj/project-management-sany/backend/tests/test_excel_template_import.py)

**Step 1: 写失败用例（新模板样式：电价在合并表头）**

新增用例覆盖：
- 电价分组从 W 列开始（任意列也可），每组 11 列
- 每组 row1 的首列是 `电价0.32元/kWh` / `电价0.33元/kWh`，row2/row3 为子表头
- 期望：`profit_rows` 每组生成 12 列：第 1 列为解析出的电价值（0.32/0.33），后 11 列为该组数据

**Step 2: 运行单测确认失败**

Run: `python -m unittest backend.tests.test_excel_template_import -v`
Expected: FAIL

**Step 3: 实现：动态基础字段范围 + 新电价分组识别**

在 `extract_template_projects` 中调整：
- header 行改为 1~3 行；项目数据从第 4 行开始（兼容：若第 2 行就出现项目名，则自动回退为旧格式）
- 动态找到“电价分组起始列”：
  - 优先：扫描第 1 行是否存在匹配 `^电价\\s*([0-9.]+)\\s*元/kWh$` 的单元格（合并区展开后也能读到）
  - 找到后将其作为 `profit_group_start_col`
- overview（home_metrics）列范围变为 `2 ~ (profit_group_start_col - 1)`；若找不到电价分组，回退旧 `2~13`
- profit 解析：
  - 若找到 `profit_group_start_col`：按 group_size=11 遍历，每组读取 11 列值；电价从 row1 解析为数值写入每行第 1 列；headers 则以“电价(元/kWh)”作为第 1 列 + 其余 11 列用多行表头组合生成
  - 若没找到：保持旧逻辑（电价(元/kWh) 别名列 or 固定 14~24/25~35）

**Step 4: 运行单测确认通过**

Run: `python -m unittest backend.tests.test_excel_template_import -v`
Expected: PASS

---

### Task 3: 适配所在地提取（后端）

**Files:**
- Modify: [geo_grouping.py](file:///e:/trae_prj/project-management-sany/backend/app/utils/geo_grouping.py)
- Test: Add to existing backend tests (new small unit test or extend relevant test)

**Step 1: 写失败用例**

构造 `home_metrics` 同时含：
- `城市` = 永州
- `市县区` = 蓝山县
期望：`get_project_location_raw_from_home_metrics` 返回 `永州 蓝山县`（或等价拼接文本），而不是空。

**Step 2: 运行单测确认失败**

Run: `python -m unittest -v`
Expected: FAIL

**Step 3: 实现**

将 `get_project_location_raw_from_home_metrics` 改为：
- 优先读取 `城市` 与 `市县区`（header 精确匹配），若至少有其一则拼接返回
- 若都没有，再回退旧 `项目所在地`

**Step 4: 运行单测确认通过**

Run: `python -m unittest -v`
Expected: PASS

---

### Task 4: 适配所在地提取（前端）

**Files:**
- Modify: [projectLocationGrouping.js](file:///e:/trae_prj/project-management-sany/frontend/src/utils/projectLocationGrouping.js)
- Test: (可选) frontend unit tests or existing scripts

**Step 1: 写失败用例（若已有对应测试文件则补充）**

新增/补充用例：home_metrics 中仅有城市/市县区时也能产出 locationRaw。

**Step 2: 实现**

将 `getProjectLocationRawFromHomeMetrics` 改为：
- 优先 `城市` + `市县区` 拼接
- 回退 `项目所在地`

**Step 3: 前端测试**

Run: `npm test`（若项目配置）或运行现有脚本 `frontend/scripts/test-projectLocationGrouping.mjs`
Expected: PASS

---

### Task 5: 用真实 V2 模板做端到端验证

**Files:**
- None (runtime verification)

**Step 1: 后端用样例文件跑一次 extract 并导入**

运行后端导入/预览接口（手动或 curl），确认：
- 预览返回 headers 包含新增字段
- 导入落库后，`profit_details.headers` 第 1 列为 `电价(元/kWh)`，行数与模板电价组数一致

**Step 2: 前端页面验证**

在项目详情/利润详情/项目列表与对比页面确认：
- 新增字段能展示
- 利润详情表第一列展示电价数值
- 老项目无新增字段时可为空不报错

