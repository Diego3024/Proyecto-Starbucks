<?php
require_once __DIR__.'/../lib/live-security.lib.php';
function check(bool $result): void { if (!$result) throw new RuntimeException('Falló una prueba de seguridad.'); }
function rejects(callable $test): void {
    try {$test();} catch (RuntimeException $e) {return;}
    throw new RuntimeException('Se aceptó una configuración que debía rechazarse.');
}
$seller = ['id'=>'1234567', 'site_id'=>'MPE', 'tags'=>[]];
$config = ['environment'=>'production', 'enabled'=>true, 'expected_seller_id'=>'1234567', 'max_amount_cents'=>1640, 'public_base_url'=>'https://checkout.example.com'];
mp_live_preflight($config, $seller, 1640);
rejects(fn()=>mp_live_preflight(array_replace($config,['enabled'=>false]),$seller,1640));
rejects(fn()=>mp_live_preflight(array_replace($config,['environment'=>'test']),$seller,1640));
rejects(fn()=>mp_live_preflight($config,array_replace($seller,['id'=>'7654321']),1640));
rejects(fn()=>mp_live_preflight($config,array_replace($seller,['tags'=>['test_user']]),1640));
rejects(fn()=>mp_live_preflight($config,$seller,1641));
foreach (['http://checkout.example.com','https://localhost','https://127.0.0.1','https://user:secret@checkout.example.com','https://checkout.example.com?key=secret'] as $url) {
    rejects(fn()=>mp_live_preflight(array_replace($config,['public_base_url'=>$url]),$seller,1640));
}
$token=str_repeat('a',64);
check(mp_live_checkout_url('https://habits-detector-friendship-classroom.trycloudflare.com','/dolibarr',$token)==='https://habits-detector-friendship-classroom.trycloudflare.com/dolibarr/custom/demomercadopago/public.php?checkout='.$token);
check(mp_live_checkout_url('https://checkout.example.com/','',$token)==='https://checkout.example.com/custom/demomercadopago/public.php?checkout='.$token);
rejects(fn()=>mp_live_checkout_url('https://checkout.example.com','/dolibarr','bad-token'));
rejects(fn()=>mp_live_checkout_url('https://checkout.example.com','/dolibarr?bad','a'.str_repeat('a',63)));
// Independent known vector: Python's hmac implementation generated this digest.
$fixture=json_decode(file_get_contents(__DIR__.'/webhook-vector.json'),true,512,JSON_THROW_ON_ERROR);
$sig=$fixture['signature'];
check(mp_verify_webhook_signature($sig,$fixture['request_id'],$fixture['data_id'],$fixture['secret']));
check(!mp_verify_webhook_signature($sig,$fixture['request_id'],'ORD_DIFFERENT',$fixture['secret']));
check(!mp_verify_webhook_signature($sig,$fixture['request_id'],$fixture['data_id'],'wrong-secret'));
check(!mp_verify_webhook_signature($sig,$fixture['request_id'],strtolower($fixture['data_id']),$fixture['secret']));
check(!mp_verify_webhook_signature('ts=123,v1=not-a-hash',$fixture['request_id'],$fixture['data_id'],$fixture['secret']));
check(!mp_verify_webhook_signature($sig.',ts=123',$fixture['request_id'],$fixture['data_id'],$fixture['secret']));
$link=mp_issue_checkout_token(1000);
check(mp_verify_checkout_token($link['token'],$link['hash'],$link['expires_at'],1001));
check(!mp_verify_checkout_token($link['token'],$link['hash'],$link['expires_at'],1900));
check(!mp_verify_checkout_token(str_repeat('0',64),$link['hash'],$link['expires_at'],1001));
fwrite(STDOUT,"OK: destinatario distinto, modo TEST, cobros deshabilitados, límite excedido, URL inválida, firma falsa y enlace vencido rechazados.\n");
