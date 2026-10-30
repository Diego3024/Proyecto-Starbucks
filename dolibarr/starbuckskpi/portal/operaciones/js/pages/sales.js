(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  function productGroups(rows) {
    return SB.store
      .group(rows, "productName", "netCents")
      .sort(function (a, b) {
        return b.value - a.value;
      });
  }
  k.register({
    id: "sales",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Ventas sin IGV",
          h.money(s.net),
          "coins",
          "importes netos de la jornada",
        ],
        ["Comprobantes", h.number(s.tickets), "receipt", "comprobantes únicos"],
        [
          "Ticket promedio",
          h.moneyFull(s.ticket),
          "chart-no-axes-combined",
          "ventas sin IGV / comprobantes",
        ],
        [
          "Unidades vendidas",
          h.number(s.units),
          "shopping-bag",
          "productos del detalle",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Ventas por hora",
        "Importes sin IGV · jornada seleccionada",
        "sales-chart",
        c.rows.length,
      );
    },
    side: function (c) {
      var g = productGroups(c.rows),
        top = g[0];
      return k.panel(
        "Producto con mayor venta",
        top ? h.money(top.value) : h.money(0),
        top ? h.escape(top.name) : "Sin productos para la selección",
        h.number(c.summary.tickets) +
          " comprobantes · Total con IGV: <strong>" +
          h.moneyFull(c.summary.gross) +
          "</strong>.",
        "cup-soda",
      );
    },
    after: function (c) {
      var hours = Array.from({ length: 24 }, function (_, i) {
          return i;
        }),
        values = hours.map(function (hr) {
          return SB.store.sum(
            c.rows.filter(function (r) {
              return r.hour === hr;
            }),
            "netCents",
          );
        });
      SB.charts.series(
        "sales-chart",
        hours.map(function (hr) {
          return hr + ":00";
        }),
        [{ label: "Ventas sin IGV", data: values }],
        { currency: true },
      );
    },
    tableTitle: "Líneas facturadas de la jornada",
    subtitle:
      "Importes sin IGV y con IGV separados · cada fila es una línea; los comprobantes se cuentan una sola vez",
    columns: [
      k.col("invoiceId", "Comprobante", k.ref),
      k.col("time", "Hora"),
      k.col("productName", "Producto"),
      k.col("quantity", "Cant.", k.quantity, true),
      k.col("netCents", "Sin IGV", k.money, true),
      k.col("grossCents", "Con IGV", k.money, true),
      k.col("status", "Pago", k.status),
    ],
    searchFields: ["id", "invoiceId", "productName", "statusLabel", "register"],
    sortKey: "time",
    exportFields: [
      ["Comprobante", "invoiceId"],
      ["Fecha", "date", h.dateLabel],
      ["Hora", "time"],
      ["Producto", "productName"],
      ["Cantidad", "quantity"],
      ["Sin IGV", "netCents", k.money],
      ["IGV", "taxCents", k.money],
      ["Con IGV", "grossCents", k.money],
      ["Pago", "statusLabel"],
      ["Caja", "register"],
    ],
    detailTitle: "Detalle del comprobante",
    detailFields: [
      ["Comprobante", "invoiceId", null, true],
      ["Fecha", "date", h.dateLabel],
      ["Hora", "time"],
      ["Producto", "productName"],
      [
        "Cantidad",
        "quantity",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      ["Sin IGV", "netCents", k.money],
      ["IGV", "taxCents", k.money],
      ["Con IGV", "grossCents", k.money],
      ["Situación de pago", "statusLabel"],
      ["Caja", "register"],
    ],
    detailNote:
      "Las líneas se agrupan por factura para contar comprobantes únicos. Facturado no equivale a cobrado.",
    notes: function () {
      return k.note(
        "Las ventas se muestran <strong>sin IGV</strong>; caja utiliza cobros <strong>con IGV</strong>. Se toman los impuestos registrados de cada línea. Se incluyen facturas normales válidas, pagadas o pendientes; se excluyen borradores, anulaciones, anticipos y notas de crédito.",
      );
    },
  });
})();
