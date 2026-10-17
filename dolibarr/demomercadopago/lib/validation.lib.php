<?php

function mp_retry_idempotency_key($sale, $freshKey)
{
    if (!empty($sale->attempt_key) && ($sale->status ?? '') !== 'rejected') {
        return (string) $sale->attempt_key;
    }
    return (string) $freshKey;
}

function mp_reference($sale, $attemptKey = null)
{
    if ($attemptKey === null) {
        $attemptKey = (string) ($sale->attempt_key ?? '');
    }
    if ($attemptKey === '') {
        throw new RuntimeException('El intento de pago no tiene una clave de referencia.');
    }
    return 'DOLIMP_'.(int) $sale->entity.'_'.(int) $sale->rowid.'_'.substr(hash('sha256', $attemptKey), 0, 16);
}

function mp_valid_public_key($key)
{
    // Mercado Pago may issue test Public Keys with either prefix, depending on
    // the application/credential generation flow. Validate the key's shape,
    // while the payment response's live_mode check remains the final sandbox gate.
    return is_string($key) && (bool) preg_match('/^(?:TEST|APP_USR)-[A-Za-z0-9_-]{20,}$/', $key);
}

function mp_valid_access_token($token)
{
    return is_string($token) && (bool) preg_match('/^APP_USR-[A-Za-z0-9_-]{20,}$/', $token);
}

function mp_amount_cents($amount)
{
    if ((!is_string($amount) && !is_numeric($amount)) || !is_numeric($amount)) {
        return null;
    }
    $value = (float) $amount;
    if (!is_finite($value) || $value < 0) {
        return null;
    }
    return (int) round($value * 100);
}

function mp_validate_order($order, $sale, $production = false, $sellerId = null)
{
    if (!is_array($order) || !isset($order['id']) || !preg_match('/^[A-Za-z0-9_-]{6,128}$/', (string) $order['id'])) {
        throw new RuntimeException('Mercado Pago devolvió una order sin identificador válido.');
    }
    if ($production && ((isset($order['live_mode']) && $order['live_mode'] !== true) || (string)($order['user_id']??'') !== (string)$sellerId || !$sellerId)) {
        throw new RuntimeException('La operación no corresponde al destinatario real verificado.');
    }
    if (!$production && isset($order['live_mode']) && $order['live_mode'] === true) {
        throw new RuntimeException('La respuesta pertenece a una operación de producción; no se sincronizó en Dolibarr.');
    }
    if (($order['type'] ?? '') !== 'online' || ($order['processing_mode'] ?? '') !== 'automatic') {
        throw new RuntimeException('La order no corresponde al flujo online automático esperado.');
    }
    if (($order['external_reference'] ?? '') !== mp_reference($sale)) {
        throw new RuntimeException('La referencia de Mercado Pago no corresponde al intento de Dolibarr.');
    }

    $currency = (string) ($order['currency'] ?? $order['currency_id'] ?? '');
    $orderAmount = mp_amount_cents($order['total_amount'] ?? null);
    if ($currency !== 'PEN' || $orderAmount !== (int) $sale->amount_cents) {
        throw new RuntimeException('La moneda o el monto de la order no coincide con el pedido de Dolibarr.');
    }

    $payments = $order['transactions']['payments'] ?? [];
    if (!is_array($payments) || count($payments) !== 1 || !is_array($payments[0])) {
        throw new RuntimeException('La order no contiene exactamente un pago verificable.');
    }
    $payment = $payments[0];
    $paymentId = (string) ($payment['id'] ?? '');
    $paymentAmount = mp_amount_cents($payment['amount'] ?? null);
    $method = $payment['payment_method'] ?? [];
    if (!preg_match('/^[A-Za-z0-9_-]{1,128}$/', $paymentId)
        || $paymentAmount !== (int) $sale->amount_cents
        || ($method['id'] ?? '') !== 'yape'
        || ($method['type'] ?? '') !== 'debit_card') {
        throw new RuntimeException('El pago de la order no coincide con el monto o el medio Yape esperado.');
    }

    $orderStatus = (string) ($order['status'] ?? 'unknown');
    $paymentStatus = (string) ($payment['status'] ?? 'unknown');
    $approved = $orderStatus === 'processed'
        && ($order['status_detail'] ?? '') === 'accredited'
        && $paymentStatus === 'processed'
        && ($payment['status_detail'] ?? '') === 'accredited';

    // Never synchronize stock or create a paid invoice from an approved-looking
    // response unless Mercado Pago confirms the amount that was actually paid.
    // These fields are part of the Orders API response for Yape.
    if ($approved) {
        $paidOrderAmount = mp_amount_cents($order['total_paid_amount'] ?? null);
        $paidPaymentAmount = mp_amount_cents($payment['paid_amount'] ?? null);
        if ($paidOrderAmount !== (int) $sale->amount_cents
            || $paidPaymentAmount !== (int) $sale->amount_cents) {
            throw new RuntimeException('Mercado Pago aprobó un pago cuyo importe efectivamente pagado no coincide con el pedido. No se sincronizó el stock ni se generó el comprobante.');
        }
    }

    return [
        'order_id' => (string) $order['id'],
        'payment_id' => $paymentId,
        'order_status' => $orderStatus,
        'payment_status' => $paymentStatus,
        'status_detail' => (string) ($payment['status_detail'] ?? $order['status_detail'] ?? ''),
        'approved' => $approved,
    ];
}
