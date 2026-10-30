#!/usr/bin/env bash
set -euo pipefail
base_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
module_source="$base_dir/dolibarr/starbuckskpi"
target_dir="${1:-/usr/share/dolibarr/htdocs/custom/starbuckskpi}"
if [[ "$EUID" -ne 0 ]]; then echo 'Ejecuta este instalador con sudo. El SQL se carga por separado.' >&2; exit 1; fi
for file in index.php reportes.php locales.php lib/peru.php lib/pareto.php lib/abc.php lib/reportes-datos.php lib/reportes-vista.php core/modules/modStarbucksDashboards.class.php; do php -l "$module_source/$file"; done
if [[ -d "$target_dir" ]]; then
  backup_file="/var/backups/starbuckskpi-$(date +%Y%m%d-%H%M%S).tar.gz"
  tar -C "$target_dir" -czf "$backup_file" .
  chmod 600 "$backup_file"
  echo "Respaldo del módulo: $backup_file"
else
  echo 'Primero instala y activa el módulo original Reportes Starbucks.' >&2; exit 1
fi
install -d -o www-data -g www-data "$target_dir/lib" "$target_dir/css" "$target_dir/js" "$target_dir/core/modules"
for file in index.php reportes.php locales.php lib/peru.php lib/pareto.php lib/abc.php lib/peru-views.json lib/reportes-datos.php lib/reportes-vista.php \
    css/reportes.css js/sb-calculos.js js/sb-catalogo.js js/sb-app.js core/modules/modStarbucksDashboards.class.php; do
  install -m 0644 -o www-data -g www-data "$module_source/$file" "$target_dir/$file"
done
# Dashboard anterior retirado en 1.2.0 (queda en el respaldo de arriba y en Git).
rm -f "$target_dir/css/dashboard.css" "$target_dir/lib/live.php" "$target_dir/lib/sales-history.php" "$target_dir/lib/reports.php"
echo 'Reportes instalados (incluye reportes.php). El menú se actualiza con sql/06_menu_reportes.sql. No se modificaron credenciales ni se ejecutaron cobros.'
