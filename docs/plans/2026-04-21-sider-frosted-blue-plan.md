# Sider Frosted Blue Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将整条侧边栏（标题块 + 菜单）背景改为磨玻璃质感的渐变蓝，并保持菜单 hover/selected 的高级玻璃高亮效果。

**Architecture:** 给 `Layout.Sider` 增加一个专用 class 作为样式作用域；在 `.ant-layout-sider-children` 上用 `::before` 叠加渐变蓝+磨砂层；将 antd Menu 背景设为透明，并覆盖 hover/selected 的背景与边界效果。

**Tech Stack:** React 18 + Ant Design v5 + 全局 CSS（src/index.css）

---

### Task 1: Add scoped class to Sider

**Files:**
- Modify: `frontend/src/App.jsx`

**Step 1: Implement minimal change**
- 在 `Layout.Sider` 上添加 `className="app-sider"`。
- 给 `Menu` 添加 `className="app-sider-menu"`（用于更稳定的背景透明化覆盖）。

**Step 2: Verify**
- 启动前端并访问任意页面，确认侧边栏仍正常渲染、菜单可点击、选中态正常。

---

### Task 2: Add frosted glass gradient background and menu transparency

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: Implement frosted gradient background**
- 为 `.app-sider .ant-layout-sider-children` 设置 `position: relative`。
- 用 `::before` 创建覆盖层：渐变蓝 + `backdrop-filter` 模糊与饱和度提升；设置合理 `opacity` 与 `z-index`，确保内容仍可交互。
- 为侧边栏右边界添加细描边与阴影提升质感。

**Step 2: Make menu background transparent**
- 覆盖 `.app-sider` 范围内的 `.ant-menu`/`.ant-menu-dark` 背景为透明。
- 适配 hover 与 selected：使用半透明白色玻璃层背景 + 轻微内阴影/边框，保证可读性与高级感。

**Step 3: Verify**
- 在侧边栏上 hover 多个菜单项，确认 hover/selected 背景一致且文字对比度足够。
- 在不同路由切换，确认选中态跟随并且没有出现异常的背景块。

---

### Task 3: Visual/Build verification

**Files:**
- None

**Step 1: Run build**
- Run: `npm run build`（在 `frontend/` 目录）
- Expected: build 成功，无样式相关报错。

**Step 2: Manual visual check**
- 启动 `npm run dev`，在浏览器查看侧边栏整体磨砂渐变蓝效果，确认标题块与菜单风格统一。
