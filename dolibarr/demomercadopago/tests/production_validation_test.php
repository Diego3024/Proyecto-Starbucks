<?php
require __DIR__.'/validation_test.php';
$order['user_id']='123456789';$order['live_mode']=true;
if(!mp_validate_order($order,$sale,true,'123456789')['approved']) throw new RuntimeException('Pago real válido rechazado.');
$bad=$order;$bad['user_id']='111111111';
expect_exception(fn()=>mp_validate_order($bad,$sale,true,'123456789'),'destinatario distinto');
$bad=$order;$bad['live_mode']=false;
expect_exception(fn()=>mp_validate_order($bad,$sale,true,'123456789'),'sandbox en producción');
$bad=$order;$bad['total_paid_amount']='1.00';$bad['transactions']['payments'][0]['paid_amount']='1.00';
expect_exception(fn()=>mp_validate_order($bad,$sale,true,'123456789'),'pago real parcial');
$bad=$order;$bad['external_reference']='DOLIMP_1_99_invalid';
expect_exception(fn()=>mp_validate_order($bad,$sale,true,'123456789'),'otro pedido');
$bad=$order;$bad['currency']='USD';
expect_exception(fn()=>mp_validate_order($bad,$sale,true,'123456789'),'otra moneda');
echo "PASS: producción exacta aceptada; destinatario, entorno, monto, pedido y moneda incorrectos rechazados.\n";
