<?php
// This endpoint has no browser session. Its only authority is the verified HMAC.
define('DOLENTITY',1);
require '../../master.inc.php';
require_once __DIR__.'/lib/live-security.lib.php';
header('Content-Type: application/json');header('Cache-Control: no-store');
function mpw_reply($code,$body) {http_response_code($code);echo json_encode($body);exit;}
if (($_SERVER['REQUEST_METHOD']??'')!=='POST') mpw_reply(405,['error'=>'method_not_allowed']);
$secret=dol_decode(getDolGlobalString('DEMOMP_LIVE_WEBHOOK_SECRET'));
if (!$secret) mpw_reply(503,['error'=>'webhook_secret_missing']);
if ((int)($_SERVER['CONTENT_LENGTH']??0)>65536) mpw_reply(413,['error'=>'payload_too_large']);
// PHP normalizes dots in GET keys. Parse raw query to avoid losing data.id.
$params=[];
foreach (explode('&',$_SERVER['QUERY_STRING']??'') as $pair) {
    $parts=explode('=',$pair,2);$key=urldecode($parts[0]);
    if (isset($params[$key])) mpw_reply(400,['error'=>'duplicate_parameter']);
    $params[$key]=urldecode($parts[1]??'');
}
$id=$params['data.id']??'';
$requestId=$_SERVER['HTTP_X_REQUEST_ID']??'';
if (!mp_verify_webhook_signature($_SERVER['HTTP_X_SIGNATURE']??'',$requestId,$id,$secret)) mpw_reply(401,['error'=>'invalid_signature']);
$raw=file_get_contents('php://input',false,null,0,65537);
if (strlen($raw)>65536) mpw_reply(413,['error'=>'payload_too_large']);
$event=json_decode($raw,true);
if (!is_array($event)||($params['type']??'')!=='order'||($event['type']??'')!=='order'||($event['data']['id']??'')!==$id) mpw_reply(400,['error'=>'invalid_order_event']);
// Event hints are never payment proof. A worker must retrieve the trusted API
// resource and check reference, recipient, paid amount, currency and live mode.
if (($event['live_mode']??null)!==true||(string)($event['user_id']??'')!==getDolGlobalString('DEMOMP_LIVE_SELLER_ID')) mpw_reply(400,['error'=>'wrong_environment_or_recipient']);
$key=hash('sha256',$requestId.'|'.$id);
$db->begin();
$sql='INSERT IGNORE INTO '.MAIN_DB_PREFIX."demomp_webhook_inbox (entity,event_key,provider_id,datec,status) VALUES (".(int)$conf->entity.",'".$db->escape($key)."','".$db->escape($id)."','".$db->idate(dol_now())."','queued')";
if (!$db->query($sql)||$db->commit()!==1) {$db->rollback();mpw_reply(503,['error'=>'event_not_persisted']);}
mpw_reply(200,['received'=>true,'state'=>'queued']);
