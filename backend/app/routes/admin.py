from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from werkzeug.security import generate_password_hash
from ..models import db, User, Project, ProjectVersion, Task, ProjectPermission
from ..utils.region_cost_kw_avg_service import rebuild_region_cost_kw_averages
import re

admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')

def admin_required():
    claims = get_jwt()
    if claims.get('role') != 'admin':
        return False
    return True

def _current_user_id():
    return int(get_jwt_identity())

def _is_system_admin(user):
    return user.username == 'admin'

def _is_self(target_user_id):
    return target_user_id == _current_user_id()

@admin_bp.route('/users', methods=['GET'])
@jwt_required()
def get_users():
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403
    
    users = User.query.all()
    return jsonify([{
        'id': u.id,
        'username': u.username,
        'role': u.role,
        'created_at': u.created_at.isoformat() if u.created_at else None
    } for u in users])

@admin_bp.route('/users', methods=['POST'])
@jwt_required()
def create_user():
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403

    data = request.get_json() or {}
    username = data.get('username')
    role = data.get('role')
    password = data.get('password')
    key = data.get('key')

    if not isinstance(username, str) or not username.strip():
        return jsonify({'error': '用户名不能为空'}), 400
    username = username.strip()

    if username == 'admin':
        return jsonify({'error': '不能创建系统管理员账号'}), 400

    if role not in ['admin', 'pm', 'member', 'viewer']:
        return jsonify({'error': '无效的角色'}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({'error': '用户名已存在'}), 409

    if role == 'admin':
        expected = current_app.config.get('ADMIN_PROMOTE_KEY') or 'sjysj31888'
        if key != expected:
            return jsonify({'error': '创建管理员需要正确的密钥'}), 403

        max_admins = int(current_app.config.get('MAX_ADMINS') or 5)
        current_admins = User.query.filter_by(role='admin').count()
        if current_admins >= max_admins:
            return jsonify({'error': f'管理员数量已达上限（{max_admins}）'}), 400

    default_password = current_app.config.get('DEFAULT_RESET_PASSWORD') or 'Sany318318'
    provided_password = password if isinstance(password, str) and password else None
    chosen_password = provided_password or default_password

    if provided_password:
        if len(chosen_password) < 8:
            return jsonify({'error': '新密码至少8位，且包含大小写字母和数字'}), 400
        if not re.search(r'[a-z]', chosen_password):
            return jsonify({'error': '新密码至少8位，且包含大小写字母和数字'}), 400
        if not re.search(r'[A-Z]', chosen_password):
            return jsonify({'error': '新密码至少8位，且包含大小写字母和数字'}), 400
        if not re.search(r'\d', chosen_password):
            return jsonify({'error': '新密码至少8位，且包含大小写字母和数字'}), 400

    user = User(username=username, password_hash=generate_password_hash(chosen_password), role=role)
    db.session.add(user)
    db.session.commit()

    return jsonify({'message': '用户创建成功', 'user': {'id': user.id, 'username': user.username, 'role': user.role}}), 201

@admin_bp.route('/users/<int:user_id>/reset-password', methods=['POST'])
@jwt_required()
def reset_user_password(user_id):
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403

    user = User.query.get_or_404(user_id)

    if _is_system_admin(user):
        return jsonify({'error': '不能重置系统管理员密码'}), 403

    if user.role == 'admin':
        return jsonify({'error': '不能重置管理员密码'}), 403

    if _is_self(user.id):
        return jsonify({'error': '不能重置自己的密码'}), 403

    default_password = current_app.config.get('DEFAULT_RESET_PASSWORD') or 'sany318318'
    user.password_hash = generate_password_hash(default_password)
    db.session.commit()

    return jsonify({'message': '密码已重置为默认密码'})

@admin_bp.route('/users/<int:user_id>', methods=['DELETE'])
@jwt_required()
def delete_user(user_id):
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403

    user = User.query.get_or_404(user_id)

    if _is_system_admin(user):
        return jsonify({'error': '不能删除系统管理员'}), 403

    if user.role == 'admin':
        return jsonify({'error': '不能删除管理员'}), 403

    if _is_self(user.id):
        return jsonify({'error': '不能删除自己'}), 403

    ProjectPermission.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    Task.query.filter_by(assignee_id=user.id).update({'assignee_id': None}, synchronize_session=False)
    Project.query.filter_by(created_by=user.id).update({'created_by': None}, synchronize_session=False)
    ProjectVersion.query.filter_by(created_by=user.id).update({'created_by': None}, synchronize_session=False)
    ProjectPermission.query.filter_by(granted_by=user.id).update({'granted_by': None}, synchronize_session=False)

    db.session.delete(user)
    db.session.commit()

    return jsonify({'message': '用户已删除'})

@admin_bp.route('/users/<int:user_id>/role', methods=['PUT'])
@jwt_required()
def update_user_role(user_id):
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403
    
    data = request.get_json()
    new_role = data.get('role')
    key = data.get('key')
    
    if new_role not in ['admin', 'pm', 'member', 'viewer']:
        return jsonify({'error': '无效的角色'}), 400
        
    user = User.query.get_or_404(user_id)

    if _is_system_admin(user):
        return jsonify({'error': '不能修改系统管理员角色'}), 403

    if user.role == new_role:
        return jsonify({'message': '角色更新成功', 'user': {'id': user.id, 'role': user.role}})

    if user.role != 'admin' and new_role == 'admin':
        expected = current_app.config.get('ADMIN_PROMOTE_KEY') or 'sjysj31888'
        if key != expected:
            return jsonify({'error': '提升为管理员需要正确的密钥'}), 403

        max_admins = int(current_app.config.get('MAX_ADMINS') or 5)
        current_admins = User.query.filter_by(role='admin').count()
        if current_admins >= max_admins:
            return jsonify({'error': f'管理员数量已达上限（{max_admins}）'}), 400

    if user.role == 'admin' and new_role != 'admin':
        expected = current_app.config.get('ADMIN_DEMOTE_KEY') or 'sjyjj31888'
        if key != expected:
            return jsonify({'error': '降低管理员需要正确的密钥'}), 403

        current_admins = User.query.filter_by(role='admin').count()
        if current_admins <= 1:
            return jsonify({'error': '至少需要保留1位管理员'}), 400

    user.role = new_role
    db.session.commit()
    
    return jsonify({'message': '角色更新成功', 'user': {'id': user.id, 'role': user.role}})


@admin_bp.route('/region-cost-kw-averages/rebuild', methods=['POST'])
@jwt_required()
def rebuild_region_cost_kw_averages_admin():
    if not admin_required():
        return jsonify({'error': '需要管理员权限'}), 403
    data = request.get_json() or {}
    grouping_scheme = data.get('grouping_scheme') or 'geo'
    created = rebuild_region_cost_kw_averages(grouping_scheme=grouping_scheme)
    return jsonify({'message': '重建完成', 'created': created})
