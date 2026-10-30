<?php
// Pure query-building checks: no DB connection, writes, charges or credentials.
require __DIR__.'/../../dolibarr/starbuckskpi/lib/reportes-datos.php';
$sim = sb_rep_queries('2026-09-24','2026-10-23',1,false);
$real = sb_rep_queries('2026-09-24','2026-10-23',1,true);
foreach (array('web_pedidos','web_incidencias') as $name) {
    if (strpos($sim[$name], 'llx_demomp') !== false || strpos($sim[$name], 'UNION ALL') !== false) throw new RuntimeException('Operational dependency remains in '.$name);
    if (strpos($real[$name], 'llx_demomp') === false) throw new RuntimeException('Operational source removed from '.$name);
}
if ($sim['facturas'] !== $real['facturas'] || count($sim) !== count($real)) throw new RuntimeException('Academic sources changed');
echo "OK: report-only installation excludes operational payment tables; academic queries unchanged.\n";
