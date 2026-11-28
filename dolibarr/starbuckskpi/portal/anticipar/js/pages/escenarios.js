/**
 * Simulador integral de contingencias y escenarios de demanda (Anticipar -> Escenarios).
 * - Lee base real en vivo de los últimos 30 días por sede desde SB_PORTAL_BOOTSTRAP.payload.escenariosBase (SQL Dolibarr).
 * - 20 escenarios preconfigurados (operación normal, clima, seguridad/sanidad, sistemas/ciber, nacional/tributario,
 *   proveedores/global, cierre de sede/personal y alta demanda positiva como Navidad/Fiestas Patrias).
 * - Rango de volumen ampliado (-100% cierre total hasta +60% pico de alta demanda).
 * - Renombra automáticamente a "Escenario personalizado" al mover sliders manualmente.
 * - Expone window.SB_ACTIVE_SCENARIO como fuente única de verdad para el Asesor IA, gráfico inline y reporte PDF.
 */
(function () {
  var SB = window.SB || window.SB_APP;
  if (!SB) return;

  var SCENARIOS = [
    {
      id: 'base',
      cat: 'Base',
      label: 'Operación normal (Base)',
      vol: 0, ticket: 0, cost: 0, deliv: 0,
      summary: 'Sin alteraciones extraordinarias; referencia de los últimos 30 días en Dolibarr para la sede seleccionada.',
      actions: [
        ['Alta dirección', 'Mensual', 'Mantener seguimiento de margen bruto y rotación de inventario por sede.', 'Margen bruto >= 55%'],
        ['Área operativa', 'Semanal', 'Asegurar cobertura de productos Clase A y control de mermas.', 'Merma <= 1.5%; cobertura >= 14 días'],
        ['Área técnica', 'Semanal', 'Verificar consistencia de comprobantes y respaldos de Dolibarr.', '0 alertas técnicas'],
        ['Anticipar', 'Quincenal', 'Actualizar demanda proyectada a 14 días y pruebas de estrés.', 'Error diario <= 12%']
      ]
    },
    {
      id: 'navidad_alta_demanda',
      cat: 'Demanda alta',
      label: 'Campaña alta demanda (Navidad / Fiestas Patrias)',
      vol: 35, ticket: 8, cost: 4, deliv: 6,
      summary: 'Pico estacional positivo (+35% tráfico, +8% ticket por packs/regalos) con leve presión en horas extra y reposición.',
      actions: [
        ['Alta dirección', '15 días antes', 'Aprobar presupuesto de inventario estacional y horas pico en sedes de mayor tráfico.', 'Crecimiento venta >= +30%'],
        ['Área operativa', '10 días antes', 'Elevar stock de seguridad Clase A y envases; reforzar turnos en franjas pico.', 'Quiebres < 2%; puntualidad >= 92%'],
        ['Área técnica', '7 días antes', 'Verificar capacidad de TPV, pasarela y tienda web para pre-pedidos.', 'Disponibilidad >= 99.5%'],
        ['Anticipar', 'Diario', 'Monitorear consumo diario vs. proyección para reponer antes de agotamiento.', 'Cobertura >= 10 días']
      ]
    },
    {
      id: 'apertura_sede',
      cat: 'Demanda alta',
      label: 'Apertura / Relanzamiento de sede',
      vol: 25, ticket: 5, cost: 6, deliv: 5,
      summary: 'Incremento por lanzamiento comercial (+25% ventas) con costos iniciales de abastecimiento y capacitación.',
      actions: [
        ['Alta dirección', '0–30 días', 'Definir metas de punto de equilibrio y campañas locales de captación.', 'Retención mes 2 >= 20%'],
        ['Área operativa', '0–14 días', 'Asegurar abastecimiento diario desde almacén central y control de mermas iniciales.', 'Merma <= 2.0%'],
        ['Área técnica', 'Previo', 'Dar de alta almacén en Dolibarr, TPV y enlace con tienda web.', '100% comprobantes conciliados'],
        ['Anticipar', 'Semanal', 'Medir curva de maduración de demanda y recurrencia.', 'Recurrencia >= 10%']
      ]
    },
    {
      id: 'nino_moderado',
      cat: 'Clima',
      label: 'Fenómeno El Niño — Moderado',
      vol: -14, ticket: -3, cost: 10, deliv: 8,
      summary: 'Lluvias intensas e interrupciones parciales de despacho (+10% costo insumos, -14% tráfico en tiendas).',
      actions: [
        ['Alta dirección', '0–72 h', 'Activar comité de contingencia, proteger liquidez y renegociar plazos con proveedores.', 'Liquidez >= 30 días'],
        ['Área operativa', '0–72 h', 'Aumentar buffer de insumos Clase A a 21 días y priorizar recetas de alta rotación.', 'Stock Clase A >= 21 días'],
        ['Área técnica', '0–48 h', 'Verificar respaldos externos de Dolibarr y disponibilidad de TPV/tienda web.', 'Disponibilidad >= 99%'],
        ['Anticipar', 'Diario', 'Revisar desvíos de demanda y cobertura por almacén activo.', 'Alertas atendidas < 24 h']
      ]
    },
    {
      id: 'nino_severo',
      cat: 'Clima',
      label: 'Fenómeno El Niño — Severo (Huaycos)',
      vol: -28, ticket: -6, cost: 22, deliv: 18,
      summary: 'Bloqueo de carreteras, interrupción de abastecimiento (+22% costo), caída de tráfico (-28%) y sobrecosto logístico.',
      actions: [
        ['Alta dirección', '0–48 h', 'Activar protocolo INDECI, definir horarios reducidos o cierre seguro en sedes inundadas y renegociar proveedores.', '0 incidentes; costo variable -15%'],
        ['Área operativa', '0–72 h', 'Redistribuir stock entre almacenes activos de Dolibarr y reducir menú al top 15 SKU esenciales.', 'Merma <= 1.5%; cobertura >= 15 días'],
        ['Área técnica', '0–24 h', 'Respaldo externo automático de Dolibarr, autonomía UPS y monitoreo de pagos/SMTP.', 'RPO <= 24 h; conciliación 100%'],
        ['Anticipar', 'Diario', 'Recalcular punto de equilibrio semanal y criterio de reapertura por sede.', 'Reversión tras 7 días estables']
      ]
    },
    {
      id: 'sismo_fuerte',
      cat: 'Clima',
      label: 'Sismo fuerte / Emergencia estructural',
      vol: -45, ticket: -5, cost: 12, deliv: 15,
      summary: 'Evacuación inmediata, inspección estructural obligatoria y operación reducida temporalmente.',
      actions: [
        ['Alta dirección', '0–24 h', 'Priorizar integridad de personal/clientes, inspección INDECI y plan de reapertura escalonada.', '100% sedes inspeccionadas'],
        ['Área operativa', '0–48 h', 'Asegurar cadena de frío y trasladar perecederos desde sedes inhabilitadas a almacenes operativos.', 'Pérdida inventario < 3%'],
        ['Área técnica', '0–24 h', 'Verificar integridad de BD MariaDB/Dolibarr y restaurar desde respaldo si hubo corte.', 'Integridad BD 100%'],
        ['Anticipar', 'Diario', 'Simular recuperación progresiva de ventas por sede operativa.', 'Seguimiento diario']
      ]
    },
    {
      id: 'ola_calor',
      cat: 'Clima',
      label: 'Ola de calor extrema',
      vol: 8, ticket: 4, cost: 5, deliv: 6,
      summary: 'Desplazamiento fuerte de demanda hacia bebidas frías, hielo y delivery; leve alza eléctrica y refrigeración.',
      actions: [
        ['Alta dirección', '0–72 h', 'Impulsar campañas de bebidas frías/Frappuccino y validar costo energético de equipos.', 'Venta bebidas frías +20%'],
        ['Área operativa', '0–48 h', 'Aumentar stock de hielo, vasos fríos, leches y mantenimiento preventivo de refrigeración.', '0 quiebres en bebidas frías'],
        ['Área técnica', 'Semanal', 'Monitorear carga de pedidos web y tiempos de preparación en horas pico.', 'Tiempo respuesta web < 2 s'],
        ['Anticipar', 'Semanal', 'Ajustar mix de proyección de demanda por categoría fría vs. caliente.', 'Error proyección <= 10%']
      ]
    },
    {
      id: 'incendio_cierre_total',
      cat: 'Seguridad',
      label: 'Incendio / Cierre total temporal de sede (-100%)',
      vol: -100, ticket: 0, cost: 0, deliv: 0,
      summary: 'Cierre operativo total (-100% en la sede afectada) por incendio o clausura temporal; derivación de demanda y personal.',
      actions: [
        ['Alta dirección', '0–12 h', 'Evacuación total (Bomberos/INDECI), activar seguro patrimonial y comunicar cierre temporal.', '0 lesionados; cobertura seguro'],
        ['Área operativa', '0–48 h', 'Reasignar baristas y transferir stock intacto a almacenes operativos cercanos en Dolibarr.', '100% personal reubicado'],
        ['Área técnica', '0–24 h', 'Deshabilitar sede en tienda web (locales) para redirigir pedidos a tiendas activas.', '0 pedidos huérfanos'],
        ['Anticipar', 'Semanal', 'Estimar costo de inactividad y cronograma de reapertura segura.', 'Umbral de reapertura definido']
      ]
    },
    {
      id: 'robo_asalto',
      cat: 'Seguridad',
      label: 'Robo / Asalto / Inseguridad local',
      vol: -15, ticket: -2, cost: 6, deliv: 5,
      summary: 'Impacto en tráfico nocturno (-15%), pérdida de efectivo/equipos y refuerzo de seguridad física.',
      actions: [
        ['Alta dirección', '0–24 h', 'Priorizar seguridad del equipo, denuncia policial, ajustar horario nocturno y reforzar vigilancia.', '0 incidentes recurrentes'],
        ['Área operativa', '0–24 h', 'Arqueo inmediato en Caja/TPV de Dolibarr y reducir tope de efectivo promoviendo pagos digitales.', 'Pagos digitales >= 85%'],
        ['Área técnica', '0–48 h', 'Revisar respaldos de cámaras/registros TPV y bloquear accesos de equipos sustraídos.', 'Accesos revocados < 1 h'],
        ['Anticipar', 'Semanal', 'Evaluar impacto en franja nocturna vs. canal delivery/web.', 'Recuperación tráfico >= 90%']
      ]
    },
    {
      id: 'intoxicacion_lote',
      cat: 'Sanidad',
      label: 'Intoxicación / Retiro de lote contaminado',
      vol: -30, ticket: -5, cost: 14, deliv: 4,
      summary: 'Retiro preventivo de lote, auditoría sanitaria (DIGESA/BPM) y caída temporal de confianza (-30%).',
      actions: [
        ['Alta dirección', '0–12 h', 'Activar protocolo de crisis sanitaria, atención directa a afectados y auditoría BPM/DIGESA.', '100% casos atendidos < 24 h'],
        ['Área operativa', '0–6 h', 'Cuarentena y retiro inmediato del lote usando Vencimientos y Kárdex en Dolibarr; suspender proveedor.', '100% lote retirado < 6 h'],
        ['Área técnica', '0–12 h', 'Trazabilidad completa de ventas asociadas al lote afectado en Dolibarr y bloqueo de SKU en web.', 'Trazabilidad 100%'],
        ['Anticipar', 'Semanal', 'Monitorear recuperación de recurrencia y reclamos en Tickets/CSAT.', 'CSAT >= 85% en 4 semanas']
      ]
    },
    {
      id: 'brote_sanitario',
      cat: 'Sanidad',
      label: 'Brote sanitario / Reducción de aforo',
      vol: -25, ticket: 4, cost: 8, deliv: 16,
      summary: 'Restricción de aforo presencial (-25% visitas) con migración parcial a delivery y recojo en tienda.',
      actions: [
        ['Alta dirección', '0–72 h', 'Migrar foco comercial a recojo sin contacto y delivery propio; ajustar costos fijos.', 'Participación web/recojo >= 40%'],
        ['Área operativa', '0–48 h', 'Reforzar protocolos de bioseguridad y empaques sellados para llevar.', 'Cumplimiento protocolo 100%'],
        ['Área técnica', '0–48 h', 'Asegurar estabilidad de tienda web y notificaciones de pedido listo.', 'Disponibilidad web >= 99.5%'],
        ['Anticipar', 'Semanal', 'Seguir tasa de abandono de clientes presenciales y conversión digital.', 'Retención >= 75%']
      ]
    },
    {
      id: 'corte_energia_frio',
      cat: 'Servicios',
      label: 'Corte de energía / agua o falla de cadena de frío',
      vol: -22, ticket: -4, cost: 15, deliv: 4,
      summary: 'Riesgo de pérdida de lácteos/perecederos por falla eléctrica o de refrigeradora y parada de equipos.',
      actions: [
        ['Alta dirección', '0–12 h', 'Autorizar cierre temporal de preparación si falta agua potable y activar mantenimiento urgente.', 'Cumplimiento sanitario 100%'],
        ['Área operativa', '0–2 h', 'Controlar temperaturas, trasladar perecederos a almacén cercano con frío y activar menú sin lácteos.', 'Merma por frío <= 2%'],
        ['Área técnica', '0–4 h', 'Verificar UPS en TPV/servidor local y cierre limpio de base de datos Dolibarr.', '0 corrupción de datos'],
        ['Anticipar', 'Diario', 'Registrar mermas extraordinarias para ajustar compras de reposición.', 'Registro 100% actualizado']
      ]
    },
    {
      id: 'caida_sistemas_pagos',
      cat: 'TI / Ciber',
      label: 'Caída de TPV, Dolibarr, Yape o SMTP',
      vol: -18, ticket: -3, cost: 2, deliv: 3,
      summary: 'Interrupción de cobros digitales, facturación TPV o envío automático de comprobantes.',
      actions: [
        ['Alta dirección', '0–4 h', 'Activar contingencia de cobro alterno (efectivo/POS físico) y comunicación clara en caja.', 'Continuidad venta >= 80%'],
        ['Área operativa', '0–4 h', 'Emitir comprobantes de contingencia y registrar arqueo manual para carga posterior.', '0 diferencias de caja'],
        ['Área técnica', '0–2 h', 'Diagnosticar Apache/MariaDB/SMTP/webhook, restaurar servicio y conciliar en Área técnica.', 'MTTR <= 2 h; conciliación 100%'],
        ['Anticipar', 'Diario', 'Auditar en Consistencia y Pagos que no queden comprobantes sin asignar.', '0 alertas técnicas']
      ]
    },
    {
      id: 'caida_apps_delivery',
      cat: 'TI / Ciber',
      label: 'Caída de Rappi / PedidosYa',
      vol: -12, ticket: 2, cost: 0, deliv: -25,
      summary: 'Interrupción de agregadores externos (-12% ventas totales, ahorro temporal de comisiones) con oportunidad de migración a canal propio.',
      actions: [
        ['Alta dirección', '0–12 h', 'Activar promoción puntual de recojo en tienda y pedido directo en la Tienda Web.', 'Migración a web >= 30%'],
        ['Área operativa', '0–12 h', 'Reasignar capacidad de empaque delivery a atención rápida en barra y recojo.', 'Puntualidad >= 95%'],
        ['Área técnica', '0–4 h', 'Monitorear tráfico adicional en la Tienda Web y sincronización storefront.php.', 'Disponibilidad >= 99.5%'],
        ['Anticipar', 'Semanal', 'Medir clientes captados en canal propio con menor costo de comisión.', 'Ahorro comisión >= 4 pp']
      ]
    },
    {
      id: 'fuga_datos',
      cat: 'TI / Ciber',
      label: 'Fuga de datos / Ciberincidente',
      vol: -16, ticket: -2, cost: 8, deliv: 2,
      summary: 'Incidente de seguridad informática o exposición de datos; requiere contención, auditoría y cumplimiento legal.',
      actions: [
        ['Alta dirección', '0–12 h', 'Activar comité legal/TI, notificación conforme a Ley de Protección de Datos y comunicado transparente.', 'Notificación dentro de plazo legal'],
        ['Área operativa', '0–24 h', 'Rotar contraseñas de usuarios TPV/Dolibarr y validar accesos por rol.', '100% credenciales rotadas'],
        ['Área técnica', '0–4 h', 'Revocar API keys/tokens, aislar servicio, auditar logs y restaurar respaldo limpio.', 'Contención <= 4 h'],
        ['Anticipar', 'Semanal', 'Monitorear confianza de clientes web y tickets de reclamos.', 'Resolución tickets < 24 h']
      ]
    },
    {
      id: 'paro_bloqueo',
      cat: 'Nacional',
      label: 'Paro social / Bloqueo de vías',
      vol: -20, ticket: -3, cost: 12, deliv: 14,
      summary: 'Restricción de tránsito urbano e interprovincial, ausentismo por transporte y retrasos de proveedores.',
      actions: [
        ['Alta dirección', '0–24 h', 'Autorizar horarios flexibles seguros y evaluar cierre preventivo en zonas de conflicto.', '0 incidentes de personal'],
        ['Área operativa', '0–48 h', 'Priorizar stock de insumos no perecederos y redistribuir personal según cercanía a sedes.', 'Cobertura turnos >= 85%'],
        ['Área técnica', '0–24 h', 'Actualizar horarios de atención en la tienda web en tiempo real.', 'Información actualizada < 1 h'],
        ['Anticipar', 'Diario', 'Monitorear caída por sede y activar recuperación al levantarse bloqueos.', 'Seguimiento diario']
      ]
    },
    {
      id: 'alza_igv_tributario',
      cat: 'Nacional',
      label: 'Subida de IGV / Cambio tributario',
      vol: -8, ticket: 3, cost: 6, deliv: 4,
      summary: 'Mayor presión fiscal y ajuste de precios en la cadena; riesgo de elasticidad negativa en tráfico (-8%).',
      actions: [
        ['Alta dirección', '0–15 días', 'Evaluar elasticidad por categoría sin trasladar 100% a productos gancho; lanzar combos de valor.', 'Margen bruto >= 55%'],
        ['Área operativa', '0–15 días', 'Optimizar recetas, porciones y mermas para absorber parte del sobrecosto.', 'Merma <= 1.2%'],
        ['Área técnica', '0–7 días', 'Actualizar tasas impositivas en Dolibarr y validar cálculo de impuestos en TPV y facturas.', '100% comprobantes consistentes'],
        ['Anticipar', 'Mensual', 'Comparar ticket promedio y frecuencia tras el ajuste de precios.', 'Retención >= 90%']
      ]
    },
    {
      id: 'quiebra_proveedor',
      cat: 'Suministro',
      label: 'Quiebra / Incumplimiento de proveedor crítico',
      vol: -10, ticket: -1, cost: 16, deliv: 3,
      summary: 'Corte súbito de suministro de lácteos, café o panadería (+16% costo de compra de emergencia).',
      actions: [
        ['Alta dirección', '0–48 h', 'Activar proveedor alterno precalificado y aprobar compras de emergencia con techo de margen.', 'Cobertura >= 15 días'],
        ['Área operativa', '0–48 h', 'Redistribuir existencias actuales entre almacenes y sustituir temporalmente SKU afectados.', 'Quiebres Clase A <= 3%'],
        ['Área técnica', '0–24 h', 'Registrar nuevo proveedor y costos actualizados en Dolibarr (Terceros/Pedidos).', 'OTIF alterno >= 90%'],
        ['Anticipar', 'Semanal', 'Monitorear impacto en margen bruto y diversificar proveedores (regla 70/30).', 'Dependencia máx <= 70%']
      ]
    },
    {
      id: 'alza_cafe_lacteos',
      cat: 'Suministro',
      label: 'Alza global de café / lácteos (+18%)',
      vol: -5, ticket: 4, cost: 18, deliv: 2,
      summary: 'Encarecimiento internacional de granos de café y lácteos (+18% costo de insumos) presionando el margen bruto.',
      actions: [
        ['Alta dirección', '0–30 días', 'Negociar contratos a precio fijo 60–90 días y reajustar combos hacia bebidas de mayor margen.', 'Margen bruto >= 52%'],
        ['Área operativa', '0–14 días', 'Reforzar calibración de recetas y control estricto de merma de leche y café.', 'Merma <= 1.0%'],
        ['Área técnica', '0–7 días', 'Actualizar costos de compra en llx_product para que Rentabilidad refleje el margen real.', 'Cobertura costos >= 98%'],
        ['Anticipar', 'Mensual', 'Simular sensibilidad de margen por categoría ante nuevas alzas.', 'Revisión mensual']
      ]
    },
    {
      id: 'crisis_importacion',
      cat: 'Suministro',
      label: 'Crisis logística de importación / Puertos',
      vol: -9, ticket: -1, cost: 14, deliv: 6,
      summary: 'Retrasos aduaneros y fletes altos afectando café importado, jarabes y merchandising.',
      actions: [
        ['Alta dirección', '0–15 días', 'Aumentar horizonte de compra anticipada a 45 días y evaluar sustitutos locales de empaque.', 'Stock importado >= 30 días'],
        ['Área operativa', '0–15 días', 'Racionar jarabes/merchandising de baja existencia priorizando sedes de mayor rotación.', 'Quiebres < 4%'],
        ['Área técnica', 'Semanal', 'Seguir órdenes de compra abiertas en Área operativa → Pedidos.', 'Seguimiento 100% órdenes'],
        ['Anticipar', 'Semanal', 'Recalcular cobertura proyectada a 30 días por almacén.', 'Alertas tempranas activas']
      ]
    },
    {
      id: 'ausentismo_espresso',
      cat: 'Operación',
      label: 'Ausentismo alto / Falla de equipo espresso',
      vol: -16, ticket: -3, cost: 4, deliv: 2,
      summary: 'Menor capacidad de atención por falta de baristas o avería de máquina principal en hora pico.',
      actions: [
        ['Alta dirección', '0–24 h', 'Aprobar cobertura con personal volante entre sedes y servicio técnico prioritario.', 'Tiempo reparación <= 24 h'],
        ['Área operativa', '0–12 h', 'Simplificar menú a bebidas rápidas/frías y redistribuir turnos multifunción.', 'Tiempo entrega <= 6 min'],
        ['Área técnica', '0–24 h', 'Registrar incidencia en Tickets de Dolibarr y activar mantenimiento preventivo.', 'MTTR equipos <= 24 h'],
        ['Anticipar', 'Semanal', 'Revisar brecha de dotación vs. demanda por franja horaria.', 'Productividad >= 85%']
      ]
    },
    {
      id: 'competencia_agresiva',
      cat: 'Mercado',
      label: 'Competencia agresiva / Guerra de precios',
      vol: -14, ticket: -6, cost: 2, deliv: 5,
      summary: 'Entrada o descuentos agresivos de competidores cercanos (-14% tráfico, presión sobre ticket).',
      actions: [
        ['Alta dirección', '0–15 días', 'Evitar recortes lineales de precio; lanzar combos de valor y beneficios a clientes recurrentes.', 'Margen bruto >= 54%'],
        ['Área operativa', '0–14 días', 'Elevar velocidad de atención y consistencia de calidad en barra.', 'Puntualidad >= 95%'],
        ['Área técnica', '0–14 días', 'Activar campañas dirigidas a clientes potenciales web y recurrentes desde Dolibarr.', 'Conversión web +15%'],
        ['Anticipar', 'Semanal', 'Monitorear riesgo de abandono y recurrencia mensual.', 'Recurrencia >= 8.5%']
      ]
    },
    {
      id: 'crisis_reputacional',
      cat: 'Mercado',
      label: 'Crisis reputacional / Viral negativo',
      vol: -20, ticket: -4, cost: 3, deliv: 4,
      summary: 'Caída temporal de confianza por incidente viral (-20% tráfico); requiere respuesta transparente y rápida.',
      actions: [
        ['Alta dirección', '0–24 h', 'Emitir comunicado veraz basado en hechos, corregir causa raíz y auditar estándares de servicio.', 'Resolución pública < 48 h'],
        ['Área operativa', '0–48 h', 'Reforzar capacitación de atención al cliente y protocolo de recuperación en tienda.', 'CSAT >= 88%'],
        ['Área técnica', '0–24 h', 'Priorizar todos los reclamos en Tickets de Dolibarr con seguimiento diario.', 'Cierre reclamos < 24 h'],
        ['Anticipar', 'Semanal', 'Medir recuperación semanal de ventas y clientes recurrentes.', 'Recuperación en <= 4 semanas']
      ]
    }
  ];

  /**
   * Fórmula única de cálculo (fuente de verdad para Simulador, Chat Card, Gemini y PDF).
   */
  function computeSimulation(base, sliders) {
    var baseSales = Math.max(0, Number(base.sales) || 0);
    var baseCost = Math.max(0, Number(base.cost) || 0);
    var deliveryPct = Number(base.deliveryPct) || 0.06;
    var baseDelivery = baseSales * deliveryPct;
    var baseContrib = baseSales - baseCost - baseDelivery;
    var baseMargin = baseSales > 0 ? (baseContrib / baseSales) * 100 : 0;

    var volF = Math.max(0, 1 + (Number(sliders.vol) || 0) / 100);
    var tktF = Math.max(0, 1 + (Number(sliders.ticket) || 0) / 100);
    var costF = Math.max(0, 1 + (Number(sliders.cost) || 0) / 100);
    var delivF = Math.max(0, 1 + (Number(sliders.deliv) || 0) / 100);

    var simSales = Math.round(baseSales * volF * tktF);
    var simCost = Math.round(baseCost * volF * costF);
    var simDelivery = Math.round(baseDelivery * volF * delivF);
    var simContrib = simSales - simCost - simDelivery;
    var simMargin = simSales > 0 ? (simContrib / simSales) * 100 : 0;

    return {
      baseSales: Math.round(baseSales),
      baseCost: Math.round(baseCost),
      baseDelivery: Math.round(baseDelivery),
      baseContrib: Math.round(baseContrib),
      baseMargin: Number(baseMargin.toFixed(1)),
      simSales: simSales,
      simCost: simCost,
      simDelivery: simDelivery,
      simContrib: simContrib,
      simMargin: Number(simMargin.toFixed(1)),
      deltaSales: simSales - Math.round(baseSales),
      deltaContrib: simContrib - Math.round(baseContrib)
    };
  }

  // Exponer helpers puros para pruebas automatizadas
  window.SB_SIM_ENGINE = { SCENARIOS: SCENARIOS, computeSimulation: computeSimulation };

  function fmtSoles(n) {
    var sign = n < 0 ? '-' : '';
    return sign + 'S/ ' + Math.abs(Math.round(n)).toLocaleString('es-PE');
  }

  function getLiveBootstrapBase() {
    var B = window.SB_BOOTSTRAP || window.SB_PORTAL_BOOTSTRAP;
    if (B && B.payload && B.payload.escenariosBase && B.payload.escenariosBase.total) {
      return B.payload.escenariosBase;
    }
    return null;
  }

  function resolveBaseForSede(liveBase, sedeId) {
    if (liveBase && liveBase.total && liveBase.total.sales > 0) {
      var rangeTxt = 'Base últimos 30 días (' + liveBase.startDate + ' al ' + liveBase.endDate + ')';
      if (sedeId && sedeId !== 'all' && liveBase.bySede && liveBase.bySede[sedeId]) {
        var s = liveBase.bySede[sedeId];
        return {
          sales: s.sales,
          cost: s.cost,
          tickets: s.tickets,
          deliveryPct: liveBase.deliveryPct || 0.06,
          baseLabel: rangeTxt,
          sedeLabel: s.label,
          isFallback: false
        };
      }
      return {
        sales: liveBase.total.sales,
        cost: liveBase.total.cost,
        tickets: liveBase.total.tickets,
        deliveryPct: liveBase.deliveryPct || 0.06,
        baseLabel: rangeTxt,
        sedeLabel: 'Todas las sedes activas',
        isFallback: false
      };
    }
    // Respaldo ilustrativo honesto solo si no hay facturas cargadas en el ERP
    return {
      sales: 100000,
      cost: 40500,
      tickets: 4500,
      deliveryPct: 0.06,
      baseLabel: 'Base ilustrativa (sin facturas registradas en el periodo)',
      sedeLabel: 'Referencia académica general',
      isFallback: true
    };
  }

  function renderPage() {
    var root = document.getElementById('app');
    if (!root) return;

    var liveBase = getLiveBootstrapBase();
    var sedes = (liveBase && Array.isArray(liveBase.sedes)) ? liveBase.sedes : [];
    var currentSede = 'all';
    var activePreset = SCENARIOS[0];
    var isCustomAdjusted = false;
    var sliders = { vol: 0, ticket: 0, cost: 0, deliv: 0 };
    var chartInstance = null;

    var sedeOptions = '<option value="all">Todas las sedes activas</option>' +
      sedes.map(function (s) { return '<option value="' + s.id + '">' + s.label + '</option>'; }).join('');

    var categories = ['Todos'];
    SCENARIOS.forEach(function (sc) {
      if (categories.indexOf(sc.cat) === -1) categories.push(sc.cat);
    });
    var activeCat = 'Todos';

    var catTabsHtml = categories.map(function (c) {
      return '<button type="button" class="sb-cat-tab" data-cat="' + c + '" style="padding:5px 10px;border-radius:5px;border:1px solid #DAD6CE;background:' + (c === 'Todos' ? '#14211B' : '#FFFFFF') + ';color:' + (c === 'Todos' ? '#F7F6F2' : '#4E5853') + ';font-size:11.5px;font-weight:600;cursor:pointer;">' + c + '</button>';
    }).join('');

    var buttonsHtml = SCENARIOS.map(function (sc) {
      return '<button type="button" class="sb-sc-btn" data-sc="' + sc.id + '" data-cat="' + sc.cat + '" style="padding:8px 11px;border-radius:6px;border:1px solid #E4E1DA;background:#FFFFFF;color:#161C19;font-size:12px;font-weight:600;cursor:pointer;text-align:left;transition:border-color .14s,background .14s;">' +
        '<span style="font-size:10px;color:#6B7570;text-transform:uppercase;letter-spacing:.04em;display:block;margin-bottom:2px;">' + sc.cat + '</span>' + sc.label + '</button>';
    }).join('');

    var bodyHtml = '' +
      '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid #E4E1DA;">' +
        '<div><h2 style="margin:0;color:#161C19;font-size:20px;font-weight:700;letter-spacing:-0.025em;">Simulador de contingencias y escenarios (' + SCENARIOS.length + ' casos)</h2>' +
        '<p id="sb-base-note" style="margin:4px 0 0;font-size:12.5px;color:#616B66;"></p></div>' +
        '<div style="display:flex;gap:8px;align-items:center;">' +
          '<label style="font-size:12px;font-weight:600;color:#4E5853;">Sede / Almacén:</label>' +
          '<select id="sb-sede-select" style="padding:7px 10px;border:1px solid #DAD6CE;border-radius:6px;font-size:12.5px;background:#FFFFFF;color:#161C19;">' + sedeOptions + '</select>' +
        '</div>' +
      '</div>' +

      '<div style="background:#FFFFFF;border:1px solid #E4E1DA;border-radius:10px;padding:16px;margin-bottom:16px;box-shadow:0 1px 2px rgba(20,33,27,0.03);">' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
          '<div style="font-size:12px;font-weight:700;color:#161C19;letter-spacing:-0.01em;">Escenarios preconfigurados</div>' +
          '<div id="sb-cat-tabs" style="display:flex;flex-wrap:wrap;gap:5px;">' + catTabsHtml + '</div>' +
        '</div>' +
        '<div id="sb-sc-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:7px;">' + buttonsHtml + '</div>' +
        '<div id="sb-sc-summary" style="margin-top:12px;font-size:12.5px;color:#3E4843;background:#F7F6F2;border-left:2px solid #C8A25A;padding:9px 12px;border-radius:0 6px 6px 0;"></div>' +
      '</div>' +

      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;background:#FFFFFF;border:1px solid #E4E1DA;border-radius:10px;padding:16px;margin-bottom:16px;">' +
        '<div><label style="font-size:12px;font-weight:600;color:#4E5853;display:flex;justify-content:space-between;"><span>Volumen de ventas</span><strong id="lbl-vol" style="color:#161C19;font-variant-numeric:tabular-nums;">0%</strong></label><input id="sl-vol" type="range" min="-100" max="60" step="1" value="0" style="width:100%;accent-color:#0B5D42;margin-top:6px;"></div>' +
        '<div><label style="font-size:12px;font-weight:600;color:#4E5853;display:flex;justify-content:space-between;"><span>Ticket promedio</span><strong id="lbl-ticket" style="color:#161C19;font-variant-numeric:tabular-nums;">0%</strong></label><input id="sl-ticket" type="range" min="-40" max="40" step="1" value="0" style="width:100%;accent-color:#0B5D42;margin-top:6px;"></div>' +
        '<div><label style="font-size:12px;font-weight:600;color:#4E5853;display:flex;justify-content:space-between;"><span>Costo de insumos</span><strong id="lbl-cost" style="color:#161C19;font-variant-numeric:tabular-nums;">0%</strong></label><input id="sl-cost" type="range" min="-25" max="50" step="1" value="0" style="width:100%;accent-color:#0B5D42;margin-top:6px;"></div>' +
        '<div><label style="font-size:12px;font-weight:600;color:#4E5853;display:flex;justify-content:space-between;"><span>Costo / comisión delivery</span><strong id="lbl-deliv" style="color:#161C19;font-variant-numeric:tabular-nums;">0%</strong></label><input id="sl-deliv" type="range" min="-50" max="50" step="1" value="0" style="width:100%;accent-color:#0B5D42;margin-top:6px;"></div>' +
      '</div>' +

      '<div id="sb-kpi-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px;"></div>' +

      '<div style="background:#FFFFFF;border:1px solid #E4E1DA;border-radius:10px;padding:16px;margin-bottom:16px;">' +
        '<div id="sb-chart-title" style="font-size:13.5px;font-weight:700;color:#161C19;letter-spacing:-0.015em;margin-bottom:10px;"></div>' +
        '<div style="height:230px;position:relative;"><canvas id="sb-sim-chart"></canvas></div>' +
      '</div>' +

      '<div style="background:#FFFFFF;border:1px solid #E4E1DA;border-radius:10px;padding:16px;margin-bottom:16px;">' +
        '<div id="sb-plan-title" style="font-size:13.5px;font-weight:700;color:#161C19;letter-spacing:-0.015em;margin-bottom:10px;"></div>' +
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12.5px;"><thead><tr><th style="padding:9px 10px;text-align:left;">Área</th><th style="padding:9px 10px;text-align:left;">Horizonte</th><th style="padding:9px 10px;text-align:left;">Acción recomendada</th><th style="padding:9px 10px;text-align:left;">KPI medible</th></tr></thead><tbody id="sb-plan-body"></tbody></table></div>' +
        '<div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding-top:12px;border-top:1px solid #EFECE6;">' +
          '<button id="sb-ask-ai-btn" type="button" style="background:#14211B;color:#F7F6F2;border:1px solid #C8A25A;border-radius:6px;padding:9px 16px;font-size:12.5px;font-weight:600;cursor:pointer;">Consultar al Asesor de dirección (gráfico y PDF)</button>' +
          '<span style="font-size:12px;color:#616B66;">Envía exactamente la sede, periodo, supuestos y cifras mostradas arriba.</span>' +
        '</div>' +
      '</div>';

    // Montar dentro del shell oficial del portal Anticipar (conserva barra lateral verde Starbucks)
    function mountDirect() {
      var target = document.getElementById('report-content') || root;
      target.innerHTML = '<div style="max-width:1180px;margin:0 auto;padding:6px 0;font-family:Arial,sans-serif;">' + bodyHtml + '</div>';
      bindControls();
    }

    if (SB.ui && typeof SB.ui.mount === 'function') {
      SB.ui.mount('escenarios', function () {
        return '<div style="max-width:1180px;margin:0 auto;padding:6px 0;font-family:Arial,sans-serif;">' + bodyHtml + '</div>';
      }, bindControls);
      return;
    }
    mountDirect();

    function bindControls() {
    var elSede = document.getElementById('sb-sede-select');
    var elVol = document.getElementById('sl-vol');
    var elTkt = document.getElementById('sl-ticket');
    var elCost = document.getElementById('sl-cost');
    var elDeliv = document.getElementById('sl-deliv');

    function updateAll() {
      var base = resolveBaseForSede(liveBase, currentSede);
      var res = computeSimulation(base, sliders);
      var scenarioName = isCustomAdjusted
        ? ('Escenario personalizado (ajustado desde: ' + activePreset.label + ')')
        : activePreset.label;

      document.getElementById('lbl-vol').textContent = (sliders.vol > 0 ? '+' : '') + sliders.vol + '%';
      document.getElementById('lbl-ticket').textContent = (sliders.ticket > 0 ? '+' : '') + sliders.ticket + '%';
      document.getElementById('lbl-cost').textContent = (sliders.cost > 0 ? '+' : '') + sliders.cost + '%';
      document.getElementById('lbl-deliv').textContent = (sliders.deliv > 0 ? '+' : '') + sliders.deliv + '%';

      document.getElementById('sb-base-note').textContent =
        base.baseLabel + ' · Alcance seleccionado: ' + base.sedeLabel +
        ' (los porcentajes se aplican sobre esta selección; delivery referencial 6%).';

      document.getElementById('sb-sc-summary').innerHTML =
        '<strong>' + scenarioName + ':</strong> ' +
        (isCustomAdjusted
          ? 'Supuestos ajustados manualmente sobre la base de ' + base.sedeLabel + '.'
          : activePreset.summary);

      // Resaltar botón activo
      document.querySelectorAll('.sb-sc-btn').forEach(function (b) {
        var on = (!isCustomAdjusted && b.getAttribute('data-sc') === activePreset.id);
        b.style.background = on ? '#00533A' : '#fff';
        b.style.color = on ? '#fff' : '#0f172a';
        b.style.borderColor = on ? '#00533A' : '#cbd5e1';
      });

      var kpis = [
        { t: 'Venta neta simulada (30 d)', v: fmtSoles(res.simSales), sub: 'Base: ' + fmtSoles(res.baseSales) + ' (' + (res.deltaSales >= 0 ? '+' : '') + fmtSoles(res.deltaSales) + ')' },
        { t: 'Contribución neta (30 d)', v: fmtSoles(res.simContrib), sub: 'Base: ' + fmtSoles(res.baseContrib) + ' (' + (res.deltaContrib >= 0 ? '+' : '') + fmtSoles(res.deltaContrib) + ')' },
        { t: 'Margen de contribución', v: res.simMargin.toFixed(1) + ' %', sub: 'Base: ' + res.baseMargin.toFixed(1) + ' %' },
        { t: 'Comprobantes base (30 d)', v: Number(base.tickets || 0).toLocaleString('es-PE'), sub: base.sedeLabel }
      ];
      document.getElementById('sb-kpi-cards').innerHTML = kpis.map(function (k) {
        return '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">' +
          '<div style="font-size:11.5px;color:#64748b;font-weight:600;">' + k.t + '</div>' +
          '<div style="font-size:21px;font-weight:800;color:#0f172a;margin:4px 0;">' + k.v + '</div>' +
          '<div style="font-size:11.5px;color:#475569;">' + k.sub + '</div></div>';
      }).join('');

      document.getElementById('sb-chart-title').textContent =
        'Comparativo visual: ' + base.baseLabel + ' vs. ' + scenarioName + ' (' + base.sedeLabel + ')';

      var canvas = document.getElementById('sb-sim-chart');
      if (canvas && window.Chart) {
        if (chartInstance) chartInstance.destroy();
        var simColor = res.deltaSales >= 0 ? '#059669' : '#d97706';
        chartInstance = new window.Chart(canvas.getContext('2d'), {
          type: 'bar',
          data: {
            labels: ['Venta neta (30 d)', 'Contribución neta (30 d)'],
            datasets: [
              { label: base.baseLabel, data: [res.baseSales, res.baseContrib], backgroundColor: '#94a3b8', borderRadius: 6 },
              { label: scenarioName, data: [res.simSales, res.simContrib], backgroundColor: simColor, borderRadius: 6 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: { y: { beginAtZero: true } }
          }
        });
      }

      document.getElementById('sb-plan-title').textContent = 'Plan de acción realista y medible — ' + scenarioName;
      document.getElementById('sb-plan-body').innerHTML = activePreset.actions.map(function (row) {
        return '<tr style="border-bottom:1px solid #e2e8f0;">' +
          '<td style="padding:8px;font-weight:700;color:#00533A;">' + row[0] + '</td>' +
          '<td style="padding:8px;white-space:nowrap;">' + row[1] + '</td>' +
          '<td style="padding:8px;">' + row[2] + '</td>' +
          '<td style="padding:8px;font-weight:600;color:#0f172a;">' + row[3] + '</td></tr>';
      }).join('');

      // Fuente única de verdad compartida con assistant.js y assistant.php
      window.SB_ACTIVE_SCENARIO = {
        id: isCustomAdjusted ? ('custom_' + activePreset.id) : activePreset.id,
        name: scenarioName,
        sedeId: currentSede,
        sedeLabel: base.sedeLabel,
        baseLabel: base.baseLabel,
        isFallback: base.isFallback,
        volPct: sliders.vol,
        ticketPct: sliders.ticket,
        costPct: sliders.cost,
        delivPct: sliders.deliv,
        baseSales: res.baseSales,
        simSales: res.simSales,
        baseContrib: res.baseContrib,
        simContrib: res.simContrib,
        baseMargin: res.baseMargin,
        simMargin: res.simMargin,
        deltaSales: res.deltaSales,
        deltaContrib: res.deltaContrib,
        actions: activePreset.actions
      };
    }

    document.querySelectorAll('.sb-cat-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        activeCat = tab.getAttribute('data-cat') || 'Todos';
        document.querySelectorAll('.sb-cat-tab').forEach(function (t) {
          var on = t.getAttribute('data-cat') === activeCat;
          t.style.background = on ? '#14211B' : '#FFFFFF';
          t.style.color = on ? '#F7F6F2' : '#4E5853';
          t.style.borderColor = on ? '#14211B' : '#DAD6CE';
        });
        document.querySelectorAll('.sb-sc-btn').forEach(function (b) {
          var show = activeCat === 'Todos' || b.getAttribute('data-cat') === activeCat;
          b.style.display = show ? '' : 'none';
        });
      });
    });

    document.querySelectorAll('.sb-sc-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-sc');
        var found = SCENARIOS.find(function (x) { return x.id === id; });
        if (!found) return;
        activePreset = found;
        isCustomAdjusted = false;
        sliders = { vol: found.vol, ticket: found.ticket, cost: found.cost, deliv: found.deliv };
        elVol.value = sliders.vol;
        elTkt.value = sliders.ticket;
        elCost.value = sliders.cost;
        elDeliv.value = sliders.deliv;
        updateAll();
      });
    });

    function onSliderChange() {
      sliders = {
        vol: Number(elVol.value),
        ticket: Number(elTkt.value),
        cost: Number(elCost.value),
        deliv: Number(elDeliv.value)
      };
      isCustomAdjusted = (
        sliders.vol !== activePreset.vol ||
        sliders.ticket !== activePreset.ticket ||
        sliders.cost !== activePreset.cost ||
        sliders.deliv !== activePreset.deliv
      );
      updateAll();
    }

    [elVol, elTkt, elCost, elDeliv].forEach(function (el) {
      if (el) el.addEventListener('input', onSliderChange);
    });

    if (elSede) {
      elSede.addEventListener('change', function () {
        currentSede = elSede.value;
        updateAll();
      });
    }

    var askBtn = document.getElementById('sb-ask-ai-btn');
    if (askBtn) {
      askBtn.addEventListener('click', function () {
        var sc = window.SB_ACTIVE_SCENARIO;
        if (!sc) return;
        var prompt = 'Simulamos el escenario "' + sc.name + '" para ' + sc.sedeLabel + ' (' + sc.baseLabel + '). ' +
          'Supuestos: ventas ' + sc.volPct + '%, ticket ' + sc.ticketPct + '%, costo insumos ' + sc.costPct + '%, delivery ' + sc.delivPct + '%. ' +
          'La venta simulada pasa de ' + fmtSoles(sc.baseSales) + ' a ' + fmtSoles(sc.simSales) +
          ' y la contribución neta de ' + fmtSoles(sc.baseContrib) + ' a ' + fmtSoles(sc.simContrib) +
          ' (margen ' + sc.simMargin.toFixed(1) + '%). ¿Qué acciones concretas, realistas y medibles debe tomar la Alta dirección, el Área operativa y el Área técnica en 0–72 horas y 1–4 semanas?';

        var openBtn = document.querySelector('.ai-launch, .sb-ai-fab, [data-ai-open], #sb-ai-toggle');
        var aiPanel = document.getElementById('ai-panel');
        if (openBtn && (!aiPanel || aiPanel.hidden)) {
          openBtn.click();
        }
        setTimeout(function () {
          var ta = document.querySelector('#ai-question, .ai-panel textarea, textarea[name="question"]');
          if (ta) {
            ta.value = prompt;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.focus();
          }
        }, 250);
      });
    }

    updateAll();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderPage);
  } else {
    renderPage();
  }
})();
