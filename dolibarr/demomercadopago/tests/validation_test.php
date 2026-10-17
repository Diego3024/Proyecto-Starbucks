<?php

require_once __DIR__.'/../lib/validation.lib.php';

function expect_exception($callback, $message)
{
    try {
        $callback();
    } catch (RuntimeException $e) {
        return;
    }
    throw new RuntimeException('Fallo de prueba: se esperaba rechazo: '.$message);
}

$sale = (object) [
    'rowid' => 42,
    'entity' => 1,
    'attempt_key' => 'attempt-key-for-test',
    'amount_cents' => 1640,
];
$order = [
    'id' => 'ORDPE01EXAMPLEPE1234NCAKKBF68N64S',
    'type' => 'online',
    'processing_mode' => 'automatic',
    'external_reference' => mp_reference($sale),
    'total_amount' => '16.40',
    'total_paid_amount' => '16.40',
    'currency' => 'PEN',
    'status' => 'processed',
    'status_detail' => 'accredited',
    'transactions' => [
        'payments' => [[
            'id' => 'PAYPE01EXAMPLEPE1234BSAR5ZWXX5YZG',
            'amount' => '16.40',
            'paid_amount' => '16.40',
            'status' => 'processed',
            'status_detail' => 'accredited',
            'payment_method' => ['id' => 'yape', 'type' => 'debit_card'],
        ]],
    ],
];

$result = mp_validate_order($order, $sale);
if (!$result['approved']) {
    throw new RuntimeException('Fallo de prueba: el pago exacto acreditado debía aprobarse.');
}

$partial = $order;
$partial['total_paid_amount'] = '1.00';
$partial['transactions']['payments'][0]['paid_amount'] = '1.00';
expect_exception(static function () use ($partial, $sale) {
    mp_validate_order($partial, $sale);
}, 'un pago parcial no puede reducir stock ni generar comprobante');

$missingPaidAmount = $order;
unset($missingPaidAmount['transactions']['payments'][0]['paid_amount']);
expect_exception(static function () use ($missingPaidAmount, $sale) {
    mp_validate_order($missingPaidAmount, $sale);
}, 'una respuesta acreditada sin importe efectivamente pagado');

$production = $order;
$production['live_mode'] = true;
expect_exception(static function () use ($production, $sale) {
    mp_validate_order($production, $sale);
}, 'una respuesta live no debe procesarse con el flujo TEST');

fwrite(STDOUT, "OK: pago exacto aceptado; pago parcial, paid_amount ausente y live_mode rechazados.\n");
