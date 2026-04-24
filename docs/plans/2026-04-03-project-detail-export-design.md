# 项目详情页数据导出功能实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在项目详情页添加数据导出功能，用户可以自由勾选要导出的数据类型（首页指标/销售利润/成本）和版本，导出为.xlsx格式

**Architecture:** 前端使用DrawerCheckboxPicker组件构建选择界面，调用后端已存在的 `/api/projects/<project_id>/export-excel` API

**Tech Stack:** React (Ant Design), Flask

---

## Task 1: 添加导出API函数

**Files:**
- Modify: `frontend/src/services/api.js`

**Step 1: 添加导出Excel的API函数**

在 api.js 末尾添加：

```javascript
export const exportProjectExcel = (projectId, data) => {
  return api.post(`/projects/${projectId}/export-excel`, data, {
    responseType: 'blob'
  })
}
```

---

## Task 2: 修改ProjectDetail页面添加导出功能

**Files:**
- Modify: `frontend/src/pages/ProjectDetail.jsx`

**Step 1: 添加导入**

在现有的 import 语句中添加：
- `import { DownloadOutlined } from '@ant-design/icons'` (如果已存在则跳过)
- `import { exportProjectExcel } from '../services/api'`
- `import DrawerCheckboxPicker from '../components/DrawerCheckboxPicker'`
- `import { message } from 'antd'` (如果已存在则跳过)

**Step 2: 添加状态**

在 `ProjectDetail` 组件中添加以下状态：
```javascript
const [exportDrawerVisible, setExportDrawerVisible] = useState(false)
const [exportLoading, setExportLoading] = useState(false)
```

**Step 3: 添加导出选项配置**

在组件中添加以下配置（放在组件内部，return之前）：

```javascript
const exportDataTypes = [
  { label: '首页展示数据（收益测算表 B-L）', value: 'home_metrics' },
  { label: '销售利润测算详情', value: 'profit_details' },
  { label: '项目分项成本详情', value: 'cost_details' }
]

const exportVersionOptions = useMemo(() => {
  return (project?.versions || []).map(v => ({
    label: `V${v.version} (${formatUploadedAt(v?.created_at)})`,
    value: v.version
  })).sort((a, b) => b.value - a.value)
}, [project?.versions])
```

**Step 4: 添加导出处理函数**

在组件中添加处理函数：

```javascript
const handleExport = async (selectedTypes, selectedVersions) => {
  if (!selectedTypes.length || !selectedVersions.length) {
    message.warning('请至少选择一种数据类型和一个版本')
    return
  }
  
  setExportLoading(true)
  try {
    const payload = {}
    
    if (selectedTypes.includes('home_metrics')) {
      payload.home_metrics = {
        versions: selectedVersions,
        keys: homeMetricsByVersion.headers
      }
    }
    
    if (selectedTypes.includes('profit_details')) {
      payload.profit_details = {
        versions: selectedVersions
      }
    }
    
    if (selectedTypes.includes('cost_details')) {
      payload.cost_details = {
        versions: selectedVersions,
        keys: costDetailsByVersion.headers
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
    setExportDrawerVisible(false)
    message.success('导出成功')
  } catch (err) {
    message.error('导出失败')
  } finally {
    setExportLoading(false)
  }
}
```

**Step 5: 添加导出按钮**

在页面标题行（`<h2>...</h2>`之后，`<Tabs ...>`之前）添加：

```javascript
<div style={{ marginBottom: 16, textAlign: 'right' }}>
  <Button 
    type="primary" 
    icon={<DownloadOutlined />} 
    onClick={() => setExportDrawerVisible(true)}
  >
    导出数据
  </Button>
</div>
```

**Step 6: 添加导出选择抽屉**

在组件return的末尾（`</div>`之前），添加：

```javascript
<DrawerCheckboxPicker
  open={exportDrawerVisible}
  title="导出数据"
  groups={[
    {
      label: '数据类型',
      options: exportDataTypes
    },
    {
      label: '版本选择',
      options: exportVersionOptions
    }
  ]}
  loading={exportLoading}
  onConfirm={(selectedValues) => {
    const selectedTypes = selectedValues.filter(v => ['home_metrics', 'profit_details', 'cost_details'].includes(v))
    const selectedVersions = selectedValues.filter(v => typeof v === 'number')
    handleExport(selectedTypes, selectedVersions)
  }}
  onCancel={() => setExportDrawerVisible(false)}
  minSelected={1}
  searchPlaceholder="搜索数据类型或版本"
/>
```

**Step 7: 验证实现**

启动前端开发服务器，检查项目详情页是否显示导出按钮，点击是否弹出选择抽屉。

---

## Task 3: 测试完整流程

1. 登录系统
2. 进入任意项目详情页
3. 点击"导出数据"按钮
4. 选择数据类型和版本
5. 点击确认导出
6. 检查下载的.xlsx文件内容是否正确
