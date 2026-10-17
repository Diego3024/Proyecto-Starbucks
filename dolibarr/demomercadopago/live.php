<?php
require '../../main.inc.php';
require_once __DIR__.'/lib/live.lib.php';
require_once __DIR__.'/lib/mail.lib.php';
if(!$user->admin) accessforbidden();
mpl_schema($db);$error='';$notice='';$newToken='';$id=GETPOSTINT('sale');$action=GETPOST('action','aZ09');
$storedLink=null;
if(($_SERVER['REQUEST_METHOD']??'')==='POST') {
 try {
  if($action==='enable_live') {
    mp_validate_live_public_base_url(getDolGlobalString('DEMOMP_LIVE_BASE_URL'));
    $account=mp_production_account(dol_decode(getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN')));
    if((string)$account['id']!==getDolGlobalString('DEMOMP_LIVE_SELLER_ID')||!getDolGlobalString('DEMOMP_LIVE_WEBHOOK_SECRET')) throw new RuntimeException('Verifique la cuenta y configure el webhook.');
    foreach(['DEMOMP_LIVE_LIMIT_CENTS'=>'2000','DEMOMP_LIVE_ENABLED'=>'1'] as $key=>$value) if(dolibarr_set_const($db,$key,$value,'chaine',0,'',$conf->entity)<0) throw new RuntimeException('No se guardó la configuración.');
    header('Location: '.dol_buildpath('/demomercadopago/live.php',1));exit;
  } elseif($action==='create_live') {
    mpl_ready();$db->begin();
    try {
      $id=mp_create_sale($db,$user,GETPOSTINT('product'),GETPOSTINT('warehouse'),GETPOSTINT('customer'),GETPOSTINT('qty'));
      $sale=mp_sale($db,$id);
      if($sale->amount_cents>getDolGlobalInt('DEMOMP_LIVE_LIMIT_CENTS')) throw new RuntimeException('La prueba real tiene un límite de S/ 20 por pedido.');
      $cap=mp_issue_checkout_token(time());$newToken=$cap['token'];
      mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET environment='production',actor_id=".(int)$user->id.",checkout_hash='".$cap['hash']."',checkout_expires=".(int)$cap['expires_at']." WHERE rowid=".(int)$id);
      if($db->commit()!==1) throw new RuntimeException('No se pudo guardar el pedido.');
      $_SESSION['DEMOMP_CHECKOUT_LINKS'][$id]=$cap;
      header('Location: '.dol_buildpath('/demomercadopago/live.php',1).'?sale='.(int)$id);exit;
    } catch(Throwable $e){$db->rollback();throw $e;}
  } elseif($action==='yape_limits') {
    $limits=mp_production_yape_limits();
    $notice='Límites consultados a la API: Yape '. $limits['status']. ' · mínimo S/ '.($limits['minimum']===null?'no informado':number_format((float)$limits['minimum'],2)).' · máximo S/ '.($limits['maximum']===null?'no informado':number_format((float)$limits['maximum'],2)).'. No se realizó ningún cobro.';
  } elseif($action==='verify_order') {
    $sale=mp_sale($db,$id);
    if(!$sale||$sale->environment!=='production') throw new RuntimeException('Pedido no disponible.');
    mpl_precharge($db,$sale);
    $notice='Comprobación previa correcta: cuenta, pedido, importe y stock verificados. No se realizó ningún cobro.';
  } elseif($action==='refresh_receipt') {
    $sale=mp_sale($db,$id);
    if(!$sale||$sale->environment!=='production'||$sale->status!=='paid') throw new RuntimeException('Solo se puede actualizar un comprobante pagado.');
    $lock=mp_lock($db,$sale);
    try {
      $f=$dolibarr_main_data_root.'/demomercadopago/'.basename($sale->receipt_file);
      $tmp=$f.'.tmp';mp_make_pdf($sale,$tmp);
      if(!rename($tmp,$f))throw new RuntimeException('No se pudo guardar el PDF.');
    } finally {mp_unlock($db,$lock);}
    $notice='Comprobante actualizado. No se modificó el pago ni el stock.';
  } elseif($action==='register_receipt_email') {
    $sale=mp_sale($db,$id);$email=trim(GETPOST('receipt_email','alphanohtml'));
    if(!$sale||$sale->environment!=='production'||$sale->status!=='paid'||$sale->buyer_email||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254)throw new RuntimeException('Ingrese el correo del comprador para el comprobante anterior.');
    mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET buyer_email='".$db->escape($email)."',mail_status='pending',mail_attempts=0 WHERE rowid=".(int)$id." AND buyer_email IS NULL");
    $notice='Correo registrado. El comprobante se enviará cuando el correo saliente esté configurado.';
  } elseif($action==='retry_email') {
    $sale=mp_sale($db,$id);
    if(!$sale||$sale->status!=='paid'||$sale->environment!=='production'||$sale->mail_status!=='failed')throw new RuntimeException('Este envío no necesita reintento.');
    mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET mail_status='pending',mail_attempts=0,mail_next_try=NULL WHERE rowid=".(int)$id);
    $notice='Envío pendiente de reintento automático.';
  } elseif($action==='pdf') {
    $sale=mp_sale($db,$id);
    if(!$sale||$sale->environment!=='production'||$sale->status!=='paid') accessforbidden();
    $f=$dolibarr_main_data_root.'/demomercadopago/'.basename($sale->receipt_file);
    if(!is_file($f)) throw new RuntimeException('PDF no disponible.');
    header('Content-Type: application/pdf');header('Content-Disposition: inline; filename="'.basename($f).'"');readfile($f);exit;
  } elseif($action==='renew_link') {
    $sale=mp_sale($db,$id);
    if(!$sale||$sale->environment!=='production'||($sale->attempt_key&&$sale->status!=='rejected')) throw new RuntimeException('No se puede renovar un enlace con un pago en curso.');
    $cap=mp_issue_checkout_token(time());$newToken=$cap['token'];
    mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET checkout_hash='".$cap['hash']."',checkout_expires=".(int)$cap['expires_at']." WHERE rowid=".(int)$id);
    $_SESSION['DEMOMP_CHECKOUT_LINKS'][$id]=$cap;header('Location: '.dol_buildpath('/demomercadopago/live.php',1).'?sale='.(int)$id);exit;
  }
 } catch(Throwable $e){$error=$e->getMessage();}
}
function mlf($action,$id=0){print '<form method="post"><input type="hidden" name="token" value="'.mp_h(currentToken()).'"><input type="hidden" name="action" value="'.$action.'"><input type="hidden" name="sale" value="'.(int)$id.'">';}
llxHeader('','Caja Yape · Cobros reales');
print '<style>.live-box{max-width:900px;margin:24px auto}.live-card{padding:24px;border:1px solid #ccd8cf;border-radius:10px;margin:16px 0;background:white}.live-card label{display:block;margin:12px 0 5px}.live-card input,.live-card select{width:100%;padding:10px;box-sizing:border-box}.live-card button,.live-card a.button{background:#176c47;color:white;border:0;padding:12px;display:inline-block;margin-top:14px;border-radius:6px}.live-error{padding:16px;background:#fbe4e4}</style><div class="live-box"><h1>Caja Yape · Cobros reales</h1><p><a href="'.dol_buildpath('/demomercadopago/production.php',1).'">Configuración de producción</a></p><p>Dinero real · Importe fijado por el pedido · Límite S/ 20 por operación · Comprobante PDF interno académico.</p>';
mlf('yape_limits',$id);print '<button>Consultar límites de Yape sin cobrar</button></form>';
if($notice) print '<p>'.mp_h($notice).'</p>';
if($error) print '<p class="live-error">'.mp_h($error).'</p>';
if(getDolGlobalInt('DEMOMP_LIVE_ENABLED')!==1) {print '<div class="live-card"><h2>Preparar prueba real</h2><p>Verifica la cuenta receptora y habilita el checkout. Esto no realiza ningún cobro.</p>';mlf('enable_live');print '<button>Verificar cuenta y habilitar prueba real</button></form></div>';}
else {
 $heartbeat=getDolGlobalInt('DEMOMP_LIVE_WORKER_HEARTBEAT');print '<p>Conciliación automática: '.($heartbeat&&time()-$heartbeat<180?'activa':'pendiente de comprobar').'.</p>';
 if($id&&($sale=mp_sale($db,$id))&&$sale->environment==='production') {
  $storedLink=$_SESSION['DEMOMP_CHECKOUT_LINKS'][$id]??null;
  if($storedLink&&isset($storedLink['token'],$storedLink['expires_at'])&&mp_verify_checkout_token((string)$storedLink['token'],(string)$sale->checkout_hash,(int)$sale->checkout_expires,time())) $newToken=(string)$storedLink['token'];
  else {unset($_SESSION['DEMOMP_CHECKOUT_LINKS'][$id]);$newToken='';}
  print '<div class="live-card"><h2>Pedido '.mp_h($sale->order_ref).'</h2><p>'.mp_h($sale->product_label).' · Cantidad '.mp_h($sale->qty).' · <strong>S/ '.number_format($sale->amount_cents/100,2).'</strong></p><p>Estado: '.mp_h($sale->status).' · Mercado Pago: '.mp_h($sale->provider_status).'</p><p>Stock actual: '.mp_h(mp_stock($db,$sale->fk_product,$sale->fk_entrepot)).'</p>';
  if($sale->error_message)print '<p class="live-error">'.mp_h($sale->error_message).'</p>';
  if($sale->status==='paid'){print '<p>Pago verificado · stock '.mp_h($sale->stock_before).' → '.mp_h($sale->stock_after).' · PDF generado.</p>';mlf('pdf',$id);print '<button formtarget="_blank">Abrir comprobante PDF</button></form>';mlf('refresh_receipt',$id);print '<button>Actualizar diseño del comprobante</button></form><h3>Envío del comprobante por correo</h3><p>'.mp_h(mp_mail_status($sale)).'</p>';
    if($sale->buyer_email)print '<p>Destinatario: '.mp_h($sale->buyer_email).'</p>';
    else {mlf('register_receipt_email',$id);print '<p>Este pago se realizó antes de activar el registro del correo. Indique su destinatario una vez.</p><label for="receipt_email">Correo del comprador</label><input id="receipt_email" name="receipt_email" type="email" required maxlength="254"><button>Guardar destinatario del comprobante</button></form>';}
    if($sale->mail_status==='failed'){mlf('retry_email',$id);print '<button>Reintentar envío del comprobante</button></form>';}
    print '<p><a href="'.DOL_URL_ROOT.'/admin/mails.php">Configurar correo saliente</a></p>';}
  elseif($newToken) {
    $url=mp_live_checkout_url(getDolGlobalString('DEMOMP_LIVE_BASE_URL'), DOL_URL_ROOT, $newToken);
    require_once DOL_DOCUMENT_ROOT.'/includes/tecnickcom/tcpdf/tcpdf_barcodes_2d.php';
    $qr=new TCPDF2DBarcode($url,'QRCODE,M');
    print '<h3>Escanea con la cámara del celular</h3><p>Abre el checkout con el monto fijado. Allí se utiliza el celular y el código de compras generado en Yape. Vigencia del enlace: 15 minutos.</p><img width="240" height="240" alt="QR del checkout" src="data:image/svg+xml;base64,'.base64_encode($qr->getBarcodeSVGcode(5,5,'black')).'"><p><a class="button" href="'.mp_h($url).'" target="_blank" rel="noreferrer">Abrir checkout Yape</a></p>';
  } elseif(!$sale->attempt_key||$sale->status==='rejected') {mlf('renew_link',$id);print '<button>Generar enlace de pago y QR</button></form>';}
  else print '<p>La conciliación continúa en segundo plano. No vuelva a pagar mientras el intento esté pendiente.</p>';
  if(!$sale->attempt_key){mlf('verify_order',$id);print '<button>Comprobar pedido sin cobrar</button></form>';}
  print '</div>';
 }
 print '<div class="live-card"><h2>Nuevo pedido real</h2>';mlf('create_live');
 foreach(['product'=>['Producto','SELECT rowid,CONCAT(ref,\' · \',label) label FROM '.MAIN_DB_PREFIX.'product WHERE entity='.(int)$conf->entity.' AND fk_product_type=0 AND tosell=1 AND tobatch=0'],'warehouse'=>['Almacén','SELECT rowid,ref label FROM '.MAIN_DB_PREFIX.'entrepot WHERE entity='.(int)$conf->entity.' AND statut=1'],'customer'=>['Cliente','SELECT rowid,nom label FROM '.MAIN_DB_PREFIX.'societe WHERE entity='.(int)$conf->entity.' AND client IN (1,3)']] as $name=>$data) {
  print '<label>'.mp_h($data[0]).'</label><select name="'.$name.'">';$r=mp_query($db,$data[1]);while($row=$db->fetch_object($r))print '<option value="'.(int)$row->rowid.'">'.mp_h(html_entity_decode($row->label,ENT_QUOTES|ENT_HTML5,'UTF-8')).'</option>';print '</select>';
 }
 print '<label>Cantidad</label><input name="qty" type="number" min="1" max="10" value="1"><button>Crear pedido y mostrar QR</button></form></div>';
}
print '<div class="live-card"><h2>Historial de cobros reales</h2>';
$r=mp_query($db,'SELECT s.rowid,s.status,s.amount_cents,c.ref FROM '.MAIN_DB_PREFIX.'demomercadopago_sale s JOIN '.MAIN_DB_PREFIX.'commande c ON c.rowid=s.fk_commande WHERE s.entity='.(int)$conf->entity." AND s.environment='production' ORDER BY s.rowid DESC LIMIT 20");
while($row=$db->fetch_object($r))print '<p><a href="?sale='.(int)$row->rowid.'">'.mp_h($row->ref).'</a> · S/ '.number_format($row->amount_cents/100,2).' · '.mp_h($row->status).'</p>';
print '</div></div>';llxFooter();$db->close();
