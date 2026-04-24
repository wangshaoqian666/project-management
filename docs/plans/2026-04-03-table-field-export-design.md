# 项目详情页表格字段筛选导出功能实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 在项目详情页的每个Tab表格上方添加字段筛选栏，用户可以按Tab分类选择要导出的字段，导出时只填充勾选的字段，未勾选的字段在Excel中留空

**Architecture:** 前端在每个Tab表格上方添加筛选导出栏，支持字段多选和版本选择，调用后端API导出

**Tech Stack:** React (Ant Design), Flask

---

## Task 1: 撤销之前的错误实现

**Files:**
- Modify: `frontend/src/pages/ProjectDetail.jsx`

**Step 1: 移除之前的导出相关代码**

移除以下内容：
- 第4行：`DownloadOutlined` 导入（保留其他图标）
- 第5行：`exportProjectExcel` 导入
- 第7行：`DrawerCheckboxPicker` 导入
- 第29-30行：导出相关状态 `exportDrawerVisible` 和 `exportLoading`
- 第596-666行：导出相关函数和配置（`exportDataTypes`、`exportVersionOptions`、`handleExport`）
- 第671-679行：导出按钮的div
- 第720-742行：`DrawerCheckboxPicker` 组件

---

## Task 2: 创建表格字段筛选导出组件

**Files:**
- Create: `frontend/src/components/TableFieldExporter.jsx`

**Step 1: 创建组件**

创建 `TableFieldExporter` 组件，代码如下：

```jsx
import { useState, useMemo } from 'react'
import { Button, Checkbox, Space, Select, Dropdown, Tag, Popover, message } from 'antd'
import { DownloadOutlined, CheckOutlined, DownOutlined } from '@ant-design/icons'

const TableFieldExporter = ({
  fields,
  versionOptions,
  onExport,
  loading
}) => {
  const [selectedFields, setSelectedFields] = useState([])
  const [selectedVersions, setSelectedVersions] = useState([])
  const [selectAll, setSelectAll] = useState(true)

  const handleFieldChange = (field, checked) => {
    if (checked) {
      setSelectedFields(prev => [...prev, field])
    } else {
      setSelectedFields(prev => prev.filter(f => f !== field))
    }
  }

  const handleSelectAllChange = (checked) => {
    setSelectAll(checked)
    if (checked) {
      setSelectedFields([...fields])
    } else {
      setSelectedFields([])
    }
  }

  const handleExport = () => {
    if (selectedFields.length === 0) {
      message.warning('请至少选择一个字段')
      return
    }
    if (selectedVersions.length === 0) {
      message.warning('请至少选择一个版本')
      return
    }
    onExport(selectedFields, selectedVersions)
  }

  const allSelected = useMemo(() => {
    return fields.length > 0 && selectedFields.length === fields.length
  }, [fields, selectedFields])

  const popoverContent = (
    <div style={{ maxHeight: 300, overflow: 'auto' }}>
      <div style={{ borderBottom: '1px solid #f0f0f0', paddingBottom: 8, marginBottom: 8 }}>
        <Checkbox
          checked={allSelected}
          indeterminate={selectedFields.length > 0 && !allSelected}
          onChange={(e) => handleSelectAllChange(e.target.checked)}
        >
          全选
        </Checkbox>
      </div>
      <Checkbox.Group
        value={selectedFields}
        onChange={(checkedValues) => setSelectedFields(checkedValues)}
        style={{ width: '100%' }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {fields.map(field => (
            <Checkbox key={field} value={field} style={{ marginLeft: 0 }}>
              {field}
            </Checkbox>
          ))}
        </Space>
      </Checkbox.Group>
    </div>
  )

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 12,
      padding: '8px 12px',
      background: '#fafafa',
      borderRadius: 4,
      border: '1px solid #f0f0f0'
    }}>
      <Popover
        trigger="click"
        placement="bottomLeft"
        content={popoverContent}
        title="选择要导出的字段"
      >
        <Button size="small">
          <Space>
            {selectedFields.length === 0 ? '选择字段' : `已选 ${selectedFields.length} 个字段`}
            <DownOutlined />
          </Space>
        </Button>
      </Popover>

      <Select
        mode="multiple"
        placeholder="选择版本"
        value={selectedVersions}
        onChange={setSelectedVersions}
        options={versionOptions}
        style={{ minWidth: 200 }}
        size="small"
        maxTagCount={2}
      />

      <Button
        type="primary"
        icon={<DownloadOutlined />}
        onClick={handleExport}
        loading={loading}
        size="small"
        disabled={selectedFields.length === 0 || selectedVersions.length === 0}
      >
        导出数据
      </Button>

      {selectedFields.length > 0 && (
        <Tag color="blue" style={{ marginLeft: 'auto' }}>
          已选 {selectedFields.length} 个字段
        </Tag>
      )}
    </div>
  )
}

export default TableFieldExporter
```

---

## Task 3: 修改ProjectDetail页面集成筛选导出组件

**Files:**
- Modify: `frontend/src/pages/ProjectDetail.jsx`

**Step 1: 添加组件导入**

在 import 语句中添加：
```javascript
import TableFieldExporter from '../components/TableFieldExporter'
```

**Step 2: 添加导出处理函数**

在组件内部添加 `handleTabExport` 函数（在 `handleExport` 附近或其他合适位置）：

```javascript
const handleTabExport = async (tabType, selectedFields, selectedVersions) => {
  if (!selectedFields.length || !selectedVersions.length) {
    message.warning('请选择字段和版本')
    return
  }

  setLoading(true)
  try {
    const payload = {}

    if (tabType === 'home' || tabType === 'all') {
      payload.home_metrics = {
        versions: selectedVersions,
        keys: selectedFields
      }
    }

    if (tabType === 'profit' || tabType === 'all') {
      payload.profit_details = {
        versions: selectedVersions
      }
    }

    if (tabType === 'cost' || tabType === 'all') {
      payload.cost_details = {
        versions: selectedVersions,
        keys: selectedFields
      }
    }

    const response = await exportProjectExcel(id, payload)
    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const contentDisposition = response.headers['content-disposition']
    let filename = `${project?.name || 'export'}.xlsx`
    if (contentDisposition) {
      const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
      if (filenameMatch && filenameMatch[1]) {
        filename = filenameMatch[1].replace(/['"]/g, '')
      }
    }
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
    message.success('导出成功')
  } catch (err) {
    message.error('导出失败')
  } finally {
    setLoading(false)
  }
}
```

**Step 3: 修改Tab内容，添加筛选导出栏**

找到项目概览Tab (tabsItems[0])，在 `<Card>` 内部、`<Descriptions>` 之后、表格标题 `<div>` 之前添加：

```javascript
<TableFieldExporter
  fields={homeMetricsByVersion.headers}
  versionOptions={exportVersionOptions}
  onExport={(fields, versions) => handleTabExport('home', fields, versions)}
  loading={loading}
/>
```

**Step 4: 修改销售利润Tab**

在销售利润Tab的 `<Card>` 内部、`<Table>` 之前添加：

```javascript
<TableFieldExporter
  fields={profitHeaders}
  versionOptions={exportVersionOptions}
  onExport={(fields, versions) => handleTabExport('profit', fields, versions)}
  loading={loading}
/>
```

**Step 5: 修改成本详情Tab**

在成本详情Tab的 `<Card>` 内部、`<Table>` 之前添加：

```javascript
<TableFieldExporter
  fields={costDetailsByVersion.headers}
  versionOptions={exportVersionOptions}
  onExport={(fields, versions) => handleTabExport('cost', fields, versions)}
  loading={loading}
/>
```

---

## Task 4: 验证实现

1. 启动前端开发服务器
2. 进入项目详情页
3. 检查每个Tab表格上方是否显示筛选导出栏
4. 点击"选择字段"按钮，检查字段列表是否正确
5. 选择字段和版本，点击导出按钮
6. 检查下载的.xlsx文件内容

---

## 注意事项

- `exportProjectExcel` 函数已存在于 api.js 中，无需重复添加
- 导出时未勾选的字段在Excel中应该留空（后端API已支持此逻辑）
