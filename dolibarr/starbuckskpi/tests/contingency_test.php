<?php
/**
 * Pruebas unitarias de clasificación de contingencias, playbooks compuestos y sanitización de escenarios.
 * Ejecutar: php dolibarr/starbuckskpi/tests/contingency_test.php
 */
require_once __DIR__ . '/../lib/assistant.php';
require_once __DIR__ . '/../lib/assistant-advisor.php';

$pass = 0;
$fail = 0;

function assert_true($cond, $msg) {
    global $pass, $fail;
    if ($cond) {
        $pass++;
    } else {
        $fail++;
        fwrite(STDERR, "[FAIL] $msg\n");
    }
}

// 1. Consultas históricas de cifras NO deben disparar contingencia ni modo consejo
$historical = array(
    '¿Cuánta merma hubo en septiembre?',
    '¿Cuántos pagos con Yape hubo en octubre?',
    '¿Cuánto cobramos por Yape en septiembre?',
    '¿Cuál fue la caída de ventas en Cusco?',
    '¿Qué vendió la competencia?',
    '¿Cuál fue el total de tickets en agosto?',
);
foreach ($historical as $q) {
    assert_true(!sb_ai_is_contingency_question($q), "No debe ser contingencia: $q");
    assert_true(sb_ai_mode($q) === 'analysis', "Debe ser analysis (no advice): $q -> " . sb_ai_mode($q));
}

// 2. Contingencias y escenarios positivos/negativos SÍ deben activar el dominio exacto (singular y plural)
$expected = array(
    'Simula lluvia intensa' => array('clima_desastres'),
    'Simula lluvias intensas' => array('clima_desastres'),
    'Fenómeno El Niño severo y huaycos' => array('clima_desastres'),
    'Simula un incendio en una sede' => array('seguridad_sanitaria'),
    '¿Qué hacer si nos roban en la tienda?' => array('seguridad_sanitaria'),
    '¿Qué hago si hay intoxicación de clientes por lote contaminado?' => array('seguridad_sanitaria'),
    'Se rompió la refrigeradora en Miraflores' => array('servicios_cadena_frio'),
    'Se cayó Mercado Pago y Yape' => array('sistemas_ciber_pagos'),
    'Se cayó Rappi y PedidosYa' => array('sistemas_ciber_pagos'),
    'Hubo una fuga de datos en el sistema' => array('sistemas_ciber_pagos'),
    '¿Qué pasa si sube el IGV?' => array('entorno_nacional_tributario'),
    'Hay paros y bloqueos de vías' => array('entorno_nacional_tributario'),
    '¿Qué hago si un proveedor de leche quiebra?' => array('cadena_suministro_global'),
    'Simula el cierre total de una sede' => array('operacion_cierre_personal'),
    '¿Cómo prepararnos para alta demanda en Navidad y Fiestas Patrias?' => array('mercado_alta_demanda'),
    // Crisis compuesta: debe activar AMBOS dominios a la vez
    'Hay un paro y un corte de agua' => array('servicios_cadena_frio', 'entorno_nacional_tributario'),
);

foreach ($expected as $q => $reqDomains) {
    assert_true(sb_ai_is_contingency_question($q), "Debe ser contingencia: $q");
    assert_true(sb_ai_mode($q) === 'advice', "Debe ser advice: $q");
    $got = sb_ai_detect_contingency_domains($q);
    foreach ($reqDomains as $d) {
        assert_true(in_array($d, $got, true), "Dominio '$d' esperado en '$q', obtenido: " . implode(',', $got));
    }
}

// 3. Sanitización e inyección estructurada del escenario en el prompt del sistema
$sc = sb_ai_sanitize_scenario(array(
    'id' => 'nino_severo',
    'name' => 'Fenómeno El Niño — Severo (Huaycos)',
    'sedeLabel' => 'Lima - Miraflores',
    'baseLabel' => 'Base últimos 30 días (2026-09-25 al 2026-10-24)',
    'volPct' => -28,
    'ticketPct' => -6,
    'costPct' => 22,
    'delivPct' => 18,
    'baseSales' => 45000,
    'simSales' => 30456,
    'baseContrib' => 24075,
    'simContrib' => 11888,
    'simMargin' => 39.0,
));
assert_true(is_array($sc) && $sc['simSales'] === 30456.0, 'Sanitización de escenario válida');
$sys = sb_ai_advisor_system('advice', '¿Qué hacemos?', $sc);
assert_true(strpos($sys, 'Lima - Miraflores') !== false, 'System prompt debe incluir sede exacta del escenario');
assert_true(strpos($sys, '30,456') !== false, 'System prompt debe incluir venta simulada exacta');
assert_true(strpos($sys, '7 almacenes de Lima') === false, 'No debe hardcodear 7 almacenes de Lima');

echo "contingency_test.php: $pass passed, $fail failed\n";
exit($fail > 0 ? 1 : 0);
