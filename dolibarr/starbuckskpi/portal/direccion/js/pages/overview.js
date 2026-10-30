(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui,
    mode = "day";
  function render(c) {
    var s = c.summary,
      p = c.prior,
      leader = c.products[0],
      share = leader && s.revenue ? leader.revenue / s.revenue : 0;
    ui.setExport(function () {
      var time = SB.store.series(c.rows, c.state.period, "day");
      return {
        kpis: [
          ["Ventas netas", h.money(s.revenue)],
          ["Comprobantes", h.number(s.invoices)],
          ["Ticket promedio neto", h.moneyFull(s.ticket)],
          ["Margen bruto", h.pct(s.margin)],
        ],
        headers: ["Fecha", "Comprobantes", "Ventas netas"],
        rows: time.values.map(function (v, i) {
          return [
            c.state.period + "-" + time.labels[i],
            time.counts[i],
            h.moneyFull(v),
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid" aria-label="Indicadores principales">' +
      ui.kpi(
        "Ventas netas",
        h.money(s.revenue),
        "wallet",
        h.change(s.revenue, p.revenue),
        p.revenue ? "vs. mes anterior" : "sin comparativo disponible",
        true,
      ) +
      ui.kpi(
        "Comprobantes",
        h.number(s.invoices),
        "receipt-text",
        h.change(s.invoices, p.invoices),
        "comprobantes del periodo",
      ) +
      ui.kpi(
        "Ticket promedio neto",
        h.moneyFull(s.ticket),
        "shopping-bag",
        h.change(s.ticket, p.ticket),
        "por comprobante",
      ) +
      ui.kpi(
        "Margen bruto",
        h.pct(s.margin),
        "chart-pie",
        null,
        "sobre las ventas netas",
      ) +
      "</section>";
    var timeline =
      '<section class="card">' +
      ui.cardHeader(
        "Evolución de ventas",
        "Una perspectiva del periodo seleccionado",
        '<div class="segmented no-print" aria-label="Agrupación de ventas"><button data-time="day" class="' +
          (mode === "day" ? "active" : "") +
          '" aria-pressed="' +
          (mode === "day") +
          '">Día</button><button data-time="week" class="' +
          (mode === "week" ? "active" : "") +
          '" aria-pressed="' +
          (mode === "week") +
          '">Semana</button></div>',
      ) +
      '<div class="card-body"><div class="chart-frame"><canvas id="revenue-chart" role="img" aria-label="Evolución de ventas netas. Detalle disponible al exportar el reporte."></canvas></div><div class="chart-legend"><span class="legend-key"><span class="legend-line"></span>' +
      h.periodLabel(c.state.period) +
      "</span>" +
      (p.revenue
        ? '<span class="legend-key"><span class="legend-dashed"></span>' +
          h.periodLabel(c.priorPeriod) +
          "</span>"
        : "") +
      "</div></div></section>";
    var categories =
      '<section class="card">' +
      ui.cardHeader("Composición de ventas", "Participación por categoría") +
      '<div class="card-body"><div class="donut-frame"><canvas id="category-chart" role="img" aria-label="Participación por categoría, detallada debajo del gráfico."></canvas><div class="donut-label"><strong class="num">' +
      h.money(s.revenue) +
      "</strong><span>ventas netas</span></div></div>" +
      ui.breakdown(c.categories, s.revenue, false) +
      "</div></section>";
    var top =
      '<section class="card">' +
      ui.cardHeader(
        "Destacados por ventas netas",
        "Ordenados por importe del período; un precio alto puede liderar con menos unidades",
        '<a class="text-link" href="' +
          ui.link("products") +
          '">Ver productos ' +
          h.icon("arrow-up-right") +
          "</a>",
      ) +
      '<div class="table-wrap" style="margin-top:19px"><table class="data-table"><caption class="sr-only">Productos destacados</caption><thead><tr><th>Producto</th><th class="right">Ventas netas</th><th class="right">Participación</th></tr></thead><tbody>' +
      c.products
        .slice(0, 3)
        .map(function (product, i) {
          return (
            "<tr><td>" +
            ui.productCell(product, i + 1) +
            '</td><td class="right strong num">' +
            h.money(product.revenue) +
            '</td><td class="right"><span class="badge badge-green num">' +
            h.pct(s.revenue ? product.revenue / s.revenue : 0) +
            "</span></td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>" + ui.cardHeader("Más vendidos por unidades", "Cantidad vendida con los mismos filtros; puede diferir del ranking por importe") +
      '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Productos más vendidos por unidades</caption><thead><tr><th>Producto</th><th class="right">Unidades</th><th class="right">Ventas netas</th></tr></thead><tbody>' +
      c.products.slice().sort((a,b)=>b.units-a.units || b.revenue-a.revenue).slice(0,3).map((p,i)=>'<tr><td>'+ui.productCell(p,i+1)+'</td><td class="right strong num">'+h.number(p.units)+'</td><td class="right num">'+h.money(p.revenue)+'</td></tr>').join("") +
      '</tbody></table></div></section>';
    var insight =
      '<section class="insight-card"><h2 class="insight-title">' +
      h.icon("sparkles") +
      'Lectura gerencial</h2><div class="insight-list"><p class="insight-item">' +
      (leader
        ? "<span><strong>" +
          h.escape(leader.name) +
          "</strong> concentra el <strong>" +
          h.pct(share) +
          "</strong> de las ventas del periodo.</span>"
        : "<span>No hay ventas en la selección.</span>") +
      '</p><p class="insight-item"><span>De cada S/ 100 de ventas netas, <strong>' +
      h.money(s.margin == null ? null : Math.round(s.margin * 10000)) +
      '</strong> corresponden al margen bruto.</span></p><p class="insight-item"><span><strong>' +
      h.number(s.recurring) +
      ' clientes identificados</strong> registran más de una compra en esta selección.</span></p></div><div class="insight-foot">' +
      h.icon("info") +
      "Calculado sobre los filtros actuales</div></section>";
    return (
      kpis +
      '<div class="report-grid">' +
      timeline +
      categories +
      '</div><div class="report-grid bottom-grid">' +
      top +
      insight +
      "</div>"
    );
  }
  function after(c) {
    var current = SB.store.series(c.rows, c.state.period, mode),
      prior = c.priorRows.length
        ? SB.store.series(c.priorRows, c.priorPeriod, mode)
        : null;
    var labels =
      current.labels.length >= (prior ? prior.labels.length : 0)
        ? current.labels
        : prior.labels;
    SB.charts.line(
      "revenue-chart",
      labels,
      current.values,
      prior ? prior.values : null,
      h.periodLabel(c.priorPeriod),
    );
    SB.charts.donut("category-chart", c.categories);
    document.querySelectorAll("[data-time]").forEach(function (b) {
      b.addEventListener("click", function () {
        mode = b.dataset.time;
        ui.render();
      });
    });
  }
  ui.mount("overview", render, after);
})();
