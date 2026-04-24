from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from ..models import db, Project, ProjectVersion, ProjectPermission
from sqlalchemy import func
from datetime import datetime

compare_bp = Blueprint('compare', __name__, url_prefix='/api/compare')

def resolve_fields(fields, metric_group):
    if fields:
        return fields
    if metric_group == 'cost_details':
        return ['cost_details']
    if metric_group == 'profit_details':
        return ['profit_details']
    if metric_group == 'home_metrics':
        return ['home_metrics']
    return []

def filter_profit_details(profit_details, filters):
    if not isinstance(profit_details, dict):
        return profit_details
    headers = profit_details.get('headers') or []
    rows = profit_details.get('rows') or []
    if not isinstance(headers, list) or not isinstance(rows, list):
        return profit_details

    electricity_price = (filters or {}).get('electricity_price')
    if electricity_price in [None, '']:
        return profit_details

    try:
        idx = next(i for i, h in enumerate(headers) if '电价' in str(h))
    except StopIteration:
        return profit_details

    filtered_rows = [r for r in rows if isinstance(r, list) and idx < len(r) and str(r[idx]) == str(electricity_price)]
    return {**profit_details, 'rows': filtered_rows}

def apply_filters(field, value, filters):
    if field == 'profit_details':
        return filter_profit_details(value, filters)
    return value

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

@compare_bp.route('/projects', methods=['POST'])
@jwt_required()
def compare_projects():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    data = request.get_json() or {}
    project_ids = data.get('project_ids', [])
    fields = data.get('fields', [])
    metric_group = data.get('metric_group')
    filters = data.get('filters') or {}
    fields = resolve_fields(fields, metric_group)
    
    if len(project_ids) < 2:
        return jsonify({'error': '请选择至少2个项目'}), 400
    
    projects = Project.query.filter(Project.id.in_(project_ids)).all()
    permitted = [p for p in projects if has_permission(user_id, role, p.id, 'view')]
    permitted_ids = [p.id for p in permitted]

    versions_map = {}
    if permitted_ids:
        subq = db.session.query(
            ProjectVersion.project_id.label('pid'),
            func.max(ProjectVersion.version).label('max_version')
        ).filter(ProjectVersion.project_id.in_(permitted_ids)).group_by(ProjectVersion.project_id).subquery()

        latest_versions = db.session.query(ProjectVersion).join(
            subq,
            (ProjectVersion.project_id == subq.c.pid) & (ProjectVersion.version == subq.c.max_version)
        ).all()
        versions_map = {v.project_id: v for v in latest_versions}

    results = []
    for p in permitted:
        latest = versions_map.get(p.id)
        row = {'project_id': p.id, 'project_name': p.name}
        data_obj = latest.data if latest and isinstance(latest.data, dict) else {}
        for field in fields:
            row[field] = apply_filters(field, data_obj.get(field), filters)
        results.append(row)
    
    return jsonify(results)

@compare_bp.route('/versions', methods=['POST'])
@jwt_required()
def compare_versions():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    data = request.get_json() or {}
    project_id = data.get('project_id')
    version_ids = data.get('version_ids', [])
    fields = data.get('fields', [])
    metric_group = data.get('metric_group')
    filters = data.get('filters') or {}
    fields = resolve_fields(fields, metric_group)
    
    project = Project.query.get(project_id)
    if not project or not has_permission(user_id, role, project_id, 'view'):
        return jsonify({'error': '无权限'}), 403
    
    versions = ProjectVersion.query.filter(
        ProjectVersion.project_id == project_id,
        ProjectVersion.version.in_(version_ids)
    ).order_by(ProjectVersion.version).all()
    
    results = []
    for v in versions:
        row = {'version': v.version, 'created_at': v.created_at.isoformat()}
        data_obj = v.data if isinstance(v.data, dict) else {}
        for field in fields:
            row[field] = apply_filters(field, data_obj.get(field), filters)
        results.append(row)
    
    return jsonify(results)
