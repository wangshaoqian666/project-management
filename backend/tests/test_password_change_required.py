import unittest

from app import create_app, db
from config import Config
from app.models import User
from werkzeug.security import generate_password_hash


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'
    DEFAULT_RESET_PASSWORD = 'Sany318318'


class PasswordChangeRequiredTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()
        with self.app.app_context():
            db.create_all()
            user = User(username='u1', password_hash=generate_password_hash(TestConfig.DEFAULT_RESET_PASSWORD), role='member')
            db.session.add(user)
            db.session.commit()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _login_token(self):
        res = self.client.post('/api/auth/login', json={'username': 'u1', 'password': TestConfig.DEFAULT_RESET_PASSWORD})
        self.assertEqual(200, res.status_code)
        return res.get_json()['access_token']

    def _auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def test_default_password_user_cannot_access_protected_api(self):
        token = self._login_token()
        headers = self._auth_headers(token)

        res = self.client.get('/api/projects', headers=headers)
        self.assertEqual(403, res.status_code)
        body = res.get_json() or {}
        self.assertEqual('PASSWORD_CHANGE_REQUIRED', body.get('code'))

    def test_default_password_user_can_change_password_then_access(self):
        token = self._login_token()
        headers = self._auth_headers(token)

        ch = self.client.post(
            '/api/auth/change-password',
            headers=headers,
            json={'current_password': TestConfig.DEFAULT_RESET_PASSWORD, 'new_password': 'NewPass456'}
        )
        self.assertEqual(200, ch.status_code)

        res = self.client.get('/api/projects', headers=headers)
        self.assertNotEqual(403, res.status_code)


if __name__ == '__main__':
    unittest.main()
