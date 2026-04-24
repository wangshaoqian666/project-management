# 对比分析导出移除变化率 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 对比分析“全部导出/自定义导出”均不再导出任何变化率相关表头与数据（单项目/多项目均适用），前端页面变化率展示不受影响。

**Architecture:** 只调整前端导出模型生成逻辑：在构造 TableModel 时移除变化率列组（单项目：change 组；多项目：右侧 rate 列组），并在自定义导出模式中移除 change 勾选与依赖逻辑。后端导出接口保持不变。

**Tech Stack:** React + antd；后端 Flask + openpyxl（无需改动）。

---

### Task 1: 单项目多版本导出移除变化率列组

**Files:**
- Modify: [VersionDiffTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/VersionDiffTemplateTable.jsx)

**Step 1: 实现最小修改**
- 导出生成：资源/成本/收益 block 不再包含变化率列组（表头与数据）
- 自定义模式：不再出现 change 勾选（包含列组勾选与行/电价列勾选）

**Step 2: 手工走查**
- 页面仍显示变化率表格（不改 UI）
- 导出文件不包含变化率区域

---

### Task 2: 多项目多版本导出移除变化率列组

**Files:**
- Modify: [ProjectCompareTemplateTable.jsx](file:///d:/Trae_international_prj/04Economic%20Document%20Version%20Management%20System/frontend/src/components/visualization/ProjectCompareTemplateTable.jsx)

**Step 1: 实现最小修改**
- 导出生成：资源/成本/收益 block 不再包含右侧“变化率”列组
- 自定义模式：保持“项目列组是否导出 + 该项目列组下该行/电价列是否导出”

---

### Task 3: 验证

**Step 1: 前端单测**
- Run: `cd frontend && npm run test:unit`
- Expected: PASS

**Step 2: 前端构建**
- Run: `cd frontend && npm run build`
- Expected: PASS

