from collections import defaultdict
from datetime import datetime

from sqlalchemy import and_, or_, tuple_

from .. import db
from ..models import ProjectVersion, RegionCostKwAvg
from .cost_composition import build_cost_composition_rows
from .geo_grouping import classify_geo_location, get_project_location_raw_from_home_metrics


def _resolve_region(grouping_scheme, location_raw):
    scheme = str(grouping_scheme or 'geo').strip() or 'geo'
    if scheme != 'geo':
        return None
    result = classify_geo_location(location_raw)
    level1 = str(result.get('level1') or '').strip()
    level2 = str(result.get('level2') or '').strip()
    if not level1 or not level2:
        return None
    return {'grouping_scheme': scheme, 'level1': level1, 'level2': level2}


def _region_tuple(grouping_scheme, level1, level2):
    return str(grouping_scheme or 'geo').strip() or 'geo', str(level1 or '').strip(), str(level2 or '').strip()


def _row_value_for_avg(row):
    if not isinstance(row, dict):
        return None
    row_type = row.get('rowType')
    if row_type == 'derived':
        return row.get('totalWan')
    return row.get('kwIndicatorYuanPerKw')


def rebuild_region_cost_kw_averages(grouping_scheme='geo', target_regions=None):
    scheme = str(grouping_scheme or 'geo').strip() or 'geo'
    target_set = None
    if target_regions:
        target_set = {
            _region_tuple(scheme, region.get('level1'), region.get('level2'))
            for region in target_regions
            if isinstance(region, dict)
        }
        target_set = {it for it in target_set if it[1] and it[2]}
        if not target_set:
            return 0

    sums = defaultdict(float)
    counts = defaultdict(int)

    versions = ProjectVersion.query.with_entities(ProjectVersion.id, ProjectVersion.data).all()
    matched_region_keys = set()
    for version_id, data in versions:
        data_obj = data if isinstance(data, dict) else {}
        home_metrics = data_obj.get('home_metrics')
        cost_details = data_obj.get('cost_details')
        location_raw = get_project_location_raw_from_home_metrics(home_metrics)
        region = _resolve_region(scheme, location_raw)
        if not region:
            continue
        region_key = _region_tuple(scheme, region.get('level1'), region.get('level2'))
        if target_set is not None and region_key not in target_set:
            continue
        matched_region_keys.add(region_key)
        rows = build_cost_composition_rows(cost_details, home_metrics)
        for row in rows:
            item = str(row.get('item') or '').strip()
            value = _row_value_for_avg(row)
            if not item or value is None:
                continue
            key = (*region_key, item)
            sums[key] += float(value)
            counts[key] += 1

    delete_regions = target_set if target_set is not None else {
        (r.grouping_scheme, r.level1, r.level2)
        for r in db.session.query(
            RegionCostKwAvg.grouping_scheme,
            RegionCostKwAvg.level1,
            RegionCostKwAvg.level2
        ).filter_by(grouping_scheme=scheme).all()
    }

    if target_set is not None:
        delete_regions = delete_regions.union(matched_region_keys)

    if delete_regions:
        filters = [
            and_(
                RegionCostKwAvg.grouping_scheme == region_scheme,
                RegionCostKwAvg.level1 == level1,
                RegionCostKwAvg.level2 == level2
            )
            for region_scheme, level1, level2 in delete_regions
            if level1 and level2
        ]
        if filters:
            RegionCostKwAvg.query.filter(or_(*filters)).delete(synchronize_session=False)

    now = datetime.utcnow()
    created = 0
    for key, total in sums.items():
        region_scheme, level1, level2, item = key
        count = counts.get(key) or 0
        if count <= 0:
            continue
        avg_value = total / count
        db.session.add(RegionCostKwAvg(
            grouping_scheme=region_scheme,
            level1=level1,
            level2=level2,
            item=item,
            avg_value=avg_value,
            sample_count=count,
            updated_at=now
        ))
        created += 1

    db.session.commit()
    return created


def get_region_cost_kw_averages(location_raws, grouping_scheme='geo'):
    scheme = str(grouping_scheme or 'geo').strip() or 'geo'
    rows = location_raws if isinstance(location_raws, list) else [location_raws]
    resolved_locations = []
    regions = []
    seen = set()
    region_pairs = []
    for raw in rows:
        region = _resolve_region(scheme, raw)
        if not region:
            resolved_locations.append({'location_raw': raw, 'region_key': None, 'level1': None, 'level2': None})
            continue
        resolved_locations.append({
            'location_raw': raw,
            'region_key': f"{region['level1']}__{region['level2']}",
            'level1': region['level1'],
            'level2': region['level2']
        })
        key = _region_tuple(scheme, region.get('level1'), region.get('level2'))
        if key in seen:
            continue
        seen.add(key)
        regions.append(region)
        region_pairs.append((region['level1'], region['level2']))

    result = []
    if regions:
        all_rows = (
            RegionCostKwAvg.query
            .filter(RegionCostKwAvg.grouping_scheme == scheme)
            .filter(tuple_(RegionCostKwAvg.level1, RegionCostKwAvg.level2).in_(region_pairs))
            .all()
        )
        grouped = defaultdict(list)
        for r in all_rows:
            grouped[(r.level1, r.level2)].append(r)

        for region in regions:
            key = (region['level1'], region['level2'])
            region_rows = grouped.get(key) or []
            averages = {
                row.item: {
                    'avg_value': row.avg_value,
                    'sample_count': row.sample_count
                }
                for row in region_rows
            }
            result.append({
                'grouping_scheme': scheme,
                'level1': region['level1'],
                'level2': region['level2'],
                'region_key': f"{region['level1']}__{region['level2']}",
                'averages': averages
            })
    return {'regions': result, 'resolved_locations': resolved_locations}


def get_region_cost_kw_averages_by_regions(regions, grouping_scheme='geo'):
    scheme = str(grouping_scheme or 'geo').strip() or 'geo'
    input_regions = regions if isinstance(regions, list) else []
    pairs = []
    uniq = set()
    for r in input_regions:
        if not isinstance(r, dict):
            continue
        level1 = str(r.get('level1') or '').strip()
        level2 = str(r.get('level2') or '').strip()
        if not level1 or not level2:
            continue
        k = (level1, level2)
        if k in uniq:
            continue
        uniq.add(k)
        pairs.append(k)

    if not pairs:
        return {'regions': [], 'resolved_locations': []}

    all_rows = (
        RegionCostKwAvg.query
        .filter(RegionCostKwAvg.grouping_scheme == scheme)
        .filter(tuple_(RegionCostKwAvg.level1, RegionCostKwAvg.level2).in_(pairs))
        .all()
    )

    grouped = defaultdict(list)
    for r in all_rows:
        grouped[(r.level1, r.level2)].append(r)

    out = []
    for level1, level2 in pairs:
        region_rows = grouped.get((level1, level2)) or []
        averages = {
            row.item: {
                'avg_value': row.avg_value,
                'sample_count': row.sample_count
            }
            for row in region_rows
        }
        out.append({
            'grouping_scheme': scheme,
            'level1': level1,
            'level2': level2,
            'region_key': f'{level1}__{level2}',
            'averages': averages
        })

    return {'regions': out, 'resolved_locations': []}
