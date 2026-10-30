(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  function entries(c) {
    return [
      { name: "Sin diferencia", value: c.summary.ok, color: "#006241" },
      {
        name: "Con diferencia",
        value: c.summary.differences,
        color: "#cc756e",
      },
    ];
  }
  k.register({
    id: "inventory",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Partidas contadas",
          h.number(s.total),
          "clipboard-check",
          "último inventario disponible",
        ],
        [
          "Sin diferencia",
          h.number(s.ok),
          "circle-check",
          "conteo igual al stock teórico",
        ],
        [
          "Con diferencia",
          h.number(s.differences),
          "triangle-alert",
          "productos por revisar",
        ],
        [
          "Impacto neto referencial",
          h.moneyFull(s.impact),
          "scale",
          "diferencia × costo unitario registrado",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Resultado del conteo",
        "Productos comparados, sin mezclar unidades",
        "inventory-chart",
        c.rows.length,
        SB.ui.legend(entries(c), c.summary.total),
      );
    },
    side: function (c) {
      return k.listPanel(
        "Diferencias detectadas",
        c.rows
          .filter(function (r) {
            return r.difference !== 0;
          })
          .sort(function (a, b) {
            return a.impactCents - b.impactCents;
          })
          .slice(0, 4)
          .map(function (r) {
            return {
              title: r.productName,
              text:
                "Teórico " +
                r.theoretical +
                " · físico " +
                r.counted +
                " " +
                r.unit,
              value: h.signed(r.difference) + " " + r.unit,
            };
          }),
        "Se muestran únicamente conteos finalizados y registrados en Dolibarr. La ausencia de inventarios no demuestra que no existan diferencias.",
      );
    },
    after: function (c) {
      SB.charts.donut("inventory-chart", entries(c));
    },
    tableTitle: "Comparación de inventario",
    subtitle: function (c) {
      return c.summary.date
        ? (c.summary.inventoryCount > 1 ? c.summary.inventoryCount + " inventarios" : "Inventario " + c.summary.inventoryId) +
            " · " +
            h.dateLabel(c.summary.date) +
            " · último conteo disponible al corte"
        : "Sin inventarios al corte";
    },
    sortKey: "difference",
    sortDir: "asc",
    columns: [
      k.col("product", "Código", k.ref),
      k.col("productName", "Producto"),
      k.col("theoretical", "Teórico", k.quantity, true),
      k.col("counted", "Físico", k.quantity, true),
      k.col(
        "difference",
        "Diferencia",
        function (v, r) {
          return (
            '<strong class="' +
            (v ? "critical-count" : "") +
            '">' +
            h.signed(v) +
            " " +
            h.escape(r.unit) +
            "</strong>"
          );
        },
        true,
      ),
      k.col("impactCents", "Impacto", k.money, true),
      k.col("status", "Situación", k.status),
    ],
    exportFields: [
      ["Inventario", "inventoryId"],
      ["Fecha del conteo", "date", h.dateLabel],
      ["Código", "product"],
      ["Producto", "productName"],
      ["Unidad", "unit"],
      ["Teórico", "theoretical"],
      ["Físico", "counted"],
      ["Diferencia", "difference"],
      ["Impacto referencial", "impactCents", k.money],
      ["Situación", "statusLabel"],
    ],
    detailTitle: "Detalle del conteo",
    detailFields: [
      ["Inventario", "inventoryId", null, true],
      ["Fecha del conteo", "date", h.dateLabel],
      ["Producto", "productName"],
      ["Unidad", "unit"],
      ["Stock teórico", "theoretical"],
      ["Conteo físico", "counted"],
      ["Diferencia", "difference", h.signed],
      ["Impacto neto referencial", "impactCents", k.money],
    ],
    detailNote:
      "Diferencia = físico − teórico. La fecha de este conteo no equivale a la fecha del corte de stock.",
    notes: function () {
      return k.note(
        "No se suman diferencias de unidades incompatibles. El impacto económico es referencial y no constituye una valorización contable oficial.",
      );
    },
  });
})();
