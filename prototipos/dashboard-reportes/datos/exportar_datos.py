#!/usr/bin/env python3
"""Exporta el conjunto de datos del prototipo con consultas de SOLO LECTURA.

Genera datos/dataset.js (window.SB_DATASET) a partir de consultas.php.
La ejecución SQL se delega a un comando que lea SQL por stdin y devuelva TSV
(salida --batch de mariadb). Por defecto usa runtime/db_task.py si existe;
en otra VM:  SB_SQL_CMD="mariadb -u USUARIO -p dolibarr --batch --raw" python3 exportar_datos.py
No imprime ni guarda credenciales.
"""
import json, os, shlex, subprocess, sys, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
NUMERIC_SKIP = set()  # se completa con SB_REP_TEXTO del módulo


def sql_command():
    if os.environ.get('SB_SQL_CMD'):
        return shlex.split(os.environ['SB_SQL_CMD'])
    helper = REPO / 'runtime' / 'db_task.py'
    if helper.exists():
        return [sys.executable, str(helper)]
    sys.exit('Defina SB_SQL_CMD con un cliente mariadb en modo --batch.')


def convert(col, value):
    if value == 'NULL':
        return None
    if col in NUMERIC_SKIP:
        return value
    try:
        f = float(value)
        return int(f) if f.is_integer() and '.' not in value else round(f, 4)
    except ValueError:
        return value


def run(cmd, sql):
    guard = sql.lstrip().upper()
    if not (guard.startswith('SELECT') or guard.startswith('WITH') or guard.startswith('(SELECT')):
        raise SystemExit('Solo se permiten consultas de lectura.')
    out = subprocess.run(cmd, input=sql + ';\n', text=True, capture_output=True)
    if out.returncode:
        raise SystemExit(out.stderr.strip()[:500])
    lines = out.stdout.rstrip('\n').split('\n')
    cols = lines[0].split('\t')
    rows = [[convert(c, v) for c, v in zip(cols, line.split('\t'))] for line in lines[1:] if line]
    return {'cols': cols, 'rows': rows}


def main():
    cmd = sql_command()
    rango = run(cmd, "SELECT DATE_FORMAT(MIN(registrada_en),'%Y-%m-%d') desde, DATE_FORMAT((SELECT corte FROM sbpe_config WHERE id=1),'%Y-%m-%d') hasta FROM sbpe_venta WHERE es_demo=1")
    desde, hasta = rango['rows'][0]
    spec = json.loads(subprocess.run(['php', str(HERE / 'consultas.php'), desde, hasta], capture_output=True, text=True, check=True).stdout)
    NUMERIC_SKIP.update(spec['texto'] + ['desde', 'hasta'])
    queries = spec['queries']
    data = {name: run(cmd, sql) for name, sql in queries.items()}
    data['meta'] = {
        'lote': 'SBPEDEMO261023', 'desde': desde, 'hasta': hasta, 'corte': hasta + ' 23:59:59',
        'stock_date': hasta, 'moneda': 'PEN',
        'generado': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
        'aviso': 'Datos sintéticos académicos; no son operaciones reales de Starbucks Perú.'
    }
    target = HERE / 'dataset.js'
    target.write_text('window.SB_DATASET=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    print(json.dumps({n: len(d['rows']) for n, d in data.items() if n != 'meta'}, ensure_ascii=False))
    print(f'{target} {target.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
