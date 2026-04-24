# 多项目雷达图默认勾选指标 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将“多项目多版本对比分析”里“选择维度指标”按钮的默认勾选指标改为：项目容量（万千瓦）、建设投资（万元）、风机台数、风速、发电小时数（h）；缺项时不补齐，只勾选能匹配到的项（若一个都匹配不到则保持原兜底行为）。

**Architecture:** 默认勾选逻辑由父页面状态 `projectRadarMetrics` 的兜底生成控制；在 `DashboardVisualization.jsx` 的 `useEffect` 中用“偏好指标 label 列表”去匹配 `projectMetricCatalog` 的 `all` 列表，生成 `nextRadar`。

**Tech Stack:** React 18 + Ant Design + Vite

---

### Task 1: 实现默认勾选指标匹配逻辑

**Files:**
- Modify: `frontend/src/pages/DashboardVisualization.jsx`

**Step 1: 定位默认兜底逻辑**
- 查找 `projectRadarMetrics` 的 `useEffect` 兜底：当前为 `all.slice(0, 5)`。

**Step 2: 写入偏好指标列表与匹配逻辑**
- 定义偏好指标显示名数组（顺序即默认顺序）
- 以 `normalizeHeader` 统一格式（空格、括号、大小写）
- 从 `all` 中按偏好列表顺序找出匹配项并取 `value`
- 规则：若匹配到至少 1 项则使用匹配到的项；若 0 项匹配则保持原行为（选前 5 个），避免出现空雷达维度导致图表异常

**Step 3: 保持原有“已选指标过滤”行为**
- 当用户已有勾选且仍在 allowed 集合内时，优先使用用户选择，不覆盖

### Task 2: 构建验证

**Files:**
- None

**Step 1: 前端构建验证**
- Run: `npm run build`（在 `frontend/` 目录）
- Expected: build 成功，无语法/类型错误

