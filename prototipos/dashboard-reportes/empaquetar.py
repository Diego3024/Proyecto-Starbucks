#!/usr/bin/env python3
"""Genera dist/Prototipo_reportes_Dolibarr.html: un solo archivo para enviar al equipo.
Incluye CSS, datos, scripts y Chart.js 3.7.1 (copia MIT incluida en Dolibarr 24) para abrirlo sin servidor ni internet."""
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHART = Path('/usr/share/dolibarr/htdocs/includes/nnnick/chartjs/dist/chart.min.js')


def script(text):
    return '<script>\n' + text.replace('</', '<\\/') + '\n</script>'


html = (HERE / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="modulo/css/reportes.css">',
                    '<style>\n' + (HERE / 'modulo/css/reportes.css').read_text(encoding='utf-8') + '\n</style>')
chart_tag = re.search(r'<script src="https://cdnjs[^"]+"></script>', html).group(0)
html = html.replace(chart_tag, script(CHART.read_text(encoding='utf-8')) if CHART.exists() else chart_tag)
for src in ('datos/dataset.js', 'modulo/js/sb-calculos.js', 'modulo/js/sb-catalogo.js', 'modulo/js/sb-app.js'):
    html = html.replace(f'<script src="{src}"></script>', script((HERE / src).read_text(encoding='utf-8')))
out = HERE / 'dist' / 'Prototipo_reportes_Dolibarr.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print(out, out.stat().st_size // 1024, 'KB')
