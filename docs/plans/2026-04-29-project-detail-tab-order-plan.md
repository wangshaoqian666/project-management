# 项目详情页 Tab 顺序调整 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将“项目管理 → 查看详情”页面的 Tab 顺序调整为：项目概览 → 项目分项成本详情 → 销售利润测算详情 → 版本历史。

**Architecture:** 仅调整前端 `ProjectDetail` 页面中 `Tabs` 的 `items` 构建顺序，不改路由与数据结构。

**Tech Stack:** React + Ant Design Tabs

---

### Task 1: 调整 Tab 构建顺序

**Files:**
- Modify: `frontend/src/pages/ProjectDetail.jsx`

**Step 1: 修改 tabsItems 的 push 顺序**
- 将 `项目分项成本详情`（key: `cost_detail`）插入到 `销售利润测算详情`（key: `profit_detail`）之前
- 保持 `项目概览` 为第一个、`版本历史` 为最后一个

**Step 2: 人工检查页面显示**
- 进入“项目管理 → 查看详情”
- 确认 Tab 顺序为：项目概览 → 项目分项成本详情 → 销售利润测算详情 → 版本历史
- 切换到“项目分项成本详情/销售利润测算详情”，确认卡片内粗体标题分别仍显示对应文案

### Task 2: 基础验证

**Files:**
- None

**Step 1: 运行前端单元脚本**
- Run: `npm -C frontend run test:unit`
- Expected: exit code 0

**Step 2: 运行前端构建（若环境 Node 24 崩溃则用 Node 22 绕过）**
- Run: `npm -C frontend run build`
- Expected: exit code 0
