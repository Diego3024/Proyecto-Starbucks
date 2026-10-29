<?php
// Read-only checks for an independent academic VM. No credentials are printed.
require __DIR__.'/../reportes-peru/verificar_reportes.php';
require __DIR__.'/../../dolibarr/starbuckskpi/lib/pareto.php';
require __DIR__.'/../../dolibarr/starbuckskpi/lib/abc.php';
$_GET = array();
$ctx = sb_pe_context($db, 1);
$r = sb_pe_rows($db, 'SELECT COUNT(*) n FROM llx_product WHERE entity=1 AND fk_product_type=0');
$expected = (int) $r[0]['n'];
$a = sb_pe_abc($db, $ctx, '2026-10', 'ventas');
$p = sb_pe_pareto($db, $ctx, '2026-10');
check(count($a['rows']) === $expected, 'ABC: complete physical catalog');
check(count($p['rows']) === $expected, 'Pareto: complete physical catalog');
$sum=0; $count=0;
foreach ($a['groups'] as $group) { $sum += $group['valor']; $count += $group['productos']; }
check(abs($sum-$a['total']) < 0.01 && $count === $expected, 'ABC: group totals');
$empty=sb_pe_abc($db,$ctx,'2027-12','ventas');
check($empty['total']==0 && count($empty['rows'])===$expected,'Empty month preserves catalog');
echo json_encode(array('ok'=>true,'catalog_products'=>$expected,'checks'=>'18 cohort reports plus ABC/Pareto catalog and empty month; no fixed operational catalog count'), JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE)."\n";
