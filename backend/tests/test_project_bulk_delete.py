import unittest

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ProjectBulkDeleteTestCase(unittest.TestCase):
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

    def test_admin_can_bulk_delete_projects(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        p1 = self.client.post('/api/projects', json={'name': '项目A'}, headers=headers)
        p2 = self.client.post('/api/projects', json={'name': '项目B'}, headers=headers)
        self.assertEqual(201, p1.status_code)
        self.assertEqual(201, p2.status_code)
        p1_id = p1.get_json()['id']
        p2_id = p2.get_json()['id']

        res = self.client.post('/api/projects/bulk-delete', json={'project_ids': [p1_id, p2_id]}, headers=headers)
        self.assertEqual(200, res.status_code)
        self.assertEqual(2, res.get_json()['deleted'])

        projects = self.client.get('/api/projects', headers=headers)
        self.assertEqual(200, projects.status_code)
        self.assertEqual([], projects.get_json())

    def test_member_cannot_bulk_delete_projects(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        admin_token = self._login_token('admin1', 'password')
        admin_headers = self._auth_headers(admin_token)

        p1 = self.client.post('/api/projects', json={'name': '项目A'}, headers=admin_headers)
        self.assertEqual(201, p1.status_code)
        p1_id = p1.get_json()['id']

        self.assertEqual(201, self._register('user1', 'password', role='member').status_code)
        user_token = self._login_token('user1', 'password')
        user_headers = self._auth_headers(user_token)

        res = self.client.post('/api/projects/bulk-delete', json={'project_ids': [p1_id]}, headers=user_headers)
        self.assertEqual(403, res.status_code)


if __name__ == '__main__':
    unittest.main()

