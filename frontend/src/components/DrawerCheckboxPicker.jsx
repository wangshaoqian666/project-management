import { useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, Divider, Drawer, Empty, Input, Space, Spin, Typography } from 'antd'

const normalize = (s) => String(s ?? '').trim().toLowerCase()

const flattenGroups = (groups) => {
  const list = []
  ;(groups || []).forEach(g => {
    ;(g?.options || []).forEach(o => {
      list.push({ label: o.label, value: o.value })
    })
  })
  return list
}

const DrawerCheckboxPicker = ({
  open,
  title,
  items,
  groups,
  value,
  loading,
  onConfirm,
  onCancel,
  minSelected,
  searchPlaceholder
}) => {
  const [draft, setDraft] = useState([])
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    if (!open) return
    setDraft(Array.isArray(value) ? value : [])
    setKeyword('')
  }, [open, value])

  const allItems = useMemo(() => {
    if (Array.isArray(groups) && groups.length) return flattenGroups(groups)
    return Array.isArray(items) ? items : []
  }, [groups, items])

  const filteredItems = useMemo(() => {
    const k = normalize(keyword)
    if (!k) return allItems
    return allItems.filter(it => normalize(it?.label).includes(k))
  }, [allItems, keyword])

  const filteredGroups = useMemo(() => {
    if (!(Array.isArray(groups) && groups.length)) return null
    const k = normalize(keyword)
    if (!k) return groups
    return groups
      .map(g => ({
        label: g.label,
        options: (g.options || []).filter(o => normalize(o?.label).includes(k))
      }))
      .filter(g => g.options.length)
  }, [groups, keyword])

  const allValues = useMemo(() => allItems.map(it => it.value), [allItems])

  const okDisabled = useMemo(() => {
    if (loading) return true
    if (!minSelected) return false
    return draft.length < minSelected
  }, [draft.length, loading, minSelected])

  const countLabel = useMemo(() => {
    if (!minSelected) return `已选${draft.length}项`
    return `已选${draft.length}项（至少${minSelected}项）`
  }, [draft.length, minSelected])

  return (
    <Drawer
      title={title}
      open={open}
      onClose={onCancel}
      destroyOnClose
      width={560}
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Typography.Text type={okDisabled ? 'danger' : 'secondary'}>{countLabel}</Typography.Text>
          <Space>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" disabled={okDisabled} onClick={() => onConfirm(draft)}>
              确定
            </Button>
          </Space>
        </Space>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }} size={12}>
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder={searchPlaceholder || '搜索'}
          allowClear
          disabled={!!loading}
        />

        <Space>
          <Button size="small" onClick={() => setDraft(allValues)} disabled={!!loading || !allValues.length}>
            全选
          </Button>
          <Button size="small" onClick={() => setDraft([])} disabled={!!loading || !draft.length}>
            清空
          </Button>
        </Space>

        <Divider style={{ margin: '4px 0 0' }} />

        {loading ? (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>
            <Spin />
          </div>
        ) : !filteredItems.length ? (
          <Empty description="暂无可选项" />
        ) : filteredGroups ? (
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {filteredGroups.map(g => (
              <div key={String(g.label)}>
                <Typography.Text strong>{g.label}</Typography.Text>
                <div style={{ marginTop: 8 }}>
                  <Checkbox.Group
                    style={{ width: '100%' }}
                    value={draft}
                    onChange={setDraft}
                    options={(g.options || []).map(o => ({ label: o.label, value: o.value }))}
                  />
                </div>
              </div>
            ))}
          </Space>
        ) : (
          <Checkbox.Group
            style={{ width: '100%' }}
            value={draft}
            onChange={setDraft}
            options={filteredItems.map(o => ({ label: o.label, value: o.value }))}
          />
        )}
      </Space>
    </Drawer>
  )
}

export default DrawerCheckboxPicker
