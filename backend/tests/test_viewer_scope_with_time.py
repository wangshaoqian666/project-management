import unittest
from datetime import datetime, timedelta

from app import create_app, db
from config import Config
from app.models import User


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ViewerScopeWithTimeTestCase(unittest.TestCase):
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

    def _create_project(self, token, name):
        res = self.client.post('/api/projects', json={'name': name}, headers=self._auth_headers(token))
        self.assertEqual(201, res.status_code)
        return res.get_json()['id']

    def test_admin_can_configure_viewer_scope_with_time_range(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        admin_token = self._login_token('admin1', 'password')
        viewer_token = self._login_token('viewer1', 'password')

        p1 = self._create_project(admin_token, '项目A')
        p2 = self._create_project(admin_token, '项目B')

        with self.app.app_context():
            viewer = User.query.filter_by(username='viewer1').first()
            self.assertIsNotNone(viewer)
            viewer_id = viewer.id

        now = datetime.now()
        payload = {
            'project_ids': [p1, p2],
            'valid_from': now.isoformat(),
            'valid_until': (now + timedelta(days=7)).isoformat()
        }

        res = self.client.put(
            f'/api/viewer-scope/viewers/{viewer_id}/projects',
            json=payload,
            headers=self._auth_headers(admin_token)
        )
        self.assertEqual(200, res.status_code)

        res_projects = self.client.get('/api/projects', headers=self._auth_headers(viewer_token))
        self.assertEqual(200, res_projects.status_code)
        self.assertEqual(2, len(res_projects.get_json()))

    def test_pm_can_configure_viewer_scope(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('pm1', 'password', role='pm').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        admin_token = self._login_token('admin1', 'password')
        pm_token = self._login_token('pm1', 'password')
        viewer_token = self._login_token('viewer1', 'password')

        p1 = self._create_project(admin_token, '项目A')

        with self.app.app_context():
            viewer = User.query.filter_by(username='viewer1').first()
            self.assertIsNotNone(viewer)
            viewer_id = viewer.id

        now = datetime.now()
        payload = {
            'project_ids': [p1],
            'valid_from': now.isoformat(),
            'valid_until': (now + timedelta(days=3)).isoformat()
        }

        res = self.client.put(
            f'/api/viewer-scope/viewers/{viewer_id}/projects',
            json=payload,
            headers=self._auth_headers(pm_token)
        )
        self.assertEqual(200, res.status_code)

        res_projects = self.client.get('/api/projects', headers=self._auth_headers(viewer_token))
        self.assertEqual(200, res_projects.status_code)
        self.assertEqual(1, len(res_projects.get_json()))

    def test_member_cannot_configure_viewer_scope(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('member1', 'password', role='member').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        admin_token = self._login_token('admin1', 'password')
        member_token = self._login_token('member1', 'password')

        p1 = self._create_project(admin_token, '项目A')

        with self.app.app_context():
            viewer = User.query.filter_by(username='viewer1').first()
            self.assertIsNotNone(viewer)
            viewer_id = viewer.id

        payload = {'project_ids': [p1], 'valid_from': None, 'valid_until': None}
        res = self.client.put(
            f'/api/viewer-scope/viewers/{viewer_id}/projects',
            json=payload,
            headers=self._auth_headers(member_token)
        )
        self.assertEqual(403, res.status_code)

    def test_only_viewer_can_be_target(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('member1', 'password', role='member').status_code)

        admin_token = self._login_token('admin1', 'password')

        with self.app.app_context():
            member = User.query.filter_by(username='member1').first()
            self.assertIsNotNone(member)
            member_id = member.id

        payload = {'project_ids': [], 'valid_from': None, 'valid_until': None}
        res = self.client.put(
            f'/api/viewer-scope/viewers/{member_id}/projects',
            json=payload,
            headers=self._auth_headers(admin_token)
        )
        self.assertIn(res.status_code, [400, 403])

    def test_viewer_scope_expires_and_blocks_access(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        self.assertEqual(201, self._register('viewer1', 'password', role='viewer').status_code)

        admin_token = self._login_token('admin1', 'password')
        viewer_token = self._login_token('viewer1', 'password')

        p1 = self._create_project(admin_token, '项目A')

        with self.app.app_context():
            viewer = User.query.filter_by(username='viewer1').first()
            self.assertIsNotNone(viewer)
            viewer_id = viewer.id

        now = datetime.now()
        payload = {
            'project_ids': [p1],
            'valid_from': (now - timedelta(days=7)).isoformat(),
            'valid_until': (now - timedelta(days=1)).isoformat()
        }

        res = self.client.put(
            f'/api/viewer-scope/viewers/{viewer_id}/projects',
            json=payload,
            headers=self._auth_headers(admin_token)
        )
        self.assertEqual(200, res.status_code)

        res_projects = self.client.get('/api/projects', headers=self._auth_headers(viewer_token))
        self.assertEqual(200, res_projects.status_code)
        self.assertEqual([], res_projects.get_json())

        res_project = self.client.get(f'/api/projects/{p1}', headers=self._auth_headers(viewer_token))
        self.assertEqual(403, res_project.status_code)


if __name__ == '__main__':
    unittest.main()

