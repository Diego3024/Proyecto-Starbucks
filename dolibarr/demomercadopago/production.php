<?php
require '../../main.inc.php';
require_once __DIR__.'/lib/production-config.lib.php';
require_once __DIR__.'/lib/live-security.lib.php';
require_once DOL_DOCUMENT_ROOT.'/core/lib/admin.lib.php';
if (!$user->admin) accessforbidden();
header('Cache-Control: no-store');
$error='';$saved=false;
$hasToken=getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN')!=='';
if (($_SERVER['REQUEST_METHOD']??'')==='POST' && GETPOST('action','aZ09')==='save_live_config') {
    try {
        $public=trim(GETPOST('public_key','alphanohtml'));
        $access=trim(GETPOST('access_token','alphanohtml'));
        if (!preg_match('/^APP_USR-[A-Za-z0-9_-]{20,}$/',$public)) throw new RuntimeException('Copie la Public Key completa de Producción, incluyendo APP_USR-.');
        if ($access==='') $access=dol_decode(getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN'));
        $account=mp_production_account($access);
        $db->begin();
        foreach (['DEMOMP_LIVE_PUBLIC_KEY'=>$public,'DEMOMP_LIVE_ACCESS_TOKEN'=>dol_encode($access),'DEMOMP_LIVE_SELLER_ID'=>(string)$account['id'],'DEMOMP_LIVE_SELLER_NAME'=>(string)($account['nickname']??''),'DEMOMP_LIVE_ACTOR_ID'=>(string)$user->id,'DEMOMP_LIVE_ENABLED'=>'0'] as $key=>$value) {
            if (dolibarr_set_const($db,$key,$value,'chaine',0,'',$conf->entity)<0) throw new RuntimeException('No se pudo guardar la configuración.');
        }
        $db->commit();
        header('Location: '.dol_buildpath('/demomercadopago/production.php',1).'?saved=1');exit;
    } catch (Throwable $e) {$db->rollback();$error=$e->getMessage();}
}
if (($_SERVER['REQUEST_METHOD']??'')==='POST' && GETPOST('action','aZ09')==='save_webhook') {
    try {
        $secret=trim(GETPOST('webhook_secret','alphanohtml'));
        if (!preg_match('/^[A-Za-z0-9_-]{16,256}$/',$secret)) throw new RuntimeException('Copie la clave secreta completa de Webhooks; no es el Client Secret.');
        if (!getDolGlobalString('DEMOMP_LIVE_SELLER_ID')) throw new RuntimeException('Verifique primero la cuenta receptora.');
        $sql='CREATE TABLE IF NOT EXISTS '.MAIN_DB_PREFIX.'demomp_webhook_inbox (rowid INTEGER NOT NULL AUTO_INCREMENT PRIMARY KEY, entity INTEGER NOT NULL, event_key CHAR(64) NOT NULL, provider_id VARCHAR(128) NOT NULL, datec DATETIME NOT NULL, status VARCHAR(24) NOT NULL, error_message VARCHAR(255) DEFAULT NULL, UNIQUE KEY uk_mp_event(entity,event_key)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
        if (!$db->query($sql)) throw new RuntimeException('No se pudo preparar el registro de notificaciones.');
        if (dolibarr_set_const($db,'DEMOMP_LIVE_WEBHOOK_SECRET',dol_encode($secret),'chaine',0,'',$conf->entity)<0) throw new RuntimeException('No se pudo guardar la clave del webhook.');
        header('Location: '.dol_buildpath('/demomercadopago/production.php',1).'?webhook_saved=1');exit;
    } catch (Throwable $e) {$error=$e->getMessage();}
}
if (($_SERVER['REQUEST_METHOD']??'')==='POST' && GETPOST('action','aZ09')==='save_public_url') {
    try {
        $baseUrl=rtrim(trim(GETPOST('public_base_url','alphanohtml')),'/');
        mp_validate_live_public_base_url($baseUrl);
        if (dolibarr_set_const($db,'DEMOMP_LIVE_BASE_URL',$baseUrl,'chaine',0,'',$conf->entity)<0) throw new RuntimeException('No se pudo guardar la URL pública.');
        header('Location: '.dol_buildpath('/demomercadopago/production.php',1).'?url_saved=1');exit;
    } catch (Throwable $e) {$error=$e->getMessage();}
}
function mpl_h($v) {return htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');}
llxHeader('','Mercado Pago · Producción');
print '<style>.live-wrap{max-width:780px;margin:24px auto}.live-card{padding:24px;border:1px solid #ccd8cf;border-radius:12px;background:white}.live-card label{display:block;margin:20px 0 6px}.live-card input{box-sizing:border-box;width:100%;padding:12px}.live-card button{background:#176c47;color:white;border:0;border-radius:6px;padding:12px;margin-top:22px}.live-note{padding:16px;background:#fff3d1;border-radius:8px;margin:20px 0}.live-error{padding:16px;background:#fbe4e4}.live-ok{padding:16px;background:#ddf5e6}</style>';
print '<div class="live-wrap"><h1>Mercado Pago · Credenciales de producción</h1><p><a href="'.dol_buildpath('/demomercadopago/index.php',1).'">Volver a Caja Mercado Pago</a></p>';
print '<p><a href="'.dol_buildpath('/demomercadopago/live.php',1).'">Abrir caja Yape de cobros reales</a></p>';
print '<div class="live-note"><strong>Configuración de la cuenta receptora.</strong> Este formulario guarda y verifica la cuenta receptora mediante la API. Guardar no genera un cobro, un pedido ni un movimiento de inventario. La habilitación y el estado del checkout se muestran en la caja de cobros reales.</div>';
if ($error) print '<p class="live-error">'.mpl_h($error).'</p>';
if (GETPOSTINT('saved')===1) print '<p class="live-ok">Credenciales guardadas. Mercado Pago respondió a la consulta de cuenta. Cobros todavía deshabilitados.</p>';
$seller=getDolGlobalString('DEMOMP_LIVE_SELLER_ID');
if ($seller) print '<p><strong>Cuenta receptora verificada:</strong> '.mpl_h(getDolGlobalString('DEMOMP_LIVE_SELLER_NAME')).' · ID '.mpl_h($seller).'</p>';
print '<div class="live-card"><h2>Claves de la sección Producción</h2><p>Copie ambas claves tal como aparecen en Mercado Pago. El prefijo APP_USR- es válido. Las credenciales de pruebas se conservan en su configuración independiente.</p><form method="post"><input type="hidden" name="token" value="'.mpl_h(currentToken()).'"><input type="hidden" name="action" value="save_live_config"><label for="live-public">Public Key de producción</label><input id="live-public" name="public_key" required autocomplete="off" placeholder="APP_USR-..." value="'.mpl_h(getDolGlobalString('DEMOMP_LIVE_PUBLIC_KEY')).'"><label for="live-access">Access Token de producción'.($hasToken?' — guardado; deje vacío para conservar':'').'</label><input id="live-access" type="password" name="access_token" autocomplete="new-password" placeholder="APP_USR-..."'.($hasToken?'':' required').'><p>El Access Token se guarda en el servidor y no se muestra después. Client ID y Client Secret no son necesarios para este flujo.</p><button>Guardar y verificar cuenta receptora</button></form></div></div>';
print '<div class="live-wrap live-card"><h2>Dirección pública del checkout</h2><p>El QR usa esta dirección para abrir la pantalla de pago desde el celular. Pegue solo el origen HTTPS del túnel, sin <code>/dolibarr</code> ni otra ruta. Los túneles temporales cambian de dominio al reiniciarse.</p>';
if (GETPOSTINT('url_saved')===1) print '<p class="live-ok">Dirección pública guardada. Los próximos QR abrirán el checkout en esta dirección.</p>';
$baseUrl=getDolGlobalString('DEMOMP_LIVE_BASE_URL');
print '<form method="post"><input type="hidden" name="token" value="'.mpl_h(currentToken()).'"><input type="hidden" name="action" value="save_public_url"><label for="public-base-url">Origen HTTPS del túnel</label><input id="public-base-url" name="public_base_url" type="url" required placeholder="https://xxxx.trycloudflare.com" value="'.mpl_h($baseUrl).'"><button>Guardar dirección pública</button></form></div>';
$webhookUrl=$baseUrl!==''?rtrim($baseUrl,'/').rtrim(DOL_URL_ROOT,'/').'/custom/demomercadopago/webhook.php':'';
print '<div class="live-wrap live-card"><h2>Notificaciones de Mercado Pago · Webhooks</h2><p>URL de producción: <code>'.mpl_h($webhookUrl?:'Guarde primero el origen HTTPS del túnel').'</code></p><p>En Mercado Pago seleccione el evento Orders y guarde la URL. Después copie aquí la clave secreta que aparece en Webhooks. No es el Client Secret de OAuth.</p>';
if (GETPOSTINT('webhook_saved')===1) print '<p class="live-ok">Clave del webhook guardada. Las notificaciones firmadas se registrarán para su verificación. La habilitación de los cobros se administra desde la caja de cobros reales.</p>';
print '<form method="post"><input type="hidden" name="token" value="'.mpl_h(currentToken()).'"><input type="hidden" name="action" value="save_webhook"><label for="webhook-secret">Clave secreta de Webhooks'.(getDolGlobalString('DEMOMP_LIVE_WEBHOOK_SECRET')?' — guardada':'').'</label><input id="webhook-secret" name="webhook_secret" type="password" required autocomplete="new-password"><button>Guardar clave del webhook</button></form></div>';
llxFooter();$db->close();
