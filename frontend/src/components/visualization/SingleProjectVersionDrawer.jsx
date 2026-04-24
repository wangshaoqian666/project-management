import { Button, Checkbox, Collapse, Divider, Drawer, Empty, Input, Modal, Radio, Select, Space, Switch, Typography } from 'antd'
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

const uniq = (arr) => Array.from(new Set(Array.isArray(arr) ? arr : []))

const sortNumberAsc = (arr) => uniq(arr).map(Number).filter(Number.isFinite).sort((a, b) => a - b)

const VERSION_SELECT_WIDTH = 320

function SingleProjectVersionDrawer({
  open,
  title,
  items,
  loading,
  mode,
  valueProjectId,
  valueVersion,
  valueVersions,
  minSelectedVersions,
  searchPlaceholder,
  onConfirm,
  onCancel
}) {
  const [draftProjectId, setDraftProjectId] = useState(null)
  const [draftVersion, setDraftVersion] = useState(null)
  const [draftVersions, setDraftVersions] = useState([])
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
  const defaultActiveKeys = useMemo(
    () => resolveDefaultActiveKeys({ enabled: collapseEnabled, openKeys: defaultOpenKeys, groupedItems }),
    [collapseEnabled, defaultOpenKeys, groupedItems]
  )

  const selectedItem = useMemo(() => allItems.find((it) => it.value === draftProjectId) || null, [allItems, draftProjectId])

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
    setKeyword('')
    if (mode === 'multiple') {
      const pid = valueProjectId ?? null
      setDraftProjectId(pid)
      setDraftVersions(sortNumberAsc(valueVersions))
      setDraftVersion(null)
      return
    }
    const pid = valueProjectId ?? null
    setDraftProjectId(pid)
    setDraftVersion(valueVersion ?? null)
    setDraftVersions([])
  }, [mode, open, valueProjectId, valueVersion, valueVersions])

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

  useEffect(() => {
    if (!open) return
    if (!draftProjectId) return
    const max = Number(selectedItem?.maxVersion || 0)
    if (!max) return

    prefetchResourceFees(draftProjectId, max)

    if (mode === 'multiple') {
      setDraftVersions((prev) => {
        const next = sortNumberAsc(prev)
        const clamped = next.filter((v) => v >= 1 && v <= max)
        if (clamped.length) return clamped
        if (max >= 2) return [max - 1, max]
        return [max]
      })
      return
    }

    setDraftVersion((prev) => {
      const v = Number(prev)
      if (Number.isFinite(v) && v >= 1 && v <= max) return v
      return max
    })
  }, [draftProjectId, mode, open, selectedItem])

  const requiredVersions = useMemo(() => {
    if (mode === 'multiple') return Number(minSelectedVersions || 2)
    return 1
  }, [minSelectedVersions, mode])

  const okDisabled = useMemo(() => {
    if (loading) return true
    if (!draftProjectId) return true
    if (mode === 'multiple') return sortNumberAsc(draftVersions).length < requiredVersions
    return !draftVersion
  }, [draftProjectId, draftVersion, draftVersions, loading, mode, requiredVersions])

  const countLabel = useMemo(() => {
    if (mode === 'multiple') {
      const n = sortNumberAsc(draftVersions).length
      return requiredVersions > 1 ? `已选${n}个版本（至少${requiredVersions}个）` : `已选${n}个版本`
    }
    return draftVersion ? `已选v${draftVersion}` : '未选择版本'
  }, [draftVersion, draftVersions, mode, requiredVersions])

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
    if (okDisabled) return
    if (mode === 'multiple') {
      onConfirm?.({
        projectId: draftProjectId,
        versions: sortNumberAsc(draftVersions)
      })
      return
    }
    onConfirm?.({
      projectId: draftProjectId,
      version: Number(draftVersion)
    })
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
            style={{ background: '#e6f4ff', borderColor: '#91caff', color: '#1677ff' }}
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
                          const checked = draftProjectId === id
                          const max = Number(it?.maxVersion || 0)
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
                              <Radio
                                checked={checked}
                                onChange={() => {
                                  setDraftProjectId(id)
                                  setDraftVersion(null)
                                  setDraftVersions([])
                                }}
                              >
                                {it.label}
                              </Radio>
                              {mode === 'multiple' ? (
                                <Select
                                  size="small"
                                  mode="multiple"
                                  placeholder={`选择版本（至少${requiredVersions}个）`}
                                  value={checked ? sortNumberAsc(draftVersions) : undefined}
                                  onChange={(v) => setDraftVersions(v)}
                                  options={options}
                                  style={{ width: VERSION_SELECT_WIDTH }}
                                  disabled={!checked || !options.length}
                                />
                              ) : (
                                <Select
                                  size="small"
                                  placeholder="选择版本"
                                  value={checked ? draftVersion ?? undefined : undefined}
                                  onChange={setDraftVersion}
                                  options={options}
                                  style={{ width: VERSION_SELECT_WIDTH }}
                                  disabled={!checked || !options.length}
                                />
                              )}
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

export default SingleProjectVersionDrawer
