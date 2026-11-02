<?php
define('MAIN_DB_PREFIX','llx_');require __DIR__.'/../../dolibarr/starbuckskpi/lib/assistant.php';
function aiExpect($value){if(!$value)throw new RuntimeException('Assistant invariant failed');}
foreach([['2026-02-30','2026-03-01'],['2026-10-01','2026-09-01'],['2026-11-01','2027-01-01']]as$dates){$bad=false;try{sb_ai_dates(...[...$dates,'2026-11-02']);}catch(InvalidArgumentException $e){$bad=true;}aiExpect($bad);}
aiExpect(sb_ai_dates('2026-09-01','2026-09-30','2026-11-02')===['2026-09-01','2026-09-30']);
class AiDb{
 public $queries=[];function escape($s){return addslashes($s);}
 function query($sql){aiExpect(str_starts_with($sql,'SELECT '));aiExpect(str_contains($sql,'entity=3'));$this->queries[]=$sql;return (object)['rows'=>str_contains($sql,'MAX(datef)')?[(object)['last_invoice'=>'2026-10-23']]: (str_contains($sql,'COUNT(DISTINCT f.rowid) invoices,COALESCE')?[(object)['invoices'=>'0','units'=>'0','net_cents'=>'0','gross_cents'=>'0','last_sale'=>null]]:[]),'i'=>0];}
 function fetch_object($r){return $r->rows[$r->i++]??false;}function free($r){}
}
$db=new AiDb();$plan=['from'=>'2026-11-01','to'=>'2026-11-02','prior_from'=>'2026-10-01','prior_to'=>'2026-10-02','product'=>''];$result=sb_ai_evidence($db,3,$plan,'2026-11-02');
aiExpect($result['current']['net_cents']==='0'&&$result['latestInvoice']==='2026-10-23');
aiExpect(str_contains(implode('\n',$db->queries),"DATE_ADD('2026-11-02',INTERVAL 1 DAY)"));
$plan['product']='unknown';aiExpect(sb_ai_evidence($db,3,$plan,'2026-11-02')['needsClarification']);
echo "PASS assistant dates, zero-data coverage, entity boundaries, read-only queries and product clarification\n";
