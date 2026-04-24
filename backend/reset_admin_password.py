from app import create_app, db
from app.models.user import User
from werkzeug.security import generate_password_hash

app = create_app()
with app.app_context():
    user = User.query.filter_by(username='admin').first()
    if user:
        user.password_hash = generate_password_hash('password123')
        db.session.commit()
        print(f"Password updated for user {user.username}")
    else:
        print("User 'admin' not found.")
