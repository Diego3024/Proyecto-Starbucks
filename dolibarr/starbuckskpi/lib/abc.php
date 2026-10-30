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
