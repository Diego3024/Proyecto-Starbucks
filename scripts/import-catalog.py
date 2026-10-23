#!/usr/bin/env python3
"""Idempotent catalog import through Dolibarr's native authenticated forms.

No SQL writes, stock movements, historical sales or payment API calls.
Credentials are read interactively or from DOLIBARR_ADMIN_PASSWORD.
"""
import argparse
import getpass
import html
import http.cookiejar
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode, urlparse
from urllib.request import build_opener, HTTPCookieProcessor


class CatalogImporter:
    def __init__(self, base):
        self.base = base.rstrip('/')
        url = urlparse(self.base)
        if url.scheme != 'https' and not (url.scheme == 'http' and url.hostname in ('localhost', '127.0.0.1')):
            raise ValueError('Use HTTPS o una dirección local.')
        self.client = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def request(self, path, data=None):
        body = None if data is None else urlencode(data).encode()
        with self.client.open(self.base + path, body, timeout=25) as response:
            if not response.url.startswith(self.base + '/'):
                raise RuntimeError('Redirección fuera de la instalación configurada.')
            return response.url, response.read().decode('utf-8', 'replace')

    @staticmethod
    def token(page):
        match = re.search(r'name="token" value="([^"]+)"', page)
        if not match:
            raise RuntimeError('No se encontró el token del formulario Dolibarr.')
        return html.unescape(match.group(1))

    def login(self, username, password):
        _, page = self.request('/')
        _, page = self.request('/index.php?mainmenu=home', {
            'token': self.token(page), 'actionlogin': 'login', 'loginfunction': 'loginfunction',
            'username': username, 'password': password,
        })
        if 'name="actionlogin"' in page:
            raise RuntimeError('Dolibarr rechazó el inicio de sesión.')

    def references(self):
        _, page = self.request('/product/list.php?limit=10000')
        if 'name="actionlogin"' in page:
            raise RuntimeError('La sesión terminó.')
        return {html.unescape(re.sub('<[^>]+>', '', ref)).strip() for ref in re.findall(
            r'/product/card\.php\?id=\d+[^\"]*"[^>]*>(.*?)</a>', page, re.S)}

    def apply(self, products):
        existing = self.references()
        added = []
        for item in products:
            if item['ref'] in existing:
                continue
            _, form = self.request('/product/card.php?action=create&type=0')
            url, page = self.request('/product/card.php', {
                'token': self.token(form), 'action': 'add', 'type': '0',
                'backtopage': urlparse(self.base).path + '/product/card.php?id=__ID__',
                'ref': item['ref'], 'label': item['label'], 'statut': '1', 'statut_buy': '1',
                'status_batch': '0', 'finished': '1', 'price_base_type': 'TTC',
                'price': f"{item['price']:.2f}", 'tva_tx': '18', 'add': 'Crear',
                'desc': 'Catálogo académico. ' + item.get('category', 'Tienda web') + '. ' + item.get('source', ''),
                'note_private': 'Importación reproducible; stock inicial cero. No representa inventario real de Starbucks.',
            })
            if item['ref'] not in self.references():
                raise RuntimeError(f"No se pudo verificar la creación de {item['ref']}.")
            existing.add(item['ref'])
            added.append(item['ref'])
            print('Creado:', item['ref'], flush=True)
        return added


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', default='http://localhost/dolibarr')
    parser.add_argument('--username', default='admin')
    parser.add_argument('--apply', action='store_true', help='Crear las referencias faltantes; sin esta opción solo valida el archivo.')
    args = parser.parse_args()
    products = json.loads((Path(__file__).resolve().parents[1] / 'dolibarr/demomercadopago/web-products.json').read_text())
    if len({p['ref'] for p in products}) != len(products) or any(p['price'] <= 0 for p in products):
        raise ValueError('Referencias duplicadas o precio inválido.')
    print('Definiciones válidas:', len(products))
    if args.apply:
        importer = CatalogImporter(args.base_url)
        importer.login(args.username, os.environ.get('DOLIBARR_ADMIN_PASSWORD') or getpass.getpass('Contraseña de Dolibarr: '))
        print('Productos añadidos:', len(importer.apply(products)))


if __name__ == '__main__':
    main()
