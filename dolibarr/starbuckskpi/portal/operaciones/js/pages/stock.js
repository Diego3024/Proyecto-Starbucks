(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  function entries(c) {
    return [
      {
        name: "Suficiente",
        value: c.rows.filter(function (r) {
          return r.status === "ok";
        }).length,
        color: "#006241",
      },
      {
        name: "Stock bajo",
        value: c.rows.filter(function (r) {
          return r.status === "low";
        }).length,
        color: "#d2ac63",
      },
      { name: "Sin stock", value: c.summary.zero, color: "#cc756e" },
    ];
  }
  k.register({
    id: "stock",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Registros de stock",
          h.number(s.total),
          "package",
          "una fila por producto y almacén",
        ],
        [
          "Bajo el mínimo",
          h.number(s.low),
          "triangle-alert",
          "incluye productos sin stock",
        ],
        [
          "Sin stock",
          h.number(s.zero),
          "circle-alert",
          "existencia igual o menor a cero",
        ],
        [
          "Valor referencial",
          h.money(s.value),
          "coins",
          "existencia × PMP o costo registrado",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Estado de las existencias",
        "Registros por producto y almacén · no suma unidades distintas",
        "stock-chart",
        c.rows.length,
        SB.ui.legend(entries(c), c.summary.total),
      );
    },
    side: function (c) {
      return k.listPanel(
        "Prioridades de reposición",
        c.rows
          .filter(function (r) {
            return r.replenish > 0;
          })
          .sort(function (a, b) {
            return a.quantity / a.minimum - b.quantity / b.minimum;
          })
          .slice(0, 4)
          .map(function (r) {
            return {
              title: r.productName + " · " + r.warehouseName,
              text:
                "Disponible: " +
                r.quantity +
                " " +
                r.unit +
                " · mínimo " +
                r.minimum,
              value: "+" + r.replenish + " " + r.unit,
              icon: r.quantity ? "package-plus" : "circle-alert",
            };
          }),
        "Reposición sugerida = objetivo − existencia, solo cuando el stock está por debajo del mínimo.",
      );
    },
    after: function (c) {
      SB.charts.donut("stock-chart", entries(c));
    },
    tableTitle: "Existencias y reposición sugerida",
    subtitle:
      "Saldo actual por producto y almacén · cada cantidad mantiene su unidad",
    sortKey: "quantity",
    sortDir: "asc",
    columns: [
      k.col("product", "Código", k.ref),
      k.col("productName", "Producto"),
      k.col("quantity", "Actual", k.quantity, true),
      k.col("minimum", "Mínimo", k.quantity, true),
      k.col("target", "Objetivo", k.quantity, true),
      k.col(
        "replenish",
        "Reponer",
        function (v, r) {
          return v
            ? '<strong class="critical-count">' + h.qty(v, r.unit) + "</strong>"
            : "—";
        },
        true,
      ),
      k.col("status", "Estado", k.status),
    ],
    exportFields: [
      ["Código", "product"],
      ["Producto", "productName"],
      ["Unidad", "unit"],
      ["Actual", "quantity"],
      ["Mínimo", "minimum"],
      ["Objetivo", "target"],
      ["Reposición sugerida", "replenish"],
      ["Estado", "statusLabel"],
      ["Costo unitario registrado", "costCents", k.money],
      ["Valor referencial", "inventoryValueCents", k.money],
    ],
    detailTitle: "Detalle de existencias",
    detailFields: [
      ["Producto", "productName"],
      ["Código", "product", null, true],
      ["Almacén", "warehouseName"],
      ["Fecha del corte", "date", h.dateLabel],
      [
        "Existencia",
        "quantity",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Mínimo",
        "minimum",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Objetivo",
        "target",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Reposición sugerida",
        "replenish",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      ["Costo unitario registrado", "costCents", k.money],
      ["Valor referencial", "inventoryValueCents", k.money],
    ],
    detailNote:
      "La sugerencia no descuenta compras pendientes, reservas ni stock en tránsito. El valor usa un costo sintético, sin afirmar un método contable.",
    before: function (c) {
      // «Qué deducimos» con los mismos registros de la página (sin datos adicionales).
      var s = c.summary, h = SB.h, crit = c.rows.filter(function (r) { return r.quantity < r.minimum; })
        .sort(function (a, b) { return a.quantity / (a.minimum || 1) - b.quantity / (b.minimum || 1); })[0];
      if (!c.rows.length) return "";
      return '<section class="insight-card full-row academic-insight" style="margin-bottom:18px"><h2 class="insight-title">' + h.icon("sparkles") + 'Qué deducimos</h2><div class="insight-list"><p class="insight-item"><span>' +
        "<strong>" + h.number(s.low) + " de " + h.number(s.total) + "</strong> combinaciones producto–almacén están bajo su mínimo (" + h.number(s.zero) + " sin stock)." +
        (crit ? " La más crítica es <strong>" + h.escape(crit.productName) + "</strong> en " + h.escape(crit.warehouseName) + " (disponible " + h.number(crit.quantity) + ", mínimo " + h.number(crit.minimum) + ")." : "") +
        " Conviene confirmar el conteo y reponer primero las que ya están en cero; la cobertura en días está en Anticipar → Cobertura de stock.</span></p></div></section>";
    },
    notes: function () {
      return k.note(
        "No se agregan kilos, litros y unidades. Las sugerencias son de revisión; crear una orden de compra requiere considerar las compras pendientes.",
      );
    },
  });
})();
