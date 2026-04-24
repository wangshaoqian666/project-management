# Header Gradient Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将顶部 Header 背景改为与左侧菜单栏一致的“radial + linear 叠加渐变 + 玻璃感”，并同步调整文字/图标颜色保证可读性。

**Architecture:** 通过给 Ant Design `Layout.Header` 增加 `app-header` 类名，并在全局 `index.css` 中使用 `::before` 伪元素绘制渐变背景；内容层提升 `z-index` 以避免被覆盖。

**Tech Stack:** React + Ant Design + 全局 CSS（src/index.css）

---

### Task 1: 给 Header 增加 class 并移除白底内联背景

**Files:**
- Modify: `frontend/src/App.jsx`

**Step 1: 修改 Header JSX**

- 给 `<Header>` 增加 `className="app-header"`
- 从 `style` 中移除 `background: '#fff'`（保留 `padding/flex`）
- 将用户下拉 `<a>` 的内联颜色从黑色系移除或替换为继承（由 CSS 统一控制）

**Step 2: 本地启动并目视确认 Header 仍在正确位置**

Run: `cd frontend; npm run dev`
Expected: 页面正常渲染，Header 右侧用户下拉可点击，布局不抖动。

---

### Task 2: 在 index.css 复用侧边栏渐变并做 Header 前景可读性适配

**Files:**
- Modify: `frontend/src/index.css`

**Step 1: 添加 Header 背景伪元素**

新增（放在 `.app-sider` 段落附近以便维护）：

```css
.app-header.ant-layout-header {
  position: relative;
  overflow: hidden;
  background: transparent !important;
}

.app-header.ant-layout-header::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(1000px circle at 18% 10%, rgba(110, 210, 255, 0.34), rgba(0, 0, 0, 0) 58%),
    radial-gradient(900px circle at 90% 35%, rgba(70, 130, 255, 0.22), rgba(0, 0, 0, 0) 60%),
    linear-gradient(180deg, rgba(111, 10, 121, 0.92) 0%, rgba(15, 133, 163, 0.82) 48%, rgba(34, 143, 216, 0.72) 100%);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  z-index: 0;
}

.app-header.ant-layout-header > * {
  position: relative;
  z-index: 1;
}
```

**Step 2: 统一 Header 内文字/图标颜色**

```css
.app-header a,
.app-header .anticon,
.app-header .ant-space,
.app-header .ant-space-item {
  color: rgba(255, 255, 255, 0.92);
}

.app-header a:hover {
  color: rgba(255, 255, 255, 0.98);
}
```

**Step 3: 目视确认下拉菜单本体不受影响**

Expected:
- Header 背景与侧边栏风格一致
- 右上角“用户名(角色)”与图标清晰可见
- 下拉菜单弹层仍为默认样式（白底/阴影），且选项可读

---

### Task 3: 验证与回归

**Step 1: 视觉回归**
- 校验不同页面 Header 都一致
- 校验 Header 与 Content 白底之间没有出现意外分割线/闪烁

**Step 2: 构建验证（可选）**

Run: `cd frontend; npm run build`
Expected: 构建成功，无 CSS 语法错误。

