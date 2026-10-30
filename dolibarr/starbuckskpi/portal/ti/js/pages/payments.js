(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function render(c) {
    var s = c.summary;
    ui.setExport(function () {
      return {
        kpis: [
          ["Registros de pago", h.number(s.total)],
          ["Registrados / confirmados", h.number(s.paid)],
          ["Pendientes", h.number(s.pending)],
          ["Con error", h.number(s.errors)],
        ],
        headers: [
          "Registro",
          "Origen",
          "Entorno",
          "Importe",
          "Estado",
          "Referencia",
          "Creada",
          "Pagada",
          "Error",
        ],
        rows: ui.tableRows("payments").map(function (r) {
          return [
            r.id,
            r.gatewayName,
            r.environmentName,
            h.moneyFull(r.amountCents),
            r.statusLabel,
            r.providerId,
            h.timestamp(r.createdAt),
            h.timestamp(r.paidAt),
            r.error || "",
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Registros de pago",
        h.number(s.total),
        "credit-card",
        h.change(s.total, c.prior.total),
        "vs. mes anterior",
        true,
      ) +
      ui.kpi(
        "Registrados / confirmados",
        h.number(s.paid),
        "circle-check",
        null,
        "según su fuente, sin verificación bancaria",
      ) +
      ui.kpi(
        "Pendientes",
        h.number(s.pending),
        "clock-3",
        null,
        "según estado registrado",
      ) +
      ui.kpi(
        "Con error",
        h.number(s.errors),
        "circle-alert",
        null,
        "revisar el detalle de error",
      ) +
      "</section>";
    var chart =
      '<section class="card">' +
      ui.cardHeader(
        "Registros por origen",
        "Distribución de los estados registrados",
      ) +
      '<div class="card-body">' +
      (s.total
        ? '<div class="chart-frame"><canvas id="gateway-chart" role="img" aria-label="Registros por origen y estado."></canvas></div><div class="chart-legend"><span class="legend-key"><span class="legend-dot" style="background:#006241"></span>Registrados / confirmados</span><span class="legend-key"><span class="legend-dot" style="background:#d2ac63"></span>Pendientes</span><span class="legend-key"><span class="legend-dot" style="background:#cc756e"></span>Con error</span></div>'
        : h.empty()) +
      "</div></section>";
    var amount =
      '<section class="metric-panel"><span class="metric-icon">' +
      h.icon("coins") +
      '</span><h2>Importe registrado / confirmado</h2><strong class="big-number num">' +
      h.money(s.collected) +
      "</strong><p>" +
      h.number(s.paid) +
      ' registros en la selección.</p><div class="metric-rate">' +
      h.icon("chart-no-axes-combined") +
      h.pct(h.rate(s.paid, s.total)) +
      ' registrados / confirmados</div><div class="compact-note">Un pago nativo es un registro del ERP; no acredita una transacción bancaria. Las operaciones de pasarela conservan su origen.</div></section>';
    var table = ui.table({
      id: "payments",
      title: "Detalle de operaciones",
      subtitle: "Consulta la referencia, el estado y los datos vinculados",
      rows: c.rows,
      searchFields: [
        "id",
        "providerId",
        "orderId",
        "gatewayName",
        "statusLabel",
        "error",
      ],
      searchPlaceholder: "Buscar venta o referencia…",
      sortKey: "createdAt",
      columns: [
        {
          key: "id",
          label: "Registro",
          render: function (r) {
            return h.reference(r.id);
          },
        },
        {
          key: "gatewayName",
          label: "Origen",
          render: function (r) {
            return (
              '<div class="gateway-label"><span class="gateway-symbol">' +
              (r.gateway === "dolibarr" ? "DB" : "MP") +
              "</span><span>" +
              h.escape(r.gatewayName) +
              "</span></div>"
            );
          },
        },
        {
          key: "amountCents",
          label: "Importe",
          align: "right",
          render: function (r) {
            return (
              '<span class="strong">' + h.moneyFull(r.amountCents) + "</span>"
            );
          },
        },
        {
          key: "status",
          label: "Estado",
          render: function (r) {
            return h.status(r.status, r.statusLabel);
          },
        },
        {
          key: "environment",
          label: "Entorno",
          render: function (r) {
            return h.environment(r.environment);
          },
        },
        {
          key: "createdAt",
          label: "Creada",
          render: function (r) {
            return h.timestamp(r.createdAt);
          },
        },
        {
          key: "action",
          label: '<span class="sr-only">Detalle</span>',
          sortable: false,
          align: "right",
          render: function (r) {
            return ui.detailButton(r.id);
          },
        },
      ],
      onDetail: function (r) {
        ui.recordDetail(
          "Detalle de la operación",
          r,
          [
            ["Origen", r.gatewayName],
            ["Entorno", r.environmentName],
            ["Importe", h.moneyFull(r.amountCents)],
            ["Estado del proveedor", r.providerStatus],
            ["Referencia del registro", r.providerId, true],
            ["Pedido", r.orderId, true],
            ["Factura vinculada", r.invoiceId, true],
            ["Cobro vinculado", r.paymentId, true],
            ["Medio registrado", r.methodName || "Según pasarela"],
            ["Importe asignado a facturas", r.assignedCents == null ? "Según pasarela" : h.moneyFull(r.assignedCents)],
            ["Diferencia sin asignar", r.unassignedCents == null ? "No evaluada" : h.moneyFull(r.unassignedCents)],
            ["Creada", h.timestamp(r.createdAt)],
            ["Pagada", h.timestamp(r.paidAt)],
            ["ID de operación", r.chargeId, true],
          ],
          "Esta consulta es de lectura. No se ejecutan cobros ni reintentos contra la pasarela.",
        );
      },
    });
    return (
      kpis +
      '<div class="report-grid">' +
      chart +
      amount +
      "</div>" +
      table +
      '<div class="technical-alert info">' +
      h.icon("info") +
      "<span>Dolibarr y Mercado Pago se distinguen por origen. Se omite el pago nativo cuando ya está representado por una operación de pasarela vinculada. No se inventan autorizaciones ni abonos bancarios.</span></div>"
    );
  }
  function after(c) {
    if (c.rows.length)
      SB.charts.gateways("gateway-chart", SB.store.gatewayGroups(c.rows));
  }
  ui.mount("payments", render, after);
})();
