<?php
/**
 * Six dashboards / 21 academic report cards backed by local Dolibarr records.
 */
require '../../main.inc.php';
require_once __DIR__.'/lib/live.php';
require_once __DIR__.'/lib/sales-history.php';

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

llxHeader('', 'Reportes Starbucks');
print '<link rel="stylesheet" href="'.starbuckskpi_h(dol_buildpath('/starbuckskpi/css/dashboard.css', 1)).'?v=1.1.0">';
print '<div class="sb-shell">';
print '<div class="sb-hero">';
print '<div><div class="sb-eyebrow">PROTOTIPO ACADÉMICO · SECCIÓN 3.7</div>';
print '<h1>Reportes Starbucks</h1>';
print '<p>Seis dashboards temáticos · 21 reportes priorizados para decisiones</p></div>';
print '<div class="sb-hero-count"><strong>6</strong> dashboards <span>·</span> <strong>21</strong> reportes</div>';
print '</div>';

print '<div class="sb-warning"><strong>Datos de esta instalación:</strong> las cifras visibles se consultan en Dolibarr al abrir la página. Si faltan datos para un KPI, se indica sin medición. Son registros académicos de esta instancia, no resultados de Starbucks.</div>';
print '<div class="sb-live">';
print '<div class="sb-live-label"><span class="sb-live-dot"></span> Registros de esta instalación</div>';
foreach ($snapshot as $label => $count) {
    print '<div class="sb-live-item"><strong>'.starbuckskpi_h($count).'</strong><span>'.starbuckskpi_h($label).'</span></div>';
}
print '</div>';

print '<nav class="sb-tabs" aria-label="Seis dashboards">';
foreach ($dashboards as $number => $dashboard) {
    $active = $number === $selected ? ' sb-active' : '';
    print '<a class="sb-tab'.$active.'" href="'.starbuckskpi_h(dol_buildpath('/starbuckskpi/index.php', 1)).'?dashboard='.$number.'&amp;mainmenu=starbuckskpi&amp;leftmenu=starbuckskpi'.$number.'"><span class="sb-tab-index">'.str_pad((string) $number, 2, '0', STR_PAD_LEFT).'</span>'.starbuckskpi_h($dashboard['title']).'</a>';
}
print '</nav>';

$dashboard = $dashboards[$selected];
print '<section class="sb-section-heading"><div><div class="sb-eyebrow">DASHBOARD '.str_pad((string) $selected, 2, '0', STR_PAD_LEFT).' / 06</div>';
print '<h2>'.starbuckskpi_h($dashboard['title']).'</h2><p>'.starbuckskpi_h($dashboard['subtitle']).'</p></div>';
print '<span class="sb-report-count">'.count($dashboard['reports']).' reportes</span></section>';

if ($selected === 2) sb_render_sales_history($db, $conf->entity, GETPOST('year', 'int') ?: (int) date('Y'));

print '<div class="sb-grid">';
foreach ($dashboard['reports'] as $report) {
    $live = sb_live_report($db, $report['id'], $conf->entity);
    $priorityClass = $report['priority'] === 'Crítica' ? 'critical' : ($report['priority'] === 'Alta' ? 'high' : 'development');
    $max = $live['bars'] ? max(array_map(function ($bar) { return (float) $bar[1]; }, $live['bars'])) : 1;
    if ($max <= 0) $max = 1;
    print '<article class="sb-card" id="r'.starbuckskpi_h(str_replace('.', '-', $report['id'])).'">';
    print '<div class="sb-card-head"><span class="sb-id">'.starbuckskpi_h($report['id']).'</span><span class="sb-priority sb-'.$priorityClass.'">'.starbuckskpi_h($report['priority']).'</span></div>';
    print '<h3>'.starbuckskpi_h($report['title']).'</h3>';
    print '<p class="sb-intro">'.starbuckskpi_h($live['note']).'</p>';
    print '<div class="sb-chart"><div class="sb-chart-head"><strong>'.starbuckskpi_h($live['chart']).'</strong><span>'.starbuckskpi_h($live['bars'] ? 'Datos Dolibarr' : 'Sin medición').'</span></div>';
    if (!$live['bars']) print '<p class="sb-empty">No hay registros o campos suficientes para mostrar este indicador.</p>';
    foreach (($live['bars'] ?: array()) as $bar) {
        $width = max(2, round(100 * (float) $bar[1] / $max, 1));
        print '<div class="sb-bar-row"><div class="sb-bar-meta"><span>'.starbuckskpi_h($bar[0]).'</span><strong>'.starbuckskpi_h($bar[2]).'</strong></div><div class="sb-track"><span style="width:'.$width.'%"></span></div></div>';
    }
    print '</div>';
    print '<p class="sb-metric-source">Fuente: '.starbuckskpi_h($live['source']).'</p>';
    print '<div class="sb-decision"><div><span>Decisión propuesta</span><p>'.starbuckskpi_h($report['decision']).'</p></div><div><span>Resultado esperado</span><p>'.starbuckskpi_h($report['outcome']).'</p></div></div>';
    print '<a class="sb-related" href="'.starbuckskpi_h(DOL_URL_ROOT.$report['link']).'">Abrir registro operativo relacionado <span aria-hidden="true">→</span></a>';
    print '</article>';
}
print '</div>';
print '<p class="sb-source">Los títulos y decisiones propuestas provienen del informe académico. Las cifras se consultan en esta instalación de Dolibarr y pueden incluir registros de prueba; no representan operaciones reales de Starbucks.</p>';
print '</div>';
llxFooter();
$db->close();
