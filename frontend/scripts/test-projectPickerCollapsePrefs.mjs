import assert from 'node:assert/strict'

import {
  buildProjectPickerCollapsePrefsKey,
  readUserIdFromStorage,
  readProjectPickerCollapsePrefs,
  resolveDefaultActiveKeys,
  writeProjectPickerCollapsePrefs
} from '../src/utils/projectPickerCollapsePrefs.mjs'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null
    },
    setItem(k, v) {
      map.set(k, String(v))
    },
    removeItem(k) {
      map.delete(k)
    }
  }
}

{
  const key = buildProjectPickerCollapsePrefsKey(12)
  assert.equal(key, 'projectPicker:collapse:v1:user:12')
}

{
  const storage = createMemoryStorage()
  storage.setItem('user', JSON.stringify({ id: 7, username: 'u' }))
  assert.equal(readUserIdFromStorage(storage), '7')
}

{
  const storage = createMemoryStorage()
  const prefs = readProjectPickerCollapsePrefs({ storage, userId: '1' })
  assert.deepEqual(prefs, { enabled: false, openKeys: [] })
}

{
  const storage = createMemoryStorage()
  writeProjectPickerCollapsePrefs({
    storage,
    userId: '1',
    prefs: { enabled: false, openKeys: ['a', 'b'] }
  })
  const prefs = readProjectPickerCollapsePrefs({ storage, userId: '1' })
  assert.deepEqual(prefs, { enabled: false, openKeys: ['a', 'b'] })
}

{
  const groupedItems = [
    { key: '湖南省内项目', children: [{ key: '湖南省内项目__怀化市' }, { key: '湖南省内项目__长沙市' }] },
    { key: '湖南省外项目', children: [{ key: '湖南省外项目__山东省' }] }
  ]
  assert.deepEqual(
    resolveDefaultActiveKeys({ enabled: false, openKeys: [], groupedItems }),
    ['湖南省内项目__怀化市', '湖南省内项目__长沙市', '湖南省外项目__山东省']
  )
  assert.deepEqual(
    resolveDefaultActiveKeys({ enabled: true, openKeys: ['湖南省外项目__山东省', 'missing'], groupedItems }),
    ['湖南省外项目__山东省']
  )
}

console.log('OK')
