import io
import unittest
from pathlib import Path

from app import create_app, db
from app.models import Project, ProjectVersion
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ImportExcelTemplateV2CostDrivenTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()
        with self.app.app_context():
            db.create_all()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _register(self, username, password):
        return self.client.post('/api/auth/register', json={'username': username, 'password': password})

    def _login_token(self, username, password):
        res = self.client.post('/api/auth/login', json={'username': username, 'password': password})
        self.assertEqual(200, res.status_code)
        return res.get_json()['access_token']

    def _auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def _fixture_bytes(self):
        fixture = Path(__file__).resolve().parent / 'fixtures' / '湖南资源摸排成本估算（模板文件V2）.xlsx'
        with open(fixture, 'rb') as f:
            return io.BytesIO(f.read())

    def test_import_v2_is_cost_driven_and_splits_versions_by_limit_rate(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        buf = self._fixture_bytes()
        res = self.client.post(
            '/api/import/excel',
            data={'file': (buf, 'v2.xlsx')},
            headers=headers,
            content_type='multipart/form-data'
        )
        self.assertEqual(200, res.status_code)
        payload = res.get_json()

        self.assertIn('summary', payload)
        self.assertEqual(7, payload['summary']['total'])
        self.assertEqual(1, payload['summary']['created'])
        self.assertEqual(6, payload['summary']['versioned'])
        self.assertEqual(0, payload['summary']['skipped_identical'])

        with self.app.app_context():
            self.assertEqual(1, Project.query.count())
            project = Project.query.first()
            self.assertEqual('永州蓝山南岭风电场项目', project.name)
            versions = ProjectVersion.query.filter_by(project_id=project.id).order_by(ProjectVersion.version.asc()).all()
            self.assertEqual(7, len(versions))
            self.assertEqual(list(range(1, 8)), [v.version for v in versions])

            def find_metric(items, key_substr):
                for it in items:
                    h = str(it.get('header') or '')
                    if key_substr in h:
                        return it.get('value')
                return None

            v1 = versions[0].data
            v2 = versions[1].data
            self.assertEqual(27828, int(round(find_metric(v1['home_metrics'], '建设投资'))))
            self.assertEqual(27828, int(round(find_metric(v2['home_metrics'], '建设投资'))))
            self.assertNotEqual(find_metric(v1['home_metrics'], '限电率'), find_metric(v2['home_metrics'], '限电率'))


if __name__ == '__main__':
    unittest.main()

