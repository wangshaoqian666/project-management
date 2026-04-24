from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import Config
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity
from werkzeug.security import check_password_hash

db = SQLAlchemy()

def create_app(config_class=Config):
    import logging
    logging.basicConfig(level=logging.INFO)
    app = Flask(__name__)
    app.config.from_object(config_class)
    
    CORS(app)
    JWTManager(app)
    db.init_app(app)
    
    from app.routes.auth import auth_bp
    from app.routes.projects import projects_bp
    from app.routes.tasks import tasks_bp
    from app.routes.import_data import import_bp
    from app.routes.compare import compare_bp
    from app.routes.compare_export_excel import compare_export_excel_bp
    from app.routes.permissions import permissions_bp
    from app.routes.admin import admin_bp
    from app.routes.viewer_scope import viewer_scope_bp
    from app.routes.user_scope import user_scope_bp
    from app.routes.stats import stats_bp
    
    from flask import request
    
    app.register_blueprint(auth_bp)
    app.register_blueprint(projects_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(import_bp)
    app.register_blueprint(compare_bp)
    app.register_blueprint(compare_export_excel_bp)
    app.register_blueprint(permissions_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(viewer_scope_bp)
    app.register_blueprint(user_scope_bp)
    app.register_blueprint(stats_bp)

    @app.before_request
    def log_request_info():
        import logging
        logging.info('%s %s', request.method, request.path)

    @app.before_request
    def enforce_password_change_if_default():
        from flask import request, jsonify
        from app.models import User

        path = request.path or ''
        if not path.startswith('/api/'):
            return None

        if request.method == 'OPTIONS':
            return None

        whitelist = {
            '/api/auth/login',
            '/api/auth/change-password',
            '/api/auth/me',
            '/api/auth/register'
        }
        if path in whitelist:
            return None

        try:
            verify_jwt_in_request(optional=True)
        except Exception:
            return None

        identity = get_jwt_identity()
        if not identity:
            return None

        user = User.query.get(int(identity))
        if not user:
            return None

        default_password = app.config.get('DEFAULT_RESET_PASSWORD') or 'Sany318318'
        if check_password_hash(user.password_hash, default_password):
            return jsonify({'error': '必须修改默认密码', 'code': 'PASSWORD_CHANGE_REQUIRED'}), 403

    with app.app_context():
        db.create_all()
        if db.engine.dialect.name == 'sqlite':
            cols = [r[1] for r in db.session.execute(text('PRAGMA table_info(project_permissions)')).fetchall()]
            if 'valid_from' not in cols:
                db.session.execute(text('ALTER TABLE project_permissions ADD COLUMN valid_from DATETIME'))
            if 'valid_until' not in cols:
                db.session.execute(text('ALTER TABLE project_permissions ADD COLUMN valid_until DATETIME'))
            db.session.commit()
    
    return app
