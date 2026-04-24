from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from datetime import datetime
from ..models import db, User, Project, ProjectPermission

viewer_scope_bp = Blueprint('viewer_scope', __name__, url_prefix='/api/viewer-scope')


def _role():
    return (get_jwt() or {}).get('role', 'member')


def _current_user_id():
    return int(get_jwt_identity())


def _require_admin_or_pm():
    if _role() not in ['admin', 'pm']:
        return jsonify({'error': '无权限'}), 403
    return None


def _parse_dt(value):
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        return None
    s = value.strip()
    if s.endswith('Z'):
        s = s[:-1] + '+00:00'
    dt = datetime.fromisoformat(s)
    if getattr(dt, 'tzinfo', None) is not None:
        dt = dt.astimezone().replace(tzinfo=None)
    return dt


@viewer_scope_bp.route('/viewers', methods=['GET'])
@jwt_required()
def list_viewers():
    denied = _require_admin_or_pm()
    if denied:
        return denied

    users = User.query.filter_by(role='viewer').order_by(User.id).all()
    return jsonify([{
        'id': u.id,
        'username': u.username,
        'created_at': u.created_at.isoformat() if u.created_at else None
    } for u in users])


@viewer_scope_bp.route('/viewers/<int:viewer_id>/projects', methods=['GET'])
@jwt_required()
def get_viewer_projects(viewer_id):
    denied = _require_admin_or_pm()
    if denied:
        return denied

    viewer = User.query.get_or_404(viewer_id)
    if viewer.role != 'viewer':
        return jsonify({'error': '仅支持观察员用户'}), 400

    perms = ProjectPermission.query.filter_by(user_id=viewer_id, permission='view').all()
    project_ids = sorted([p.project_id for p in perms])
    valid_from = perms[0].valid_from.isoformat() if perms and perms[0].valid_from else None
    valid_until = perms[0].valid_until.isoformat() if perms and perms[0].valid_until else None

    return jsonify({
        'viewer_id': viewer_id,
        'project_ids': project_ids,
        'valid_from': valid_from,
        'valid_until': valid_until
    })


@viewer_scope_bp.route('/viewers/<int:viewer_id>/projects', methods=['PUT'])
@jwt_required()
def save_viewer_projects(viewer_id):
    denied = _require_admin_or_pm()
    if denied:
        return denied

    viewer = User.query.get_or_404(viewer_id)
    if viewer.role != 'viewer':
        return jsonify({'error': '仅支持观察员用户'}), 400

    data = request.get_json() or {}
    project_ids = data.get('project_ids', [])
    try:
        project_ids = [int(pid) for pid in project_ids]
    except (TypeError, ValueError):
        return jsonify({'error': 'project_ids必须为整数数组'}), 400
    project_ids = sorted(set([pid for pid in project_ids if pid > 0]))

    valid_from = _parse_dt(data.get('valid_from'))
    valid_until = _parse_dt(data.get('valid_until'))
    if valid_from and valid_until and valid_from > valid_until:
        return jsonify({'error': '开始时间不能晚于结束时间'}), 400

    if project_ids:
        existing = db.session.query(Project.id).filter(Project.id.in_(project_ids)).all()
        existing_ids = set([r[0] for r in existing])
        missing = [pid for pid in project_ids if pid not in existing_ids]
        if missing:
            return jsonify({'error': '存在不存在的项目ID'}), 400

    ProjectPermission.query.filter_by(user_id=viewer_id).delete(synchronize_session=False)

    granter_id = _current_user_id()
    for pid in project_ids:
        db.session.add(ProjectPermission(
            project_id=pid,
            user_id=viewer_id,
            permission='view',
            valid_from=valid_from,
            valid_until=valid_until,
            granted_by=granter_id
        ))

    db.session.commit()
    return jsonify({'message': '保存成功'})

