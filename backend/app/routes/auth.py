from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import timedelta, datetime
from ..models import db, User
import re

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

@auth_bp.route('/change-password', methods=['POST'])
@jwt_required()
def change_password():
    user_id = get_jwt_identity()
    user = User.query.get(int(user_id))
    
    data = request.get_json()
    current_password = data.get('current_password')
    new_password = data.get('new_password')
    
    if not user or not check_password_hash(user.password_hash, current_password):
        return jsonify({'error': 'Incorrect current password'}), 400
        
    # Complexity check
    if len(new_password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters'}), 400
    if not re.search(r"[a-z]", new_password):
        return jsonify({'error': 'Password must contain lowercase letter'}), 400
    if not re.search(r"[A-Z]", new_password):
        return jsonify({'error': 'Password must contain uppercase letter'}), 400
    if not re.search(r"\d", new_password):
        return jsonify({'error': 'Password must contain number'}), 400
        
    user.password_hash = generate_password_hash(new_password)
    db.session.commit()
    
    return jsonify({'message': 'Password changed successfully'})

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    role = data.get('role', 'member')
    
    if User.query.filter_by(username=username).first():
        return jsonify({'error': '用户名已存在'}), 400
    
    # If this is the first user, make them admin
    if User.query.count() == 0:
        role = 'admin'
    else:
        role = data.get('role', 'member')
    
    user = User(
        username=username,
        password_hash=generate_password_hash(password),
        role=role
    )
    db.session.add(user)
    db.session.commit()
    
    return jsonify({'message': '注册成功', 'user_id': user.id}), 201

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    user = User.query.filter_by(username=username).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({'error': '用户名或密码错误'}), 401

    default_password = current_app.config.get('DEFAULT_RESET_PASSWORD') or 'Sany318318'
    must_change_password = check_password_hash(user.password_hash, default_password)
    
    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={'role': user.role},
        expires_delta=timedelta(days=7)
    )
    return jsonify({
        'access_token': access_token,
        'must_change_password': must_change_password,
        'user': {'id': user.id, 'username': user.username, 'role': user.role}
    })

@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    user_id = get_jwt_identity()
    user = User.query.get(int(user_id))
    if not user:
        return jsonify({'error': '用户不存在'}), 404
    default_password = current_app.config.get('DEFAULT_RESET_PASSWORD') or 'Sany318318'
    must_change_password = check_password_hash(user.password_hash, default_password)
    return jsonify({'id': user.id, 'username': user.username, 'role': user.role, 'must_change_password': must_change_password})
