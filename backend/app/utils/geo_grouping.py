import json
import os
import re


def _normalize(s):
    return str(s or '').strip()


def _normalize_compact(s):
    return re.sub(r'\s+', '', _normalize(s))


def _strip_admin_suffix(name):
    s = _normalize(name)
    if not s:
        return ''
    s = re.sub(r'(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区)$', '', s)
    s = re.sub(r'(自治州|地区|盟|市)$', '', s)
    s = re.sub(r'(区|县|旗|镇|乡|街道|苏木)$', '', s)
    return s.strip()


LEVEL1_IN = '湖南省内项目'
LEVEL1_OUT = '湖南省外项目'
LEVEL1_UNKNOWN = '未识别'

HUNAN_PROVINCE = '湖南省'
HUNAN_PREFECTURES = [
    '长沙市',
    '株洲市',
    '湘潭市',
    '衡阳市',
    '邵阳市',
    '岳阳市',
    '常德市',
    '张家界市',
    '益阳市',
    '郴州市',
    '永州市',
    '怀化市',
    '娄底市',
    '湘西土家族苗族自治州',
]

_HUNAN_PREFECTURE_BASE = {_strip_admin_suffix(n): n for n in HUNAN_PREFECTURES}
_CITY_NAME_TO_PROVINCE = None
_PROVINCE_NAMES = None
_PROVINCE_KEYS = None
_CITY_KEYS = None


def _project_root():
    here = os.path.abspath(os.path.dirname(__file__))
    return os.path.abspath(os.path.join(here, '..', '..', '..'))


def _load_region_maps():
    global _CITY_NAME_TO_PROVINCE, _PROVINCE_NAMES, _PROVINCE_KEYS, _CITY_KEYS
    if _CITY_NAME_TO_PROVINCE is not None:
        return
    city_map = {}
    province_names = []

    root = _project_root()
    city_json = os.path.join(root, 'frontend', 'src', 'utils', 'regionData', 'city.json')
    province_json = os.path.join(root, 'frontend', 'src', 'utils', 'regionData', 'one-level-map.json')

    if os.path.isfile(province_json):
        try:
            with open(province_json, 'r', encoding='utf-8') as f:
                obj = json.load(f) or {}
            for v in obj.values():
                name = _normalize((v or {}).get('name'))
                if name:
                    province_names.append(name)
        except Exception:
            province_names = []

    if os.path.isfile(city_json) and province_names:
        try:
            with open(city_json, 'r', encoding='utf-8') as f:
                city_obj = json.load(f) or {}
            prov_obj = {}
            try:
                with open(province_json, 'r', encoding='utf-8') as f:
                    prov_obj = json.load(f) or {}
            except Exception:
                prov_obj = {}

            for code, city_name in (city_obj or {}).items():
                c = _normalize(city_name)
                if not c:
                    continue
                province_code = str(code)[:2] + '0000'
                province = _normalize((prov_obj.get(province_code) or {}).get('name'))
                if not province:
                    continue
                city_map[c] = province
                base = _strip_admin_suffix(c)
                if base:
                    city_map[base] = province
        except Exception:
            city_map = {}

    _CITY_NAME_TO_PROVINCE = city_map
    _PROVINCE_NAMES = province_names
    _PROVINCE_KEYS = sorted(set(province_names), key=lambda x: len(x), reverse=True)
    _CITY_KEYS = sorted([k for k in city_map.keys() if len(k) >= 2], key=lambda x: len(x), reverse=True)


def get_project_location_raw_from_home_metrics(home_metrics):
    rows = home_metrics if isinstance(home_metrics, list) else []
    city = ''
    district = ''
    legacy = ''
    for m in rows:
        if not isinstance(m, dict):
            continue
        h = _normalize(m.get('header'))
        if h == '城市':
            city = _normalize(m.get('value'))
            continue
        if h in ('市县区', '区县', '市/县/区'):
            district = _normalize(m.get('value'))
            continue
        if h == '项目所在地':
            legacy = _normalize(m.get('value'))
            continue
    if city or district:
        return ' '.join([p for p in [city, district] if p]).strip()
    return legacy


def classify_geo_location(location_raw):
    _load_region_maps()
    raw = _normalize_compact(location_raw)
    if not raw:
        return {'level1': LEVEL1_UNKNOWN, 'level2': '未填写所在地'}

    province_from_text = _match_province_name(raw)
    hunan_city = _match_hunan_prefecture(raw)

    if '湖南' in raw or province_from_text == HUNAN_PROVINCE:
        return {'level1': LEVEL1_IN, 'level2': hunan_city or '未识别市'}

    if province_from_text and province_from_text != HUNAN_PROVINCE:
        return {'level1': LEVEL1_OUT, 'level2': province_from_text}

    matched_city, province_from_city = _match_province_from_city(raw)
    if province_from_city == HUNAN_PROVINCE:
        city = _normalize_hunan_prefecture_title(matched_city) or '未识别市'
        return {'level1': LEVEL1_IN, 'level2': city}
    if province_from_city:
        return {'level1': LEVEL1_OUT, 'level2': province_from_city}

    return {'level1': LEVEL1_UNKNOWN, 'level2': '未识别省份/城市'}


def _match_province_name(raw):
    s = _normalize_compact(raw)
    if not s:
        return ''
    for name in _PROVINCE_KEYS or []:
        if name and name in s:
            return name
    return ''


def _match_hunan_prefecture(raw):
    s = _normalize_compact(raw)
    if not s:
        return ''
    for base, full in _HUNAN_PREFECTURE_BASE.items():
        if base and base in s:
            return full
    return ''


def _extract_name_token(raw):
    s = _normalize_compact(raw)
    if not s:
        return ''
    cleaned = re.sub(r'[，,;；/\\|]', ' ', s)
    cleaned = re.sub(r'(中国|中华人民共和国)', ' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    first = (cleaned.split(' ')[0] if cleaned else '') or ''
    return _strip_admin_suffix(first)


def _match_province_from_city(raw):
    s = _normalize_compact(raw)
    if not s:
        return '', ''
    for city_key in _CITY_KEYS or []:
        if city_key and city_key in s:
            province = _CITY_NAME_TO_PROVINCE.get(city_key) if _CITY_NAME_TO_PROVINCE else ''
            if province:
                return city_key, province
    token = _extract_name_token(s)
    if token and _CITY_NAME_TO_PROVINCE:
        province = _CITY_NAME_TO_PROVINCE.get(token) or _CITY_NAME_TO_PROVINCE.get(_strip_admin_suffix(token)) or ''
        if province:
            return token, province
    return '', ''


def _normalize_hunan_prefecture_title(name):
    n = _normalize(name)
    if not n:
        return ''
    base = _strip_admin_suffix(n)
    if base in _HUNAN_PREFECTURE_BASE:
        return _HUNAN_PREFECTURE_BASE[base]
    if n.endswith(('自治州', '地区', '盟')):
        return n
    if n.endswith('市'):
        return n
    return (base + '市') if base else n

