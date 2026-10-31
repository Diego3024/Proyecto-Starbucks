<?php
/** Read-only technical reports over native ERP sources, independent of a payment gateway. */
function sb_ti_time($value){return $value?str_replace(' ','T',$value).'-05:00':null;}
function sb_ti_academic($key){return preg_match('/^SB(?:[A-Z]{3}202[56]V1|PEDEMO|DEMO)/D',$key??'')===1;}
function sb_ti_environment($academic){return array('environment'=>$academic?'academic':'unknown','environmentName'=>$academic?'Académico':'Sin clasificar');}
function sb_ti_invoice_state($r)
{
    $total=sb_portal_cents($r['total_ttc']);$paid=sb_portal_cents($r['assigned']);
    $lines=sb_portal_cents($r['line_gross']);
    if(!$r['line_count']||$lines!==$total||sb_portal_cents($r['line_net'])!==sb_portal_cents($r['total_ht'])||sb_portal_cents($r['line_tax'])!==sb_portal_cents($r['total_tva']))return 'amount_mismatch';
    if((int)$r['paye']===1 && $paid===0 && $total>0)return 'missing_payment';
    if((int)$r['paye']===1 && $paid!==$total)return 'amount_mismatch';
    if($paid>$total)return 'amount_mismatch';
    if((int)$r['paye']===0 && $paid===$total && $total>0)return 'status_mismatch';
    return $paid<$total?'pending_balance':'ok';
}
/** $range: null = todo; array(desde,hasta) en 'Y-m-d' = solo ese intervalo (el portal pide el mes elegido y el anterior). */
function sb_portal_ti_native($db,$entity,$range=null)
{
    $p=MAIN_DB_PREFIX;$entity=(int)$entity;$out=array('payments'=>array(),'audits'=>array(),'tickets'=>array(),'health'=>array());
    $between=function($col) use ($range){ if(!$range) return ''; [$a,$b]=array_map(fn($d)=>preg_match('/^\d{4}-\d{2}-\d{2}$/D',$d)?$d:'1900-01-01',$range); return " AND $col>='$a' AND $col<DATE_ADD('$b',INTERVAL 1 DAY)"; };
    $rows=sb_portal_rows($db,"SELECT cp.rowid,cp.ref,cp.datep,cp.amount,pm.libelle method_name,COALESCE(a.assigned,0) assigned,COALESCE(a.invoices,0) invoice_count,a.invoice_refs,COALESCE(a.academic,0) academic
        FROM {$p}paiement cp LEFT JOIN {$p}c_paiement pm ON pm.id=cp.fk_paiement
        LEFT JOIN (SELECT pf.fk_paiement,SUM(pf.amount) assigned,COUNT(DISTINCT f.rowid) invoices,GROUP_CONCAT(DISTINCT f.ref ORDER BY f.ref SEPARATOR ', ') invoice_refs,
          MAX(CASE WHEN f.import_key LIKE 'SBJAN%' OR f.import_key LIKE 'SBFEB%' OR f.import_key LIKE 'SBMAR%' OR f.import_key LIKE 'SBAPR%' OR f.import_key LIKE 'SBMAY%' OR f.import_key LIKE 'SBJUN%' OR f.import_key LIKE 'SBJUL%' OR f.import_key LIKE 'SBAUG%' OR f.import_key LIKE 'SBSEP%' OR f.import_key REGEXP '^SB[A-Z]{3}202[56]V1$' OR f.import_key LIKE 'SBPEDEMO%' OR f.import_key LIKE 'SBDEMO%' THEN 1 ELSE 0 END) academic FROM {$p}paiement_facture pf JOIN {$p}facture f ON f.rowid=pf.fk_facture AND f.entity=$entity GROUP BY pf.fk_paiement) a ON a.fk_paiement=cp.rowid
        WHERE cp.entity=$entity".$between('cp.datep')." ORDER BY cp.datep,cp.rowid");
    foreach($rows as$r){$date=substr($r['datep'],0,10);$amount=sb_portal_cents($r['amount']);$assigned=sb_portal_cents($r['assigned']);
        $out['payments'][]=array_merge(sb_ti_environment((bool)$r['academic']),array('id'=>'DOL-P-'.$r['rowid'],'nativePaymentId'=>(int)$r['rowid'],'date'=>$date,'period'=>substr($date,0,7),'createdAt'=>sb_ti_time($r['datep']),'paidAt'=>sb_ti_time($r['datep']),
            'gateway'=>'dolibarr','gatewayName'=>'Dolibarr · pago nativo','status'=>'paid','statusLabel'=>'Registrado','amountCents'=>$amount,'assignedCents'=>$assigned,'unassignedCents'=>$amount-$assigned,
            'providerId'=>$r['ref'],'providerStatus'=>'Registro del ERP','orderId'=>null,'invoiceId'=>$r['invoice_refs'],'invoiceCount'=>(int)$r['invoice_count'],'paymentId'=>$r['ref'],'chargeId'=>null,'methodName'=>$r['method_name']?:'Sin medio','error'=>$assigned!==$amount?'Importe del pago y asignaciones diferentes; revisar.':''));
    }
    $rows=sb_portal_rows($db,"SELECT f.rowid,f.ref,f.datef,f.paye,f.import_key,f.total_ht,f.total_tva,f.total_ttc,
        COALESCE(d.line_count,0) line_count,d.net line_net,d.tax line_tax,d.gross line_gross,COALESCE(a.assigned,0) assigned,a.payment_refs,o.order_refs
        FROM {$p}facture f LEFT JOIN (SELECT fk_facture,COUNT(*) line_count,SUM(total_ht) net,SUM(total_tva) tax,SUM(total_ttc) gross FROM {$p}facturedet GROUP BY fk_facture) d ON d.fk_facture=f.rowid
        LEFT JOIN (SELECT pf.fk_facture,SUM(pf.amount) assigned,GROUP_CONCAT(DISTINCT cp.ref ORDER BY cp.ref SEPARATOR ', ') payment_refs FROM {$p}paiement_facture pf JOIN {$p}paiement cp ON cp.rowid=pf.fk_paiement AND cp.entity=$entity GROUP BY pf.fk_facture) a ON a.fk_facture=f.rowid
        LEFT JOIN (SELECT ee.fk_target,GROUP_CONCAT(DISTINCT co.ref ORDER BY co.ref SEPARATOR ', ') order_refs FROM {$p}element_element ee JOIN {$p}commande co ON co.rowid=ee.fk_source AND co.entity=$entity WHERE ee.sourcetype='commande' AND ee.targettype='facture' GROUP BY ee.fk_target) o ON o.fk_target=f.rowid
        WHERE f.entity=$entity AND f.type=0 AND f.fk_statut IN (1,2)".$between('f.datef')." ORDER BY f.datef,f.rowid");
    $labels=array('ok'=>'Consistente','pending_balance'=>'Saldo pendiente registrado','missing_payment'=>'Marcada pagada sin cobro','amount_mismatch'=>'Importes por revisar','status_mismatch'=>'Estado de pago por revisar');
    foreach($rows as$r){$date=substr($r['datef'],0,10);$status=sb_ti_invoice_state($r);
        $out['audits'][]=array_merge(sb_ti_environment(sb_ti_academic($r['import_key'])),array('id'=>'DOL-F-'.$r['rowid'],'date'=>$date,'period'=>substr($date,0,7),'createdAt'=>sb_ti_time($r['datef'].' 12:00:00'),
            'gateway'=>'dolibarr','gatewayName'=>'Dolibarr','status'=>$status,'statusLabel'=>$labels[$status],'invoiceId'=>$r['ref'],'orderId'=>$r['order_refs'],'paymentId'=>$r['payment_refs'],'providerId'=>null,
            'hasInvoice'=>true,'hasPayment'=>(float)$r['assigned']!=0,'amountCents'=>sb_portal_cents($r['total_ttc']),'invoiceAmountCents'=>sb_portal_cents($r['total_ttc']),'paymentAmountCents'=>sb_portal_cents($r['assigned']),
            'lineAmountCents'=>sb_portal_cents($r['line_gross']),'remainingCents'=>sb_portal_cents($r['total_ttc'])-sb_portal_cents($r['assigned']),'source'=>'Factura nativa','error'=>$status==='pending_balance'?'Saldo comercial pendiente; no se interpreta como fallo técnico.':''));
    }
    $mapping=sb_portal_table($db,'sbpe_ticket_sede')&&sb_portal_table($db,'sbpe_sede');
    $join=$mapping?' LEFT JOIN sbpe_ticket_sede tm ON tm.fk_ticket=t.rowid LEFT JOIN sbpe_sede se ON se.id=tm.sede_id AND se.entity=t.entity':'';
    $site=$mapping?"COALESCE(se.nombre,'Sin sede asignada')":"'Sin sede asignada'";
    $rows=sb_portal_rows($db,"SELECT t.rowid,t.ref,t.subject,t.fk_statut,t.datec,t.date_close,t.severity_code,t.type_code,t.import_key,$site site,
        COALESCE(NULLIF(u.login,''),'Sin asignar') assigned_to FROM {$p}ticket t LEFT JOIN {$p}user u ON u.rowid=t.fk_user_assign $join WHERE t.entity=$entity".$between('t.datec')." ORDER BY t.datec,t.rowid");
    $states=array(0=>'Sin leer',1=>'Leída',2=>'Asignada',3=>'En curso',5=>'Espera información',7=>'En espera',8=>'Cerrada',9=>'Cancelada');
    foreach($rows as$r){$date=substr($r['datec'],0,10);$closed=(int)$r['fk_statut']===8;$cancel=(int)$r['fk_statut']===9;
        $out['tickets'][]=array_merge(sb_ti_environment(sb_ti_academic($r['import_key'])),array('id'=>$r['ref'],'nativeId'=>(int)$r['rowid'],'date'=>$date,'period'=>substr($date,0,7),'createdAt'=>sb_ti_time($r['datec']),'closedAt'=>sb_ti_time($r['date_close']),
            'subject'=>$r['subject'],'severity'=>$r['severity_code']?:'NORMAL','type'=>$r['type_code'],'site'=>$r['site'],'assignee'=>$r['assigned_to'],'status'=>$closed?'closed':($cancel?'cancelled':'open'),
            'statusLabel'=>$states[(int)$r['fk_statut']]??'Otro estado','resolutionHours'=>$closed&&$r['date_close']?max(0,(strtotime($r['date_close'])-strtotime($r['datec']))/3600):null));
    }
    $checks=array(
      array('stock','Existencias y kárdex','Saldos por producto y almacén',"SELECT COUNT(*) n FROM (SELECT ps.fk_product,ps.fk_entrepot,SUM(ps.reel) qty FROM {$p}product_stock ps JOIN {$p}product pr ON pr.rowid=ps.fk_product AND pr.entity=$entity JOIN {$p}entrepot w ON w.rowid=ps.fk_entrepot AND w.entity=$entity GROUP BY ps.fk_product,ps.fk_entrepot) s LEFT JOIN (SELECT fk_product,fk_entrepot,SUM(value) qty FROM {$p}stock_mouvement GROUP BY fk_product,fk_entrepot) m ON m.fk_product=s.fk_product AND m.fk_entrepot=s.fk_entrepot WHERE ABS(s.qty-COALESCE(m.qty,0))>.000001"),
      array('negative','Existencias negativas','Almacenes de la entidad',"SELECT COUNT(*) n FROM {$p}product_stock ps JOIN {$p}product pr ON pr.rowid=ps.fk_product AND pr.entity=$entity JOIN {$p}entrepot w ON w.rowid=ps.fk_entrepot AND w.entity=$entity WHERE ps.reel<0"),
      array('units','Productos sin unidad','Requiere completar el catálogo',"SELECT COUNT(*) n FROM {$p}product WHERE entity=$entity AND fk_product_type=0 AND fk_unit IS NULL"),
      array('allocation','Asignaciones de pago','Pagos repartidos entre facturas de la misma entidad',"SELECT COUNT(*) n FROM {$p}paiement cp LEFT JOIN (SELECT pf.fk_paiement,SUM(pf.amount) amount FROM {$p}paiement_facture pf JOIN {$p}facture f ON f.rowid=pf.fk_facture AND f.entity=$entity GROUP BY pf.fk_paiement) a ON a.fk_paiement=cp.rowid WHERE cp.entity=$entity AND ABS(cp.amount-COALESCE(a.amount,0))>.005")
    );
    foreach($checks as[$id,$name,$scope,$sql]){$n=(int)sb_portal_rows($db,$sql)[0]['n'];$out['health'][]=array('id'=>$id,'name'=>$name,'scope'=>$scope,'status'=>$n?'review':'ok','statusLabel'=>$n?'Por revisar':'Sin diferencias detectadas','affected'=>$n,'period'=>'snapshot','environment'=>'all','detail'=>$id==='units'?'Una unidad ausente no se infiere a partir del nombre del producto.':'Comprobación de registros; no modifica saldos ni documentos.');}
    return $out;
}
function sb_portal_tecnica($db,$entity,$range=null)
{
    $native=sb_portal_ti_native($db,$entity,$range);$gateway=sb_portal_pasarela($db,$entity);
    $linked=array();foreach($gateway['payments']as$r)if(!empty($r['nativePaymentId']))$linked[$r['nativePaymentId']]=true;
    // The gateway view already represents its linked ERP payment. Do not count it twice.
    $payments=array_values(array_filter($native['payments'],fn($r)=>!isset($linked[$r['nativePaymentId']])));
    $native['payments']=array_merge($payments,$gateway['payments']);
    $gatewayInvoices=array_column(array_filter($gateway['audits'],fn($r)=>!empty($r['invoiceId'])),'invoiceId');
    $native['audits']=array_merge(array_values(array_filter($native['audits'],fn($r)=>!in_array($r['invoiceId'],$gatewayInvoices,true))),$gateway['audits']);
    $native['notifications']=$gateway['notifications'];$native['emails']=$gateway['emails'];
    $native['providers']=array_values(array_unique(array_column($native['payments'],'gateway')));
    $native['availability']=array('gatewayPayments'=>count($gateway['payments']),'notifications'=>count($gateway['notifications']),'emails'=>count($gateway['emails']),'tickets'=>count($native['tickets']),'nativePayments'=>count($native['payments'])-count($gateway['payments']));
    $native['latestPeriods']=array();foreach(array('tickets'=>'tickets','payments'=>'payments','consistency'=>'audits')as$page=>$key){$periods=array_column($native[$key],'period');sort($periods);$native['latestPeriods'][$page]=$periods?end($periods):null;}
    $native['periods']=array_values(array_unique(array_merge(array_column($native['tickets'],'period'),array_column($native['payments'],'period'),array_column($native['audits'],'period'),array_column($native['notifications'],'period'),array_column($native['emails'],'period'))));sort($native['periods']);
    if($range){
        $p=MAIN_DB_PREFIX;$entity=(int)$entity;$m=fn($sql)=>array_column(sb_portal_rows($db,$sql),'m');
        $months=array('tickets'=>$m("SELECT DISTINCT DATE_FORMAT(datec,'%Y-%m') m FROM {$p}ticket WHERE entity=$entity AND datec IS NOT NULL"),
            'payments'=>$m("SELECT DISTINCT DATE_FORMAT(datep,'%Y-%m') m FROM {$p}paiement WHERE entity=$entity AND datep IS NOT NULL"),
            'consistency'=>$m("SELECT DISTINCT DATE_FORMAT(datef,'%Y-%m') m FROM {$p}facture WHERE entity=$entity AND type=0 AND fk_statut IN (1,2) AND datef IS NOT NULL"));
        foreach(array('payments'=>'payments','consistency'=>'audits') as $page=>$key) $months[$page]=array_merge($months[$page],array_column($gateway[$key],'period'));
        foreach($months as$page=>$list){sort($list);$native['latestPeriods'][$page]=$list?end($list):null;}
        $native['periods']=array_values(array_unique(array_merge($native['periods'],...array_values($months))));sort($native['periods']);
        $count=fn($sql)=>(int)sb_portal_rows($db,$sql)[0]['n'];
        $native['availability']['tickets']=$count("SELECT COUNT(*) n FROM {$p}ticket WHERE entity=$entity");
        $native['availability']['nativePayments']=$count("SELECT COUNT(*) n FROM {$p}paiement WHERE entity=$entity")-count($linked);
    }
    return $native;
}
