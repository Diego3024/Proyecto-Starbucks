<?php
// Production checkout helpers. These validate public URLs and opaque checkout links.

function mp_validate_live_public_base_url(string $baseUrl): void
{
    $url = parse_url($baseUrl);
    $host = strtolower((string) ($url['host'] ?? ''));
    if (!$url || ($url['scheme'] ?? '') !== 'https' || $host === ''
        || !preg_match('/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/', $host)
        || preg_match('/(?:^|\.)(?:localhost|local|test|invalid)$/', $host)
        || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])
        || (isset($url['port']) && $url['port'] !== 443)
        || !in_array($url['path'] ?? '', ['', '/'], true)) {
        throw new RuntimeException('Configure una dirección base HTTPS pública (solo dominio, sin ruta).');
    }
}

function mp_live_checkout_url(string $baseUrl, string $dolUrlRoot, string $token): string
{
    mp_validate_live_public_base_url($baseUrl);
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
        throw new RuntimeException('El enlace de pago no es válido.');
    }
    $root = '/'.trim($dolUrlRoot, '/');
    if ($root === '/') $root = '';
    if ($root !== '' && !preg_match('#^/[A-Za-z0-9/_-]+$#', $root)) {
        throw new RuntimeException('La ruta pública de Dolibarr no es válida.');
    }
    return rtrim($baseUrl, '/').$root.'/custom/demomercadopago/public.php?checkout='.rawurlencode($token);
}

function mp_live_preflight(array $config, array $authenticatedSeller, int $amountCents): void
{
    if (($config['environment'] ?? '') !== 'production' || ($config['enabled'] ?? false) !== true) {
        throw new RuntimeException('Los cobros reales están deshabilitados.');
    }
    $expected = (string) ($config['expected_seller_id'] ?? '');
    if (!preg_match('/^[1-9][0-9]{0,19}$/', $expected)
        || (string) ($authenticatedSeller['id'] ?? '') !== $expected
        || ($authenticatedSeller['site_id'] ?? '') !== 'MPE'
        || in_array('test_user', $authenticatedSeller['tags'] ?? [], true)) {
        throw new RuntimeException('La cuenta autenticada no corresponde al destinatario real configurado en Perú.');
    }
    $limit = $config['max_amount_cents'] ?? 0;
    if (!is_int($limit) || $limit <= 0 || $amountCents <= 0 || $amountCents > $limit) {
        throw new RuntimeException('El importe supera el límite autorizado para la prueba real.');
    }
    mp_validate_live_public_base_url((string) ($config['public_base_url'] ?? ''));
}

function mp_verify_webhook_signature(string $signature, string $requestId, string $dataId, string $secret): bool
{
    if ($secret === '' || !preg_match('/^[A-Za-z0-9_-]{1,128}$/', $dataId)
        || !preg_match('/^[A-Za-z0-9_-]{1,128}$/', $requestId) || strlen($signature) > 512) {
        return false;
    }
    $parts = [];
    foreach (explode(',', $signature) as $part) {
        $pair = explode('=', trim($part), 2);
        if (count($pair) !== 2 || isset($parts[$pair[0]])) return false;
        $parts[$pair[0]] = $pair[1];
    }
    if (!preg_match('/^[0-9]{1,20}$/', $parts['ts'] ?? '')
        || !preg_match('/^[a-fA-F0-9]{64}$/', $parts['v1'] ?? '')) return false;
    // Preserve resource ID case, as the current official PHP SDK does.
    // Never trust the payload as payment proof: GET the order after verification.
    $manifest = 'id:'.$dataId.';request-id:'.$requestId.';ts:'.$parts['ts'].';';
    return hash_equals(hash_hmac('sha256', $manifest, $secret), strtolower($parts['v1']));
}

function mp_issue_checkout_token(int $now): array
{
    $token = bin2hex(random_bytes(32));
    return ['token' => $token, 'hash' => hash('sha256', $token), 'expires_at' => $now + 900];
}

function mp_verify_checkout_token(string $token, string $storedHash, int $expiresAt, int $now): bool
{
    return $now < $expiresAt && preg_match('/^[a-f0-9]{64}$/', $token)
        && preg_match('/^[a-f0-9]{64}$/', $storedHash)
        && hash_equals($storedHash, hash('sha256', $token));
}
