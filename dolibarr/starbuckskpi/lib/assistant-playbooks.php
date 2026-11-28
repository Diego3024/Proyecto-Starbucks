<?php
/**
 * Matriz integral de contingencias y gestión de riesgos para Starbucks Perú (retail cafeterías).
 * Inyecta únicamente los playbooks relevantes a la consulta para mantener bajo consumo de tokens
 * y garantizar respuestas realistas, ejecutables y medibles por área y horizonte.
 */
function sb_ai_is_contingency_question($question){
    $q=sb_ai_text($question);
    return (bool)preg_match(
        '/\b(nino|fenomeno|desastre\w*|huayco\w*|huaico\w*|lluvia\w*|inundacion\w*|sismo\w*|terremoto\w*|tsunami|incendio|bloqueo\w*|paro\w*|protesta\w*|huelga\w*|contingencia\w*|crisis|emergencia\w*|escasez|desabastec\w*|simul\w*|escenario\w*|pandemia|epidemia|brote|aforo|inflacion|dolar|tipo de cambio|arancel\w*|guerra|recesion|competencia|boicot|viral|reputacion\w*|fraude|robo|ciberataque|hackeo|caida|apagon|cortes?|aver[ií]a\w*|falla\w*|ausentismo|rotacion|merma\w*|sanitari\w*|digesa|sunat|municipal\w*|ola de calor|sequia|helada|puerto|aduana|importacion\w*|flete\w*|yape|plin|rappi|pedidosya)\b|corte de (?:luz|energia|agua|internet)|cadena de frio/u',
        $q
    );
}

function sb_ai_contingency_playbook($question){
    $q=sb_ai_text($question);
    $blocks=[];

    // Regla universal para cualquier escenario interno, nacional, global o imprevisto
    $blocks[]='MARCO DE CONTINGENCIAS (RETAIL CAFETERÍAS PERÚ): Somos una operación retail de cafeterías con 7 sedes en Lima (Miraflores, San Isidro, Surco, Centro, San Miguel, La Molina, Los Olivos) y 5 en provincias (Piura, Trujillo, Chiclayo, Arequipa, Cusco). PROHIBIDO proponer acciones fuera del giro retail (nunca sugerir plantar cultivos propios, agricultura, fábricas propias, generar electricidad industrial ni vender productos vencidos). Estructura tu respuesta en 3 horizontes: Inmediato (0-72 h), Táctico (1-4 semanas) y Continuidad (1-3 meses), diferenciando acciones por área (Alta dirección, Área operativa, Área técnica y Anticipar). Cada acción clave debe indicar: responsable sugerido, plazo, KPI medible (días de cobertura, tasa de quiebre %, margen bruto %, merma %, disponibilidad TPV %, SLA reposición o liquidez en días) y criterio claro de activación o reversión.';

    // 1. Clima y desastres naturales en Perú (El Niño, lluvias, huaycos, sismos, ola de calor)
    if(preg_match('/\b(nino|fenomeno|desastre|huayco|huaico|lluvia|inundacion|sismo|terremoto|tsunami|clima|ola de calor|frio extremo)\b/u',$q)){
        $blocks[]='PLAYBOOK CLIMA/DESASTRES PERÚ: Priorizar seguridad de colaboradores y clientes (protocolo INDECI, cierre preventivo si hay inundación o daño estructural). Alta dirección: activar fondo de contingencia, renegociar plazos con proveedores y autorizar compras locales de respaldo en Piura/Trujillo/Chiclayo. Operativa: elevar stock de seguridad clase A a 21 días, redistribuir inventario entre los 7 almacenes de Lima, activar menú reducido de alta rotación (top 15 SKU) o ajustar mix frío/caliente ante olas de calor. Técnica: respaldos diarios de Dolibarr fuera de sede, contingencia 4G/UPS para TPV/Yape. Anticipar: monitorear cobertura diaria por almacén; criterio de reversión tras 7 días sin bloqueos ni alertas.';
    }

    // 2. Riesgos internos de la empresa (equipos, cadena de frío, personal, inocuidad, fraude, TI/pagos)
    if(preg_match('/\b(intern\w*|equipo\w*|maquina\w*|espresso|refriger|cadena de frio|personal|barista|ausentismo|rotacion|huelga|turno|inocuidad|digesa|vencid|merma|fraude|descuadre|caja|tpv|dolibarr|servidor|smtp|correo|ciberataque|hackeo|pasarela|yape|plin|caida)\b/u',$q)){
        $blocks[]='PLAYBOOK RIESGOS INTERNOS/TI: Ante falla de equipos o cadena de frío: trasladar perecibles en <4 h a almacén de Lima con refrigeración activa, descartar producto fuera de rango térmico (0 venta no apta) y activar servicio técnico con SLA <12 h. Ante ausentismo/rotación: reasignar baristas polivalentes entre sedes cercanas de Lima y simplificar menú en horas pico. Ante caída de TPV/Yape/Dolibarr/SMTP: activar modo contingencia de cobro, conciliar 100% de comprobantes al restablecer y auditar cola en Área técnica. Ante fraude/descuadre: arqueo sorpresivo, segregación de funciones y revisión de kárdex y consistencia.';
    }

    // 3. Riesgos nacionales Perú (paros, bloqueos, cortes luz/agua, regulación, inflación/tipo de cambio)
    if(preg_match('/\b(pais|nacional|peru|paro|protesta|bloqueo|carretera|corte|apagon|luz|energia|agua|sedapal|sunat|municipal|tributar|laboral|rmv|inflacion|dolar|tipo de cambio)\b/u',$q)){
        $blocks[]='PLAYBOOK ENTORNO NACIONAL PERÚ: Ante paros/bloqueos: ajustar horarios a franjas seguras, reforzar delivery en zonas habilitadas y usar rutas/proveedores alternos. Ante cortes de luz/agua >12 h: desviar tráfico a sedes vecinas de Lima con servicio activo y proteger cadena de frío (merma <=3%). Ante cambios tributarios/laborales o inflación local: actualizar costos PMP en Dolibarr, revisar elasticidad de combos y optimizar productividad por turno (>=85% de base) sin degradar calidad.';
    }

    // 4. Riesgos globales / macroeconómicos (café internacional, importaciones, pandemia, recesión)
    if(preg_match('/\b(mundo|global|internacional|cafe|arabica|lacteo|insumo|importacion|puerto|aduana|arancel|flete|guerra|sequia|helada|pandemia|epidemia|brote|aforo|recesion|economia)\b/u',$q)){
        $blocks[]='PLAYBOOK RIESGOS GLOBALES/MACRO: Ante alza global de café/lácteos o demoras portuarias: cerrar contratos marco de precio a 60-90 días con proveedores homologados, reforzar estandarización de recetas (desviación <=2%), impulsar productos de mayor margen y actualizar costos en Dolibarr para reflejar margen real (>=99% cobertura de costo). Ante brote sanitario/aforo reducido: priorizar recojo en tienda, tienda web y delivery con protocolos sanitarios y paquetes para casa. Ante recesión: lanzar combos de entrada de alto margen sin destruir ticket promedio.';
    }

    // 5. Riesgos comerciales, competencia, reputación y otros factores (apps delivery, obras)
    if(preg_match('/\b(competencia|precio|mercado|reputacion|viral|redes|queja|reclamo|boicot|rappi|pedidosya|delivery|obra|desvio|centro comercial|otro|inesperado|cisne)\b/u',$q)){
        $blocks[]='PLAYBOOK MERCADO/REPUTACIÓN/OTROS: Ante crisis reputacional: respuesta transparente en <4 h, auditoría interna del incidente en Tickets (CSAT/tiempos de resolución) y acción correctiva verificable. Ante competencia agresiva: diferenciarse con fidelización/recurrencia y experiencia en tienda en vez de guerra de precios destructiva de margen. Ante caída de apps de delivery o cierre de vía por obras: impulsar canal propio (tienda web + recojo en tienda) y redirigir demanda a sedes cercanas midiendo retención semanal.';
    }

    return implode(' ',$blocks);
}
