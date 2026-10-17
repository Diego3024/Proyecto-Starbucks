<?php
require_once __DIR__.'/validation.lib.php';
function mp_production_account(string $access): array {
    if (!mp_valid_access_token($access)) throw new RuntimeException('Copie el Access Token completo de Producción, incluyendo APP_USR-.');
    $ch=curl_init('https://api.mercadopago.com/users/me');
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$access,'Accept: application/json'],CURLOPT_TIMEOUT=>12,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2]);
    $raw=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
    if ($raw===false) throw new RuntimeException('No se pudo contactar a Mercado Pago. No se modificaron las credenciales; vuelva a intentar cuando tenga conexión.');
    if ($code!==200) throw new RuntimeException('Mercado Pago no pudo validar esta credencial (HTTP '.$code.'). Verifique que sea el Access Token de Producción.');
    $account=json_decode($raw,true);
    if (!is_array($account)) throw new RuntimeException('Respuesta de cuenta no válida.');
    mp_require_production_account($account);
    return $account;
}
function mp_require_production_account(array $account): void {
    if (!preg_match('/^[1-9][0-9]{0,19}$/',(string)($account['id']??''))||($account['site_id']??'')!=='MPE'||!isset($account['tags'])||!is_array($account['tags'])||in_array('test_user',$account['tags'],true)) {
        throw new RuntimeException('Esta credencial no identifica una cuenta real de Perú. No se guardó como producción.');
    }
}

function mp_production_yape_limits(): array {
    $access=dol_decode(getDolGlobalString('DEMOMP_LIVE_ACCESS_TOKEN'));
    if(!mp_valid_access_token($access)) throw new RuntimeException('Credencial de producción no disponible.');
    $ch=curl_init('https://api.mercadopago.com/v1/payment_methods');
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$access,'Accept: application/json'],CURLOPT_TIMEOUT=>12,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2]);
    $raw=curl_exec($ch);$http=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
    if($raw===false||$http!==200) throw new RuntimeException('No se pudo consultar los límites de Yape (HTTP '.$http.').');
    $methods=json_decode($raw,true);
    foreach(is_array($methods)?$methods:[] as $method) {
        if(is_array($method)&&($method['id']??'')==='yape') return ['minimum'=>$method['min_allowed_amount']??null,'maximum'=>$method['max_allowed_amount']??null,'status'=>$method['status']??''];
    }
    throw new RuntimeException('La API no devolvió Yape entre los medios disponibles para esta cuenta.');
}
