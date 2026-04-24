import unittest

from app.utils.geo_grouping import get_project_location_raw_from_home_metrics


class GeoGroupingLocationRawTests(unittest.TestCase):
    def test_location_raw_prefers_city_and_district(self):
        home_metrics = [
            {'header': '项目所在地', 'value': '旧口径'},
            {'header': '城市', 'value': '永州'},
            {'header': '市县区', 'value': '蓝山县'},
        ]
        self.assertEqual('永州 蓝山县', get_project_location_raw_from_home_metrics(home_metrics))

    def test_location_raw_falls_back_to_legacy(self):
        home_metrics = [
            {'header': '项目所在地', 'value': '永州'},
        ]
        self.assertEqual('永州', get_project_location_raw_from_home_metrics(home_metrics))


if __name__ == '__main__':
    unittest.main()

