<?php
// Authenticated local academic checkout. No public webhook is exposed.
// Keep the current token stable only for repeated status polling. Normal page
// loads, including Dolibarr's login form, must rotate/generate a CSRF token.
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['action']) && $_POST['action'] === 'status') {
 define('NOTOKENRENEWAL',1);
}
require '../../main.inc.php';
require_once __DIR__.'/lib/payment.lib.php';
if (!$user->admin&&!$user->hasRight('demomercadopago','use')) accessforbidden();
$action=GETPOST('action','aZ09');$id=GETPOSTINT('sale');$error='';$message='';
$base=dol_buildpath('/demomercadopago/index.php',1);
function mp_redirect($id=0) {header('Location: '.dol_buildpath('/demomercadopago/index.php',1).($id?'?sale='.(int)$id:''));exit;}
if ($action==='pdf') {
 $s=mp_sale($db,$id); if (!$s||$s->status!=='paid'||!$s->receipt_file) accessforbidden();
 $f=$dolibarr_main_data_root.'/demomercadopago/'.basename($s->receipt_file);
 if (!is_file($f)) {http_response_code(404);exit('PDF no encontrado');}
 header('Content-Type: application/pdf');header('Content-Disposition: inline; filename="'.basename($f).'"');readfile($f);exit;
}
if ($_SERVER['REQUEST_METHOD']==='POST') {
 try {
  if ($action==='status') {
   $s=mp_sale($db,$id);if (!$s) throw new RuntimeException('Pedido no encontrado.');
   $lk=mp_lock($db,$s);try {mp_refresh($db,$user,mp_sale($db,$id));}finally{mp_unlock($db,$lk);}
   $s=mp_sale($db,$id);header('Content-Type: application/json');echo json_encode(['ok'=>true,'status'=>$s->status,'provider_status'=>$s->provider_status,'error'=>$s->error_message]);exit;
  } elseif ($action==='save_config') {
   if (!$user->admin) accessforbidden();
   $pub=trim(GETPOST('public_key','alphanohtml'));$access=trim(GETPOST('access_token','alphanohtml'));$email=trim(GETPOST('payer_email','alphanohtml'));
   if ($pub&&!mp_valid_public_key($pub)) throw new RuntimeException('Formato de Public Key no válido. Copie la Public Key de Pruebas de esta aplicación; según el formato de Mercado Pago puede iniciar con TEST- o APP_USR-.');
   if ($access&&!mp_valid_access_token($access)) throw new RuntimeException('Use el Access Token de Pruebas de Checkout API vía Orders.');
   if (!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Ingrese un correo de comprador de prueba válido.');
   if ($pub) dolibarr_set_const($db,'DEMOMP_PUBLIC_KEY',$pub,'chaine',0,'',$conf->entity);
   if ($access) dolibarr_set_const($db,'DEMOMP_ACCESS_TOKEN',dol_encode($access),'chaine',0,'',$conf->entity);
   dolibarr_set_const($db,'DEMOMP_PAYER_EMAIL',$email,'chaine',0,'',$conf->entity);mp_redirect();
  } elseif ($action==='create_sale') {
   $id=mp_create_sale($db,$user,GETPOSTINT('product'),GETPOSTINT('warehouse'),GETPOSTINT('customer'),GETPOSTINT('qty'));mp_redirect($id);
  } elseif ($action==='charge') {
   $s=mp_sale($db,$id);if (!$s) throw new RuntimeException('Pedido no encontrado.');
   mp_charge($db,$user,$s,trim(GETPOST('mp_token','alphanohtml')),trim(GETPOST('payer_phone','alphanohtml')));mp_redirect($id);
  } elseif ($action==='simulate_payment') {
   if (!$user->admin) accessforbidden();$s=mp_sale($db,$id);
   if (!$s||($s->environment??'test')!=='test'||$s->attempt_key||$s->provider_id) throw new RuntimeException('No se puede simular un pedido con un intento en Mercado Pago.');
   mp_complete_sale($db,$user,$id,'SIM-MP-'.(int)$conf->entity.'-'.(int)$id);mp_redirect($id);
  } elseif ($action==='regenerate_pdf') {
   if (!$user->admin) accessforbidden();$s=mp_sale($db,$id);
   if (!$s||$s->status!=='paid') throw new RuntimeException('El pedido todavía no está pagado.');
   mp_make_pdf($s,$dolibarr_main_data_root.'/demomercadopago/'.basename($s->receipt_file));mp_redirect($id);
  }
 } catch (Throwable $e) {
  if ($action==='status') {header('Content-Type: application/json');echo json_encode(['ok'=>false,'error'=>$e->getMessage()]);exit;}
  $error=$e->getMessage();
 }
}
$sale=$id?mp_sale($db,$id):null;if($sale&&($sale->environment??'test')==='production'){header('Location: '.dol_buildpath('/demomercadopago/live.php',1).'?sale='.(int)$id);exit;}$public=getDolGlobalString('DEMOMP_PUBLIC_KEY');
$configured=(bool)(mp_valid_public_key($public)&&mp_valid_access_token(mp_access_token()));
function mp_form($action,$id=0) {print '<form method="post"><input type="hidden" name="token" value="'.mp_h(currentToken()).'"><input type="hidden" name="action" value="'.mp_h($action).'"><input type="hidden" name="sale" value="'.(int)$id.'">';}
llxHeader('','Caja Mercado Pago');
print '<style>.mp-wrap{max-width:1100px;margin:20px auto}.mp-hero{background:#15472f;color:white;padding:24px;border-radius:12px}.mp-hero h1{margin:0 0 8px}.mp-card{background:white;border:1px solid #d9e3dd;padding:20px;border-radius:10px;margin:16px 0}.mp-card h2{margin-top:0}.mp-card label{display:block;margin:12px 0 4px}.mp-card input,.mp-card select{padding:9px;width:100%;box-sizing:border-box}.mp-card button,.mp-btn{background:#176c47;color:white;border:0;border-radius:6px;padding:10px 16px;display:inline-block;margin:12px 8px 0 0;cursor:pointer;text-decoration:none}.mp-note{background:#fff3d1;padding:13px;margin:16px 0;border-radius:8px}.mp-error{background:#fbe4e4;padding:12px}.mp-ok{background:#ddf5e6;padding:12px}.mp-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.mp-card table{width:100%;border-collapse:collapse}.mp-card td,.mp-card th{text-align:left;padding:9px;border-bottom:1px solid #dde5df}.mp-small{color:#59665e;font-size:13px}@media(max-width:800px){.mp-grid{display:block}}</style>';
print '<div class="mp-wrap"><div class="mp-hero"><h1>Caja Mercado Pago</h1><div>Yape de prueba · pedido · factura interna · pago · inventario · boleta PDF</div></div>';
// Origen según el entorno registrado: nunca rotular un cobro real como prueba ni una simulación como pago.
function mp_origen_venta($v): string {
  if (strpos((string)$v->charge_id,'SIM-')===0) return 'Simulación local (sin cobro)';
  if (!$v->provider_id) return 'Sin pago';
  return ($v->environment??'')==='production' ? 'Mercado Pago · producción (cobro real)' : 'Mercado Pago TEST (sin dinero)';
}
print '<div class="mp-note">Entorno académico. Los pagos TEST y las simulaciones no mueven dinero; los pedidos con origen «producción (cobro real)» sí son cobros reales con Yape. La boleta PDF no tiene validez tributaria. WhatsApp está pendiente de configuración.</div>';
if ($error) print '<p class="mp-error">'.mp_h($error).'</p>';
print '<p><strong>Conexión:</strong> '.($configured?'Credenciales TEST guardadas; falta validar con una operación.':'Pendiente de Public Key y Access Token de pruebas.').'</p>';
if ($sale) {
 print '<div class="mp-card"><h2>Pedido '.mp_h($sale->order_ref).'</h2><p>'.mp_h(html_entity_decode($sale->customer_name,ENT_QUOTES|ENT_HTML5,'UTF-8')).' · '.mp_h($sale->product_label).' · Cantidad '.mp_h($sale->qty).' · <strong>S/ '.number_format($sale->amount_cents/100,2).'</strong></p>';
 $states=['pending'=>'Pendiente de pago','rejected'=>'Pago rechazado','sync_failed'=>'Pago aprobado con sincronización pendiente','paid'=>'Pagado y sincronizado'];
 print '<p><strong>Estado:</strong> '.mp_h($states[$sale->status]??$sale->status).'</p><p><strong>Stock actual:</strong> '.mp_h(mp_stock($db,$sale->fk_product,$sale->fk_entrepot)).' · '.mp_h($sale->warehouse_ref).'</p>';
 print '<p><a href="'.DOL_URL_ROOT.'/commande/card.php?id='.(int)$sale->fk_commande.'">Abrir pedido Dolibarr</a></p>';
 if ($sale->status==='paid') {
  print '<p class="mp-ok">Pedido cerrado y facturado · factura interna pagada · stock '.mp_h($sale->stock_before).' → '.mp_h($sale->stock_after).' · PDF generado</p>';
  print '<p><strong>Origen:</strong> '.mp_h(mp_origen_venta($sale)).($sale->provider_id?', verificado por el servidor.':'.').'</p>';
  // Dolibarr's CSRF protection rejects GET requests with an action parameter.
  // Submit the read-only PDF action as POST with the current token instead.
  mp_form('pdf',$id);print '<button class="mp-btn" formtarget="_blank">Abrir boleta PDF</button></form><a class="mp-btn" href="'.DOL_URL_ROOT.'/compta/facture/card.php?facid='.(int)$sale->fk_facture.'">Ver factura pagada</a>';
  if ($user->admin) {mp_form('regenerate_pdf',$id);print '<button>Regenerar PDF sin descontar stock</button></form>';}
 } else {
  if ($sale->error_message) print '<p class="mp-error">'.mp_h($sale->error_message).'</p>';
  if ($configured&&in_array($sale->status,['pending','rejected'])&&(!$sale->attempt_key||$sale->status==='rejected'||!$sale->provider_id)) {
   print '<h3>Yape de prueba</h3><p class="mp-small">Use exclusivamente el celular y código ficticios de prueba habilitados por Mercado Pago. La tokenización se hace con MercadoPago.js; el servidor crea la order automática.</p>';
   mp_form('charge',$id);print '<input type="hidden" name="mp_token" id="mp-token"><input type="hidden" name="payer_phone" id="payer-phone"><label>Celular ficticio de prueba</label><input id="mp-phone" value="111111111" maxlength="9" inputmode="numeric"><label>Código ficticio de prueba</label><input id="mp-otp" value="123456" maxlength="6" inputmode="numeric"><button type="button" id="mp-pay">Pagar con Yape TEST</button><p id="mp-result" role="status"></p></form>';
   print '<script src="https://sdk.mercadopago.com/js/v2"></script><script>const mpSDK=new MercadoPago('.json_encode($public).',{locale:"es-PE"});document.getElementById("mp-pay").onclick=async function(){this.disabled=true;try{const phone=document.getElementById("mp-phone").value;const otp=document.getElementById("mp-otp").value;if(!/^11111111[1-8]$/.test(phone)||otp!=="123456")throw new Error("Use exclusivamente los datos ficticios de prueba habilitados.");const r=await mpSDK.yape({phoneNumber:phone,otp:otp}).create();if(!r.id)throw new Error("No se obtuvo un token de Yape.");document.getElementById("mp-token").value=r.id;document.getElementById("payer-phone").value=phone;document.getElementById("mp-result").textContent="Enviando pago de prueba a Mercado Pago...";document.getElementById("mp-token").form.submit();}catch(e){document.getElementById("mp-result").textContent=e.message||"Error al tokenizar.";this.disabled=false;}};</script>';
  } elseif (!$configured) print '<p>Guarde las credenciales de pruebas para habilitar Yape. Puede comprobar primero el flujo interno con la simulación local.</p>';
  if ($sale->attempt_key) {
   print '<p id="mp-poll">Consultando el estado automáticamente cada 5 segundos mientras esta página permanezca abierta.</p>';
   print '<script>let busy=false;async function poll(){if(busy)return;busy=true;try{const r=await fetch('.json_encode($base).',{method:"POST",credentials:"same-origin",body:new URLSearchParams({action:"status",sale:'.json_encode((string)$id).',token:'.json_encode(currentToken()).'})});const d=await r.json();if(d.status==="paid"||(d.status==="rejected"&&'.json_encode($sale->status!=='rejected').'))location.reload();else document.getElementById("mp-poll").textContent=d.error||("Estado Mercado Pago: "+d.provider_status);}catch(e){document.getElementById("mp-poll").textContent="No se pudo consultar el estado. Mantenga abierta la página y revise la conexión.";}finally{busy=false;}}setInterval(poll,5000);</script>';
   mp_form('status',$id);print '<button>Consultar o reintentar sincronización</button></form>';
  }
  if ($user->admin&&!$sale->attempt_key&&!$sale->provider_id) {mp_form('simulate_payment',$id);print '<button>Simular aprobación local sin Mercado Pago</button></form>';}
 }
 print '</div>';
}
$products=[];$warehouses=[];$customers=[];
$r=mp_query($db,'SELECT rowid,ref,label,price FROM '.MAIN_DB_PREFIX.'product WHERE entity='.(int)$conf->entity.' AND fk_product_type=0 AND tosell=1 AND tobatch=0 ORDER BY ref');while($v=$db->fetch_object($r))$products[]=$v;
$r=mp_query($db,'SELECT rowid,ref FROM '.MAIN_DB_PREFIX.'entrepot WHERE entity='.(int)$conf->entity.' AND statut=1 ORDER BY ref');while($v=$db->fetch_object($r))$warehouses[]=$v;
$r=mp_query($db,'SELECT rowid,nom FROM '.MAIN_DB_PREFIX.'societe WHERE entity='.(int)$conf->entity.' AND client IN (1,3) ORDER BY nom');while($v=$db->fetch_object($r))$customers[]=$v;
print '<div class="mp-grid"><div class="mp-card"><h2>Nuevo pedido</h2>';mp_form('create_sale');
print '<label>Producto</label><select name="product">';foreach($products as $v)print '<option value="'.$v->rowid.'">'.mp_h($v->ref.' · '.$v->label.' · S/ '.number_format($v->price,2)).'</option>';
print '</select><label>Almacén</label><select name="warehouse">';foreach($warehouses as $v)print '<option value="'.$v->rowid.'">'.mp_h($v->ref).'</option>';
print '</select><label>Cliente</label><select name="customer">';foreach($customers as $v)print '<option value="'.$v->rowid.'">'.mp_h(html_entity_decode($v->nom,ENT_QUOTES|ENT_HTML5,'UTF-8')).'</option>';
print '</select><label>Cantidad</label><input type="number" name="qty" min="1" max="10" value="1"><button>Crear pedido pendiente</button></form><p class="mp-small">Usa los productos, clientes y almacenes de Dolibarr. Antes de crear el pedido, verifique existencias en Productos → Almacenes.</p></div>';
if($user->admin){
 print '<p><a class="mp-btn" href="'.dol_buildpath('/demomercadopago/live.php',1).'">Caja Yape · Cobros reales</a></p>';
 print '<p><a class="mp-btn" href="'.dol_buildpath('/demomercadopago/production.php',1).'">Configurar credenciales de producción</a></p>';
 print '<div class="mp-card"><h2>Credenciales Mercado Pago · Pruebas</h2><p class="mp-small">En Mercado Pago Developers, copie Public Key y Access Token desde la sección Pruebas de esta aplicación Checkout API vía Orders. Péguelas aquí directamente; no las envíe por chat. El Access Token se guarda en el servidor y no se muestra después.</p>';mp_form('save_config');
 print '<label>Public Key de Pruebas</label><input name="public_key" value="'.mp_h($public).'" placeholder="TEST-... o APP_USR-..."><label>Access Token de Pruebas'.(mp_access_token()?' guardado; deje vacío para conservar':'').'</label><input type="password" name="access_token" autocomplete="new-password" placeholder="APP_USR-..."><label>Correo del comprador de prueba</label><input name="payer_email" type="email" value="'.mp_h(getDolGlobalString('DEMOMP_PAYER_EMAIL','test_user_pe@testuser.com')).'"><button>Guardar credenciales de prueba</button></form></div>';
}
print '</div><div class="mp-card"><h2>Historial de pedidos</h2><table><tr><th>Pedido</th><th>Total</th><th>Estado</th><th>Origen</th></tr>';
$r=mp_query($db,'SELECT s.*,c.ref order_ref FROM '.MAIN_DB_PREFIX.'demomercadopago_sale s JOIN '.MAIN_DB_PREFIX.'commande c ON c.rowid=s.fk_commande WHERE s.entity='.(int)$conf->entity.' ORDER BY s.rowid DESC LIMIT 20');
while($v=$db->fetch_object($r))print '<tr><td><a href="'.mp_h($base.'?sale='.$v->rowid).'">'.mp_h($v->order_ref).'</a></td><td>S/ '.number_format($v->amount_cents/100,2).'</td><td>'.mp_h($v->status).'</td><td>'.mp_h(mp_origen_venta($v)).'</td></tr>';
print '</table></div></div>';llxFooter();$db->close();
