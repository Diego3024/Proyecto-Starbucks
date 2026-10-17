<?php
require_once __DIR__.'/payment.lib.php';
require_once __DIR__.'/production-config.lib.php';
require_once __DIR__.'/live-security.lib.php';
function mpl_schema($db): void {
    $columns=['environment'=>"VARCHAR(16) NOT NULL DEFAULT 'test'",'actor_id'=>'INTEGER DEFAULT NULL','checkout_hash'=>'CHAR(64) DEFAULT NULL','checkout_expires'=>'BIGINT DEFAULT NULL','buyer_email'=>'VARCHAR(254) DEFAULT NULL','mail_status'=>"VARCHAR(24) NOT NULL DEFAULT 'pending'",'mail_attempts'=>'INTEGER NOT NULL DEFAULT 0','mail_next_try'=>'DATETIME DEFAULT NULL','mail_sent_at'=>'DATETIME DEFAULT NULL','mail_error'=>'VARCHAR(255) DEFAULT NULL'];
    $r=mp_query($db,'SHOW COLUMNS FROM '.MAIN_DB_PREFIX.'demomercadopago_sale');$found=[];
    while($c=$db->fetch_object($r)) $found[]=$c->Field;
    foreach($columns as $name=>$type) if(!in_array($name,$found,true)) mp_query($db,'ALTER TABLE '.MAIN_DB_PREFIX.'demomercadopago_sale ADD COLUMN '.$name.' '.$type);
    $r=mp_query($db,'SHOW COLUMNS FROM '.MAIN_DB_PREFIX.'demomp_webhook_inbox');$found=[];
    while($c=$db->fetch_object($r))$found[]=$c->Field;
    if(!in_array('next_try',$found,true))mp_query($db,'ALTER TABLE '.MAIN_DB_PREFIX.'demomp_webhook_inbox ADD COLUMN next_try DATETIME DEFAULT NULL');
}
function mpl_api($method,$path,$body=null,$key='') {return mp_api($method,$path,$body,$key,'production');}
function mpl_actor($db,$sale) {
    $actor=new User($db);
    if($actor->fetch((int)$sale->actor_id)<=0||!$actor->status) throw new RuntimeException('Operador de la caja no disponible.');
    // Dolibarr maps the single-company administrator to shared entity 0.
    $sharedAdmin=$actor->admin&&(int)$actor->entity===0&&!isModEnabled('multicompany')&&(int)$sale->entity===(int)$GLOBALS['conf']->entity;
    if((int)$actor->entity!==(int)$sale->entity&&!$sharedAdmin) throw new RuntimeException('Operador ajeno a la entidad del pedido.');
    $actor->getrights();
    if(!$actor->admin) throw new RuntimeException('La prueba real requiere un operador administrador.');
    return $actor;
}
function mpl_ready(): void {
    if(getDolGlobalInt('DEMOMP_LIVE_ENABLED')!==1||!getDolGlobalString('DEMOMP_LIVE_WEBHOOK_SECRET')) throw new RuntimeException('Cobros reales deshabilitados o webhook pendiente.');
}
function mpl_precharge($db,$sale): void {
    mpl_ready();
    if($sale->environment!=='production') throw new RuntimeException('El pedido no corresponde a producción.');
    $account=mp_production_account(dol_decode(getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN')));
    mp_live_preflight(['environment'=>'production','enabled'=>true,'expected_seller_id'=>getDolGlobalString('DEMOMP_LIVE_SELLER_ID'),'max_amount_cents'=>getDolGlobalInt('DEMOMP_LIVE_LIMIT_CENTS'),'public_base_url'=>getDolGlobalString('DEMOMP_LIVE_BASE_URL')],$account,(int)$sale->amount_cents);
    $order=new Commande($db);
    if($order->fetch($sale->fk_commande)<=0)throw new RuntimeException('Pedido no encontrado.');
    $items=mp_sale_items($db,$sale);mp_assert_order_snapshot($order,$sale,$items);
    $web=mp_web_cart($db,(int)$sale->rowid);
    if($web && (int)$sale->checkout_expires<=time())throw new RuntimeException('El pedido expiró. Cree otro antes de pagar.');
    foreach($items as $item) {
        if(mp_stock($db,$item['product_id'],$sale->fk_entrepot)-mp_web_reserved($db,$item['product_id'],$sale->fk_entrepot,$sale->rowid)<$item['quantity'])throw new RuntimeException('Stock reservado o insuficiente; no se realizará el cobro.');
    }

}
function mpl_apply($db,$order,$sale): void {
    $result=mp_validate_order($order,$sale,true,getDolGlobalString('DEMOMP_LIVE_SELLER_ID'));
    mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET provider_id='".$db->escape($result['order_id'])."',charge_id='".$db->escape($result['payment_id'])."',provider_status='".$db->escape($result['order_status'].'/'.$result['payment_status'].'/'.$result['status_detail'])."' WHERE rowid=".(int)$sale->rowid." AND entity=".(int)$sale->entity);
    if($result['approved']) {
        try {mp_complete_sale($db,mpl_actor($db,$sale),$sale->rowid,$result['payment_id']);}
        catch(Throwable $e) {mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='sync_failed',error_message='".$db->escape(substr($e->getMessage(),0,250))."' WHERE rowid=".(int)$sale->rowid);throw $e;}
    } elseif(in_array($result['order_status'],['failed','cancelled','canceled'],true)||$result['payment_status']==='failed') {
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='rejected',error_message='".$db->escape(substr($result['status_detail'],0,250))."' WHERE rowid=".(int)$sale->rowid);
    }
}
function mpl_refresh($db,$sale): void {
    if($sale->environment!=='production'||$sale->status==='paid'||!$sale->attempt_key) return;
    if($sale->provider_id) {mpl_apply($db,mpl_api('GET','/v1/orders/'.$sale->provider_id),$sale);return;}
    // A web authorization can start only during its 15-minute reservation.
    // Search its creation window even when the laptop resumes days later.
    $created=mp_web_cart($db,(int)$sale->rowid)?(int)$db->jdate($sale->datec):0;
    $begin=$created>0?$created-300:time()-86400;
    $end=$created>0?min(time()+300,$created+86400):time()+300;
    $path='/v1/orders?begin_date='.gmdate('Y-m-d\TH:i:s\Z',$begin).'&end_date='.gmdate('Y-m-d\TH:i:s\Z',$end).'&external_reference='.mp_reference($sale).'&limit=20';
    $data=mpl_api('GET',$path);$matches=[];
    foreach(($data['data']??[]) as $order) if(($order['external_reference']??'')===mp_reference($sale)) $matches[]=$order;
    if(count($matches)===1) mpl_apply($db,$matches[0],$sale);
    elseif(count($matches)>1) throw new RuntimeException('Varias operaciones para este pedido; revise la conciliación.');
}
function mpl_charge($db,$sale,$token,$phone,$email): void {
    if(!preg_match('/^[A-Za-z0-9_-]{16,128}$/',$token)||!preg_match('/^9[0-9]{8}$/',$phone)||!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Verifique celular, correo y token de Yape.');
    $inventory=mp_inventory_lock($db);$lock='';
    try {
        $lock=mp_lock($db,$sale);
        $sale=mp_sale($db,$sale->rowid);
        if($sale->status==='paid') return;
        if($sale->attempt_key&&$sale->status!=='rejected') {mpl_refresh($db,$sale);return;}
        mpl_precharge($db,$sale);
        $attempt=bin2hex(random_bytes(16));
        $sale->attempt_key=$attempt;
        // Persist BEFORE the charge: webhook/reconciliation can recover a timeout.
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET buyer_email='".$db->escape($email)."',mail_status='pending',mail_attempts=0,mail_error=NULL,status='pending',provider_id=NULL,charge_id=NULL,provider_status='processing',error_message=NULL,attempt_key='".$attempt."',token_hash='".hash('sha256',$token)."' WHERE rowid=".(int)$sale->rowid);
        $amount=number_format($sale->amount_cents/100,2,'.','');
        try {
            $order=mpl_api('POST','/v1/orders',['type'=>'online','processing_mode'=>'automatic','external_reference'=>mp_reference($sale),'total_amount'=>$amount,'payer'=>['email'=>$email,'entity_type'=>'individual','phone'=>['area_code'=>'51','number'=>$phone]],'transactions'=>['payments'=>[['amount'=>$amount,'payment_method'=>['id'=>'yape','type'=>'debit_card','token'=>$token]]]]],$attempt);
        } catch(MpApiError $e) {
            if(in_array($e->getCode(),[400,422],true)) mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='rejected',provider_status='request_rejected' WHERE rowid=".(int)$sale->rowid);
            throw $e;
        }
        mpl_apply($db,$order,$sale);
    } finally {if($lock)mp_unlock($db,$lock);mp_unlock($db,$inventory);}
}
function mpl_process_event($db,$providerId): void {
    $order=mpl_api('GET','/v1/orders/'.$providerId);
    if(!preg_match('/^DOLIMP_([0-9]+)_([0-9]+)_([a-f0-9]{16})$/',$order['external_reference']??'',$match)||(int)$match[1]!== (int)$GLOBALS['conf']->entity) return;
    $sale=mp_sale($db,(int)$match[2]);
    if(!$sale||$sale->environment!=='production'||mp_reference($sale)!==$order['external_reference']) throw new RuntimeException('Referencia ajena al pedido.');
    $lock=mp_lock($db,$sale);
    try {if(mp_sale($db,$sale->rowid)->status!=='paid') mpl_apply($db,$order,mp_sale($db,$sale->rowid));}
    finally {mp_unlock($db,$lock);}
}
