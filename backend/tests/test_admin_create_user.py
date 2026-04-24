import unittest

from app import create_app, db
from config import Config
from app.models import User


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'
    DEFAULT_RESET_PASSWORD = 'Sany318318'
    ADMIN_PROMOTE_KEY = 'sjysj31888'
    ADMIN_DEMOTE_KEY = 'sjyjj31888'
    MAX_ADMINS = 2


class AdminCreateUserTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()
        with self.app.app_context():
            db.create_all()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _register(self, username, password, role=None):
        payload = {'username': username, 'password': password}
        if role is not None:
            payload['role'] = role
        return self.client.post('/api/auth/register', json=payload)

    def _login_token(self, username, password):
        res = self.client.post('/api/auth/login', json={'username': username, 'password': password})
        self.assertEqual(200, res.status_code)
        return res.get_json()['access_token']

    def _auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def test_admin_can_create_user_with_default_password(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        token = self._login_token('admin', 'password')
        headers = self._auth_headers(token)

        res = self.client.post('/api/admin/users', json={'username': 'u1', 'role': 'member'}, headers=headers)
        self.assertEqual(201, res.status_code)

        login_res = self.client.post('/api/auth/login', json={'username': 'u1', 'password': TestConfig.DEFAULT_RESET_PASSWORD})
        self.assertEqual(200, login_res.status_code)

    def test_admin_can_create_user_with_custom_password(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        token = self._login_token('admin', 'password')
        headers = self._auth_headers(token)

        res = self.client.post(
            '/api/admin/users',
            json={'username': 'u2', 'role': 'viewer', 'password': 'Aa123456'},
            headers=headers
        )
        self.assertEqual(201, res.status_code)

        login_res = self.client.post('/api/auth/login', json={'username': 'u2', 'password': 'Aa123456'})
        self.assertEqual(200, login_res.status_code)

    def test_create_admin_requires_key_and_enforces_max_admins(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        token = self._login_token('admin', 'password')
        headers = self._auth_headers(token)

        res_no_key = self.client.post('/api/admin/users', json={'username': 'a1', 'role': 'admin'}, headers=headers)
        self.assertIn(res_no_key.status_code, [400, 403])

        res_ok = self.client.post(
            '/api/admin/users',
            json={'username': 'a1', 'role': 'admin', 'key': TestConfig.ADMIN_PROMOTE_KEY},
            headers=headers
        )
        self.assertEqual(201, res_ok.status_code)

        res_exceed = self.client.post(
            '/api/admin/users',
            json={'username': 'a2', 'role': 'admin', 'key': TestConfig.ADMIN_PROMOTE_KEY},
            headers=headers
        )
        self.assertIn(res_exceed.status_code, [400, 403])

    def test_non_admin_cannot_create_user(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        self.assertEqual(201, self._register('pm1', 'password', role='pm').status_code)

        token = self._login_token('pm1', 'password')
        headers = self._auth_headers(token)

        res = self.client.post('/api/admin/users', json={'username': 'u3', 'role': 'member'}, headers=headers)
        self.assertEqual(403, res.status_code)

    def test_cannot_create_system_admin_username(self):
        self.assertEqual(201, self._register('admin', 'password').status_code)
        token = self._login_token('admin', 'password')
        headers = self._auth_headers(token)

        res = self.client.post('/api/admin/users', json={'username': 'admin', 'role': 'member'}, headers=headers)
        self.assertIn(res.status_code, [400, 409])

        with self.app.app_context():
            self.assertEqual(1, User.query.filter_by(username='admin').count())


if __name__ == '__main__':
    unittest.main()
