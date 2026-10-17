<?php
require '../../main.inc.php';
require_once __DIR__.'/lib/storefront.lib.php';
if(!$user->admin)accessforbidden();
$action=GETPOST('action','aZ09');
if($action==='initialize' && $_SERVER['REQUEST_METHOD']==='POST') {
    mpl_schema($db);mp_web_schema($db);mp_valid_warehouse($db,1);
    if(!getDolGlobalString('DEMOMP_WEB_API_KEY'))dolibarr_set_const($db,'DEMOMP_WEB_API_KEY',dol_encode(bin2hex(random_bytes(32))),'chaine',0,'',1);
    dolibarr_set_const($db,'DEMOMP_WEB_ACTOR_ID',(string)$user->id,'chaine',0,'',1);
    dolibarr_set_const($db,'DEMOMP_WEB_WAREHOUSE_ID','1','chaine',0,'',1);
    dolibarr_set_const($db,'DEMOMP_WEB_ENABLED','1','chaine',0,'',1);
    $minimum=200;
    try{$limits=mp_production_yape_limits();if(is_numeric($limits['minimum']))$minimum=(int)round($limits['minimum']*100);}catch(Throwable $e){}
    dolibarr_set_const($db,'DEMOMP_WEB_MIN_CENTS',(string)$minimum,'chaine',0,'',1);
    // New website references start with zero stock. Existing ERP prices are preserved.
    $seed=json_decode(file_get_contents(__DIR__.'/web-products.json'),true);
    foreach($seed as $item){$p=new Product($db);if($p->fetch(0,$item['ref'])>0)continue;
        $p->ref=$item['ref'];$p->label=$item['label'];$p->description='Catálogo de la tienda web académica Starbucks.';$p->type=0;$p->status=1;$p->status_buy=1;$p->tva_tx=18;$p->price_base_type='TTC';$p->price=$item['price']/1.18;$p->price_ttc=$item['price'];
        if($p->create($user)<=0)throw new RuntimeException('Producto: '.$p->error);
    }
    header('Location: storefront-setup.php?saved=1');exit;
}
if($action==='download_env') {
    if(!getDolGlobalString('DEMOMP_WEB_API_KEY'))accessforbidden();
    header('Content-Type: text/plain');header('Cache-Control: no-store');header('Content-Disposition: attachment; filename="starbucks.env.local"');
    echo "DOLIBARR_BRIDGE_URL=http://127.0.0.1".DOL_URL_ROOT."/custom/demomercadopago/storefront.php\nDOLIBARR_BRIDGE_KEY=".dol_decode(getDolGlobalString('DEMOMP_WEB_API_KEY'))."\n";exit;
}
llxHeader('','Tienda Starbucks · integración');
print '<main style="max-width:850px;margin:35px auto"><h1>Tienda Starbucks · integración de compras</h1><p>Utiliza las credenciales de producción Mercado Pago ya guardadas. Los pedidos web reservan stock durante 15 minutos; un pago pendiente conserva la reserva hasta conciliarse. La salida de almacén y la factura se generan una sola vez tras la aprobación verificada.</p>';
if(GETPOST('saved','int'))print '<p class="ok">Puente habilitado y catálogo preparado. Los productos nuevos tienen stock cero.</p>';
print '<p>Almacén: ALM-PIL-LIM. Operador responsable: '.mp_h($user->login).'. Las cuentas de clientes del prototipo identifican al comprador; no acreditan identidad ni acceso de administrador.</p><form method="POST"><input type="hidden" name="token" value="'.newToken().'"><input type="hidden" name="action" value="initialize"><button class="button">Preparar conexión y referencias del catálogo</button></form>';
if(getDolGlobalString('DEMOMP_WEB_API_KEY'))print '<p><a class="button" href="?action=download_env&amp;token='.newToken().'">Descargar configuración privada del servidor web</a></p><p>Guarde el archivo como .env.local junto a package.json. No lo suba a GitHub.</p>';
print '</main>';llxFooter();$db->close();
