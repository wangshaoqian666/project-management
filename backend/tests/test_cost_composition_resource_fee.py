import unittest

from app.utils.cost_composition import build_cost_composition_rows


class CostCompositionResourceFeeTestCase(unittest.TestCase):
    def test_unit_kw_cost_wo_turbine_and_tower(self):
        home_metrics = [
            {'header': '项目容量', 'value': 10},
        ]
        cost_details = [
            {'header': '风机（万元）', 'value': 200},
            {'header': '塔筒（万元）', 'value': 50},
            {'header': '清障（万元）', 'value': 100},
            {'header': '建设投资（万元）', 'value': 1000},
        ]

        rows = build_cost_composition_rows(cost_details, home_metrics)
        derived = next((r for r in rows if r.get('rowType') == 'derived' and r.get('item') == '去除风机、塔筒单位千瓦造价（元/kW）'), None)
        self.assertIsNotNone(derived)
        self.assertEqual(10, derived.get('totalWan'))

    def test_resource_fee_default_zero_and_order(self):
        home_metrics = [
            {'header': '项目容量', 'value': 10},
            {'header': '风机台数', 'value': 5},
        ]
        cost_details = [
            {'header': '清障（万元）', 'value': 100},
            {'header': '不可预见费（万元）', 'value': 200},
            {'header': '建设投资（万元）', 'value': 300},
        ]

        rows = build_cost_composition_rows(cost_details, home_metrics)
        items = [r.get('item') for r in rows if r.get('rowType') == 'item']

        self.assertIn('资源费', items)
        self.assertIn('汇集站分摊费', items)
        self.assertIn('外线分摊费', items)
        self.assertIn('清障', items)
        self.assertIn('不可预见费', items)
        self.assertLess(items.index('清障'), items.index('不可预见费'))
        self.assertLess(items.index('不可预见费'), items.index('汇集站分摊费'))
        self.assertLess(items.index('汇集站分摊费'), items.index('外线分摊费'))
        self.assertLess(items.index('外线分摊费'), items.index('资源费'))

        rf = next((r for r in rows if r.get('item') == '资源费'), None)
        self.assertIsNotNone(rf)
        self.assertEqual(0, rf.get('totalWan'))
        self.assertEqual(0, rf.get('kwIndicatorYuanPerKw'))

        hub = next((r for r in rows if r.get('item') == '汇集站分摊费'), None)
        self.assertIsNotNone(hub)
        self.assertEqual(0, hub.get('totalWan'))
        self.assertEqual(0, hub.get('kwIndicatorYuanPerKw'))

        outline = next((r for r in rows if r.get('item') == '外线分摊费'), None)
        self.assertIsNotNone(outline)
        self.assertEqual(0, outline.get('totalWan'))
        self.assertEqual(0, outline.get('kwIndicatorYuanPerKw'))

    def test_total_wan_uses_item_sum_including_resource_fee(self):
        home_metrics = [
            {'header': '项目容量', 'value': 10},
            {'header': '风机台数', 'value': 5},
        ]
        cost_details = [
            {'header': '清障（万元）', 'value': 100},
            {'header': '资源费（万元）', 'value': 500},
            {'header': '不可预见费（万元）', 'value': 200},
            {'header': '建设投资（万元）', 'value': 1000},
        ]

        rows = build_cost_composition_rows(cost_details, home_metrics)
        total = next((r for r in rows if r.get('item') == '合计'), None)
        self.assertIsNotNone(total)
        self.assertEqual(800, total.get('totalWan'))


if __name__ == '__main__':
    unittest.main()
