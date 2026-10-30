(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function render(c) {
    var s = c.summary,
      rows = c.rows.map(function (r) {
        return Object.assign({}, r, {
          priority:
            r.status === "missing_invoice"
              ? 4
              : ["missing_payment", "status_mismatch"].includes(r.status)
                ? 3
                : r.status === "amount_mismatch"
                  ? 2
                  : 1,
        });
      });
    ui.setExport(function () {
      return {
        kpis: [
          ["Facturas / operaciones", h.number(s.total)],
          ["Consistentes", h.number(s.consistent)],
          ["Por revisar", h.number(s.issues)],
          ["Consistencia", h.pct(h.rate(s.consistent, s.total))],
        ],
        headers: [
          "Venta",
          "Pedido",
          "Factura",
          "Cobro",
          "Estado",
          "Importe de venta",
          "Importe de factura",
          "Importe de cobro",
        ],
        rows: ui.tableRows("consistency").map(function (r) {
          return [
            r.id,
            r.orderId,
            r.invoiceId || "",
            r.paymentId || "",
            r.statusLabel,
            h.moneyFull(r.amountCents),
            r.invoiceAmountCents == null
              ? ""
              : h.moneyFull(r.invoiceAmountCents),
            r.paymentAmountCents == null
              ? ""
              : h.moneyFull(r.paymentAmountCents),
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Facturas / operaciones",
        h.number(s.total),
        "shopping-bag",
        null,
        "facturas válidas y flujo de pasarela",
      ) +
      ui.kpi(
        "Consistentes",
        h.number(s.consistent),
        "circle-check",
        null,
        "sin diferencias técnicas detectadas",
        true,
      ) +
      ui.kpi(
        "Por revisar",
        h.number(s.issues),
        "clipboard-list",
        null,
        "incidencias detectadas en la selección",
      ) +
      ui.kpi(
        "Consistencia",
        h.pct(h.rate(s.consistent, s.total)),
        "shield-check",
        null,
        "ventas consistentes / evaluadas",
      ) +
      "</section>";
    var integrity =
      '<section class="card">' +
      ui.cardHeader(
        "Integridad de registros",
        "Vinculación de documentos e importes del flujo directo",
      ) +
      '<div class="card-body">' +
      (s.total
        ? '<div class="chart-frame pipeline-chart"><canvas id="integrity-chart" role="img" aria-label="Ventas pagadas, con factura, con cobro y sin diferencias de importe."></canvas></div>'
        : h.empty()) +
      "</div></section>";
    var incidents =
      '<section class="card">' +
      ui.cardHeader(
        "Incidencias detectadas",
        "Saldo pendiente comercial separado de las diferencias técnicas",
      ) +
      '<div class="card-body"><div class="incident-list"><div class="incident-item"><span class="incident-icon red">' +
      h.icon("file-x-2") +
      "</span><span>Sin factura vinculada</span><strong>" +
      s.missingInvoice +
      '</strong></div><div class="incident-item"><span class="incident-icon">' +
      h.icon("wallet") +
      "</span><span>Marcada pagada sin cobro</span><strong>" +
      s.missingPayment +
      '</strong></div><div class="incident-item"><span class="incident-icon">' +
      h.icon("badge-alert") +
      "</span><span>Importe diferente</span><strong>" +
      s.differentAmount +
      '</strong></div></div><div class="incident-foot">' +
      h.icon("info") +
      h.number(s.pendingBalance || 0) + " facturas con saldo pendiente registrado, sin contarlas como fallos técnicos. La clasificación principal evita duplicar incidencias.</div></div></section>";
    var table = ui.table({
      id: "consistency",
      title: "Detalle de consistencia",
      subtitle:
        "Las incidencias aparecen primero. Filtra por estado para revisarlas.",
      rows: rows,
      searchFields: [
        "id",
        "orderId",
        "invoiceId",
        "paymentId",
        "providerId",
        "statusLabel",
      ],
      searchPlaceholder: "Buscar venta o incidencia…",
      sortKey: "priority",
      columns: [
        {
          key: "id",
          label: "Venta",
          render: function (r) {
            return h.reference(r.id);
          },
        },
        {
          key: "orderId",
          label: "Pedido",
          render: function (r) {
            return h.reference(r.orderId);
          },
        },
        {
          key: "invoiceId",
          label: "Factura",
          render: function (r) {
            return h.reference(r.invoiceId);
          },
        },
        {
          key: "paymentId",
          label: "Cobro",
          render: function (r) {
            return h.reference(r.paymentId);
          },
        },
        {
          key: "status",
          label: "Resultado",
          render: function (r) {
            return h.status(r.status, r.statusLabel);
          },
        },
        {
          key: "action",
          label: '<span class="sr-only">Detalle completo</span>',
          sortable: false,
          align: "right",
          render: function (r) {
            return ui.detailButton(r.id);
          },
        },
      ],
      onDetail: function (r) {
        ui.recordDetail(
          "Detalle de consistencia",
          r,
          [
            ["Pedido", r.orderId, true],
            ["Referencia de pasarela", r.providerId, true],
            ["Factura vinculada", r.invoiceId, true],
            ["Cobro vinculado", r.paymentId, true],
            ["Resultado", r.statusLabel],
            ["Saldo pendiente", r.remainingCents == null ? "No aplica" : h.moneyFull(r.remainingCents)],
            ["Suma de líneas", r.lineAmountCents == null ? "No evaluada en esta fuente" : h.moneyFull(r.lineAmountCents)],
            ["Importe de venta", h.moneyFull(r.amountCents)],
            [
              "Importe de factura",
              r.invoiceAmountCents == null
                ? "—"
                : h.moneyFull(r.invoiceAmountCents),
            ],
            [
              "Importe de cobro",
              r.paymentAmountCents == null
                ? "—"
                : h.moneyFull(r.paymentAmountCents),
            ],
            [
              "Diferencia cobro − factura",
              r.invoiceAmountCents == null || r.paymentAmountCents == null
                ? "No comparable"
                : h.moneyFull(r.paymentAmountCents - r.invoiceAmountCents),
            ],
            ["Entorno", r.environmentName],
          ],
          "Las facturas nativas se contrastan con sus líneas y pagos asignados; los saldos comerciales pendientes no se cuentan como errores. No cubre anticipos sin asignar ni notas de crédito.",
        );
      },
    });
    return (
      kpis +
      '<div class="report-grid">' +
      integrity +
      incidents +
      "</div>" +
      table +
      '<div class="technical-alert info">' +
      h.icon("info") +
      "<span>Se revisan facturas nativas y registros de pasarela. Un saldo pendiente o pago parcial registrado no implica un fallo. Las diferencias se muestran para revisión; no se modifica ningún documento.</span></div>"
    );
  }
  function after(c) {
    var s = c.summary;
    if (s.total)
      SB.charts.bars(
        "integrity-chart",
        [
          "Facturas / operaciones",
          "Con factura vinculada",
          "Con cobro vinculado",
          "Sin diferencias de importe",
        ],
        [s.total, s.withInvoice, s.withPayment, s.consistent],
        ["#006241", "#4c8a62", "#7da67b", "#adc79b"],
        true,
      );
  }
  ui.mount("consistency", render, after);
})();
