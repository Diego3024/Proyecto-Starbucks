(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui,
    vista = "producto";
  // Margen por categoría (reporte 3.7.2.2 del dashboard de 24) con las mismas ventas y costos del portal.
  function porCategoria(c) {
    return SB.config.categories
      .filter(function (x) { return x.id !== "all"; })
      .map(function (x) {
        var r = SB.store.summarize(c.rows.filter(function (row) { return row.category === x.id; }));
        return Object.assign({ id: "cat-" + x.id, name: x.name, categoryName: "Categoría" }, r);
      })
      .filter(function (x) { return x.revenue > 0; })
      .sort(function (a, b) { return (b.gross || 0) - (a.gross || 0); });
  }
  function render(c) {
    var s = c.summary,
      items = vista === "categoria" ? porCategoria(c) : c.products,
      etiqueta = vista === "categoria" ? "Categoría" : "Producto",
      conMargen = items.filter(function (p) { return p.margin != null; }).slice().sort(function (a, b) { return b.margin - a.margin; }),
      mejor = conMargen[0], peor = conMargen[conMargen.length - 1];
    ui.setExport(function () {
      return {
        kpis: [
          ["Ventas netas", h.money(s.revenue)],
          ["Costo de ventas", h.money(s.cost)],
          ["Margen bruto en soles", h.money(s.gross)],
          ["Margen bruto", h.pct(s.margin)],
        ],
        headers: [
          etiqueta,
          "Ventas netas",
          "Costo registrado",
          "Margen bruto",
          "Margen %",
        ],
        rows: ui.tableRows("profitability").map(function (p) {
          return [
            p.name,
            h.moneyFull(p.revenue),
            h.moneyFull(p.cost),
            h.moneyFull(p.gross),
            h.pct(p.margin),
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Ventas netas",
        h.money(s.revenue),
        "wallet",
        h.change(s.revenue, c.prior.revenue),
        (SB.compareLabel ? SB.compareLabel() : "vs. mes anterior"),
      ) +
      ui.kpi(
        "Costo de ventas",
        h.money(s.cost),
        "coins",
        null,
        "costo registrado de productos",
      ) +
      ui.kpi(
        "Margen bruto en soles",
        h.money(s.gross),
        "chart-no-axes-combined",
        h.change(s.gross, c.prior.gross),
        (SB.compareLabel ? SB.compareLabel() : "vs. mes anterior"),
        true,
      ) +
      ui.kpi(
        "Margen bruto",
        h.pct(s.margin),
        "chart-pie",
        null,
        SB.store && SB.store.marginCaption ? SB.store.marginCaption(s, "margen / ventas netas") : "margen / ventas netas",
      ) +
      "</section>";
    var composition =
      '<section class="card">' +
      ui.cardHeader(
        "Cómo se componen las ventas",
        "Distribución entre costo y margen bruto",
      ) +
      '<div class="card-body"><div class="margin-bar" role="img" aria-label="Margen bruto ' +
      h.pct(s.margin) +
      ", costo de ventas " +
      h.pct(s.margin == null ? null : 1 - s.margin) +
      '"><span style="width:' +
      (s.margin == null ? 0 : Math.max(0,Math.min(100,s.margin * 100))) +
      '%">' +
      h.pct(s.margin) +
      '</span><span style="width:' +
      (s.margin == null ? 0 : Math.max(0,Math.min(100,(1 - s.margin) * 100))) +
      '%">' +
      h.pct(s.margin == null ? null : 1 - s.margin) +
      '</span></div><div class="chart-legend" style="margin-bottom:18px"><span class="legend-key"><span class="legend-dot" style="background:#006241"></span>Margen bruto</span><span class="legend-key"><span class="legend-dot" style="background:#c4ac7b"></span>Costo de ventas</span></div><div class="statement-row"><span>Ventas netas</span><strong class="num">' +
      h.money(s.revenue) +
      '</strong></div><div class="statement-row"><span>Menos costo de ventas</span><strong class="num">' +
      h.money(s.cost) +
      '</strong></div><div class="statement-row total"><span>Margen bruto</span><strong class="num">' +
      h.money(s.gross) +
      "</strong></div></div></section>";
    var margins =
      '<section class="card">' +
      ui.cardHeader("Margen por " + etiqueta.toLowerCase(), "Porcentaje sobre su venta neta",
        '<div class="segmented no-print" aria-label="Ver margen por"><button data-vista="producto" class="' + (vista === "producto" ? "active" : "") + '" aria-pressed="' + (vista === "producto") +
        '">Producto</button><button data-vista="categoria" class="' + (vista === "categoria" ? "active" : "") + '" aria-pressed="' + (vista === "categoria") + '">Categoría</button></div>') +
      '<div class="card-body">' +
      items
        .slice()
        .sort(function (a, b) {
          return b.margin - a.margin;
        })
        .map(function (p) {
          return (
            '<div class="bar-item" style="margin-bottom:15px"><div class="bar-heading"><span>' +
            h.escape(p.name) +
            "</span><strong>" +
            h.pct(p.margin) +
            '</strong></div><div class="bar-track"><div class="bar-fill" style="width:' +
            p.margin * 100 +
            '%"></div></div></div>'
          );
        })
        .join("") +
      "</div></section>";
    var table = ui.table({
      id: "profitability",
      title: "Detalle de rentabilidad por " + etiqueta.toLowerCase(),
      rows: items,
      searchFields: ["name", "id"],
      searchPlaceholder: "Buscar producto…",
      sortKey: "gross",
      columns: [
        {
          key: "name",
          label: etiqueta,
          render: function (p) {
            return vista === "categoria" ? "<strong>" + h.escape(p.name) + "</strong>" : ui.productCell(p);
          },
        },
        {
          key: "revenue",
          label: "Ventas netas",
          align: "right",
          render: function (p) {
            return h.money(p.revenue);
          },
        },
        {
          key: "cost",
          label: "Costo registrado",
          align: "right",
          render: function (p) {
            return h.money(p.cost);
          },
        },
        {
          key: "gross",
          label: "Margen bruto",
          align: "right",
          render: function (p) {
            return '<span class="strong">' + h.money(p.gross) + "</span>";
          },
        },
        {
          key: "margin",
          label: "Margen %",
          align: "right",
          render: function (p) {
            return (
              '<span class="badge badge-green">' + h.pct(p.margin) + "</span>"
            );
          },
        },
        {
          key: "action",
          label: '<span class="sr-only">Detalle</span>',
          sortable: false,
          align: "right",
          render: function (p) {
            return vista === "categoria" ? "" : ui.detailButton(p.id, p.name);
          },
        },
      ],
      onDetail: ui.productDetail,
    });
    var deducimos = mejor && peor && mejor !== peor
      ? '<section class="insight-card full-row academic-insight"><h2 class="insight-title">' + h.icon("sparkles") + "Qué deducimos</h2><div class=\"insight-list\"><p class=\"insight-item\"><span>" +
        "<strong>" + h.escape(mejor.name) + "</strong> retiene más de cada sol vendido (" + h.pct(mejor.margin) + " de margen bruto) y <strong>" + h.escape(peor.name) + "</strong> menos (" + h.pct(peor.margin) + "). " +
        "Vender mucho no siempre significa aportar más: conviene revisar promociones de alta venta y bajo margen.</span></p></div></section>"
      : "";
    return (
      kpis +
      deducimos +
      '<div class="report-grid">' +
      composition +
      margins +
      "</div>" +
      table +
      '<div class="metric-note">' +
      h.icon("info") +
      "<span><strong>Cómo interpretar este reporte.</strong> El margen bruto considera el costo registrado de los productos. No incluye alquiler, remuneraciones ni otros gastos; por eso no representa la utilidad neta.</span></div>"
    );
  }
  ui.mount("profitability", render, function () {
    document.querySelectorAll("[data-vista]").forEach(function (b) {
      b.addEventListener("click", function () { vista = b.dataset.vista; ui.render(); });
    });
  });
})();
