#!/usr/bin/env bash
# Carga las ventas, compras, stock, inventarios y tickets de las 6 sedes nuevas de Lima (lote SBLIM2026V1).
# Uso: sudo bash 02_cargar_sedes_lima.sh /ruta/dolibarr/htdocs nombre_base
# Requisitos: 01_crear_sedes_lima.sql aplicado; htdocs/conf/conf.php apunta a esa base; respaldo previo recomendado.
# Para una prueba sin escrituras, ejecutar sin sudo solo los pasos 1–3 (contexto, plan y validación).
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Ejecutar con sudo.' >&2; exit 1; }
HT=${1:?Indique htdocs}; DB=${2:?Indique la base}
ACAD=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
OUT=$(mktemp -d /var/tmp/sedes-lima-XXXXXX); chmod 700 "$OUT"
if mariadb -N "$DB" -e "SELECT 1 FROM sb_academic_load WHERE code='SBLIM2026V1'" 2>/dev/null | grep -q 1; then echo 'Las sedes de Lima ya están cargadas; no se repite.'; exit 0; fi
php "$ACAD/exportar_contexto_sedes_lima.php" "$HT" "$OUT/contexto.json" > "$OUT/exportar.log"
python3 "$ACAD/generar_sedes_lima.py" --input "$OUT/contexto.json" --output "$OUT/plan.json" | grep -v '^  "20'
php -d memory_limit=6G "$ACAD/cargar_sedes_lima.php" "$HT" "$OUT/plan.json" "$DB"
php -d memory_limit=6G "$ACAD/cargar_sedes_lima.php" "$HT" "$OUT/plan.json" "$DB" --apply | tail -8
echo "Plan y contexto en $OUT (borrar cuando ya no se necesiten)."
