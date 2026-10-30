<?php
/**
 * Dashboard de reportes por área: Alta dirección, Operaciones, Sistemas y soporte TI, Anticipar (predictivo) y guía.
 * 23 reportes: 18 descriptivos de la cohorte Perú + Pareto + ABC + integración web (21, 22, 23).
 * La página entrega la estructura; los datos llegan por reportes.php?datos=1 (JSON, solo lectura, con caché de 15 min)
 * y los cálculos se hacen en el navegador (js/sb-calculos.js), con las mismas fórmulas de lib/peru.php.
 */
require '../../main.inc.php';
require_once __DIR__.'/lib/reportes-datos.php';
require_once __DIR__.'/lib/reportes-vista.php';

if (!$user->hasRight('starbucksdashboards', 'read')) {
    accessforbidden();
}

if (GETPOST('datos', 'int')) {
    header('Content-Type: application/json; charset=UTF-8');
    try {
        $data = sb_rep_dataset($db, $conf->entity, (bool) GETPOST('refrescar', 'int'));
    } catch (Throwable $e) {
        dol_syslog('Starbucks reportes: '.$e->getMessage(), LOG_ERR);
        http_response_code(503);
        print json_encode(array('error' => 'No se pudieron leer los datos de reportes. Verifique que la cohorte Perú esté instalada.'));
        $db->close();
        exit;
    }
    $etag = '"'.md5($data['meta']['huella'].'|'.$data['meta']['generado_ts']).'"';
    header('Cache-Control: private, max-age=300');
    header('ETag: '.$etag);
    if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
        http_response_code(304);
    } else {
        print json_encode($data, JSON_UNESCAPED_UNICODE);
    }
    $db->close();
    exit;
}

$version = '1.2.0';
llxHeader('', 'Reportes de gestión', '', '', 0, 0, '', '', '', 'mod-starbuckskpi page-reportes');
print '<link rel="stylesheet" href="'.dol_escape_htmltag(dol_buildpath('/starbuckskpi/css/reportes.css', 1)).'?v='.$version.'">'."\n";

$nonce = function_exists('getNonce') ? ' nonce="'.dol_escape_htmltag(getNonce()).'"' : '';
print sb_rep_html('Reportes de gestión');
print '<p class="opacitymedium" style="max-width:1320px;margin:4px auto 0;padding:0 16px">Datos en caché por 15 minutos: <a href="'.dol_escape_htmltag($_SERVER['PHP_SELF']).'?datos=1&amp;refrescar=1" target="_blank" rel="noopener">recalcular ahora</a>.</p>';

// Chart.js 3.7.1 ya lo incluye Dolibarr en todas las páginas, salvo que se haya configurado otro motor de gráficos.
if ((getDolGlobalString('MAIN_JS_GRAPH') && getDolGlobalString('MAIN_JS_GRAPH') != 'chart') || defined('DISABLE_JS_GRAPH')) {
    print '<script'.$nonce.' src="'.DOL_URL_ROOT.'/includes/nnnick/chartjs/dist/chart.min.js"></script>'."\n";
}
print '<script'.$nonce.'>window.SB_DATASET_URL='.json_encode($_SERVER['PHP_SELF'].'?datos=1', JSON_UNESCAPED_SLASHES).';</script>'."\n";
foreach (array('sb-calculos.js', 'sb-catalogo.js', 'sb-app.js') as $js) {
    print '<script'.$nonce.' src="'.dol_escape_htmltag(dol_buildpath('/starbuckskpi/js/'.$js, 1)).'?v='.$version.'"></script>'."\n";
}

llxFooter();
$db->close();
