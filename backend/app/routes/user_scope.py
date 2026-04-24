from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from datetime import datetime
from ..models import db, User, Project, ProjectPermission

user_scope_bp = Blueprint('user_scope', __name__, url_prefix='/api/user-scope')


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


def _parse_roles_param():
    raw = request.args.get('roles')
    allowed = {'viewer', 'member'}
    if raw is None:
        return ['viewer', 'member']
    if not isinstance(raw, str):
        return ['viewer', 'member']
    roles = [r.strip() for r in raw.split(',') if r.strip()]
    roles = [r for r in roles if r in allowed]
    return roles or ['viewer', 'member']


@user_scope_bp.route('/users', methods=['GET'])
@jwt_required()
def list_permission_users():
    denied = _require_admin_or_pm()
    if denied:
        return denied

    roles = _parse_roles_param()
    users = User.query.filter(User.role.in_(roles)).order_by(User.id).all()
    return jsonify([{
        'id': u.id,
        'username': u.username,
        'role': u.role,
        'created_at': u.created_at.isoformat() if u.created_at else None
    } for u in users])


@user_scope_bp.route('/users/<int:user_id>/projects', methods=['GET'])
@jwt_required()
def get_user_projects(user_id):
    denied = _require_admin_or_pm()
    if denied:
        return denied

    target = User.query.get_or_404(user_id)
    if target.role not in ['viewer', 'member']:
        return jsonify({'error': '仅支持观察员或普通成员用户'}), 400

    perms = ProjectPermission.query.filter_by(user_id=user_id).all()
    project_ids = sorted([p.project_id for p in perms])
    valid_from = perms[0].valid_from.isoformat() if perms and perms[0].valid_from else None
    valid_until = perms[0].valid_until.isoformat() if perms and perms[0].valid_until else None
    permission = perms[0].permission if perms else None

    return jsonify({
        'user_id': user_id,
        'role': target.role,
        'permission': permission,
        'project_ids': project_ids,
        'valid_from': valid_from,
        'valid_until': valid_until
    })


@user_scope_bp.route('/users/<int:user_id>/projects', methods=['PUT'])
@jwt_required()
def save_user_projects(user_id):
    denied = _require_admin_or_pm()
    if denied:
        return denied

    target = User.query.get_or_404(user_id)
    if target.role not in ['viewer', 'member']:
        return jsonify({'error': '仅支持观察员或普通成员用户'}), 400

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

    permission = 'view' if target.role == 'viewer' else 'edit'
    ProjectPermission.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    granter_id = _current_user_id()
    for pid in project_ids:
        db.session.add(ProjectPermission(
            project_id=pid,
            user_id=user_id,
            permission=permission,
            valid_from=valid_from,
            valid_until=valid_until,
            granted_by=granter_id
        ))

    db.session.commit()
    return jsonify({'message': '保存成功'})

