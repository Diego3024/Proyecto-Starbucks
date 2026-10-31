<?php
/**
 * Regla de aprobación del pago Yape (dolibarr/demomercadopago/lib/validation.lib.php, mp_validate_order).
 * Sin red ni base de datos: comprueba que solo una respuesta de Mercado Pago completa, de producción, del vendedor
 * verificado y con el importe efectivamente pagado se considere aprobada (la que crea factura, pago y salida de stock).
 * Uso: php tests/pago_sin_falsos_positivos.php
 */
require __DIR__.'/../dolibarr/demomercadopago/lib/validation.lib.php';

$sale = (object) array('entity' => 1, 'rowid' => 26, 'attempt_key' => str_repeat('a', 32), 'amount_cents' => 200);
$seller = '123456789';
function orden(array $cambios = array(), array $pago = array()) {
    global $sale, $seller;
    $p = array_merge(array('id' => 'PAY01TEST000000000', 'amount' => '2.00', 'paid_amount' => '2.00', 'status' => 'processed', 'status_detail' => 'accredited',
        'payment_method' => array('id' => 'yape', 'type' => 'debit_card')), $pago);
    return array_merge(array('id' => 'ORD01TEST000000000', 'live_mode' => true, 'user_id' => $seller, 'type' => 'online', 'processing_mode' => 'automatic',
        'external_reference' => mp_reference($sale), 'currency' => 'PEN', 'total_amount' => '2.00', 'total_paid_amount' => '2.00',
        'status' => 'processed', 'status_detail' => 'accredited', 'transactions' => array('payments' => array($p))), $cambios);
}
$fallas = 0;
function caso($nombre, $orden, $esperado) {
    global $sale, $seller, $fallas;
    try { $r = mp_validate_order($orden, $sale, true, $seller); $obtenido = $r['approved'] ? 'aprobado' : 'no aprobado'; }
    catch (RuntimeException $e) { $obtenido = 'rechazado'; }
    $ok = $obtenido === $esperado; if (!$ok) $fallas++;
    printf("%s  %-62s → %s%s\n", $ok ? 'OK   ' : 'FALLA', $nombre, $obtenido, $ok ? '' : ' (se esperaba '.$esperado.')');
}
caso('Pago real acreditado y completo', orden(), 'aprobado');
caso('Orden procesada pero pago aún en proceso', orden(array(), array('status' => 'processing', 'status_detail' => 'in_process')), 'no aprobado');
caso('Pago acreditado pero orden en acción requerida', orden(array('status' => 'action_required', 'status_detail' => 'waiting_payment')), 'no aprobado');
caso('Pago rechazado por Yape', orden(array('status' => 'failed', 'status_detail' => 'failed'), array('status' => 'failed', 'status_detail' => 'rejected_by_issuer')), 'no aprobado');
caso('Aprobado pero importe pagado menor (S/ 1,00)', orden(array('total_paid_amount' => '1.00'), array('paid_amount' => '1.00')), 'rechazado');
caso('Orden por otro monto (S/ 20,00)', orden(array('total_amount' => '20.00', 'total_paid_amount' => '20.00'), array('amount' => '20.00', 'paid_amount' => '20.00')), 'rechazado');
caso('Moneda distinta (USD)', orden(array('currency' => 'USD')), 'rechazado');
caso('Operación de prueba (live_mode=false) en producción', orden(array('live_mode' => false)), 'rechazado');
caso('Cobro a otra cuenta de vendedor', orden(array('user_id' => '999')), 'rechazado');
caso('Referencia de otro pedido', orden(array('external_reference' => 'DOLIMP_1_27_0000000000000000')), 'rechazado');
caso('Medio de pago distinto de Yape', orden(array(), array('payment_method' => array('id' => 'visa', 'type' => 'credit_card'))), 'rechazado');
caso('Dos pagos en la misma orden', orden(array('transactions' => array('payments' => array(orden()['transactions']['payments'][0], orden()['transactions']['payments'][0])))), 'rechazado');
echo $fallas ? "CON FALLAS: $fallas\n" : "Sin falsos positivos: solo el pago completo y acreditado se aprueba.\n";
exit($fallas ? 1 : 0);
