from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required

from ..utils.region_cost_kw_avg_service import get_region_cost_kw_averages, get_region_cost_kw_averages_by_regions


stats_bp = Blueprint('stats', __name__, url_prefix='/api/stats')


@stats_bp.route('/region-cost-kw-averages', methods=['POST'])
@jwt_required()
def region_cost_kw_averages():
    data = request.get_json() or {}
    grouping_scheme = data.get('grouping_scheme') or 'geo'
    regions = data.get('regions')
    if isinstance(regions, list) and regions:
        payload = get_region_cost_kw_averages_by_regions(regions, grouping_scheme=grouping_scheme)
        return jsonify(payload)
    locations = data.get('locations')
    if locations is None:
        locations = [data.get('location_raw')]
    if not isinstance(locations, list):
        return jsonify({'error': 'locations 必须为数组'}), 400
    payload = get_region_cost_kw_averages(locations, grouping_scheme=grouping_scheme)
    return jsonify(payload)
