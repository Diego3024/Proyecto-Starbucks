/* Guía: cómo leer los reportes del portal y glosario (texto del dashboard de 24 reportes, adaptado a las cuatro áreas). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico;
  var AREAS = [
    ["Alta dirección", "¿Cómo vendemos y dónde ganamos?", "Resumen ejecutivo (con comparación por sede), ventas, productos (con Pareto 80 %), rentabilidad (por producto o categoría), clientes, alertas, canales, ABC y clientes potenciales web."],
    ["Área operativa", "¿Tenemos producto y cumplimos?", "Ventas del día, caja, stock, kárdex SUNAT 12.1/13.1, inventario, pedidos, lotes y merma, quiebres, OTIF de proveedores, puntualidad, capacidad, dotación y satisfacción."],
    ["Área técnica", "¿Los sistemas funcionan?", "Incidencias, pagos y trazabilidad, consistencia de documentos, calidad de datos, notificaciones y correos de Mercado Pago, y disponibilidad de sistemas."],
    ["Anticipar", "¿Qué podría pasar?", "Demanda de los próximos días, cobertura de stock, riesgo de abandono y simulación de escenarios, siempre con el error del método."]
  ];
  var GLOSARIO = [
    ["Venta neta (sin IGV)", "Lo facturado sin el impuesto. Facturado no significa cobrado."],
    ["Margen bruto / contribución", "Venta neta menos el costo registrado (y, en contribución, comisión y empaque). No es utilidad neta."],
    ["Ticket promedio", "Venta neta ÷ número de comprobantes."],
    ["Puntualidad", "Pedidos entregados dentro del tiempo prometido ÷ pedidos evaluables."],
    ["OTIF", "«On time, in full»: órdenes de compra recibidas completas y a tiempo ÷ órdenes que debían llegar."],
    ["CSAT", "Respuestas con nota 4 o 5 ÷ respuestas recibidas."],
    ["Pareto", "Ordena productos de más a menos vendidos para ver cuántos explican el 80 % de las ventas."],
    ["ABC", "A = productos que suman ~80 % del valor, B el siguiente 15 %, C el resto."],
    ["Cliente potencial", "Persona registrada en la tienda web sin compra pagada. Caliente si intentó comprar en los últimos 30 días, tibio si fue hace 31–90 días o se registró hace poco, frío el resto."],
    ["Disponibilidad", "Tiempo en que el sistema respondió ÷ tiempo observado."],
    ["Kárdex 12.1 / 13.1", "Formatos de consulta SUNAT en unidades y valorizado (promedio ponderado móvil). No es un archivo PLE."]
  ];
  function draw() {
    var meta = A.listo() ? SB_DATASET.meta : null, F = window.SBCat ? SBCat.F : null;
    ui.setExport(function () { return { kpis: [], headers: ["Término", "Significado"], rows: GLOSARIO, filename: "glosario" }; });
    var pasos = '<div class="guide-grid">' + [["1 · Qué pasó", "Los indicadores de cada página muestran el valor del período y su cambio frente al mes anterior o al mismo mes del año anterior («Comparar con»)."],
      ["2 · Qué deducimos", "La «Lectura gerencial» traduce las cifras a frases con su base y una decisión sugerida."],
      ["3 · Qué podría pasar", "El área Anticipar proyecta demanda, cobertura de stock y riesgo de abandono, y simula escenarios; siempre dice cuánto se equivocó el método."]]
      .map(function (p) { return '<section class="card"><h3>' + p[0] + "</h3><p>" + p[1] + "</p></section>"; }).join("") + "</div>";
    var areas = '<div class="guide-grid sede-section">' + AREAS.map(function (a) { return '<section class="card"><h3>' + h.escape(a[0]) + '</h3><p><strong>' + h.escape(a[1]) + "</strong></p><p>" + h.escape(a[2]) + "</p></section>"; }).join("") + "</div>";
    var origen = '<section class="card full-row sede-section" style="padding:18px 20px"><h3 style="margin:0 0 8px">De dónde salen los datos</h3><p>Las páginas de ventas, caja, stock, kárdex, pedidos, pagos e incidencias leen las tablas nativas de Dolibarr. ' +
      "Las de alertas, canales, ABC, potenciales web, quiebres, OTIF, puntualidad, capacidad, dotación, satisfacción, disponibilidad y Anticipar usan la cohorte académica Perú (tablas sbpe_*)" +
      (meta && F ? " del " + F.date(meta.desde) + " al " + F.date(meta.hasta) : "") + ". Todas las consultas son de solo lectura. Las metas del semáforo son propuestas del equipo.</p></section>";
    var tabla = ui.table({ id: "glosario", title: "Glosario", rows: GLOSARIO.map(function (g, i) { return { id: "g" + i, termino: g[0], significado: g[1] }; }), searchFields: ["termino", "significado"], pageSize: 12,
      columns: [{ key: "termino", label: "Término" }, { key: "significado", label: "Significado", sortable: false }] });
    return { html: pasos + areas + origen + tabla };
  }
  A.montar("guia", draw);
})();
