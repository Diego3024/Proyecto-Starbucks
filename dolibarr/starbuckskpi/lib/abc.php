<?php
/** ABC inventory control by native sales value or recorded historical consumption cost. */
function sb_pe_abc($db,$ctx,$month,$basis='ventas') {
    $basis=$basis==='costo'?'costo':'ventas';$data=sb_pe_pareto($db,$ctx,$month);$period=$data['context'];
    $entity=(int)$ctx['entity'];$scope='';$stockScope=' WHERE e.entity='.$entity;
    if($ctx['branch']) {
        $s=sb_pe_rows($db,'SELECT fk_entrepot FROM sbpe_sede WHERE entity='.$entity.' AND id='.(int)$ctx['branch']);$warehouse=$s?(int)$s[0]['fk_entrepot']:0;
        $scope=' AND (EXISTS (SELECT 1 FROM sbpe_venta v WHERE v.fk_facture=f.rowid AND v.sede_id='.(int)$ctx['branch'].') OR (NOT EXISTS (SELECT 1 FROM sbpe_venta v WHERE v.fk_facture=f.rowid) AND d.fk_warehouse='.$warehouse.'))';
        $stockScope.=' AND ps.fk_entrepot='.$warehouse;
    }
    $costs=sb_pe_rows($db,"SELECT d.fk_product,SUM(d.qty*COALESCE(d.buy_price_ht,0)) costo,SUM(CASE WHEN d.qty>0 AND COALESCE(d.buy_price_ht,0)<=0 THEN 1 ELSE 0 END) lineas_sin_costo FROM llx_facturedet d JOIN llx_facture f ON f.rowid=d.fk_facture WHERE f.entity=".$entity." AND f.type=0 AND f.fk_statut IN(1,2) AND f.datef>='".$period['from']." 00:00:00' AND f.datef<'".$period['end']." 00:00:00'".$scope.' GROUP BY d.fk_product');
    $stocks=sb_pe_rows($db,'SELECT ps.fk_product,SUM(ps.reel) stock FROM llx_product_stock ps JOIN llx_entrepot e ON e.rowid=ps.fk_entrepot'.$stockScope.' GROUP BY ps.fk_product');
    $byCost=array_column($costs,null,'fk_product');$byStock=array_column($stocks,'stock','fk_product');$rows=$data['rows'];$total=0;$missing=0;
    foreach($rows as &$r) {
        $c=$byCost[$r['fk_product']]??array('costo'=>0,'lineas_sin_costo'=>0);$r['stock_actual']=(float)($byStock[$r['fk_product']]??0);
        $r['lineas_sin_costo']=(int)$c['lineas_sin_costo'];
        $r['valor_abc']=$basis==='ventas'?(float)$r['venta_neta_ht']:($r['lineas_sin_costo']?null:(float)$c['costo']);
        if($r['valor_abc']===null)$missing++;else $total+=max(0,$r['valor_abc']);
    }unset($r);
    usort($rows,function($a,$b){if($a['valor_abc']===null && $b['valor_abc']!==null)return 1;if($b['valor_abc']===null && $a['valor_abc']!==null)return -1;return ($b['valor_abc']<=>$a['valor_abc'])?:strcmp($a['ref'],$b['ref']);});
    $running=0;$groups=array();foreach(array('A','B','C','PENDIENTE')as $g)$groups[$g]=array('productos'=>0,'valor'=>0,'sin_stock'=>0);
    foreach($rows as &$r) {
        if($r['valor_abc']===null){$r['clase']='PENDIENTE';$r['participacion_abc']=null;$r['acumulado_abc']=null;}
        else {
            $before=$total?100*$running/$total:0;$value=max(0,$r['valor_abc']);
            $r['clase']=$value<=0?'C':($before<80?'A':($before<95?'B':'C'));
            $running+=$value;$r['participacion_abc']=$total?100*$value/$total:null;$r['acumulado_abc']=$total?100*$running/$total:null;
        }
        $g=$r['clase'];$groups[$g]['productos']++;$groups[$g]['valor']+=max(0,(float)$r['valor_abc']);if($r['stock_actual']<=0)$groups[$g]['sin_stock']++;
    }unset($r);
    return array('rows'=>$rows,'groups'=>$groups,'total'=>$total,'missing'=>$missing,'basis'=>$basis,'month'=>$data['month']);
}
function sb_render_abc_chart($data) {
    $h='starbuckskpi_h';$colors=array('A'=>'#08734f','B'=>'#d89b21','C'=>'#829e90');$circ=2*M_PI*82;$offset=0;
    print '<div class="sb-abc-overview"><div class="sb-abc-donut"><svg viewBox="0 0 280 280" role="img" aria-labelledby="abc-chart-title abc-chart-description"><title id="abc-chart-title">Distribución ABC del valor · '.$h($data['month']).'</title><desc id="abc-chart-description">Cada segmento representa la participación de una clase en el valor total clasificado. La leyenda presenta los porcentajes y la cantidad de productos.</desc><circle cx="140" cy="140" r="82" fill="none" stroke="#e6eee8" stroke-width="36"/>';
    foreach(array('A','B','C')as $class) {
        $g=$data['groups'][$class];$share=$data['total']?100*$g['valor']/$data['total']:0;$length=$circ*$share/100;
        if($length>0)print '<circle cx="140" cy="140" r="82" fill="none" stroke="'.$colors[$class].'" stroke-width="36" stroke-dasharray="'.$length.' '.max(0,$circ-$length).'" stroke-dashoffset="'.(-$offset).'" transform="rotate(-90 140 140)"><title>Clase '.$class.': '.sb_pe_number($share,'pct').' del valor</title></circle>';
        $offset+=$length;
    }
    print '<text x="140" y="130" text-anchor="middle" class="sb-abc-donut-big">'.($data['total']?'ABC':'Sin valor').'</text><text x="140" y="155" text-anchor="middle" class="sb-abc-donut-small">'.$h($data['month']).'</text><text x="140" y="178" text-anchor="middle" class="sb-abc-donut-small">'.($data['basis']==='ventas'?'Venta neta':'Costo histórico').'</text></svg></div><div class="sb-abc-chart-legend"><h4>¿Dónde se concentra el valor?</h4><p>El tamaño del segmento representa valor, no cantidad de productos.</p>';
    foreach(array('A','B','C')as $class) {
        $g=$data['groups'][$class];$share=$data['total']?100*$g['valor']/$data['total']:null;
        print '<div class="sb-abc-chart-row"><span class="sb-abc-color" style="background:'.$colors[$class].'"></span><div><strong>Clase '.$class.' · '.sb_pe_number($share,'pct').'</strong><small>'.$g['productos'].' productos · '.sb_pe_number($g['valor'],'money').'</small></div></div>';
    }
    if($data['missing'])print '<p class="sb-abc-chart-partial">'.$data['missing'].' productos pendientes por costo faltante, fuera del gráfico.</p>';
    print '<p class="sb-metric-source">Referencia: A ≈ 80 %, B ≈ 15 % y C ≈ 5 %. Las participaciones reales dependen de los productos que cruzan cada umbral.</p></div></div>';
}
function sb_render_abc($db,$ctx,$dashboard,$month,$basis) {
    $data=sb_pe_abc($db,$ctx,$month,$basis);$h='starbuckskpi_h';
    print '<section class="sb-card sb-abc" id="abc-inventario"><div class="sb-eyebrow">CONTROL DE INVENTARIO · ABC</div><h3>Análisis ABC de productos · criterio 80/15/5</h3>';
    sb_render_abc_chart($data);
    print '<p>Clasifica todos los productos por su valor del mes: A concentra aproximadamente el primer 80 %, B el siguiente 15 % y C el resto. Se incluye en cada grupo el producto que cruza su umbral. El 80/20 es una referencia; no se obliga a que el 20 % de productos genere el 80 % del valor.</p>';
    print '<form class="sb-filters" method="get" action="#abc-inventario"><input type="hidden" name="dashboard" value="'.(int)$dashboard.'"><input type="hidden" name="mainmenu" value="starbuckskpi"><input type="hidden" name="sede" value="'.(int)$ctx['branch'].'"><input type="hidden" name="desde" value="'.$h($ctx['from']).'"><input type="hidden" name="hasta" value="'.$h($ctx['to']).'"><label>Mes del ABC<input type="month" name="mes_abc" value="'.$h($data['month']).'" required></label><label>Valor para clasificar<select name="criterio_abc"><option value="ventas"'.($data['basis']==='ventas'?' selected':'').'>Venta neta sin IGV</option><option value="costo"'.($data['basis']==='costo'?' selected':'').'>Costo histórico consumido</option></select></label><button>Actualizar ABC</button></form>';
    print '<p class="sb-period">Mes completo: '.$h($data['month']).' · '.($ctx['branch']?'sede seleccionada':'todos los almacenes de la entidad').'. El saldo es actual; la clasificación utiliza el mes elegido y se recalcula al consultar. Las facturas deben estar validadas o pagadas. Las notas de crédito no se descuentan.</p>';
    if($data['missing'])print '<p class="sb-warning">'.$data['missing'].' productos quedan PENDIENTES: tienen líneas vendidas sin costo histórico válido. Se excluyen del denominador de costo para no inventar su valor; la clasificación restante es parcial.</p>';
    if(!$data['total'])print '<p class="sb-empty">Sin valor positivo en el mes para el criterio elegido. No hay una concentración ABC medible; los productos sin movimiento figuran en C para revisión.</p>';
    $advice=array('A'=>'Control frecuente, revisar faltantes y priorizar reposición autorizada.','B'=>'Revisión periódica y reposición según consumo.','C'=>'Control simplificado; revisar baja rotación o ausencia de movimiento.');
    print '<div class="sb-abc-groups">';
    foreach(array('A','B','C')as $class) {
        $g=$data['groups'][$class];$share=$data['total']?100*$g['valor']/$data['total']:null;
        print '<div class="sb-abc-group sb-abc-'.$class.'"><h4>Clase '.$class.'</h4><strong>'.$g['productos'].' productos</strong><p>'.sb_pe_number($g['valor'],'money').' · '.sb_pe_number($share,'pct').' del valor</p><div class="sb-track"><span style="width:'.round($share??0,2).'%"></span></div><p>'.$g['sin_stock'].' sin stock actual</p><small>'.$advice[$class].'</small></div>';
    }
    print '</div><div class="sb-table-wrap"><table class="sb-detail-table"><caption>Inventario ABC · '.$h($data['month']).' · '.($data['basis']==='ventas'?'venta neta':'costo histórico').'</caption><thead><tr><th>Clase</th><th>Producto</th><th>Unidades vendidas</th><th>Valor del criterio</th><th>Participación</th><th>Acumulado</th><th>Stock actual</th><th>Observación</th></tr></thead><tbody>';
    foreach($data['rows']as $r) {
        $note=$r['clase']==='PENDIENTE'?'Completar costos históricos':($r['unidades']<=0?'Sin ventas en el mes':($r['stock_actual']<=0?'Revisar faltante':'Revisar según su clase'));
        print '<tr><td><strong>'.$h($r['clase']).'</strong></td><td><a href="'.DOL_URL_ROOT.'/product/stock/product.php?id='.(int)$r['fk_product'].'">'.$h($r['producto']).'</a><br><small>'.$h($r['ref']).'</small></td><td>'.sb_pe_number($r['unidades']).'</td><td>'.sb_pe_number($r['valor_abc'],'money').'</td><td>'.sb_pe_number($r['participacion_abc'],'pct').'</td><td>'.sb_pe_number($r['acumulado_abc'],'pct').'</td><td>'.sb_pe_number($r['stock_actual']).'</td><td>'.$note.'</td></tr>';
    }
    print '</tbody></table></div><p class="sb-metric-source">Fuente: llx_product, llx_facture, llx_facturedet y llx_product_stock. Incluye registros académicos y operativos de la entidad. Es una priorización descriptiva; no emite compras ni cambia stock. El costo histórico consumido usa qty × buy_price_ht; no equivale al valor actual del inventario ni al consumo de insumos de una receta.</p></section>';
}
