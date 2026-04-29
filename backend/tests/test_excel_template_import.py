import unittest
from openpyxl import Workbook

from app.routes.import_data import extract_template_projects


class ExcelTemplateImportTests(unittest.TestCase):
    def _build_workbook(self):
        wb = Workbook()
        ws_income = wb.active
        ws_income.title = '收益测算表'
        ws_cost = wb.create_sheet('成本汇总表')
        ws_land = wb.create_sheet('用地')

        income_headers = {}
        for col in range(1, 37):
            income_headers[col] = f'收益字段{col}'
            ws_income.cell(row=1, column=col, value=income_headers[col])
        ws_income.cell(row=1, column=4, value='项目名称')
        ws_income.cell(row=1, column=2, value='首页字段B')
        ws_income.cell(row=1, column=13, value='首页字段M')
        ws_income.cell(row=1, column=14, value='利润字段1')
        ws_income.cell(row=1, column=24, value='利润字段12')

        ws_income.cell(row=2, column=4, value='项目A')
        for col in range(2, 14):
            if col == 4:
                continue
            ws_income.cell(row=2, column=col, value=f'A-首页-{col}')
        for col in range(14, 25):
            ws_income.cell(row=2, column=col, value=f'A-利润1-{col}')
        for idx, col in enumerate(range(25, 36), start=1):
            ws_income.cell(row=2, column=col, value=f'A-利润2-{idx}')

        ws_income.cell(row=3, column=4, value='项目B')
        for col in range(2, 14):
            if col == 4:
                continue
            ws_income.cell(row=3, column=col, value=f'B-首页-{col}')
        for col in range(14, 25):
            ws_income.cell(row=3, column=col, value=f'B-利润1-{col}')
        for idx, col in enumerate(range(25, 36), start=1):
            ws_income.cell(row=3, column=col, value=f'B-利润2-{idx}')

        for col in range(1, 43):
            ws_cost.cell(row=1, column=col, value=f'成本字段{col}')
        ws_cost.cell(row=1, column=3, value='项目名称')
        ws_cost.cell(row=1, column=11, value='成本字段K')
        ws_cost.cell(row=1, column=41, value='成本字段AO')
        ws_cost.cell(row=1, column=40, value='资源费(万元)')
        ws_cost.cell(row=1, column=42, value='备注')

        ws_cost.cell(row=2, column=3, value='项目A')
        for col in range(11, 43):
            ws_cost.cell(row=2, column=col, value=f'A-成本-{col}')

        ws_cost.cell(row=3, column=3, value='项目B')
        for col in range(11, 43):
            ws_cost.cell(row=3, column=col, value=f'B-成本-{col}')

        ws_land.cell(row=1, column=1, value='不使用的分页')
        return wb

    def test_extract_template_projects_by_headers_and_columns(self):
        wb = self._build_workbook()
        projects = extract_template_projects(wb)

        self.assertEqual(2, len(projects))
        project_a = projects[0]
        self.assertEqual('项目A', project_a['name'])

        self.assertEqual(12, len(project_a['overview']))
        self.assertEqual('A-首页-2', project_a['overview'][0]['value'])
        self.assertEqual('A-首页-13', project_a['overview'][-1]['value'])

        self.assertEqual(11, len(project_a['profit_headers']))
        self.assertEqual(2, len(project_a['profit_rows']))
        self.assertEqual(11, len(project_a['profit_rows'][0]))
        self.assertEqual(11, len(project_a['profit_rows'][1]))
        self.assertEqual('A-利润1-14', project_a['profit_rows'][0][0])
        self.assertEqual('A-利润1-24', project_a['profit_rows'][0][-1])
        self.assertEqual('A-利润2-1', project_a['profit_rows'][1][0])
        self.assertEqual('A-利润2-11', project_a['profit_rows'][1][-1])

        self.assertEqual(34, len(project_a['cost']))
        self.assertEqual('A-成本-11', project_a['cost'][0]['value'])
        self.assertEqual('A-成本-42', project_a['cost'][-1]['value'])
        self.assertTrue(any(item.get('header') == '资源费（万元）' for item in project_a['cost']))
        self.assertTrue(any(item.get('header') == '汇集站分摊费（万元）' for item in project_a['cost']))
        self.assertTrue(any(item.get('header') == '外线分摊费（万元）' for item in project_a['cost']))

    def test_missing_cost_row_returns_empty_cost_values(self):
        wb = self._build_workbook()
        ws_cost = wb['成本汇总表']
        ws_cost.delete_rows(2, 2)

        projects = extract_template_projects(wb)
        project_a = projects[0]
        self.assertEqual('项目A', project_a['name'])
        self.assertEqual(34, len(project_a['cost']))
        for it in project_a['cost']:
            if it.get('header') in ('汇集站分摊费（万元）', '外线分摊费（万元）'):
                self.assertEqual(0, it.get('value'))
            else:
                self.assertIsNone(it.get('value'))

    def test_formula_headers_can_resolve_project_name(self):
        wb = self._build_workbook()
        ws_income = wb['收益测算表']
        for col in range(1, 37):
            ws_income.cell(row=1, column=col, value=f'=成本汇总表!{ws_income.cell(row=1, column=col).coordinate}')
        ws_income.cell(row=2, column=3, value='项目A')
        ws_income.cell(row=3, column=3, value='项目B')

        projects = extract_template_projects(wb)
        self.assertEqual(2, len(projects))
        self.assertEqual('项目A', projects[0]['name'])

    def test_resource_fee_is_canonical_and_before_remark(self):
        wb = self._build_workbook()
        ws_cost = wb['成本汇总表']
        ws_cost.cell(row=1, column=40, value='  资源费 （万元） ')
        ws_cost.cell(row=1, column=42, value='  备  注 ')

        projects = extract_template_projects(wb)
        project_a = projects[0]
        headers = [it.get('header') for it in project_a.get('cost') or []]
        self.assertIn('资源费（万元）', headers)
        self.assertIn('备注', headers)
        self.assertLess(headers.index('资源费（万元）'), headers.index('备注'))

    def test_profit_details_can_parse_multiple_price_groups(self):
        wb = Workbook()
        ws_income = wb.active
        ws_income.title = '收益测算表'
        ws_cost = wb.create_sheet('成本汇总表')

        ws_income.cell(row=1, column=4, value='项目名称')
        for col in range(2, 14):
            if col == 4:
                continue
            ws_income.cell(row=1, column=col, value=f'首页字段{col}')

        group_size = 11
        groups = 3
        start_col = 14
        for g in range(groups):
            base = start_col + g * group_size
            ws_income.cell(row=1, column=base, value='电价(元/kWh)')
            for i in range(1, group_size):
                ws_income.cell(row=1, column=base + i, value=f'字段{g + 1}-{i + 1}')

        ws_income.cell(row=2, column=4, value='项目A')
        for col in range(2, 14):
            if col == 4:
                continue
            ws_income.cell(row=2, column=col, value=f'A-首页-{col}')

        for g in range(groups):
            base = start_col + g * group_size
            ws_income.cell(row=2, column=base, value=0.30 + 0.01 * g)
            for i in range(1, group_size):
                ws_income.cell(row=2, column=base + i, value=f'A-利润{g + 1}-{i + 1}')

        for col in range(1, 20):
            ws_cost.cell(row=1, column=col, value=f'成本字段{col}')
        ws_cost.cell(row=1, column=3, value='项目名称')
        ws_cost.cell(row=1, column=11, value='成本字段K')
        ws_cost.cell(row=1, column=19, value='备注')
        ws_cost.cell(row=1, column=18, value='资源费(万元)')

        ws_cost.cell(row=2, column=3, value='项目A')
        for col in range(11, 20):
            ws_cost.cell(row=2, column=col, value=f'A-成本-{col}')

        projects = extract_template_projects(wb)
        self.assertEqual(1, len(projects))
        project_a = projects[0]

        self.assertEqual(11, len(project_a['profit_headers']))
        self.assertEqual(groups, len(project_a['profit_rows']))
        self.assertEqual(0.30, project_a['profit_rows'][0][0])
        self.assertEqual(0.31, project_a['profit_rows'][1][0])
        self.assertEqual(0.32, project_a['profit_rows'][2][0])
        self.assertEqual('A-利润1-11', project_a['profit_rows'][0][-1])
        self.assertEqual('A-利润2-11', project_a['profit_rows'][1][-1])
        self.assertEqual('A-利润3-11', project_a['profit_rows'][2][-1])

    def test_profit_details_can_parse_merged_multirow_headers_v2(self):
        wb = Workbook()
        ws_income = wb.active
        ws_income.title = '收益测算表'
        ws_cost = wb.create_sheet('成本汇总表')

        ws_income.cell(row=1, column=4, value='项目名称')
        ws_income.cell(row=1, column=2, value='城市')
        ws_income.cell(row=1, column=3, value='市县区')
        for col in range(5, 23):
            ws_income.cell(row=1, column=col, value=f'首页字段{col}')

        group_size = 11
        group1_start = 23
        group2_start = group1_start + group_size

        ws_income.cell(row=1, column=group1_start, value='电价0.32元/kWh')
        ws_income.merge_cells(start_row=1, start_column=group1_start, end_row=1, end_column=group1_start + group_size - 1)
        ws_income.cell(row=1, column=group2_start, value='电价0.33元/kWh')
        ws_income.merge_cells(start_row=1, start_column=group2_start, end_row=1, end_column=group2_start + group_size - 1)

        def fill_group_headers(base_col):
            ws_income.cell(row=2, column=base_col, value='全投税后收益率')
            ws_income.merge_cells(start_row=2, start_column=base_col, end_row=3, end_column=base_col)
            ws_income.cell(row=2, column=base_col + 1, value='资本金收益率')
            ws_income.merge_cells(start_row=2, start_column=base_col + 1, end_row=3, end_column=base_col + 1)

            ws_income.cell(row=2, column=base_col + 2, value='7%反算')
            ws_income.merge_cells(start_row=2, start_column=base_col + 2, end_row=2, end_column=base_col + 4)
            ws_income.cell(row=2, column=base_col + 5, value='6%反算')
            ws_income.merge_cells(start_row=2, start_column=base_col + 5, end_row=2, end_column=base_col + 7)
            ws_income.cell(row=2, column=base_col + 8, value='5.5%反算')
            ws_income.merge_cells(start_row=2, start_column=base_col + 8, end_row=2, end_column=base_col + 10)

            leaves = [
                ('销售价格(万元)', '销售利润(万元)', '销售单价(元/kW)'),
                ('销售价格(万元)', '销售利润(万元)', '销售单价(元/kW)'),
                ('销售价格(万元)', '销售利润(万元)', '销售单价(元/kW)'),
            ]
            col = base_col + 2
            for triple in leaves:
                for t in triple:
                    ws_income.cell(row=3, column=col, value=t)
                    col += 1

        fill_group_headers(group1_start)
        fill_group_headers(group2_start)

        ws_income.cell(row=4, column=4, value='项目A')
        ws_income.cell(row=4, column=2, value='永州')
        ws_income.cell(row=4, column=3, value='蓝山县')

        for i in range(group_size):
            ws_income.cell(row=4, column=group1_start + i, value=f'A-0.32-{i + 1}')
            ws_income.cell(row=4, column=group2_start + i, value=f'A-0.33-{i + 1}')

        for col in range(1, 25):
            ws_cost.cell(row=1, column=col, value=f'成本字段{col}')
        ws_cost.cell(row=1, column=3, value='项目名称')
        ws_cost.cell(row=1, column=11, value='成本字段K')
        ws_cost.cell(row=1, column=18, value='资源费(万元)')
        ws_cost.cell(row=1, column=19, value='备注')

        ws_cost.cell(row=2, column=3, value='项目A')
        for col in range(11, 20):
            ws_cost.cell(row=2, column=col, value=f'A-成本-{col}')

        projects = extract_template_projects(wb)
        self.assertEqual(1, len(projects))
        project_a = projects[0]

        self.assertEqual(12, len(project_a['profit_headers']))
        self.assertEqual('电价(元/kWh)', project_a['profit_headers'][0])
        self.assertIn('全投税后收益率', project_a['profit_headers'])
        self.assertIn('资本金收益率', project_a['profit_headers'])
        self.assertTrue(any('7%反算' in h and '销售价格' in h for h in project_a['profit_headers']))

        self.assertEqual(2, len(project_a['profit_rows']))
        self.assertEqual(12, len(project_a['profit_rows'][0]))
        self.assertEqual(0.32, project_a['profit_rows'][0][0])
        self.assertEqual(0.33, project_a['profit_rows'][1][0])
        self.assertEqual('A-0.32-1', project_a['profit_rows'][0][1])
        self.assertEqual('A-0.33-11', project_a['profit_rows'][1][-1])


if __name__ == '__main__':
    unittest.main()
