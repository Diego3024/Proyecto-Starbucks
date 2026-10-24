<?php
ob_start();require __DIR__.'/verificar_reportes.php';ob_end_clean();
require __DIR__.'/../../dolibarr/starbuckskpi/lib/pareto.php';require __DIR__.'/../../dolibarr/starbuckskpi/lib/abc.php';
$_GET=array();$ctx=sb_pe_context($db,1);$a=sb_pe_abc($db,$ctx,'2026-10','ventas');
check(count($a['rows'])===62,'All catalog products');check($a['missing']===0,'Sales basis should not require cost');
$total=0;$count=0;foreach($a['groups']as $group){$total+=$group['valor'];$count+=$group['productos'];}
check(abs($total-$a['total'])<0.01 && $count===62,'Group totals');
check($a['groups']['A']['valor']/$total>=0.8,'A reaches 80 percent');check(($a['groups']['A']['valor']+$a['groups']['B']['valor'])/$total>=0.95,'A+B reaches 95 percent');
$c=sb_pe_abc($db,$ctx,'2026-10','costo');check($c['missing']>0,'Missing historical costs must be explicit');
foreach($c['rows']as $row) if($row['lineas_sin_costo']>0)check($row['clase']==='PENDIENTE' && $row['valor_abc']===null,'Unknown cost not low value');
$z=sb_pe_abc($db,$ctx,'2027-12','ventas');check($z['total']==0 && $z['groups']['C']['productos']===62,'No movement period');
$ctx['branch']=2;$one=sb_pe_abc($db,$ctx,'2026-07','ventas');$native=sb_pe_pareto($db,$ctx,'2026-07');check(abs($one['total']-array_sum(array_column($native['rows'],'venta_neta_ht')))<0.01,'Branch scope');
echo json_encode(array('ok'=>true,'sales_value_groups'=>$a['groups'],'historical_cost_pending_products'=>$c['missing'],'all_products'=>62,'empty_month'=>true,'branch_filter'=>true),JSON_PRETTY_PRINT)."\n";
