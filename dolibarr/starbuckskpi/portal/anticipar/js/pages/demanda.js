/* 3.7.1.4 · Demanda de los próximos días (métodos de js/sb-calculos.js: promedio de 28 días, misma semana y estacional anual). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico;
  function draw(ctx) {
    if (!A.listo()) return { html: A.cargando() };
    var C = SBCalc, K = SBCat, F = K.F, meta = SB_DATASET.meta, st = ctx.state, campo = st.measure, nH = st.horizon;
    var fmt = campo === "venta_neta_ht" ? F.money : function (v) { return F.n(v, 1); }, fmt0 = campo === "venta_neta_ht" ? F.money0 : function (v) { return F.n(v, 0); };
    var fc = C.pronostico(st.sede, "", meta.hasta, campo, nH), pr = fc.prueba[fc.metodo], metodos = Object.keys(fc.prueba).map(function (k) { return Object.assign({ id: k, elegido: k === fc.metodo }, fc.prueba[k]); });
    var unidad = campo === "venta_neta_ht" ? " de venta neta" : " ventas";
    ui.setExport(function () {
      return { kpis: [["Esperado en " + nH + " días", fmt0(fc.total)], ["Escenario bajo", fmt0(fc.total_bajo)], ["Escenario alto", fmt0(fc.total_alto)], ["Error del método", F.pct(pr.mape)]],
        headers: ["Fecha", "Estimado", "Bajo", "Alto"], rows: fc.futuro.map(function (f) { return [F.date(f.fecha), fmt(f.valor), fmt(f.bajo), fmt(f.alto)]; }), filename: "demanda-" + nH + "-dias" };
    });
    var kpis = '<section class="kpi-grid academic-kpis">' +
      ui.kpi("Esperado en " + nH + " días", h.escape(fmt0(fc.total)), "chart-spline", null, "del " + F.date(fc.futuro[0].fecha) + " al " + F.date(fc.futuro[nH - 1].fecha), true) +
      ui.kpi("Escenario bajo", h.escape(fmt0(fc.total_bajo)), "trending-down", null, "≈ 80 % de confianza") +
      ui.kpi("Escenario alto", h.escape(fmt0(fc.total_alto)), "trending-up", null, "≈ 80 % de confianza") +
      ui.kpi("Error del método", h.escape(F.pct(pr.mape)), "crosshair", null, "error diario al probarlo con 28 días conocidos") + "</section>";
    var chart = '<section class="card">' + ui.cardHeader("Historia y estimación", "Línea verde: últimos 84 días reales. Línea dorada: estimación con su rango probable.") +
      '<div class="card-body"><div class="chart-frame academic-chart"><canvas id="forecast-chart" role="img" aria-label="Historia y pronóstico de demanda; valores en la tabla."></canvas></div></div></section>';
    var flat = fc.variacion_pct != null && fc.variacion_pct < 8;
    var insight = '<section class="insight-card academic-insight"><h2 class="insight-title">' + h.icon("sparkles") + 'Lectura gerencial</h2><div class="insight-list">' +
      '<p class="insight-item"><span><strong>Qué estimamos.</strong> Entre el ' + F.date(fc.futuro[0].fecha) + " y el " + F.date(fc.futuro[nH - 1].fecha) + " se esperan unos " + h.escape(fmt(fc.total)) + unidad +
      " (rango probable " + h.escape(fmt(fc.total_bajo)) + " – " + h.escape(fmt(fc.total_alto)) + "). Los últimos " + nH + " días sumaron " + h.escape(fmt(fc.ultimos)) +
      (fc.mismo_periodo_anio ? " y las mismas fechas del año anterior " + h.escape(fmt(fc.mismo_periodo_anio)) : "") + ".</span></p>" +
      '<p class="insight-item"><span><strong>¿Qué tan confiable?</strong> Se probaron ' + metodos.length + " métodos escondiendo los últimos 28 días reales; el elegido («" + h.escape(pr.nombre) + "») se equivocó en promedio " + F.pct(pr.mape) + " por día." +
      (flat ? " La muestra académica es muy regular, por eso la estimación sale casi plana." : "") + "</span></p>" +
      '<p class="insight-item"><span><strong>Decisión sugerida.</strong> ' + h.escape(K.DECISION["3.7.1.4"]) + " Útil para planificar compras y turnos; no reemplaza el juicio del responsable.</span></p>" +
      '</div><div class="insight-foot">' + h.icon("info") + "Base: ventas académicas hasta el " + F.date(meta.hasta) + " · " + h.escape(A.nombreSede(st.sede)) + "</div></section>";
    var table = ui.table({ id: "metodos", title: "Métodos probados", subtitle: "Se elige el que menos se equivocó con los 28 días más recientes.", rows: metodos, searchable: false, pageSize: 5,
      columns: [{ key: "nombre", label: "Método", render: function (r) { return h.escape(r.nombre) + (r.elegido ? ' <span class="badge badge-green">elegido</span>' : ""); } },
        { key: "mape", label: "Error diario", align: "right", render: function (r) { return h.escape(F.pct(r.mape)); } },
        { key: "mae", label: "Error medio", align: "right", render: function (r) { return h.escape(fmt(r.mae)); } }] });
    return { html: kpis + '<div class="report-grid">' + chart + insight + "</div>" + table, after: function () {
      if (!window.Chart) return;
      var lab = fc.historia.map(function (x) { return x.fecha; }).concat(fc.futuro.map(function (x) { return x.fecha; })).map(function (d) { return F.date(d).slice(0, 5); });
      var n = fc.historia.length, pad = function (k) { return Array(k).fill(null); }, last = fc.historia[n - 1][campo];
      SB.charts.all().push(new Chart(document.getElementById("forecast-chart"), { type: "line", data: { labels: lab, datasets: [
        { label: "Real", data: fc.historia.map(function (x) { return x[campo]; }).concat(pad(nH)), borderColor: "#006241", backgroundColor: "#006241", borderWidth: 2, pointRadius: 0, tension: 0.2 },
        { label: "Rango alto", data: pad(n - 1).concat([last], fc.futuro.map(function (f) { return f.alto; })), borderColor: "transparent", pointRadius: 0, fill: false },
        { label: "Rango probable", data: pad(n - 1).concat([last], fc.futuro.map(function (f) { return f.bajo; })), borderColor: "transparent", backgroundColor: "rgba(196,171,123,.28)", pointRadius: 0, fill: "-1" },
        { label: "Estimado", data: pad(n - 1).concat([last], fc.futuro.map(function (f) { return f.valor; })), borderColor: "#b08d4f", backgroundColor: "#b08d4f", borderDash: [6, 4], borderWidth: 2, pointRadius: 0 }] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
          scales: { x: { grid: { display: false }, border: { display: false }, ticks: { maxTicksLimit: 10, maxRotation: 0, font: { size: 9 } } },
            y: { beginAtZero: true, border: { display: false }, grid: { color: "#f0f3ec" }, ticks: { font: { size: 9 }, callback: function (v) { return campo === "venta_neta_ht" ? "S/ " + K.nf(v / 1000, 1) + " mil" : K.nf(v, 0); } } } },
          plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 10, filter: function (i) { return i.text !== "Rango alto"; } } },
            tooltip: { filter: function (i) { return i.dataset.label !== "Rango alto" && i.raw != null; }, callbacks: { label: function (x) { return x.dataset.label + ": " + fmt(x.raw); } } } } } }));
    } };
  }
  A.montar("demanda", draw);
})();
