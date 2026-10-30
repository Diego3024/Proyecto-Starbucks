<?php
/** Shared order snapshots for the cashier and the web storefront. No payment API calls. */
function mp_web_schema($db): void {
    mp_query($db, 'CREATE TABLE IF NOT EXISTS '.MAIN_DB_PREFIX."demomp_web_cart (
        sale_id INTEGER NOT NULL PRIMARY KEY, entity INTEGER NOT NULL,
        request_key VARCHAR(64) NOT NULL, request_hash CHAR(64) NOT NULL,
        buyer_name VARCHAR(128) NOT NULL, items_json MEDIUMTEXT NOT NULL,
        reservation_until BIGINT NOT NULL, UNIQUE KEY uk_demomp_web_request(entity,request_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
/** Locales activos para elegir en la tienda (tabla opcional llx_demomp_local; sin ella la tienda funciona igual). */
function mp_web_locales($db): array {
    $r=$db->query('SELECT code,label FROM '.MAIN_DB_PREFIX.'demomp_local WHERE entity='.(int)$GLOBALS['conf']->entity.' AND active=1 ORDER BY position,label');
    $out=[];if(!$r)return $out;
    while($o=$db->fetch_object($r))$out[]=['code'=>$o->code,'label'=>$o->label];
    return $out;
}
function mp_web_local_label($db,?string $code,bool $soloActivos=true): ?string {
    if(!$code)return null;
    $r=$db->query('SELECT label FROM '.MAIN_DB_PREFIX.'demomp_local WHERE entity='.(int)$GLOBALS['conf']->entity.($soloActivos?' AND active=1':'')." AND code='".$db->escape($code)."'");
    $o=$r?$db->fetch_object($r):null;return $o?(string)$o->label:null;
}
function mp_web_cart($db, int $id) {
    $r=$db->query('SELECT * FROM '.MAIN_DB_PREFIX.'demomp_web_cart WHERE sale_id='.$id.' AND entity='.(int)$GLOBALS['conf']->entity);
    return $r ? $db->fetch_object($r) : null;
}
function mp_sale_items($db,$sale): array {
    $web=mp_web_cart($db,(int)$sale->rowid);
    if($web) {
        $items=json_decode($web->items_json,true);
        if(!is_array($items)||!$items) throw new RuntimeException('El detalle de la compra web no está disponible.');
        return $items;
    }
    return [['product_id'=>(int)$sale->fk_product,'quantity'=>(float)$sale->qty]];
}
function mp_assert_order_snapshot($order,$sale,array $items): void {
    if((int)$order->status!==0 || (int)$order->socid!==(int)$sale->fk_soc
        || count($order->lines)!==count($items) || (int)round($order->total_ttc*100)!==(int)$sale->amount_cents)
        throw new RuntimeException('El pedido fue modificado; revise antes de cobrar o sincronizar.');
    $expected=[];
    foreach($items as $item)$expected[(int)$item['product_id']]=$item;
    foreach($order->lines as $line) {
        $item=$expected[(int)$line->fk_product]??null;
        if(!$item || (float)$line->qty!==(float)$item['quantity']
            || (isset($item['line_id']) && (int)$line->id!==(int)$item['line_id'])
            || (isset($item['total_cents']) && (int)round($line->total_ttc*100)!==(int)$item['total_cents'])
            || (isset($item['price_ht']) && abs((float)$line->subprice-(float)$item['price_ht'])>0.000001)
            || (isset($item['tax_rate']) && abs((float)$line->tva_tx-(float)$item['tax_rate'])>0.000001)
            || (isset($item['line_id']) && (float)$line->remise_percent!==0.0))
            throw new RuntimeException('Las líneas del pedido cambiaron; revise antes de cobrar o sincronizar.');
        unset($expected[(int)$line->fk_product]);
    }
    if($expected)throw new RuntimeException('Faltan productos en el pedido.');
}
function mp_web_reserved($db,int $product,int $warehouse,int $exclude=0): float {
    // Unresolved provider attempts keep their reservation until reconciliation.
    $r=$db->query('SELECT w.items_json FROM '.MAIN_DB_PREFIX.'demomp_web_cart w JOIN '.MAIN_DB_PREFIX.'demomercadopago_sale s ON s.rowid=w.sale_id AND s.entity=w.entity WHERE w.entity='.(int)$GLOBALS['conf']->entity.' AND s.fk_entrepot='.$warehouse.' AND s.rowid<>'.$exclude." AND s.status IN ('pending','sync_failed') AND (w.reservation_until>".time().' OR s.attempt_key IS NOT NULL)');
    if(!$r)return 0;
    $reserved=0.0;
    while($row=$db->fetch_object($r))foreach(json_decode($row->items_json,true)??[] as $item)
        if((int)$item['product_id']===$product)$reserved+=(float)$item['quantity'];
    return $reserved;
}
function mp_inventory_lock($db): string {
    $key='demomp_inventory_'.(int)$GLOBALS['conf']->entity;
    $r=mp_query($db,"SELECT GET_LOCK('".$key."',5) AS locked");
    if((int)$db->fetch_object($r)->locked!==1)throw new RuntimeException('La caja está ocupada. Reintente en unos segundos.');
    return $key;
}

function mp_web_normalize(array $body): array {
    if(!is_string($body['name']??null)||!is_string($body['email']??null))throw new InvalidArgumentException('Verifique nombre y correo completos.');
    $key=$body['requestKey']??'';$name=trim($body['name']);$email=strtolower(trim($body['email']));
    if(!is_string($key)||!preg_match('/^[a-f0-9-]{32,64}$/',$key)||mb_strlen($name)<2||mb_strlen($name)>100||preg_match('/[\x00-\x1f<>]/u',$name)||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254)
        throw new InvalidArgumentException('Verifique nombre y correo completos.');
    $rows=$body['items']??null;
    if(!is_array($rows)||!array_is_list($rows)||!$rows||count($rows)>20)throw new InvalidArgumentException('El carrito debe tener entre 1 y 20 productos.');
    $items=[];
    foreach($rows as $row) {
        if(!is_array($row)||!is_string($row['ref']??null)||!preg_match('/^[A-Za-z0-9_-]{1,64}$/',$row['ref'])||!is_int($row['quantity']??null)||$row['quantity']<1||$row['quantity']>10||isset($items[$row['ref']]))
            throw new InvalidArgumentException('Verifique productos y cantidades (máximo 10 por producto).');
        $items[$row['ref']]=$row['quantity'];
    }
    ksort($items);
    $data=['key'=>$key,'name'=>$name,'email'=>$email,'items'=>$items];
    // Local de atención: opcional, para no romper clientes que aún no lo envían (y para que su hash de idempotencia no cambie).
    if(($body['local']??'')!=='') {
        if(!is_string($body['local'])||!preg_match('/^[A-Z]{2}-[A-Z]{2,5}$/',$body['local']))throw new InvalidArgumentException('Elija un local válido.');
        $data['local']=$body['local'];
    }
    return $data;
}
