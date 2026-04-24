import { Button, Checkbox, Collapse, Divider, Drawer, Empty, Input, Modal, Select, Space, Switch, Typography } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { SettingOutlined } from '@ant-design/icons'
import { groupProjectItemsByLocation } from '../../utils/projectLocationGrouping'
import { compareVersions } from '../../services/api'
import {
  readProjectPickerCollapsePrefs,
  readUserIdFromStorage,
  resolveDefaultActiveKeys,
  writeProjectPickerCollapsePrefs
} from '../../utils/projectPickerCollapsePrefs.mjs'
import { extractResourceFeeWan, formatResourceFeeHintText } from '../../utils/resourceFee.mjs'

const normalize = (s) => String(s ?? '').trim().toLowerCase()

const VERSION_SELECT_WIDTH = 320

function ProjectPickerWithVersionDrawer({
  open,
  title,
  items,
  valueProjectIds,
  valueProjectVersionMap,
  loading,
  onConfirm,
  onCancel,
  minSelected,
  searchPlaceholder
}) {
  const [draftProjectIds, setDraftProjectIds] = useState([])
  const [draftProjectVersionMap, setDraftProjectVersionMap] = useState({})
  const [keyword, setKeyword] = useState('')
  const [collapseEnabled, setCollapseEnabled] = useState(false)
  const [defaultOpenKeys, setDefaultOpenKeys] = useState([])
  const [collapseConfigOpen, setCollapseConfigOpen] = useState(false)
  const [collapseConfigEnabled, setCollapseConfigEnabled] = useState(false)
  const [collapseConfigKeys, setCollapseConfigKeys] = useState([])
  const [collapsePrevEnabled, setCollapsePrevEnabled] = useState(false)
  const [collapsePrevOpenKeys, setCollapsePrevOpenKeys] = useState([])
  const [resourceFeeCacheByProject, setResourceFeeCacheByProject] = useState({})

  const allItems = useMemo(() => (Array.isArray(items) ? items : []), [items])

  const filteredItems = useMemo(() => {
    const k = normalize(keyword)
    if (!k) return allItems
    return allItems.filter((it) => normalize(it?.label).includes(k))
  }, [allItems, keyword])

  const groupedItems = useMemo(() => groupProjectItemsByLocation(filteredItems), [filteredItems])
  const groupedAllItems = useMemo(() => groupProjectItemsByLocation(allItems), [allItems])

  const allValues = useMemo(() => allItems.map((it) => it.value), [allItems])
  const defaultActiveKeys = useMemo(
    () => resolveDefaultActiveKeys({ enabled: collapseEnabled, openKeys: defaultOpenKeys, groupedItems }),
    [collapseEnabled, defaultOpenKeys, groupedItems]
  )

  useEffect(() => {
    if (!open) return
    const initIds = Array.isArray(valueProjectIds) ? valueProjectIds : []
    const initMap = { ...(valueProjectVersionMap || {}) }
    initIds.forEach((id) => {
      const k = String(id)
      if (initMap[k]) return
      const max = allItems.find((it) => it.value === id)?.maxVersion || 0
      if (max) initMap[k] = max
    })
    setDraftProjectIds(initIds)
    setDraftProjectVersionMap(initMap)
    setKeyword('')
  }, [allItems, open, valueProjectIds, valueProjectVersionMap])

  const prefetchResourceFees = async (projectId, maxVersion) => {
    const pid = projectId ? String(projectId) : ''
    const max = Number(maxVersion || 0)
    if (!pid || !max) return

    const existing = resourceFeeCacheByProject?.[pid] || {}
    const need = []
    for (let v = 1; v <= max; v++) {
      const st = existing?.[v]?.status
      if (st !== 'ready' && st !== 'loading') need.push(v)
    }
    if (!need.length) return

    setResourceFeeCacheByProject((prev) => {
      const prevPid = prev?.[pid] || {}
      const nextPid = { ...prevPid }
      need.forEach((v) => {
        nextPid[v] = { feeWan: nextPid?.[v]?.feeWan ?? 0, status: 'loading' }
      })
      return { ...(prev || {}), [pid]: nextPid }
    })

    try {
      const res = await compareVersions({ project_id: projectId, version_ids: need, fields: ['cost_details'] })
      const rows = Array.isArray(res?.data) ? res.data : []
      const feeByVersion = new Map(
        rows
          .map((r) => {
            const v = Number(r?.version)
            if (!Number.isFinite(v)) return null
            return [v, extractResourceFeeWan(r?.cost_details)]
          })
          .filter(Boolean)
      )
      setResourceFeeCacheByProject((prev) => {
        const prevPid = prev?.[pid] || {}
        const nextPid = { ...prevPid }
        need.forEach((v) => {
          const feeWan = feeByVersion.has(v) ? feeByVersion.get(v) : prevPid?.[v]?.feeWan ?? 0
          nextPid[v] = { feeWan, status: 'ready' }
        })
        return { ...(prev || {}), [pid]: nextPid }
      })
    } catch (e) {
      setResourceFeeCacheByProject((prev) => {
        const prevPid = prev?.[pid] || {}
        const nextPid = { ...prevPid }
        need.forEach((v) => {
          nextPid[v] = { feeWan: prevPid?.[v]?.feeWan ?? 0, status: 'error' }
        })
        return { ...(prev || {}), [pid]: nextPid }
      })
    }
  }

  useEffect(() => {
    if (!open) return
    if (!draftProjectIds.length) return
    draftProjectIds.forEach((projectId) => {
      const max = allItems.find((it) => it.value === projectId)?.maxVersion || 0
      if (!max) return
      prefetchResourceFees(projectId, max)
    })
  }, [allItems, draftProjectIds, open])

  useEffect(() => {
    if (!open) return
    const storage = typeof window !== 'undefined' ? window.localStorage : null
    const userId = readUserIdFromStorage(storage)
    const prefs = readProjectPickerCollapsePrefs({ storage, userId })
    setCollapseEnabled(prefs.enabled)
    setDefaultOpenKeys(prefs.openKeys)
    setCollapseConfigOpen(false)
    setCollapseConfigEnabled(false)
    setCollapseConfigKeys([])
    setCollapsePrevEnabled(false)
    setCollapsePrevOpenKeys([])
  }, [open])

  const okDisabled = useMemo(() => {
    if (loading) return true
    if (!minSelected) return false
    return draftProjectIds.length < minSelected
  }, [draftProjectIds.length, loading, minSelected])

  const countLabel = useMemo(() => {
    if (!minSelected) return `已选${draftProjectIds.length}项`
    return `已选${draftProjectIds.length}项（至少${minSelected}项）`
  }, [draftProjectIds.length, minSelected])

  const setProjectChecked = (projectId, checked) => {
    setDraftProjectIds((prev) => {
      const set = new Set(prev || [])
      if (checked) set.add(projectId)
      else set.delete(projectId)
      return Array.from(set)
    })
    if (checked) {
      setDraftProjectVersionMap((prev) => {
        const next = { ...(prev || {}) }
        const k = String(projectId)
        if (next[k]) return next
        const max = allItems.find((it) => it.value === projectId)?.maxVersion || 0
        if (max) next[k] = max
        return next
      })
    }
  }

  const setProjectVersion = (projectId, version) => {
    setDraftProjectVersionMap((prev) => ({ ...(prev || {}), [String(projectId)]: version }))
  }

  const allSecondLevelKeys = useMemo(() => {
    const all = []
    groupedAllItems.forEach((g1) => {
      const children = Array.isArray(g1?.children) ? g1.children : []
      children.forEach((g2) => {
        if (g2?.key) all.push(String(g2.key))
      })
    })
    return all
  }, [groupedAllItems])

  const collapseConfigSections = useMemo(() => {
    return groupedAllItems.map((g1) => ({
      key: String(g1.key),
      title: g1.title,
      options: (g1.children || []).map((g2) => ({ label: g2.title, value: String(g2.key) }))
    }))
  }, [groupedAllItems])

  const openCollapseConfig = () => {
    const all = allSecondLevelKeys
    const allow = new Set(all)
    const initial =
      defaultOpenKeys.length || collapseEnabled ? defaultOpenKeys.filter((k) => allow.has(String(k))) : all.slice()
    setCollapsePrevEnabled(collapseEnabled)
    setCollapsePrevOpenKeys(defaultOpenKeys)
    setCollapseConfigEnabled(collapseEnabled)
    setCollapseConfigKeys(initial)
    setCollapseConfigOpen(true)
  }

  const persistCollapsePrefs = (nextEnabled, nextOpenKeys) => {
    const storage = typeof window !== 'undefined' ? window.localStorage : null
    const userId = readUserIdFromStorage(storage)
    writeProjectPickerCollapsePrefs({
      storage,
      userId,
      prefs: { enabled: !!nextEnabled, openKeys: Array.isArray(nextOpenKeys) ? nextOpenKeys : [] }
    })
  }

  const handleConfirm = () => {
    const selected = draftProjectIds.slice()
    const versionMap = {}
    selected.forEach((id) => {
      const k = String(id)
      const v = draftProjectVersionMap?.[k] ?? null
      if (v) versionMap[k] = v
    })
    onConfirm?.({ selectedProjectIds: selected, projectVersionMap: versionMap })
  }

  return (
    <Drawer
      title={title || '选择项目及版本'}
      open={open}
      onClose={onCancel}
      destroyOnClose
      width={640}
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Typography.Text type={okDisabled ? 'danger' : 'secondary'}>{countLabel}</Typography.Text>
          <Space>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" disabled={okDisabled} onClick={handleConfirm}>
              确定
            </Button>
          </Space>
        </Space>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }} size={12}>
        <Space style={{ width: '100%', justifyContent: 'flex-start' }}>
          <Button
            size="small"
            icon={<SettingOutlined />}
            disabled={!!loading}
            style={{ background: '#e6f4ff', borderColor: '#91caff', color: '#99cefaff' }}
            onClick={openCollapseConfig}
          >
            默认折叠页面设置
          </Button>
        </Space>

        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder={searchPlaceholder || '搜索项目'}
          allowClear
          disabled={!!loading}
        />

        <Space>
          <Button
            size="small"
            onClick={() => {
              setDraftProjectIds(allValues)
              setDraftProjectVersionMap((prev) => {
                const next = { ...(prev || {}) }
                allItems.forEach((it) => {
                  const k = String(it.value)
                  if (next[k]) return
                  if (it.maxVersion) next[k] = it.maxVersion
                })
                return next
              })
            }}
            disabled={!!loading || !allValues.length}
          >
            全选
          </Button>
          <Button size="small" onClick={() => setDraftProjectIds([])} disabled={!!loading || !draftProjectIds.length}>
            清空
          </Button>
        </Space>

        <Divider style={{ margin: '4px 0 0' }} />

        <Modal
          title="选择默认打开的二级子页面"
          open={collapseConfigOpen}
          destroyOnClose
          okText="保存"
          cancelText="取消"
          onOk={() => {
            setDefaultOpenKeys(collapseConfigKeys)
            setCollapseEnabled(collapseConfigEnabled)
            persistCollapsePrefs(collapseConfigEnabled, collapseConfigKeys)
            setCollapseConfigOpen(false)
          }}
          onCancel={() => {
            setCollapseConfigOpen(false)
            setCollapseEnabled(collapsePrevEnabled)
            setDefaultOpenKeys(collapsePrevOpenKeys)
          }}
        >
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Space style={{ width: '100%', justifyContent: 'space-between' }}>
              <Typography.Text>启用/关闭</Typography.Text>
              <Switch value={collapseConfigEnabled} onChange={setCollapseConfigEnabled} />
            </Space>
            <Space>
              <Button
                size="small"
                disabled={!collapseConfigEnabled}
                onClick={() => setCollapseConfigKeys(allSecondLevelKeys.slice())}
              >
                全选
              </Button>
              <Button size="small" disabled={!collapseConfigEnabled} onClick={() => setCollapseConfigKeys([])}>
                清空
              </Button>
            </Space>
            {collapseConfigSections.map((sec) => (
              <div key={String(sec.key)}>
                <Typography.Text strong>{sec.title}</Typography.Text>
                <div style={{ height: 8 }} />
                <Checkbox.Group
                  disabled={!collapseConfigEnabled}
                  value={collapseConfigKeys}
                  onChange={(v) => setCollapseConfigKeys(v)}
                >
                  <Space wrap>
                    {sec.options.map((opt) => (
                      <Checkbox key={String(opt.value)} value={opt.value}>
                        {opt.label}
                      </Checkbox>
                    ))}
                  </Space>
                </Checkbox.Group>
              </div>
            ))}
          </Space>
        </Modal>

        {loading ? (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>加载中...</div>
        ) : !filteredItems.length ? (
          <Empty description="暂无可选项" />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={10}>
            {groupedItems.map((g1) => (
              <div key={String(g1.key)}>
                <Typography.Text strong>{g1.title}</Typography.Text>
                <Divider style={{ margin: '6px 0 10px' }} />
                <Collapse
                  key={`${String(g1.key)}|${collapseEnabled ? '1' : '0'}|${defaultActiveKeys.join(',')}`}
                  ghost
                  size="small"
                  defaultActiveKey={defaultActiveKeys.filter((k) => String(k).startsWith(`${String(g1.key)}__`))}
                  items={(g1.children || []).map((g2) => ({
                    key: String(g2.key),
                    label: g2.title,
                    children: (
                      <Space direction="vertical" style={{ width: '100%' }} size={10}>
                        {g2.items.map((it) => {
                          const id = it.value
                          const checked = draftProjectIds.includes(id)
                          const max = it.maxVersion || 0
                          const pid = String(id)
                          const feeMap = resourceFeeCacheByProject?.[pid] || null
                          const options = max
                            ? Array.from({ length: max }, (_, i) => {
                                const v = i + 1
                                if (!checked) return { label: `v${v}`, value: v }
                                const status = feeMap?.[v]?.status ?? 'loading'
                                const feeWan = feeMap?.[v]?.feeWan ?? 0
                                const hint = formatResourceFeeHintText(feeWan, status)
                                return {
                                  label: (
                                    <span>
                                      {`v${v}`}
                                      <span className="version-fee-hint">{hint}</span>
                                    </span>
                                  ),
                                  value: v
                                }
                              })
                            : []
                          const version = draftProjectVersionMap?.[String(id)] ?? undefined
                          return (
                            <div
                              key={String(id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 12
                              }}
                            >
                              <Checkbox checked={checked} onChange={(e) => setProjectChecked(id, e.target.checked)}>
                                {it.label}
                              </Checkbox>
                              <Select
                                size="small"
                                style={{ width: VERSION_SELECT_WIDTH }}
                                placeholder="选择版本"
                                value={version}
                                options={options}
                                disabled={!checked || !options.length}
                                onChange={(v) => setProjectVersion(id, v)}
                              />
                            </div>
                          )
                        })}
                      </Space>
                    )
                  }))}
                />
              </div>
            ))}
          </Space>
        )}
      </Space>
    </Drawer>
  )
}

export default ProjectPickerWithVersionDrawer
