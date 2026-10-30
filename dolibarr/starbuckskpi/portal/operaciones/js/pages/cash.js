(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  k.register({
    id: "cash",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Apertura de caja",
          h.money(s.opening),
          "wallet",
          "fondo inicial de efectivo",
        ],
        [
          "Cobros del día",
          h.moneyFull(s.receipts),
          "coins",
          "con IGV · selección actual",
        ],
        [
          "Efectivo esperado",
          h.moneyFull(s.cashExpected),
          "banknote",
          "apertura + cobros en efectivo",
        ],
        [
          "Diferencia declarada",
          h.moneyFull(s.difference),
          s.difference ? "triangle-alert" : "circle-check",
          "declarado menos esperado",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Esperado frente a declarado",
        "Comparación por medio de pago · con IGV",
        "cash-chart",
        c.rows.length,
        '<div class="chart-legend"><span class="legend-key"><span class="legend-dot" style="background:#006241"></span>Esperado</span><span class="legend-key"><span class="legend-dot" style="background:#c8b080"></span>Declarado</span></div>',
      );
    },
    side: function (c) {
      var s = c.summary;
      return k.panel(
        "Total declarado al cierre",
        h.moneyFull(s.declared),
        "Esperado total: " + h.moneyFull(s.expected),
        s.difference
          ? "Existe una diferencia de <strong>" +
              h.moneyFull(s.difference) +
              "</strong>. Revisa el arqueo del medio afectado."
          : "La selección no presenta diferencias entre lo esperado y lo declarado.",
        "clipboard-check",
      );
    },
    after: function (c) {
      SB.charts.series(
        "cash-chart",
        c.rows.map(function (r) {
          return r.methodName;
        }),
        [
          {
            label: "Esperado",
            data: c.rows.map(function (r) {
              return r.expectedCents;
            }),
          },
          {
            label: "Declarado",
            backgroundColor: "#c8b080",
            data: c.rows.map(function (r) {
              return r.declaredCents;
            }),
          },
        ],
        { currency: true },
      );
    },
    tableTitle: "Arqueo por medio de pago",
    subtitle:
      "Importes del cierre registrado; no se crean cierres ni se infiere un almacén para la caja",
    sortKey: "methodName",
    sortDir: "asc",
    searchFields: ["register", "methodName", "statusLabel"],
    columns: [
      k.col("register", "Caja", k.ref),
      k.col("methodName", "Medio"),
      k.col("openingCents", "Apertura", k.money, true),
      k.col("receiptsCents", "Cobros", k.money, true),
      k.col("expectedCents", "Esperado", k.money, true),
      k.col("declaredCents", "Declarado", k.money, true),
      k.col(
        "differenceCents",
        "Diferencia",
        function (v) {
          return (
            '<span class="' +
            (v ? "critical-count" : "") +
            '">' +
            h.moneyFull(v) +
            "</span>"
          );
        },
        true,
      ),
      k.col("status", "Situación", k.status),
    ],
    exportFields: [
      ["Caja", "register"],
      ["Medio", "methodName"],
      ["Apertura", "openingCents", k.money],
      ["Cobros", "receiptsCents", k.money],
      ["Esperado", "expectedCents", k.money],
      ["Declarado", "declaredCents", k.money],
      ["Diferencia", "differenceCents", k.money],
      ["Situación", "statusLabel"],
      ["Cierre", "closedAt", h.timestamp],
    ],
    detailTitle: "Detalle del cierre",
    detailFields: [
      ["Referencia", "id", null, true],
      ["Caja", "register"],
      ["Medio de pago", "methodName"],
      ["Responsable registrado", "responsible"],
      ["Fondo inicial", "openingCents", k.money],
      ["Cobros con IGV", "receiptsCents", k.money],
      ["Esperado", "expectedCents", k.money],
      ["Declarado", "declaredCents", k.money],
      ["Diferencia", "differenceCents", k.money],
      ["Hora de cierre", "closedAt", h.timestamp],
    ],
    detailNote:
      "Se requieren cierres de caja y una relación POS–almacén validada para presentar este reporte.",
    notes: function () {
      return k.note(
        "Diferencia = declarado − esperado. Un valor negativo indica faltante. El total esperado suma apertura y cobros; la tarjeta no incorpora fondo inicial.",
      );
    },
  });
})();
