import re
from decimal import Decimal, ROUND_HALF_UP


def _normalize_header(s):
    v = str(s or '').strip()
    v = re.sub(r'\s+', '', v)
    v = v.replace('（', '(').replace('）', ')')
    return v.lower()


def _to_number(v):
    if v is None or v == '':
        return None
    if isinstance(v, (int, float)):
        n = float(v)
        return n if n == n else None
    if isinstance(v, str):
        s = v.strip().replace(',', '')
        if not s:
            return None
        try:
            n = float(s)
            return n if n == n else None
        except Exception:
            return None
    return None


def _round_int(n):
    if n is None:
        return None
    try:
        d = Decimal(str(n))
    except Exception:
        return None
    return int(d.to_integral_value(rounding=ROUND_HALF_UP))


def _round2(n):
    if n is None:
        return None
    try:
        d = Decimal(str(n))
    except Exception:
        return None
    return float(d.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def _pick_value(items, header_text):
    h = _normalize_header(header_text)
    rows = items if isinstance(items, list) else []
    for it in rows:
        if not isinstance(it, dict):
            continue
        if _normalize_header(it.get('header')) == h:
            return _to_number(it.get('value'))
    return None


def _pick_text(items, header_text):
    h = _normalize_header(header_text)
    rows = items if isinstance(items, list) else []
    for it in rows:
        if not isinstance(it, dict):
            continue
        if _normalize_header(it.get('header')) == h:
            v = it.get('value')
            if v is None or v == '':
                return ''
            return v if isinstance(v, str) else str(v)
    return ''


COST_TOTAL_HEADER_MAP = {
    '征租地费及征租地相关费': ['征租地（万元）', '征租地'],
    '手续办理费用+前期营销费': ['手续+前期营销费（万元）', '手续+前期营销费'],
    '风机': ['风机（万元）', '风机'],
    '塔筒': ['塔筒（万元）', '塔筒'],
    '锚栓': ['锚栓（万元）', '锚栓'],
    '箱变': ['箱变（万元）', '箱变'],
    '牵引费': ['牵引费', '牵引费（万元）'],
    '风机基础': ['风机基础（万元）', '风机基础'],
    '吊装': ['吊装（万元）', '吊装'],
    '新建道路': ['新建道路（万元）', '新建道路'],
    '改造道路': ['改造道路（万元）', '改造道路'],
    '平台': ['平台（万元）', '平台'],
    '水保': ['水保（万元）', '水保'],
    '集电线路': ['集电线路（万元）', '集电线路'],
    '升压站': ['升压站（万元）', '升压站'],
    '设计费': ['设计费（万元）', '设计费'],
    '管理费': ['管理费（万元）', '管理费'],
    '监理费': ['监理费（万元）', '监理费'],
    '外送线路': ['外送（万元）', '外送', '外送线路（万元）', '外送线路'],
    '清障': ['清障（万元）', '清障'],
    '资源费': ['资源费（万元）', '资源费(万元)', '资源费'],
    '汇集站分摊费': ['汇集站分摊费（万元）', '汇集站分摊费(万元)', '汇集站分摊费'],
    '外线分摊费': ['外线分摊费（万元）', '外线分摊费(万元)', '外线分摊费'],
    '不可预见费': ['不可预计费', '不可预计费（万元）', '不可预见费', '不可预见费（万元）'],
    '合计': ['建设投资（万元）', '建设投资', '合计'],
}


def _pick_cost_total_wan(cost_details, item):
    candidates = COST_TOTAL_HEADER_MAP.get(item) or [item]
    for header_text in candidates:
        v = _pick_value(cost_details, header_text)
        if v is not None:
            return v
    return None


HOME_METRIC_HEADER_MAP = {
    '项目容量': ['项目容量', '项目容量（万千瓦）', '项目容量(万千瓦)'],
    '风机台数': ['风机台数'],
    '新建道路长度': ['新建道路长度', '新建道路（km）', '新建道路(km)'],
    '改造道路长度': ['改造道路长度', '改造道路（km）', '改造道路(km)'],
    '外送线路长度': ['外送线路长度', '外送长度长度（km）', '外送长度长度(km)', '外送长度（km）', '外送长度(km)'],
}


def _pick_home_metric_value(home_metrics, logical_key):
    candidates = HOME_METRIC_HEADER_MAP.get(logical_key) or [logical_key]
    for header_text in candidates:
        v = _pick_value(home_metrics, header_text)
        if v is not None:
            return v
    return None


def _pick_km_value_from_items(items, keyword_texts):
    keywords = keyword_texts if isinstance(keyword_texts, list) else [keyword_texts]
    keys = [_normalize_header(k) for k in keywords if _normalize_header(k)]
    if not keys:
        return None
    rows = items if isinstance(items, list) else []
    for r in rows:
        if not isinstance(r, dict):
            continue
        h = _normalize_header(r.get('header'))
        if 'km' not in h:
            continue
        if not all(k in h for k in keys):
            continue
        v = _to_number(r.get('value'))
        if v is not None:
            return v
    return None


COST_ROW_DEFS = [
    {'item': '征租地费及征租地相关费', 'unit': '项'},
    {'item': '手续办理费用+前期营销费', 'unit': '项'},
    {'item': '风机', 'unit': '万千瓦'},
    {'item': '塔筒', 'unit': '项'},
    {'item': '锚栓', 'unit': '项'},
    {'item': '箱变', 'unit': '个'},
    {'item': '牵引费', 'unit': '项'},
    {'item': '风机基础', 'unit': '个'},
    {'item': '吊装', 'unit': '台'},
    {'item': '新建道路', 'unit': 'km'},
    {'item': '改造道路', 'unit': 'km'},
    {'item': '平台', 'unit': '个'},
    {'item': '水保', 'unit': '项'},
    {'item': '集电线路', 'unit': '项'},
    {'item': '升压站', 'unit': '站'},
    {'item': '设计费', 'unit': '项'},
    {'item': '管理费', 'unit': '项'},
    {'item': '监理费', 'unit': '项'},
    {'item': '外送线路', 'unit': 'km'},
    {'item': '清障', 'unit': '项'},
    {'item': '不可预见费', 'unit': '项'},
    {'item': '汇集站分摊费', 'unit': '项'},
    {'item': '外线分摊费', 'unit': '项'},
    {'item': '资源费', 'unit': '项'},
]


def build_cost_composition_rows(cost_details, home_metrics, remark_overrides=None):
    remark_map = remark_overrides if isinstance(remark_overrides, dict) else None
    capacity = _pick_home_metric_value(home_metrics, '项目容量')
    turbine_count = _pick_home_metric_value(home_metrics, '风机台数')
    new_road_km = (
        _pick_home_metric_value(home_metrics, '新建道路长度')
        or _pick_km_value_from_items(home_metrics, ['新建道路'])
        or _pick_km_value_from_items(cost_details, ['新建道路'])
    )
    retro_road_km = (
        _pick_home_metric_value(home_metrics, '改造道路长度')
        or _pick_km_value_from_items(home_metrics, ['改造道路'])
        or _pick_km_value_from_items(cost_details, ['改造道路'])
    )
    out_line_km = (
        _pick_home_metric_value(home_metrics, '外送线路长度')
        or _pick_km_value_from_items(home_metrics, ['外送长度'])
        or _pick_km_value_from_items(home_metrics, ['外送'])
        or _pick_km_value_from_items(cost_details, ['外送长度'])
        or _pick_km_value_from_items(cost_details, ['外送'])
    )

    item_rows = []
    for d in COST_ROW_DEFS:
        item = d['item']
        unit = d['unit']
        total_wan = _pick_cost_total_wan(cost_details, item)
        if item in ('资源费', '汇集站分摊费', '外线分摊费') and total_wan is None:
            total_wan = 0
        qty = None
        if unit in ('项', '站'):
            qty = 1
        if item == '风机':
            qty = capacity
        if item in ('箱变', '风机基础', '吊装', '平台'):
            qty = turbine_count
        if item == '新建道路':
            qty = new_road_km
        if item == '改造道路':
            qty = retro_road_km
        if item == '外送线路':
            qty = out_line_km

        unit_price_wan = _round_int(total_wan / qty) if (qty and total_wan is not None) else None
        kw_indicator = _round_int(total_wan / capacity) if (capacity and total_wan is not None) else None

        base_remark = _pick_text(cost_details, f'{item}备注') or _pick_text(cost_details, f'{item}说明') or ''
        remark = remark_map.get(item) if (remark_map and item in remark_map) else base_remark

        item_rows.append({
            'item': item,
            'rowType': 'item',
            'unit': unit,
            'qty': qty,
            'unitPriceWan': unit_price_wan,
            'totalWan': total_wan,
            'kwIndicatorYuanPerKw': kw_indicator,
            'remark': remark,
        })

    computed_total = sum((r.get('totalWan') or 0) for r in item_rows)
    total_wan = computed_total

    with_pct = []
    for r in item_rows:
        total = r.get('totalWan')
        pct = _round2((total / total_wan) * 100) if (total_wan and isinstance(total, (int, float))) else None
        with_pct.append({**r, 'costPct': pct})

    wind_total = _pick_cost_total_wan(cost_details, '风机') or 0
    tower_total = _pick_cost_total_wan(cost_details, '塔筒') or 0
    kw_total = _round2(total_wan / capacity) if capacity else None
    kw_without_wind = _round2((total_wan - wind_total - tower_total) / capacity) if capacity else None
    total_kw_indicator = _round_int(total_wan / capacity) if capacity else None

    return [
        *with_pct,
        {
            'item': '合计',
            'rowType': 'summary',
            'unit': '',
            'qty': None,
            'unitPriceWan': None,
            'totalWan': total_wan,
            'kwIndicatorYuanPerKw': total_kw_indicator,
            'remark': '',
            'costPct': 100,
        },
        {
            'item': '单位千瓦造价（元/kW）',
            'rowType': 'derived',
            'unit': '',
            'qty': None,
            'unitPriceWan': None,
            'totalWan': kw_total,
            'kwIndicatorYuanPerKw': None,
            'remark': '',
            'costPct': None,
        },
        {
            'item': '去除风机、塔筒单位千瓦造价（元/kW）',
            'rowType': 'derived',
            'unit': '',
            'qty': None,
            'unitPriceWan': None,
            'totalWan': kw_without_wind,
            'kwIndicatorYuanPerKw': None,
            'remark': '',
            'costPct': None,
        },
    ]
