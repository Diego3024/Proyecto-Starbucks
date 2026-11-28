<?php
/**
 * Playbooks ejecutivos de contingencia y escenarios de demanda para el Asesor IA.
 * - Distingue consultas históricas de cifras vs. preguntas de contingencia/simulación.
 * - Soporta 8 dominios (incluyendo alta demanda, seguridad, tributario, proveedores, apps delivery, ciberseguridad).
 * - Combina múltiples playbooks cuando el usuario plantea crisis compuestas (ej. "paro y corte de agua").
 * - Sin sedes escritas a mano: se adapta a las sedes/almacenes activos de Dolibarr.
 */

function sb_ai_norm_text($text) {
    $q = mb_strtolower(trim((string) $text), 'UTF-8');
    $q = strtr($q, array(
        'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n'
    ));
    return $q;
}

/**
 * Detecta si la pregunta pide una cifra histórica puntual (y NO una simulación ni plan de acción).
 */
function sb_ai_is_historical_data_query($question) {
    $q = sb_ai_norm_text($question);
    // Si tiene verbo/intención explícita de simulación, emergencia o plan de acción, NO es consulta meramente histórica.
    $hasActionIntent = (bool) preg_match(
        '/\b(simula\w*|simule\w*|escenario\s+de\s+contingencia|contingencia|plan\s+de\s+accion|que\s+hago|que\s+hacemos|que\s+hacer|que\s+medidas|que\s+acciones|como\s+actuar|como\s+enfrentar|que\s+pasa\s+si|si\s+ocurre|si\s+hay|si\s+se\s+cae|se\s+cayo|se\s+rompio|se\s+malogro|emergencia|crisis|protocolo|prepararnos|recomiend\w*|deberia\s+tomar|alta\s+direccion)\b/u',
        $q
    );
    if ($hasActionIntent) {
        return false;
    }
    // Patrones de pregunta puramente descriptiva / histórica sobre cifras
    return (bool) preg_match(
        '/\b(cuanto|cuanta|cuantos|cuantas|cual\s+fue|cuales\s+fueron|total\s+de|que\s+vendio|hubo\s+en|cobramos|facturamos|vendimos|registramos|tuvimos)\b/u',
        $q
    );
}

/**
 * Devuelve los dominios de contingencia/escenario aplicables (puede devolver varios en crisis compuestas).
 */
function sb_ai_detect_contingency_domains($question) {
    $q = sb_ai_norm_text($question);
    if ($q === '' || sb_ai_is_historical_data_query($q)) {
        return array();
    }

    $domains = array();

    // 1. Clima y desastres naturales (singular y plural)
    if (preg_match('/\b(nino|fenomeno\s+del?\s+nino|desastre\w*|huayco\w*|huaico\w*|lluvia\w*|inundacion\w*|sismo\w*|terremoto\w*|aluvion\w*|climatic\w*|ola\s+de\s+(calor|frio)|helada\w*)\b/u', $q)) {
        $domains[] = 'clima_desastres';
    }

    // 2. Seguridad física, incendio, sanidad e inocuidad alimentaria
    if (preg_match('/\b(incendio\w*|fuego|robo\w*|roban|asalto\w*|asaltan|extorsion\w*|inseguridad|intoxicacion\w*|contaminad\w*|retiro\s+de\s+lote|brote\s+sanitario|sanitari\w*|pandemia|epidemia|aforo|inocuidad)\b/u', $q)) {
        $domains[] = 'seguridad_sanitaria';
    }

    // 3. Servicios básicos, cadena de frío y equipamiento de tienda
    if (preg_match('/\b(corte\w*\s+de\s+(luz|energia|agua)|apagon\w*|sin\s+(luz|agua|energia)|cadena\s+de\s+frio|refrigerador\w*|congelador\w*|maquina\w*\s+espresso|equipo\w*\s+espresso)\b/u', $q)) {
        $domains[] = 'servicios_cadena_frio';
    }

    // 4. Sistemas TI, pasarelas de pago, apps de delivery y ciberseguridad
    if (preg_match('/\b((caida|falla|cayo|interrupcion)\w*\s+(de\s+|del\s+)?(tpv|pos|dolibarr|yape|mercado\s*pago|smtp|correo|sistema|internet|rappi|pedidos\s*ya)|fuga\s+de\s+datos|ciber\w*|ransomware|hackeo|brecha\s+de\s+seguridad)\b/u', $q)) {
        $domains[] = 'sistemas_ciber_pagos';
    }

    // 5. Entorno nacional, social, tributario y macroeconómico
    if (preg_match('/\b(paro\w*|bloqueo\w*|huelga\w*|protesta\w*|manifestacion\w*|igv|impuesto\w*|tributari\w*|sunat|inflacion|tipo\s+de\s+cambio|dolar|recesion)\b/u', $q)) {
        $domains[] = 'entorno_nacional_tributario';
    }

    // 6. Cadena de suministro, proveedores y logística global
    if (preg_match('/\b(quiebra\s+de\s+proveedor\w*|proveedor\w*(?:\s+\w+){0,3}\s+(quiebr\w*|incumpl\w*|fall\w*|no\s+entrega)|desabastecimiento|alza\s+(de\s+|del\s+|global\s+de\s+)?(cafe|leche|lacteo\w*|insumo\w*)|puerto\w*|importacion\w*|flete\w*|aduana\w*|crisis\s+logistica)\b/u', $q)) {
        $domains[] = 'cadena_suministro_global';
    }

    // 7. Operación de sede, cierre total/parcial y personal
    if (preg_match('/\b(cierre\s+(total|temporal|parcial)|cerrar\s+(una\s+|la\s+)?sede|ausentismo|falta\s+de\s+personal|rotacion\s+de\s+personal|huelga\s+de\s+personal)\b/u', $q)) {
        $domains[] = 'operacion_cierre_personal';
    }

    // 8. Alta demanda, campañas comerciales, competencia y reputación
    if (preg_match('/\b(navidad|fiestas\s+patrias|dia\s+de\s+la\s+madre|cyber|alta\s+demanda|campana\s+fuerte|apertura\s+de\s+sede|reputacion\w*|boicot|viral\s+negativo|competencia\s+agresiva|guerra\s+de\s+precios)\b/u', $q)) {
        $domains[] = 'mercado_alta_demanda';
    }

    return array_values(array_unique($domains));
}

function sb_ai_is_contingency_question($question) {
    $q = sb_ai_norm_text($question);
    if ($q === '' || sb_ai_is_historical_data_query($q)) {
        return false;
    }
    if (!empty(sb_ai_detect_contingency_domains($q))) {
        return true;
    }
    return (bool) preg_match('/\b(contingencia\w*|simula\w*|emergencia\w*|plan\s+de\s+continuidad|escenario\s+de\s+riesgo)\b/u', $q);
}

function sb_ai_contingency_playbook($question, $scenario = null) {
    $domains = sb_ai_detect_contingency_domains($question);

    $base = "MODO SIMULACIÓN Y CONTINGENCIA EMPRESARIAL (STARBUCKS PERÚ — RETAIL DE CAFETERÍA):\n"
        . "REGLAS ESTRICTAS DE REALISMO Y ALCANCE:\n"
        . "1. Recomienda ÚNICAMENTE acciones operativas, financieras, comerciales o tecnológicas realistas para una cadena retail de cafeterías operando sobre Dolibarr ERP y tienda web.\n"
        . "2. PROHIBIDO sugerir actividades fuera del giro del negocio (NUNCA proponer plantar cultivos propios, crear fábricas de lácteos, construir represas ni soluciones irrealistas).\n"
        . "3. NO inventes nombres de sedes ni números fijos de locales; refiérete a las sedes/almacenes activos de Dolibarr o a la sede seleccionada en el escenario.\n"
        . "4. Estructura obligatoria por horizonte y área: Inmediato (0–72 horas), Táctico (1–4 semanas) y Continuidad (1–3 meses), diferenciando Alta dirección, Área operativa y Área técnica.\n"
        . "5. Cada recomendación debe incluir un KPI medible y realista (ej. días de cobertura, % de merma, margen bruto %, disponibilidad TPV %, cumplimiento OTIF %, liquidez en días, ticket promedio).\n"
        . "6. Si el usuario pregunta por un escenario simulado, usa EXACTAMENTE las cifras del escenario proporcionado y distingue claramente qué valores son simulados y cuáles son históricos.\n";

    if (is_array($scenario) && !empty($scenario['name'])) {
        $base .= "\nESCENARIO ACTIVO VERIFICADO EN EL SIMULADOR (USA ESTAS CIFRAS EXACTAS, NO LAS REEMPLACES):\n"
            . "- Escenario: " . $scenario['name'] . "\n"
            . "- Sede / Alcance: " . ($scenario['sedeLabel'] ?? 'Todas las sedes activas') . "\n"
            . "- Base de comparación: " . ($scenario['baseLabel'] ?? 'Últimos 30 días') . "\n"
            . "- Supuestos aplicados: ventas " . ($scenario['volPct'] ?? 0) . "%, ticket " . ($scenario['ticketPct'] ?? 0)
            . "%, costo insumos " . ($scenario['costPct'] ?? 0) . "%, delivery " . ($scenario['delivPct'] ?? 0) . "%\n"
            . "- Venta base (30 d): S/ " . number_format((float) ($scenario['baseSales'] ?? 0), 0, '.', ',')
            . " -> Venta simulada: S/ " . number_format((float) ($scenario['simSales'] ?? 0), 0, '.', ',') . "\n"
            . "- Contribución base (30 d): S/ " . number_format((float) ($scenario['baseContrib'] ?? 0), 0, '.', ',')
            . " -> Contribución simulada: S/ " . number_format((float) ($scenario['simContrib'] ?? 0), 0, '.', ',')
            . " (margen simulado: " . number_format((float) ($scenario['simMargin'] ?? 0), 1, '.', '') . "%)\n";
    }

    $guides = array(
        'clima_desastres' =>
            "GUÍA CLIMA Y DESASTRES NATURALES (El Niño, lluvias, huaycos, sismos, olas de calor):\n"
            . "- Alta dirección: activar comité de crisis, priorizar seguridad de colaboradores/clientes (protocolo INDECI), horarios reducidos o cierre preventivo en sedes afectadas y renegociar plazos con proveedores.\n"
            . "- Área operativa: redistribuir stock entre almacenes activos en Dolibarr, pasar a menú esencial de alta rotación (top 15 SKU) para bajar merma <= 1.5%, aumentar buffer de stock Clase A a 21 días; en ola de calor reforzar bebidas frías y hielo.\n"
            . "- Área técnica: verificar respaldos externos de Dolibarr (RPO <= 24 h), autonomía de UPS y monitoreo de pagos/SMTP.\n",

        'seguridad_sanitaria' =>
            "GUÍA SEGURIDAD FÍSICA, INCENDIO, ROBOS E INOCUIDAD SANITARIA:\n"
            . "- Incendio: evacuación inmediata (INDECI/Bomberos), corte de energía/gas, cierre total seguro (-100% en la sede afectada), activación de seguro y derivación de demanda a sedes cercanas.\n"
            . "- Robo/asalto: priorizar integridad física, arqueo inmediato en Dolibarr (Caja/TPV), reducir efectivo en caja aumentando pagos digitales (Yape/tarjeta), denuncia policial y refuerzo de vigilancia.\n"
            . "- Intoxicación / lote contaminado / brote sanitario: cuarentena y retiro inmediato del lote afectado usando trazabilidad de lotes en Dolibarr (Vencimientos/Kárdex), suspensión del proveedor involucrado, auditoría DIGESA/BPM y comunicación transparente a clientes.\n",

        'servicios_cadena_frio' =>
            "GUÍA CORTES DE ENERGÍA/AGUA, CADENA DE FRÍO Y EQUIPOS:\n"
            . "- Corte de luz o falla de refrigeradora/congeladora: registrar temperaturas, trasladar lácteos y perecederos críticos a almacenes cercanos con frío operativo en < 2 horas, activar menú sin lácteos/bajo consumo eléctrico y registrar merma en Dolibarr.\n"
            . "- Corte de agua o falla de máquina espresso: activar reserva de agua tratada o cerrar temporalmente preparación de bebidas calientes priorizando cold brew/envasados hasta restablecer salubridad y mantenimiento técnico.\n",

        'sistemas_ciber_pagos' =>
            "GUÍA CAÍDA DE TPV/DOLIBARR/PAGOS/APPS DELIVERY Y FUGA DE DATOS:\n"
            . "- Caída de TPV, Yape, Mercado Pago o SMTP: activar contingencia de cobro alterno (efectivo/POS físico), emitir comprobantes de contingencia y conciliar posteriormente en Área técnica → Consistencia y Pagos (meta 100%).\n"
            . "- Caída de Rappi/PedidosYa: redirigir demanda al canal propio (Tienda Web + recojo en tienda) con promoción puntual de retiro en local.\n"
            . "- Fuga de datos / ciberincidente: revocar credenciales/tokens inmediatamente, aislar servidor afectado, auditar logs de acceso, restaurar desde respaldo limpio y notificar conforme a la Ley de Protección de Datos Personales.\n",

        'entorno_nacional_tributario' =>
            "GUÍA ENTORNO NACIONAL (PAROS, BLOQUEOS, ALZA DE IGV/IMPUESTOS, MACRO):\n"
            . "- Paros y bloqueos: ajustar turnos según acceso seguro del personal, activar entregas de última milla locales y priorizar stock de insumos no perecederos.\n"
            . "- Subida de IGV o cambios tributarios/inflación: recalcular precios netos vs. brutos en Dolibarr, revisar elasticidad por categoría (evitar trasladar 100% en productos sensibles), impulsar combos de alto margen y proteger margen bruto >= 55%.\n",

        'cadena_suministro_global' =>
            "GUÍA CADENA DE SUMINISTRO (QUIEBRA DE PROVEEDOR, ALZA DE CAFÉ/LÁCTEOS, PUERTOS):\n"
            . "- Quiebra o incumplimiento de proveedor crítico: activar proveedor alterno precalificado en Dolibarr (Terceros/Pedidos a proveedor), autorizar compra de emergencia controlada y asegurar cobertura >= 15 días en insumos Clase A.\n"
            . "- Alza global de café/lácteos o crisis portuaria: contratos de precio fijo a 60–90 días, sustitución temporal de SKU de bajo margen y control estricto de merma y recetas.\n",

        'operacion_cierre_personal' =>
            "GUÍA OPERACIÓN DE SEDE, CIERRE TOTAL/PARCIAL Y PERSONAL:\n"
            . "- Cierre total temporal de una sede (-100% en esa sede): reasignar personal y stock perecedero a sedes operativas cercanas, informar en la tienda web el cierre temporal y monitorear umbral de reapertura.\n"
            . "- Ausentismo alto: turnos multifunción, simplificación del menú a productos rápidos y redistribución de baristas entre locales.\n",

        'mercado_alta_demanda' =>
            "GUÍA ALTA DEMANDA (NAVIDAD, FIESTAS PATRIAS, CAMPAÑAS, APERTURA) Y COMPETENCIA/REPUTACIÓN:\n"
            . "- Alta demanda (+25% a +60%): incrementar stock de seguridad Clase A y envases 15 días antes (Cobertura en Anticipar), reforzar turnos en horas pico, activar pre-pedidos web y prevenir quiebres de stock (meta < 2%).\n"
            . "- Competencia agresiva o crisis reputacional: evitar guerra de precios destructiva, lanzar combos de fidelización para clientes recurrentes, activar respuesta rápida en Tickets/CSAT (resolución < 24 h) y auditoría de calidad.\n",
    );

    if (empty($domains)) {
        $base .= "\nAPLICA PRINCIPIOS GENERALES DE CONTINUIDAD DE NEGOCIO RETAIL:\n"
            . "- Alta dirección: liquidez (días de caja), ajuste de costos variables y priorización de sedes.\n"
            . "- Área operativa: cobertura de stock Clase A, control de merma y redistribución entre almacenes.\n"
            . "- Área técnica: disponibilidad de Dolibarr/TPV/web y conciliación de comprobantes.\n";
    } else {
        $base .= "\nDOMINIOS ACTIVADOS (" . implode(', ', $domains) . "):\n";
        foreach ($domains as $d) {
            if (isset($guides[$d])) {
                $base .= "\n" . $guides[$d];
            }
        }
        if (count($domains) > 1) {
            $base .= "\nNOTA DE CRISIS COMPUESTA: El usuario combina múltiples riesgos (" . implode(' + ', $domains)
                . "). Prioriza primero seguridad/operación crítica y coordina las medidas de ambos frentes sin contradicciones.\n";
        }
    }

    return $base;
}
