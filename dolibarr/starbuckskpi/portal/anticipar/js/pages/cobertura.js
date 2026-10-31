/* Cobertura de stock: saldo actual ÷ consumo diario de los 28 días previos (js/sb-calculos.js). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico;
  function draw(ctx) {
    if (!A.listo()) return { html: A.cargando() };
    var C = SBCalc, K = SBCat, F = K.F, meta = SB_DATASET.meta;
    var cob = C.coberturaStock(ctx.state.sede, 14), cuenta = function (n) { return cob.filter(function (r) { return r.nivel === n; }).length; };
    var urg = cob.filter(function (r) { return r.nivel === "URGENTE"; });
    var rows = cob.map(function (r, i) { return { id: "c" + i, sede: F.sede(r.sede_id), producto: F.prod(r.fk_product), stock: r.stock_actual, minimo: r.minimo, consumo: r.consumo_diario,
      dias: r.dias_cobertura, quiebre: r.dias_cobertura === 0 ? "Ya agotado" : F.date(r.fecha_quiebre), reponer: r.reponer, nivel: r.nivel, nivelTxt: F.nivel(r.nivel) }; });
    ui.setExport(function () {
      return { kpis: [["Urgentes (< 7 días)", cuenta("URGENTE")], ["Pronto (7–14 días)", cuenta("PRONTO")], ["Cubiertos (≥ 14 días)", cuenta("CUBIERTO")], ["Sin consumo", cuenta("SIN_CONSUMO")]],
        headers: ["Sede", "Producto", "Stock", "Mínimo", "Consumo diario", "Días de cobertura", "Se agotaría", "Reponer (14 días)", "Prioridad"],
        rows: ui.tableRows("cobertura").map(function (r) { return [r.sede, r.producto, F.n(r.stock), F.n(r.minimo), F.n(r.consumo, 2), F.n(r.dias, 1), r.quiebre, F.n(r.reponer), r.nivelTxt]; }), filename: "cobertura-stock" };
    });
    var kpis = '<section class="kpi-grid academic-kpis">' + ui.kpi("Urgentes", h.number(cuenta("URGENTE")), "siren", null, "se agotan en menos de 7 días", true) +
      ui.kpi("Pronto", h.number(cuenta("PRONTO")), "hourglass", null, "entre 7 y 14 días") + ui.kpi("Cubiertos", h.number(cuenta("CUBIERTO")), "shield-check", null, "14 días o más") +
      ui.kpi("Sin consumo reciente", h.number(cuenta("SIN_CONSUMO")), "circle-slash", null, "sin ventas en 28 días") + "</section>";
    var top = cob.filter(function (r) { return r.dias_cobertura != null; }).slice(0, 12);
    var chart = '<section class="card">' + ui.cardHeader("Los 12 con menos días de cobertura", "Días que alcanzaría el saldo al ritmo de venta actual.") +
      '<div class="card-body"><div class="chart-frame academic-chart"><canvas id="cov-chart" role="img" aria-label="Días de cobertura por producto y sede; valores en la tabla."></canvas></div></div></section>';
    var insight = A.lectura({ vemos: "Saldo al " + F.date(meta.stock_date) + " ÷ consumo diario de los 28 días previos, en " + h.number(cob.length) + " combinaciones producto–sede. Supone que se sigue vendiendo al mismo ritmo y que no llegan compras.",
      deducimos: urg.length ? "Hay " + urg.length + " combinaciones que se agotarían antes del " + F.date(C.addDays(meta.stock_date, 7)) + "; la primera es " + F.prod(urg[0].fk_product) + " en " + F.sede(urg[0].sede_id) + ". Reponer la cantidad sugerida cubre 14 días más el mínimo." : "Ningún producto se agotaría en la próxima semana al ritmo actual." },
      { decision: K.DECISION["3.7.1.1"], vista: "sbpe_r_3711_stock + líneas de venta de 28 días" });
    var table = ui.table({ id: "cobertura", title: "Cobertura por producto y sede", rows: rows, sortKey: "", searchFields: ["sede", "producto", "nivelTxt"], pageSize: 10,
      columns: [{ key: "sede", label: "Sede" }, { key: "producto", label: "Producto" }, { key: "stock", label: "Stock", align: "right", render: function (r) { return F.n(r.stock); } },
        { key: "consumo", label: "Consumo diario", align: "right", render: function (r) { return F.n(r.consumo, 2); } }, { key: "dias", label: "Días", align: "right", render: function (r) { return r.dias == null ? "—" : F.n(r.dias, 1); } },
        { key: "quiebre", label: "Se agotaría" }, { key: "reponer", label: "Reponer", align: "right", render: function (r) { return F.n(r.reponer); } },
        { key: "nivel", label: "Prioridad", render: function (r) { return '<span class="badge ' + ({ URGENTE: "badge-red", PRONTO: "badge-gold", CUBIERTO: "badge-green" }[r.nivel] || "badge-neutral") + '">' + h.escape(r.nivelTxt) + "</span>"; } }] });
    return { html: kpis + '<div class="report-grid">' + chart + insight + "</div>" + table, after: function () {
      A.grafico("cov-chart", { type: "hbar", fmt: "n1", labels: top.map(function (r) { return F.prod(r.fk_product) + " · " + F.sede(r.sede_id); }),
        series: [{ label: "Días de cobertura", data: top.map(function (r) { return r.dias_cobertura; }), colors: top.map(function (r) { return r.nivel === "URGENTE" ? "#c0504d" : r.nivel === "PRONTO" ? "#d2ac63" : "#006241"; }) }] });
    } };
  }
  A.montar("cobertura", draw);
})();
