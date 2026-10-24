#!/usr/bin/env bash
set -euo pipefail
base_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
module_source="$base_dir/dolibarr/starbuckskpi"
target_dir="${1:-/usr/share/dolibarr/htdocs/custom/starbuckskpi}"
if [[ "$EUID" -ne 0 ]]; then echo 'Ejecuta este instalador con sudo. El SQL se carga por separado.' >&2; exit 1; fi
for file in index.php lib/peru.php lib/pareto.php lib/abc.php lib/reports.php; do php -l "$module_source/$file"; done
if [[ -d "$target_dir" ]]; then
  backup_file="/var/backups/starbuckskpi-$(date +%Y%m%d-%H%M%S).tar.gz"
  tar -C "$target_dir" -czf "$backup_file" .
  chmod 600 "$backup_file"
  echo "Respaldo del módulo: $backup_file"
else
  echo 'Primero instala y activa el módulo original Reportes Starbucks.' >&2; exit 1
fi
install -d -o www-data -g www-data "$target_dir/lib" "$target_dir/css"
for file in index.php lib/peru.php lib/pareto.php lib/abc.php lib/peru-views.json lib/reports.php css/dashboard.css; do
  install -m 0644 -o www-data -g www-data "$module_source/$file" "$target_dir/$file"
done
echo 'Reportes Perú instalados. No se modificaron credenciales ni se ejecutaron cobros.'
