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
              : r.status === "missing_payment"
                ? 3
                : r.status === "amount_mismatch"
                  ? 2
                  : 1,
        });
      });
    ui.setExport(function () {
      return {
        kpis: [
          ["Ventas pagadas", h.number(s.total)],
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
        "Ventas pagadas",
        h.number(s.total),
        "shopping-bag",
        null,
        "operaciones evaluadas de Mercado Pago",
      ) +
      ui.kpi(
        "Consistentes",
        h.number(s.consistent),
        "circle-check",
        null,
        "registros e importes coinciden",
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
        "Una clasificación principal por venta",
      ) +
      '<div class="card-body"><div class="incident-list"><div class="incident-item"><span class="incident-icon red">' +
      h.icon("file-x-2") +
      "</span><span>Sin factura vinculada</span><strong>" +
      s.missingInvoice +
      '</strong></div><div class="incident-item"><span class="incident-icon">' +
      h.icon("wallet") +
      "</span><span>Sin cobro vinculado</span><strong>" +
      s.missingPayment +
      '</strong></div><div class="incident-item"><span class="incident-icon">' +
      h.icon("badge-alert") +
      "</span><span>Importe diferente</span><strong>" +
      s.differentAmount +
      '</strong></div></div><div class="incident-foot">' +
      h.icon("info") +
      "Se prioriza la falta de factura para evitar contar la misma venta en varias incidencias.</div></div></section>";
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
            ["Referencia Mercado Pago", r.providerId, true],
            ["Factura vinculada", r.invoiceId, true],
            ["Cobro vinculado", r.paymentId, true],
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
          "Se revisan ventas digitales pagadas o con error de sincronización: factura válida y cobro asignado por el mismo importe. No cubre anticipos, pagos parciales ni notas de crédito.",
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
      "<span>La validación representa el flujo directo de Mercado Pago. Las diferencias se muestran para revisión; no se modifica ningún documento.</span></div>"
    );
  }
  function after(c) {
    var s = c.summary;
    if (s.total)
      SB.charts.bars(
        "integrity-chart",
        [
          "Ventas pagadas",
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
