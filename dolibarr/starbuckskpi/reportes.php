<?php
/** Authenticated, read-only report portal. The former 23-report interface is retired. */
require '../../main.inc.php';
require_once __DIR__.'/lib/portal-datos.php';
if (!$user->hasRight('starbucksdashboards', 'read')) accessforbidden();

$pages = array(
    'direccion'=>array('overview'=>'Resumen ejecutivo','sales'=>'Reporte de ventas','products'=>'Desempeño de productos','profitability'=>'Rentabilidad de productos','customers'=>'Clientes y recurrencia'),
    'operaciones'=>array('sales'=>'Ventas facturadas del día','cash'=>'Cuadre de caja','stock'=>'Stock y reposición','ledger'=>'Kárdex de productos','inventory'=>'Diferencias de inventario','orders'=>'Pedidos y compras pendientes','expiry'=>'Lotes y vencimientos'),
    'ti'=>array('tickets'=>'Incidencias y soporte','payments'=>'Pagos y trazabilidad','consistency'=>'Consistencia de documentos','health'=>'Calidad de datos y fuentes','notifications'=>'Notificaciones de Mercado Pago','email'=>'Comprobantes por correo')
);
$area=GETPOST('area','aZ09'); if(!is_string($area) || !isset($pages[$area]))$area='direccion';
$page=GETPOST('reporte','aZ09'); if(!is_string($page) || !isset($pages[$area][$page]))$page=array_key_first($pages[$area]);
$areaNames=array('direccion'=>'Alta dirección','operaciones'=>'Área operativa','ti'=>'Área técnica');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
try {
    $data=sb_portal_dataset($db,(int)$conf->entity,$area);
} catch(Throwable $e) {
    dol_syslog('Portal reportes: '.$e->getMessage(), LOG_ERR);
    http_response_code(503);
    if(GETPOST('datos','int')) {
        header('Content-Type: application/json; charset=utf-8');
        print json_encode(array('error'=>'No se pudieron leer los datos de Dolibarr. Revise las fuentes y los permisos.'));exit;
    }
    print '<!doctype html><html lang="es"><meta charset="utf-8"><title>Reportes no disponibles</title><body><main><h1>No se pudieron cargar los reportes</h1><p>Verifique la conexión y las fuentes de Dolibarr. No se muestran cifras de demostración.</p><a href="'.htmlspecialchars(DOL_URL_ROOT.'/index.php',ENT_QUOTES,'UTF-8').'">Volver a Dolibarr</a></main></body></html>';exit;
}
if(GETPOST('datos','int')) { header('Content-Type: application/json; charset=utf-8'); print json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit; }
$root=rtrim(dirname($_SERVER['SCRIPT_NAME']),'/');
$version='2.8.0';
$asset=function($file)use($root){return $root.'/'.$file.'?v='.substr(hash_file('sha256',__DIR__.'/'.$file),0,12);};
$data['area']=$area;$data['page']=$page;$data['login']=$user->login;$data['erpHome']=DOL_URL_ROOT.'/index.php';$data['assets']=$root.'/portal/'.$area.'/';
$data['moduleRoot']=$root;$data['logo']=$asset('img/starbucks-logo.png');
$data['assistantToken']=newToken();
$data['assistantConversationId']=hash('sha256',session_id().':'.$user->id.':'.$conf->entity.':'.serialize($user->rights));
$secureOrigin=rtrim(getenv('SB_ASSISTANT_SECURE_ORIGIN')?:($conf->global->SB_ASSISTANT_SECURE_ORIGIN??''),'/');$secureParts=parse_url($secureOrigin);
if($secureParts&&($secureParts['scheme']??'')==='https'&&!empty($secureParts['host'])&&!array_intersect(['user','pass','path','query','fragment'],array_keys($secureParts)))$data['assistantSecureUrl']=$secureOrigin.$root.'/reportes.php?'.http_build_query(['area'=>$area,'reporte'=>$page,'periodo'=>GETPOST('periodo','alphanohtml')]);
$h=function($v){return htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');};
$nonce=function_exists('getNonce') ? ' nonce="'.$h(getNonce()).'"' : '';
$css=array('base.css','layout.css','components.css');
if($area==='operaciones')$css[]='operations.css';if($area==='ti')$css[]='technical.css';
$scripts=array('config.js');
$scriptsAfter=array('data.js','helpers.js');
if($area==='operaciones')$scriptsAfter[]='operations.js';if($area==='ti')$scriptsAfter[]='technical.js';
$scriptsAfter=array_merge($scriptsAfter,array('charts.js','ui.js','exports.js'));
if($area==='operaciones')$scriptsAfter[]='report-kit.js';
$pageFile=array('overview'=>'overview','sales'=>'sales','products'=>'products','profitability'=>'profitability','customers'=>'customers','cash'=>'cash','stock'=>'stock','ledger'=>'ledger','inventory'=>'inventory','orders'=>'orders','expiry'=>'expiry','payments'=>'payments','notifications'=>'notifications','email'=>'email','consistency'=>'consistency','tickets'=>'tickets','health'=>'health');
$scriptsAfter[]='pages/'.$pageFile[$page].'.js';
?><!doctype html>
<html lang="es-PE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#006241"><title><?php print $h($pages[$area][$page].' · '.$areaNames[$area].' · Dolibarr'); ?></title>
<?php foreach($css as $file) print '<link rel="stylesheet" href="'.$h($asset('portal/'.$area.'/css/'.$file)).'">'; ?>
<link rel="stylesheet" href="<?php print $h($asset('portal/portal.css')); ?>">
<script<?php print $nonce; ?>>window.SB_BOOTSTRAP=<?php print json_encode($data,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_INVALID_UTF8_SUBSTITUTE); ?>;</script>
<?php
foreach(array('chart.umd.min.js','lucide.min.js','jspdf.umd.min.js','jspdf.plugin.autotable.min.js') as $file) print '<script defer'.$nonce.' src="'.$h($asset('portal/vendor/'.$file)).'"></script>';
foreach($scripts as $file) print '<script defer'.$nonce.' src="'.$h($asset('portal/'.$area.'/js/'.$file)).'"></script>';
print '<script defer'.$nonce.' src="'.$h($asset('portal/portal.js')).'"></script>';
foreach($scriptsAfter as $file) print '<script defer'.$nonce.' src="'.$h($asset('portal/'.$area.'/js/'.$file)).'"></script>';
print '<script defer'.$nonce.' src="'.$h($asset('portal/finish.js')).'"></script>';
print '<link rel="stylesheet" href="'.$h($asset('portal/assistant.css')).'">';
print '<script defer'.$nonce.' src="'.$h($asset('portal/assistant-session.js')).'"></script>';
print '<script defer'.$nonce.' src="'.$h($asset('portal/assistant-live.js')).'"></script>';
print '<script defer'.$nonce.' src="'.$h($asset('portal/assistant.js')).'"></script>';
?></head><body data-page="<?php print $h($page); ?>"><div id="app"><p class="data-state">Preparando datos de Dolibarr…</p></div><noscript>Active JavaScript para consultar los reportes.</noscript></body></html>
<?php $db->close(); ?>
