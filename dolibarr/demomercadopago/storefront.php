<?php
// Server-to-server bridge. The storefront browser never receives this API key.
define('DOLENTITY',1);
require '../../master.inc.php';
require_once __DIR__.'/lib/storefront.lib.php';
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
function mpweb_reply(int $status,array $body): void {http_response_code($status);echo json_encode($body,JSON_UNESCAPED_UNICODE);exit;}
$secret=dol_decode(getDolGlobalString('DEMOMP_WEB_API_KEY'));
if(!$secret || !hash_equals($secret,(string)($_SERVER['HTTP_X_STARBUCKS_KEY']??'')))mpweb_reply(401,['error'=>'unauthorized']);
if(getDolGlobalInt('DEMOMP_WEB_ENABLED')!==1)mpweb_reply(503,['error'=>'store_closed','message'=>'La tienda está temporalmente cerrada.']);
try {
    $resource=$_GET['resource']??'';$method=$_SERVER['REQUEST_METHOD']??'';
    if($resource==='catalog' && $method==='GET')mpweb_reply(200,mp_web_catalog($db));
    $body=[];
    if($method==='POST') {
        if((int)($_SERVER['CONTENT_LENGTH']??0)>16384)mpweb_reply(413,['error'=>'payload_too_large']);
        $raw=file_get_contents('php://input',false,null,0,16385);
        if(strlen($raw)>16384)mpweb_reply(413,['error'=>'payload_too_large']);
        $body=json_decode($raw,true);
        if(!is_array($body))mpweb_reply(400,['error'=>'invalid_json']);
    }
    if(in_array($resource,['order','pay','cancel'],true) && (!is_string($body['checkout']??null)||!preg_match('/^[a-f0-9]{64}$/',$body['checkout'])))mpweb_reply(422,['message'=>'Pedido no disponible.']);
    if($resource==='pay' && (!is_string($body['mpToken']??null)||!is_string($body['phone']??null)))mpweb_reply(422,['message'=>'Autorización Yape inválida.']);
    if($resource==='orders' && $method==='POST')mpweb_reply(201,mp_web_create($db,$body));
    if($resource==='order' && $method==='POST') {
        $cap=(string)($body['checkout']??'');$sale=mp_web_lookup($db,$cap);
        if($sale->attempt_key && in_array($sale->status,['pending','sync_failed'],true)) {
            $lock=mp_lock($db,$sale);
            try{mpl_refresh($db,mp_sale($db,$sale->rowid));}finally{mp_unlock($db,$lock);}
            $sale=mp_sale($db,$sale->rowid);
        }
        mpweb_reply(200,mp_web_view($db,$sale,$cap));
    }
    if($resource==='cancel' && $method==='POST') {
        $cap=(string)($body['checkout']??'');$sale=mp_web_lookup($db,$cap);$lock=mp_lock($db,$sale);
        try {
            $sale=mp_sale($db,$sale->rowid);
            if($sale->status==='paid'||($sale->attempt_key && $sale->status!=='rejected'))mpweb_reply(409,['message'=>'El pago debe conciliarse antes de cancelar.']);
            mp_query($db,'UPDATE '.MAIN_DB_PREFIX."demomercadopago_sale SET status='cancelled',checkout_expires=0 WHERE rowid=".(int)$sale->rowid.' AND entity='.(int)$sale->entity);
        }finally{mp_unlock($db,$lock);}
        mpweb_reply(200,['cancelled'=>true]);
    }
    if($resource==='pay' && $method==='POST') {
        $cap=(string)($body['checkout']??'');$sale=mp_web_lookup($db,$cap);
        try{mpl_charge($db,$sale,(string)($body['mpToken']??''),(string)($body['phone']??''),(string)$sale->buyer_email);}
        catch(Throwable $e){
            error_log('Starbucks web payment: '.get_class($e).' sale '.(int)$sale->rowid.' code '.(int)$e->getCode());
            $sale=mp_sale($db,$sale->rowid);
            $view=mp_web_view($db,$sale,$cap);
            $view['message']=$sale->status==='rejected'?'Mercado Pago rechazó el intento. Genere un nuevo código de Yape.':($sale->attempt_key?'Estamos verificando el pago. No vuelva a pagar.':$e->getMessage());
            mpweb_reply($sale->attempt_key && $sale->status!=='rejected'?202:409,$view);
        }
        mpweb_reply(200,mp_web_view($db,mp_sale($db,$sale->rowid),$cap));
    }
    mpweb_reply(405,['error'=>'method_not_allowed']);
}catch(InvalidArgumentException $e){mpweb_reply(422,['error'=>'invalid_order','message'=>$e->getMessage()]);}
catch(Throwable $e){error_log('Starbucks bridge: '.get_class($e));mpweb_reply(503,['error'=>'store_unavailable','message'=>'No se pudo verificar Dolibarr. Reintente sin iniciar otro pago.']);}
