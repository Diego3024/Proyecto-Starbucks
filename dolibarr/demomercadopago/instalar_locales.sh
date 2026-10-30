#!/bin/sh
# Instala el selector de local de la tienda web en el puente de Dolibarr (solo dos archivos; con respaldo).
# La tabla llx_demomp_local y la columna local_code se crean aparte con sql/locales_web.sql.
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=/usr/share/dolibarr/htdocs/custom/demomercadopago
backup="/var/backups/demomercadopago-$(date +%Y%m%d-%H%M%S).tar.gz"
tar -C "$target" -czf "$backup" lib/storefront.lib.php lib/storefront-data.lib.php
chmod 600 "$backup"
for f in lib/storefront.lib.php lib/storefront-data.lib.php; do
  php -l "$source_dir/$f" >/dev/null
  install -o www-data -g www-data -m 0644 "$source_dir/$f" "$target/$f"
done
printf '%s\n' "Puente actualizado (local opcional en pedidos web). Respaldo: $backup"
