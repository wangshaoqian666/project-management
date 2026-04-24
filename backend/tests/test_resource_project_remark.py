import unittest
import logging

from app import create_app, db
from app.models import ProjectPermission, User
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ResourceProjectRemarkTestCase(unittest.TestCase):
    def setUp(self):
        logging.getLogger().setLevel(logging.ERROR)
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

    def test_save_resource_project_remark_permission_and_persist(self):
        self.assertEqual(201, self._register('owner', 'password').status_code)
        owner_token = self._login_token('owner', 'password')
        owner_headers = self._auth_headers(owner_token)

        created = self.client.post(
            '/api/projects',
            json={'name': '项目A', 'data': {'cost_details': [], 'home_metrics': []}},
            headers=owner_headers
        )
        self.assertEqual(201, created.status_code)
        project_id = created.get_json()['id']

        self.assertEqual(201, self._register('v1', 'password', role='viewer').status_code)
        viewer_token = self._login_token('v1', 'password')
        viewer_headers = self._auth_headers(viewer_token)
        blocked = self.client.put(
            f'/api/projects/{project_id}/versions/1/resource-project-remark',
            json={'remark': 'x'},
            headers=viewer_headers
        )
        self.assertEqual(403, blocked.status_code)

        self.assertEqual(201, self._register('m1', 'password').status_code)
        member_token = self._login_token('m1', 'password')
        member_headers = self._auth_headers(member_token)
        with self.app.app_context():
            member = User.query.filter_by(username='m1').first()
            db.session.add(ProjectPermission(project_id=project_id, user_id=member.id, permission='view'))
            db.session.commit()

        blocked2 = self.client.put(
            f'/api/projects/{project_id}/versions/1/resource-project-remark',
            json={'remark': 'x'},
            headers=member_headers
        )
        self.assertEqual(403, blocked2.status_code)

        missing = self.client.put(
            f'/api/projects/{project_id}/versions/999/resource-project-remark',
            json={'remark': 'x'},
            headers=owner_headers
        )
        self.assertEqual(404, missing.status_code)

        remark = '这是资源对比项目备注'
        saved = self.client.put(
            f'/api/projects/{project_id}/versions/1/resource-project-remark',
            json={'remark': remark},
            headers=owner_headers
        )
        self.assertEqual(200, saved.status_code)

        res = self.client.post(
            '/api/compare/versions',
            json={'project_id': project_id, 'version_ids': [1], 'fields': ['resource_project_remark']},
            headers=owner_headers
        )
        self.assertEqual(200, res.status_code)
        rows = res.get_json()
        self.assertEqual(1, len(rows))
        self.assertEqual(remark, rows[0].get('resource_project_remark'))


if __name__ == '__main__':
    unittest.main()
