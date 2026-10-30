<?php
/**
 * Imprime en JSON las consultas de SOLO LECTURA del dashboard, tomadas del módulo (lib/reportes-datos.php),
 * para que el prototipo y Dolibarr usen exactamente las mismas. No conecta a la base.
 * Uso: php consultas.php DESDE HASTA   (fechas AAAA-MM-DD)
 */
require __DIR__.'/../../../dolibarr/starbuckskpi/lib/reportes-datos.php';
$desde = $argv[1] ?? '2025-01-01'; $hasta = $argv[2] ?? '2026-10-23';
echo json_encode(array('queries'=>sb_rep_queries($desde, $hasta, 1), 'texto'=>SB_REP_TEXTO), JSON_UNESCAPED_UNICODE), "\n";
