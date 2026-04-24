import io
import unittest

from openpyxl import load_workbook

from app import create_app, db
from config import Config


class TestConfig(Config):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True
    JWT_SECRET_KEY = 'test-secret'


class CompareExportExcelTestCase(unittest.TestCase):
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

    def test_export_table_xlsx_returns_workbook_with_merges(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        payload = {
            'sheetName': '对比分析导出',
            'blocks': [
                {
                    'startRowGap': 0,
                    'colCount': 4,
                    'rows': [
                        [{'v': 'A'}, {'v': 'B'}, {'v': 'C'}, {'v': 'D'}],
                        [{'v': 'R1'}, {'v': 1}, {'v': 2}, {'v': 3}],
                        [{'v': 'R2'}, {'v': 4}, {'v': 5}, {'v': 6}],
                    ],
                    'merges': [{'r1': 1, 'c1': 1, 'r2': 1, 'c2': 2}],
                    'colWidths': [100, 120, 120, 120],
                }
            ],
        }

        res = self.client.post('/api/compare/export-table-xlsx', json=payload, headers=headers)
        self.assertEqual(200, res.status_code)
        self.assertTrue(res.headers['Content-Type'].startswith(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ))

        wb = load_workbook(io.BytesIO(res.data))
        self.assertIn('对比分析导出', wb.sheetnames)
        ws = wb['对比分析导出']

        self.assertEqual('A', ws.cell(row=1, column=1).value)
        self.assertIsNone(ws.cell(row=1, column=2).value)
        self.assertEqual('R2', ws.cell(row=3, column=1).value)
        self.assertEqual(5, ws.cell(row=3, column=3).value)
        self.assertTrue(any(str(rng) == 'A1:B1' for rng in ws.merged_cells.ranges))

    def test_export_table_xlsx_allows_large_col_count(self):
        self.assertEqual(201, self._register('admin1', 'password').status_code)
        token = self._login_token('admin1', 'password')
        headers = self._auth_headers(token)

        col_count = 300
        payload = {
            'sheetName': '对比分析导出',
            'blocks': [
                {
                    'startRowGap': 0,
                    'colCount': col_count,
                    'rows': [
                        [{'v': 'H'}] + [{'v': None}] * (col_count - 1),
                        [{'v': 'R1'}] + [{'v': 1}] * (col_count - 1),
                    ],
                    'merges': [{'r1': 1, 'c1': 1, 'r2': 1, 'c2': 2}],
                }
            ],
        }

        res = self.client.post('/api/compare/export-table-xlsx', json=payload, headers=headers)
        self.assertEqual(200, res.status_code)


if __name__ == '__main__':
    unittest.main()
