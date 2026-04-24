# Login Footer Year Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将登录页页脚版权年份从写死的 2025 改为自动展示当前年份。

**Architecture:** 在 `Login` 组件内以 `new Date().getFullYear()` 计算当前年份并渲染到页脚文本中；不改动样式与布局。

**Tech Stack:** React 18 + Vite + Ant Design

---

### Task 1: 修改 Login.jsx 页脚年份为动态

**Files:**
- Modify: `frontend/src/pages/Login.jsx`

**Step 1: 变更实现（最小改动）**

将写死的：

```jsx
<div className="login-footer">Copyright © 2025 三一新能源</div>
```

改为动态年份：

```jsx
const year = new Date().getFullYear()
...
<div className="login-footer">Copyright © {year} 三一新能源</div>
```

**Step 2: 构建验证**

Run:

```bash
cd frontend
npm run build
```

Expected: 构建成功，无语法错误。

### Task 2: 手动页面验证（可选）

**Files:**
- No code changes

**Step 1: 本地启动并检查页脚**

Run:

```bash
cd frontend
npm run dev
```

Expected: 登录页页脚显示为当前年份（例如 2026）。

