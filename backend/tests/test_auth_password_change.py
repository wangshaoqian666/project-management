import pytest
from app import create_app, db
from app.models.user import User
from werkzeug.security import generate_password_hash

@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    
    with app.app_context():
        db.create_all()
        user = User(username='testuser', password_hash=generate_password_hash('OldPass123'), role='member')
        db.session.add(user)
        db.session.commit()
        yield app.test_client()
        db.session.remove()
        db.drop_all()

def get_auth_token(client):
    response = client.post('/api/auth/login', json={
        'username': 'testuser',
        'password': 'OldPass123'
    })
    return response.get_json()['access_token']

def test_change_password_success(client):
    token = get_auth_token(client)
    response = client.post('/api/auth/change-password', 
        headers={'Authorization': f'Bearer {token}'},
        json={
            'current_password': 'OldPass123',
            'new_password': 'NewPass456'
        }
    )
    assert response.status_code == 200
    assert b'successfully' in response.data

    # Verify new password works
    login_resp = client.post('/api/auth/login', json={
        'username': 'testuser',
        'password': 'NewPass456'
    })
    assert login_resp.status_code == 200

def test_change_password_wrong_current(client):
    token = get_auth_token(client)
    response = client.post('/api/auth/change-password', 
        headers={'Authorization': f'Bearer {token}'},
        json={
            'current_password': 'WrongPass123',
            'new_password': 'NewPass456'
        }
    )
    assert response.status_code == 400
    assert b'Incorrect current password' in response.data

def test_change_password_weak_complexity(client):
    token = get_auth_token(client)
    weak_passwords = ['short', 'nouppercase1', 'NOLOWERCASE1', 'NoNumbers', '12345678']
    
    for pwd in weak_passwords:
        response = client.post('/api/auth/change-password', 
            headers={'Authorization': f'Bearer {token}'},
            json={
                'current_password': 'OldPass123',
                'new_password': pwd
            }
        )
        assert response.status_code == 400
        assert b'Password must' in response.data
