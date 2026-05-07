# Watermark Design

**Goal:** 用户登录后，在系统主界面（AppLayout 内的所有页面）显示统一水印：斜线排列、RGB(252,252,252)，内容为“用户名 + 当前时间（分钟级）”，例如：`PC 2026-05-07 20:07`。

## Scope

- 仅主界面显示（登录页不显示）
- 水印不覆盖 Antd Modal/Drawer（弹窗/抽屉应位于水印之上）

## UX

- 全屏平铺，文字沿对角线方向重复排列
- 不拦截鼠标事件（不影响交互）
- 时间精确到分钟，每分钟刷新一次

## Technical Approach

- 在 `AppLayout` 根布局内挂载 `Watermark` 覆盖层
- `Watermark` 使用 canvas 绘制旋转文本并导出 dataURL，作为 `background-image` 平铺
- `z-index` 低于 Antd 弹窗层（默认 1000），高于页面内容层

## Data

- 用户名来源：`localStorage.user.username`
- 时间来源：本地时间，格式 `YYYY-MM-DD HH:mm`

