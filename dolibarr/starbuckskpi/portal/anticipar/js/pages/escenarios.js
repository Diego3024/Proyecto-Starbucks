/* 3.7.6.3 · Simulación de escenarios y contingencias (Fenómeno El Niño y desastres naturales en Perú). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico;
  var sc = { pedidos: 0, ticket: 0, costo: 0, delivery: 0 };
  var activePreset = "normal";

  var PRESETS = [
    // === 1. NACIONAL / CLIMA (PERÚ) ===
    {
      id: "normal", cat: "Nacional / Clima",
      nombre: "Operación normal (Base)",
      pedidos: 0, ticket: 0, costo: 0, delivery: 0,
      zonas: "Todas las sedes (7 Lima + 5 provincias)",
      resumen: "Operación regular con reposición estándar y flujo normal de clientes.",
      acciones: [
        { area: "Alta dirección", plazo: "Mensual", accion: "Monitorear margen bruto, ticket promedio y contribución por sede.", kpi: "Margen >= 59%, crecimiento MoM" },
        { area: "Área operativa", plazo: "Semanal", accion: "Mantener cobertura de inventario y control de mermas por almacén.", kpi: "Cobertura >= 14 días, quiebre < 2%" },
        { area: "Área técnica", plazo: "Continuo", accion: "Auditar consistencia de comprobantes, pagos y cola de correos.", kpi: "Consistencia 100%, 0 incidencias críticas" },
        { area: "Anticipar", plazo: "Quincenal", accion: "Actualizar pronóstico de demanda y evaluar alertas tempranas.", kpi: "Error diario <= 10%" }
      ]
    },
    {
      id: "nino_moderado", cat: "Nacional / Clima",
      nombre: "Fenómeno El Niño — Moderado",
      pedidos: -15, ticket: -4, costo: 12, delivery: 10,
      zonas: "Piura, Trujillo, Chiclayo y sedes costeras de Lima",
      resumen: "Lluvias intensas reducen afluencia (-15%), elevan fletes/insumos (+12%) y encarecen delivery (+10%).",
      acciones: [
        { area: "Alta dirección", plazo: "0–72 h", accion: "Activar presupuesto de contingencia, congelar promociones de bajo margen y autorizar proveedores alternos locales en el norte.", kpi: "Margen bruto >= 52%; liquidez operativa >= 30 días" },
        { area: "Área operativa", plazo: "0–72 h", accion: "Elevar stock de seguridad clase A a 21 días en Piura, Trujillo y Chiclayo; priorizar bebidas calientes y menú reducido ante retrasos.", kpi: "Cobertura clase A >= 21 días; quiebre <= 4%" },
        { area: "Área técnica", plazo: "0–48 h", accion: "Verificar conectividad de TPV y pasarela Yape/Mercado Pago; respaldo diario de comprobantes.", kpi: "Disponibilidad TPV >= 99%; 0 ventas sin respaldo" },
        { area: "Anticipar", plazo: "Diario", accion: "Revisar cobertura diaria por almacén y simular impacto semanal en contribución.", kpi: "Desvío de reposición <= 24 h" }
      ]
    },
    {
      id: "nino_severo", cat: "Nacional / Clima",
      nombre: "Fenómeno El Niño — Severo (Huaycos)",
      pedidos: -28, ticket: -6, costo: 22, delivery: 18,
      zonas: "Corredor Norte, Carretera Central y sedes afectadas",
      resumen: "Bloqueo de carreteras interrumpe abastecimiento (+22% costo), fuerte caída de tráfico (-28%) y recargo logístico (+18%).",
      acciones: [
        { area: "Alta dirección", plazo: "0–48 h", accion: "Activar comité de crisis, definir horarios reducidos o cierre temporal seguro en sedes inundadas y renegociar plazos con proveedores.", kpi: "0 incidentes de seguridad; reducir costo variable >= 15%" },
        { area: "Área operativa", plazo: "0–72 h", accion: "Redistribuir stock entre los 7 almacenes de Lima y pasar a menú esencial de alta rotación (top 15 SKU).", kpi: "Merma <= 1.5%; cobertura menú esencial >= 15 días" },
        { area: "Área técnica", plazo: "0–24 h", accion: "Respaldo externo automático de Dolibarr y monitoreo de pagos y envíos SMTP.", kpi: "RPO respaldo <= 24 h; conciliación 100%" },
        { area: "Anticipar", plazo: "Diario", accion: "Recalcular punto de equilibrio semanal y umbral de reapertura por sede.", kpi: "Criterio de reversión: 7 días sin bloqueos" }
      ]
    },
    {
      id: "sismo_lima", cat: "Nacional / Clima",
      nombre: "Sismo fuerte en Lima / Costa",
      pedidos: -35, ticket: -8, costo: 10, delivery: 15,
      zonas: "7 sedes de Lima y costa peruana",
      resumen: "Evacuación inmediata, inspección estructural INDECI y reapertura escalonada solo en locales seguros.",
      acciones: [
        { area: "Alta dirección", plazo: "0–24 h", accion: "Activar protocolo INDECI, confirmar seguridad del 100% del personal y autorizar reapertura únicamente tras inspección técnica.", kpi: "100% personal verificado en <2 h; 0 aperturas sin aval" },
        { area: "Área operativa", plazo: "0–48 h", accion: "Asegurar equipos de gas/electricidad, trasladar perecibles de sedes cerradas a almacenes operativos de Lima.", kpi: "Merma perecibles <= 4%; inventario auditado <48 h" },
        { area: "Área técnica", plazo: "0–24 h", accion: "Verificar integridad de base de datos Dolibarr y restablecer conectividad TPV/red móvil en sedes habilitadas.", kpi: "0 pérdida de registros; recuperación TI <24 h" },
        { area: "Anticipar", plazo: "Diario", accion: "Reasignar personal y stock hacia las sedes de Lima con mayor demanda tras la reapertura.", kpi: "Productividad por turno >= 80% en semana 2" }
      ]
    },
    {
      id: "paro_bloqueo", cat: "Nacional / Clima",
      nombre: "Paro social / Bloqueo de vías",
      pedidos: -20, ticket: -3, costo: 14, delivery: 12,
      zonas: "Centro de Lima y corredores provinciales (Cusco, Arequipa, Norte)",
      resumen: "Restricción de tránsito reduce afluencia presencial (-20%) y retrasa despacho de proveedores (+14% costo).",
      acciones: [
        { area: "Alta dirección", plazo: "0–24 h", accion: "Ajustar horarios a franjas seguras, priorizar seguridad de colaboradores y activar proveedores locales alternos.", kpi: "0 incidentes; continuidad de operación en sedes seguras >= 80%" },
        { area: "Área operativa", plazo: "0–48 h", accion: "Reforzar despacho por delivery en distritos sin bloqueo y mover stock desde almacén piloto.", kpi: "OTIF interno >= 90%; quiebre <= 5%" },
        { area: "Área técnica", plazo: "0–24 h", accion: "Habilitar avisos de horarios actualizados en tienda web y monitorear disponibilidad de pagos digitales.", kpi: "0 pedidos web aceptados en sedes cerradas" },
        { area: "Anticipar", plazo: "Diario", accion: "Medir caída por sede para reasignar turnos y compras de perecibles.", kpi: "Merma diaria <= 2%" }
      ]
    },
    // === 2. INTERNO / EMPRESA ===
    {
      id: "corte_servicios", cat: "Interno / Empresa",
      nombre: "Corte de energía / agua o cadena de frío",
      pedidos: -22, ticket: -5, costo: 8, delivery: 12,
      zonas: "Sedes afectadas de Lima o provincias",
      resumen: "Interrupción >12 h compromete refrigeración, máquinas de espresso y operación normal de caja.",
      acciones: [
        { area: "Alta dirección", plazo: "0–24 h", accion: "Aprobar protocolo de desvío de clientes a sedes vecinas de Lima y evaluar grupo electrógeno temporal solo en sedes top.", kpi: "Retención de ventas en sedes vecinas >= 40%" },
        { area: "Área operativa", plazo: "0–4 h", accion: "Trasladar lácteos y perecibles a almacenes con refrigeración activa; descartar cualquier lote fuera de rango térmico (DIGESA).", kpi: "Merma <= 3%; 0 productos no aptos vendidos" },
        { area: "Área técnica", plazo: "0–12 h", accion: "Activar respaldo 4G/UPS para TPV y pagos Yape; conciliar 100% de comprobantes al restablecer red.", kpi: "Consistencia documental 100%" },
        { area: "Anticipar", plazo: "Diario", accion: "Medir caída horaria y redistribuir baristas a sedes activas.", kpi: "Productividad por turno >= 85%" }
      ]
    },
    {
      id: "falla_ti_pagos", cat: "Interno / Empresa",
      nombre: "Caída de TPV, Dolibarr, Yape o SMTP",
      pedidos: -18, ticket: -4, costo: 2, delivery: 0,
      zonas: "Tienda piloto, caja Mercado Pago y tienda web",
      resumen: "Interrupción tecnológica afecta cobros digitales, facturación rápida o envío automático de comprobantes.",
      acciones: [
        { area: "Alta dirección", plazo: "0–4 h", accion: "Autorizar protocolo de contingencia de cobro y comunicación transparente al cliente sin comprometer control financiero.", kpi: "Tiempo de respuesta directiva <2 h" },
        { area: "Área operativa", plazo: "0–4 h", accion: "Mantener atención con cobro alterno autorizado (CASH-POS) y registrar orden correlativa para conciliación posterior.", kpi: "0 ventas sin trazabilidad al cierre de caja" },
        { area: "Área técnica", plazo: "0–2 h", accion: "Diagnosticar Apache/MariaDB/pasarela/SMTP, restaurar desde respaldo si aplica y reenviar cola de comprobantes fallidos.", kpi: "MTTR <2 h; 100% comprobantes conciliados y reenviados" },
        { area: "Anticipar", plazo: "Semanal", accion: "Auditar causa raíz en Tickets y Disponibilidad para prevenir recurrencia.", kpi: "Disponibilidad mensual >= 99.5%" }
      ]
    },
    {
      id: "ausentismo_personal", cat: "Interno / Empresa",
      nombre: "Ausentismo alto / Falla de equipo espresso",
      pedidos: -14, ticket: -2, costo: 6, delivery: 5,
      zonas: "Sedes de alta demanda en horas pico (08:00–11:00)",
      resumen: "Falta de baristas o avería de máquina principal eleva tiempos de espera y pérdida de ventas en hora pico.",
      acciones: [
        { area: "Alta dirección", plazo: "1–2 semanas", accion: "Aprobar bolsa de personal polivalente rotativo y contrato de mantenimiento preventivo con SLA <12 h.", kpi: "Rotación mensual <= 5%; SLA mantenimiento <= 12 h" },
        { area: "Área operativa", plazo: "0–24 h", accion: "Reasignar baristas entre sedes cercanas de Lima y activar menú ágil en horas pico (bebidas de preparación rápida).", kpi: "Tiempo de espera <= 5 min; puntualidad >= 92%" },
        { area: "Área técnica", plazo: "0–24 h", accion: "Registrar ticket de mantenimiento con severidad alta y monitorear impacto en CSAT.", kpi: "Resolución de ticket crítico <= 24 h" },
        { area: "Anticipar", plazo: "Semanal", accion: "Cruzar capacidad por franja horaria con dotación para prevenir cuellos de botella.", kpi: "Uso de capacidad pico <= 85%" }
      ]
    },
    // === 3. GLOBAL / MACRO ===
    {
      id: "alza_insumos", cat: "Global / Macro",
      nombre: "Alza global de café / lácteos (+18%)",
      pedidos: -5, ticket: 4, costo: 18, delivery: 0,
      zonas: "Todas las sedes (impacto por bolsa ICE / tipo de cambio)",
      resumen: "Encarecimiento internacional de café arábica, lácteos o tipo de cambio USD/PEN presiona el margen bruto.",
      acciones: [
        { area: "Alta dirección", plazo: "1–2 semanas", accion: "Negociar contratos marco a 60–90 días con proveedores homologados y evaluar ajuste selectivo de combos premium.", kpi: "Recuperar >= +2.5 pp de margen bruto en 30 días" },
        { area: "Área operativa", plazo: "1 semana", accion: "Reforzar estandarización de recetas (gramaje/onzas) y control diario de mermas.", kpi: "Desviación consumo teórico vs real <= 2%" },
        { area: "Área técnica", plazo: "1 semana", accion: "Actualizar costos de compra (PMP) en Dolibarr para reflejar rentabilidad real.", kpi: "Cobertura de venta con costo >= 99%" },
        { area: "Anticipar", plazo: "Semanal", accion: "Simular elasticidad precio-demanda antes de modificar el catálogo.", kpi: "Caída de unidades <= 5%" }
      ]
    },
    {
      id: "crisis_logistica_global", cat: "Global / Macro",
      nombre: "Crisis logística importación / Puertos",
      pedidos: -10, ticket: 0, costo: 16, delivery: 8,
      zonas: "Almacén piloto ALM-PIL-LIM y 12 sedes",
      resumen: "Demoras portuarias o aranceles retrasan insumos importados (jarabes, vasos, merchandising, repuestos).",
      acciones: [
        { area: "Alta dirección", plazo: "1–4 semanas", accion: "Homologar proveedores locales sustitutos de empaques/insumos y adelantar órdenes de compra críticas.", kpi: "0 quiebres en insumos críticos; lead time cubierto >= 30 días" },
        { area: "Área operativa", plazo: "1 semana", accion: "Aumentar punto de reorden en productos importados y priorizar empaques en bebidas de mayor margen.", kpi: "Cobertura insumos importados >= 30 días" },
        { area: "Área técnica", plazo: "1 semana", accion: "Configurar alertas de stock mínimo en Dolibarr y seguimiento de órdenes pendientes.", kpi: "100% alertas atendidas en <48 h" },
        { area: "Anticipar", plazo: "Semanal", accion: "Proyectar fecha exacta de agotamiento por SKU importado a 30 días.", kpi: "Precisión de cobertura >= 90%" }
      ]
    },
    {
      id: "brote_sanitario", cat: "Global / Macro",
      nombre: "Brote sanitario / Reducción de aforo",
      pedidos: -25, ticket: 6, costo: 8, delivery: 14,
      zonas: "Todas las sedes presenciales y canal digital",
      resumen: "Restricción de aforo desplaza consumo hacia delivery, recojo en tienda y packs para el hogar.",
      acciones: [
        { area: "Alta dirección", plazo: "0–72 h", accion: "Reasignar inversión comercial hacia tienda web, recojo en tienda y combos para casa; reforzar protocolos sanitarios.", kpi: "Participación digital/recojo >= 45% de ventas" },
        { area: "Área operativa", plazo: "0–72 h", accion: "Reorganizar layout para despacho rápido sin aglomeración y reforzar stock de café molido/en grano para hogar.", kpi: "Tiempo despacho recojo <= 4 min; 0 observaciones sanitarias" },
        { area: "Área técnica", plazo: "0–48 h", accion: "Garantizar estabilidad de tienda web, puente privado y pasarela Yape/Mercado Pago ante mayor tráfico.", kpi: "Disponibilidad web y pagos >= 99.5%" },
        { area: "Anticipar", plazo: "Semanal", accion: "Monitorear riesgo de abandono y migración de clientes presenciales a canal digital.", kpi: "Retención de clientes recurrentes >= 75%" }
      ]
    },
    // === 4. MERCADO / OTROS ===
    {
      id: "competencia_reputacion", cat: "Mercado / Otros",
      nombre: "Competencia agresiva / Crisis reputacional / Ola de calor",
      pedidos: -16, ticket: -5, costo: 5, delivery: 6,
      zonas: "Sedes urbanas de Lima y redes sociales",
      resumen: "Guerra de precios, viral negativo o cambio brusco de clima (ola de calor) altera la demanda y mezcla de bebidas.",
      acciones: [
        { area: "Alta dirección", plazo: "0–24 h", accion: "Responder con transparencia ante incidencias (<4 h) y competir con fidelización/combos de valor en vez de recortar precios sin control.", kpi: "Recuperación de CSAT >= 4.5/5; margen >= 55%" },
        { area: "Área operativa", plazo: "0–72 h", accion: "Rebalancear inventario hacia bebidas frías/hielo ante ola de calor o reforzar control de calidad en tienda afectada.", kpi: "0 quiebres en bebidas frías top; reclamos -30% en 2 semanas" },
        { area: "Área técnica", plazo: "0–24 h", accion: "Clasificar reclamos en Tickets por sede/causa y medir tiempo de resolución.", kpi: "Resolución de reclamos <= 24 h" },
        { area: "Anticipar", plazo: "Semanal", accion: "Medir recurrencia semanal y tasa de abandono en las sedes impactadas.", kpi: "Recurrencia >= 8% en 30 días" }
      ]
    }
  ];

  var CAMPOS = [
    ["pedidos", "Cambio en número de ventas"],
    ["ticket", "Cambio en ticket (precio o mezcla)"],
    ["costo", "Cambio en costo de productos"],
    ["delivery", "Cambio en costo/comisión Delivery"]
  ];

  function getPreset() {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === activePreset) return PRESETS[i];
    return PRESETS[0];
  }

  function fmtMoney(n) {
    return "S/ " + Math.round(n).toLocaleString("es-PE");
  }
  function fmtPct(r) {
    return (r * 100).toFixed(1) + " %";
  }

  function resultado(ctx) {
    if (A.listo() && typeof SBCalc !== "undefined" && typeof SB_DATASET !== "undefined" && SB_DATASET.meta) {
      var C = SBCalc, F = SBCat.F, meta = SB_DATASET.meta;
      var c = C.context(C.addDays(meta.hasta, -29), meta.hasta, ctx.state.sede), r = C.escenario(c, sc);
      return {
        source: "dataset",
        ventaBase: r.base.venta_neta_ht,
        contribBase: r.base.contribucion_ht,
        txBase: r.base.transacciones,
        ventaEsc: r.venta_neta_ht,
        contribEsc: r.contribucion_ht,
        dv: r.venta_neta_ht - r.base.venta_neta_ht,
        dc: r.contribucion_ht - r.base.contribucion_ht,
        porCanal: r.porCanal
      };
    }
    // Base verificada de septiembre 2026 en /dolibarr-asistente/ (fallback inmediato sin bloqueo por memoria PHP)
    var ventaBase = 182151;
    var txBase = 8286;
    var margenBase = 0.595;
    var costoBase = ventaBase * (1 - margenBase);
    var deliveryBase = ventaBase * 0.06;
    var contribBase = ventaBase - costoBase - deliveryBase;

    var fPed = 1 + sc.pedidos / 100;
    var fTic = 1 + sc.ticket / 100;
    var fCos = 1 + sc.costo / 100;
    var fDel = 1 + sc.delivery / 100;

    var ventaEsc = ventaBase * fPed * fTic;
    var costoEsc = costoBase * fPed * fCos;
    var deliveryEsc = deliveryBase * fPed * fDel;
    var contribEsc = ventaEsc - costoEsc - deliveryEsc;

    return {
      source: "base_sept_2026",
      ventaBase: ventaBase,
      contribBase: contribBase,
      txBase: txBase,
      ventaEsc: ventaEsc,
      contribEsc: contribEsc,
      dv: ventaEsc - ventaBase,
      dc: contribEsc - contribBase,
      porCanal: []
    };
  }

  function bloque(ctx) {
    var x = resultado(ctx), p = getPreset();
    var sign = function (v) { return Math.abs(v) < 1 ? "sin cambio" : (v > 0 ? "+" : "−") + fmtMoney(Math.abs(v)); };
    var ratioEsc = x.ventaEsc > 0 ? x.contribEsc / x.ventaEsc : 0;
    var ratioBase = x.ventaBase > 0 ? x.contribBase / x.ventaBase : 0;

    // Exponer el escenario activo para que el Chatbot pueda generar su gráfico y reporte PDF integrado
    window.SB_ACTIVE_SCENARIO = {
      id: p.id, nombre: p.nombre, zonas: p.zonas, resumen: p.resumen,
      supuestos: { pedidos: sc.pedidos, ticket: sc.ticket, costo: sc.costo, delivery: sc.delivery },
      ventaBase: Math.round(x.ventaBase), ventaEsc: Math.round(x.ventaEsc),
      contribBase: Math.round(x.contribBase), contribEsc: Math.round(x.contribEsc),
      margenBase: +(ratioBase * 100).toFixed(1), margenEsc: +(ratioEsc * 100).toFixed(1),
      acciones: p.acciones
    };

    var kpis = '<section class="kpi-grid academic-kpis">' +
      ui.kpi("Venta neta proyectada (30 d)", h.escape(fmtMoney(x.ventaEsc)), "wallet", null, h.escape(sign(x.dv)) + " frente a la base", true) +
      ui.kpi("Contribución estimada (30 d)", h.escape(fmtMoney(x.contribEsc)), "piggy-bank", null, h.escape(sign(x.dc)) + " frente a la base") +
      ui.kpi("Margen de contribución", h.escape(fmtPct(ratioEsc)), "percent", null, "base " + h.escape(fmtPct(ratioBase))) +
      ui.kpi("Base: comprobantes (30 d)", h.number(x.txBase), "receipt-text", null, x.source === "dataset" ? "últimos 30 días con datos" : "base verificada sept. 2026") +
      "</section>";

    var chartCard = '<section class="card full-row">' +
      ui.cardHeader("Comparativo visual: Base vs. " + p.nombre, "Impacto proyectado a 30 días en Venta neta y Contribución (soles).") +
      '<div style="height:220px;position:relative"><canvas id="esc-chart-canvas"></canvas></div></section>';

    var tablaAcciones = '<section class="card full-row">' +
      ui.cardHeader("Plan de acción realista y medible — " + p.nombre, "Zonas: " + p.zonas + " · " + p.resumen) +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Área</th><th>Horizonte</th><th>Acción recomendada (retail cafeterías)</th><th>KPI medible de control</th></tr></thead><tbody>' +
      p.acciones.map(function (a) {
        return "<tr><td><strong>" + h.escape(a.area) + "</strong></td><td>" + h.escape(a.plazo) + "</td><td>" + h.escape(a.accion) + "</td><td>" + h.escape(a.kpi) + "</td></tr>";
      }).join("") +
      "</tbody></table></div>" +
      '<div style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '<button type="button" class="btn-primary" id="btn-ask-ai-scenario" style="background:#006241;color:#fff;border:none;padding:10px 16px;border-radius:8px;cursor:pointer;font-weight:600">Consultar al Asesor IA (con gráfico y reporte PDF)</button>' +
      '<span style="font-size:12.5px;color:#475569">Abre el chatbot con esta contingencia para generar análisis, gráfico comparativo y reporte descargable en PDF.</span>' +
      "</div></section>";

    return kpis + chartCard + tablaAcciones;
  }

  var escChart = null;
  function renderChart() {
    var cv = document.getElementById("esc-chart-canvas");
    var s = window.SB_ACTIVE_SCENARIO;
    if (!cv || !s || typeof Chart === "undefined") return;
    if (escChart) { try { escChart.destroy(); } catch (e) {} }
    escChart = new Chart(cv.getContext("2d"), {
      type: "bar",
      data: {
        labels: ["Venta neta (30 d)", "Contribución neta (30 d)"],
        datasets: [
          { label: "Base sept. 2026 (S/)", data: [s.ventaBase, s.contribBase], backgroundColor: "#94a3b8", borderRadius: 6 },
          { label: s.nombre + " (S/)", data: [s.ventaEsc, s.contribEsc], backgroundColor: s.contribEsc < s.contribBase ? "#d97706" : "#006241", borderRadius: 6 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
        scales: { y: { beginAtZero: true } }
      }
    });
  }

  function bindAiButton(ctx) {
    var btn = document.getElementById("btn-ask-ai-scenario");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var p = getPreset(), x = resultado(ctx);
      var prompt = "Simulamos el escenario de contingencia: " + p.nombre + " (" + p.zonas + "). " +
        "Supuestos aplicados sobre la base de 30 días: ventas " + sc.pedidos + "%, ticket " + sc.ticket + "%, costo de insumos " + sc.costo + "%, delivery " + sc.delivery + "%. " +
        "La venta estimada pasa a " + fmtMoney(x.ventaEsc) + " y la contribución cambia en " + (x.dc >= 0 ? "+" : "-") + fmtMoney(Math.abs(x.dc)) + ". " +
        "¿Qué acciones concretas, realistas y medibles debe tomar la Alta dirección, el Área operativa y el Área técnica en las próximas 72 horas y 4 semanas?";
      var toggle = document.querySelector('button[aria-controls*="assistant"], button[class*="assistant"], button');
      document.querySelectorAll("button").forEach(function (b) {
        if (/Asistente/i.test(b.textContent || "")) toggle = b;
      });
      if (toggle) toggle.click();
      setTimeout(function () {
        var input = document.querySelector('textarea[placeholder*="pregunta"], textarea[placeholder*="consulta"], .assistant-input textarea, textarea');
        if (input) {
          input.value = prompt;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        }
      }, 350);
    });
  }

  function draw(ctx) {
    var presetBtns = '<section class="card full-row">' +
      ui.cardHeader("Simulador de contingencias y desastres naturales (Perú)", "Seleccione una situación simulada (como el Fenómeno El Niño) o ajuste manualmente los supuestos.") +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px">' +
      PRESETS.map(function (p) {
        var isAct = p.id === activePreset;
        return '<button type="button" data-preset="' + p.id + '" style="padding:9px 14px;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px;border:1px solid ' + (isAct ? "#006241" : "#cbd5e1") + ';background:' + (isAct ? "#006241" : "#f8fafc") + ';color:' + (isAct ? "#ffffff" : "#1e293b") + '">' + h.escape(p.nombre) + "</button>";
      }).join("") +
      "</div></section>";

    var form = '<section class="card full-row">' +
      ui.cardHeader("Supuestos ajustables", "Mueva cada parámetro entre −35 % y +35 %; los indicadores se recalculan al instante.") +
      '<div class="scenario-form">' +
      CAMPOS.map(function (c) {
        return '<label>' + c[1] + ': <output id="o-' + c[0] + '">' + (sc[c[0]] > 0 ? "+" : "") + sc[c[0]] + ' %</output><input type="range" min="-35" max="35" step="1" value="' + sc[c[0]] + '" data-esc="' + c[0] + '" aria-label="' + c[1] + '"></label>';
      }).join("") +
      "</div></section>";

    return {
      html: presetBtns + form + '<div id="esc-result">' + bloque(ctx) + "</div>",
      after: function () {
        document.querySelectorAll("[data-preset]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            activePreset = btn.dataset.preset;
            var p = getPreset();
            sc.pedidos = p.pedidos; sc.ticket = p.ticket; sc.costo = p.costo; sc.delivery = p.delivery;
            document.querySelectorAll("[data-preset]").forEach(function (b) {
              var on = b.dataset.preset === activePreset;
              b.style.background = on ? "#006241" : "#f8fafc";
              b.style.color = on ? "#ffffff" : "#1e293b";
              b.style.borderColor = on ? "#006241" : "#cbd5e1";
            });
            CAMPOS.forEach(function (c) {
              var k = c[0], inp = document.querySelector('[data-esc="' + k + '"]'), out = document.getElementById("o-" + k);
              if (inp) inp.value = sc[k];
              if (out) out.textContent = (sc[k] > 0 ? "+" : "") + sc[k] + " %";
            });
            document.getElementById("esc-result").innerHTML = bloque(ctx);
            ui.icons();
            renderChart();
            bindAiButton(ctx);
          });
        });
        document.querySelectorAll("[data-esc]").forEach(function (inp) {
          inp.addEventListener("input", function () {
            sc[inp.dataset.esc] = +inp.value;
            document.getElementById("o-" + inp.dataset.esc).textContent = (inp.value > 0 ? "+" : "") + inp.value + " %";
            document.getElementById("esc-result").innerHTML = bloque(ctx);
            ui.icons();
            renderChart();
            bindAiButton(ctx);
          });
        });
        renderChart();
        bindAiButton(ctx);
      }
    };
  }

  A.montar("escenarios", draw);
})();
