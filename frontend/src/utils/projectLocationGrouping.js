import cityCodeToName from './regionData/city.json' with { type: 'json' }
import provinceCodeToInfo from './regionData/one-level-map.json' with { type: 'json' }

const normalize = (s) => String(s ?? '').trim()
const normalizeCompact = (s) => normalize(s).replace(/\s+/gu, '')

const LEVEL1_IN = '湖南省内项目'
const LEVEL1_OUT = '湖南省外项目'
const LEVEL1_UNKNOWN = '未识别'

const HUNAN_PROVINCE = '湖南省'
const HUNAN_PREFECTURES = [
  '长沙市',
  '株洲市',
  '湘潭市',
  '衡阳市',
  '邵阳市',
  '岳阳市',
  '常德市',
  '张家界市',
  '益阳市',
  '郴州市',
  '永州市',
  '怀化市',
  '娄底市',
  '湘西土家族苗族自治州'
]

const HUNAN_PREFECTURE_BASE = new Map(
  HUNAN_PREFECTURES.map((name) => {
    const base = stripAdminSuffix(name)
    return [base, name]
  })
)

const PROVINCE_NAMES = Object.values(provinceCodeToInfo || {})
  .map((v) => normalize(v?.name))
  .filter(Boolean)

const provinceNameKeys = PROVINCE_NAMES.slice().sort((a, b) => b.length - a.length)

const CITY_NAME_TO_PROVINCE = (() => {
  const map = new Map()
  Object.entries(cityCodeToName || {}).forEach(([code, cityName]) => {
    const c = normalize(cityName)
    if (!c) return
    const provinceCode = String(code).slice(0, 2) + '0000'
    const province = normalize(provinceCodeToInfo?.[provinceCode]?.name)
    if (!province) return

    map.set(c, province)
    const base = stripAdminSuffix(c)
    if (base) map.set(base, province)
  })
  return map
})()

const cityMatchKeys = Array.from(CITY_NAME_TO_PROVINCE.keys())
  .filter((k) => k.length >= 2)
  .sort((a, b) => b.length - a.length)

export function getProjectLocationRawFromHomeMetrics(homeMetrics) {
  const list = Array.isArray(homeMetrics) ? homeMetrics : []
  const city = normalize(list.find((m) => normalize(m?.header) === '城市')?.value)
  const district = normalize(list.find((m) => ['市县区', '区县', '市/县/区'].includes(normalize(m?.header)))?.value)
  if (city || district) return [city, district].filter(Boolean).join(' ').trim()
  const v = list.find((m) => normalize(m?.header) === '项目所在地')?.value
  return normalize(v)
}

export function groupProjectItemsByLocation(items) {
  const list = Array.isArray(items) ? items : []
  const buckets = new Map()

  list.forEach((it) => {
    const { level1, level2 } = classifyLocation(it?.locationRaw)
    const k1 = level1 || LEVEL1_UNKNOWN
    const k2 = level2 || LEVEL1_UNKNOWN
    if (!buckets.has(k1)) buckets.set(k1, new Map())
    const sub = buckets.get(k1)
    if (!sub.has(k2)) sub.set(k2, [])
    sub.get(k2).push(it)
  })

  const level1Order = new Map([
    [LEVEL1_IN, 0],
    [LEVEL1_OUT, 1],
    [LEVEL1_UNKNOWN, 2]
  ])

  const result = Array.from(buckets.entries())
    .sort((a, b) => (level1Order.get(a[0]) ?? 99) - (level1Order.get(b[0]) ?? 99) || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([k1, sub]) => {
      const children = Array.from(sub.entries())
        .sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'))
        .map(([k2, arr]) => ({
          key: `${k1}__${k2}`,
          title: k2,
          items: (arr || []).slice().sort((x, y) => normalize(x?.label).localeCompare(normalize(y?.label), 'zh-CN'))
        }))
      return { key: k1, title: k1, children }
    })

  return result
}

function classifyLocation(locationRaw) {
  const raw = normalizeCompact(locationRaw)
  if (!raw) return { level1: LEVEL1_UNKNOWN, level2: '未填写所在地' }

  const provinceFromText = matchProvinceName(raw)
  const hunanCityFromText = matchHunanPrefecture(raw)

  if (raw.includes('湖南') || provinceFromText === HUNAN_PROVINCE) {
    return { level1: LEVEL1_IN, level2: hunanCityFromText || '未识别市' }
  }

  if (provinceFromText && provinceFromText !== HUNAN_PROVINCE) {
    return { level1: LEVEL1_OUT, level2: provinceFromText }
  }

  const { matchedCityName, provinceFromCity } = matchProvinceFromCity(raw)
  if (provinceFromCity === HUNAN_PROVINCE) {
    const city = normalizeHunanPrefectureTitle(matchedCityName) || '未识别市'
    return { level1: LEVEL1_IN, level2: city }
  }
  if (provinceFromCity) {
    return { level1: LEVEL1_OUT, level2: provinceFromCity }
  }

  return { level1: LEVEL1_UNKNOWN, level2: '未识别省份/城市' }
}

function matchProvinceName(raw) {
  const s = normalizeCompact(raw)
  if (!s) return ''
  for (const name of provinceNameKeys) {
    if (name && s.includes(name)) return name
  }
  return ''
}

function matchHunanPrefecture(raw) {
  const s = normalizeCompact(raw)
  if (!s) return ''
  for (const base of HUNAN_PREFECTURE_BASE.keys()) {
    if (base && s.includes(base)) return HUNAN_PREFECTURE_BASE.get(base)
  }
  return ''
}

function matchProvinceFromCity(raw) {
  const s = normalizeCompact(raw)
  if (!s) return { matchedCityName: '', provinceFromCity: '' }

  for (const cityKey of cityMatchKeys) {
    if (!cityKey) continue
    if (!s.includes(cityKey)) continue
    const province = CITY_NAME_TO_PROVINCE.get(cityKey) || ''
    if (province) return { matchedCityName: cityKey, provinceFromCity: province }
  }

  const token = extractNameToken(s)
  if (token) {
    const province = CITY_NAME_TO_PROVINCE.get(token) || CITY_NAME_TO_PROVINCE.get(stripAdminSuffix(token)) || ''
    if (province) return { matchedCityName: token, provinceFromCity: province }
  }

  return { matchedCityName: '', provinceFromCity: '' }
}

function extractNameToken(raw) {
  const s = normalizeCompact(raw)
  if (!s) return ''
  const cleaned = s
    .replace(/[，,;；/\\|]/gu, ' ')
    .replace(/(中国|中华人民共和国)/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
  const first = cleaned.split(' ')[0] || ''
  return stripAdminSuffix(first)
}

function normalizeHunanPrefectureTitle(name) {
  const n = normalize(name)
  if (!n) return ''
  const full = HUNAN_PREFECTURE_BASE.get(stripAdminSuffix(n))
  if (full) return full
  if (n.endsWith('自治州') || n.endsWith('地区') || n.endsWith('盟')) return n
  if (n.endsWith('市')) return n
  const base = stripAdminSuffix(n)
  if (!base) return n
  return `${base}市`
}

function stripAdminSuffix(name) {
  const s = normalize(name)
  if (!s) return ''
  return s
    .replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区)$/u, '')
    .replace(/(自治州|地区|盟|市)$/u, '')
    .replace(/(区|县|旗|镇|乡|街道|苏木)$/u, '')
    .trim()
}
