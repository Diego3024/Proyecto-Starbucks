#!/usr/bin/env python3
"""Read native Dolibarr monthly statistics; never create orders or payments."""
import argparse
from datetime import datetime
import getpass
import importlib.util
import json
import os
from pathlib import Path
import re

spec = importlib.util.spec_from_file_location('catalog_import', Path(__file__).with_name('import-catalog.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def counts(page, chart, year):
    block = re.search(r'<script[^>]*id="' + re.escape(chart) + r'"[^>]*>([\s\S]*?)</script>', page)
    rows = re.findall(r"label: '([0-9]{4})'.*?data: \[([^\]]+)\]", block.group(1)) if block else []
    data = next((values for label, values in rows if label == str(year)), None)
    if data is None:
        raise RuntimeError('La página no tiene la serie mensual esperada; revise la versión de Dolibarr.')
    values = [int(value.strip()) for value in data.split(',')]
    if len(values) != 12:
        raise RuntimeError('Serie mensual incompleta.')
    return values


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', default='http://localhost/dolibarr')
    parser.add_argument('--username', default='admin')
    parser.add_argument('--year', type=int, default=datetime.now().year)
    args = parser.parse_args()
    session = module.CatalogImporter(args.base_url)
    session.login(args.username, os.environ.get('DOLIBARR_ADMIN_PASSWORD') or getpass.getpass('Contraseña de Dolibarr: '))
    year = args.year
    _, orders = session.request(f'/commande/stats/index.php?year={year}')
    _, invoices = session.request(f'/compta/facture/stats/index.php?year={year}')
    _, paid = session.request(f'/compta/facture/stats/index.php?year={year}&object_status=2')
    series = {
        'orders_total_including_drafts': counts(orders, f'ordersnbinyear_{year}_png', year),
        'invoices_total_including_drafts': counts(invoices, f'invoicesnbinyear_{year}_png', year),
        'invoices_marked_paid': counts(paid, f'invoicesnbinyear_{year}_png', year),
    }
    print(json.dumps({'year': year, 'note': 'Documentos de una instalación académica; no equivalen necesariamente a cobros reales.', 'series': series}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
