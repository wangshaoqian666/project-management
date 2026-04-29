import io
from datetime import datetime
import re

from flask import Blueprint, request, jsonify, send_file, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from ..models import db, User, Project, ProjectVersion, ProjectPermission, Task
from sqlalchemy import func, and_, or_

from .project_export_excel import build_project_export_workbook, safe_filename

projects_bp = Blueprint('projects', __name__, url_prefix='/api/projects')

RESOURCE_FEE_HEADER = '资源费（万元）'
HUB_STATION_APPORTION_FEE_HEADER = '汇集站分摊费（万元）'
OUTLINE_APPORTION_FEE_HEADER = '外线分摊费（万元）'
REMARK_HEADER = '备注'


def _normalize_header_key(value):
    v = str(value or '').strip()
    v = re.sub(r'\s+', '', v)
    v = v.replace('（', '(').replace('）', ')')
    return v.lower()


def _normalize_cost_details_for_display(cost_details):
    rows = cost_details if isinstance(cost_details, list) else []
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


def has_permission(user_id, role, project_id, required_permission):
    if role in ['admin', 'pm']:
        return True
    perm = ProjectPermission.query.filter_by(
        project_id=project_id, user_id=user_id
    ).first()
    if not perm:
        return False
    if role in ['viewer', 'member']:
        now = datetime.now()
        if perm.valid_from and perm.valid_from > now:
            return False
        if perm.valid_until and perm.valid_until < now:
            return False
    if required_permission == 'edit' and perm.permission != 'edit':
        return False
    return True

@projects_bp.route('', methods=['GET'])
@jwt_required()
def get_projects():
    user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role', 'member')
    
    if role in ['admin', 'pm']:
        projects = Project.query.all()
    else:
        q = db.session.query(ProjectPermission.project_id).filter(ProjectPermission.user_id == user_id)
        if role in ['viewer', 'member']:
            now = datetime.now()
            q = q.filter(
                and_(
                    or_(ProjectPermission.valid_from.is_(None), ProjectPermission.valid_from <= now),
                    or_(ProjectPermission.valid_until.is_(None), ProjectPermission.valid_until >= now)
                )
            )
        project_ids = q.all()
        project_ids = [p[0] for p in project_ids]
        projects = Project.query.filter(Project.id.in_(project_ids)).all()

    latest_data_by_project_id = {}
    ids = [p.id for p in projects]
    if ids:
        subq = db.session.query(
            ProjectVersion.project_id,
            func.max(ProjectVersion.version).label('max_version')
        ).filter(ProjectVersion.project_id.in_(ids)).group_by(ProjectVersion.project_id).subquery()

        latest_versions = db.session.query(ProjectVersion).join(
            subq,
            and_(
                ProjectVersion.project_id == subq.c.project_id,
                ProjectVersion.version == subq.c.max_version
            )
        ).all()

        for v in latest_versions:
            latest_data_by_project_id[v.project_id] = v.data if isinstance(v.data, dict) else {}

    return jsonify([{
        'id': p.id, 'name': p.name, 'description': p.description,
        'current_version': p.current_version,
        'created_at': p.created_at.isoformat(),
        'home_metrics': latest_data_by_project_id.get(p.id, {}).get('home_metrics', [])
    } for p in projects])

@projects_bp.route('', methods=['POST'])
@jwt_required()
def create_project():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    if role == 'viewer':
        return jsonify({'error': '无权限'}), 403
    data = request.get_json()
    
    project = Project(
        name=data['name'],
        description=data.get('description'),
        created_by=user_id
    )
    db.session.add(project)
    db.session.flush()
    
    version = ProjectVersion(
        project_id=project.id,
        version=1,
        data=data.get('data', {}),
        created_by=user_id
    )
    db.session.add(version)
    
    permission = ProjectPermission(
        project_id=project.id,
        user_id=user_id,
        permission='edit'
    )
    db.session.add(permission)
    
    db.session.commit()
    
    return jsonify({'id': project.id, 'message': '项目创建成功'}), 201

@projects_bp.route('/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project(project_id):
    user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role', 'member')
    project = Project.query.get_or_404(project_id)
    
    if not has_permission(user_id, role, project_id, 'view'):
        return jsonify({'error': '无权限'}), 403
    
    versions = ProjectVersion.query.filter_by(project_id=project_id).order_by(ProjectVersion.version).all()
    latest_version = versions[-1] if versions else None
    latest_data = latest_version.data if latest_version and isinstance(latest_version.data, dict) else {}

    uploader_by_id = {}
    uploader_ids = sorted(set([v.created_by for v in versions if v.created_by]))
    if uploader_ids:
        users = User.query.filter(User.id.in_(uploader_ids)).all()
        uploader_by_id = {u.id: u.username for u in users}

    safe_latest_cost = _normalize_cost_details_for_display(latest_data.get('cost_details', []))
    version_payloads = []
    for v in versions:
        data = v.data if isinstance(v.data, dict) else {}
        fixed_cost = _normalize_cost_details_for_display(data.get('cost_details', []))
        fixed_data = dict(data)
        fixed_data['cost_details'] = fixed_cost
        version_payloads.append({
            'version': v.version,
            'data': fixed_data,
            'created_at': v.created_at.isoformat(),
            'created_by': v.created_by,
            'uploader': uploader_by_id.get(v.created_by)
        })

    return jsonify({
        'id': project.id, 'name': project.name, 'description': project.description,
        'current_version': project.current_version,
        'home_metrics': latest_data.get('home_metrics', []),
        'profit_details': latest_data.get('profit_details', {'headers': [], 'rows': []}),
        'cost_details': safe_latest_cost,
        'versions': version_payloads
    })


def _parse_int_list(value):
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        try:
            num = int(item)
        except (TypeError, ValueError):
            continue
        if num > 0:
            out.append(num)
    return sorted(set(out))


def _parse_str_list(value):
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        if isinstance(item, str):
            text = item.strip()
            if text:
                out.append(text)
    return out


@projects_bp.route('/<int:project_id>/export-excel', methods=['POST'])
@jwt_required()
def export_project_excel(project_id):
    user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role', 'member')
    project = Project.query.get_or_404(project_id)

    if not has_permission(user_id, role, project_id, 'view'):
        return jsonify({'error': '无权限'}), 403

    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return jsonify({'error': '请求体格式错误'}), 400

    home_sel = payload.get('home_metrics') if isinstance(payload.get('home_metrics'), dict) else {}
    profit_sel = payload.get('profit_details') if isinstance(payload.get('profit_details'), dict) else {}
    cost_sel = payload.get('cost_details') if isinstance(payload.get('cost_details'), dict) else {}

    home_versions = _parse_int_list(home_sel.get('versions'))
    home_keys = _parse_str_list(home_sel.get('keys'))
    profit_versions = _parse_int_list(profit_sel.get('versions'))
    cost_versions = _parse_int_list(cost_sel.get('versions'))
    cost_keys = _parse_str_list(cost_sel.get('keys'))

    has_home = bool(home_versions and home_keys)
    has_profit = bool(profit_versions)
    has_cost = bool(cost_versions and cost_keys)
    if not (has_home or has_profit or has_cost):
        return jsonify({'error': '请至少选择一个导出项'}), 400

    versions = ProjectVersion.query.filter_by(project_id=project_id).all()
    versions_by_no = {}
    for v in versions:
        if v.version is None:
            continue
        versions_by_no[int(v.version)] = {
            'version': int(v.version),
            'created_at': v.created_at,
            'data': v.data if isinstance(v.data, dict) else {}
        }

    requested_versions = set(home_versions + profit_versions + cost_versions)
    invalid = sorted([v for v in requested_versions if v not in versions_by_no])
    if invalid:
        return jsonify({'error': '版本无效'}), 400

    selection = {
        'home_metrics': {'versions': home_versions, 'keys': home_keys} if has_home else {'versions': [], 'keys': []},
        'profit_details': {'versions': profit_versions} if has_profit else {'versions': []},
        'cost_details': {'versions': cost_versions, 'keys': cost_keys} if has_cost else {'versions': [], 'keys': []}
    }

    template_path = current_app.config.get('EXPORT_TEMPLATE_PATH')
    try:
        wb = build_project_export_workbook(project.name, versions_by_no, selection, template_path=template_path)
    except FileNotFoundError:
        return jsonify({'error': '导出模板文件缺失'}), 500
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 500
    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)


    export_time = datetime.now().strftime('%Y%m%d%H%M%S')
    version_no = project.current_version if project.current_version is not None else (max(versions_by_no) if versions_by_no else 0)
    filename = f'{safe_filename(f"{export_time}_{project.name}_V{version_no}")}.xlsx'
    return send_file(
        stream,
        as_attachment=True,
        download_name=filename,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )

@projects_bp.route('/<int:project_id>', methods=['PUT'])
@jwt_required()
def update_project(project_id):
    user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role', 'member')
    project = Project.query.get_or_404(project_id)
    
    if not has_permission(user_id, role, project_id, 'edit'):
        return jsonify({'error': '无编辑权限'}), 403
    
    data = request.get_json()
    project.description = data.get('description', project.description)
    project.current_version += 1
    
    version = ProjectVersion(
        project_id=project.id,
        version=project.current_version,
        data=data.get('data', {}),
        created_by=user_id
    )
    db.session.add(version)
    db.session.commit()
    
    return jsonify({'message': '更新成功', 'version': project.current_version})

@projects_bp.route('/<int:project_id>/versions/<int:version>/cost-composition-remarks', methods=['PUT'])
@jwt_required()
def save_cost_composition_remarks(project_id, version):
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    if role == 'viewer':
        return jsonify({'error': '无权限'}), 403

    if not has_permission(user_id, role, project_id, 'edit'):
        return jsonify({'error': '无编辑权限'}), 403

    payload = request.get_json() or {}
    remarks = payload.get('remarks')
    if not isinstance(remarks, dict):
        return jsonify({'error': 'remarks必须为对象'}), 400

    version_row = ProjectVersion.query.filter_by(project_id=project_id, version=version).first()
    if not version_row:
        return jsonify({'error': '版本不存在'}), 404

    normalized = {}
    for k, v in remarks.items():
        if k is None:
            continue
        key_text = str(k).strip()
        if not key_text:
            continue
        if v is None:
            normalized[key_text] = ''
            continue
        if isinstance(v, str):
            normalized[key_text] = v
            continue
        normalized[key_text] = str(v)

    base = version_row.data if isinstance(version_row.data, dict) else {}
    data = dict(base)
    data['cost_composition_remarks'] = normalized
    version_row.data = data
    db.session.commit()

    return jsonify({'message': '保存成功'})

@projects_bp.route('/<int:project_id>/versions/<int:version>/resource-project-remark', methods=['PUT'])
@jwt_required()
def save_resource_project_remark(project_id, version):
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    if role == 'viewer':
        return jsonify({'error': '无权限'}), 403

    if not has_permission(user_id, role, project_id, 'edit'):
        return jsonify({'error': '无编辑权限'}), 403

    payload = request.get_json() or {}
    remark = payload.get('remark')
    if remark is None:
        remark_text = ''
    elif isinstance(remark, str):
        remark_text = remark
    else:
        remark_text = str(remark)

    version_row = ProjectVersion.query.filter_by(project_id=project_id, version=version).first()
    if not version_row:
        return jsonify({'error': '版本不存在'}), 404

    base = version_row.data if isinstance(version_row.data, dict) else {}
    data = dict(base)
    data['resource_project_remark'] = remark_text
    version_row.data = data
    db.session.commit()

    return jsonify({'message': '保存成功'})

@projects_bp.route('/bulk-delete', methods=['POST'])
@jwt_required()
def bulk_delete_projects():
    claims = get_jwt()
    role = claims.get('role', 'member')
    if role not in ['admin', 'pm']:
        return jsonify({'error': '无权限'}), 403

    data = request.get_json() or {}
    project_ids = data.get('project_ids')
    if not isinstance(project_ids, list) or not project_ids:
        return jsonify({'error': 'project_ids不能为空'}), 400

    try:
        ids = [int(pid) for pid in project_ids]
    except (TypeError, ValueError):
        return jsonify({'error': 'project_ids必须为整数数组'}), 400

    ids = sorted(set([pid for pid in ids if pid > 0]))
    if not ids:
        return jsonify({'error': 'project_ids不能为空'}), 400

    db.session.query(Task).filter(Task.project_id.in_(ids)).delete(synchronize_session=False)
    db.session.query(ProjectVersion).filter(ProjectVersion.project_id.in_(ids)).delete(synchronize_session=False)
    db.session.query(ProjectPermission).filter(ProjectPermission.project_id.in_(ids)).delete(synchronize_session=False)
    deleted = db.session.query(Project).filter(Project.id.in_(ids)).delete(synchronize_session=False)
    db.session.commit()

    return jsonify({'deleted': deleted})
