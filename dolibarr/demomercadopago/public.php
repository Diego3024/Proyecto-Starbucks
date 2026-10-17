<?php
define('DOLENTITY',1);
require '../../master.inc.php';
require_once __DIR__.'/lib/live.lib.php';
header('Cache-Control: no-store');header('Referrer-Policy: no-referrer');
function mlp_json($code,$data){http_response_code($code);header('Content-Type: application/json');echo json_encode($data);exit;}
$cap=$_GET['checkout']??'';
if(!is_string($cap)||!preg_match('/^[a-f0-9]{64}$/',$cap)) mlp_json(404,['error'=>'link_not_available']);
$r=mp_query($db,"SELECT rowid FROM ".MAIN_DB_PREFIX."demomercadopago_sale WHERE entity=1 AND environment='production' AND checkout_hash='".hash('sha256',$cap)."' LIMIT 1");
$row=$db->fetch_object($r);$sale=$row?mp_sale($db,$row->rowid):null;
if(!$sale||!mp_verify_checkout_token($cap,(string)$sale->checkout_hash,(int)$sale->checkout_expires,time())) mlp_json(410,['error'=>'link_expired_or_not_available']);
if(($_SERVER['REQUEST_METHOD']??'')==='POST') {
    if(($_SERVER['HTTP_ORIGIN']??'')!==rtrim(getDolGlobalString('DEMOMP_LIVE_BASE_URL'),'/')) mlp_json(403,['error'=>'invalid_origin']);
    if((int)($_SERVER['CONTENT_LENGTH']??0)>4096) mlp_json(413,['error'=>'payload_too_large']);
    try {
        mpl_charge($db,$sale,(string)($_POST['mp_token']??''),(string)($_POST['phone']??''),(string)($_POST['email']??''));
        $sale=mp_sale($db,$sale->rowid);
        mlp_json(200,['status'=>$sale->status,'provider_id'=>$sale->provider_id,'message'=>$sale->status==='paid'?'Pago aprobado; comprobante generado.':'El resultado se está verificando. No vuelva a pagar.']);
    } catch(Throwable $e) {
        {
            $diagnostic=preg_replace('/APP_USR-[A-Za-z0-9_-]+/','[credencial omitida]',$e->getMessage());
            mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET error_message='".$db->escape(substr($diagnostic,0,250))."' WHERE rowid=".(int)$sale->rowid);
        }
        // A failed local response is not evidence that a charge failed.
        $sale=mp_sale($db,$sale->rowid);
        mlp_json(409,['status'=>$sale->status,'message'=>$sale->status==='rejected'?'Mercado Pago rechazó la solicitud. El operador puede ver el motivo en la caja antes de reintentar.':($sale->attempt_key?'Se está conciliando el intento. No vuelva a pagar.':($e->getMessage()==='Verifique celular, correo y token de Yape.'?'Revisa que el correo esté completo (por ejemplo, nombre@gmail.com) y que el celular tenga 9 dígitos.':'No se pudo iniciar el cobro. Consulte al operador de la caja.')),'retry_safe'=>!$sale->attempt_key]);
    }
}
if(($_SERVER['REQUEST_METHOD']??'')!=='GET') mlp_json(405,['error'=>'method_not_allowed']);
$view=$_GET['view']??'';
if($view==='state') mlp_json(200,['status'=>$sale->status,'provider_id'=>$sale->provider_id,'pdf_ready'=>$sale->status==='paid'&&is_file($dolibarr_main_data_root.'/demomercadopago/'.basename((string)$sale->receipt_file))]);
if($view==='pdf') {
    if($sale->status!=='paid') mlp_json(409,['error'=>'payment_not_verified']);
    $file=$dolibarr_main_data_root.'/demomercadopago/'.basename((string)$sale->receipt_file);
    if(!is_file($file)) mlp_json(404,['error'=>'pdf_not_available']);
    header('Content-Type: application/pdf');header('Content-Disposition: inline; filename="'.basename($file).'"');readfile($file);exit;
}
$amount=number_format($sale->amount_cents/100,2,'.','');
$allowPay=getDolGlobalInt('DEMOMP_LIVE_ENABLED')===1&&(!$sale->attempt_key||$sale->status==='rejected')&&$sale->status!=='paid';
header('Content-Type: text/html; charset=utf-8');
print '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pedido · Pago con Yape</title><style>body{font-family:Arial,sans-serif;background:#f2f6f3;color:#163d2c;margin:0;padding:24px}main{max-width:480px;margin:auto;background:white;padding:24px;border-radius:16px}label{display:block;margin:18px 0 6px}input{width:100%;box-sizing:border-box;padding:12px;font-size:16px}button,a.pdf{display:block;background:#176c47;color:white;padding:14px;border:0;border-radius:6px;margin:22px 0;text-align:center;font-size:17px;text-decoration:none}button:disabled{opacity:.6}small{line-height:1.5}[hidden]{display:none!important}h2{font-size:30px}#result{line-height:1.5}</style><main><h1>Pagar con Yape</h1><p>Pedido '.mp_h($sale->order_ref).'</p><p>'.mp_h($sale->product_label).' · Cantidad '.mp_h($sale->qty).'</p><h2>S/ '.$amount.'</h2><p>El importe corresponde al total del pedido y se confirma en el servidor.</p>';
if($allowPay)print '<form id="pay"><label for="email">Correo para recibir el comprobante</label><input id="email" type="email" required autocomplete="email"><p>Usaremos este correo para enviarte el comprobante PDF cuando se confirme el pago.</p><label for="phone">Celular asociado a Yape</label><input id="phone" inputmode="numeric" pattern="9[0-9]{8}" maxlength="9" required autocomplete="tel-national"><label for="otp">Código de compras por internet de Yape</label><input id="otp" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"><p>Genera el código en tu aplicación Yape. Se envía a Mercado Pago para autorizar este pago.</p><button id="submit">Pagar S/ '.$amount.' con Yape</button></form>';
print '<p id="result" role="status">'.($sale->status==='paid'?'Pago aprobado.':($sale->status==='rejected'?'Solicitud rechazada. Puede reintentar con un nuevo código de Yape.':($sale->attempt_key?'Verificando pago. No vuelva a pagar.':''))).'</p><a id="pdf" class="pdf" href="?checkout='.rawurlencode($cap).'&amp;view=pdf"'.($sale->status==='paid'?'':' hidden').'>Abrir comprobante PDF</a><small>Proyecto académico. El pago mueve dinero real a la cuenta receptora de Mercado Pago. El comprobante es interno y no tiene validez tributaria.</small></main>';
print '<script src="https://sdk.mercadopago.com/js/v2"></script><script>const result=document.getElementById("result"),form=document.getElementById("pay"),checkoutEndpoint=location.pathname+location.search,stateEndpoint=new URL(location.href);stateEndpoint.searchParams.set("view","state");let pending='.json_encode((bool)$sale->attempt_key&&$sale->status!=='rejected').';if(form){let sdk=null;try{sdk=new MercadoPago('.json_encode(getDolGlobalString('DEMOMP_LIVE_PUBLIC_KEY')).',{locale:"es-PE"});document.body.setAttribute("data-yape-sdk","ready");}catch(e){document.body.setAttribute("data-yape-sdk","unavailable");result.textContent="No se pudo cargar Mercado Pago. Recarga la página y revisa tu conexión.";document.getElementById("submit").disabled=true;}form.onsubmit=async e=>{e.preventDefault();const button=document.getElementById("submit");button.disabled=true;try{const phone=document.getElementById("phone").value,email=document.getElementById("email").value,otp=document.getElementById("otp").value;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){result.textContent="Completa tu correo, por ejemplo: nombre@gmail.com.";button.disabled=false;return;}const t=await sdk.yape({phoneNumber:phone,otp}).create();document.getElementById("otp").value="";if(!t.id)throw new Error("No se pudo autorizar con Yape. Verifica el código.");pending=true;const r=await fetch(checkoutEndpoint,{method:"POST",body:new URLSearchParams({mp_token:t.id,phone,email})});const d=await r.json();result.textContent=d.message;pending=!d.retry_safe&&d.status!=="rejected";if(d.status==="paid"){form.hidden=true;document.getElementById("pdf").hidden=false;}else if(d.status==="rejected"||d.retry_safe)button.disabled=false;}catch(err){result.textContent=pending?"Se está verificando el intento. No vuelva a pagar.":"No se pudo generar la autorización de Yape. Verifica el código y la conexión.";if(!pending)button.disabled=false;}};}setInterval(async()=>{if(!pending)return;try{const r=await fetch(stateEndpoint.toString());const d=await r.json();if(d.status==="paid"){pending=false;result.textContent="Pago aprobado y verificado. Comprobante generado.";if(form)form.hidden=true;document.getElementById("pdf").hidden=false;}else if(d.status==="sync_failed"){result.textContent="Pago aprobado; el comprobante está pendiente de sincronización. No vuelva a pagar.";}else if(d.status==="rejected"){pending=false;result.textContent="Pago rechazado. Puedes generar un nuevo código de Yape.";if(form)document.getElementById("submit").disabled=false;}}catch(e){}},5000);</script></html>';
