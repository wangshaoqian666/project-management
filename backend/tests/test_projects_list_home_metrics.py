import unittest

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ProjectsListHomeMetricsTestCase(unittest.TestCase):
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

    def test_projects_list_includes_home_metrics(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        home_metrics = [
            {'header': '首页字段B', 'value': 'B值'},
            {'header': '首页字段L', 'value': 123}
        ]
        created = self.client.post(
            '/api/projects',
            json={'name': '项目A', 'data': {'home_metrics': home_metrics}},
            headers=headers
        )
        self.assertEqual(201, created.status_code)
        created_id = created.get_json()['id']

        res = self.client.get('/api/projects', headers=headers)
        self.assertEqual(200, res.status_code)
        items = res.get_json()
        self.assertEqual(1, len(items))
        self.assertIn('home_metrics', items[0])
        self.assertEqual(home_metrics, items[0]['home_metrics'])
        self.assertEqual(created_id, items[0]['id'])

    def test_projects_list_defaults_home_metrics_to_empty(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        created = self.client.post('/api/projects', json={'name': '项目A'}, headers=headers)
        self.assertEqual(201, created.status_code)

        res = self.client.get('/api/projects', headers=headers)
        self.assertEqual(200, res.status_code)
        items = res.get_json()
        self.assertEqual(1, len(items))
        self.assertIn('home_metrics', items[0])
        self.assertEqual([], items[0]['home_metrics'])


if __name__ == '__main__':
    unittest.main()

