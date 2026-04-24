# Excel 成本汇总表表头兼容 & 新增资源费（万元）导入 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 增强 Excel 导入“成本汇总表”表头兼容性；新增“资源费（万元）”字段导入，并在“分项成本详情”中保证其显示在“备注”之前；历史项目缺失资源费时在读取时默认补 0（不回填数据库）。

**Architecture:** 后端导入时对表头做更强归一化与别名映射，并动态确定成本列读取范围；后端项目详情接口对每个版本的 cost_details 做只读补齐与顺序整理，保证 UI 展示稳定。

**Tech Stack:** Flask + SQLAlchemy（ProjectVersion.data JSON）、openpyxl；前端 React + antd（消费 cost_details）。

---

### Task 1: 增强导入端表头归一化与别名映射

**Files:**
- Modify: [import_data.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/routes/import_data.py)

**Step 1: 扩展用于匹配的表头归一化函数**
- 增加“匹配用 key”生成逻辑：去空白、全角括号转半角、统一大小写。
- 保持“展示用 header”仍为原始文本 strip 后结果，避免 UI 显示变成小写或去单位。

**Step 2: 增加成本汇总表表头别名映射**
- 将常见变体映射为标准名，至少包含：资源费（万元）。
- 将“备注”识别为末尾列的锚点。

**Step 3: 动态确定成本列读取范围**
- 不再固定读取 11..41。
- 从第 11 列读取到“备注”列（若不存在则读取到最后一个非空表头列）。

**Step 4: 新入库版本缺少资源费时补 0**
- 导入时若成本汇总表未提供资源费列，在 cost_details 中插入“资源费（万元）=0”，并放在“备注”之前（若存在备注）。

---

### Task 2: 项目详情返回时为历史版本补齐资源费并整理顺序（不回填）

**Files:**
- Modify: [projects.py](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/backend/app/routes/projects.py)

**Step 1: 对每个版本 data.cost_details 做只读补齐**
- 若不存在 header=“资源费（万元）”，则在返回 JSON 中插入一条，value=0。
- 插入位置：在“备注”之前；若找不到“备注”，则追加到末尾。

**Step 2: 保证最新数据与 versions[].data 一致**
- latest_data.cost_details 与 versions[].data.cost_details 都应用同一补齐规则，避免 UI 两处显示不一致。

---

### Task 3: 补充/调整自动化测试（偏单元与解析验证）

**Files:**
- Modify or Create: backend/tests/test_excel_template_import.py
- Modify or Create: backend/tests/test_projects_list_home_metrics.py 或新增一个 projects get_project 的测试文件

**Step 1: 增加导入端表头兼容测试**
- 构造一个内存 Workbook（openpyxl）：
  - 成本汇总表包含“资源费(万元)”或带空格/不同括号形式
  - 备注列存在且资源费列在备注之前
- 断言导入解析输出 cost_details 中存在“资源费（万元）”且其顺序在“备注”之前。

**Step 2: 增加 get_project 返回补齐测试**
- 构造一个 ProjectVersion.data.cost_details 不含资源费但含备注。
- 调用 get_project 并断言响应中已补齐“资源费（万元）=0”，且顺序在备注之前。

---

### Task 4: 用指定 Excel 文件做一次本地验证

**Files:**
- Create: backend/scripts/verify_import_cost_headers.py

**Step 1: 编写脚本读取并调用 extract_template_projects**
- 输入文件：`D:\\Trae_international_prj\\04Economic Document Version Management System\\1、湖南资源摸排成本估算（自动化V4）.xlsx`
- 打印：成本汇总表读取到的 headers 列表中是否包含“资源费（万元）”，以及其相对“备注”的位置。

**Step 2: 运行脚本确认结果**
- 预期：能找到“资源费（万元）”，且在“备注”之前；若 Excel 没有该列也应输出补 0 后存在。

