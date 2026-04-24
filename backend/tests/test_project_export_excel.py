import io
import os
import tempfile
import unittest
from urllib.parse import unquote

from openpyxl import Workbook, load_workbook

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class ProjectExportExcelTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()

        tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
        tmp.close()
        self.template_path = tmp.name
        self._write_template_xlsx(self.template_path)
        self.app.config['EXPORT_TEMPLATE_PATH'] = self.template_path

        with self.app.app_context():
            db.create_all()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
        if getattr(self, 'template_path', None) and os.path.exists(self.template_path):
            os.remove(self.template_path)

    def _write_template_xlsx(self, path):
        wb = Workbook()
        income_ws = wb.active
        income_ws.title = '收益测算表'
        cost_ws = wb.create_sheet('成本汇总表')

        income_ws.cell(row=1, column=1).value = '项目名称'
        income_ws.cell(row=1, column=2).value = '指标A'
        income_ws.cell(row=1, column=3).value = '指标B'
        income_ws.cell(row=1, column=14).value = '字段1'
        income_ws.cell(row=1, column=15).value = '字段2'

        cost_ws.cell(row=1, column=1).value = '项目名称'
        cost_ws.cell(row=1, column=11).value = '成本A'
        cost_ws.cell(row=1, column=12).value = '成本B'

        wb.save(path)

    def _write_realistic_template_xlsx(self, path):
        wb = Workbook()
        income_ws = wb.active
        income_ws.title = '收益测算表'
        cost_ws = wb.create_sheet('成本汇总表')

        cost_headers = {
            1: '序号',
            2: '项目所在地',
            3: '项目名称',
            4: '项目容量',
            5: '电压等级',
            6: '机型',
            7: '单机容量',
            8: '风机台数',
            9: '建设投资',
            10: '单位千瓦投资',
            11: '成本A',
            12: '成本B',
        }
        for col, header in cost_headers.items():
            cost_ws.cell(row=1, column=col).value = header

        income_formula_headers = {
            1: '=成本汇总表!A1',
            2: '=成本汇总表!B1',
            3: '=成本汇总表!C1',
            4: '=成本汇总表!D1',
            5: '=成本汇总表!E1',
            6: '=成本汇总表!F1',
            7: '=成本汇总表!H1',
            8: '=成本汇总表!I1',
            9: '=成本汇总表!J1',
            10: '指标A',
            11: '指标B',
            14: '字段1',
            15: '字段2',
        }
        for col, header in income_formula_headers.items():
            income_ws.cell(row=1, column=col).value = header

        sample_rows = [
            ('其他项目A', '样例A', 101, 201),
            ('其他项目B', '样例B', 102, 202),
            ('其他项目C', '样例C', 103, 203),
        ]
        for row_index, (project_name, metric_value, cost_a, cost_b) in enumerate(sample_rows, start=2):
            income_ws.cell(row=row_index, column=1).value = row_index - 1
            income_ws.cell(row=row_index, column=3).value = f'=成本汇总表!C{row_index}'
            income_ws.cell(row=row_index, column=10).value = metric_value
            income_ws.cell(row=row_index, column=11).value = f'未选指标{row_index}'
            income_ws.cell(row=row_index, column=14).value = row_index * 10
            income_ws.cell(row=row_index, column=15).value = row_index * 20

            cost_ws.cell(row=row_index, column=1).value = row_index - 1
            cost_ws.cell(row=row_index, column=3).value = project_name
            cost_ws.cell(row=row_index, column=11).value = cost_a
            cost_ws.cell(row=row_index, column=12).value = cost_b

        wb.save(path)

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

    def _create_project_with_two_versions(self, headers):
        home_v1 = [{'header': '指标A', 'value': 'A1'}, {'header': '指标B', 'value': 10}]
        profit_v1 = {'headers': ['字段1', '字段2'], 'rows': [[1, 2], [3, 4]]}
        cost_v1 = [{'header': '成本A', 'value': 100}, {'header': '成本B', 'value': 200}]

        created = self.client.post(
            '/api/projects',
            json={'name': '项目A', 'data': {'home_metrics': home_v1, 'profit_details': profit_v1, 'cost_details': cost_v1}},
            headers=headers
        )
        self.assertEqual(201, created.status_code)
        project_id = created.get_json()['id']

        home_v2 = [{'header': '指标A', 'value': 'A2'}, {'header': '指标B', 'value': 20}]
        profit_v2 = {'headers': ['字段1', '字段2'], 'rows': [[11, 12], [13, 14]]}
        cost_v2 = [{'header': '成本A', 'value': 101}, {'header': '成本B', 'value': 201}]

        updated = self.client.put(
            f'/api/projects/{project_id}',
            json={'data': {'home_metrics': home_v2, 'profit_details': profit_v2, 'cost_details': cost_v2}},
            headers=headers
        )
        self.assertEqual(200, updated.status_code)
        self.assertEqual(2, updated.get_json().get('version'))

        return {
            'project_id': project_id,
            'v1': {'home': home_v1, 'profit': profit_v1, 'cost': cost_v1},
            'v2': {'home': home_v2, 'profit': profit_v2, 'cost': cost_v2},
        }

    def test_export_excel_requires_selection(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)
        created = self.client.post('/api/projects', json={'name': '项目A'}, headers=headers)
        self.assertEqual(201, created.status_code)
        project_id = created.get_json()['id']

        res = self.client.post(f'/api/projects/{project_id}/export-excel', json={}, headers=headers)
        self.assertEqual(400, res.status_code)

    def test_export_excel_returns_xlsx_with_selected_values(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        ctx = self._create_project_with_two_versions(headers)
        project_id = ctx['project_id']

        payload = {
            'home_metrics': {'versions': [1, 2], 'keys': ['指标A']},
            'profit_details': {'versions': [2]},
            'cost_details': {'versions': [1, 2], 'keys': ['成本A']}
        }
        res = self.client.post(f'/api/projects/{project_id}/export-excel', json=payload, headers=headers)
        self.assertEqual(200, res.status_code)
        self.assertTrue(res.headers['Content-Type'].startswith(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ))

        wb = load_workbook(io.BytesIO(res.data))
        self.assertIn('收益测算表', wb.sheetnames)
        self.assertIn('成本汇总表', wb.sheetnames)
        self.assertIn('收益测算表(V1)', wb.sheetnames)
        self.assertIn('成本汇总表(V1)', wb.sheetnames)

        income_v2 = wb['收益测算表']
        self.assertEqual('项目A', income_v2.cell(row=2, column=1).value)
        self.assertEqual('A2', income_v2.cell(row=2, column=2).value)
        self.assertEqual(11, income_v2.cell(row=2, column=14).value)
        self.assertEqual(13, income_v2.cell(row=2, column=25).value)

        income_v1 = wb['收益测算表(V1)']
        self.assertEqual('项目A', income_v1.cell(row=2, column=1).value)
        self.assertEqual('A1', income_v1.cell(row=2, column=2).value)
        self.assertIsNone(income_v1.cell(row=2, column=14).value)
        self.assertIsNone(income_v1.cell(row=2, column=25).value)

        cost_v2 = wb['成本汇总表']
        self.assertEqual('项目A', cost_v2.cell(row=2, column=1).value)
        self.assertEqual(101, cost_v2.cell(row=2, column=11).value)

        cost_v1 = wb['成本汇总表(V1)']
        self.assertEqual('项目A', cost_v1.cell(row=2, column=1).value)
        self.assertEqual(100, cost_v1.cell(row=2, column=11).value)

    def test_export_excel_uses_timestamp_name_and_current_version_in_filename(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        ctx = self._create_project_with_two_versions(headers)
        project_id = ctx['project_id']

        res = self.client.post(
            f'/api/projects/{project_id}/export-excel',
            json={'home_metrics': {'versions': [2], 'keys': ['指标A']}},
            headers=headers
        )
        self.assertEqual(200, res.status_code)

        content_disposition = res.headers.get('Content-Disposition', '')
        filename_match = None
        for item in content_disposition.split(';'):
            text = item.strip()
            if text.lower().startswith("filename*=utf-8''"):
                filename_match = unquote(text.split("''", 1)[1])
                break
            if text.lower().startswith('filename='):
                filename_match = text.split('=', 1)[1].strip('"')
        self.assertIsNotNone(filename_match)
        self.assertRegex(filename_match, r'^\d{14}_项目A_V2\.xlsx$')

    def test_export_excel_partial_selection_preserves_headers_and_clears_template_rows(self):
        self._write_realistic_template_xlsx(self.template_path)
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        ctx = self._create_project_with_two_versions(headers)
        project_id = ctx['project_id']

        res = self.client.post(
            f'/api/projects/{project_id}/export-excel',
            json={'home_metrics': {'versions': [2], 'keys': ['指标A']}},
            headers=headers
        )
        self.assertEqual(200, res.status_code)

        wb = load_workbook(io.BytesIO(res.data))
        self.assertEqual(['收益测算表'], wb.sheetnames)

        income_ws = wb['收益测算表']
        self.assertEqual('序号', income_ws['A1'].value)
        self.assertEqual('项目名称', income_ws['C1'].value)
        self.assertEqual('项目A', income_ws['C2'].value)
        self.assertIsNone(income_ws['A2'].value)
        self.assertEqual('A2', income_ws['J2'].value)
        self.assertIsNone(income_ws['K2'].value)
        self.assertIsNone(income_ws['C3'].value)
        self.assertIsNone(income_ws['C4'].value)


if __name__ == '__main__':
    unittest.main()
