<?php
define('MAIN_DB_PREFIX','llx_');require __DIR__.'/../../dolibarr/starbuckskpi/lib/assistant.php';
require __DIR__.'/../../dolibarr/starbuckskpi/lib/assistant-sources.php';
require __DIR__.'/../../dolibarr/starbuckskpi/lib/assistant-advisor.php';
function aiExpect($value){if(!$value)throw new RuntimeException('Assistant invariant failed');}
aiExpect(sb_ai_retryable(503,0)&&sb_ai_retryable(0,28)&&sb_ai_retryable(0,7));
aiExpect(!sb_ai_retryable(400,0)&&!sb_ai_retryable(403,0)&&!sb_ai_retryable(429,0)&&!sb_ai_retryable(0,60));
foreach([['2026-02-30','2026-03-01'],['2026-10-01','2026-09-01'],['2026-11-01','2027-01-01']]as$dates){$bad=false;try{sb_ai_dates(...[...$dates,'2026-11-02']);}catch(InvalidArgumentException $e){$bad=true;}aiExpect($bad);}
aiExpect(sb_ai_dates('2026-09-01','2026-09-30','2026-11-02')===['2026-09-01','2026-09-30']);
$relative=sb_ai_period('en los ultimos 3 meses cuales son los productos menos vendidos ?','2026-09','2026-11-02',['from'=>'2026-02-31','to'=>'not-a-date']);
aiExpect($relative['from']==='2026-08-01'&&$relative['to']==='2026-10-31'&&$relative['prior_from']==='2026-05-01'&&$relative['prior_to']==='2026-07-31');
aiExpect(sb_ai_period('En los 3 últimos meses','2026-09','2026-11-02')['from']==='2026-08-01');
$included=sb_ai_period('En los últimos tres meses hasta hoy','2026-10','2026-11-02');aiExpect($included['from']==='2026-09-01'&&$included['to']==='2026-11-02');
$year=sb_ai_period('últimos 3 meses','2026-01','2026-01-05');aiExpect($year['from']==='2025-10-01'&&$year['to']==='2025-12-31');
$leap=sb_ai_period('últimos tres meses','2024-01','2024-03-10');aiExpect($leap['from']==='2023-12-01'&&$leap['to']==='2024-02-29');
$fallback=sb_ai_period('ventas del reporte','2026-09','2026-11-02',['from'=>'2026-09','to'=>'2026-09']);aiExpect($fallback['from']==='2026-09-01'&&$fallback['to']==='2026-09-30');
aiExpect(sb_ai_rank_options('productos menos vendidos')['direction']==='asc');aiExpect(sb_ai_rank_options('menos vendidos por importe')['metric']==='net_cents');
$context=sb_ai_conversation_context(['analysis'=>$relative+['product'=>'','ranking'=>['direction'=>'asc','metric'=>'units']],'focusRefs'=>['MER-SIREN-01',"unsafe' OR 1=1"]],'2026-11-02');
aiExpect($context['focusRefs']===['MER-SIREN-01']);
$follow=sb_ai_advisor_plan('que consejo me darias poder vender mas en el proximo mes ?','2026-10','2026-11-02',['from'=>'2026-10-01','to'=>'2026-10-31','product'=>'','intent'=>'analysis'],$context);
aiExpect($follow['intent']==='advice'&&$follow['inheritedContext']&&$follow['from']==='2026-08-01'&&$follow['to']==='2026-10-31');
aiExpect($follow['focusRefs']===['MER-SIREN-01']&&$follow['ranking']['direction']==='asc'&&$follow['planningHorizon']===['2026-12-01','2026-12-31']);
$changed=sb_ai_advisor_plan('Analiza las ventas de septiembre','2026-10','2026-11-02',['from'=>'2026-09-01','to'=>'2026-09-30','intent'=>'analysis'],$context);
aiExpect(!$changed['inheritedContext']&&$changed['from']==='2026-09-01'&&$changed['focusRefs']===[]);
$fresh=sb_ai_advisor_plan('Dame un consejo para vender más','2026-10','2026-11-02',[],null);aiExpect($fresh['from']==='2026-08-01'&&$fresh['to']==='2026-10-31');
aiExpect(sb_ai_mode('Sin usar los datos, ¿cómo organizarías a mi equipo?')==='conversation');
aiExpect(sb_ai_mode('¿Qué significa margen bruto?')==='conversation');
aiExpect(sb_ai_conversation_context(['analysis'=>['from'=>'2026-99-99']],'2026-11-02')===null);
$prepared=sb_ai_model_evidence(['focusProducts'=>[['net_cents'=>'523364','historical_cost_cents'=>null]],'current'=>['net_cents'=>23192801]]);
aiExpect($prepared['focusProducts'][0]===['net_pen'=>'5233.64','historical_cost_pen'=>null]&&$prepared['current']['net_pen']==='231928.01');
$rankAnswer=sb_ai_rank_answer(['period'=>['2026-08-01','2026-10-31'],'latestInvoice'=>'2026-10-23','ranking'=>['order'=>'asc','metric'=>'net_cents','rows'=>[['product'=>'Colección Perú','net_cents'=>523364,'units'=>44]]]]);
aiExpect(str_contains($rankAnswer,'5,233.64')&&str_contains($rankAnswer,'23/10/2026')&&str_contains($rankAnswer,'01/08/2026 al 31/10/2026'));
aiExpect(sb_ai_repeated_question('¿Qué consejo me darías?', [['role'=>'user','text'=>'que consejo me darias ?'],['role'=>'assistant','text'=>'Una recomendación anterior']]));
aiExpect(!sb_ai_repeated_question('Otra pregunta',[['role'=>'user','text'=>'Una pregunta anterior']])&&!sb_ai_repeated_question('Hola',[]));
class AiDb{
 public $queries=[];function escape($s){return addslashes($s);}
 function query($sql){aiExpect(str_starts_with($sql,'SELECT '));aiExpect(str_contains($sql,'entity=3'));$this->queries[]=$sql;
  $rows=[];if(str_contains($sql,'MAX(datef)'))$rows=[(object)['last_invoice'=>'2026-10-23']];
  elseif(str_contains($sql,'COUNT(DISTINCT f.rowid) invoices,COALESCE'))$rows=[(object)['invoices'=>'0','units'=>'0','net_cents'=>'0','gross_cents'=>'0','last_sale'=>null]];
  elseif(str_contains($sql,'SELECT COUNT(*) customers'))$rows=[(object)['customers'=>0,'recurring_customers'=>0]];
  elseif(str_contains($sql,'COALESCE(v.units,0)')){$rows=[(object)['ref'=>'ZERO','units'=>0,'net_cents'=>0]];aiExpect(str_contains($sql,'LEFT JOIN'));aiExpect(str_contains($sql,'ORDER BY units ASC,pr.ref ASC'));aiExpect(!str_contains($sql,'HAVING'));}
  return (object)['rows'=>$rows,'i'=>0];}
 function fetch_object($r){return $r->rows[$r->i++]??false;}function free($r){}
}
$db=new AiDb();$plan=['from'=>'2026-11-01','to'=>'2026-11-02','prior_from'=>'2026-10-01','prior_to'=>'2026-10-02','product'=>'','ranking'=>['direction'=>'asc','metric'=>'units']];$result=sb_ai_evidence($db,3,$plan,'2026-11-02');
aiExpect($result['ranking']['rows'][0]['units']===0);
aiExpect($result['current']['net_cents']==='0'&&$result['latestInvoice']==='2026-10-23');
aiExpect(str_contains(implode('\n',$db->queries),"DATE_ADD('2026-11-02',INTERVAL 1 DAY)"));
$plan['product']='unknown';aiExpect(sb_ai_evidence($db,3,$plan,'2026-11-02')['needsClarification']);
class NoSourcesDb{public $queries=0;function escape($s){return addslashes($s);}function query($sql){$this->queries++;throw new RuntimeException('Forbidden source queried');}}
$none=new NoSourcesDb();$sources=sb_ai_cross_sources($none,3,$plan,'2026-11-02',[]);aiExpect($none->queries===0);foreach($sources as$s)aiExpect($s===['status'=>'forbidden']);
class RestrictedUser{public $admin=false;function hasRight($m,$p,$sub=''){return $m==='ticket'&&$p==='read';}}
$rights=sb_ai_permissions(new RestrictedUser());aiExpect($rights['tickets']&&!$rights['sales']&&!$rights['stock']&&!$rights['purchases']);
class TicketsOnlyDb{public $queries=[];function escape($x){return addslashes($x);}function free($r){}function fetch_object($r){return $r->rows[$r->i++]??false;}
function query($sql){$this->queries[]=$sql;if(str_contains($sql,'information_schema'))$rows=[(object)['TABLE_NAME'=>'llx_ticket']];else{aiExpect(str_contains($sql,'FROM llx_ticket WHERE entity=3'));aiExpect(!str_contains($sql,'message')&&!str_contains($sql,'note_private'));$rows=[(object)['status'=>8,'severity'=>'NORMAL','incidents'=>2,'average_resolution_hours'=>1]];}return(object)['rows'=>$rows,'i'=>0];}}
$ticketDb=new TicketsOnlyDb();$sources=sb_ai_cross_sources($ticketDb,3,$plan,'2026-11-02',$rights);aiExpect(count($ticketDb->queries)===2&&$sources['tickets']['status']==='available'&&$sources['payments']['status']==='forbidden');
echo "PASS assistant relative months, leap/year boundaries, zero-sale ranking, entity and source permissions, private-text exclusion and clarification\n";
