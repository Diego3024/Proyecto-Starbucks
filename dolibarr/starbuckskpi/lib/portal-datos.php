<?php
/** Read-only adapters for the three report designs. No demo generators or payment calls. */
function sb_portal_rows($db, $sql)
{
    $res = $db->query($sql.' LIMIT 50001');
    if (!$res) throw new RuntimeException('No se pudo leer una fuente del reporte: '.$db->lasterror());
    $rows = array();
    while ($row = $db->fetch_array($res)) {
        $clean = array();
        foreach ($row as $key => $value) if (!is_int($key)) $clean[$key] = $value;
        $rows[] = $clean;
    }
    $db->free($res);
    if (count($rows) > 50000) throw new RuntimeException('El volumen supera el límite de esta vista. Se requiere paginación en servidor; no se muestran totales truncados.');
    return $rows;
}
/** Read source rows by an allowlisted ID cursor up to the initial upper ID. */
function sb_portal_keyset_rows($db, $sql, $cursor, $upperId, $pageSize=2000)
{
    $fields=array('m.rowid'=>'rowid','d.rowid'=>'line_id');
    if(!isset($fields[$cursor]))throw new InvalidArgumentException('Cursor de consulta no válido');
    $idField=$fields[$cursor];
    $after=0;$upperId=(int)$upperId;$pageSize=(int)$pageSize;
    if($pageSize<1||$pageSize>5000)throw new InvalidArgumentException('Tamaño de página no válido');
    while($after<$upperId){
        $res=$db->query($sql.' AND '.$cursor.'>'.$after.' AND '.$cursor.'<='.$upperId.' ORDER BY '.$cursor.' LIMIT '.$pageSize);
        if(!$res)throw new RuntimeException('No se pudo leer una página del reporte: '.$db->lasterror());
        $count=0;
        try{
            while($row=$db->fetch_array($res)){
                $id=(int)$row[$idField];
                if($id<=$after||$id>$upperId)throw new RuntimeException('Orden de registros no válido');
                $after=$id;$count++;$clean=array();
                foreach($row as$key=>$value)if(!is_int($key))$clean[$key]=$value;
                yield $clean;
            }
        }finally{$db->free($res);}
        if($count<$pageSize)break;
    }
}
function sb_portal_movement_rows($db, $sql, $upperId, $pageSize=2000)
{
    return sb_portal_keyset_rows($db,$sql,'m.rowid',$upperId,$pageSize);
}
function sb_portal_table($db, $name)
{
    static $tables = array();
    if (!array_key_exists($name, $tables)) {
        $r = sb_portal_rows($db, "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE() AND TABLE_NAME='".$db->escape($name)."'");
        $tables[$name] = count($r) > 0;
    }
    return $tables[$name];
}
function sb_portal_cents($value) { return $value === null ? null : (int) round((float) $value * 100); }
function sb_portal_product_photo($ref)
{
    static $photos=null;
    if($photos===null){
        $photos=array();$file=__DIR__.'/../img/productos.json';
        $manifest=is_file($file) ? json_decode(file_get_contents($file),true) : array();
        foreach(($manifest['products']??array())as$r){
            if(preg_match('/^[a-z0-9_-]+\.(png|jpg|webp)$/D',$r['file']) && is_file(__DIR__.'/../img/products/'.$r['file']))$photos[$r['ref']]=$r;
        }
    }
    return isset($photos[$ref]) ? array('image'=>'img/products/'.$photos[$ref]['file'],'imageNote'=>$photos[$ref]['note']) : array('image'=>null,'imageNote'=>'Sin foto disponible');
}
function sb_portal_mask_email($value)
{
    if (!is_string($value) || !filter_var($value, FILTER_VALIDATE_EMAIL)) return 'No registrado';
    return preg_replace('/(^.).*(@.*$)/u','$1***$2',$value);
}
function sb_portal_periods($min, $max)
{
    $periods = array();
    $from = new DateTime(substr($min, 0, 7).'-01');
    $from->modify('-1 month');
    $to = substr($max, 0, 7);
    for ($i = 0; $i < 240 && $from->format('Y-m') <= $to; $i++, $from->modify('+1 month')) $periods[] = $from->format('Y-m');
    return $periods;
}
function sb_portal_catalog($db, $entity)
{
    $p = MAIN_DB_PREFIX;
    $rows = sb_portal_rows($db, "SELECT p.rowid,p.ref,p.label,p.description,p.price,p.cost_price,p.pmp,p.seuil_stock_alerte,p.desiredstock,
        CASE u.code WHEN 'P' THEN 'u.' WHEN 'SET' THEN 'pack' ELSE COALESCE(u.short_label,u.code,'sin unidad') END unit,
        COALESCE((SELECT MIN(c.rowid) FROM {$p}categorie_product cp JOIN {$p}categorie c ON c.rowid=cp.fk_categorie AND c.entity=$entity WHERE cp.fk_product=p.rowid),0) category_id
        FROM {$p}product p LEFT JOIN {$p}c_units u ON u.rowid=p.fk_unit WHERE p.entity=$entity AND p.fk_product_type=0 ORDER BY p.ref");
    $categoryRows = sb_portal_rows($db, "SELECT rowid,label FROM {$p}categorie WHERE entity=$entity AND type=0 ORDER BY label");
    $categories = array(array('id'=>'all','name'=>'Todas las categorías'), array('id'=>'0','name'=>'Sin categoría'));
    $names = array('0'=>'Sin categoría');
    foreach ($categoryRows as $c) { $names[(string) $c['rowid']] = $c['label']; $categories[] = array('id'=>(string)$c['rowid'],'name'=>$c['label']); }
    $products = array();
    foreach ($rows as $r) {
        $id = (string) $r['rowid']; $category = (string) $r['category_id'];
        $cost = (float)$r['pmp'] > 0 ? $r['pmp'] : ((float)$r['cost_price'] > 0 ? $r['cost_price'] : null);
        $products[$id] = array_merge(sb_portal_product_photo($r['ref']),array('id'=>$id,'ref'=>$r['ref'],'name'=>$r['label'],'description'=>trim(strip_tags($r['description'] ?? '')),
            'category'=>$category,'categoryName'=>$names[$category] ?? 'Sin categoría','icon'=>'coffee','price'=>sb_portal_cents($r['price']),
            'cost'=>sb_portal_cents($cost),'costCents'=>sb_portal_cents($cost),'unit'=>$r['unit'],
            'minimum'=>(float)$r['seuil_stock_alerte'],'target'=>(float)$r['desiredstock']));
    }
    return array('products'=>$products,'categories'=>$categories);
}
function sb_portal_sales($db, $entity, $products, $ranges = null)
{
    $p = MAIN_DB_PREFIX;
    // $ranges: lista de [desde, hasta] (AAAA-MM-DD, inclusive) para leer solo las fechas que la página necesita.
    $dateWhere = '';
    if (is_array($ranges)) {
        $parts = array();
        foreach ($ranges as $r) if (preg_match('/^\d{4}-\d{2}-\d{2}$/D', $r[0]) && preg_match('/^\d{4}-\d{2}-\d{2}$/D', $r[1])) $parts[] = "(f.datef BETWEEN '".$r[0]."' AND '".$r[1]."')";
        $dateWhere = $parts ? ' AND ('.implode(' OR ', $parts).')' : ' AND 1=0';
    }
    $cohort = sb_portal_table($db, 'sbpe_venta') && sb_portal_table($db, 'sbpe_sede');
    $join = $cohort ? ' LEFT JOIN sbpe_venta v ON v.fk_facture=f.rowid LEFT JOIN sbpe_sede s ON s.id=v.sede_id AND s.entity=f.entity' : '';
    $warehouse = $cohort ? 'COALESCE(d.fk_warehouse,s.fk_entrepot,0)' : 'COALESCE(d.fk_warehouse,0)';
    $time = $cohort ? "DATE_FORMAT(v.registrada_en,'%H:%i')" : 'NULL';
    $upperLine=(int)sb_portal_rows($db,"SELECT COALESCE(MAX(d.rowid),0) line_id FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid WHERE f.entity=$entity AND f.fk_statut IN (1,2) AND f.type=0")[0]['line_id'];
    $rows = sb_portal_keyset_rows($db, "SELECT f.rowid invoice_id,f.ref,f.datef,f.paye,f.fk_soc,so.nom customer_name,d.rowid line_id,d.fk_product,d.label,d.description,d.qty,d.total_ht,d.total_tva,d.total_ttc,d.buy_price_ht,
        $warehouse warehouse,$time business_time FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid
        LEFT JOIN {$p}societe so ON so.rowid=f.fk_soc AND so.entity=f.entity $join
        WHERE f.entity=$entity AND f.fk_statut IN (1,2) AND f.type=0$dateWhere",'d.rowid',$upperLine);
    $sales = array(); $customers = array();
    foreach ($rows as $r) {
        $product = $products[(string)$r['fk_product']] ?? null;
        $customer = $r['fk_soc'] ? (string)$r['fk_soc'] : null;
        if ($customer) $customers[$customer] = $r['customer_name'] ?: 'Cliente '.$customer;
        $sales[] = array('id'=>$r['ref'],'lineId'=>(int)$r['line_id'],'date'=>substr($r['datef'],0,10),'time'=>$r['business_time'] ?: '—',
            'hour'=>$r['business_time'] ? (int)substr($r['business_time'],0,2) : null,'customerId'=>$customer,
            'productId'=>$product ? $product['id'] : 'line-'.$r['line_id'],'productName'=>$product ? $product['name'] : trim(strip_tags($r['label'] ?: $r['description'])),
            'category'=>$product ? $product['category'] : '0','qty'=>(float)$r['qty'],'net'=>sb_portal_cents($r['total_ht']),
            'cost'=>(float)$r['buy_price_ht'] > 0 ? sb_portal_cents((float)$r['qty']*(float)$r['buy_price_ht']) : null,
            'tax'=>sb_portal_cents($r['total_tva']),'gross'=>sb_portal_cents($r['total_ttc']),'warehouse'=>(string)$r['warehouse'],
            'paid'=>(bool)$r['paye']);
    }
    usort($sales,fn($a,$b)=>strcmp($a['date'],$b['date'])?:($a['lineId']<=>$b['lineId']));
    return array('sales'=>$sales,'customers'=>$customers);
}
function sb_portal_cobro_fecha_reciente($db,$entity)
{
    $p=MAIN_DB_PREFIX;
    $rows=sb_portal_rows($db,"SELECT MAX(cp.datep) latest FROM {$p}paiement_facture pf
        JOIN {$p}paiement cp ON cp.rowid=pf.fk_paiement AND cp.entity=".(int)$entity."
        JOIN {$p}facture f ON f.rowid=pf.fk_facture AND f.entity=cp.entity
        WHERE f.entity=".(int)$entity." AND f.fk_statut IN (1,2) AND f.type=0");
    return !empty($rows[0]['latest']) ? substr($rows[0]['latest'],0,10) : null;
}
function sb_portal_cobros($db,$entity,$warehouseNames,$date=null)
{
    $p=MAIN_DB_PREFIX;$cohort=sb_portal_table($db,'sbpe_venta')&&sb_portal_table($db,'sbpe_sede');
    $join=$cohort ? ' LEFT JOIN sbpe_venta v ON v.fk_facture=f.rowid LEFT JOIN sbpe_sede s ON s.id=v.sede_id AND s.entity=f.entity' : '';
    $warehouse=$cohort ? 'COALESCE(s.fk_entrepot,w.warehouse,0)' : 'COALESCE(w.warehouse,0)';
    $dateFilter='';
    if(is_string($date)&&preg_match('/^\\d{4}-\\d{2}-\\d{2}$/D',$date)){
        $safeDate=$db->escape($date);
        $dateFilter=" AND cp.datep >= '".$safeDate."' AND cp.datep < DATE_ADD('".$safeDate."', INTERVAL 1 DAY)";
    }
    $rows=sb_portal_rows($db,"SELECT pf.rowid,cp.rowid payment_id,cp.ref payment_ref,cp.datep,pf.amount,pm.code method_code,f.ref invoice_ref,$warehouse warehouse
        FROM {$p}paiement_facture pf JOIN {$p}paiement cp ON cp.rowid=pf.fk_paiement AND cp.entity=$entity
        JOIN {$p}facture f ON f.rowid=pf.fk_facture AND f.entity=cp.entity LEFT JOIN {$p}c_paiement pm ON pm.id=cp.fk_paiement
        LEFT JOIN (SELECT fk_facture,CASE WHEN COUNT(DISTINCT NULLIF(fk_warehouse,0))=1 AND COUNT(*)=COUNT(NULLIF(fk_warehouse,0)) THEN MIN(fk_warehouse) ELSE NULL END warehouse FROM {$p}facturedet GROUP BY fk_facture) w ON w.fk_facture=f.rowid $join
        WHERE f.entity=$entity AND f.fk_statut IN (1,2) AND f.type=0$dateFilter ORDER BY cp.datep,pf.rowid");
    $methods=array('LIQ'=>array('cash','Efectivo'),'CB'=>array('card','Tarjeta'),'VIR'=>array('transfer','Transferencia'),'CHQ'=>array('cheque','Cheque'));
    $groups=array();
    foreach($rows as$r){
        $date=substr($r['datep'],0,10);$wh=(string)$r['warehouse'];$code=$r['method_code']?:'OTHER';$key=$date.'-'.$wh.'-'.$code;
        if(!isset($groups[$key]))$groups[$key]=array('id'=>'COB-'.$key,'date'=>$date,'warehouse'=>$wh,'warehouseName'=>$warehouseNames[$wh]??'Sin almacén asignado',
            'register'=>'Sin caja asignada','method'=>$methods[$code][0]??strtolower($code),'methodName'=>$methods[$code][1]??$code,'receiptsCents'=>0,
            'openingCents'=>null,'expectedCents'=>null,'declaredCents'=>null,'differenceCents'=>null,'status'=>'unreconciled','statusLabel'=>'Sin arqueo','closedAt'=>null,'responsible'=>'Sin cierre registrado','payments'=>array(),'invoices'=>array());
        $groups[$key]['receiptsCents']+=sb_portal_cents($r['amount']);$groups[$key]['payments'][(string)$r['payment_id']]=$r['payment_ref'];$groups[$key]['invoices'][$r['invoice_ref']]=true;
    }
    foreach($groups as&$g){$g['paymentCount']=count($g['payments']);$g['invoiceCount']=count($g['invoices']);$g['paymentRefs']=implode(', ',array_values($g['payments']));unset($g['payments'],$g['invoices']);}unset($g);
    return array_values($groups);
}
function sb_portal_operaciones($db, $entity, $catalog, $sales, $today, $page = '', $f = array())
{
    $p = MAIN_DB_PREFIX; $products = $catalog['products'];
    // Solo se calcula el conjunto que usa la página ('' = todos, como en las pruebas). El kárdex se lee por producto y almacén.
    $need = function ($k) use ($page) { return $page === '' || $page === $k; };
    $warehouseRows = sb_portal_rows($db, "SELECT rowid,ref,lieu FROM {$p}entrepot WHERE entity=$entity AND statut=1 ORDER BY rowid");
    $warehouses = array(array('id'=>'all','name'=>'Todos los almacenes'),array('id'=>'0','name'=>'Sin almacén asignado'));
    $warehouseNames = array('0'=>'Sin almacén asignado');
    foreach ($warehouseRows as $r) { $warehouseNames[(string)$r['rowid']]=$r['ref'].($r['lieu'] ? ' · '.$r['lieu'] : ''); $warehouses[]=array('id'=>(string)$r['rowid'],'name'=>$warehouseNames[(string)$r['rowid']]); }
    $data = array('products'=>array_values($products),'sales'=>array(),'cash'=>array(),'stock'=>array(),'ledger'=>array(),'inventory'=>array(),'orders'=>array(),'expiry'=>array());
    $dates = array($today=>true);
    if($need('cash')){$data['cash']=sb_portal_cobros($db,$entity,$warehouseNames,$f['fecha']??null);foreach($data['cash']as$r)$dates[$r['date']]=true;}
    if($need('sales')) foreach ($sales as $r) {
        $product = $products[$r['productId']] ?? null;
        $data['sales'][] = array_merge($r,array('id'=>$r['id'].'-'.$r['lineId'],'invoiceId'=>$r['id'],'warehouseName'=>$warehouseNames[$r['warehouse']] ?? 'Sin almacén asignado',
            'product'=>$r['productId'],'unit'=>$product ? $product['unit'] : 'sin unidad','quantity'=>$r['qty'],
            'netCents'=>$r['net'],'taxCents'=>$r['tax'],'grossCents'=>$r['gross'],
            'status'=>$r['paid'] ? 'paid' : 'unpaid','statusLabel'=>$r['paid'] ? 'Pagada' : 'Pendiente de pago','register'=>'No atribuido a caja'));
        $dates[$r['date']] = true;
    }
    if($need('stock')){
    $stockCohort = sb_portal_table($db,'sbpe_sede_producto');
    $stockJoin = $stockCohort ? ' LEFT JOIN sbpe_sede ss ON ss.fk_entrepot=e.rowid AND ss.entity=e.entity LEFT JOIN sbpe_sede_producto sp ON sp.sede_id=ss.id AND sp.fk_product=p.rowid' : '';
    $minimum = $stockCohort ? 'COALESCE(w.seuil_stock_alerte,sp.minimo,p.seuil_stock_alerte,0)' : 'COALESCE(w.seuil_stock_alerte,p.seuil_stock_alerte,0)';
    $stock = sb_portal_rows($db, "SELECT p.rowid product,e.rowid warehouse,COALESCE(ps.reel,0) quantity,
        $minimum minimum,COALESCE(NULLIF(w.desiredstock,0),NULLIF(p.desiredstock,0),$minimum) target
        FROM {$p}product p CROSS JOIN {$p}entrepot e LEFT JOIN {$p}product_stock ps ON ps.fk_product=p.rowid AND ps.fk_entrepot=e.rowid
        LEFT JOIN {$p}product_warehouse_properties w ON w.fk_product=p.rowid AND w.fk_entrepot=e.rowid
        $stockJoin WHERE p.entity=$entity AND e.entity=$entity AND e.statut=1 AND p.fk_product_type=0 ORDER BY e.rowid,p.ref");
    foreach ($stock as $r) {
        $product = $products[(string)$r['product']];
        $data['stock'][] = array('id'=>'ST-'.$r['warehouse'].'-'.$r['product'],'date'=>$today,'warehouse'=>(string)$r['warehouse'],
            'warehouseName'=>$warehouseNames[(string)$r['warehouse']],'product'=>$product['id'],'productName'=>$product['name'],'unit'=>$product['unit'],
            'quantity'=>(float)$r['quantity'],'minimum'=>(float)$r['minimum'],'target'=>(float)$r['target'],'costCents'=>$product['costCents']);
    }
    }
    if($need('ledger')){
    $ledgerWhere='';
    if(!empty($f['producto']))$ledgerWhere.=' AND m.fk_product='.(int)$f['producto'];
    if(!empty($f['almacen']))$ledgerWhere.=' AND m.fk_entrepot='.(int)$f['almacen'];
    $upperMovement=(int)sb_portal_rows($db,"SELECT COALESCE(MAX(m.rowid),0) rowid FROM {$p}stock_mouvement m JOIN {$p}product p ON p.rowid=m.fk_product JOIN {$p}entrepot e ON e.rowid=m.fk_entrepot WHERE p.entity=$entity AND e.entity=$entity")[0]['rowid'];
    $movements = sb_portal_movement_rows($db, "SELECT m.rowid,m.datem,m.fk_product,m.fk_entrepot,m.value,m.price,m.type_mouvement,m.label,m.inventorycode,m.fk_origin,m.origintype,
        CASE WHEN m.origintype IN ('shipping','expedition') THEN sh.ref WHEN m.origintype='reception' THEN re.ref WHEN m.origintype='inventory' THEN inv.ref WHEN m.origintype='facture' THEN f.ref ELSE NULL END document_ref
        FROM {$p}stock_mouvement m JOIN {$p}product p ON p.rowid=m.fk_product JOIN {$p}entrepot e ON e.rowid=m.fk_entrepot
        LEFT JOIN {$p}expedition sh ON sh.rowid=m.fk_origin AND sh.entity=$entity AND m.origintype IN ('shipping','expedition')
        LEFT JOIN {$p}reception re ON re.rowid=m.fk_origin AND re.entity=$entity AND m.origintype='reception'
        LEFT JOIN {$p}inventory inv ON inv.rowid=m.fk_origin AND inv.entity=$entity AND m.origintype='inventory'
        LEFT JOIN {$p}facture f ON f.rowid=m.fk_origin AND f.entity=$entity AND m.origintype='facture'
        WHERE p.entity=$entity AND e.entity=$entity$ledgerWhere",$upperMovement);
    foreach ($movements as $r) {
        $product = $products[(string)$r['fk_product']] ?? null; if (!$product) continue;
        $date=substr($r['datem'],0,10); $dates[$date]=true; $value=(float)$r['value'];
        $data['ledger'][]=array('id'=>'MOV-'.str_pad($r['rowid'],10,'0',STR_PAD_LEFT),'date'=>$date,'time'=>substr($r['datem'],11,8),
            'warehouse'=>(string)$r['fk_entrepot'],'warehouseName'=>$warehouseNames[(string)$r['fk_entrepot']] ?? 'Almacén '.$r['fk_entrepot'],
            'product'=>$product['id'],'productName'=>$product['name'],'unit'=>$product['unit'],'value'=>$value,'opening'=>0,
            'status'=>$r['inventorycode'] ? 'adjustment' : ($value>=0 ? 'entry' : 'exit'),
            'statusLabel'=>$r['inventorycode'] ? 'Ajuste' : ($value>=0 ? 'Entrada' : 'Salida'),
            'reference'=>$r['document_ref'] ?: ($r['inventorycode'] ?: ($r['origintype'] ? $r['origintype'].' #'.$r['fk_origin'] : 'Movimiento #'.$r['rowid'])), 'label'=>$r['label'],
            'unitCost'=>(float)$r['price']>0?(float)$r['price']:null,'documentType'=>'Interno','documentSeries'=>null,'documentNumber'=>$r['document_ref']?:null,
            'operationCode'=>in_array($r['origintype'],array('shipping','expedition','facture'),true)&&$value<0?'01':($r['origintype']==='reception'&&$value>0?'02':'99'),
            'operationName'=>in_array($r['origintype'],array('shipping','expedition','facture'),true)&&$value<0?'Venta':($r['origintype']==='reception'&&$value>0?'Compra':'Otros / ajuste'));
    }
    usort($data['ledger'],fn($a,$b)=>strcmp($a['date'].'T'.$a['time'],$b['date'].'T'.$b['time'])?:strcmp($a['id'],$b['id']));
    }
    if($need('expiry')){
    $batches = sb_portal_rows($db, "SELECT b.rowid,b.batch,b.qty,b.eatby,b.sellby,ps.fk_product,ps.fk_entrepot FROM {$p}product_batch b
        JOIN {$p}product_stock ps ON ps.rowid=b.fk_product_stock JOIN {$p}product p ON p.rowid=ps.fk_product JOIN {$p}entrepot e ON e.rowid=ps.fk_entrepot
        WHERE p.entity=$entity AND e.entity=$entity AND b.qty>0 ORDER BY b.eatby,b.rowid");
    foreach($batches as $r) {
        $product=$products[(string)$r['fk_product']] ?? null; if(!$product)continue;
        $data['expiry'][]=array('id'=>'LOT-'.$r['rowid'],'date'=>$today,'warehouse'=>(string)$r['fk_entrepot'],'warehouseName'=>$warehouseNames[(string)$r['fk_entrepot']] ?? '',
            'product'=>$product['id'],'productName'=>$product['name'],'unit'=>$product['unit'],'batch'=>$r['batch'],'quantity'=>(float)$r['qty'],
            'expiry'=>$r['eatby'] ? substr($r['eatby'],0,10) : null,'sellBy'=>$r['sellby'] ? substr($r['sellby'],0,10) : null);
    }
    }
    if($need('inventory') && sb_portal_table($db,$p.'inventory')) {
        $rows=sb_portal_rows($db,"SELECT d.*,i.ref,i.date_inventory,i.status FROM {$p}inventorydet d JOIN {$p}inventory i ON i.rowid=d.fk_inventory WHERE i.entity=$entity AND i.status=2 AND d.qty_view IS NOT NULL ORDER BY i.date_inventory,d.rowid");
        foreach($rows as $r) {
            $product=$products[(string)$r['fk_product']] ?? null; if(!$product)continue;
            $date=substr($r['date_inventory'],0,10);$dates[$date]=true;$difference=(float)$r['qty_view']-(float)$r['qty_stock'];
            $data['inventory'][]=array('id'=>'INVLINE-'.$r['rowid'],'inventoryId'=>$r['ref'],'date'=>$date,'warehouse'=>(string)$r['fk_warehouse'],'product'=>$product['id'],'productName'=>$product['name'],
                'unit'=>$product['unit'],'theoretical'=>(float)$r['qty_stock'],'counted'=>(float)$r['qty_view'],'difference'=>$difference,'costCents'=>sb_portal_cents($r['pmp_expected']),
                'impactCents'=>sb_portal_cents($difference*(float)$r['pmp_expected']),'status'=>$difference ? 'difference' : 'ok','statusLabel'=>$difference ? 'Con diferencia' : 'Sin diferencia', 'regulated'=>!empty($r['fk_movement']));
        }
    }
    if($need('orders')){
    $cohort=sb_portal_table($db,'sbpe_venta');
    $join=$cohort ? " LEFT JOIN sbpe_venta v ON v.fk_commande=o.rowid LEFT JOIN sbpe_sede s ON s.id=v.sede_id AND s.entity=o.entity" : '';
    $warehouse=$cohort ? 'COALESCE(o.fk_warehouse,s.fk_entrepot,0)' : 'COALESCE(o.fk_warehouse,0)';
    $orders=sb_portal_rows($db,"SELECT l.rowid,l.fk_product,l.qty,l.subprice,o.ref,COALESCE(o.date_commande,o.date_creation) date_creation,o.date_livraison,o.fk_statut,so.nom,$warehouse warehouse,
        COALESCE((SELECT SUM(ed.qty) FROM {$p}expeditiondet ed JOIN {$p}expedition e ON e.rowid=ed.fk_expedition WHERE ed.fk_elementdet=l.rowid AND e.entity=$entity AND e.fk_statut>0),0) received
        FROM {$p}commandedet l JOIN {$p}commande o ON o.rowid=l.fk_commande JOIN {$p}societe so ON so.rowid=o.fk_soc AND so.entity=o.entity $join
        WHERE o.entity=$entity AND o.fk_statut IN (1,2) AND l.qty>0 ORDER BY o.date_creation,l.rowid");
    foreach($orders as $r) sb_portal_order_row($data,$r,$products,$warehouseNames,'client');
    $cohort=sb_portal_table($db,'sbpe_oc_sede') && sb_portal_table($db,'sbpe_recepcion');
    $join=$cohort ? ' LEFT JOIN sbpe_oc_sede m ON m.fk_commande=o.rowid LEFT JOIN sbpe_sede s ON s.id=m.sede_id AND s.entity=o.entity' : '';
    $warehouse=$cohort ? 'COALESCE(s.fk_entrepot,0)' : '0';
    $received=$cohort ? '(SELECT SUM(r.cantidad) FROM sbpe_recepcion r WHERE r.fk_linea_oc=l.rowid)' : 'NULL';
    $native="(SELECT SUM(rd.qty) FROM {$p}receptiondet_batch rd JOIN {$p}reception r ON r.rowid=rd.fk_reception WHERE rd.fk_elementdet=l.rowid AND r.entity=$entity AND r.fk_statut>0)";
    $orders=sb_portal_rows($db,"SELECT l.rowid,l.fk_product,l.qty,l.subprice,o.ref,o.date_creation,o.date_livraison,o.fk_statut,so.nom,$warehouse warehouse,COALESCE($native,$received,0) received
        FROM {$p}commande_fournisseurdet l JOIN {$p}commande_fournisseur o ON o.rowid=l.fk_commande JOIN {$p}societe so ON so.rowid=o.fk_soc AND so.entity=o.entity $join
        WHERE o.entity=$entity AND o.fk_statut IN (1,2,3,4) AND l.qty>0 ORDER BY o.date_creation,l.rowid");
    foreach($orders as $r) sb_portal_order_row($data,$r,$products,$warehouseNames,'supplier');
    }
    $dateKeys=array_keys($dates);sort($dateKeys);
    $cashRecords=$need('cash') && sb_portal_table($db,$p.'pos_cash_fence') ? (int)sb_portal_rows($db,"SELECT COUNT(*) n FROM {$p}pos_cash_fence WHERE entity=$entity AND status>0")[0]['n'] : 0;
    global $mysoc;
    return array('data'=>$data,'warehouses'=>$warehouses,'dates'=>$dateKeys,'cashRecords'=>$cashRecords,
        'company'=>array('name'=>isset($mysoc)?($mysoc->name??'No registrado'):'No registrado','ruc'=>isset($mysoc)?($mysoc->idprof1??null):null));
}
function sb_portal_order_row(&$data,$r,$products,$warehouseNames,$kind)
{
    $product=$products[(string)$r['fk_product']] ?? null;if(!$product)return;
    $pending=max(0,(float)$r['qty']-(float)$r['received']);if(!$pending)return;
    $data['orders'][]=array('id'=>strtoupper($kind).'-'.$r['rowid'],'reference'=>$r['ref'],'warehouse'=>(string)$r['warehouse'],'warehouseName'=>$warehouseNames[(string)$r['warehouse']] ?? 'Sin almacén asignado',
        'kind'=>$kind,'kindName'=>$kind==='client' ? 'Cliente' : 'Compra','thirdParty'=>$r['nom'],'product'=>$product['id'],'productName'=>$product['name'],'unit'=>$product['unit'],
        'ordered'=>(float)$r['qty'],'received'=>(float)$r['received'],'pending'=>$pending,'unitCostCents'=>sb_portal_cents($r['subprice']),'pendingCents'=>sb_portal_cents($pending*(float)$r['subprice']),
        'created'=>substr($r['date_creation'],0,10),'due'=>$r['date_livraison'] ? substr($r['date_livraison'],0,10) : null,'workflow'=>$kind==='client' ? 'Pedido pendiente' : 'Compra pendiente');
}
function sb_portal_pasarela($db,$entity)
{
    $p=MAIN_DB_PREFIX;$data=array('payments'=>array(),'notifications'=>array(),'emails'=>array(),'audits'=>array(),'providers'=>array('mercadopago'));
    if(!sb_portal_table($db,$p.'demomercadopago_sale'))return $data;
    $rows=sb_portal_rows($db,"SELECT s.rowid,s.amount_cents,s.status,s.provider_id,s.provider_status,s.charge_id,s.fk_facture,s.fk_paiement,s.datec,s.date_paid,s.environment,s.buyer_email,s.mail_status,s.mail_attempts,s.mail_next_try,s.mail_sent_at,s.error_message,s.mail_error,
        o.ref order_ref,f.ref invoice_ref,f.total_ttc invoice_total,f.fk_statut invoice_status,
        (SELECT SUM(pf.amount) FROM {$p}paiement_facture pf WHERE pf.fk_facture=s.fk_facture AND pf.fk_paiement=s.fk_paiement) assigned_amount
        FROM {$p}demomercadopago_sale s LEFT JOIN {$p}commande o ON o.rowid=s.fk_commande AND o.entity=s.entity LEFT JOIN {$p}facture f ON f.rowid=s.fk_facture AND f.entity=s.entity WHERE s.entity=$entity ORDER BY s.datec,s.rowid");
    $byProvider=array();
    foreach($rows as $r){
        $date=substr($r['datec'],0,10);$env=in_array($r['environment'],array('test','production'),true) ? $r['environment'] : 'unknown';
        $status=$r['status']==='paid' ? 'paid' : ($r['status']==='pending' ? 'pending' : 'failed');
        $row=array('id'=>'MP-'.$r['rowid'],'date'=>$date,'period'=>substr($date,0,7),'createdAt'=>str_replace(' ','T',$r['datec']).'-05:00',
            'paidAt'=>$r['date_paid'] ? str_replace(' ','T',$r['date_paid']).'-05:00' : null,'environment'=>$env,'environmentName'=>$env==='production' ? 'Producción' : ($env==='test' ? 'Pruebas' : 'Sin clasificar'),
            'gateway'=>'mercadopago','gatewayName'=>'Mercado Pago','status'=>$status,'statusLabel'=>$r['status']==='sync_failed' ? 'Error de sincronización' : array('paid'=>'Pagada','pending'=>'Pendiente','failed'=>'Sin pago aprobado')[$status],
            'amountCents'=>(int)$r['amount_cents'],'providerId'=>$r['provider_id'],'providerStatus'=>$r['provider_status'],'orderId'=>$r['order_ref'],
            'chargeId'=>$r['charge_id'],'invoiceId'=>$r['invoice_ref'],'paymentId'=>$r['fk_paiement'] ? 'Pago #'.$r['fk_paiement'] : null,'nativePaymentId'=>$r['fk_paiement']?(int)$r['fk_paiement']:null,
            'error'=>$r['error_message'] ? 'Incidencia registrada; revisar en Dolibarr.' : '');
        $data['payments'][]=$row;
        if($r['provider_id'])$byProvider[$r['provider_id']][]=$row;
        if($r['status']==='paid'){
            $emailStatus=$r['mail_status']==='sent' ? 'sent' : (in_array($r['mail_status'],array('pending','sending'),true) ? 'pending' : 'error');
            $recipient=sb_portal_mask_email($r['buyer_email']);
            $mailDate=$emailStatus==='sent' && $r['mail_sent_at'] ? substr($r['mail_sent_at'],0,10) : $date;
            $data['emails'][]=array_merge($row,array('date'=>$mailDate,'period'=>substr($mailDate,0,7),'status'=>$emailStatus,'statusLabel'=>array('sent'=>'Enviado','pending'=>'Pendiente','error'=>'Con error')[$emailStatus],
                'recipient'=>$recipient,'attempts'=>(int)$r['mail_attempts'],'sentAt'=>$r['mail_sent_at'] ? str_replace(' ','T',$r['mail_sent_at']).'-05:00' : null,
                'nextTry'=>$r['mail_next_try'] ? str_replace(' ','T',$r['mail_next_try']).'-05:00' : null,'error'=>$r['mail_error'] ? 'Error de envío registrado; revisar en Dolibarr.' : ''));
        }
        if(in_array($r['status'],array('paid','sync_failed'),true)){
            $invoice=sb_portal_cents($r['invoice_total']);$payment=sb_portal_cents($r['assigned_amount']);
            $audit=!$r['invoice_ref'] || (int)$r['invoice_status']<1 ? 'missing_invoice' : (!$r['fk_paiement'] || $payment===null ? 'missing_payment' : ($invoice!==(int)$r['amount_cents'] || $payment!==$invoice ? 'amount_mismatch' : 'ok'));
            $data['audits'][]=array_merge($row,array('status'=>$audit,'statusLabel'=>array('ok'=>'Consistente','missing_invoice'=>'Sin factura','missing_payment'=>'Sin cobro','amount_mismatch'=>'Importe diferente')[$audit],
                'hasInvoice'=>(bool)$r['invoice_ref'],'hasPayment'=>$payment!==null,'invoiceAmountCents'=>$invoice,'paymentAmountCents'=>$payment));
        }
    }
    if(sb_portal_table($db,$p.'demomp_webhook_inbox')){
        $events=sb_portal_rows($db,"SELECT rowid,event_key,provider_id,datec,status,next_try,error_message FROM {$p}demomp_webhook_inbox WHERE entity=$entity ORDER BY datec,rowid");
        foreach($events as $r){
            $sale=isset($byProvider[$r['provider_id']]) && count($byProvider[$r['provider_id']])===1 ? $byProvider[$r['provider_id']][0] : null;
            $status=$r['status']==='done' ? 'processed' : ($r['next_try'] || in_array($r['status'],array('pending','queued','retry'),true) ? 'retry' : 'error');
            $data['notifications'][]=array('id'=>'EV-'.$r['rowid'],'date'=>substr($r['datec'],0,10),'period'=>substr($r['datec'],0,7),'createdAt'=>str_replace(' ','T',$r['datec']).'-05:00',
                'eventKey'=>substr($r['event_key'],0,8).'…'.substr($r['event_key'],-4),'providerId'=>$r['provider_id'],'saleId'=>$sale ? $sale['id'] : null,
                'environment'=>$sale ? $sale['environment'] : 'unknown','status'=>$status,'statusLabel'=>array('processed'=>'Procesado','retry'=>'En reintento','error'=>'Por revisar')[$status],
                'nextTry'=>$r['next_try'] ? str_replace(' ','T',$r['next_try']).'-05:00' : null,'error'=>$r['error_message'] ? 'Incidencia registrada; revisar en Dolibarr.' : '');
        }
    }
    return $data;
}
function sb_portal_meta_sedes($db,$entity)
{
    if(!sb_portal_table($db,'sbpe_sede'))return array();
    $out=array();
    foreach(sb_portal_rows($db,"SELECT id,nombre,fk_entrepot FROM sbpe_sede WHERE entity=".(int)$entity." ORDER BY id") as $r)
        $out[]=array('id'=>(int)$r['id'],'name'=>preg_replace('/^Sede simulada /','',$r['nombre']),'warehouse'=>(string)(int)$r['fk_entrepot']);
    return $out;
}
function sb_portal_month_bounds($period)
{
    $from=new DateTime($period.'-01');$to=(clone $from)->modify('last day of this month');
    return array($from->format('Y-m-d'),$to->format('Y-m-d'));
}
/**
 * $page: página pedida; $f: filtros GET ya validados (periodo, comparar, fecha, producto, almacen).
 * Alta dirección recibe solo el período elegido y su comparación; Ventas del día, solo la fecha; Kárdex, solo un producto y almacén.
 */
function sb_portal_db_fingerprint($db,$entity)
{
    $p=MAIN_DB_PREFIX;$entity=(int)$entity;
    $f=sb_portal_rows($db,"SELECT COUNT(*) c,COALESCE(MAX(rowid),0) m,COALESCE(MAX(tms),'') t FROM {$p}facture WHERE entity=$entity")[0];
    $s=sb_portal_rows($db,"SELECT COUNT(*) c,COALESCE(MAX(rowid),0) m FROM {$p}stock_mouvement WHERE entity=$entity")[0];
    $pay=sb_portal_rows($db,"SELECT COUNT(*) c,COALESCE(MAX(rowid),0) m FROM {$p}paiement WHERE entity=$entity")[0];
    return $f['c'].':'.$f['m'].':'.$f['t'].'|'.$s['c'].':'.$s['m'].'|'.$pay['c'].':'.$pay['m'];
}
function sb_portal_dataset($db,$entity,$area,$page='',$f=array())
{
    $entity=(int)$entity;if($entity<1)throw new InvalidArgumentException('Entidad inválida.');
    $p=MAIN_DB_PREFIX;
    $today=(new DateTime('now',new DateTimeZone('America/Lima')))->format('Y-m-d');
    // Caché comprimida con invalidación automática por huella de BD (evita recalcular 30,000+ líneas en cada cambio de pestaña)
    $cacheScope=($area==='direccion'&&in_array($page,array('overview','sales','products','profitability','customers'),true))?'direccion_core':($area.':'.$page);
    $cacheFile=null;
    $cacheDir=(defined('DOL_DATA_ROOT')&&DOL_DATA_ROOT)?(rtrim(DOL_DATA_ROOT,'/').'/starbuckskpi/portal_cache'):(sys_get_temp_dir().'/sb_portal_cache');
    try {
        if(!is_dir($cacheDir))@mkdir($cacheDir,0775,true);
        if(is_dir($cacheDir)&&is_writable($cacheDir)){
            $fp=sb_portal_db_fingerprint($db,$entity);
            $cacheKey=md5('v1|'.$entity.'|'.$today.'|'.$cacheScope.'|'.json_encode($f).'|'.$fp);
            $cacheFile=$cacheDir.'/pc_'.$cacheKey.'.dat';
            if(is_file($cacheFile)&&(time()-filemtime($cacheFile))<900){
                $raw=@file_get_contents($cacheFile);
                if($raw!==false){
                    $decoded=@unserialize(function_exists('gzdecode')?@gzdecode($raw):$raw);
                    if(is_array($decoded)&&isset($decoded['meta'],$decoded['payload']))return $decoded;
                }
            }
        }
    } catch(Throwable $e) { $cacheFile=null; }
    $range=sb_portal_rows($db,"SELECT MIN(datef) min_date,MAX(datef) max_date FROM {$p}facture WHERE entity=$entity AND fk_statut IN (1,2) AND type=0")[0];
    $min=$range['min_date'] ? substr($range['min_date'],0,10) : $today;$max=$range['max_date'] ? substr($range['max_date'],0,10) : $today;
    $meta=array('today'=>$today,'lastSaleDate'=>$max,'periods'=>sb_portal_periods($min,max($max,$today)),
        'cutoff'=>$max,'source'=>'Dolibarr · datos académicos','currency'=>'PEN','entity'=>$entity,'sedes'=>sb_portal_meta_sedes($db,$entity),'filter'=>array());
    $all=$page==='';
    if($area==='direccion'){
        $catalog=sb_portal_catalog($db,$entity);
        $period=(!empty($f['periodo']) && in_array($f['periodo'],$meta['periods'],true)) ? $f['periodo'] : substr($max,0,7);
        $compare=($f['comparar']??'')==='anio' ? 'anio' : 'mes';
        $prior=$compare==='anio' ? (substr($period,0,4)-1).substr($period,4) : (new DateTime($period.'-01'))->modify('-1 month')->format('Y-m');
        $usesSales=$all || in_array($page,array('overview','sales','products','profitability','customers'),true);
        $saleData=$usesSales ? sb_portal_sales($db,$entity,$catalog['products'],$all ? null : array(sb_portal_month_bounds($period),sb_portal_month_bounds($prior))) : array('sales'=>array(),'customers'=>array());
        $meta['filter']=array('periodo'=>$period,'comparar'=>$compare,'anterior'=>$prior);
        $payload=array('products'=>array_values($catalog['products']),'sales'=>$saleData['sales'],'customers'=>$saleData['customers'],'categories'=>$catalog['categories']);
    }
    elseif($area==='operaciones'){
        $catalog=sb_portal_catalog($db,$entity);
        $sales=array();
        if(!$all && $page==='cash'){
            $cashDate=(!empty($f['fecha']) && $f['fecha']<=$today) ? $f['fecha'] : sb_portal_cobro_fecha_reciente($db,$entity);
            $f['fecha']=$cashDate ?: $today;
            $meta['filter']['fecha']=$f['fecha'];
        }
        if($all || $page==='sales'){
            $date=(!empty($f['fecha']) && $f['fecha']<=$today) ? $f['fecha'] : $max;
            $sales=sb_portal_sales($db,$entity,$catalog['products'],$all ? null : array(array($date,$date)))['sales'];
            $meta['filter']['fecha']=$date;
        }
        if($page==='ledger'){
            // Producto y almacén del kárdex: los pedidos o el primer movimiento registrado.
            $first=sb_portal_rows($db,"SELECT * FROM (SELECT m.fk_product,m.fk_entrepot FROM {$p}stock_mouvement m JOIN {$p}product pr ON pr.rowid=m.fk_product AND pr.entity=$entity AND pr.fk_product_type=0 JOIN {$p}entrepot e ON e.rowid=m.fk_entrepot AND e.entity=$entity ORDER BY m.datem,m.rowid LIMIT 1) x");
            $product=!empty($f['producto']) && isset($catalog['products'][(string)(int)$f['producto']]) ? (int)$f['producto'] : ($first ? (int)$first[0]['fk_product'] : 0);
            $warehouse=!empty($f['almacen']) ? (int)$f['almacen'] : 0;
            if(!$warehouse && $product){
                $w=sb_portal_rows($db,"SELECT * FROM (SELECT m.fk_entrepot FROM {$p}stock_mouvement m JOIN {$p}entrepot e ON e.rowid=m.fk_entrepot AND e.entity=$entity WHERE m.fk_product=$product ORDER BY m.datem,m.rowid LIMIT 1) x");
                $warehouse=$w ? (int)$w[0]['fk_entrepot'] : 0;
            }
            $f['producto']=$product;$f['almacen']=$warehouse;
            $meta['filter']['producto']=(string)$product;$meta['filter']['almacen']=(string)$warehouse;
        }
        $payload=sb_portal_operaciones($db,$entity,$catalog,$sales,$today,$all ? '' : $page,$f);
    }
    elseif($area==='ti'){
        require_once __DIR__.'/portal-tecnica.php';
        // Con 2025 y los meses del equipo hay más de 50.000 cobros y facturas: se leen solo el mes elegido y el anterior.
        // Primero una lectura mínima (sin filas) para conocer los meses; luego la del intervalo.
        $payload=$all ? sb_portal_tecnica($db,$entity) : sb_portal_tecnica($db,$entity,array('1900-01-01','1900-01-01'));
        if(!$all && $page!=='health'){
            // Solo el mes elegido y el anterior (la página compara con el mes previo); la lista de meses se conserva completa.
            $periods=array_values(array_unique(array_merge($meta['periods'],$payload['periods']??array())));sort($periods);
            $latest=($payload['latestPeriods']??array())[$page]??null;
            $period=(!empty($f['periodo']) && in_array($f['periodo'],$periods,true)) ? $f['periodo'] : ($latest ?: substr($max,0,7));
            $prior=(new DateTime($period.'-01'))->modify('-1 month')->format('Y-m');
            $payload=sb_portal_tecnica($db,$entity,array($prior.'-01',(new DateTime($period.'-01'))->modify('last day of this month')->format('Y-m-d')));
            foreach(array('tickets','payments','audits','notifications','emails') as $k) if(isset($payload[$k]))
                $payload[$k]=array_values(array_filter($payload[$k],fn($r)=>in_array($r['period']??'',array($period,$prior),true)));
            $meta['filter']=array('periodo'=>$period);
        } elseif($page==='health') {
            // Calidad de datos solo usa los controles y los conteos de disponibilidad (ya calculados).
            foreach(array('tickets','payments','audits','notifications','emails') as $k) $payload[$k]=array();
        }
    }
    elseif($area==='anticipar'){
        // Resumen ligero SQL-nativo de los últimos 30 días por sede/almacén activo (<30 ms, evita OOM de datos-academicos.php)
        $endDate=$max ?: $today;
        $startDate=(new DateTime($endDate))->modify('-29 days')->format('Y-m-d');
        $cohort=sb_portal_table($db,'sbpe_venta') && sb_portal_table($db,'sbpe_sede');
        $join=$cohort ? ' LEFT JOIN sbpe_venta v ON v.fk_facture=f.rowid LEFT JOIN sbpe_sede s ON s.id=v.sede_id AND s.entity=f.entity' : '';
        $whExpr=$cohort ? 'COALESCE(d.fk_warehouse,s.fk_entrepot,0)' : 'COALESCE(d.fk_warehouse,0)';
        $whRows=sb_portal_rows($db,"SELECT rowid,ref,lieu FROM {$p}entrepot WHERE entity=$entity AND statut=1 ORDER BY rowid");
        $whNames=array('0'=>'Sin almacén asignado');
        foreach($whRows as $wr){$whNames[(string)$wr['rowid']]=$wr['lieu'] ?: $wr['ref'];}
        $agg=sb_portal_rows($db,"SELECT $whExpr AS wh_id, COUNT(DISTINCT f.rowid) AS tickets, SUM(d.total_ht) AS sales, SUM(CASE WHEN COALESCE(d.buy_price_ht,0)>0 THEN d.qty*d.buy_price_ht ELSE d.total_ht*0.405 END) AS cost FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid $join WHERE f.entity=$entity AND f.type=0 AND f.fk_statut IN (1,2) AND f.datef>='".$db->escape($startDate)."' AND f.datef<='".$db->escape($endDate)."' GROUP BY $whExpr");
        $totSales=0.0;$totCost=0.0;$totTickets=0;$bySede=array();$sedesList=array();
        foreach($agg as $ar){
            $wid=(string)$ar['wh_id'];$s=round((float)$ar['sales'],2);$c=round((float)$ar['cost'],2);$t=(int)$ar['tickets'];
            $totSales+=$s;$totCost+=$c;$totTickets+=$t;
            $lbl=$whNames[$wid] ?? ('Almacén #'.$wid);
            $bySede[$wid]=array('id'=>$wid,'label'=>$lbl,'sales'=>$s,'cost'=>$c,'tickets'=>$t);
            $sedesList[]=array('id'=>$wid,'label'=>$lbl);
        }
        $payload=array('escenariosBase'=>array(
            'startDate'=>$startDate,'endDate'=>$endDate,'deliveryPct'=>0.06,
            'total'=>array('sales'=>round($totSales,2),'cost'=>round($totCost,2),'tickets'=>$totTickets),
            'bySede'=>$bySede,'sedes'=>$sedesList
        ));
    }
    else throw new InvalidArgumentException('Área inválida.');
    $result=array('meta'=>$meta,'payload'=>$payload);
    if($cacheFile){
        $blob=serialize($result);
        if(function_exists('gzencode'))$blob=gzencode($blob,1);
        @file_put_contents($cacheFile,$blob,LOCK_EX);
    }
    return $result;
}
