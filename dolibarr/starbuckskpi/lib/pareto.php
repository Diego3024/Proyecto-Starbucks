<?php
/** Monthly product Pareto, from native invoice lines in the academic Peru cohort. */
function sb_pe_pareto($db,$ctx,$month) {
    if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',(string)$month)) $month=substr($ctx['to'],0,7);
    $period=$ctx;$period['from']=$month.'-01';
    $period['end']=(new DateTimeImmutable($period['from']))->modify('+1 month')->format('Y-m-d');
    $period['to']=(new DateTimeImmutable($period['end']))->modify('-1 day')->format('Y-m-d');
    $period['cutoff']=$period['to'].' 23:59:59';
    // All native physical products, including those with no sales. Invoice dates define the month.
    // Never attribute an unmapped local sale to one of the six simulated branches.
    $entity=(int)$ctx['entity'];$branchFilter='';
    if($ctx['branch']) {
        $branch=sb_pe_rows($db,'SELECT fk_entrepot FROM sbpe_sede WHERE entity='.$entity.' AND id='.(int)$ctx['branch']);
        $warehouse=$branch?(int)$branch[0]['fk_entrepot']:0;
        $branchFilter=' AND (EXISTS (SELECT 1 FROM sbpe_venta v WHERE v.fk_facture=f.rowid AND v.sede_id='.(int)$ctx['branch'].') OR (NOT EXISTS (SELECT 1 FROM sbpe_venta v WHERE v.fk_facture=f.rowid) AND d.fk_warehouse='.$warehouse.'))';
    }
    $rows=sb_pe_rows($db,"SELECT p.rowid fk_product,p.ref,p.label producto,COALESCE(v.unidades,0) unidades,ROUND(COALESCE(v.neto,0),2) venta_neta_ht FROM llx_product p LEFT JOIN (SELECT d.fk_product,SUM(d.qty) unidades,SUM(d.total_ht) neto FROM llx_facturedet d JOIN llx_facture f ON f.rowid=d.fk_facture WHERE f.entity=".$entity." AND f.type=0 AND f.fk_statut IN (1,2) AND f.datef>='".$period['from']." 00:00:00' AND f.datef<'".$period['end']." 00:00:00'".$branchFilter." GROUP BY d.fk_product) v ON v.fk_product=p.rowid WHERE p.entity=".$entity." AND p.fk_product_type=0 ORDER BY unidades DESC,p.ref ASC");
    $total=array_sum(array_column($rows,'unidades'));$running=0;$vital=0;
    foreach($rows as &$row) {
        $before=$running;$running+=(float)$row['unidades'];
        $row['participacion_pct']=$total?100*(float)$row['unidades']/$total:0;
        $row['acumulado_pct']=$total?100*$running/$total:0;
        $row['grupo_80']=$total>0 && (float)$row['unidades']>0 && $before<0.8*$total;
        if($row['grupo_80'])$vital++;
    } unset($row);
    return array('month'=>$month,'rows'=>$rows,'total'=>$total,'vital'=>$vital,'sold'=>count(array_filter($rows,function($r){return (float)$r['unidades']>0;})),'context'=>$period);
}
function sb_render_pareto($db,$ctx,$dashboard,$month) {
    $data=sb_pe_pareto($db,$ctx,$month);$rows=$data['rows'];$h='starbuckskpi_h';
    $names=array(1=>'Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre');
    $label=$names[(int)substr($data['month'],5,2)].' '.substr($data['month'],0,4);
    print '<section class="sb-card sb-pareto" id="pareto-productos"><div class="sb-eyebrow">ANALÍTICA DESCRIPTIVA · PRODUCTOS</div><h3>Pareto de productos más vendidos</h3>';
    print '<p>Barras: unidades vendidas, de mayor a menor. Línea naranja: porcentaje acumulado de unidades. La referencia del 80 % permite identificar los productos que concentran la demanda; no se presupone que sean el 20 % del catálogo.</p>';
    print '<form class="sb-filters" method="get" action="#pareto-productos"><input type="hidden" name="dashboard" value="'.(int)$dashboard.'"><input type="hidden" name="mainmenu" value="starbuckskpi"><input type="hidden" name="sede" value="'.(int)$ctx['branch'].'"><input type="hidden" name="desde" value="'.$h($ctx['from']).'"><input type="hidden" name="hasta" value="'.$h($ctx['to']).'"><label>Mes del Pareto<input type="month" name="mes_pareto" value="'.$h($data['month']).'" min="2000-01" max="2100-12" required></label><button type="submit">Ver mes</button></form>';
    print '<p class="sb-period"><strong>'.$h($label).'</strong> · '.($ctx['branch']?'sede seleccionada':'todos los registros de la entidad').'. Este gráfico utiliza el mes completo elegido y la sede del filtro superior, independientemente del intervalo general. Incluye todos los productos físicos, incluso sin ventas, y todas las facturas de venta validadas o pagadas de Dolibarr. Los borradores, las facturas abandonadas y los pedidos sin factura validada no se cuentan. Se actualiza al abrir el reporte o pulsar Ver mes. Las sedes ficticias solo incluyen documentos con una asignación conocida.</p>';
    if(!$rows){ print '<p class="sb-empty">No hay productos en el catálogo.</p></section>';return; }
    if(!$data['total']) print '<p class="sb-empty">No hay ventas registradas en este mes y sede. Se muestran todos los productos con cero unidades; el porcentaje acumulado no tiene medición.</p>';
    print '<div class="sb-kpi-list"><div><strong>'.sb_pe_number($data['total']).'</strong><span>Unidades del mes</span></div><div><strong>'.count($rows).'</strong><span>Productos del catálogo</span></div><div><strong>'.$data['vital'].' de '.count($rows).'</strong><span>Productos que alcanzan al menos el 80 %</span></div></div>';
    $count=count($rows);$w=max(900,100*$count+140);$left=65;$right=$w-65;$top=45;$bottom=310;$plot=$right-$left;
    $max=max(array_column($rows,'unidades'));$axis=max(5,ceil($max/5)*5);$step=$plot/$count;$points=array();
    print '<p class="sb-period">El gráfico contiene los '.count($rows).' productos; desplázalo horizontalmente para verlos todos. Productos con ventas este mes: '.$data['sold'].'. La tabla inferior muestra el ranking completo.</p>';
    print '<div class="sb-pareto-scroll"><svg class="sb-pareto-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '.$w.' 425" style="min-width:'.$w.'px" role="img" aria-labelledby="pareto-title pareto-desc"><title id="pareto-title">Pareto de unidades vendidas · '.$h($label).'</title><desc id="pareto-desc">Productos ordenados por unidades, con porcentaje acumulado y referencia del 80 por ciento. Los valores exactos están en la tabla siguiente.</desc>';
    for($i=0;$i<=5;$i++) {
        $y=$bottom-($bottom-$top)*$i/5;
        print '<line x1="'.$left.'" x2="'.$right.'" y1="'.$y.'" y2="'.$y.'" stroke="#dce8df"/><text x="'.($left-10).'" y="'.($y+4).'" text-anchor="end">'.sb_pe_number($axis*$i/5).'</text><text x="'.($right+10).'" y="'.($y+4).'">'.($i*20).' %</text>';
    }
    $y80=$bottom-($bottom-$top)*0.8;
    print '<line x1="'.$left.'" x2="'.$right.'" y1="'.$y80.'" y2="'.$y80.'" stroke="#b67617" stroke-dasharray="7 5"/><text x="'.$left.'" y="23">Unidades</text><text x="'.$right.'" y="23" text-anchor="end">Acumulado (%)</text>';
    foreach($rows as $i=>$r) {
        $x=$left+$step*($i+0.5);$height=($bottom-$top)*(float)$r['unidades']/$axis;$y=$bottom-$height;
        $lineY=$bottom-($bottom-$top)*$r['acumulado_pct']/100;$points[]=round($x,2).','.round($lineY,2);
        print '<rect x="'.($x-$step*.32).'" y="'.$y.'" width="'.($step*.64).'" height="'.$height.'" rx="3" fill="'.($r['grupo_80']?'#0b6747':'#9fc8b3').'"><title>'.$h($r['producto']).': '.sb_pe_number($r['unidades']).' unidades · acumulado '.sb_pe_number($data['total']?$r['acumulado_pct']:null,'pct').'</title></rect><text x="'.$x.'" y="'.max(35,$y-8).'" text-anchor="middle">'.sb_pe_number($r['unidades']).'</text><text transform="translate('.$x.',330) rotate(-28)" text-anchor="end">'.$h($r['ref']).'</text>';
    }
    if($data['total']) print '<polyline points="'.implode(' ',$points).'" fill="none" stroke="#d97919" stroke-width="3"/>';
    foreach(($data['total']?$points:array()) as $i=>$point){list($x,$y)=explode(',',$point);print '<circle cx="'.$x.'" cy="'.$y.'" r="4" fill="#d97919"><title>'.$h($rows[$i]['producto']).': '.sb_pe_number($rows[$i]['acumulado_pct'],'pct').' acumulado</title></circle>';}
    print '</svg></div><p class="sb-pareto-legend"><span>■ Unidades: grupo que alcanza el 80 %</span><span class="sb-pareto-muted">■ Resto de productos</span><span class="sb-pareto-line">● Porcentaje acumulado / referencia 80 %</span></p>';
    print '<div class="sb-table-wrap"><table class="sb-detail-table"><caption>Ranking mensual de productos · '.$h($label).'</caption><thead><tr><th>Orden</th><th>Producto</th><th>Unidades</th><th>Participación</th><th>Acumulado</th><th>Venta neta sin IGV</th></tr></thead><tbody>';
    foreach($rows as $i=>$r) print '<tr><td>'.($i+1).'</td><td><a href="'.DOL_URL_ROOT.'/product/card.php?id='.(int)$r['fk_product'].'">'.$h($r['producto']).'</a><br><small>'.$h($r['ref']).'</small></td><td>'.sb_pe_number($r['unidades']).'</td><td>'.sb_pe_number($data['total']?$r['participacion_pct']:null,'pct').'</td><td>'.sb_pe_number($r['acumulado_pct'],'pct').'</td><td>'.sb_pe_number($r['venta_neta_ht'],'money').'</td></tr>';
    print '</tbody></table></div><p class="sb-metric-source">Fuente: llx_product, llx_facturedet y llx_facture de esta entidad. Incluye los datos académicos y las ventas operativas; no representa ventas reales de Starbucks. El ranking mide unidades de facturas de venta, no importe monetario ni cobros bancarios. No se descuentan notas de crédito en este ranking de ventas brutas.</p></section>';
}
