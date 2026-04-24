import io
import re
from datetime import datetime

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_jwt_extended import jwt_required
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, Side
from openpyxl.utils import get_column_letter


compare_export_excel_bp = Blueprint('compare_export_excel', __name__, url_prefix='/api/compare')

INVALID_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|]+')

MAX_COLS = 2000
MAX_ROWS = 5000
MAX_CELLS = 300000


def safe_filename(text):
    if not isinstance(text, str):
        text = str(text or '')
    cleaned = INVALID_FILENAME_CHARS.sub('_', text).strip()
    return cleaned or 'export'


def _as_int(value, default=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _validate_blocks(blocks):
    if not isinstance(blocks, list) or not blocks:
        return False, 'blocks 不能为空'
    total_cells = 0
    for b in blocks:
        if not isinstance(b, dict):
            return False, 'block 格式错误'
        col_count = _as_int(b.get('colCount'), 0)
        if col_count <= 0 or col_count > MAX_COLS:
            return False, 'colCount 非法'
        rows = b.get('rows')
        if not isinstance(rows, list):
            return False, 'rows 格式错误'
        if len(rows) > MAX_ROWS:
            return False, 'rows 过多'
        for r in rows:
            if not isinstance(r, list):
                return False, 'rows 格式错误'
            total_cells += col_count
            if total_cells > MAX_CELLS:
                return False, '导出数据过大'

        merges = b.get('merges') or []
        if merges and not isinstance(merges, list):
            return False, 'merges 格式错误'
        for m in merges:
            if not isinstance(m, dict):
                return False, 'merge 格式错误'
            r1 = _as_int(m.get('r1'), 0)
            c1 = _as_int(m.get('c1'), 0)
            r2 = _as_int(m.get('r2'), 0)
            c2 = _as_int(m.get('c2'), 0)
            if min(r1, c1, r2, c2) <= 0:
                return False, 'merge 坐标非法'
            if r1 > r2 or c1 > c2:
                return False, 'merge 坐标非法'
            if c2 > col_count:
                return False, 'merge 超出列范围'
            if r2 > len(rows):
                return False, 'merge 超出行范围'
    return True, None


def _set_column_widths(ws, widths):
    if not isinstance(widths, list):
        return
    for i, w in enumerate(widths, start=1):
        try:
            val = float(w)
        except (TypeError, ValueError):
            continue
        if val <= 0:
            continue
        width = max(6.0, min(60.0, val / 7.0))
        ws.column_dimensions[get_column_letter(i)].width = width


def _render_blocks(ws, blocks):
    align = Alignment(horizontal='center', vertical='center', wrap_text=True)
    side = Side(style='thin', color='999999')
    border = Border(left=side, right=side, top=side, bottom=side)
    head_font = Font(bold=True)

    cur_row = 1
    for b in blocks:
        gap = _as_int(b.get('startRowGap'), 0)
        if gap > 0:
            cur_row += gap

        col_count = _as_int(b.get('colCount'), 0)
        rows = b.get('rows') or []
        merges = b.get('merges') or []
        widths = b.get('colWidths')

        if widths:
            _set_column_widths(ws, widths)

        for r_idx, row in enumerate(rows, start=0):
            for c_idx in range(col_count):
                cell_obj = row[c_idx] if c_idx < len(row) else None
                val = None
                if isinstance(cell_obj, dict):
                    val = cell_obj.get('v')
                elif cell_obj is not None:
                    val = cell_obj

                cell = ws.cell(row=cur_row + r_idx, column=1 + c_idx)
                cell.value = val
                cell.alignment = align
                cell.border = border
                if r_idx < 2:
                    cell.font = head_font

        for m in merges:
            r1 = _as_int(m.get('r1'), 0)
            c1 = _as_int(m.get('c1'), 0)
            r2 = _as_int(m.get('r2'), 0)
            c2 = _as_int(m.get('c2'), 0)
            if r1 <= 0 or c1 <= 0 or r2 <= 0 or c2 <= 0:
                continue
            if r1 == r2 and c1 == c2:
                continue
            ws.merge_cells(
                start_row=cur_row + (r1 - 1),
                start_column=c1,
                end_row=cur_row + (r2 - 1),
                end_column=c2
            )

        cur_row += len(rows)


@compare_export_excel_bp.route('/export-table-xlsx', methods=['POST'])
@jwt_required()
def export_compare_table_xlsx():
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return jsonify({'error': '请求体格式错误'}), 400

    blocks = payload.get('blocks')
    ok, err = _validate_blocks(blocks)
    if not ok:
        return jsonify({'error': err or '参数错误'}), 400
    try:
        wb = Workbook()
        ws = wb.active
        sheet_name = payload.get('sheetName') if isinstance(payload.get('sheetName'), str) else ''
        sheet_name = sheet_name.strip() if sheet_name else ''
        ws.title = sheet_name[:31] if sheet_name else '对比分析导出'

        _render_blocks(ws, blocks)

        stream = io.BytesIO()
        wb.save(stream)
        stream.seek(0)

        export_time = datetime.now().strftime('%Y%m%d%H%M%S')
        filename = safe_filename(f'compare_table_{export_time}') + '.xlsx'
        return send_file(
            stream,
            as_attachment=True,
            download_name=filename,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
    except Exception as exc:
        current_app.logger.exception('compare export xlsx failed')
        msg = str(exc) if str(exc) else '导出失败'
        return jsonify({'error': msg}), 500
