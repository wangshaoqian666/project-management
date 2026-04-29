import unittest

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class GetProjectResourceFeeDefaultTestCase(unittest.TestCase):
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

    def test_get_project_inserts_resource_fee_before_remark(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        cost_details = [
            {'header': '风机（万元）', 'value': 1},
            {'header': '备注', 'value': 'hello'},
        ]
        created = self.client.post(
            '/api/projects',
            json={'name': '项目A', 'data': {'cost_details': cost_details}},
            headers=headers
        )
        self.assertEqual(201, created.status_code)
        project_id = created.get_json()['id']

        res = self.client.get(f'/api/projects/{project_id}', headers=headers)
        self.assertEqual(200, res.status_code)
        payload = res.get_json()

        latest_headers = [it.get('header') for it in payload.get('cost_details') or []]
        self.assertIn('汇集站分摊费（万元）', latest_headers)
        self.assertIn('外线分摊费（万元）', latest_headers)
        self.assertIn('资源费（万元）', latest_headers)
        self.assertIn('备注', latest_headers)
        self.assertLess(latest_headers.index('汇集站分摊费（万元）'), latest_headers.index('外线分摊费（万元）'))
        self.assertLess(latest_headers.index('外线分摊费（万元）'), latest_headers.index('资源费（万元）'))
        self.assertLess(latest_headers.index('资源费（万元）'), latest_headers.index('备注'))

        versions = payload.get('versions') or []
        self.assertTrue(len(versions) >= 1)
        v1 = versions[0]
        v1_cost = (((v1.get('data') or {}).get('cost_details')) or [])
        v1_headers = [it.get('header') for it in v1_cost]
        self.assertIn('汇集站分摊费（万元）', v1_headers)
        self.assertIn('外线分摊费（万元）', v1_headers)
        self.assertIn('资源费（万元）', v1_headers)
        self.assertIn('备注', v1_headers)
        self.assertLess(v1_headers.index('汇集站分摊费（万元）'), v1_headers.index('外线分摊费（万元）'))
        self.assertLess(v1_headers.index('外线分摊费（万元）'), v1_headers.index('资源费（万元）'))
        self.assertLess(v1_headers.index('资源费（万元）'), v1_headers.index('备注'))

        inserted = next((it for it in v1_cost if it.get('header') == '资源费（万元）'), None)
        self.assertIsNotNone(inserted)
        self.assertEqual(0, inserted.get('value'))

        hub = next((it for it in v1_cost if it.get('header') == '汇集站分摊费（万元）'), None)
        self.assertIsNotNone(hub)
        self.assertEqual(0, hub.get('value'))

        outline = next((it for it in v1_cost if it.get('header') == '外线分摊费（万元）'), None)
        self.assertIsNotNone(outline)
        self.assertEqual(0, outline.get('value'))


if __name__ == '__main__':
    unittest.main()

