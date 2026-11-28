<?php
/**
 * Datos académicos del portal (JSON, solo lectura, con sesión): tablas sbpe_* de la cohorte Perú y fuentes web.
 * Los usan las páginas que reutilizan los cálculos del dashboard de 24 reportes (js/sb-calculos.js, js/sb-catalogo.js):
 * alertas, canal, ABC, clientes potenciales, quiebres, OTIF, puntualidad, capacidad, dotación, CSAT, disponibilidad y Anticipar.
 * Caché de 15 minutos en DOL_DATA_ROOT/starbuckskpi (lib/reportes-datos.php); ?refrescar=1 la recalcula.
 */
require '../../main.inc.php';
require_once __DIR__.'/lib/reportes-datos.php';

if (!$user->hasRight('starbucksdashboards', 'read')) {
    accessforbidden();
}
// Libera el bloqueo de sesión inmediatamente para no congelar la navegación entre reportes
if (session_status() === PHP_SESSION_ACTIVE) {
    session_write_close();
}
if (function_exists('ini_get') && (int) ini_get('memory_limit') > 0 && (int) ini_get('memory_limit') < 1024) @ini_set('memory_limit', '1024M');
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
try {
    $cached = sb_rep_dataset_cached($db, $conf->entity, (bool) GETPOST('refrescar', 'int'));
} catch (Throwable $e) {
    dol_syslog('Starbucks datos académicos: '.$e->getMessage(), LOG_ERR);
    http_response_code(503);
    print json_encode(array('error' => 'No se pudieron leer los datos académicos. Verifique que la cohorte Perú esté instalada.'));
    $db->close();
    exit;
}
$etag = '"'.md5(($cached['meta']['huella'] ?? '').'|'.($cached['meta']['generado_ts'] ?? 0)).'"';
header('Cache-Control: private, max-age=600');
header('ETag: '.$etag);
$db->close();
if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
    http_response_code(304);
    exit;
}
$acceptsGzip = strpos((string) ($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip') !== false;
if ($acceptsGzip && !empty($cached['gzFile']) && is_readable($cached['gzFile'])) {
    header('Content-Encoding: gzip');
    header('Content-Length: '.filesize($cached['gzFile']));
    readfile($cached['gzFile']);
} elseif (!empty($cached['file']) && is_readable($cached['file'])) {
    if ($acceptsGzip && extension_loaded('zlib') && !ini_get('zlib.output_compression')) ob_start('ob_gzhandler');
    readfile($cached['file']);
} else {
    if ($acceptsGzip && extension_loaded('zlib') && !ini_get('zlib.output_compression')) ob_start('ob_gzhandler');
    print $cached['json'] ?? '{}';
}
