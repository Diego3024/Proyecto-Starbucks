<?php
ob_start(); require __DIR__.'/verificar_reportes.php'; ob_end_clean();
require __DIR__.'/../../dolibarr/starbuckskpi/lib/pareto.php';
$_GET=array();$ctx=sb_pe_context($db,1);$p=sb_pe_pareto($db,$ctx,'2026-10');
$expected=sb_pe_rows($db,"SELECT COUNT(*) n FROM llx_product WHERE entity=1 AND fk_product_type=0")[0]['n'];
check(count($p['rows'])==(int)$expected,'All products must appear');
$actual=sb_pe_rows($db,"SELECT SUM(d.qty) n FROM llx_facturedet d JOIN llx_facture f ON f.rowid=d.fk_facture JOIN llx_product p ON p.rowid=d.fk_product WHERE f.entity=1 AND p.entity=1 AND p.fk_product_type=0 AND f.type=0 AND f.fk_statut IN(1,2) AND f.datef>='2026-10-01' AND f.datef<'2026-11-01'")[0]['n'];
check(abs($p['total']-$actual)<0.001,'Native invoice quantities');$last=INF;$c=0;
foreach($p['rows'] as $r){check($r['unidades']<=$last,'Descending ranking');check($r['acumulado_pct']+0.0001>=$c,'Cumulative curve');$last=$r['unidades'];$c=$r['acumulado_pct'];}
check(abs($c-100)<0.0001,'Final cumulative 100%');
$empty=sb_pe_pareto($db,$ctx,'2027-12');check(count($empty['rows'])==(int)$expected && $empty['total']==0,'Empty month retains all products');
$ctx['branch']=2;$one=sb_pe_pareto($db,$ctx,'2026-07');check(count($one['rows'])==(int)$expected,'Branch includes zero-sales products');
$native=sb_pe_rows($db,"SELECT SUM(d.qty) n FROM sbpe_venta v JOIN llx_facturedet d ON d.fk_facture=v.fk_facture JOIN llx_facture f ON f.rowid=v.fk_facture WHERE v.sede_id=2 AND f.datef>='2026-07-01' AND f.datef<'2026-08-01'")[0]['n'];check(abs($native-$one['total'])<0.001,'Branch quantities');
echo json_encode(array('ok'=>true,'products'=>count($p['rows']),'october_units'=>$p['total'],'products_sold'=>$p['sold'],'products_to_80'=>$p['vital'],'final_cumulative'=>$c,'empty_month_all_products'=>true,'branch_scope'=>true),JSON_PRETTY_PRINT)."\n";
