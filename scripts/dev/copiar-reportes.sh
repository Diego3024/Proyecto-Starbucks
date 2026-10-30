#!/usr/bin/env bash
# Copy module code, local assets and their licenses to a separate Dolibarr installation.
set -euo pipefail
if [[ $# -ne 1 ]]; then echo 'Uso: sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs' >&2; exit 2; fi
[[ $EUID -eq 0 ]] || { echo 'Se requieren permisos sudo para la copia local.' >&2; exit 1; }
repo="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
htdocs="$(realpath -- "$1")"
[[ -f "$htdocs/main.inc.php" && -d "$htdocs/custom" ]] || { echo 'Ruta htdocs de Dolibarr inválida.' >&2; exit 1; }
source_dir="$repo/dolibarr/starbuckskpi"
target="$htdocs/custom/starbuckskpi"
[[ "$source_dir" != "$target" ]] || { echo 'No usar la carpeta fuente como destino.' >&2; exit 1; }
while IFS= read -r -d '' file; do php -l "$file" >/dev/null; done < <(find "$source_dir" -name '*.php' -print0)
if [[ -d "$target" ]]; then
    install -d -m 0700 /var/backups/starbucks-equipo
    backup="$(mktemp /var/backups/starbucks-equipo/reportes-XXXXXXXX.tar.gz)"
    tar -C "$target" -czf "$backup" .
    chmod 600 "$backup"
    echo "Respaldo local del código: $backup"
fi
install -d -o www-data -g www-data "$target"
while IFS= read -r -d '' file; do
    relative="${file#"$source_dir"/}"
    install -D -o www-data -g www-data -m 0644 "$file" "$target/$relative"
done < <(find "$source_dir" -type f \( -name '*.php' -o -name '*.css' -o -name '*.json' -o -name '*.md' -o -name '*.js' -o -name '*.png' -o -name '*.jpg' -o -name '*.webp' -o -name '*LICENSE*' \) -print0)
echo 'Módulo copiado; activar StarbucksDashboards y conceder permiso de consulta desde Dolibarr.'
echo 'No se ejecutó SQL, no se borraron archivos ajenos y no se modificaron pagos.'
