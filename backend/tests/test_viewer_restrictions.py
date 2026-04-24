import unittest

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ViewerRestrictionsTestCase(unittest.TestCase):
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

    def test_viewer_cannot_create_project(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        viewer_token = self._login_token('viewer1', 'password')
        res = self.client.post('/api/projects', json={'name': '项目A'}, headers=self._auth_headers(viewer_token))
        self.assertEqual(403, res.status_code)

    def test_viewer_cannot_import_or_preview(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        viewer_token = self._login_token('viewer1', 'password')
        headers = self._auth_headers(viewer_token)

        res_preview = self.client.post('/api/import/preview', headers=headers)
        self.assertEqual(403, res_preview.status_code)

        res_excel = self.client.post('/api/import/excel', headers=headers)
        self.assertEqual(403, res_excel.status_code)

    def test_non_viewer_can_create_project(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('member1', 'password', role='member').status_code)

        member_token = self._login_token('member1', 'password')
        res = self.client.post('/api/projects', json={'name': '项目A'}, headers=self._auth_headers(member_token))
        self.assertEqual(201, res.status_code)


if __name__ == '__main__':
    unittest.main()

