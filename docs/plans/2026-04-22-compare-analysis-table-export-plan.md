# 对比分析数据表导出（全部/自定义） Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在“单项目多版本对比分析 / 多项目多版本对比分析”的三段对比表（资源/成本/收益）左上角新增“数据表导出”，支持全部导出与自定义导出（勾选粒度为：某个项目/版本列组下的某一行/某一电价列是否导出），导出为 xlsx 且表头合并结构与当前页面一致。

**Architecture:** 前端在两张表组件内维护导出选择状态（按项目列组 × 行、按项目列组 × 电价列），点击导出时把“过滤后的表格模型（二维单元格矩阵 + 合并信息 + 列宽）”POST 给后端；后端用 openpyxl 依据模型渲染 xlsx 并返回 blob，由前端触发下载。

**Tech Stack:** React + antd（前端交互）；Flask + openpyxl（后端生成 xlsx）；前端下载复用现有 blob 下载方式。

---

### Task 1: 约定并实现 TableModel 数据协议（前后端一致）

**Files:**
- Create: [frontend/src/utils/compareTableExportModel.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/utils/compareTableExportModel.mjs)
- Test: [frontend/tests/compareTableExportModel.test.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/tests/compareTableExportModel.test.mjs)
- Modify: [frontend/package.json](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/package.json)

**Step 1: 写一个最小可运行的 node 测试脚本（先失败）**
- 新增 `frontend/tests/compareTableExportModel.test.mjs`
- 断言：
  - 能把“资源对比（固定列结构）”构造成 `TableModel`（包含 merges）
  - 过滤函数能按选择矩阵删除/清空对应单元格（至少覆盖：同一行对不同项目列组的选择差异）
- 先在 `compareTableExportModel.mjs` 导出空实现，确保测试先失败。

**Step 2: 定义 TableModel（最小但足够表达合并）**
- `TableModel = { sheetName, blocks: Block[] }`
- `Block = { title, startRowGap, colCount, rows: Cell[][], merges: Merge[], colWidths?: number[] }`
- `Cell = { v: string|number|null }`
- `Merge = { r1, c1, r2, c2 }`（1-based，块内坐标）

**Step 3: 实现通用过滤工具**
- 输入：
  - `rowKeepFlags`: 行是否保留（当某行在任意项目列组下被选中则保留，否则整行删除）
  - `cellKeepMatrix`: [rowIndex][colGroupKey] 是否保留（不保留则该项目列组对应的单元格置空为 `null`）
  - `tierKeepMap`: 对收益表按“电价列 key”做列过滤（不保留则对应列置空/或整列移除）
- 输出：过滤后的 `Block`（保持 merges 合理：优先做“置空”而非“删列”，避免 merges 重算复杂；仅在收益按电价列过滤时做“删列并重算 merges”。）

**Step 4: 更新前端 test:unit 脚本**
- 在 `package.json` 的 `test:unit` 追加执行 `node tests/compareTableExportModel.test.mjs`

---

### Task 2: 后端新增通用 xlsx 渲染器与导出接口

**Files:**
- Create: [backend/app/routes/compare_export_excel.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/routes/compare_export_excel.py)
- Modify: [backend/app/__init__.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/__init__.py)
- Test: [backend/tests/test_compare_export_excel.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/tests/test_compare_export_excel.py)

**Step 1: 写一个后端接口测试（先失败）**
- 新增 `test_compare_export_excel.py`（unittest 风格，参考 `test_project_export_excel.py`）
- 用最小 TableModel payload 请求 `/api/compare/export-table-xlsx`
- 断言：
  - status 200
  - content-type 是 xlsx
  - workbook 能被 `openpyxl.load_workbook` 打开
  - 合并单元格数量/某些关键单元格值符合预期（验证 merges 生效）

**Step 2: 实现路由与输入校验**
- 路由：`POST /api/compare/export-table-xlsx`
- 校验：
  - `blocks` 为数组，`rows` 为二维数组
  - 总单元格数上限（例如 20000），超限 400
  - merges 坐标合法（在范围内，r1<=r2, c1<=c2）

**Step 3: 实现 TableModel → openpyxl workbook**
- 1 个 sheet（`sheetName` 或默认“对比分析导出”）
- 逐 block 写入：
  - 写 title 行（可选）
  - 写单元格值
  - 应用 merges
  - 基础样式：居中、自动换行、细边框、表头加粗（不追求像素级一致，但结构一致）
- 设置响应头：
  - `Content-Disposition` 带文件名（时间戳）

**Step 4: 在 create_app 注册 blueprint**
- 把新 blueprint 注册进 app

---

### Task 3: 前端接入导出接口（API + 下载）

**Files:**
- Modify: [frontend/src/services/api.js](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/services/api.js)
- Create: [frontend/src/utils/downloadBlob.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/utils/downloadBlob.mjs)
- Test: [frontend/tests/downloadBlob.test.mjs](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/tests/downloadBlob.test.mjs)

**Step 1: 抽一个通用 blob 下载工具（先写测试）**
- 复用 `ProjectDetail.jsx` 里的逻辑：解析 `content-disposition` 文件名，`URL.createObjectURL` + `<a download>`
- 测试覆盖：
  - 解析带 `filename*=` 的情况
  - 解析普通 `filename=` 的情况

**Step 2: 新增导出 API**
- `exportCompareTableXlsx(payload)`：POST `/api/compare/export-table-xlsx`，`responseType: 'blob'`

---

### Task 4: 单项目多版本对比表：新增导出 UI、选择状态与模型生成

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)
- Modify: [frontend/src/index.css](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/index.css)

**Step 1: 增加导出工具条与“全部/自定义”菜单**
- 按钮：数据表导出
- 点击弹出：全部导出 / 自定义导出

**Step 2: 自定义导出状态（按列组×行）**
- 列组：`base`、`target`、`change`
- 行：资源行/成本行/收益行（收益另有 tier 维度）
- 状态结构建议：
  - `resourceRowSel[rowKey][groupKey] -> boolean`
  - `costRowSel[rowKey][groupKey] -> boolean`
  - `profitTierSel[tierKey][groupKey] -> boolean`

**Step 3: 在指定位置渲染勾选框（仅自定义模式显示）**
- 资源：在每个列组下该行的数据单元格内，前置 checkbox（不改变 colSpan）
- 成本：在每个列组的“总价(万)”单元格内，前置 checkbox（不改变 colSpan）
- 收益：在每个列组下每个“电价列”的表头单元格内前置 checkbox

**Step 4: 生成并导出 TableModel**
- 全部导出：所有选择视为 true
- 自定义导出：按选择过滤：
  - 如果某一“类别行”在所有列组下均未选中，则整行删除
  - 如果某一行在部分列组选中，则未选中的列组对应单元格置空
  - 收益按电价列删除（删列并重算 merges）
- 调后端接口，下载 xlsx

---

### Task 5: 多项目多版本对比表：新增导出 UI、选择状态与模型生成

**Files:**
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)
- Modify: [frontend/src/index.css](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/index.css)

**Step 1: 导出工具条与菜单（同 Task 4）**

**Step 2: 自定义导出状态（按项目列组×行/电价列）**
- 列组：每个 `projectId`（项目列组）
- 行：资源行/成本行
- 收益：按 `tierKey`（电价列）× `projectId`

**Step 3: 在指定位置渲染勾选框（仅自定义模式显示）**
- 资源：每个项目列组下该行的单元格内前置 checkbox
- 成本：每个项目列组下该行的“总价(万)”单元格内前置 checkbox
- 收益：每个项目列组下每个电价表头单元格内前置 checkbox

**Step 4: 生成并导出 TableModel（同 Task 4 规则）**

---

### Task 6: 验证与回归

**Step 1: 后端测试**
- Run: `python -m unittest backend/tests/test_compare_export_excel.py -v`
- Expected: PASS

**Step 2: 前端单元测试**
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

**Step 3: 前端构建**
- Run: `cd frontend && npm run build`
- Expected: build 成功

**Step 4: UI 走查**
- 进入单项目、多项目对比分析：
  - 全部导出：下载成功且 xlsx 结构与页面一致
  - 自定义导出：对某一项目列组取消某一行后，导出表该项目对应行数据为空；当该行对所有列组都取消时，导出表该行消失
  - 收益按电价列勾选：未勾选电价列从导出表中移除

