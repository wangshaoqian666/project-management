import { Button, Divider, Input, Modal, Space, Tabs, Checkbox } from 'antd'
import { useEffect, useMemo, useState } from 'react'

const SOURCE_TABS = [
  { key: 'home', label: '项目概览' },
  { key: 'profit', label: '销售利润测算' },
  { key: 'cost', label: '项目分项成本' }
]

const prefixOf = (source) => `${source}::`

function ProjectMetricPickerModal({ open, onCancel, onOk, catalog, valueKeys }) {
  const [activeKey, setActiveKey] = useState('home')
  const [search, setSearch] = useState('')
  const [localKeys, setLocalKeys] = useState([])

  useEffect(() => {
    if (!open) return
    setActiveKey('home')
    setSearch('')
    setLocalKeys(Array.isArray(valueKeys) ? valueKeys : [])
  }, [open, valueKeys])

  const sourceOptions = useMemo(() => {
    const c = catalog || {}
    return {
      home: Array.isArray(c.home) ? c.home : [],
      profit: Array.isArray(c.profit) ? c.profit : [],
      cost: Array.isArray(c.cost) ? c.cost : []
    }
  }, [catalog])

  const options = useMemo(() => {
    const list = sourceOptions[activeKey] || []
    const q = String(search || '').trim()
    if (!q) return list
    return list.filter(o => String(o?.label ?? '').includes(q))
  }, [activeKey, search, sourceOptions])

  const checkedKeys = useMemo(() => {
    const prefix = prefixOf(activeKey)
    return localKeys.filter(k => String(k).startsWith(prefix))
  }, [activeKey, localKeys])

  const handleGroupChange = (vals) => {
    const prefix = prefixOf(activeKey)
    const other = localKeys.filter(k => !String(k).startsWith(prefix))
    setLocalKeys([...other, ...(vals || [])])
  }

  const handleSelectAll = () => {
    const prefix = prefixOf(activeKey)
    const other = localKeys.filter(k => !String(k).startsWith(prefix))
    const all = (sourceOptions[activeKey] || []).map(o => o.value).filter(Boolean)
    setLocalKeys([...other, ...all])
  }

  const handleClear = () => {
    const prefix = prefixOf(activeKey)
    const other = localKeys.filter(k => !String(k).startsWith(prefix))
    setLocalKeys(other)
  }

  return (
    <Modal
      title="选择维度指标"
      open={open}
      onCancel={onCancel}
      onOk={() => onOk?.(localKeys)}
      width={820}
    >
      <Tabs activeKey={activeKey} onChange={setActiveKey} items={SOURCE_TABS} />
      <Space style={{ width: '100%', marginBottom: 12 }} direction="vertical" size={8}>
        <Input placeholder="搜索维度指标" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Space>
          <Button size="small" onClick={handleSelectAll}>
            全选
          </Button>
          <Button size="small" onClick={handleClear}>
            清空
          </Button>
          <span>{`已选 ${localKeys.length} 个`}</span>
        </Space>
      </Space>
      <Divider style={{ margin: '12px 0' }} />
      <div style={{ maxHeight: 420, overflow: 'auto' }}>
        <Checkbox.Group value={checkedKeys} onChange={handleGroupChange}>
          <Space direction="vertical" style={{ width: '100%' }} size={6}>
            {options.map(o => (
              <Checkbox key={String(o?.value)} value={o?.value}>
                {o?.label}
              </Checkbox>
            ))}
          </Space>
        </Checkbox.Group>
      </div>
    </Modal>
  )
}

export default ProjectMetricPickerModal
