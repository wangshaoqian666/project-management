# 项目选择抽屉按所在地分组 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在“选择项目及版本”的项目抽屉中按项目所在地分组展示：一级分为湖南省内/省外；二级省内按地级市、省外按省份。

**Architecture:** 前端从 `/api/projects` 返回的 `home_metrics` 中提取“项目所在地”，结合内置行政区划映射表，将项目列表从扁平改为分组渲染；不改后端接口。

**Tech Stack:** React 18, Ant Design 5, Vite, Axios

---

### Task 1: 引入行政区划映射数据（MIT）

**Files:**
- Create: `frontend/src/utils/regionData/city.json`
- Create: `frontend/src/utils/regionData/one-level-map.json`
- Create: `docs/third_party/china-regions-data-LICENSE.txt`

**Step 1: 下载并落库数据文件**
- 下载 `china-regions-data@0.0.3` 中的 `city.json` 与 `one-level-map.json`。
- 保留 MIT License 文本以满足归属要求。

**Step 2: 校验数据文件存在且可被 Vite JSON import**
- 在本地构建阶段确保 JSON import 不报错。

### Task 2: 实现“所在地解析 + 分组”工具函数

**Files:**
- Create: `frontend/src/utils/projectLocationGrouping.js`

**Step 1: 实现所在地提取**
- 从 `home_metrics` 中读取 `header === '项目所在地'` 的 `value`（字符串）。

**Step 2: 实现所在地解析（鲁棒优先）**
- 若包含“湖南”，归为省内，并尝试解析地级市/自治州。
- 若包含省级关键词（省/自治区/直辖市/特别行政区），归为省外，并提取省名。
- 若仅有地名：用内置映射表将地级市/地区/自治州/盟推断到所属省；省内再落到地级市。
- 无法识别时落到“未识别”分组。

**Step 3: 实现分组函数**
- 输入：抽屉 items（包含 label/value/maxVersion/locationRaw）与关键词过滤后的列表。
- 输出：分组结构（一级+二级+项目列表），用于渲染。

### Task 3: 抽屉列表改为分组渲染（两处复用）

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`
- Modify: `frontend/src/components/visualization/ProjectPickerWithVersionDrawer.jsx`
- Modify: `frontend/src/components/visualization/SingleProjectVersionDrawer.jsx`

**Step 1: DashboardVisualization 传入 locationRaw**
- `projectPickerItems` 里增加 `locationRaw` 字段。

**Step 2: ProjectPickerWithVersionDrawer 分组渲染**
- 搜索仍按项目名过滤；对过滤结果分组。
- 渲染：一级标题（湖南省内/省外），二级标题（地级市/省名），组内仍是 Checkbox + 版本 Select。

**Step 3: SingleProjectVersionDrawer 分组渲染**
- 同上，但组内行维持 Radio + 版本 Select（单选/多选版本模式不变）。

### Task 4: 验证

**Step 1: 运行前端构建**
- `npm install`（如需要）
- `npm run build`

**Step 2: 手工验收**
- 在 3 个子功能入口打开抽屉，确认项目按所在地两级分组显示，且选择/版本逻辑不受影响。

