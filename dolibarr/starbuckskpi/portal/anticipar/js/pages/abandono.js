/* 3.7.4.2 · Riesgo de abandono: regla por intervalo habitual de compra, validada 30 días atrás (js/sb-calculos.js). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico;
  function draw(ctx) {
    if (!A.listo()) return { html: A.cargando() };
    var C = SBCalc, K = SBCat, F = K.F, meta = SB_DATASET.meta;
    var ab = C.abandono(ctx.state.sede, meta.hasta), v = ab.validacion;
    var rows = ab.clientes.slice().sort(function (a, b) { return b.recencia / (b.intervalo_tipico || 1) - a.recencia / (a.intervalo_tipico || 1); })
      .map(function (r, i) { return { id: "a" + i, cliente: F.cliente(r.cliente_id), compras: r.compras, ultima: F.date(r.ultima), intervalo: r.intervalo_tipico, recencia: r.recencia, nivel: r.nivel, nivelTxt: F.nivel(r.nivel) }; });
    ui.setExport(function () {
      return { kpis: [["Riesgo alto", ab.alto], ["Riesgo medio", ab.medio], ["Riesgo bajo", ab.bajo], ["Ya perdidos (> 180 días)", ab.perdidos]],
        headers: ["Cliente", "Compras", "Última compra", "Compra cada (días)", "Días sin comprar", "Riesgo"],
        rows: ui.tableRows("abandono").map(function (r) { return [r.cliente, r.compras, r.ultima, F.n(r.intervalo, 1), r.recencia, r.nivelTxt]; }), filename: "riesgo-abandono" };
    });
    var kpis = '<section class="kpi-grid academic-kpis">' + ui.kpi("Riesgo alto", h.number(ab.alto), "user-x", null, "más del doble de su intervalo sin comprar", true) +
      ui.kpi("Riesgo medio", h.number(ab.medio), "user-minus", null, "más de 1,5 veces su intervalo") + ui.kpi("Riesgo bajo", h.number(ab.bajo), "user-check", null, "dentro de lo habitual") +
      ui.kpi("Ya perdidos", h.number(ab.perdidos), "user-round-x", null, "más de 180 días sin comprar") + "</section>";
    var chart = '<section class="card">' + ui.cardHeader("Clientes por nivel de riesgo", "Clientes que compraron en los últimos 180 días.") +
      '<div class="card-body"><div class="chart-frame academic-chart"><canvas id="risk-chart" role="img" aria-label="Clientes por nivel de riesgo; detalle en la tabla."></canvas></div></div></section>';
    var pct = function (a, b) { return F.pct(C.ratio(a, b), 0); };
    var insight = A.lectura({
      vemos: "Un cliente con 3 o más compras está en riesgo alto si lleva más del doble de su intervalo habitual sin comprar (y al menos 14 días), y medio si lleva más de 1,5 veces (y al menos 7 días). Aplicada al " + F.date(v.corte) + ", la regla marcó " + v.marcados + " clientes; " + v.marcados_no_volvieron + " no volvieron en 30 días. De " + v.no_marcados + " considerados seguros, " + v.no_marcados_no_volvieron + " no volvieron.",
      deducimos: ab.alto + ab.medio ? "Hay " + (ab.alto + ab.medio) + " clientes para contactar con una acción acotada (por ejemplo, un cupón) y medir si vuelven." + (v.marcados ? " En la prueba, " + pct(v.marcados_no_volvieron, v.marcados) + " de los marcados no volvió, frente a " + pct(v.no_marcados_no_volvieron, v.no_marcados) + " de los no marcados." : "") : "Ningún cliente frecuente supera hoy su intervalo habitual: la muestra académica es muy regular."
    }, { decision: K.DECISION["3.7.4.2"], vista: "Facturas con cliente identificado de la cohorte académica" });
    var table = ui.table({ id: "abandono", title: "Clientes ordenados por riesgo", rows: rows, searchFields: ["cliente", "nivelTxt"], pageSize: 10,
      columns: [{ key: "cliente", label: "Cliente" }, { key: "compras", label: "Compras", align: "right", render: function (r) { return h.number(r.compras); } },
        { key: "ultima", label: "Última compra" }, { key: "intervalo", label: "Compra cada (días)", align: "right", render: function (r) { return r.intervalo == null ? "—" : F.n(r.intervalo, 1); } },
        { key: "recencia", label: "Días sin comprar", align: "right", render: function (r) { return h.number(r.recencia); } },
        { key: "nivel", label: "Riesgo", render: function (r) { return '<span class="badge ' + ({ ALTO: "badge-red", MEDIO: "badge-gold", BAJO: "badge-green" }[r.nivel] || "badge-neutral") + '">' + h.escape(r.nivelTxt) + "</span>"; } }] });
    return { html: kpis + '<div class="report-grid">' + chart + insight + "</div>" + table, after: function () {
      A.grafico("risk-chart", { type: "bar", fmt: "n", labels: ["Alto", "Medio", "Bajo", "Sin historial"], series: [{ label: "Clientes", data: [ab.alto, ab.medio, ab.bajo, ab.sin_historial], colors: ["#c0504d", "#d2ac63", "#006241", "#c9d3c6"] }] });
    } };
  }
  A.montar("abandono", draw);
})();
