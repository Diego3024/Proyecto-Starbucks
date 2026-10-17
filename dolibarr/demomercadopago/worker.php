<?php
require __DIR__.'/lib/worker-key.php';
if(($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1'||($_SERVER['REQUEST_METHOD']??'')!=='POST'||!hash_equals(MP_LOCAL_WORKER_KEY,$_SERVER['HTTP_X_WORKER_KEY']??'')){http_response_code(403);exit;}
define('DOLENTITY',1);
require '../../master.inc.php';
require_once __DIR__.'/lib/live.lib.php';
require_once __DIR__.'/lib/mail.lib.php';
header('Content-Type: application/json');header('Cache-Control: no-store');
$handled=0;$failed=0;
$webScope=($_GET['scope']??'')==='web';
$webSales=$webScope?' AND rowid IN (SELECT sale_id FROM '.MAIN_DB_PREFIX.'demomp_web_cart WHERE entity=1)':'';
$webEvents=$webScope?' AND provider_id IN (SELECT s.provider_id FROM '.MAIN_DB_PREFIX.'demomercadopago_sale s JOIN '.MAIN_DB_PREFIX.'demomp_web_cart w ON w.sale_id=s.rowid WHERE w.entity=1)':'';
try {
 mpl_schema($db);
 $r=mp_query($db,'SELECT rowid,provider_id FROM '.MAIN_DB_PREFIX."demomp_webhook_inbox WHERE entity=1 AND status='queued' AND (next_try IS NULL OR next_try <= NOW()) ".$webEvents." ORDER BY rowid DESC LIMIT 3");
 while($event=$db->fetch_object($r)) {
  try {mpl_process_event($db,$event->provider_id);mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomp_webhook_inbox SET status='done',error_message=NULL WHERE rowid=".(int)$event->rowid);$handled++;}
  catch(Throwable $e){$failed++;mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomp_webhook_inbox SET next_try='".$db->idate(time()+300)."',error_message='".$db->escape(substr($e->getMessage(),0,250))."' WHERE rowid=".(int)$event->rowid);}
 }
 $r=mp_query($db,'SELECT rowid FROM '.MAIN_DB_PREFIX."demomercadopago_sale WHERE entity=1 AND environment='production' AND status IN ('pending','sync_failed') AND attempt_key IS NOT NULL ".$webSales." ORDER BY rowid LIMIT 3");
 while($row=$db->fetch_object($r)) {
  $sale=mp_sale($db,$row->rowid);$lock='';
  try {$lock=mp_lock($db,$sale);mpl_refresh($db,mp_sale($db,$sale->rowid));$handled++;}
  catch(Throwable $e){$failed++;}
  finally {if($lock)mp_unlock($db,$lock);}
 }
 $r=mp_query($db,'SELECT rowid FROM '.MAIN_DB_PREFIX."demomercadopago_sale WHERE entity=1 AND environment='production' AND status='paid' AND buyer_email IS NOT NULL AND mail_status IN ('pending','failed') AND mail_attempts<3 AND (mail_next_try IS NULL OR mail_next_try<=NOW()) ".$webSales." ORDER BY rowid LIMIT 3");
 while($row=$db->fetch_object($r)) {try {mp_send_receipt($db,$row->rowid);}catch(Throwable $e){$failed++;}}
 dolibarr_set_const($db,'DEMOMP_LIVE_WORKER_HEARTBEAT' ,(string)time(),'chaine',0,'',1);
 echo json_encode(['ok'=>true,'checked'=>$handled,'pending_errors'=>$failed]);
} catch(Throwable $e) {http_response_code(503);echo json_encode(['ok'=>false,'error'=>'worker_not_ready']);}
