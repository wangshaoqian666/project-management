import unittest
import os

from openpyxl import load_workbook

from app.routes.import_data import extract_template_projects


def _headers(cost_details):
    return [it.get('header') for it in (cost_details or []) if isinstance(it, dict)]


class ImportTemplateV3CostColumnsTestCase(unittest.TestCase):
    def test_import_template_v3_cost_columns_headers_and_order(self):
        fixture_path = os.path.join(
            os.path.dirname(__file__),
            'fixtures',
            '湖南资源摸排成本估算（模板文件V3）.xlsx'
        )
        wb = load_workbook(fixture_path, data_only=False)
        projects = extract_template_projects(wb)
        self.assertTrue(len(projects) >= 1)

        cost_details = projects[0].get('cost') or []
        hs = _headers(cost_details)

        self.assertIn('汇集站分摊费（万元）', hs)
        self.assertIn('外线分摊费（万元）', hs)
        self.assertIn('资源费（万元）', hs)

        unseen_candidates = [
            '不可预见费（万元）',
            '不可预见费',
            '不可预计费（万元）',
            '不可预计费',
        ]
        idx_unseen = None
        for c in unseen_candidates:
            if c in hs:
                idx_unseen = hs.index(c)
                break
        self.assertIsNotNone(idx_unseen, '未找到不可预见费/不可预计费表头')

        idx_hub = hs.index('汇集站分摊费（万元）')
        idx_line = hs.index('外线分摊费（万元）')
        idx_res = hs.index('资源费（万元）')

        self.assertLess(idx_unseen, idx_hub)
        self.assertLess(idx_hub, idx_line)
        self.assertLess(idx_line, idx_res)


if __name__ == '__main__':
    unittest.main()
