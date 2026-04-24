# 用户权限管理 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将“观察员权限”升级为“用户权限管理”，支持管理员/项目经理为观察员与普通成员配置可访问项目范围与时限；普通成员在授权项目内具备编辑权限。

**Architecture:** 复用既有 ProjectPermission 表与鉴权逻辑，新增后端 `/api/user-scope` 通用接口；前端新增 `/user-permissions` 页面并保留旧 `/viewer-scope` 跳转。后端把“时限校验”从 viewer 推广到 member，确保范围与时限真正生效。

**Tech Stack:** Flask + flask-jwt-extended + SQLAlchemy；React + Ant Design。

---

### Task 1: 增加后端 user-scope API

**Files:**
- Create: `backend/app/routes/user_scope.py`
- Modify: `backend/app/__init__.py`（注册蓝图，按现有模式）
- Test: `backend/tests/test_user_scope_member_with_time.py`

**Step 1: 写失败用例（member 可配置 + 时限生效 + 可编辑）**

```python
def test_admin_can_configure_member_scope_with_time_and_edit():
    ...
```

**Step 2: 实现 GET users / GET scope / PUT scope**
- GET `/api/user-scope/users`：过滤 role in (viewer, member)
- GET `/api/user-scope/users/<id>/projects`：返回 project_ids + valid_from/until + role
- PUT `/api/user-scope/users/<id>/projects`：按 role 写入 view/edit + valid_from/until

**Step 3: 跑测试确保通过**

Run: `python -m unittest backend.tests.test_user_scope_member_with_time -v`

---

### Task 2: 统一 member 的时限鉴权

**Files:**
- Modify: `backend/app/routes/projects.py`
- Modify: `backend/app/routes/tasks.py`
- Modify: `backend/app/routes/compare.py`
- Test: `backend/tests/test_user_scope_member_with_time.py`（增加超时不可见/不可编辑断言）

**Step 1: 写/补失败断言（member 过期后 projects 空、GET project 403、PUT project 403）**
**Step 2: 修改 has_permission 与项目列表过滤逻辑**
**Step 3: 跑全套单测**

Run: `python -m unittest discover backend/tests -v`

---

### Task 3: 前端改菜单与新增“用户权限管理”页

**Files:**
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/services/api.js`
- Create: `frontend/src/pages/UserPermissions.jsx`
- (Optional) Modify: `frontend/src/pages/ViewerScope.jsx`（若复用组件/迁移）

**Step 1: 新增 API 封装**
- `getPermissionUsers()`
- `getUserProjects(userId)`
- `saveUserProjects(userId, payload)`

**Step 2: 页面交互**
- 选择用户（显示 username + 角色）
- 选择项目列表（多选）
- 选择起止时限（可空）
- 保存：PUT 到后端，成功提示

**Step 3: 路由与菜单**
- 菜单文案“观察员权限”改为“用户权限管理”
- 新增路由 `/user-permissions`
- 旧 `/viewer-scope` 跳转到新路由

**Step 4: 前端启动自测**

Run: `npm test`（若存在）或 `npm run dev` 手工验证页面流程

