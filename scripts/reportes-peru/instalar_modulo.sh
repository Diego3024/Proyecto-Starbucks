#!/usr/bin/env bash
set -euo pipefail
base_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
target_dir="${1:-/usr/share/dolibarr/htdocs/custom/starbuckskpi}"
if [[ "$EUID" -ne 0 ]]; then echo 'Ejecuta este instalador con sudo. El SQL se carga por separado.' >&2; exit 1; fi
resolved_target="$(realpath -m -- "$target_dir")"
[[ "$resolved_target" == */custom/starbuckskpi ]] || { echo 'El destino debe ser custom/starbuckskpi dentro de Dolibarr.' >&2; exit 1; }
htdocs="$(dirname -- "$(dirname -- "$resolved_target")")"
bash "$base_dir/scripts/dev/copiar-reportes.sh" "$htdocs"
echo 'Portal 2.0 instalado. Actualizar el menú reactivando StarbucksDashboards o con sql/07_menu_portal.sql; no ejecutar las cargas históricas.'
