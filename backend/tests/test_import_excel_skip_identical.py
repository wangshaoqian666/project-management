import io
import unittest

from openpyxl import Workbook

from app import create_app, db
from app.models import Project, ProjectVersion
from app.routes.import_data import extract_template_projects
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ImportExcelSkipIdenticalTestCase(unittest.TestCase):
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

    def _build_workbook(self):
        wb = Workbook()
        ws_income = wb.active
        ws_income.title = '收益测算表'
        ws_cost = wb.create_sheet('成本汇总表')

        for col in range(1, 37):
            ws_income.cell(row=1, column=col, value=f'收益字段{col}')
        ws_income.cell(row=1, column=4, value='项目名称')
        ws_income.cell(row=1, column=2, value='首页字段B')
        ws_income.cell(row=1, column=5, value='数值字段')

        ws_income.cell(row=2, column=4, value='项目A')
        ws_income.cell(row=2, column=2, value='  A-首页-2  ')
        ws_income.cell(row=2, column=5, value=0.3000000001)
        for col in range(6, 13):
            ws_income.cell(row=2, column=col, value=f'A-首页-{col}')
        for col in range(13, 37):
            ws_income.cell(row=2, column=col, value=f'A-利润-{col}')

        ws_income.cell(row=3, column=4, value='项目B')
        ws_income.cell(row=3, column=2, value='B-首页-2')
        ws_income.cell(row=3, column=5, value=1.23456789)
        for col in range(6, 13):
            ws_income.cell(row=3, column=col, value=f'B-首页-{col}')
        for col in range(13, 37):
            ws_income.cell(row=3, column=col, value=f'B-利润-{col}')

        for col in range(1, 42):
            ws_cost.cell(row=1, column=col, value=f'成本字段{col}')
        ws_cost.cell(row=1, column=3, value='项目名称')

        ws_cost.cell(row=2, column=3, value='项目A')
        for col in range(11, 42):
            ws_cost.cell(row=2, column=col, value=f'A-成本-{col}')

        ws_cost.cell(row=3, column=3, value='项目B')
        for col in range(11, 42):
            ws_cost.cell(row=3, column=col, value=f'B-成本-{col}')

        return wb

    def _build_version_data(self, workbook, name):
        projects = extract_template_projects(workbook)
        project_data = next(p for p in projects if p['name'] == name)
        return {
            'template_source': '收益测算表+成本汇总表',
            'home_metrics': project_data['overview'],
            'profit_details': {
                'headers': project_data['profit_headers'],
                'rows': project_data['profit_rows']
            },
            'cost_details': project_data['cost']
        }

    def test_import_skips_when_matches_any_history_and_versions_when_changed(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        wb = self._build_workbook()
        excel_a = self._build_version_data(wb, '项目A')
        excel_b = self._build_version_data(wb, '项目B')

        def _find_item(items, header):
            return next(i for i in items if i['header'] == header)

        db_a = {
            **excel_a,
            'home_metrics': [dict(item) for item in excel_a['home_metrics']]
        }
        _find_item(db_a['home_metrics'], '首页字段B')['value'] = 'A-首页-2'
        _find_item(db_a['home_metrics'], '数值字段')['value'] = 0.3
        db_a['cost_details'] = [dict(item) for item in excel_a['cost_details']]
        db_a['cost_details'].append({'header': '备注', 'value': '仅备注不同不应触发新增版本'})

        db_b = {
            **excel_b,
            'home_metrics': [dict(item) for item in excel_b['home_metrics']]
        }
        _find_item(db_b['home_metrics'], '首页字段B')['value'] = 'B-旧值'

        with self.app.app_context():
            user_id = 1
            project_a = Project(name='项目A', description='', current_version=1, created_by=user_id)
            project_b = Project(name='项目B', description='', current_version=1, created_by=user_id)
            db.session.add_all([project_a, project_b])
            db.session.flush()
            db.session.add(ProjectVersion(project_id=project_a.id, version=1, data=db_a, created_by=user_id))
            db.session.add(ProjectVersion(project_id=project_b.id, version=1, data=db_b, created_by=user_id))
            db.session.commit()

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        res = self.client.post(
            '/api/import/excel',
            data={'file': (buf, 'test.xlsx')},
            headers=headers,
            content_type='multipart/form-data'
        )
        self.assertEqual(200, res.status_code)
        payload = res.get_json()

        self.assertIn('summary', payload)
        self.assertIn('noticeText', payload)
        self.assertEqual(2, payload['summary']['total'])
        self.assertEqual(0, payload['summary']['created'])
        self.assertEqual(1, payload['summary']['versioned'])
        self.assertEqual(1, payload['summary']['skipped_identical'])

        actions_by_name = {item['name']: item for item in payload['results']}
        self.assertEqual('跳过(完全一致)', actions_by_name['项目A']['action'])
        self.assertEqual(1, actions_by_name['项目A']['version'])
        self.assertEqual('新增版本', actions_by_name['项目B']['action'])
        self.assertEqual(2, actions_by_name['项目B']['version'])

        with self.app.app_context():
            self.assertEqual(1, ProjectVersion.query.filter_by(project_id=Project.query.filter_by(name='项目A').first().id).count())
            self.assertEqual(2, ProjectVersion.query.filter_by(project_id=Project.query.filter_by(name='项目B').first().id).count())


if __name__ == '__main__':
    unittest.main()

