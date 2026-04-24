from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from ..models import db, Task, Project, ProjectPermission
from datetime import datetime

tasks_bp = Blueprint('tasks', __name__, url_prefix='/api/tasks')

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

@tasks_bp.route('', methods=['GET'])
@jwt_required()
def get_tasks():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    project_id = request.args.get('project_id')
    
    query = Task.query
    if project_id:
        if not has_permission(user_id, role, project_id, 'view'):
            return jsonify({'error': '无权限'}), 403
        query = query.filter_by(project_id=project_id)
    elif role not in ['admin', 'pm']:
        q = db.session.query(ProjectPermission.project_id).filter(ProjectPermission.user_id == user_id)
        if role in ['viewer', 'member']:
            now = datetime.now()
            q = q.filter(
                (ProjectPermission.valid_from.is_(None) | (ProjectPermission.valid_from <= now)) &
                (ProjectPermission.valid_until.is_(None) | (ProjectPermission.valid_until >= now))
            )
        accessible_projects = q.all()
        project_ids = [p[0] for p in accessible_projects]
        query = query.filter(Task.project_id.in_(project_ids))
    
    tasks = query.all()
    return jsonify([{
        'id': t.id, 'project_id': t.project_id, 'title': t.title,
        'description': t.description, 'status': t.status, 'priority': t.priority,
        'assignee_id': t.assignee_id, 'due_date': t.due_date.isoformat() if t.due_date else None
    } for t in tasks])

@tasks_bp.route('', methods=['POST'])
@jwt_required()
def create_task():
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    data = request.get_json()
    
    if not has_permission(user_id, role, data['project_id'], 'edit'):
        return jsonify({'error': '无权限'}), 403
    
    due_date = data.get('due_date')
    if due_date:
        due_date = datetime.strptime(due_date, '%Y-%m-%d').date()

    task = Task(
        project_id=data['project_id'],
        title=data['title'],
        description=data.get('description'),
        status=data.get('status', 'todo'),
        priority=data.get('priority', 'medium'),
        assignee_id=data.get('assignee_id'),
        due_date=due_date
    )
    db.session.add(task)
    db.session.commit()
    
    return jsonify({'id': task.id, 'message': '创建成功'}), 201

@tasks_bp.route('/<int:task_id>', methods=['PUT'])
@jwt_required()
def update_task(task_id):
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    task = Task.query.get_or_404(task_id)
    
    if not has_permission(user_id, role, task.project_id, 'edit'):
        return jsonify({'error': '无权限'}), 403
    
    data = request.get_json()
    for key in ['title', 'description', 'status', 'priority', 'assignee_id']:
        if key in data:
            setattr(task, key, data[key])
    
    if 'due_date' in data:
        due_date = data['due_date']
        if due_date:
            task.due_date = datetime.strptime(due_date, '%Y-%m-%d').date()
        else:
            task.due_date = None
            
    db.session.commit()
    return jsonify({'message': '更新成功'})

@tasks_bp.route('/<int:task_id>', methods=['DELETE'])
@jwt_required()
def delete_task(task_id):
    user_id = int(get_jwt_identity())
    role = get_jwt().get('role', 'member')
    task = Task.query.get_or_404(task_id)
    
    if not has_permission(user_id, role, task.project_id, 'edit'):
        return jsonify({'error': '无权限'}), 403
    
    db.session.delete(task)
    db.session.commit()
    return jsonify({'message': '删除成功'})
