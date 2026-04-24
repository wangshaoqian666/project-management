# 多项目多版本对比“秒出”性能优化 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 恢复多项目多版本“详细数据对比”表格的秒级加载，避免新增地区均值偏差高亮后出现明显卡顿。

**Architecture:** 后端把地区均值查询从“按地区逐个查询(N+1)”改为“一次批量查询并在内存分组”；前端对地区均值查询做缓存与去抖，减少重复请求与重复渲染。

**Tech Stack:** Flask + SQLAlchemy；React + Antd；Vite

---

### Task 1: 后端 stats 查询批量化（消除 N+1）

**Files:**
- Modify: `backend/app/utils/region_cost_kw_avg_service.py`
- Modify: `backend/app/routes/stats.py`

**Step 1: 实现批量查询**
- 把 `get_region_cost_kw_averages()` 的地区循环查询改为一次 SQL 查询（按 grouping_scheme 且 (level1,level2) IN pairs），结果在 Python 里按 region_key 聚合。

**Step 2: 支持按 regions 入参查询**
- stats 接口允许直接传 `regions:[{level1,level2}]` 来取均值，返回结构与现有一致（便于前端缓存命中后只补拉缺失地区）。

**Step 3: 冒烟验证**
- 运行后端 app 初始化，确保路由可加载。

---

### Task 2: 前端缓存 + 去抖（减少重复请求与渲染）

**Files:**
- Modify: `frontend/src/components/visualization/ProjectCompareTemplateTable.jsx`

**Step 1: 增加本地缓存**
- 缓存 `locationRaw -> {level1,level2,region_key}` 与 `region_key -> averages`。

**Step 2: 只请求缺失数据**
- 对当前选择项目：先用缓存映射 region_key；对未知 locationRaw 调用 stats 接口；对缺失 averages 的 region_key 通过 regions 参数批量补拉。

**Step 3: 去抖与取消**
- orderedRows 快速变化时对请求去抖，并确保过期请求不会覆盖最新状态。

**Step 4: 构建验证**
- 运行 `npm run build` 确认无语法/类型错误。

