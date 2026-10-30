(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function render(c) {
    var s = c.summary;
    ui.setExport(function () {
      return {
        kpis: [
          ["Ventas netas", h.money(s.revenue)],
          ["Costo de ventas", h.money(s.cost)],
          ["Margen bruto en soles", h.money(s.gross)],
          ["Margen bruto", h.pct(s.margin)],
        ],
        headers: [
          "Producto",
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
        "vs. mes anterior",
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
        "vs. mes anterior",
        true,
      ) +
      ui.kpi(
        "Margen bruto",
        h.pct(s.margin),
        "chart-pie",
        null,
        "margen / ventas netas",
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
      ui.cardHeader("Margen por producto", "Porcentaje sobre su venta neta") +
      '<div class="card-body">' +
      c.products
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
      title: "Detalle de rentabilidad",
      rows: c.products,
      searchFields: ["name", "id"],
      searchPlaceholder: "Buscar producto…",
      sortKey: "gross",
      columns: [
        {
          key: "name",
          label: "Producto",
          render: function (p) {
            return ui.productCell(p);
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
            return ui.detailButton(p.id, p.name);
          },
        },
      ],
      onDetail: ui.productDetail,
    });
    return (
      kpis +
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
  ui.mount("profitability", render);
})();
