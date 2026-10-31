/*
 * Puente entre el portal de tres áreas y los cálculos del dashboard de 24 reportes (js/sb-calculos.js y js/sb-catalogo.js).
 * Los datos académicos (tablas sbpe_* y web) se piden una sola vez a datos-academicos.php y se dibujan con los
 * componentes del portal (indicadores, lectura gerencial, gráfico Chart.js y tabla con búsqueda, orden y exportación).
 * Solo lectura: no envía datos a otros servidores ni modifica registros.
 */
(function () {
  "use strict";
  var B = window.SB_BOOTSTRAP, h = SB.h, promesa = null, error = null;
  var MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  function cargar() {
    if (window.SB_DATASET) return Promise.resolve(window.SB_DATASET);
    if (!promesa)
      promesa = fetch(B.datosAcademicos, { credentials: "same-origin" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) { if (d.error) throw new Error(d.error); window.SB_DATASET = d; return d; })
        .catch(function (e) { error = e; throw e; });
    return promesa;
  }
  function listo() { return !!window.SB_DATASET; }

  // ---------- sedes y almacenes ----------
  var sedes = (B.meta && B.meta.sedes) || [];
  function sedeDeAlmacen(warehouse) {
    var s = sedes.find(function (x) { return x.warehouse === String(warehouse); });
    return s ? s.id : 0;
  }
  function almacenDeSede(id) {
    var s = sedes.find(function (x) { return x.id === +id; });
    return s ? s.warehouse : null;
  }
  function nombreSede(id) {
    var s = sedes.find(function (x) { return x.id === +id; });
    return s ? s.name : "Todas las sedes";
  }

  // ---------- contexto de cálculo según los filtros de cada área ----------
  function finDeMes(period) {
    var d = new Date(Date.UTC(+period.slice(0, 4), +period.slice(5, 7), 0));
    return d.toISOString().slice(0, 10);
  }
  /** Devuelve {c, p, desde, hasta, sinDatos} o {sinDatos:true, motivo}. */
  function contexto(state, area) {
    var C = window.SBCalc, meta = window.SB_DATASET.meta, desde, hasta, sede = 0;
    if (area === "operaciones") {
      desde = state.date.slice(0, 8) + "01"; hasta = state.date;
      sede = state.warehouse && state.warehouse !== "all" ? sedeDeAlmacen(state.warehouse) : 0;
    } else {
      desde = state.period + "-01"; hasta = finDeMes(state.period);
      sede = +state.sede || 0;
    }
    if (hasta > meta.hasta) hasta = meta.hasta;
    if (desde < meta.desde) desde = meta.desde;
    if (desde > hasta)
      return { sinDatos: true, motivo: "Los datos académicos cubren del " + fecha(meta.desde) + " al " + fecha(meta.hasta) + ". Elija un período dentro de ese rango." };
    var c = C.context(desde, hasta, sede, "", state.compare === "anio" ? "anio" : "anterior", "sim", "");
    return { c: c, p: C.previous(c), desde: desde, hasta: hasta, sede: sede };
  }
  function fecha(d) { return d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "—"; }
  function rango(x) {
    var mes = x.desde.slice(0, 7) === x.hasta.slice(0, 7) && x.desde.slice(8) === "01";
    var base = mes ? MES[+x.desde.slice(5, 7) - 1] + " de " + x.desde.slice(0, 4) + (x.hasta.slice(8) !== finDeMes(x.hasta.slice(0, 7)).slice(8) ? " (hasta el " + fecha(x.hasta) + ")" : "")
      : fecha(x.desde) + " – " + fecha(x.hasta);
    return base + " · " + nombreSede(x.sede);
  }

  // ---------- gráfico (mismo formato de datos que el dashboard de 24 reportes) ----------
  var PALETA = ["#006241", "#c4ab7b", "#63816c", "#9ac5a1", "#d2ac63", "#cbdcc6"];
  function formateador(f) {
    var K = window.SBCat, F = K.F;
    return ({ money: F.money, money0: F.money0, pct: function (v) { return F.pct(v); }, pct3: function (v) { return F.pct(v, 3); },
      n: function (v) { return F.n(v); }, n1: function (v) { return F.n(v, 1); }, n2: function (v) { return F.n(v, 2); } })[f] || function (v) { return F.n(v); };
  }
  function eje(f) {
    var nf = window.SBCat.nf;
    return function (v) {
      if (f && f.indexOf("pct") === 0) return nf(v, 0) + " %";
      var a = Math.abs(v), pre = f && f.indexOf("money") === 0 ? "S/ " : "";
      return pre + (a >= 1e6 ? nf(v / 1e6, 1) + " M" : a >= 1e3 ? nf(v / 1e3, a >= 1e4 ? 0 : 1) + " mil" : nf(v, Number.isInteger(v) ? 0 : 1));
    };
  }
  function grafico(id, spec) {
    var el = document.getElementById(id);
    if (!el || !window.Chart || !spec || spec.empty) return null;
    var fmt = formateador(spec.fmt), horizontal = spec.type === "hbar" || !!spec.horizontal, varias = spec.series.length > 1;
    var ds = spec.series.map(function (s, i) {
      var color = s.color || PALETA[i % PALETA.length];
      var base = { label: s.label, data: s.data, borderRadius: 5, borderSkipped: false };
      if (spec.type === "line") return Object.assign(base, { borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: spec.labels.length > 40 ? 0 : 3, tension: 0.25 });
      return Object.assign(base, { backgroundColor: s.colors || color, maxBarThickness: horizontal ? 20 : 34 });
    });
    if (spec.metaLine != null) ds.push({ type: "line", label: "Meta propuesta (" + fmt(spec.metaLine) + ")", data: spec.labels.map(function () { return spec.metaLine; }), borderColor: "#91a08d", borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0 });
    var valor = { beginAtZero: true, stacked: spec.type === "stack", border: { display: false }, grid: { color: "#f0f3ec" }, ticks: { callback: eje(spec.fmt), font: { size: 9 } } };
    if (spec.fmt && spec.fmt.indexOf("pct") === 0 && spec.metaLine == null && !spec.noMax) valor.suggestedMax = 100;
    var cat = { stacked: spec.type === "stack", border: { display: false }, grid: { display: false }, ticks: { autoSkip: true, maxRotation: spec.rotate ? 50 : 0, font: { size: 9 } } };
    var chart = new Chart(el, {
      type: spec.type === "line" ? "line" : "bar",
      data: { labels: spec.labels, datasets: ds },
      options: { indexAxis: horizontal ? "y" : "x", responsive: true, maintainAspectRatio: false,
        interaction: { mode: spec.type === "line" ? "index" : "nearest", intersect: spec.type !== "line", axis: horizontal ? "y" : "x" },
        scales: horizontal ? { x: valor, y: cat } : { x: cat, y: valor },
        plugins: { legend: { display: varias || spec.metaLine != null, position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: function (ctx) { return ctx.dataset.label + ": " + fmt(ctx.parsed[horizontal ? "x" : "y"]); },
            afterLabel: function (ctx) { return spec.extra && ctx.datasetIndex === 0 ? spec.extra[ctx.dataIndex] : ""; } } } } }
    });
    SB.charts.all().push(chart); // el portal lo destruye al redibujar y lo incluye en el PDF
    return chart;
  }

  // ---------- piezas de página ----------
  function lectura(r, def, extra) {
    var K = window.SBCat;
    var meta = def.meta ? "<p class=\"insight-item\"><span><strong>Meta:</strong> " + h.escape(K.METAS[def.meta].texto) + "</span></p>" : "";
    return '<section class="insight-card academic-insight"><h2 class="insight-title">' + h.icon("sparkles") + 'Lectura gerencial</h2><div class="insight-list">' +
      '<p class="insight-item"><span><strong>Qué vemos.</strong> ' + h.escape(r.vemos) + "</span></p>" +
      '<p class="insight-item"><span><strong>Qué deducimos.</strong> ' + h.escape(r.deducimos) + "</span></p>" +
      '<p class="insight-item"><span><strong>Decisión sugerida.</strong> ' + h.escape(def.decision || "") + "</span></p>" + meta + (extra || "") +
      '</div><div class="insight-foot">' + h.icon("info") + "Fuente: " + h.escape(def.vista) + (r.nota ? " · " + h.escape(r.nota) : "") + "</div></section>";
  }
  function tablaPortal(id, tabla, titulo, subtitulo) {
    var fmt = {}, cols = tabla.cols;
    cols.forEach(function (c) { if (c[2]) fmt[c[0]] = formateador(c[2]); });
    var rows = tabla.rows.map(function (r, i) { return Object.assign({ id: "fila-" + i }, r); });
    return SB.ui.table({
      id: id, title: titulo, subtitle: subtitulo || "Detalle del cálculo; la búsqueda y el orden se aplican también al exportar.",
      rows: rows, pageSize: 10,
      searchFields: cols.filter(function (c) { return !c[2]; }).map(function (c) { return c[0]; }),
      columns: cols.map(function (c) {
        return { key: c[0], label: h.escape(c[1]), align: c[2] ? "right" : "", render: c[2] ? function (r) { return h.escape(fmt[c[0]](r[c[0]])); } : function (r) { return h.escape(r[c[0]] == null ? "—" : r[c[0]]); } };
      }),
    });
  }
  function exportar(def, r, rp, x, tablaId) {
    var cols = r.tabla ? r.tabla.cols : [];
    SB.ui.setExport(function () {
      var fmt = {}; cols.forEach(function (c) { if (c[2]) fmt[c[0]] = formateador(c[2]); });
      return {
        period: rango(x), category: "Datos académicos (cohorte Perú)", filename: (def.id + "-" + x.desde + "-" + x.hasta).replace(/\./g, "_"),
        kpis: [["Resultado", r.valor], ["Período anterior", rp ? rp.valor : "—"], ["Estado", r.estado ? r.estado.txt : "Sin meta"]],
        headers: cols.map(function (c) { return c[1]; }),
        rows: (tablaId ? SB.ui.tableRows(tablaId) : []).map(function (row) { return cols.map(function (c) { return c[2] ? fmt[c[0]](row[c[0]]) : row[c[0]]; }); }),
      };
    });
  }
  function aviso(titulo, texto, icono) {
    return '<section class="card full-row academic-state">' + h.icon(icono || "database") + "<div><strong>" + h.escape(titulo) + "</strong><p>" + h.escape(texto) + "</p></div></section>";
  }
  function cargando() {
    if (error) return aviso("No se pudieron leer los datos académicos", "Revise que la cohorte Perú esté instalada. Detalle técnico: " + error.message, "triangle-alert");
    return aviso("Preparando datos académicos de Dolibarr…", "Se leen una sola vez las tablas de la cohorte (ventas, compras, capacidad, encuestas y monitoreo).", "loader");
  }

  /** Página completa de un reporte del dashboard de 24 dentro del portal. */
  function reporte(idReporte, state, area) {
    if (!listo()) return { html: cargando() };
    var K = window.SBCat, def = K.R[idReporte], x = contexto(state, area);
    if (x.sinDatos) return { html: aviso("Sin datos académicos en este período", x.motivo, "calendar-x") };
    var r = def.compute(x.c, x.p), rp = null;
    try { rp = def.compute(x.p, x.c); } catch (e) { rp = null; }
    var tablaId = r.tabla ? "acad-" + String(idReporte).replace(/\./g, "-") : null;
    exportar(def, r, rp, x, tablaId);
    var estado = r.estado ? '<span class="badge ' + (r.estado.cls === "good" ? "badge-green" : r.estado.cls === "bad" ? "badge-red" : "badge-gold") + '">' + h.escape(r.estado.txt) + "</span>" : "";
    var kpis = '<section class="kpi-grid academic-kpis" aria-label="Indicadores del reporte">' +
      SB.ui.kpi("Resultado del período", h.escape(r.valor), "target", null, estado || h.escape(rango(x)), true) +
      SB.ui.kpi("Período anterior comparable", h.escape(rp ? rp.valor : "—"), "history", null, x.c.comparar === "anio" ? "mismas fechas del año anterior" : "misma duración, justo antes") +
      SB.ui.kpi("Meta", h.escape(def.meta ? K.METAS[def.meta].texto.replace(/^Meta( propuesta)? /, "") : "Sin meta definida"), "flag", null, def.meta ? "propuesta del equipo" : "reporte descriptivo") +
      SB.ui.kpi("Filas en el detalle", h.number(r.tabla ? r.tabla.rows.length : 0), "table", null, "tabla inferior") + "</section>";
    var grafica = r.chart && !r.chart.empty
      ? '<section class="card">' + SB.ui.cardHeader(h.escape(r.chart.titulo || def.titulo), h.escape(r.chart.nota || "Pase el cursor para ver cada valor.")) + '<div class="card-body"><div class="chart-frame academic-chart"><canvas id="acad-chart" role="img" aria-label="' + h.escape(r.chart.titulo || def.titulo) + '. Los valores exactos están en la tabla."></canvas></div></div></section>'
      : '<section class="card">' + SB.ui.cardHeader("Gráfico", "") + '<div class="card-body"><p class="section-subtitle">' + h.escape((r.chart && r.chart.nota) || "Sin datos para graficar en esta selección.") + "</p></div></section>";
    var html = kpis + '<div class="report-grid">' + grafica + lectura(r, def) + "</div>" + (r.tabla ? tablaPortal(tablaId, r.tabla, "Detalle · " + h.escape(def.titulo)) : "");
    return { html: html, after: function () { if (r.chart && !r.chart.empty) grafico("acad-chart", r.chart); } };
  }

  /** Sección compacta de un reporte del dashboard de 24 dentro de una página existente (se completa al llegar los datos). */
  function seccion(idReporte, state, area, titulo, maxFilas) {
    var id = "sec-" + String(idReporte).replace(/\./g, "-");
    function llenar() {
      var box = document.getElementById(id);
      if (!box) return;
      var K = window.SBCat, def = K.R[idReporte], x = contexto(state, area);
      if (x.sinDatos) { box.innerHTML = SB.ui.cardHeader(h.escape(titulo), h.escape(x.motivo)); return; }
      var r = def.compute(x.c, x.p), cols = r.tabla ? r.tabla.cols : [], fmt = {};
      cols.forEach(function (c) { if (c[2]) fmt[c[0]] = formateador(c[2]); });
      var filas = r.tabla ? r.tabla.rows.slice(0, maxFilas || 8) : [];
      box.innerHTML = SB.ui.cardHeader(h.escape(titulo) + ' <span class="badge badge-green">' + h.escape(r.valor) + "</span>", "Datos académicos · " + h.escape(rango(x))) +
        '<div class="insight-list" style="margin:10px 0 14px"><p class="insight-item"><span><strong>Qué vemos.</strong> ' + h.escape(r.vemos) + '</span></p><p class="insight-item"><span><strong>Qué deducimos.</strong> ' + h.escape(r.deducimos) + "</span></p></div>" +
        (filas.length ? '<div class="table-wrap"><table class="data-table"><thead><tr>' + cols.map(function (c) { return '<th scope="col"' + (c[2] ? ' class="right"' : "") + ">" + h.escape(c[1]) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          filas.map(function (row) { return "<tr>" + cols.map(function (c) { return "<td" + (c[2] ? ' class="right num"' : "") + ">" + h.escape(c[2] ? fmt[c[0]](row[c[0]]) : row[c[0]]) + "</td>"; }).join("") + "</tr>"; }).join("") +
          "</tbody></table></div>" + (r.tabla.rows.length > filas.length ? '<p class="section-subtitle">Se muestran ' + filas.length + " de " + r.tabla.rows.length + " registros.</p>" : "") : "");
    }
    cargar().then(function () { Promise.resolve().then(llenar); }, function (e) {
      var box = document.getElementById(id); if (box) box.innerHTML = SB.ui.cardHeader(h.escape(titulo), "No se pudieron leer los datos académicos: " + h.escape(e.message));
    });
    return '<section class="card full-row sede-section" id="' + id + '">' + SB.ui.cardHeader(h.escape(titulo), "Preparando datos académicos…") + "</section>";
  }

  /** Arranca una página: dibuja de inmediato (cargando) y vuelve a dibujar cuando llegan los datos. */
  function montar(pageId, dibujar, despues) {
    var pendiente = null;
    SB.ui.mount(pageId, function (ctx) { var out = dibujar(ctx); pendiente = out.after || null; return out.html; },
      function (ctx) { if (pendiente) pendiente(ctx); if (despues) despues(ctx); });
    if (!listo()) cargar().then(function () { SB.ui.render(); }, function () { SB.ui.render(); });
  }

  SB.academico = { cargar: cargar, listo: listo, contexto: contexto, rango: rango, grafico: grafico, lectura: lectura, tablaPortal: tablaPortal,
    aviso: aviso, cargando: cargando, reporte: reporte, montar: montar, seccion: seccion, sedes: sedes, sedeDeAlmacen: sedeDeAlmacen, almacenDeSede: almacenDeSede,
    nombreSede: nombreSede, formateador: formateador };
})();
