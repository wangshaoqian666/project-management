import re
from datetime import datetime
from pathlib import Path

from openpyxl import load_workbook


INVALID_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|]+')
DIRECT_SHEET_REF = re.compile(r"^=(?:'([^']+)'|([^'!]+))!([$A-Z0-9]+)$")


def safe_filename(text):
    if not isinstance(text, str):
        text = str(text or '')
    cleaned = INVALID_FILENAME_CHARS.sub('_', text).strip()
    return cleaned or 'export'


def format_uploaded_at(value):
    if not value:
        return '-'
    if isinstance(value, datetime):
        return value.strftime('%Y-%m-%d %H:%M')
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return '-'
        try:
            parsed = datetime.fromisoformat(text.replace('Z', '+00:00'))
            return parsed.strftime('%Y-%m-%d %H:%M')
        except ValueError:
            return text
    return str(value)


def _parse_items_map(items):
    if not isinstance(items, list):
        return {}
    out = {}
    for m in items:
        if not isinstance(m, dict):
            continue
        h = m.get('header')
        if isinstance(h, str) and h:
            out[h] = m.get('value')
    return out


def _profit_payload(data):
    if not isinstance(data, dict):
        return {'headers': [], 'rows': []}
    pd = data.get('profit_details')
    if not isinstance(pd, dict):
        return {'headers': [], 'rows': []}
    headers = pd.get('headers')
    rows = pd.get('rows')
    if not isinstance(headers, list):
        headers = []
    if not isinstance(rows, list):
        rows = []
    return {'headers': headers, 'rows': rows}


def default_template_path():
    repo_root = Path(__file__).resolve().parents[3]
    preferred = repo_root / 'module' / '导出模板.xlsx'
    if preferred.exists():
        return preferred
    legacy_module = repo_root / 'module' / '导出模板.xlsx'
    if legacy_module.exists():
        return legacy_module
    return repo_root / '1、湖南资源摸排成本估算（自动化V2）.xlsx'


def _normalize_header(value):
    if value is None:
        return ''
    return str(value).strip()


def _find_header_column(ws, header_name):
    for col in range(1, ws.max_column + 1):
        if _normalize_header(ws.cell(row=1, column=col).value) == header_name:
            return col
    return None


def _build_header_map(ws, start_col, end_col):
    mapping = {}
    for col in range(start_col, end_col + 1):
        header = _normalize_header(ws.cell(row=1, column=col).value)
        if header:
            mapping[header] = col
    return mapping


def _clear_row_range(ws, row_index, start_col, end_col):
    for col in range(start_col, end_col + 1):
        ws.cell(row=row_index, column=col).value = None


def _resolve_direct_ref(workbook, value):
    if not isinstance(value, str):
        return value
    match = DIRECT_SHEET_REF.match(value.strip())
    if not match:
        return value
    sheet_name = (match.group(1) or match.group(2) or '').strip()
    cell_ref = (match.group(3) or '').replace('$', '')
    if not sheet_name or not cell_ref or sheet_name not in workbook.sheetnames:
        return value
    return workbook[sheet_name][cell_ref].value


def _freeze_header_row(workbook, ws):
    for col in range(1, ws.max_column + 1):
        cell = ws.cell(row=1, column=col)
        cell.value = _resolve_direct_ref(workbook, cell.value)


def _clear_template_rows(ws):
    for row in range(2, ws.max_row + 1):
        for col in range(1, ws.max_column + 1):
            ws.cell(row=row, column=col).value = None


def _fill_income_sheet(ws, project_name, version_data, selection):
    row_index = 2

    data = version_data.get('data') if isinstance(version_data, dict) else {}
    data = data if isinstance(data, dict) else {}

    home_keys = selection.get('home_keys') if isinstance(selection.get('home_keys'), list) else []
    profit_enabled = bool(selection.get('profit_enabled'))

    _clear_row_range(ws, row_index, 1, 13)
    _clear_row_range(ws, row_index, 14, 35)
    project_col = _find_header_column(ws, '项目名称') or 1
    ws.cell(row=row_index, column=project_col).value = project_name

    if home_keys:
        header_to_col = _build_header_map(ws, 2, 13)
        values = _parse_items_map(data.get('home_metrics'))
        for key in home_keys:
            if not isinstance(key, str) or not key:
                continue
            col = header_to_col.get(key)
            if not col:
                continue
            ws.cell(row=row_index, column=col).value = values.get(key)

    if profit_enabled:
        pd = _profit_payload(data)
        profit_headers = pd.get('headers') if isinstance(pd.get('headers'), list) else []
        rows = pd.get('rows') if isinstance(pd.get('rows'), list) else []
        row1 = rows[0] if len(rows) > 0 and isinstance(rows[0], list) else []
        row2 = rows[1] if len(rows) > 1 and isinstance(rows[1], list) else []

        header_to_col = _build_header_map(ws, 14, 24)
        for i, h in enumerate(profit_headers):
            if not isinstance(h, str) or not h:
                continue
            col = header_to_col.get(h) or (14 + i)
            if 14 <= col <= 24:
                ws.cell(row=row_index, column=col).value = row1[i] if i < len(row1) else None
        for i in range(0, 11):
            ws.cell(row=row_index, column=25 + i).value = row2[i] if i < len(row2) else None


def _fill_cost_sheet(ws, project_name, version_data, selection):
    row_index = 2

    data = version_data.get('data') if isinstance(version_data, dict) else {}
    data = data if isinstance(data, dict) else {}

    cost_keys = selection.get('cost_keys') if isinstance(selection.get('cost_keys'), list) else []
    _clear_row_range(ws, row_index, 1, 41)
    project_col = _find_header_column(ws, '项目名称') or 1
    ws.cell(row=row_index, column=project_col).value = project_name

    header_to_col = _build_header_map(ws, 11, 41)
    values = _parse_items_map(data.get('cost_details'))
    for key in cost_keys:
        if not isinstance(key, str) or not key:
            continue
        col = header_to_col.get(key)
        if not col:
            continue
        ws.cell(row=row_index, column=col).value = values.get(key)


def build_project_export_workbook(project_name, versions_by_no, selection, template_path=None):
    template_file = Path(template_path) if template_path else default_template_path()
    wb = load_workbook(template_file)

    keep = {'收益测算表', '成本汇总表'}
    for name in list(wb.sheetnames):
        if name not in keep:
            wb.remove(wb[name])

    if '收益测算表' not in wb.sheetnames or '成本汇总表' not in wb.sheetnames:
        raise ValueError('导出模板缺少“收益测算表/成本汇总表”分页')

    home_sel = selection.get('home_metrics') if isinstance(selection.get('home_metrics'), dict) else {}
    profit_sel = selection.get('profit_details') if isinstance(selection.get('profit_details'), dict) else {}
    cost_sel = selection.get('cost_details') if isinstance(selection.get('cost_details'), dict) else {}

    home_versions = home_sel.get('versions') if isinstance(home_sel.get('versions'), list) else []
    home_keys = home_sel.get('keys') if isinstance(home_sel.get('keys'), list) else []
    profit_versions = profit_sel.get('versions') if isinstance(profit_sel.get('versions'), list) else []
    cost_versions = cost_sel.get('versions') if isinstance(cost_sel.get('versions'), list) else []
    cost_keys = cost_sel.get('keys') if isinstance(cost_sel.get('keys'), list) else []

    income_versions = sorted(set(home_versions + profit_versions), reverse=True)
    cost_versions_sorted = sorted(set(cost_versions), reverse=True)

    selected_versions = sorted(set(income_versions + cost_versions_sorted))
    base_version = max(selected_versions) if selected_versions else None

    income_tpl = wb['收益测算表']
    cost_tpl = wb['成本汇总表']
    _freeze_header_row(wb, income_tpl)
    _freeze_header_row(wb, cost_tpl)
    _clear_template_rows(income_tpl)
    _clear_template_rows(cost_tpl)

    def sheet_name(base, version):
        if base_version is not None and version == base_version:
            return base
        return f'{base}(V{version})'

    if not income_versions:
        wb.remove(income_tpl)
    else:
        for v in income_versions:
            if v == base_version:
                ws = income_tpl
                ws.title = '收益测算表'
            else:
                ws = wb.copy_worksheet(income_tpl)
            ws.title = sheet_name('收益测算表', v)
            _fill_income_sheet(
                ws,
                project_name,
                versions_by_no.get(v) or {},
                {
                    'home_keys': home_keys if v in home_versions else [],
                    'profit_enabled': v in profit_versions
                }
            )

    if not cost_versions_sorted:
        wb.remove(cost_tpl)
    else:
        for v in cost_versions_sorted:
            if v == base_version:
                ws = cost_tpl
                ws.title = '成本汇总表'
            else:
                ws = wb.copy_worksheet(cost_tpl)
            ws.title = sheet_name('成本汇总表', v)
            _fill_cost_sheet(
                ws,
                project_name,
                versions_by_no.get(v) or {},
                {'cost_keys': cost_keys}
            )

    return wb
