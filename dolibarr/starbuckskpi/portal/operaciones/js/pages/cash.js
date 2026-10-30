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
          s.opening == null ? "Sin apertura" : h.money(s.opening),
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
          "Efectivo cobrado",
          h.moneyFull(s.cashReceipts),
          "banknote",
          "cobros enlazados a facturas",
        ],
        [
          "Diferencia declarada",
          s.hasReconciliation ? h.moneyFull(s.difference) : "Sin arqueo",
          !s.hasReconciliation ? "clipboard-clock" : (s.difference ? "triangle-alert" : "circle-check"),
          "requiere apertura y cierre declarado",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Cobros por medio de pago",
        "Pagos registrados en Dolibarr · con IGV",
        "cash-chart",
        c.rows.length,
        "",
      );
    },
    side: function (c) {
      var s = c.summary;
      if (!s.hasReconciliation) return k.panel(
        "Cuadre pendiente de arqueo", "Sin cierre",
        "Cobros registrados: " + h.moneyFull(s.receipts),
        "Los pagos no permiten conocer cuánto efectivo se contó. Registra apertura, ingresos/retiros de caja y cierre declarado antes de calcular un faltante o sobrante.", "clipboard-clock");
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
      var groups = SB.store.group(c.rows, "methodName", "receiptsCents");
      SB.charts.series(
        "cash-chart",
        groups.map(function (r) {
          return r.name;
        }),
        [
          {
            label: "Cobrado",
            data: groups.map(function (r) {
              return r.value;
            }),
          },
        ],
        { currency: true },
      );
    },
    tableTitle: "Cobros y estado del arqueo",
    subtitle:
      "Según fecha del pago; agrupados por almacén de la factura y medio. El almacén no identifica una caja o turno.",
    sortKey: "methodName",
    sortDir: "asc",
    searchFields: ["register", "methodName", "statusLabel"],
    columns: [
      k.col("register", "Caja", k.ref),
      k.col("warehouseName", "Almacén"),
      k.col("methodName", "Medio"),
      k.col("paymentCount", "Pagos", h.number, true),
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
            (v == null ? "Sin arqueo" : h.moneyFull(v)) +
            "</span>"
          );
        },
        true,
      ),
      k.col("status", "Situación", k.status),
    ],
    exportFields: [
      ["Caja", "register"],
      ["Almacén de factura", "warehouseName"],
      ["Medio", "methodName"],
      ["Pagos distintos", "paymentCount"],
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
      ["Almacén de factura", "warehouseName"],
      ["Pagos registrados", "paymentRefs"],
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
        "Se muestran importes de pagos asignados a facturas, según su fecha de cobro. Son registros académicos; no acreditan abonos bancarios. Sin apertura, movimientos de caja y conteo declarado no se calcula diferencia. Una factura con varios almacenes queda sin atribuir si no hay una sede validada.",
      );
    },
  });
})();
