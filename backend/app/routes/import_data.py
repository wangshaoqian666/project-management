from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from openpyxl import load_workbook
from openpyxl.utils.cell import coordinate_from_string, column_index_from_string
from ..models import db, Project, ProjectVersion, ProjectPermission
from ..utils.geo_grouping import classify_geo_location, get_project_location_raw_from_home_metrics
from ..utils.region_cost_kw_avg_service import rebuild_region_cost_kw_averages
from datetime import date, datetime
from decimal import Decimal
import json
import re

import_bp = Blueprint('import', __name__, url_prefix='/api/import')

FORMULA_REF_PATTERN = re.compile(r"^=(?:'([^']+)'|([^'!]+))!([A-Z]+[0-9]+)$")
PRICE_GROUP_TITLE_PATTERN = re.compile(r'^\s*电价\s*([0-9]+(?:\.[0-9]+)?)\s*元/kwh\s*$', re.IGNORECASE)
_MERGED_MASTER_CACHE = {}
PAREN_CONTENT_PATTERN = re.compile(r'[\(\（][^\)\）]*[\)\）]')


def _normalize_header(value):
    if value is None:
        return ''
    return str(value).strip()


def _normalize_header_key(value):
    v = str(value or '').strip()
    v = re.sub(r'\s+', '', v)
    v = v.replace('（', '(').replace('）', ')')
    return v.lower()


RESOURCE_FEE_HEADER = '资源费（万元）'
HUB_STATION_APPORTION_FEE_HEADER = '汇集站分摊费（万元）'
OUTLINE_APPORTION_FEE_HEADER = '外线分摊费（万元）'
REMARK_HEADER = '备注'
PROFIT_PRICE_HEADER_ALIASES = [
    '电价(元/kWh)',
    '电价（元/kWh）',
    '电价(元/kwh)',
    '电价（元/kwh）',
]
PROJECT_NAME_HEADER_ALIASES = ['项目名称', '项目名']
INVESTMENT_HEADER_ALIASES = ['建设投资（万元）', '建设投资(万元)', '建设投资']
LIMIT_RATE_HEADER_ALIASES = ['限电率（%）', '限电率(%)', '限电率%', '限电率']


def _make_alias_map(pairs):
    out = {}
    for alias, canonical in pairs:
        k = _normalize_header_key(alias)
        if k:
            out[k] = canonical
    return out


COST_HEADER_ALIAS_MAP = _make_alias_map([
    ('资源费（万元）', RESOURCE_FEE_HEADER),
    ('资源费(万元)', RESOURCE_FEE_HEADER),
    ('资源费', RESOURCE_FEE_HEADER),
    ('汇集站分摊费（万元）', HUB_STATION_APPORTION_FEE_HEADER),
    ('汇集站分摊费(万元)', HUB_STATION_APPORTION_FEE_HEADER),
    ('汇集站分摊费', HUB_STATION_APPORTION_FEE_HEADER),
    ('外线分摊费（万元）', OUTLINE_APPORTION_FEE_HEADER),
    ('外线分摊费(万元)', OUTLINE_APPORTION_FEE_HEADER),
    ('外线分摊费', OUTLINE_APPORTION_FEE_HEADER),
    ('备注', REMARK_HEADER),
])


def _canonicalize_cost_header(header_text):
    h = _normalize_header(header_text)
    key = _normalize_header_key(h)
    mapped = COST_HEADER_ALIAS_MAP.get(key)
    return mapped or h


def _canonicalize_value(value):
    if value is None:
        return None
    if isinstance(value, dict):
        return {str(k): _canonicalize_value(value[k]) for k in sorted(value.keys(), key=lambda x: str(x))}
    if isinstance(value, list):
        return [_canonicalize_value(item) for item in value]
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float, Decimal)):
        rounded = round(float(value), 6)
        if rounded == 0:
            return 0.0
        return rounded
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _fingerprint_data(data):
    base = data if isinstance(data, dict) else {}
    allowed = {
        'template_source': base.get('template_source'),
        'home_metrics': base.get('home_metrics'),
        'profit_details': base.get('profit_details'),
        'cost_details': _normalize_cost_details_items(base.get('cost_details')),
    }

    remark_key = _normalize_header_key(REMARK_HEADER)
    cost_items = allowed.get('cost_details')
    if isinstance(cost_items, list):
        filtered = []
        for item in cost_items:
            if isinstance(item, dict):
                h = item.get('header')
                if _normalize_header_key(h) == remark_key:
                    continue
            filtered.append(item)
        allowed['cost_details'] = filtered

    normalized = _canonicalize_value(allowed)
    return json.dumps(normalized, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def _strip_parenthetical(text):
    t = _normalize_header(text)
    if not t:
        return ''
    t = t.replace('（', '(').replace('）', ')')
    t = PAREN_CONTENT_PATTERN.sub('', t)
    t = t.replace('(', '').replace(')', '')
    return t


def _canonical_project_key(name):
    t = _strip_parenthetical(name)
    t = re.sub(r'\s+', '', t)
    while t.endswith('项目'):
        t = t[:-2]
    return _normalize_header_key(t)


def _best_match_canonical_key(key, candidates):
    k = _normalize_header_key(key)
    if not k:
        return None
    if k in candidates:
        return k
    best = None
    best_len = -1
    for cand in candidates:
        if not cand:
            continue
        if k in cand or cand in k:
            if len(cand) > best_len:
                best = cand
                best_len = len(cand)
    return best


def _extract_numeric(value):
    if value is None:
        return None
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float, Decimal)):
        try:
            return float(value)
        except Exception:
            return None
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return None
        s = s.replace(',', '')
        s = re.sub(r'\s+', '', s)
        m = re.search(r'[-+]?\d+(?:\.\d+)?', s)
        if not m:
            return None
        try:
            return float(m.group(0))
        except Exception:
            return None
    return None


def _investment_key(value):
    num = _extract_numeric(value)
    if num is None:
        return None
    try:
        return int(round(float(num)))
    except Exception:
        return None


def _resolve_cell_value(workbook, ws, row_index, col_index, depth=0):
    master_row, master_col = _get_merged_master_cell(ws, row_index, col_index)
    value = ws.cell(row=master_row, column=master_col).value
    if not isinstance(value, str):
        return value
    text = value.strip()
    if not text.startswith('=') or depth >= 2:
        return value

    match = FORMULA_REF_PATTERN.match(text)
    if not match:
        return value

    target_sheet_name = match.group(1) or match.group(2)
    target_coordinate = match.group(3)
    if target_sheet_name not in workbook.sheetnames:
        return value

    target_ws = workbook[target_sheet_name]
    col_letter, row_number = coordinate_from_string(target_coordinate)
    target_col = column_index_from_string(col_letter)
    return _resolve_cell_value(workbook, target_ws, row_number, target_col, depth + 1)


def _get_merged_master_cell(ws, row_index, col_index):
    mapping = _MERGED_MASTER_CACHE.get(id(ws))
    if mapping is None:
        mapping = {}
        for rng in getattr(ws, 'merged_cells', []).ranges:
            mr, mc = rng.min_row, rng.min_col
            for r in range(rng.min_row, rng.max_row + 1):
                for c in range(rng.min_col, rng.max_col + 1):
                    mapping[(r, c)] = (mr, mc)
        _MERGED_MASTER_CACHE[id(ws)] = mapping
    return mapping.get((row_index, col_index), (row_index, col_index))


def _compose_multirow_headers(workbook, ws, header_rows, start_col, end_col):
    rows = list(header_rows or [])
    if not rows:
        return []
    headers = []
    for col in range(start_col, end_col + 1):
        parts = []
        last = None
        for r in rows:
            v = _normalize_header(_resolve_cell_value(workbook, ws, r, col))
            if not v:
                continue
            if last is None or _normalize_header_key(v) != _normalize_header_key(last):
                parts.append(v)
                last = v
        text = ' - '.join(parts).strip()
        headers.append(text or f'列{col}')
    return headers


def _parse_price_from_group_title(text):
    t = _normalize_header(text)
    t2 = re.sub(r'\s+', '', t).replace('（', '(').replace('）', ')')
    t2 = t2.replace('KWH', 'kWh').replace('kwh', 'kWh')
    key = _normalize_header_key(t2)
    match = PRICE_GROUP_TITLE_PATTERN.match(key)
    if not match:
        return None
    try:
        return float(match.group(1))
    except Exception:
        return None


def _find_first_data_row(workbook, ws, project_col):
    header_text = _normalize_header(_resolve_cell_value(workbook, ws, 1, project_col))
    for row_idx in range(2, ws.max_row + 1):
        v = _resolve_cell_value(workbook, ws, row_idx, project_col)
        if v is None:
            continue
        text = str(v).strip()
        if not text:
            continue
        if _normalize_header(text) == header_text:
            continue
        return row_idx
    return None


def _find_price_group_start_column(workbook, ws):
    seen = set()
    for col in range(1, ws.max_column + 1):
        mr, mc = _get_merged_master_cell(ws, 1, col)
        if mr != 1:
            continue
        if (mr, mc) in seen:
            continue
        seen.add((mr, mc))
        title = _resolve_cell_value(workbook, ws, 1, mc)
        if _parse_price_from_group_title(title) is not None:
            return mc
    return None


def _build_items(workbook, ws, row_index, start_col, end_col, header_transform=None):
    items = []
    for col in range(start_col, end_col + 1):
        header = _normalize_header(_resolve_cell_value(workbook, ws, 1, col))
        if callable(header_transform):
            header = header_transform(header)
        items.append({
            'header': header or f'列{col}',
            'value': _resolve_cell_value(workbook, ws, row_index, col)
        })
    return items


def _find_header_column(workbook, ws, header_name):
    candidates = header_name if isinstance(header_name, list) else [header_name]
    candidate_keys = set()
    for c in candidates:
        k = _normalize_header_key(c)
        if k:
            candidate_keys.add(k)
    if not candidate_keys:
        return None
    for col in range(1, ws.max_column + 1):
        cell_key = _normalize_header_key(_resolve_cell_value(workbook, ws, 1, col))
        if cell_key in candidate_keys:
            return col
    return None


def _normalize_cost_details_items(cost_items):
    rows = cost_items if isinstance(cost_items, list) else []
    resource_key = _normalize_header_key(RESOURCE_FEE_HEADER)
    hub_key = _normalize_header_key(HUB_STATION_APPORTION_FEE_HEADER)
    outline_key = _normalize_header_key(OUTLINE_APPORTION_FEE_HEADER)
    remark_key = _normalize_header_key(REMARK_HEADER)
    unseen_keys = {
        _normalize_header_key('不可预见费（万元）'),
        _normalize_header_key('不可预见费'),
        _normalize_header_key('不可预计费（万元）'),
        _normalize_header_key('不可预计费'),
    }

    preserved = []
    picked = {}
    for it in rows:
        if not isinstance(it, dict):
            preserved.append(it)
            continue
        header = it.get('header')
        key = _normalize_header_key(header)
        if key in (hub_key, outline_key, resource_key):
            if key not in picked:
                picked[key] = it
            continue
        preserved.append(it)

    remark_idx = None
    unseen_idx = None
    for idx, it in enumerate(preserved):
        if not isinstance(it, dict):
            continue
        key = _normalize_header_key(it.get('header'))
        if remark_idx is None and key == remark_key:
            remark_idx = idx
        if unseen_idx is None and key in unseen_keys:
            unseen_idx = idx

    insert_at = (unseen_idx + 1) if unseen_idx is not None else (remark_idx if remark_idx is not None else len(preserved))
    if remark_idx is not None:
        insert_at = min(insert_at, remark_idx)

    def _picked_or_default(key, header_text):
        src = picked.get(key)
        if isinstance(src, dict):
            out = dict(src)
            out['header'] = header_text
            return out
        return {'header': header_text, 'value': 0}

    inserts = [
        _picked_or_default(hub_key, HUB_STATION_APPORTION_FEE_HEADER),
        _picked_or_default(outline_key, OUTLINE_APPORTION_FEE_HEADER),
        _picked_or_default(resource_key, RESOURCE_FEE_HEADER),
    ]

    out = list(preserved)
    out[insert_at:insert_at] = inserts
    return out


def _find_cost_end_column(workbook, ws, start_col):
    remark_col = _find_header_column(workbook, ws, [REMARK_HEADER, '备注列'])
    if isinstance(remark_col, int) and remark_col >= start_col:
        return remark_col
    last_non_empty = None
    for col in range(start_col, ws.max_column + 1):
        header = _normalize_header(_resolve_cell_value(workbook, ws, 1, col))
        if header:
            last_non_empty = col
    return last_non_empty or ws.max_column


def _has_meaningful_cell_value(value):
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    return True


def extract_template_projects(workbook):
    global _MERGED_MASTER_CACHE
    _MERGED_MASTER_CACHE = {}
    if '收益测算表' not in workbook.sheetnames:
        raise ValueError('Excel缺少“收益测算表”分页')
    if '成本汇总表' not in workbook.sheetnames:
        raise ValueError('Excel缺少“成本汇总表”分页')

    income_ws = workbook['收益测算表']
    cost_ws = workbook['成本汇总表']

    income_project_col = _find_header_column(workbook, income_ws, ['项目名称', '项目名'])
    if not income_project_col:
        raise ValueError('“收益测算表”第0行未找到“项目名称”表头')

    cost_project_col = _find_header_column(workbook, cost_ws, ['项目名称', '项目名'])
    if not cost_project_col:
        raise ValueError('“成本汇总表”第0行未找到“项目名称”表头')

    cost_start_col = 11
    cost_end_col = _find_cost_end_column(workbook, cost_ws, cost_start_col)

    cost_rows_by_project = {}
    for row_idx in range(2, cost_ws.max_row + 1):
        project_name = _resolve_cell_value(workbook, cost_ws, row_idx, cost_project_col)
        if project_name is None:
            continue
        name_text = str(project_name).strip()
        if name_text:
            cost_rows_by_project[name_text] = row_idx

    projects = []
    income_data_start = _find_first_data_row(workbook, income_ws, income_project_col)
    if not income_data_start:
        return []
    header_rows = max(1, income_data_start - 1)
    profit_group_start_col = _find_price_group_start_column(workbook, income_ws)
    overview_end_col = 13
    if isinstance(profit_group_start_col, int) and profit_group_start_col > 2:
        overview_end_col = profit_group_start_col - 1

    for row_idx in range(income_data_start, income_ws.max_row + 1):
        project_name = _resolve_cell_value(workbook, income_ws, row_idx, income_project_col)
        if project_name is None:
            continue
        name_text = str(project_name).strip()
        if not name_text:
            continue

        overview_items = _build_items(workbook, income_ws, row_idx, 2, overview_end_col)

        income_max_col = income_ws.max_column
        profit_price_col = _find_header_column(workbook, income_ws, PROFIT_PRICE_HEADER_ALIASES)
        if isinstance(profit_group_start_col, int) and profit_group_start_col >= 1:
            group_size = 11
            leaf_headers = _compose_multirow_headers(
                workbook, income_ws, range(2, header_rows + 1),
                profit_group_start_col, min(income_max_col, profit_group_start_col + group_size - 1)
            )
            if len(leaf_headers) < group_size:
                leaf_headers.extend([f'列{profit_group_start_col + i}' for i in range(len(leaf_headers), group_size)])
            profit_headers = ['电价(元/kWh)'] + leaf_headers[:group_size]

            profit_rows = []
            start_col = profit_group_start_col
            while start_col <= income_max_col:
                title = _resolve_cell_value(workbook, income_ws, 1, start_col)
                price_value = _parse_price_from_group_title(title)
                if price_value is None:
                    break
                values = []
                for i in range(group_size):
                    col = start_col + i
                    if col <= income_max_col:
                        values.append(_resolve_cell_value(workbook, income_ws, row_idx, col))
                    else:
                        values.append(None)
                if not any(_has_meaningful_cell_value(v) for v in values):
                    break
                profit_rows.append([price_value] + values)
                start_col += group_size
        elif not isinstance(profit_price_col, int):
            profit_headers = [item['header'] for item in _build_items(workbook, income_ws, 1, 14, 24)]
            profit_row_1 = [_resolve_cell_value(workbook, income_ws, row_idx, col) for col in range(14, 25)]
            profit_row_2 = [_resolve_cell_value(workbook, income_ws, row_idx, col) for col in range(25, 36)]
            profit_rows = [profit_row_1, profit_row_2]
        else:
            group_size = 11
            price_key = _normalize_header_key(PROFIT_PRICE_HEADER_ALIASES[0])
            profit_headers = []
            for i in range(group_size):
                col = profit_price_col + i
                if col <= income_max_col:
                    profit_headers.append(_normalize_header(_resolve_cell_value(workbook, income_ws, 1, col)) or f'列{col}')
                else:
                    profit_headers.append(f'列{col}')

            profit_rows = []
            start_col = profit_price_col
            while start_col <= income_max_col:
                header_key = _normalize_header_key(_resolve_cell_value(workbook, income_ws, 1, start_col))
                if header_key != price_key:
                    break
                price_value = _resolve_cell_value(workbook, income_ws, row_idx, start_col)
                if not _has_meaningful_cell_value(price_value):
                    break
                row = []
                for i in range(group_size):
                    col = start_col + i
                    if col <= income_max_col:
                        row.append(_resolve_cell_value(workbook, income_ws, row_idx, col))
                    else:
                        row.append(None)
                profit_rows.append(row)
                start_col += group_size

        cost_row = cost_rows_by_project.get(name_text)
        if cost_row:
            cost_items = _build_items(workbook, cost_ws, cost_row, cost_start_col, cost_end_col, header_transform=_canonicalize_cost_header)
        else:
            cost_items = [{
                'header': _canonicalize_cost_header(_resolve_cell_value(workbook, cost_ws, 1, col)) or f'列{col}',
                'value': None
            } for col in range(cost_start_col, cost_end_col + 1)]
        cost_items = _normalize_cost_details_items(cost_items)

        projects.append({
            'name': name_text,
            'overview': overview_items,
            'profit_headers': profit_headers,
            'profit_rows': profit_rows,
            'cost': cost_items
        })
    return projects


def extract_template_v2_entries(workbook):
    global _MERGED_MASTER_CACHE
    _MERGED_MASTER_CACHE = {}
    if '收益测算表' not in workbook.sheetnames:
        raise ValueError('Excel缺少“收益测算表”分页')
    if '成本汇总表' not in workbook.sheetnames:
        raise ValueError('Excel缺少“成本汇总表”分页')

    income_ws = workbook['收益测算表']
    cost_ws = workbook['成本汇总表']

    income_project_col = _find_header_column(workbook, income_ws, PROJECT_NAME_HEADER_ALIASES)
    if not income_project_col:
        return None
    cost_project_col = _find_header_column(workbook, cost_ws, PROJECT_NAME_HEADER_ALIASES)
    if not cost_project_col:
        return None

    cost_invest_col = _find_header_column(workbook, cost_ws, INVESTMENT_HEADER_ALIASES)
    income_invest_col = _find_header_column(workbook, income_ws, INVESTMENT_HEADER_ALIASES)
    income_rate_col = _find_header_column(workbook, income_ws, LIMIT_RATE_HEADER_ALIASES)
    if not (cost_invest_col and income_invest_col and income_rate_col):
        return None

    cost_start_col = 11
    cost_end_col = _find_cost_end_column(workbook, cost_ws, cost_start_col)

    cost_entries = []
    for row_idx in range(2, cost_ws.max_row + 1):
        project_name = _resolve_cell_value(workbook, cost_ws, row_idx, cost_project_col)
        if project_name is None:
            continue
        name_text = str(project_name).strip()
        if not name_text:
            continue

        invest_value = _resolve_cell_value(workbook, cost_ws, row_idx, cost_invest_col)
        invest_key = _investment_key(invest_value)
        if invest_key is None:
            continue

        cost_items = _build_items(
            workbook, cost_ws, row_idx, cost_start_col, cost_end_col,
            header_transform=_canonicalize_cost_header
        )
        cost_items = _normalize_cost_details_items(cost_items)

        cost_entries.append({
            'row': row_idx,
            'raw_name': name_text,
            'canonical_key': _canonical_project_key(name_text),
            'official_name': re.sub(r'\s+', '', _strip_parenthetical(name_text)),
            'investment_key': invest_key,
            'investment_value': invest_value,
            'cost_items': cost_items,
        })

    income_entries = []
    income_data_start = _find_first_data_row(workbook, income_ws, income_project_col)
    if not income_data_start:
        return {'cost_entries': cost_entries, 'income_entries': []}
    header_rows = max(1, income_data_start - 1)
    profit_group_start_col = _find_price_group_start_column(workbook, income_ws)
    overview_end_col = 13
    if isinstance(profit_group_start_col, int) and profit_group_start_col > 2:
        overview_end_col = profit_group_start_col - 1

    income_max_col = income_ws.max_column
    profit_price_col = _find_header_column(workbook, income_ws, PROFIT_PRICE_HEADER_ALIASES)

    for row_idx in range(income_data_start, income_ws.max_row + 1):
        project_name = _resolve_cell_value(workbook, income_ws, row_idx, income_project_col)
        if project_name is None:
            continue
        name_text = str(project_name).strip()
        if not name_text:
            continue

        invest_value = _resolve_cell_value(workbook, income_ws, row_idx, income_invest_col)
        invest_key = _investment_key(invest_value)
        if invest_key is None:
            continue

        rate_value = _resolve_cell_value(workbook, income_ws, row_idx, income_rate_col)
        rate_text = re.sub(r'\s+', '', _normalize_header(rate_value))

        overview_items = _build_items(workbook, income_ws, row_idx, 2, overview_end_col)

        if isinstance(profit_group_start_col, int) and profit_group_start_col >= 1:
            group_size = 11
            leaf_headers = _compose_multirow_headers(
                workbook, income_ws, range(2, header_rows + 1),
                profit_group_start_col, min(income_max_col, profit_group_start_col + group_size - 1)
            )
            if len(leaf_headers) < group_size:
                leaf_headers.extend([f'列{profit_group_start_col + i}' for i in range(len(leaf_headers), group_size)])
            profit_headers = ['电价(元/kWh)'] + leaf_headers[:group_size]

            profit_rows = []
            start_col = profit_group_start_col
            while start_col <= income_max_col:
                title = _resolve_cell_value(workbook, income_ws, 1, start_col)
                price_value = _parse_price_from_group_title(title)
                if price_value is None:
                    break
                values = []
                for i in range(group_size):
                    col = start_col + i
                    if col <= income_max_col:
                        values.append(_resolve_cell_value(workbook, income_ws, row_idx, col))
                    else:
                        values.append(None)
                if not any(_has_meaningful_cell_value(v) for v in values):
                    break
                profit_rows.append([price_value] + values)
                start_col += group_size
        elif not isinstance(profit_price_col, int):
            profit_headers = [item['header'] for item in _build_items(workbook, income_ws, 1, 14, 24)]
            profit_row_1 = [_resolve_cell_value(workbook, income_ws, row_idx, col) for col in range(14, 25)]
            profit_row_2 = [_resolve_cell_value(workbook, income_ws, row_idx, col) for col in range(25, 36)]
            profit_rows = [profit_row_1, profit_row_2]
        else:
            group_size = 11
            price_key = _normalize_header_key(PROFIT_PRICE_HEADER_ALIASES[0])
            profit_headers = []
            for i in range(group_size):
                col = profit_price_col + i
                if col <= income_max_col:
                    profit_headers.append(_normalize_header(_resolve_cell_value(workbook, income_ws, 1, col)) or f'列{col}')
                else:
                    profit_headers.append(f'列{col}')

            profit_rows = []
            start_col = profit_price_col
            while start_col <= income_max_col:
                header_key = _normalize_header_key(_resolve_cell_value(workbook, income_ws, 1, start_col))
                if header_key != price_key:
                    break
                price_value = _resolve_cell_value(workbook, income_ws, row_idx, start_col)
                if not _has_meaningful_cell_value(price_value):
                    break
                row = []
                for i in range(group_size):
                    col = start_col + i
                    if col <= income_max_col:
                        row.append(_resolve_cell_value(workbook, income_ws, row_idx, col))
                    else:
                        row.append(None)
                profit_rows.append(row)
                start_col += group_size

        income_entries.append({
            'row': row_idx,
            'raw_name': name_text,
            'canonical_key': _canonical_project_key(name_text),
            'investment_key': invest_key,
            'investment_value': invest_value,
            'limit_rate': rate_text,
            'overview_items': overview_items,
            'profit_headers': profit_headers,
            'profit_rows': profit_rows,
        })

    return {'cost_entries': cost_entries, 'income_entries': income_entries}


def _rewrite_home_metrics_project_name(items, project_name):
    rows = items if isinstance(items, list) else []
    out = []
    name_keys = {_normalize_header_key(h) for h in PROJECT_NAME_HEADER_ALIASES}
    for it in rows:
        if isinstance(it, dict):
            h = it.get('header')
            if _normalize_header_key(h) in name_keys:
                copy = dict(it)
                copy['value'] = project_name
                out.append(copy)
                continue
        out.append(it)
    return out

@import_bp.route('/excel', methods=['POST'])
@jwt_required()
def import_excel():
    role = get_jwt().get('role', 'member')
    if role == 'viewer':
        return jsonify({'error': '无权限'}), 403
    if 'file' not in request.files:
        return jsonify({'error': '请上传文件'}), 400
    
    file = request.files['file']
    if not file.filename.endswith('.xlsx'):
        return jsonify({'error': '请上传xlsx格式文件'}), 400
    
    wb = load_workbook(file, data_only=True)
    results = []
    errors = []
    created_projects = []
    versioned_projects = []
    skipped_projects = []
    affected_regions = set()

    user_id = int(get_jwt_identity())
    try:
        v2_entries = extract_template_v2_entries(wb)
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    if v2_entries and v2_entries.get('cost_entries'):
        cost_entries = v2_entries.get('cost_entries') or []
        income_entries = v2_entries.get('income_entries') or []

        canonical_keys = [ce.get('canonical_key') for ce in cost_entries if ce.get('canonical_key')]
        official_name_by_key = {}
        for ce in cost_entries:
            k = ce.get('canonical_key')
            name = ce.get('official_name') or ce.get('raw_name') or ''
            if not k:
                continue
            if not official_name_by_key.get(k) or len(name) > len(official_name_by_key[k]):
                official_name_by_key[k] = name

        income_by_key_inv = {}
        for ie in income_entries:
            mk = _best_match_canonical_key(ie.get('canonical_key'), official_name_by_key.keys())
            if not mk:
                continue
            key = (mk, ie.get('investment_key'))
            income_by_key_inv.setdefault(key, []).append(ie)

        existing_by_key = {}
        for p in Project.query.all():
            k = _canonical_project_key(p.name)
            if not k:
                continue
            prev = existing_by_key.get(k)
            if prev is None or len(str(p.name or '')) > len(str(prev.name or '')):
                existing_by_key[k] = p

        project_cache = {}
        for ce in cost_entries:
            mk = _best_match_canonical_key(ce.get('canonical_key'), official_name_by_key.keys()) or ce.get('canonical_key')
            if not mk:
                continue
            if mk not in project_cache:
                official_name = official_name_by_key.get(mk) or ce.get('official_name') or ce.get('raw_name') or ''
                existing_project = existing_by_key.get(mk)
                created_now = False
                if existing_project:
                    if official_name and len(official_name) > len(str(existing_project.name or '')):
                        existing_project.name = official_name
                    project = existing_project
                else:
                    project = Project(name=official_name, description='', created_by=user_id, current_version=0)
                    db.session.add(project)
                    db.session.flush()
                    permission = ProjectPermission(project_id=project.id, user_id=user_id, permission='edit')
                    db.session.add(permission)
                    created_now = True

                history_versions = ProjectVersion.query.filter_by(project_id=project.id).all()
                max_version = 0
                fp_map = {}
                for history in history_versions:
                    if history.version and history.version > max_version:
                        max_version = history.version
                    if history.data is None:
                        continue
                    fp_map[_fingerprint_data(history.data)] = history.version

                next_version_base = max(max_version, project.current_version or 0)
                project_cache[mk] = {
                    'project': project,
                    'created_now': created_now,
                    'created_reported': False,
                    'next_version_base': next_version_base,
                    'fp_map': fp_map,
                }

            cache = project_cache[mk]
            project = cache['project']
            inv_key = ce.get('investment_key')
            matched_incomes = sorted(income_by_key_inv.get((mk, inv_key), []), key=lambda x: x.get('row') or 0)
            if not matched_incomes:
                errors.append(f'未找到收益测算表匹配项：{project.name}(建设投资{inv_key})')
                continue

            for ie in matched_incomes:
                home_metrics = _rewrite_home_metrics_project_name(ie.get('overview_items'), project.name)
                version_data = {
                    'template_source': '收益测算表+成本汇总表',
                    'home_metrics': home_metrics,
                    'profit_details': {
                        'headers': ie.get('profit_headers'),
                        'rows': ie.get('profit_rows'),
                    },
                    'cost_details': ce.get('cost_items'),
                }

                location_raw = get_project_location_raw_from_home_metrics(home_metrics)
                geo = classify_geo_location(location_raw)
                level1 = str(geo.get('level1') or '').strip()
                level2 = str(geo.get('level2') or '').strip()
                if level1 and level2:
                    affected_regions.add((level1, level2))

                incoming_fp = _fingerprint_data(version_data)
                matched_version = cache['fp_map'].get(incoming_fp)
                if matched_version is not None:
                    results.append({
                        'name': project.name,
                        'action': '跳过(完全一致)',
                        'version': matched_version,
                        'investment': inv_key,
                        'limit_rate': ie.get('limit_rate'),
                    })
                    skipped_projects.append(f'{project.name}(v{matched_version})')
                    continue

                cache['next_version_base'] += 1
                new_version_number = cache['next_version_base']
                project.current_version = new_version_number
                version = ProjectVersion(
                    project_id=project.id,
                    version=new_version_number,
                    data=version_data,
                    created_by=user_id
                )
                db.session.add(version)
                cache['fp_map'][incoming_fp] = new_version_number

                if cache['created_now'] and not cache['created_reported']:
                    action = '新建项目'
                    cache['created_reported'] = True
                    created_projects.append(f'{project.name}(v{new_version_number})')
                else:
                    action = '新增版本'
                    versioned_projects.append(f'{project.name}(v{new_version_number})')

                results.append({
                    'name': project.name,
                    'action': action,
                    'version': new_version_number,
                    'investment': inv_key,
                    'limit_rate': ie.get('limit_rate'),
                })
    else:
        try:
            projects = extract_template_projects(wb)
        except ValueError as exc:
            return jsonify({'error': str(exc)}), 400

        processed_projects = set()

        for project_data in projects:
            project_name = project_data['name']
            if project_name in processed_projects:
                continue
            processed_projects.add(project_name)

            existing_project = Project.query.filter_by(name=project_name).first()

            version_data = {
                'template_source': '收益测算表+成本汇总表',
                'home_metrics': project_data['overview'],
                'profit_details': {
                    'headers': project_data['profit_headers'],
                    'rows': project_data['profit_rows']
                },
                'cost_details': project_data['cost']
            }
            location_raw = get_project_location_raw_from_home_metrics(project_data.get('overview'))
            geo = classify_geo_location(location_raw)
            level1 = str(geo.get('level1') or '').strip()
            level2 = str(geo.get('level2') or '').strip()
            if level1 and level2:
                affected_regions.add((level1, level2))

            if existing_project:
                incoming_fp = _fingerprint_data(version_data)
                history_versions = ProjectVersion.query.filter_by(project_id=existing_project.id).all()
                matched_version = None
                max_version = 0
                for history in history_versions:
                    if history.version and history.version > max_version:
                        max_version = history.version
                    if history.data is None:
                        continue
                    if _fingerprint_data(history.data) == incoming_fp:
                        matched_version = history.version
                        break

                if matched_version is not None:
                    results.append({
                        'name': project_name, 'action': '跳过(完全一致)',
                        'version': matched_version
                    })
                    skipped_projects.append(f'{project_name}(v{matched_version})')
                    continue

                next_version_base = max(max_version, existing_project.current_version or 0)
                new_version_number = next_version_base + 1
                existing_project.current_version = new_version_number
                version = ProjectVersion(
                    project_id=existing_project.id,
                    version=new_version_number,
                    data=version_data,
                    created_by=user_id
                )
                db.session.add(version)
                results.append({
                    'name': project_name, 'action': '新增版本',
                    'version': new_version_number
                })
                versioned_projects.append(f'{project_name}(v{new_version_number})')
            else:
                project = Project(
                    name=project_name,
                    description='',
                    created_by=user_id
                )
                db.session.add(project)
                db.session.flush()

                version = ProjectVersion(
                    project_id=project.id,
                    version=1,
                    data=version_data,
                    created_by=user_id
                )
                db.session.add(version)

                permission = ProjectPermission(
                    project_id=project.id,
                    user_id=user_id,
                    permission='edit'
                )
                db.session.add(permission)

                results.append({
                    'name': project_name, 'action': '新建项目',
                    'version': 1
                })
                created_projects.append(f'{project_name}(v1)')
    
    db.session.commit()
    if affected_regions:
        try:
            rebuild_region_cost_kw_averages(
                grouping_scheme='geo',
                target_regions=[{'level1': l1, 'level2': l2} for (l1, l2) in sorted(affected_regions)]
            )
        except Exception:
            pass

    summary = {
        'total': len(results),
        'created': len(created_projects),
        'versioned': len(versioned_projects),
        'skipped_identical': len(skipped_projects)
    }
    notice_parts = []
    if skipped_projects:
        notice_parts.append('完全一致(已跳过)：' + '、'.join(skipped_projects))
    if versioned_projects:
        notice_parts.append('版本更新(已入库)：' + '、'.join(versioned_projects))
    if created_projects:
        notice_parts.append('新建项目：' + '、'.join(created_projects))
    notice_text = '；'.join(notice_parts) if notice_parts else '导入完成'
    
    return jsonify({
        'message': f'导入完成：新建{summary["created"]}，新增版本{summary["versioned"]}，跳过{summary["skipped_identical"]}',
        'summary': summary,
        'noticeText': notice_text,
        'results': results,
        'errors': errors
    })

@import_bp.route('/preview', methods=['POST'])
@jwt_required()
def preview_excel():
    role = get_jwt().get('role', 'member')
    if role == 'viewer':
        return jsonify({'error': '无权限'}), 403
    if 'file' not in request.files:
        return jsonify({'error': '请上传文件'}), 400
    
    file = request.files['file']
    wb = load_workbook(file, data_only=True)

    try:
        v2_entries = extract_template_v2_entries(wb)
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    if v2_entries and v2_entries.get('cost_entries'):
        cost_entries = v2_entries.get('cost_entries') or []
        income_entries = v2_entries.get('income_entries') or []
        official_name_by_key = {}
        for ce in cost_entries:
            k = ce.get('canonical_key')
            name = ce.get('official_name') or ce.get('raw_name') or ''
            if not k:
                continue
            if not official_name_by_key.get(k) or len(name) > len(official_name_by_key[k]):
                official_name_by_key[k] = name

        income_by_key_inv = {}
        for ie in income_entries:
            mk = _best_match_canonical_key(ie.get('canonical_key'), official_name_by_key.keys())
            if not mk:
                continue
            income_by_key_inv.setdefault((mk, ie.get('investment_key')), []).append(ie)

        headers = ['项目名称', '建设投资（万元）', '匹配收益条数', '限电率摘要']
        data = []
        for ce in cost_entries[:10]:
            mk = _best_match_canonical_key(ce.get('canonical_key'), official_name_by_key.keys()) or ce.get('canonical_key')
            name = official_name_by_key.get(mk) or ce.get('official_name') or ce.get('raw_name')
            inv_key = ce.get('investment_key')
            matches = sorted(income_by_key_inv.get((mk, inv_key), []), key=lambda x: x.get('row') or 0)
            rates = []
            for m in matches:
                r = str(m.get('limit_rate') or '').strip()
                if r and r not in rates:
                    rates.append(r)
            data.append({
                '项目名称': name,
                '建设投资（万元）': inv_key,
                '匹配收益条数': len(matches),
                '限电率摘要': '、'.join(rates),
            })
        return jsonify({'headers': headers, 'data': data})

    try:
        projects = extract_template_projects(wb)
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    headers = ['项目名称']
    if projects:
        headers.extend([item['header'] for item in projects[0]['overview']])

    data = []
    for project in projects[:10]:
        row = {'项目名称': project['name']}
        for item in project['overview']:
            row[item['header']] = item['value']
        data.append(row)

    return jsonify({'headers': headers, 'data': data})
