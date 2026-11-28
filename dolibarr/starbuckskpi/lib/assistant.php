<?php
/** Bounded read-only evidence and Gemini client. No credentials in public assets. */
function sb_ai_config(){
    $path=getenv('SB_ASSISTANT_CONFIG')?:'/opt/project/runtime/assistant-config.json';
    return is_readable($path)?json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR):[];
}
function sb_ai_generate($config,$system,$question,$json=false){
    if(empty($config['key']))throw new RuntimeException('Falta configurar Gemini en el servidor.');
    $model=$json?($config['plannerModel']??$config['model']??'gemini-3.1-flash-lite'):($config['model']??'gemini-3.1-flash-lite');
    if(!preg_match('/^gemini-[a-z0-9.\-]+$/D',$model))throw new RuntimeException('Modelo no válido.');
    $temp=isset($config['temperature'])?(float)$config['temperature']:($json?0.1:0.25);
    $topP=isset($config['topP'])?(float)$config['topP']:0.85;
    $body=['system_instruction'=>['parts'=>[['text'=>$system]]],'contents'=>[['role'=>'user','parts'=>[['text'=>$question]]]],'generationConfig'=>['maxOutputTokens'=>$json?1100:2600,'temperature'=>$temp,'topP'=>$topP]];
    if($json)$body['generationConfig']['responseMimeType']='application/json';
    if(in_array($model,['gemini-3.1-flash-lite','gemini-3.5-flash-lite'],true))$body['generationConfig']['thinkingConfig']=['thinkingLevel'=>'minimal'];
    $deadline=$config['_deadline']??microtime(true)+90;
    for($attempt=0;$attempt<2;$attempt++){
        $remaining=(int)floor($deadline-microtime(true));
        if($remaining<1)throw new RuntimeException('Gemini tardó demasiado en responder. Tu pregunta se conserva; puedes volver a enviarla.');
        $ch=curl_init('https://generativelanguage.googleapis.com/v1beta/models/'.$model.':generateContent');
        curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>min(8,$remaining),CURLOPT_TIMEOUT=>min(35,$remaining),CURLOPT_HTTPHEADER=>['Content-Type: application/json','x-goog-api-key: '.$config['key']],CURLOPT_POSTFIELDS=>json_encode($body),CURLOPT_SSL_VERIFYPEER=>true]);
        $raw=curl_exec($ch);$code=curl_getinfo($ch,CURLINFO_HTTP_CODE);$errno=curl_errno($ch);curl_close($ch);
        if(function_exists('dol_syslog')&&($errno||$code>=400))dol_syslog('Asesor Gemini: model='.$model.' HTTP='.$code.' curl='.$errno.' attempt='.($attempt+1),LOG_WARNING);
        if(!sb_ai_retryable($code,$errno)||$attempt===1||$deadline-microtime(true)<3)break;
        usleep(1000000+random_int(0,250000));
    }
    if($raw===false&&$errno===28)throw new RuntimeException('Gemini tardó demasiado en responder. Tu pregunta se conserva; puedes volver a enviarla.');
    if($raw===false)throw new RuntimeException('No se pudo conectar con Gemini. Intenta nuevamente.');
    if($code===429)throw new RuntimeException('Se alcanzó el cupo de Gemini. Espera antes de volver a consultar.');
    if(in_array($code,[502,503,504],true))throw new RuntimeException('Gemini está temporalmente ocupado. Intenta nuevamente en unos momentos.');
    if($code<200||$code>=300)throw new RuntimeException('Gemini no aceptó la solicitud (HTTP '.$code.'). Revisa la clave, modelo y cuota.');
    $data=json_decode($raw,true,512,JSON_THROW_ON_ERROR);$out='';
    foreach($data['candidates'][0]['content']['parts']??[] as$part)if(empty($part['thought']))$out.=$part['text']??'';
    if(!$out)throw new RuntimeException('Gemini no devolvió una respuesta.');
    return $json?json_decode($out,true,512,JSON_THROW_ON_ERROR):$out;
}
function sb_ai_retryable($code,$errno){return in_array((int)$code,[408,500,502,503,504],true)||in_array((int)$errno,[6,7,28,52,56],true);}
function sb_ai_dates($from,$to,$today){
    if(!is_string($from)||!is_string($to))throw new InvalidArgumentException('Indica fechas de inicio y fin válidas.');
    foreach([$from,$to]as$date){$d=DateTimeImmutable::createFromFormat('!Y-m-d',(string)$date);if(!$d||$d->format('Y-m-d')!==$date)throw new InvalidArgumentException('Fecha no válida.');}
    if($from>$to||$to>$today||strtotime($to)-strtotime($from)>366*86400)throw new InvalidArgumentException('Usa un período de hasta 366 días, sin fechas futuras.');
    return [$from,$to];
}
function sb_ai_rows($db,$sql){$r=$db->query($sql);if(!$r)throw new RuntimeException('No se pudo consultar la fuente de Dolibarr.');$a=[];while($o=$db->fetch_object($r))$a[]=(array)$o;$db->free($r);return $a;}
function sb_ai_text($text){return strtr(mb_strtolower($text),['á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ü'=>'u']);}
/** Resolve relative months before validating any optional model date proposal. */
function sb_ai_period($question,$period,$today,$proposal=[]){
    $q=sb_ai_text($question);$q=preg_replace('/\b(\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+ultimos?\s+mes(?:es)?\b/u','ultimos $1 meses',$q);$now=new DateTimeImmutable($today,new DateTimeZone('America/Lima'));
    $start=$now->modify('first day of this month');$label='Período del reporte';
    $numbers=['un'=>1,'uno'=>1,'dos'=>2,'tres'=>3,'cuatro'=>4,'cinco'=>5,'seis'=>6,'siete'=>7,'ocho'=>8,'nueve'=>9,'diez'=>10,'once'=>11,'doce'=>12];$n=null;
    if(preg_match('/ultim[oa]s?\s+(\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+mes(?:es)?\b/u',$q,$m))$n=$numbers[$m[1]]??(int)$m[1];
    elseif(preg_match('/ultimo\s+trimestre/u',$q))$n=3;
    if($n!==null){
        if($n<1||$n>12)throw new InvalidArgumentException('Puedes consultar entre uno y doce meses.');
        $include=preg_match('/hasta hoy|incluy\w*\s+(?:el\s+)?mes actual|incluy\w*\s+(?:el\s+)?mes en curso/u',$q);
        $from=$start->modify('-'.($include?$n-1:$n).' months');$to=$include?$now:$start->modify('-1 day');
        $priorTo=$from->modify('-1 day');$priorFrom=$from->modify('-'.$n.' months');
        return ['from'=>$from->format('Y-m-d'),'to'=>$to->format('Y-m-d'),'prior_from'=>$priorFrom->format('Y-m-d'),'prior_to'=>$priorTo->format('Y-m-d'),'periodLabel'=>$include?'Últimos '.$n.' meses incluyendo el actual hasta hoy':'Últimos '.$n.' meses calendario completos, anteriores al mes actual'];
    }
    if(preg_match('/hasta hoy|mes actual|este mes|mes en curso/u',$q)){$from=$start;$to=$now;$label='Mes actual hasta hoy';}
    elseif(preg_match('/mes pasado|mes anterior/u',$q)&&!preg_match('/compar|respecto|frente/u',$q)){$from=$start->modify('-1 month');$to=$start->modify('-1 day');$label='Mes anterior completo';}
    else{
        $valid=false;
        if(!empty($proposal['from'])&&!empty($proposal['to']))try{sb_ai_dates($proposal['from'],$proposal['to'],$today);$valid=true;}catch(InvalidArgumentException $e){}
        if($valid){$from=new DateTimeImmutable($proposal['from']);$to=new DateTimeImmutable($proposal['to']);$label='Fechas solicitadas';}
        else{$from=DateTimeImmutable::createFromFormat('!Y-m-d',$period.'-01');if(!$from||$from->format('Y-m')!==$period||$from>$now)$from=$start;$to=min($from->modify('last day of this month'),$now);}
    }
    $priorTo=$from->modify('-1 day');$days=$from->diff($to)->days+1;
    $months=(($to->format('Y')-$from->format('Y'))*12+(int)$to->format('n')-(int)$from->format('n')+1);
    $full=$from->format('d')==='01'&&$to->format('Y-m-d')===$to->modify('last day of this month')->format('Y-m-d');
    $priorFrom=$full?$from->modify('-'.$months.' months'):$priorTo->modify('-'.($days-1).' days');
    if(!empty($proposal['prior_from'])&&!empty($proposal['prior_to']))try{sb_ai_dates($proposal['prior_from'],$proposal['prior_to'],$today);$priorFrom=new DateTimeImmutable($proposal['prior_from']);$priorTo=new DateTimeImmutable($proposal['prior_to']);}catch(InvalidArgumentException $e){}
    return ['from'=>$from->format('Y-m-d'),'to'=>$to->format('Y-m-d'),'prior_from'=>$priorFrom->format('Y-m-d'),'prior_to'=>$priorTo->format('Y-m-d'),'periodLabel'=>$label];
}
function sb_ai_permissions($user){
    $has=fn($m,$a,$b='')=>(bool)$user->admin||$user->hasRight($m,$a,$b);
    return ['sales'=>$has('facture','lire'),'stock'=>$has('stock','lire')&&$has('produit','lire'),'orders'=>$has('commande','lire'),'purchases'=>$has('fournisseur','commande','lire'),'tickets'=>$has('ticket','read'),'payments'=>$has('facture','lire')];
}
function sb_ai_rank_options($question){
    $q=sb_ai_text($question);
    return ['direction'=>preg_match('/menos vend|menor venta|peor vend|sin venta|no se.*vend/u',$q)?'asc':'desc','metric'=>preg_match('/importe|ingreso|factur|monto|dinero|soles/u',$q)?'net_cents':'units'];
}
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
    $totals=function($a,$b)use($db,$base,$productFilter){$a=$db->escape($a);$b=$db->escape($b);return sb_ai_rows($db,"SELECT COUNT(DISTINCT f.rowid) invoices,COALESCE(SUM(d.qty),0) units,ROUND(COALESCE(SUM(d.total_ht),0)*100) net_cents,ROUND(COALESCE(SUM(d.total_ttc),0)*100) gross_cents,CASE WHEN SUM(CASE WHEN COALESCE(d.buy_price_ht,0)<=0 THEN 1 ELSE 0 END)>0 THEN NULL ELSE ROUND(COALESCE(SUM(d.qty*d.buy_price_ht),0)*100) END historical_cost_cents,COUNT(DISTINCT f.fk_soc) customers,MAX(f.datef) last_sale".$base." AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY)".$productFilter)[0];};
    $a=$db->escape($from);$b=$db->escape($to);
    $months=sb_ai_rows($db,"SELECT DATE_FORMAT(f.datef,'%Y-%m') month,COUNT(DISTINCT f.rowid) invoices,SUM(d.qty) units,ROUND(SUM(d.total_ht)*100) net_cents".$base." AND f.datef>=DATE_SUB('$a',INTERVAL 6 MONTH) AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY)".$productFilter." GROUP BY DATE_FORMAT(f.datef,'%Y-%m') ORDER BY month");
    $top=sb_ai_rows($db,"SELECT d.fk_product product_id,pr.ref,pr.label product,SUM(d.qty) units,ROUND(SUM(d.total_ht)*100) net_cents FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid JOIN {$p}product pr ON pr.rowid=d.fk_product AND pr.entity=f.entity WHERE f.entity=$entity AND f.type=0 AND f.fk_statut IN (1,2) AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY) GROUP BY d.fk_product,pr.ref,pr.label ORDER BY net_cents DESC LIMIT 10");
    $rank=($plan['ranking']['direction']??'desc')==='asc'?'ASC':'DESC';$metric=($plan['ranking']['metric']??'units')==='net_cents'?'net_cents':'units';
    $ranking=sb_ai_rows($db,"SELECT pr.rowid product_id,pr.ref,pr.label product,COALESCE(v.units,0) units,COALESCE(v.net_cents,0) net_cents,COALESCE(v.invoices,0) invoices FROM {$p}product pr LEFT JOIN (SELECT d.fk_product,SUM(d.qty) units,ROUND(SUM(d.total_ht)*100) net_cents,COUNT(DISTINCT f.rowid) invoices".$base." AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY) GROUP BY d.fk_product) v ON v.fk_product=pr.rowid WHERE pr.entity=$entity AND pr.fk_product_type=0 AND pr.tosell=1 AND pr.ref<>'PRUEBA-YAPE-1SOL' ORDER BY $metric $rank,pr.ref ASC LIMIT 10");
    $recurrence=sb_ai_rows($db,"SELECT COUNT(*) customers,COALESCE(SUM(x.purchases>1),0) recurring_customers FROM (SELECT f.fk_soc,COUNT(DISTINCT f.rowid) purchases".$base." AND f.datef>='$a' AND f.datef<DATE_ADD('$b',INTERVAL 1 DAY)".$productFilter." GROUP BY f.fk_soc) x")[0];
    $latest=sb_ai_rows($db,"SELECT MAX(datef) last_invoice FROM {$p}facture WHERE entity=$entity AND type=0 AND fk_statut IN (1,2)")[0];
    return ['source'=>'Facturas normales validadas de Dolibarr y sus líneas','queriedAt'=>date(DATE_ATOM),'today'=>$today,'latestInvoice'=>$latest['last_invoice'],'currency'=>'PEN','amounts'=>'céntimos; neto sin IGV; facturado no equivale a cobrado','period'=>[$from,$to],'periodLabel'=>$plan['periodLabel']??'Fechas solicitadas','comparison'=>[$pf,$pt],'periodDays'=>(int)((strtotime($to)-strtotime($from))/86400)+1,'comparisonDays'=>(int)((strtotime($pt)-strtotime($pf))/86400)+1,'products'=>$matches,'current'=>$totals($from,$to),'prior'=>$totals($pf,$pt),'monthly'=>$months,'topProducts'=>$top,'customerRecurrence'=>$recurrence,'ranking'=>['order'=>strtolower($rank),'metric'=>$metric,'scope'=>'Productos vendibles, excluido artículo técnico de prueba; incluye referencias sin ventas con cero unidades','rows'=>$ranking],'notes'=>['Los meses sin filas no prueban falta de demanda: pueden faltar registros.','Los datos académicos son sintéticos. No prueban causas comerciales reales.']];
}
