export const isDeviationHigh = (value, avgValue, threshold = 0.15) => {
  if (value === null || value === undefined || value === '') return false
  if (avgValue === null || avgValue === undefined || avgValue === '') return false
  const v = typeof value === 'number' ? value : Number(value)
  const a = typeof avgValue === 'number' ? avgValue : Number(avgValue)
  if (!Number.isFinite(v) || !Number.isFinite(a)) return false
  if (a === 0) return false
  const t = typeof threshold === 'number' ? threshold : Number(threshold)
  if (!Number.isFinite(t) || t <= 0) return false
  return Math.abs((v - a) / a) > t
}

export const geoLocationCache = new Map()
export const geoRegionAvgCache = new Map()

const uniqStrings = (arr) => {
  const out = []
  const seen = new Set()
  ;(Array.isArray(arr) ? arr : []).forEach((v) => {
    const s = String(v ?? '')
    if (!s) return
    if (seen.has(s)) return
    seen.add(s)
    out.push(s)
  })
  return out
}

export async function prefetchGeoRegionAverages({ locationRaws, getRegionCostKwAverages }) {
  const raws = uniqStrings(locationRaws)
  const unknown = raws.filter((raw) => !geoLocationCache.has(raw))
  if (unknown.length) {
    const resp = await getRegionCostKwAverages(unknown, 'geo')
    const regions = Array.isArray(resp?.data?.regions) ? resp.data.regions : []
    const resolved = Array.isArray(resp?.data?.resolved_locations) ? resp.data.resolved_locations : []
    resolved.forEach((r) => {
      const raw = String(r?.location_raw ?? '')
      const regionKey = r?.region_key || ''
      const level1 = r?.level1 || ''
      const level2 = r?.level2 || ''
      if (raw && regionKey && level1 && level2) geoLocationCache.set(raw, { region_key: regionKey, level1, level2 })
    })
    regions.forEach((region) => {
      const regionKey = String(region?.region_key ?? '')
      if (!regionKey) return
      const averages = region?.averages && typeof region.averages === 'object' ? region.averages : {}
      geoRegionAvgCache.set(regionKey, averages)
    })
  }

  const regionKeySet = new Set()
  raws.forEach((raw) => {
    const cached = geoLocationCache.get(raw)
    const regionKey = cached?.region_key || ''
    if (regionKey) regionKeySet.add(regionKey)
  })

  const missingRegions = []
  regionKeySet.forEach((rk) => {
    if (geoRegionAvgCache.has(rk)) return
    const sample = Array.from(geoLocationCache.values()).find((v) => v?.region_key === rk)
    if (!sample) return
    missingRegions.push({ level1: sample.level1, level2: sample.level2 })
  })

  if (missingRegions.length) {
    const resp = await getRegionCostKwAverages(missingRegions, 'geo')
    const regions = Array.isArray(resp?.data?.regions) ? resp.data.regions : []
    regions.forEach((region) => {
      const regionKey = String(region?.region_key ?? '')
      if (!regionKey) return
      const averages = region?.averages && typeof region.averages === 'object' ? region.averages : {}
      geoRegionAvgCache.set(regionKey, averages)
    })
  }

  const regionAvgMapByKey = {}
  regionKeySet.forEach((rk) => {
    regionAvgMapByKey[rk] = geoRegionAvgCache.get(rk) || {}
  })

  return { regionAvgMapByKey }
}

