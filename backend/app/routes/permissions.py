from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from ..models import db, ProjectPermission, User

permissions_bp = Blueprint('permissions', __name__, url_prefix='/api/permissions')

@permissions_bp.route('', methods=['GET'])
@jwt_required()
def get_permissions():
    role = get_jwt().get('role', 'member')
    if role not in ['admin', 'pm']:
        return jsonify({'error': '无权限'}), 403
    project_id = request.args.get('project_id')
    
    query = ProjectPermission.query
    if project_id:
        query = query.filter_by(project_id=project_id)
    
    perms = query.all()
    result = []
    for p in perms:
        user = User.query.get(p.user_id)
        result.append({
            'id': p.id, 'project_id': p.project_id,
            'user_id': p.user_id, 'username': user.username if user else 'Unknown',
            'permission': p.permission, 'created_at': p.created_at.isoformat()
        })
    return jsonify(result)

@permissions_bp.route('', methods=['POST'])
@jwt_required()
def grant_permission():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    if role not in ['admin', 'pm']:
        return jsonify({'error': '无权限'}), 403
    
    data = request.get_json()
    existing = ProjectPermission.query.filter_by(
        project_id=data['project_id'], user_id=data['user_id']
    ).first()
    
    if existing:
        existing.permission = data['permission']
    else:
        perm = ProjectPermission(
            project_id=data['project_id'],
            user_id=data['user_id'],
            permission=data['permission'],
            granted_by=user_id
        )
        db.session.add(perm)
    
    db.session.commit()
    return jsonify({'message': '授权成功'})

@permissions_bp.route('/<int:perm_id>', methods=['DELETE'])
@jwt_required()
def revoke_permission(perm_id):
    role = get_jwt().get('role', 'member')
    if role not in ['admin', 'pm']:
        return jsonify({'error': '无权限'}), 403
    
    perm = ProjectPermission.query.get_or_404(perm_id)
    db.session.delete(perm)
    db.session.commit()
    return jsonify({'message': '撤销成功'})
