<?php
/** Short-lived, single-use Live API credentials for authenticated internal users. */
define('CSRFCHECK_WITH_TOKEN',1);
require '../../main.inc.php';
require_once __DIR__.'/lib/assistant.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
function live_reply($body,$status=200){http_response_code($status);echo json_encode($body,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
if($_SERVER['REQUEST_METHOD']!=='POST')live_reply(['error'=>'Usa POST.'],405);
if(!empty($user->socid)||!$user->hasRight('starbucksdashboards','read'))live_reply(['error'=>'No tienes permiso para usar el asistente.'],403);
if(!in_array(true,sb_ai_permissions($user),true))live_reply(['error'=>'No tienes acceso a fuentes de Dolibarr.'],403);
if(time()-(int)($_SESSION['sb_live_last']??0)<10)live_reply(['error'=>'Espera unos segundos para iniciar otra sesión.'],429);
$_SESSION['sb_live_last']=time();session_write_close();
try{
 $cfg=sb_ai_config();if(empty($cfg['key']))throw new RuntimeException('Falta configurar el servicio de voz.');
 $body=['uses'=>1,'expireTime'=>gmdate('Y-m-d\TH:i:s\Z',time()+660),'newSessionExpireTime'=>gmdate('Y-m-d\TH:i:s\Z',time()+60),'fieldMask'=>'model','bidiGenerateContentSetup'=>['model'=>'models/gemini-3.8-live']];
 $ch=curl_init('https://generativelanguage.googleapis.com/v1beta/auth_tokens');
 curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>25,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_HTTPHEADER=>['Content-Type: application/json','x-goog-api-key: '.$cfg['key']],CURLOPT_POSTFIELDS=>json_encode($body)]);
 $raw=curl_exec($ch);$code=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);$result=json_decode($raw?:'{}',true);
 if($code===429)live_reply(['error'=>'Se alcanzó el límite de voz de Gemini. Inténtalo más tarde.'],429);
 if($code!==200||!is_string($result['name']??null)||!str_starts_with($result['name'],'auth_tokens/'))throw new RuntimeException('No se pudo iniciar la voz en vivo. Inténtalo de nuevo.');
 live_reply(['token'=>$result['name'],'model'=>'gemini-3.8-live','durationSeconds'=>600]);
}catch(Throwable $e){live_reply(['error'=>$e instanceof RuntimeException?$e->getMessage():'No se pudo iniciar la voz en vivo.'],503);}
