<?php
require_once __DIR__.'/live.lib.php';
require_once DOL_DOCUMENT_ROOT.'/societe/class/societe.class.php';

function mp_web_actor($db) {
    $actor=new User($db);
    if($actor->fetch(getDolGlobalInt('DEMOMP_WEB_ACTOR_ID'))<=0 || !$actor->status || !$actor->admin)
        throw new RuntimeException('La tienda no tiene un operador habilitado.');
    $shared=(int)$actor->entity===0&&!isModEnabled('multicompany');
    if(!$shared && (int)$actor->entity!==(int)$GLOBALS['conf']->entity)throw new RuntimeException('Operador de otra entidad.');
    $actor->getrights();return $actor;
}
function mp_web_catalog($db): array {
    $warehouse=getDolGlobalInt('DEMOMP_WEB_WAREHOUSE_ID');mp_valid_warehouse($db,$warehouse);
    $r=mp_query($db,'SELECT rowid,ref,label,description,price,tva_tx,price_ttc FROM '.MAIN_DB_PREFIX.'product WHERE entity='.(int)$GLOBALS['conf']->entity.' AND fk_product_type=0 AND tosell=1 AND COALESCE(tobatch,0)=0 ORDER BY ref');
    $products=[];
    while($p=$db->fetch_object($r)) {
        $physical=mp_stock($db,$p->rowid,$warehouse);
        $products[]=['id'=>(int)$p->rowid,'ref'=>$p->ref,'label'=>$p->label,'description'=>trim(strip_tags($p->description??'')),
            'price'=>round((float)$p->price*(1+(float)$p->tva_tx/100),2),'taxRate'=>(float)$p->tva_tx,
            'stock'=>max(0,$physical-mp_web_reserved($db,$p->rowid,$warehouse))];
    }
    return ['status'=>'connected','products'=>$products,'payment'=>['environment'=>'production','publicKey'=>getDolGlobalString('DEMOMP_LIVE_PUBLIC_KEY'),
        'enabled'=>getDolGlobalInt('DEMOMP_LIVE_ENABLED')===1,'minimum'=>getDolGlobalInt('DEMOMP_WEB_MIN_CENTS',200)/100,'maximum'=>getDolGlobalInt('DEMOMP_LIVE_LIMIT_CENTS')/100],
        'locales'=>mp_web_locales($db)];
}
function mp_web_cap(string $key): string {
    return hash_hmac('sha256','checkout:'.$key,dol_decode(getDolGlobalString('DEMOMP_WEB_API_KEY')));
}
function mp_web_create($db,array $body): array {
    mpl_ready();$data=mp_web_normalize($body);$hash=hash('sha256',json_encode($data,JSON_UNESCAPED_UNICODE));
    $lock=mp_inventory_lock($db);
    try {
        $r=mp_query($db,'SELECT * FROM '.MAIN_DB_PREFIX."demomp_web_cart WHERE entity=".(int)$GLOBALS['conf']->entity." AND request_key='".$db->escape($data['key'])."'");
        if($previous=$db->fetch_object($r)) {
            if(!hash_equals($previous->request_hash,$hash))throw new InvalidArgumentException('La clave de compra ya corresponde a otro carrito.');
            return mp_web_view($db,mp_sale($db,$previous->sale_id),mp_web_cap($data['key']));
        }
        $localLabel=isset($data['local'])?mp_web_local_label($db,$data['local']):null;
        if(isset($data['local'])&&$localLabel===null)throw new InvalidArgumentException('Elija un local válido.');
        $actor=mp_web_actor($db);$warehouse=getDolGlobalInt('DEMOMP_WEB_WAREHOUSE_ID');mp_valid_warehouse($db,$warehouse);
        $products=[];
        foreach($data['items'] as $ref=>$qty) {
            $p=new Product($db);
            if($p->fetch(0,$ref)<=0 || (int)$p->entity!==(int)$GLOBALS['conf']->entity || (int)$p->status!==1 || (int)$p->type!==0 || !empty($p->status_batch))throw new InvalidArgumentException('Producto no habilitado: '.$ref);
            if(mp_stock($db,$p->id,$warehouse)-mp_web_reserved($db,$p->id,$warehouse)<$qty)throw new InvalidArgumentException('Stock insuficiente para '.$p->label.'. Actualice su carrito.');
            $products[]=['product'=>$p,'quantity'=>$qty];
        }
        $db->begin();
        try {
            // Public checkout never modifies existing customer contact data.
            $r=mp_query($db,'SELECT rowid FROM '.MAIN_DB_PREFIX."societe WHERE entity=".(int)$GLOBALS['conf']->entity." AND client IN (1,3) AND email='".$db->escape($data['email'])."' ORDER BY rowid LIMIT 1");
            $customer=$db->fetch_object($r);
            if($customer)$customerId=(int)$customer->rowid;
            else {
                $soc=new Societe($db);$soc->name=$data['name'];$soc->email=$data['email'];$soc->client=1;$soc->code_client='auto';$soc->country_id=$GLOBALS['mysoc']->country_id;
                $soc->note_private='Cliente de compra web académica Starbucks.';$customerId=$soc->create($actor);
                if($customerId<=0)throw new RuntimeException('No se pudo registrar el cliente.');
            }
            $order=new Commande($db);$order->socid=$customerId;$order->date=dol_now();$order->date_commande=dol_now();
            $order->ref_client='WEB-'.substr($data['key'],0,12);$order->note_private='Origen: tienda web Starbucks. Cobro real Yape. Documento interno sin validez tributaria.'.($localLabel?' Local: '.$localLabel.' ('.$data['local'].').':'');
            $id=$order->create($actor);if($id<=0)throw new RuntimeException('No se pudo crear el pedido web.');
            $lines=[];
            foreach($products as $entry) {
                $p=$entry['product'];$qty=$entry['quantity'];
                $lineId=$order->addline($p->label,(float)$p->price,$qty,(float)$p->tva_tx,0,0,$p->id);
                if($lineId<=0)throw new RuntimeException('No se pudo añadir un producto al pedido.');
                $lines[]=['product_id'=>(int)$p->id,'line_id'=>(int)$lineId,'ref'=>$p->ref,'label'=>$p->label,'quantity'=>$qty,'price_ht'=>(float)$p->price,'tax_rate'=>(float)$p->tva_tx];
            }
            $order->fetch($id);$amount=(int)round($order->total_ttc*100);
            if($amount<getDolGlobalInt('DEMOMP_WEB_MIN_CENTS',200)||$amount>getDolGlobalInt('DEMOMP_LIVE_LIMIT_CENTS'))throw new InvalidArgumentException('El total debe estar entre S/ '.number_format(getDolGlobalInt('DEMOMP_WEB_MIN_CENTS',200)/100,2).' y S/ '.number_format(getDolGlobalInt('DEMOMP_LIVE_LIMIT_CENTS')/100,2).'.');
            foreach($lines as &$line)foreach($order->lines as $ol)if((int)$ol->id===$line['line_id'])$line['total_cents']=(int)round($ol->total_ttc*100);
            unset($line);
            mp_assert_order_snapshot($order,(object)['fk_soc'=>$customerId,'amount_cents'=>$amount],$lines);
            $cap=mp_web_cap($data['key']);$expires=time()+900;$first=$lines[0];
            mp_query($db,'INSERT INTO '.MAIN_DB_PREFIX."demomercadopago_sale (entity,fk_commande,fk_product,fk_entrepot,fk_soc,qty,amount_cents,status,datec,environment,actor_id,checkout_hash,checkout_expires,buyer_email) VALUES (".(int)$GLOBALS['conf']->entity.','.$id.','.$first['product_id'].','.$warehouse.','.$customerId.','.$first['quantity'].','.$amount.",'pending','".$db->idate(dol_now())."','production',".$actor->id.",'".hash('sha256',$cap)."',".$expires.",'".$db->escape($data['email'])."')");
            $saleId=(int)$db->last_insert_id(MAIN_DB_PREFIX.'demomercadopago_sale');
            // local_code solo se escribe cuando el comprador eligió un local (la columna llega con sql/locales_web.sql).
            mp_query($db,'INSERT INTO '.MAIN_DB_PREFIX."demomp_web_cart (sale_id,entity,request_key,request_hash,buyer_name,items_json,reservation_until".(isset($data['local'])?',local_code':'').") VALUES (".$saleId.','.(int)$GLOBALS['conf']->entity.",'".$db->escape($data['key'])."','".$hash."','".$db->escape($data['name'])."','".$db->escape(json_encode($lines,JSON_UNESCAPED_UNICODE))."',".$expires.(isset($data['local'])?",'".$db->escape($data['local'])."'":'').')');
            if($db->commit()!==1)throw new RuntimeException('No se confirmó el pedido.');
            return mp_web_view($db,mp_sale($db,$saleId),$cap);
        }catch(Throwable $e){$db->rollback();throw $e;}
    }finally{mp_unlock($db,$lock);}
}
function mp_web_lookup($db,string $cap) {
    if(!preg_match('/^[a-f0-9]{64}$/',$cap))throw new InvalidArgumentException('Pedido no disponible.');
    $r=mp_query($db,'SELECT s.rowid FROM '.MAIN_DB_PREFIX.'demomercadopago_sale s JOIN '.MAIN_DB_PREFIX.'demomp_web_cart w ON w.sale_id=s.rowid AND w.entity=s.entity WHERE s.entity='.(int)$GLOBALS['conf']->entity." AND s.environment='production' AND s.checkout_hash='".hash('sha256',$cap)."'");
    $s=$db->fetch_object($r);if(!$s)throw new InvalidArgumentException('Pedido no disponible.');
    return mp_sale($db,$s->rowid);
}
function mp_web_view($db,$s,string $cap): array {
    $web=mp_web_cart($db,(int)$s->rowid);$expired=(int)$s->checkout_expires<=time()&&(!$s->attempt_key||$s->status==='rejected')&&$s->status!=='paid';
    return ['checkout'=>$cap,'status'=>$expired?'expired':$s->status,'orderRef'=>$s->order_ref,'invoiceRef'=>$s->invoice_ref,
        'amountCents'=>(int)$s->amount_cents,'subtotalCents'=>isset($s->invoice_subtotal)?(int)round($s->invoice_subtotal*100):null,'taxCents'=>isset($s->invoice_tax)?(int)round($s->invoice_tax*100):null,
        'currency'=>'PEN','name'=>$web->buyer_name,'email'=>$s->buyer_email,'items'=>mp_sale_items($db,$s),
        'local'=>$web->local_code??null,'localLabel'=>mp_web_local_label($db,$web->local_code??null,false),
        'canPay'=>!$expired&&(!$s->attempt_key||$s->status==='rejected')&&$s->status!=='paid','paidAt'=>$s->date_paid?date(DATE_ATOM,$db->jdate($s->date_paid)):null,'paymentId'=>$s->status==='paid'?$s->charge_id:null,'expiresAt'=>(int)$s->checkout_expires];
}
