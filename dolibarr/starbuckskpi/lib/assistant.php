<?php
/** Bounded read-only evidence and Gemini client. No credentials in public assets. */
function sb_ai_config(){
    $path=getenv('SB_ASSISTANT_CONFIG')?:'/opt/project/runtime/assistant-config.json';
    return is_readable($path)?json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR):[];
}
function sb_ai_generate($config,$system,$question,$json=false){
    if(empty($config['key']))throw new RuntimeException('Falta configurar Gemini en el servidor.');
    $model=$config['model']??'gemini-3.1-flash-lite';
    if(!preg_match('/^gemini-[a-z0-9.\-]+$/D',$model))throw new RuntimeException('Modelo no válido.');
    $body=['system_instruction'=>['parts'=>[['text'=>$system]]],'contents'=>[['role'=>'user','parts'=>[['text'=>$question]]]],'generationConfig'=>['temperature'=>0.2,'maxOutputTokens'=>$json?700:1800]];
    if($json)$body['generationConfig']['responseMimeType']='application/json';
    if($model==='gemini-3.1-flash-lite')$body['generationConfig']['thinkingConfig']=['thinkingLevel'=>'minimal'];
    for($attempt=0;$attempt<2;$attempt++){
        $ch=curl_init('https://generativelanguage.googleapis.com/v1beta/models/'.$model.':generateContent');
        curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['Content-Type: application/json','x-goog-api-key: '.$config['key']],CURLOPT_POSTFIELDS=>json_encode($body),CURLOPT_SSL_VERIFYPEER=>true]);
        $raw=curl_exec($ch);$code=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
        if(!in_array($code,[502,503,504],true)||$attempt===1)break;
        usleep(250000);
    }
    if($raw===false)throw new RuntimeException('No se pudo conectar con Gemini. Intenta nuevamente.');
    if($code===429)throw new RuntimeException('Se alcanzó el cupo de Gemini. Espera antes de volver a consultar.');
    if(in_array($code,[502,503,504],true))throw new RuntimeException('Gemini está temporalmente ocupado. Intenta nuevamente en unos momentos.');
    if($code<200||$code>=300)throw new RuntimeException('Gemini no aceptó la solicitud (HTTP '.$code.'). Revisa la clave, modelo y cuota.');
    $data=json_decode($raw,true,512,JSON_THROW_ON_ERROR);$out='';
    foreach($data['candidates'][0]['content']['parts']??[] as$part)if(empty($part['thought']))$out.=$part['text']??'';
    if(!$out)throw new RuntimeException('Gemini no devolvió una respuesta.');
    return $json?json_decode($out,true,512,JSON_THROW_ON_ERROR):$out;
}
function sb_ai_dates($from,$to,$today){
    if(!is_string($from)||!is_string($to))throw new InvalidArgumentException('Indica fechas de inicio y fin válidas.');
    foreach([$from,$to]as$date){$d=DateTimeImmutable::createFromFormat('!Y-m-d',(string)$date);if(!$d||$d->format('Y-m-d')!==$date)throw new InvalidArgumentException('Fecha no válida.');}
    if($from>$to||$to>$today||strtotime($to)-strtotime($from)>366*86400)throw new InvalidArgumentException('Usa un período de hasta 366 días, sin fechas futuras.');
    return [$from,$to];
}
function sb_ai_rows($db,$sql){$r=$db->query($sql);if(!$r)throw new RuntimeException('No se pudo consultar la fuente de Dolibarr.');$a=[];while($o=$db->fetch_object($r))$a[]=(array)$o;$db->free($r);return $a;}
function sb_ai_evidence($db,$entity,$plan,$today){
    $p=MAIN_DB_PREFIX;$entity=(int)$entity;
    [$from,$to]=sb_ai_dates($plan['from']??'', $plan['to']??'',$today);
    [$pf,$pt]=sb_ai_dates($plan['prior_from']??'',$plan['prior_to']??'',$today);
    $term=trim((string)($plan['product']??''));if(mb_strlen($term)>100)throw new InvalidArgumentException('Producto demasiado largo.');
    $productFilter='';$matches=[];
    if($term!==''){
        $safe=$db->escape(str_replace(['%','_'],['\\%','\\_'],$term));
        $matches=sb_ai_rows($db,"SELECT rowid,ref,label FROM {$p}product WHERE entity=$entity AND (label LIKE '%$safe%' OR ref LIKE '%$safe%') ORDER BY ref LIMIT 21");
        $exact=array_values(array_filter($matches,fn($m)=>mb_strtolower($m['ref'])===mb_strtolower($term)||mb_strtolower($m['label'])===mb_strtolower($term)));
        if(count($exact)===1)$matches=$exact;
        if(!$matches||count($matches)>20)return ['needsClarification'=>true,'message'=>!$matches?'No encontré ese producto. Indica su nombre o referencia.':'Hay demasiadas coincidencias. Indica una referencia más precisa.'];
        if(count($matches)>1)return ['needsClarification'=>true,'message'=>'Encontré varios productos. Elige una referencia para consultar sus cifras.','products'=>$matches];
        $productFilter=' AND d.fk_product IN ('.implode(',',array_map('intval',array_column($matches,'rowid'))).')';
    }
    $base=" FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid WHERE f.entity=$entity AND f.type=0 AND f.fk_statut IN (1,2)";
    $totals=function($a,$b)use($db,$base,$productFilter){$a=$db->escape($a);$b=$db->escape($b);return sb_ai_rows($db,"SELECT COUNT(DISTINCT f.rowid) invoices,COALESCE(SUM(d.qty),0) units,ROUND(COALESCE(SUM(d.total_ht),0)*100) net_cents,ROUND(COALESCE(SUM(d.total_ttc),0)*100) gross_cents,MAX(f.datef) last_sale".$base." AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY)".$productFilter)[0];};
    $a=$db->escape($from);$b=$db->escape($to);
    $months=sb_ai_rows($db,"SELECT DATE_FORMAT(f.datef,'%Y-%m') month,COUNT(DISTINCT f.rowid) invoices,SUM(d.qty) units,ROUND(SUM(d.total_ht)*100) net_cents".$base." AND f.datef>=DATE_SUB('$a',INTERVAL 6 MONTH) AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY)".$productFilter." GROUP BY DATE_FORMAT(f.datef,'%Y-%m') ORDER BY month");
    $top=sb_ai_rows($db,"SELECT d.fk_product product_id,pr.ref,pr.label product,SUM(d.qty) units,ROUND(SUM(d.total_ht)*100) net_cents FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid JOIN {$p}product pr ON pr.rowid=d.fk_product AND pr.entity=f.entity WHERE f.entity=$entity AND f.type=0 AND f.fk_statut IN (1,2) AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY) GROUP BY d.fk_product,pr.ref,pr.label ORDER BY net_cents DESC LIMIT 10");
    $latest=sb_ai_rows($db,"SELECT MAX(datef) last_invoice FROM {$p}facture WHERE entity=$entity AND type=0 AND fk_statut IN (1,2)")[0];
    return ['source'=>'Facturas normales validadas de Dolibarr y sus líneas','queriedAt'=>date(DATE_ATOM),'today'=>$today,'latestInvoice'=>$latest['last_invoice'],'currency'=>'PEN','amounts'=>'céntimos; neto sin IGV; facturado no equivale a cobrado','period'=>[$from,$to],'comparison'=>[$pf,$pt],'periodDays'=>(int)((strtotime($to)-strtotime($from))/86400)+1,'comparisonDays'=>(int)((strtotime($pt)-strtotime($pf))/86400)+1,'products'=>$matches,'current'=>$totals($from,$to),'prior'=>$totals($pf,$pt),'monthly'=>$months,'topProducts'=>$top,'notes'=>['Los meses sin filas no prueban falta de demanda: pueden faltar registros.','Los datos académicos son sintéticos. No prueban causas comerciales reales.','Stock, compras, caja e incidencias no están incluidos en esta consulta.']];
}
