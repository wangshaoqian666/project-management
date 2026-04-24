# 自定义导出：Ctrl+点击行 Hover 提示 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 让用户能感知“按住 Ctrl 点击左侧行标题单元格可批量切换”，在自定义导出模式下提供 hover 提示与鼠标样式。

**Architecture:** 在资源/成本/收益三类表的左侧“类别/项目名称”单元格上，条件性添加 `title` 与可点击样式 class；仅在 `exportMode === 'custom'` 时启用，避免影响正常浏览模式。

**Tech Stack:** React（条件 class/title）、全局 CSS（hover 背景/下划线/指针）

---

### Task 1: 单项目/多项目表接入 hover 提示

**Files:**
- Modify: `frontend/src/components/visualization/VersionDiffTemplateTable.jsx`
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 为行标题 td 增加 title**
- `title="Ctrl+点击：全选/全取消此行"`
- 仅在 `exportMode === 'custom'` 时设置

**Step 2: 为行标题 td 增加可点击样式 class**
- `className` 追加 `vdtt-row-batch`（仅在 custom 时）

---

### Task 2: CSS hover 样式

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: 新增 .vdtt-row-batch hover 样式**
- pointer cursor + 轻微背景变化/虚线下划线提示可点击

---

### Task 3: 回归验证

**Step 1: 单测与构建**
- Run: `cd frontend && npm run test:unit`
- Run: `cd frontend && npm run build`
- Expected: PASS

**Step 2: 诊断**
- 确认 IDE diagnostics 无新增错误

