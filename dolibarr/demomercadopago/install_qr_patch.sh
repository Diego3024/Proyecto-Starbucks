#!/bin/sh
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=/usr/share/dolibarr/htdocs/custom/demomercadopago
install -o www-data -g www-data -m 0644 "$source_dir/live.php" "$target/live.php"
install -o www-data -g www-data -m 0644 "$source_dir/public.php" "$target/public.php"
install -o www-data -g www-data -m 0644 "$source_dir/production.php" "$target/production.php"
install -o www-data -g www-data -m 0644 "$source_dir/lib/live-security.lib.php" "$target/lib/live-security.lib.php"
php -l "$target/live.php"
php -l "$target/public.php"
php -l "$target/production.php"
php -l "$target/lib/live-security.lib.php"
printf '%s\n' 'Módulo actualizado y validado.'
