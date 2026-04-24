import unittest
import logging

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class CostCompositionRemarksTestCase(unittest.TestCase):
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

    def test_save_cost_composition_remarks_updates_version_data(self):
        self.assertEqual(201, self._register('u1', 'password').status_code)
        token = self._login_token('u1', 'password')
        headers = self._auth_headers(token)

        created = self.client.post(
            '/api/projects',
            json={'name': '项目A', 'data': {'cost_details': [], 'home_metrics': []}},
            headers=headers
        )
        self.assertEqual(201, created.status_code)
        project_id = created.get_json()['id']

        remarks = {'外送线路': '含间隔扩建', '风机': ''}
        saved = self.client.put(
            f'/api/projects/{project_id}/versions/1/cost-composition-remarks',
            json={'remarks': remarks},
            headers=headers
        )
        self.assertEqual(200, saved.status_code)

        res = self.client.post(
            '/api/compare/versions',
            json={'project_id': project_id, 'version_ids': [1], 'fields': ['cost_composition_remarks']},
            headers=headers
        )
        self.assertEqual(200, res.status_code)
        rows = res.get_json()
        self.assertEqual(1, len(rows))
        self.assertEqual(remarks, rows[0].get('cost_composition_remarks'))


if __name__ == '__main__':
    unittest.main()
