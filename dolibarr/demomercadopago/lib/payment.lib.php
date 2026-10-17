<?php
require_once __DIR__.'/demo.lib.php';
require_once __DIR__.'/validation.lib.php';
require_once __DIR__.'/storefront-data.lib.php';
class MpApiError extends RuntimeException {}
require_once DOL_DOCUMENT_ROOT.'/compta/facture/class/facture.class.php';
require_once DOL_DOCUMENT_ROOT.'/compta/paiement/class/paiement.class.php';
require_once DOL_DOCUMENT_ROOT.'/compta/bank/class/account.class.php';
require_once DOL_DOCUMENT_ROOT.'/core/lib/admin.lib.php';
function mp_query($db, $sql) {
    $res=$db->query($sql);
    if (!$res) throw new RuntimeException('Error de base de datos: '.$db->lasterror());
    return $res;
}
function mp_valid_warehouse($db,$id) {
    $r=mp_query($db,'SELECT rowid FROM '.MAIN_DB_PREFIX.'entrepot WHERE rowid='.(int)$id.' AND entity='.(int)$GLOBALS['conf']->entity.' AND statut=1');
    if (!$db->fetch_object($r)) throw new RuntimeException('Almacén activo no encontrado.');
}
function mp_access_token() { $s=getDolGlobalString('DEMOMP_ACCESS_TOKEN'); return $s?dol_decode($s):''; }
function mp_api($method,$path,$body=null,$key='', $environment='test') {
    if (!in_array($environment,['test','production'],true)) throw new RuntimeException('Entorno inválido.');
    $access=$environment==='production'?dol_decode(getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN')):mp_access_token();
    // Orders credentials are selected explicitly from the application's Test panel.
    // Mercado Pago uses APP_USR-prefixed access tokens for Orders test credentials too.
    if (!preg_match('/^APP_USR-[A-Za-z0-9_-]{20,}$/',$access)) throw new RuntimeException('Guarde el Access Token de la sección Pruebas de la aplicación Checkout API vía Orders.');
    if (!preg_match('#^/v1/orders(?:/[A-Za-z0-9_-]{6,128}|\?begin_date=[0-9TZ:._-]+&end_date=[0-9TZ:._-]+&external_reference=[A-Za-z0-9_-]{1,64}&limit=20)?$#',$path)) throw new RuntimeException('Ruta de Orders inválida.');
    $h=['Authorization: Bearer '.$access,'Content-Type: application/json'];
    if ($key) $h[]='X-Idempotency-Key: '.$key;
    $ch=curl_init('https://api.mercadopago.com'.$path);
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_HTTPHEADER=>$h,CURLOPT_TIMEOUT=>20,CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true]);
    if ($body!==null) curl_setopt($ch,CURLOPT_POSTFIELDS,json_encode($body,JSON_UNESCAPED_UNICODE));
    $raw=curl_exec($ch); $code=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE); curl_close($ch);
    if ($raw===false) throw new RuntimeException('No se obtuvo respuesta de Mercado Pago. Consulte el estado antes de intentar otro pago.');
    $d=json_decode($raw,true);
    if (!is_array($d)) throw new RuntimeException('Respuesta no válida de Mercado Pago.');
    if ($code<200||$code>=300) {
        $parts=[(string)($d['message']??$d['error']??'Solicitud rechazada')];
        foreach(array_slice((array)($d['errors']??$d['cause']??[]),0,3) as $detail) {
            if(is_array($detail)) $parts[]=(string)($detail['code']??'').': '.(string)($detail['message']??$detail['description']??'');
        }
        $diagnostic=implode(' | ',$parts);
        $diagnostic=str_replace($access,'[credencial omitida]',$diagnostic);
        if(is_array($body)) array_walk_recursive($body,function($value)use(&$diagnostic){if(is_string($value)&&strlen($value)>=6)$diagnostic=str_replace($value,'[dato omitido]',$diagnostic);});
        throw new MpApiError('Mercado Pago HTTP '.$code.': '.substr($diagnostic,0,210),$code);
    }
    return $d;
}
function mp_bank($db,$user,$environment='test') {
    $ref=$environment==='production'?'MP-LIVE':'MP-TEST';
    $r=mp_query($db,"SELECT rowid FROM ".MAIN_DB_PREFIX."bank_account WHERE ref='".$ref."' AND entity=".(int)$GLOBALS['conf']->entity);
    if ($b=$db->fetch_object($r)) return (int)$b->rowid;
    $bank=new Account($db); $bank->ref=$ref; $bank->label=$environment==='production'?'Mercado Pago cobros reales':'Mercado Pago pruebas académicas';
    $bank->type=Account::TYPE_CURRENT; $bank->currency_code='PEN'; $bank->country_id=$GLOBALS['mysoc']->country_id;
    $bank->date_solde=dol_now(); $bank->balance=0; $bank->rappro=0; $bank->clos=0;
    $id=$bank->create($user);
    if ($id<=0) throw new RuntimeException('No se creó la cuenta contable de pruebas: '.$bank->error);
    return $id;
}
function mp_complete_sale($db,$user,$id,$paymentId) {
    global $dolibarr_main_data_root;
    $path=''; $tmp=''; $db->begin();
    try {
        $r=mp_query($db,'SELECT * FROM '.MAIN_DB_PREFIX.'demomercadopago_sale WHERE rowid='.(int)$id.' AND entity='.(int)$GLOBALS['conf']->entity.' FOR UPDATE');
        $s=$db->fetch_object($r); if (!$s) throw new RuntimeException('Pedido de prueba no encontrado.');
        if ($s->status==='paid') {$db->commit(); return;}
        $live=($s->environment??'test')==='production';
        mp_valid_warehouse($db,$s->fk_entrepot);
        $items=mp_sale_items($db,$s);$beforeByProduct=[];
        // Stable lock order prevents concurrent baskets from deadlocking stock rows.
        usort($items,fn($a,$b)=>$a['product_id']<=>$b['product_id']);
        foreach($items as $item) {
            $beforeByProduct[$item['product_id']]=mp_stock($db,$item['product_id'],$s->fk_entrepot,true);
            if($beforeByProduct[$item['product_id']]<(float)$item['quantity'])throw new RuntimeException('Stock insuficiente. Reponga y sincronice sin volver a pagar.');
        }
        $order=new Commande($db);if($order->fetch($s->fk_commande)<=0)throw new RuntimeException('Pedido no encontrado.');
        mp_assert_order_snapshot($order,$s,$items);
        $onOrder=getDolGlobalInt('STOCK_CALCULATE_ON_VALIDATE_ORDER')===1;
        if($order->valid($user,$onOrder?(int)$s->fk_entrepot:0)<0)throw new RuntimeException('Pedido: '.$order->error);
        if(!$onOrder)foreach($items as $item) {
            $m=new MouvementStock($db);$m->setOrigin('commande',$order->id);
            if($m->livraison($user,$item['product_id'],$s->fk_entrepot,$item['quantity'],0,($live?'Yape real Mercado Pago ':'Yape prueba Mercado Pago ').$paymentId)<0)throw new RuntimeException('Inventario: '.$m->error);
        }
        $inv=new Facture($db); $inv->type=Facture::TYPE_STANDARD;
        $inv->note_public='Documento interno académico. Sin validez tributaria. No enviado a SUNAT.';
        if ($inv->createFromOrder($order,$user)<0) throw new RuntimeException('Factura: '.$inv->error);
        // idwarehouse=0: inventory already moved by the order or by the movement above.
        if ($inv->validate($user,'',0)<0) throw new RuntimeException('Validación de factura: '.$inv->error);
        $modes=mp_query($db,"SELECT id FROM ".MAIN_DB_PREFIX."c_paiement WHERE code='VIR' AND active=1");
        $mode=$db->fetch_object($modes); if (!$mode) throw new RuntimeException('Active la forma de pago transferencia VIR.');
        $pay=new Paiement($db); $pay->datepaye=dol_now(); $pay->amounts=[$inv->id=>(float)$inv->total_ttc];
        $pay->paiementid=$mode->id; $pay->num_paiement=$paymentId; $pay->ext_payment_id=$paymentId; $pay->ext_payment_site=$live?'MercadoPago_LIVE':'MercadoPago_TEST';
        $pay->note=$live?'Cobro real con Yape verificado por API. Comprobante interno académico.':'Registro académico de Yape. No hay dinero real.';
        if ($pay->create($user,1)<0) throw new RuntimeException('Registro del pago: '.$pay->error);
        $bankId=mp_bank($db,$user,$live?'production':'test');
        if ($pay->addPaymentToBank($user,'payment',($live?'Yape REAL ':'Yape TEST ').$paymentId,$bankId,'Cliente','')<0) throw new RuntimeException('Cuenta de pruebas: '.$pay->error);
        if ($order->classifyBilled($user)<0||$order->cloture($user)<0) throw new RuntimeException('No se cerró el pedido: '.$order->error);
        foreach($items as $item) {
            $afterItem=mp_stock($db,$item['product_id'],$s->fk_entrepot);
            if(abs($afterItem-($beforeByProduct[$item['product_id']]-(float)$item['quantity']))>0.00001)throw new RuntimeException('Movimiento de stock inesperado. Se revierte la sincronización.');
        }
        $before=$beforeByProduct[(int)$s->fk_product];$after=mp_stock($db,$s->fk_product,$s->fk_entrepot);
        $file='boleta-demo-mp-'.(int)$id.'.pdf';
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='paid',charge_id='".$db->escape($paymentId)."',fk_facture=".(int)$inv->id.",fk_paiement=".(int)$pay->id.",stock_before=".(float)$before.",stock_after=".(float)$after.",date_paid='".$db->idate(dol_now())."',receipt_file='".$file."',error_message=NULL WHERE rowid=".(int)$id);
        $sale=mp_sale($db,$id); $dir=$dolibarr_main_data_root.'/demomercadopago';
        if (dol_mkdir($dir)<0) throw new RuntimeException('No se pudo crear la carpeta de boletas.');
        $path=$dir.'/'.$file; $tmp=$path.'.tmp';
        if(mp_web_cart($db,(int)$sale->rowid)){require_once __DIR__.'/storefront-pdf.lib.php';mp_web_pdf($db,$sale,$tmp);}else mp_make_pdf($sale,$tmp);
        if (!rename($tmp,$path)) throw new RuntimeException('No se pudo guardar la boleta PDF.');
        if ($db->commit()!==1) throw new RuntimeException('No se confirmó la transacción local. Se reintentará la conciliación sin volver a cobrar.');
    } catch (Throwable $e) { $db->rollback(); if ($tmp&&is_file($tmp)) unlink($tmp); if ($path&&is_file($path)) unlink($path); throw $e; }
}
function mp_apply_order($db,$user,$order,$sale) {
    $result=mp_validate_order($order,$sale);
    $oid=$result['order_id']; $pid=$result['payment_id'];
    mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET provider_id='".$db->escape($oid)."',charge_id='".$db->escape($pid)."',provider_status='".$db->escape($result['order_status'].'/'.$result['payment_status'].'/'.$result['status_detail'])."',error_message=NULL WHERE rowid=".(int)$sale->rowid);
    if ($result['approved']) {
        try {mp_complete_sale($db,$user,$sale->rowid,$pid);}
        catch (Throwable $e) {mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='sync_failed',error_message='".$db->escape(substr($e->getMessage(),0,250))."' WHERE rowid=".(int)$sale->rowid); throw $e;}
    } elseif (($result['payment_status']==='failed') || in_array($result['order_status'],['failed','cancelled','canceled'],true)) {
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='rejected',error_message='".$db->escape(substr($result['status_detail']?:'Pago no aprobado',0,250))."' WHERE rowid=".(int)$sale->rowid);
    }
}
function mp_lock($db,$sale) {
    $key='demomp_'.$sale->entity.'_'.$sale->rowid;
    $r=mp_query($db,"SELECT GET_LOCK('".$db->escape($key)."',1) AS locked");
    if ((int)$db->fetch_object($r)->locked!==1) throw new RuntimeException('Otra solicitud está procesando el pedido. Espere.');
    return $key;
}
function mp_unlock($db,$key) {$db->query("SELECT RELEASE_LOCK('".$db->escape($key)."')");}
function mp_refresh($db,$user,$sale) {
    if (($sale->environment??'test')!=='test') throw new RuntimeException('Use la caja de cobros reales para este pedido.');
    if ($sale->status==='paid') return;
    if ($sale->provider_id) {mp_apply_order($db,$user,mp_api('GET','/v1/orders/'.$sale->provider_id),$sale); return;}
    if (!$sale->attempt_key) return;
    // Recovery search is only a fallback for a timed-out POST. Never create another
    // charge while an attempt is unresolved; if the API does not allow test searches,
    // keep the sale pending for manual status review rather than risk a duplicate.
    $now=time();
    $begin=gmdate('Y-m-d\TH:i:s\Z',$now-86400);
    $end=gmdate('Y-m-d\TH:i:s\Z',$now+300);
    $path='/v1/orders?begin_date='.$begin.'&end_date='.$end.'&external_reference='.mp_reference($sale).'&limit=20';
    try {$d=mp_api('GET',$path);} catch (Throwable $e) {return;}
    $matches=[];
    foreach (($d['data']??[]) as $order) if (is_array($order)&&($order['external_reference']??'')===mp_reference($sale)) $matches[]=$order;
    if (count($matches)===1) mp_apply_order($db,$user,$matches[0],$sale);
    elseif (count($matches)>1) throw new RuntimeException('Hay varias orders para este intento. No se sincronizó el pedido; revise Mercado Pago antes de continuar.');
}
function mp_charge($db,$user,$sale,$token,$phone) {
    if (($sale->environment??'test')!=='test') throw new RuntimeException('Use la caja de cobros reales para este pedido.');
    if (!preg_match('/^[a-zA-Z0-9_-]{16,128}$/',$token)) throw new RuntimeException('Token inválido.');
    if (!preg_match('/^11111111[1-8]$/',$phone)) throw new RuntimeException('Use únicamente un celular ficticio habilitado para pruebas.');
    $key=mp_lock($db,$sale);
    try {
        $sale=mp_sale($db,$sale->rowid);
        if ($sale->status==='paid') return;
        if ($sale->status==='sync_failed') {mp_refresh($db,$user,$sale);return;}
        $hash=hash('sha256',$token);
        if ($sale->attempt_key&&$sale->token_hash!==$hash&&$sale->status!=='rejected'&&$sale->provider_id) throw new RuntimeException('Hay un intento sin resolver. Consulte su estado antes de generar otro token.');
        if (mp_stock($db,$sale->fk_product,$sale->fk_entrepot)-mp_web_reserved($db,$sale->fk_product,$sale->fk_entrepot,$sale->rowid)<$sale->qty) throw new RuntimeException('No hay stock suficiente.');
        // Reuse the idempotency key for unresolved attempts without an order ID.
        // This allows recovery after a local failure while preventing duplicate orders.
        $keyApi=mp_retry_idempotency_key($sale,bin2hex(random_bytes(16)));
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='pending',provider_id=NULL,charge_id=NULL,provider_status='processing',attempt_key='".$keyApi."',token_hash='".$hash."' WHERE rowid=".(int)$sale->rowid);
        $amount=number_format($sale->amount_cents/100,2,'.','');
        $order=mp_api('POST','/v1/orders',[
            'type'=>'online',
            // $sale was loaded before attempt_key was persisted. Pass the new
            // idempotency key explicitly so the external reference is derived
            // from the same stable value even though the object is stale.
            'external_reference'=>mp_reference($sale,$keyApi),
            'processing_mode'=>'automatic',
            'total_amount'=>$amount,
            'payer'=>[
                'email'=>getDolGlobalString('DEMOMP_PAYER_EMAIL','test_user_pe@testuser.com'),
                'entity_type'=>'individual',
                'phone'=>['area_code'=>'51','number'=>$phone],
            ],
            'transactions'=>['payments'=>[[
                'amount'=>$amount,
                'payment_method'=>['id'=>'yape','type'=>'debit_card','token'=>$token],
            ]]],
        ],$keyApi);
        mp_apply_order($db,$user,$order,$sale);
    } catch (MpApiError $e) {
        if ($e->getCode()>=400&&$e->getCode()<500&&$e->getCode()!==429) mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET status='rejected',provider_status='request_rejected',error_message='".$db->escape(substr($e->getMessage(),0,250))."' WHERE rowid=".(int)$sale->rowid);
        throw $e;
    } finally {mp_unlock($db,$key);}
}
