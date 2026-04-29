const normalizeHeader = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/／/g, '/')
    .replace(/[—–－]/g, '-')
    .toLowerCase()

const findHeaderIndex = ({ headers, candidates, fallbackKeywords }) => {
  const hs = Array.isArray(headers) ? headers : []
  const normalizedCandidates = (Array.isArray(candidates) ? candidates : [candidates])
    .map(normalizeHeader)
    .filter(Boolean)
  for (const c of normalizedCandidates) {
    const idx = hs.findIndex((h) => normalizeHeader(h) === c)
    if (idx >= 0) return idx
  }

  const keywords = (Array.isArray(fallbackKeywords) ? fallbackKeywords : [fallbackKeywords])
    .map((k) => normalizeHeader(k))
    .filter(Boolean)
  if (!keywords.length) return -1
  for (let i = 0; i < hs.length; i += 1) {
    const h = normalizeHeader(hs[i])
    if (!h) continue
    if (keywords.every((k) => h.includes(k))) return i
  }
  return -1
}

const findNextIncludesIndex = ({ headers, startIdx, includesText }) => {
  const hs = Array.isArray(headers) ? headers : []
  const from = typeof startIdx === 'number' && startIdx >= 0 ? startIdx + 1 : 0
  const needle = normalizeHeader(includesText)
  if (!needle) return -1
  for (let i = from; i < hs.length; i += 1) {
    const h = normalizeHeader(hs[i])
    if (!h) continue
    if (h.includes(needle)) return i
  }
  return -1
}

const escapeRegExp = (s) => String(s ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const findHeaderIndexByPercentAndKeywords = ({ headers, pct, keywords }) => {
  const hs = Array.isArray(headers) ? headers : []
  const pctNorm = normalizeHeader(pct)
  if (!pctNorm) return -1
  const re = new RegExp(`(^|[^0-9.])${escapeRegExp(pctNorm)}`)
  const ks = (Array.isArray(keywords) ? keywords : [keywords]).map(normalizeHeader).filter(Boolean)
  for (let i = 0; i < hs.length; i += 1) {
    const h = normalizeHeader(hs[i])
    if (!h) continue
    if (!re.test(h)) continue
    if (ks.length && !ks.every((k) => h.includes(k))) continue
    return i
  }
  return -1
}

const buildPercentProfitIdx = (headers, pct) => {
  const priceIdxNew = findHeaderIndex({
    headers,
    candidates: [
      `${pct}反算-销售价格（万元）`,
      `${pct}反算-销售价格(万元)`,
      `${pct}反算-销售价格`,
      `${pct}反算销售价格（万元）`,
      `${pct}反算销售价格(万元)`,
      `${pct}反算销售价格`
    ],
    fallbackKeywords: []
  })
  const priceIdxLegacy = findHeaderIndex({
    headers,
    candidates: [`${pct}反算售价（万元）`, `${pct}反算售价(万元)`, `${pct}反算售价`],
    fallbackKeywords: []
  })
  const priceIdx =
    priceIdxNew >= 0
      ? priceIdxNew
      : priceIdxLegacy >= 0
        ? priceIdxLegacy
        : findHeaderIndexByPercentAndKeywords({ headers, pct, keywords: ['销售价格'] })

  const profitIdxNew = findHeaderIndex({
    headers,
    candidates: [
      `${pct}反算-销售利润（万元）`,
      `${pct}反算-销售利润(万元)`,
      `${pct}反算-销售利润`,
      `${pct}反算销售利润（万元）`,
      `${pct}反算销售利润(万元)`,
      `${pct}反算销售利润`
    ],
    fallbackKeywords: []
  })
  const profitIdxLegacy = findHeaderIndex({
    headers,
    candidates: [`${pct}销售利润（万元）`, `${pct}销售利润(万元)`, `${pct}销售利润`],
    fallbackKeywords: []
  })
  const profitIdxFromScan =
    priceIdx >= 0 ? findNextIncludesIndex({ headers, startIdx: priceIdx, includesText: '销售利润' }) : -1
  const profitIdx =
    profitIdxNew >= 0
      ? profitIdxNew
      : profitIdxLegacy >= 0
        ? profitIdxLegacy
        : profitIdxFromScan >= 0
          ? profitIdxFromScan
          : findHeaderIndexByPercentAndKeywords({ headers, pct, keywords: ['销售利润'] })

  const unitPriceIdx = findHeaderIndex({
    headers,
    candidates: [
      `${pct}反算-销售单价（元/kW）`,
      `${pct}反算-销售单价(元/kW)`,
      `${pct}反算-销售单价（元/kw）`,
      `${pct}反算-销售单价(元/kw)`,
      `${pct}反算-销售单价`,
      `${pct}反算销售单价（元/kW）`,
      `${pct}反算销售单价(元/kW)`,
      `${pct}反算销售单价（元/kw）`,
      `${pct}反算销售单价(元/kw)`,
      `${pct}反算销售单价`
    ],
    fallbackKeywords: []
  })
  const unitPriceIdx2 =
    unitPriceIdx >= 0 ? unitPriceIdx : findHeaderIndexByPercentAndKeywords({ headers, pct, keywords: ['销售单价'] })

  return { priceIdx, profitIdx, unitPriceIdx: unitPriceIdx2 }
}

export const buildProfitHeaderIndexMap = (headers) => {
  const hs = Array.isArray(headers) ? headers : []

  const irrTotalIdx = findHeaderIndex({
    headers: hs,
    candidates: ['全投税后收益率（%）', '全投税后收益率(%)', '全投资后收益率（%）', '全投资后收益率(%)'],
    fallbackKeywords: ['全投', '收益率']
  })
  const irrEquityIdx = findHeaderIndex({
    headers: hs,
    candidates: ['资本金收益率（%）', '资本金收益率(%)'],
    fallbackKeywords: ['资本金', '收益率']
  })

  const p7 = buildPercentProfitIdx(hs, '7%')
  const p6 = buildPercentProfitIdx(hs, '6%')
  const p55 = buildPercentProfitIdx(hs, '5.5%')
  const p5 = buildPercentProfitIdx(hs, '5%')

  return {
    irr_total: irrTotalIdx,
    irr_equity: irrEquityIdx,
    p7_price: p7.priceIdx,
    p7_profit: p7.profitIdx,
    p7_unit_price: p7.unitPriceIdx,
    p6_price: p6.priceIdx,
    p6_profit: p6.profitIdx,
    p6_unit_price: p6.unitPriceIdx,
    p55_price: p55.priceIdx,
    p55_profit: p55.profitIdx,
    p55_unit_price: p55.unitPriceIdx,
    p5_price: p5.priceIdx,
    p5_profit: p5.profitIdx,
    p5_unit_price: p5.unitPriceIdx
  }
}
