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
