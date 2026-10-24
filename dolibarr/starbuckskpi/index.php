<?php
/**
 * Six dashboards / 21 academic report cards backed by local Dolibarr records.
 */
require '../../main.inc.php';
require_once __DIR__.'/lib/live.php';
require_once __DIR__.'/lib/sales-history.php';
require_once __DIR__.'/lib/peru.php';
require_once __DIR__.'/lib/pareto.php';
require_once __DIR__.'/lib/abc.php';

if (!$user->hasRight('starbucksdashboards', 'read')) {
    accessforbidden();
}

$dashboards = include __DIR__.'/lib/reports.php';
$selected = (int) GETPOST('dashboard', 'int');
if (!isset($dashboards[$selected])) {
    $selected = 1;
}

function starbuckskpi_h($value)
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function starbuckskpi_count($db, $table, $entity)
{
    $sql = 'SELECT COUNT(*) AS total FROM '.MAIN_DB_PREFIX.$table.' WHERE entity='.(int) $entity;
    $result = $db->query($sql);
    if (!$result) {
        return '—';
    }
    $row = $db->fetch_object($result);
    return $row ? (string) $row->total : '—';
}

$snapshot = array(
    'Productos' => starbuckskpi_count($db, 'product', $conf->entity),
    'Pedidos' => starbuckskpi_count($db, 'commande', $conf->entity),
    'Facturas' => starbuckskpi_count($db, 'facture', $conf->entity),
    'Tickets' => starbuckskpi_count($db, 'ticket', $conf->entity)
);

try { $pe=sb_pe_context($db,$conf->entity); }
catch (RuntimeException $e) { llxHeader('', 'Reportes Starbucks Perú');print '<p>Debe instalarse la carga descriptiva Perú antes de abrir estos reportes. Consulte la guía de instalación del módulo.</p>';llxFooter();$db->close();exit; }
$paretoMonth=GETPOST('mes_pareto','alphanohtml');
$abcMonth=GETPOST('mes_abc','alphanohtml');$abcBasis=GETPOST('criterio_abc','alphanohtml');
$filterQuery='&desde='.rawurlencode($pe['from']).'&hasta='.rawurlencode($pe['to']).'&sede='.$pe['branch'].(preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',(string)$paretoMonth)?'&mes_pareto='.rawurlencode($paretoMonth):'');
if(preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',(string)$abcMonth)) $filterQuery.='&mes_abc='.rawurlencode($abcMonth);
$filterQuery.='&criterio_abc='.($abcBasis==='costo'?'costo':'ventas');
$export=GETPOST('descargar','alphanohtml');
if ($export && isset(sb_pe_catalog()[$export])) {
    $definition=sb_pe_catalog()[$export];
    $rows=sb_pe_rows($db,sb_pe_sql($definition[0],$pe));
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="reporte-'.$export.'-'.$pe['from'].'-'.$pe['to'].'.csv"');
    header('Cache-Control: private, no-store');
    $out=fopen('php://output','w');fwrite($out,"\xEF\xBB\xBF");
    if ($rows) { fputcsv($out,array_keys($rows[0]),';'); foreach($rows as $row) fputcsv($out,$row,';'); }
    else fputcsv($out,array('Sin registros para los filtros seleccionados'),';');
    fclose($out);$db->close();exit;
}
llxHeader('', 'Reportes Starbucks Perú');
print '<link rel="stylesheet" href="'.starbuckskpi_h(dol_buildpath('/starbuckskpi/css/dashboard.css', 1)).'?v=2.2.0">';
print '<div class="sb-shell">';
print '<div class="sb-hero">';
print '<div><div class="sb-eyebrow">PROTOTIPO ACADÉMICO · SECCIÓN 3.7</div>';
print '<h1>Reportes Starbucks Perú</h1>';
print '<p>Seis dashboards · 18 descriptivos con datos · 2 predictivos y 1 simulación pendientes</p></div>';
print '<div class="sb-hero-count"><strong>6</strong> dashboards <span>·</span> <strong>21</strong> reportes</div>';
print '</div>';

print '<div class="sb-warning"><strong>Datos de esta instalación:</strong> cohorte <strong>SBPEDEMO261023</strong>: seis sedes ficticias de Perú, 2.160 ventas simuladas en tablas nativas y datos auxiliares de operación. No son cobros reales ni resultados de Starbucks. Los 18 indicadores descriptivos usan esta cohorte. El Pareto y el ABC adicionales consultan todo el catálogo y todas las facturas de venta válidas de la entidad, incluidos los registros previos y las ventas nuevas.</div>';
print '<div class="sb-live">';
print '<div class="sb-live-label"><span class="sb-live-dot"></span> Registros de esta instalación</div>';
foreach ($snapshot as $label => $count) {
    print '<div class="sb-live-item"><strong>'.starbuckskpi_h($count).'</strong><span>'.starbuckskpi_h($label).'</span></div>';
}
print '</div>';
print '<form class="sb-filters" method="get"><input type="hidden" name="dashboard" value="'.$selected.'"><input type="hidden" name="mainmenu" value="starbuckskpi">';
if(preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',(string)$paretoMonth)) print '<input type="hidden" name="mes_pareto" value="'.starbuckskpi_h($paretoMonth).'">';
if(preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',(string)$abcMonth)) print '<input type="hidden" name="mes_abc" value="'.starbuckskpi_h($abcMonth).'">';
print '<input type="hidden" name="criterio_abc" value="'.($abcBasis==='costo'?'costo':'ventas').'">';
print '<label>Desde<input type="date" name="desde" value="'.starbuckskpi_h($pe['from']).'" required></label>';
print '<label>Hasta<input type="date" name="hasta" value="'.starbuckskpi_h($pe['to']).'" required></label>';
print '<label>Sede<select name="sede"><option value="0">Perú · todas las sedes simuladas</option>';
foreach($pe['branches'] as $branch) print '<option value="'.(int)$branch['id'].'"'.((int)$branch['id']===$pe['branch']?' selected':'').'>'.starbuckskpi_h($branch['nombre']).'</option>';
print '</select></label><button type="submit">Aplicar filtros</button>';
print '<a href="?dashboard='.$selected.'&amp;mainmenu=starbuckskpi&amp;desde=2026-06-26&amp;hasta=2026-10-23&amp;sede='.$pe['branch'].'">Ver los 120 días cargados</a></form>';
if($pe['error']) print '<p class="sb-warning">'.starbuckskpi_h($pe['error']).'</p>';
print '<p class="sb-period">Período: '.starbuckskpi_h($pe['from']).' a '.starbuckskpi_h($pe['to']).' · corte: '.starbuckskpi_h($pe['cutoff']).'. Stock y lotes: saldos actuales de la cohorte (carga inicial 23/10/2026); no se reconstruyen saldos pasados al filtrar fechas. Datos disponibles: 26/06/2026–23/10/2026.</p>';

print '<nav class="sb-tabs" aria-label="Seis dashboards">';
foreach ($dashboards as $number => $dashboard) {
    $active = $number === $selected ? ' sb-active' : '';
    print '<a class="sb-tab'.$active.'" href="'.starbuckskpi_h(dol_buildpath('/starbuckskpi/index.php', 1)).'?dashboard='.$number.'&amp;mainmenu=starbuckskpi&amp;leftmenu=starbuckskpi'.$number.starbuckskpi_h($filterQuery).'"><span class="sb-tab-index">'.str_pad((string) $number, 2, '0', STR_PAD_LEFT).'</span>'.starbuckskpi_h($dashboard['title']).'</a>';
}
print '</nav>';

if($selected===6) print '<p><a class="sb-related" href="?dashboard=2&amp;mainmenu=starbuckskpi'.starbuckskpi_h($filterQuery).'#pareto-productos">Ver Pareto mensual de todos los productos →</a></p>';

$dashboard = $dashboards[$selected];
print '<section class="sb-section-heading"><div><div class="sb-eyebrow">DASHBOARD '.str_pad((string) $selected, 2, '0', STR_PAD_LEFT).' / 06</div>';
print '<h2>'.starbuckskpi_h($dashboard['title']).'</h2><p>'.starbuckskpi_h($dashboard['subtitle']).'</p></div>';
print '<span class="sb-report-count">'.count($dashboard['reports']).' reportes</span></section>';

if ($selected === 1) sb_render_abc($db,$pe,$selected,$abcMonth,$abcBasis);

if ($selected === 2) sb_render_pareto($db,$pe,$selected,$paretoMonth);

if ($selected === 2) {
    $months=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$pe,"SELECT DATE_FORMAT(registrada_en,'%Y-%m') mes,COUNT(*) transacciones,ROUND(SUM(venta_neta_ht),2) neto,ROUND(SUM(venta_con_impuesto),2) ttc FROM sbpe_v_venta GROUP BY DATE_FORMAT(registrada_en,'%Y-%m') ORDER BY mes"));
    print '<section class="sb-card sb-months"><h3>Ventas mensuales · selección actual</h3><p>Pedidos y facturas consultables en Dolibarr; esta cohorte no registra pagos. Los importes incluyen únicamente las fechas y sedes seleccionadas.</p><div class="sb-table-wrap"><table class="sb-detail-table"><thead><tr><th>Mes</th><th>Ventas</th><th>Neto sin IGV</th><th>Total con IGV</th></tr></thead><tbody>';
    foreach($months as $m) print '<tr><td>'.starbuckskpi_h($m['mes']).'</td><td>'.sb_pe_number($m['transacciones']).'</td><td>'.sb_pe_number($m['neto'],'money').'</td><td>'.sb_pe_number($m['ttc'],'money').'</td></tr>';
    print '</tbody></table></div><a href="'.DOL_URL_ROOT.'/compta/facture/list.php?search_ref=DEMO-F">Abrir las facturas DEMO-F en Dolibarr →</a></section>';
}

print '<div class="sb-grid">';
foreach ($dashboard['reports'] as $report) {
    $live=sb_pe_report($db,$report['id'],$pe);
    if ($live===null) $live=array('note'=>'Pendiente: requiere desarrollar y validar un modelo. La carga descriptiva no implementa predicciones ni simulaciones.','chart'=>'Sin modelo implementado','bars'=>array(),'source'=>'No implementado; no se presentan cifras estimadas como mediciones.');
    $priorityClass = $report['priority'] === 'Crítica' ? 'critical' : ($report['priority'] === 'Alta' ? 'high' : 'development');
    $max = $live['bars'] ? max(array_map(function ($bar) { return abs((float) $bar[1]); }, $live['bars'])) : 1;
    if ($max <= 0) $max = 1;
    print '<article class="sb-card" id="r'.starbuckskpi_h(str_replace('.', '-', $report['id'])).'">';
    print '<div class="sb-card-head"><span class="sb-id">'.starbuckskpi_h($report['id']).'</span><span class="sb-priority sb-'.$priorityClass.'">'.starbuckskpi_h($report['priority']).'</span></div>';
    print '<h3>'.starbuckskpi_h($report['title']).'</h3>';
    print '<p class="sb-intro">'.starbuckskpi_h($live['note']).'</p>';
    if(isset($live['metrics'])) {
        print '<div class="sb-kpi-list">';
        foreach($live['metrics'] as $metric) print '<div><strong>'.starbuckskpi_h($metric[1]).'</strong><span>'.starbuckskpi_h($metric[0]).'</span></div>';
        print '</div>';
    }
    print '<div class="sb-chart"><div class="sb-chart-head"><strong>'.starbuckskpi_h($live['chart']).'</strong><span>'.starbuckskpi_h($live['bars'] ? 'Datos académicos en MariaDB' : 'Sin medición').'</span></div>';
    if (!$live['bars']) print '<p class="sb-empty">No hay registros o campos suficientes para mostrar este indicador.</p>';
    foreach (($live['bars'] ?: array()) as $bar) {
        $width = $bar[1]===null?0:max(0,round(100*abs((float)$bar[1])/$max,1));
        print '<div class="sb-bar-row"><div class="sb-bar-meta"><span>'.starbuckskpi_h($bar[0]).'</span><strong>'.starbuckskpi_h($bar[2]).'</strong></div><div class="sb-track"><span class="'.($bar[1]<0?'sb-negative':'').'" style="width:'.$width.'%"></span></div></div>';
    }
    print '</div>';
    if(isset($live['rows'])) {
        print '<details class="sb-evidence"><summary>Ver registros y exportar · '.count($live['rows']).' filas</summary>';
        print '<p>Vista de hasta 12 filas; el CSV contiene todas las filas de esta selección.</p>';
        print '<a href="?dashboard='.$selected.starbuckskpi_h($filterQuery).'&amp;descargar='.rawurlencode($report['id']).'">Descargar CSV completo</a>';
        print '<div class="sb-table-wrap"><table class="sb-detail-table"><thead><tr>';
        foreach($live['columns'] as $col) print '<th>'.starbuckskpi_h(str_replace('_',' ',$col)).'</th>';
        print '</tr></thead><tbody>';
        foreach(array_slice($live['rows'],0,12) as $row) {
            print '<tr>';foreach($live['columns'] as $col) print '<td>'.starbuckskpi_h($row[$col]??'Sin medición').'</td>';print '</tr>';
        }
        print '</tbody></table></div></details>';
    }
    print '<p class="sb-metric-source">Fuente: '.starbuckskpi_h($live['source']).'</p>';
    print '<div class="sb-decision"><div><span>Decisión propuesta</span><p>'.starbuckskpi_h($report['decision']).'</p></div><div><span>Resultado esperado</span><p>'.starbuckskpi_h($report['outcome']).'</p></div></div>';
    print '<a class="sb-related" href="'.starbuckskpi_h(DOL_URL_ROOT.$report['link']).'">Abrir registro operativo relacionado <span aria-hidden="true">→</span></a>';
    print '</article>';
}
print '</div>';
print '<p class="sb-source">Alcance Perú propuesto: seis sedes ficticias. Las tablas llx_* contienen los documentos; sbpe_* añade canal, tiempos, costos, encuestas, capacidad y monitoreo simulados. Los 18 reportes descriptivos consultan esos registros. No se implementaron todavía los dos modelos predictivos ni la simulación de escenarios.</p>';
print '</div>';
llxFooter();
$db->close();
