from openpyxl import load_workbook

from app.routes.import_data import extract_template_projects


def main():
    path = r"D:\Trae_international_prj\04Economic Document Version Management System\1、湖南资源摸排成本估算（自动化V4）.xlsx"
    wb = load_workbook(path, data_only=True)
    projects = extract_template_projects(wb)
    print(f"projects={len(projects)}")
    for p in projects[:10]:
        name = p.get('name')
        cost = p.get('cost') or []
        headers = [it.get('header') for it in cost if isinstance(it, dict)]
        try:
            rf = headers.index('资源费（万元）') + 1
        except ValueError:
            rf = None
        try:
            rk = headers.index('备注') + 1
        except ValueError:
            rk = None
        rf_val = None
        for it in cost:
            if isinstance(it, dict) and it.get('header') == '资源费（万元）':
                rf_val = it.get('value')
                break
        print(f"{name}: resourceFeePos={rf}, remarkPos={rk}, resourceFeeValue={rf_val}")


if __name__ == '__main__':
    main()

