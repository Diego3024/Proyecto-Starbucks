<?php
// Valores de referencia calculados con las funciones PHP y las vistas SQL del módulo (solo lectura).
// Uso: python3 runtime/php_task.py prototipos/dashboard-reportes/pruebas/referencias.php > referencias.json
$base = __DIR__.'/../../../dolibarr/starbuckskpi/lib/';
require $base.'peru.php'; require $base.'pareto.php'; require $base.'abc.php';
function GETPOST($n, $t = null) { return $_GET[$n] ?? ''; }
function dol_syslog($m, $l = null) { fwrite(STDERR, $m."\n"); }
class TestDb { public $c;
    function __construct() { $this->c = new mysqli(getenv('SB_DB_HOST') ?: 'localhost', getenv('SB_DB_USER'), getenv('MYSQL_PWD'), getenv('SB_DB_NAME')); $this->c->set_charset('utf8mb4'); }
    function query($s) { return $this->c->query($s); } function fetch_array($r) { return $r->fetch_array(MYSQLI_BOTH); } function free($r) { $r->free(); } function lasterror() { return $this->c->error; } }
$db = new TestDb(); $one = function ($sql) use ($db) { $r = sb_pe_rows($db, $sql); return $r ? $r[0] : array(); };
$ctx = function ($desde, $hasta, $sede = 0) use ($db) { $_GET = array('desde'=>$desde, 'hasta'=>$hasta, 'sede'=>$sede); return sb_pe_context($db, 1); };
$out = array();
$d = $ctx('2026-09-24', '2026-10-23');
$out['predeterminado'] = $one(sb_pe_sql('sbpe_v_venta', $d, "SELECT COUNT(*) n, ROUND(SUM(venta_neta_ht),2) neto, ROUND(SUM(venta_con_impuesto),2) ttc, SUM(canal='WEB') web FROM sbpe_v_venta"));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3731_entregas', $d, 'SELECT ROUND(100*SUM(a_tiempo)/SUM(evaluables),4) puntualidad FROM sbpe_r_3731_entregas'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3715_proveedores', $d, 'SELECT ROUND(100*SUM(ordenes_otif)/SUM(ordenes_exigibles),4) otif FROM sbpe_r_3715_proveedores'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3743_satisfaccion', $d, 'SELECT ROUND(100*SUM(satisfechos)/SUM(respuestas),4) csat, SUM(respuestas) respuestas FROM sbpe_r_3743_satisfaccion'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3752_disponibilidad', $d, 'SELECT ROUND(100*SUM(segundos_disponibles)/SUM(segundos_observados),4) disp FROM sbpe_r_3752_disponibilidad'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3732_capacidad', $d, 'SELECT ROUND(100*SUM(pedidos)/SUM(capacidad_pedidos),4) util FROM sbpe_r_3732_capacidad'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3723_contribucion_canal', $d, 'SELECT ROUND(100*SUM(contribucion_ht)/SUM(venta_neta_ht),4) contrib_pct FROM sbpe_r_3723_contribucion_canal'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3762_alertas', $d, 'SELECT COUNT(*) alertas FROM sbpe_r_3762_alertas'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3712_vencimiento_merma', $d, "SELECT ROUND(SUM(valor_ht),2) merma FROM sbpe_r_3712_vencimiento_merma WHERE tipo='MERMA_REGISTRADA'"));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3744_reclamos', $d, 'SELECT SUM(reclamos_periodo) reclamos FROM sbpe_r_3744_reclamos'));
$out['predeterminado'] += $one(sb_pe_sql('sbpe_r_3713_quiebres', $d, 'SELECT SUM(incidentes_periodo) quiebres FROM sbpe_r_3713_quiebres'));
$y = $ctx('2025-01-01', '2025-12-31');
$out['anio2025'] = $one(sb_pe_sql('sbpe_v_venta', $y, 'SELECT COUNT(*) n, ROUND(SUM(venta_neta_ht),2) neto FROM sbpe_v_venta'));
$out['anio2025'] += $one(sb_pe_sql('sbpe_r_3715_proveedores', $y, 'SELECT ROUND(100*SUM(ordenes_otif)/SUM(ordenes_exigibles),4) otif FROM sbpe_r_3715_proveedores'));
$out['anio2025'] += $one(sb_pe_sql('sbpe_r_3731_entregas', $y, 'SELECT ROUND(100*SUM(a_tiempo)/SUM(evaluables),4) puntualidad FROM sbpe_r_3731_entregas'));
$out['anio2025'] += $one(sb_pe_sql('sbpe_r_3752_disponibilidad', $y, 'SELECT ROUND(100*SUM(segundos_disponibles)/SUM(segundos_observados),4) disp FROM sbpe_r_3752_disponibilidad'));
$out['anio2025'] += $one(sb_pe_sql('sbpe_r_3744_reclamos', $y, 'SELECT SUM(reclamos_periodo) reclamos FROM sbpe_r_3744_reclamos'));
$out['anio2025'] += $one(sb_pe_sql('sbpe_r_3713_quiebres', $y, 'SELECT SUM(incidentes_periodo) quiebres FROM sbpe_r_3713_quiebres'));
$s = $ctx('2026-01-01', '2026-06-30', 3);
$out['cusco_2026s1'] = $one(sb_pe_sql('sbpe_v_venta', $s, 'SELECT COUNT(*) n, ROUND(SUM(venta_neta_ht),2) neto FROM sbpe_v_venta'));
$out['cusco_2026s1'] += $one(sb_pe_sql('sbpe_r_3741_recurrencia', $s, 'SELECT SUM(clientes_identificados) clientes, SUM(clientes_recurrentes) recurrentes FROM sbpe_r_3741_recurrencia'));
foreach (array('2026-10', '2025-12') as $m) {
    $p = sb_pe_pareto($db, $d, $m); $a = sb_pe_abc($db, $d, $m, 'ventas');
    $out['pareto'][$m] = array('total'=>$p['total'], 'vital'=>$p['vital'], 'vendidos'=>$p['sold']);
    $out['abc'][$m] = array('A'=>$a['groups']['A']['productos'], 'A_valor'=>round($a['groups']['A']['valor'], 2), 'B'=>$a['groups']['B']['productos'], 'C'=>$a['groups']['C']['productos']);
}
$out['web'] = $one("SELECT COUNT(*) pedidos, SUM(estado='paid') pagados, SUM(estado='sync_failed') sin_sincronizar, SUM(estado='pending') pendientes FROM sbpe_web_pedido");
$out['web'] += $one("SELECT SUM(cerrada_en IS NULL) incidencias_abiertas FROM sbpe_web_incidencia");
$out['web'] += $one("SELECT COUNT(*) pedidos_real FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid");
// 24 · potenciales al corte (registrados sin pedido aprobado hasta el corte)
$cut = "'2026-10-23 23:59:59'"; $impago = "(p.aprobado_en IS NULL OR p.aprobado_en>$cut) AND p.creado_en<=$cut";
$pot = "FROM sbpe_web_registro r WHERE r.es_demo=1 AND r.registrado_en<=$cut AND NOT EXISTS (SELECT 1 FROM sbpe_web_pedido p WHERE p.es_demo=1 AND p.cliente_id=r.cliente_id AND p.aprobado_en<=$cut)";
$out['potenciales'] = $one("SELECT COUNT(*) total, SUM(r.local_code='PE-LIM') lima,
  SUM((SELECT MAX(p.creado_en) FROM sbpe_web_pedido p WHERE p.es_demo=1 AND p.cliente_id=r.cliente_id AND $impago) >= DATE_SUB($cut, INTERVAL 30 DAY)) calientes,
  ROUND(SUM((SELECT COALESCE(SUM(p.monto_ttc),0) FROM sbpe_web_pedido p WHERE p.es_demo=1 AND p.cliente_id=r.cliente_id AND $impago)),2) monto $pot");
$out['potenciales'] += $one("SELECT COUNT(*) pedidos_ayacucho FROM sbpe_web_pedido WHERE es_demo=1 AND local_code='PE-AYA'");
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), "\n";
