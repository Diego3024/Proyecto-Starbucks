(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function render(c) {
    var s = c.summary;
    ui.setExport(function () {
      return {
        kpis: [
          ["Comprobantes evaluados", h.number(s.total)],
          ["Enviados", h.number(s.sent)],
          ["Pendientes", h.number(s.pending)],
          ["Con error", h.number(s.errors)],
        ],
        headers: [
          "Venta",
          "Correo enmascarado",
          "Estado",
          "Intentos",
          "Próximo intento",
          "Enviado el",
          "Factura",
          "Error",
        ],
        rows: ui.tableRows("email").map(function (r) {
          return [
            r.id,
            r.recipient,
            r.statusLabel,
            r.attempts,
            h.timestamp(r.nextTry),
            h.timestamp(r.sentAt),
            r.invoiceId || "",
            r.error || "",
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Comprobantes evaluados",
        h.number(s.total),
        "file-check",
        h.change(s.total, c.prior.total),
        "vs. mes anterior",
      ) +
      ui.kpi(
        "Enviados",
        h.number(s.sent),
        "send",
        null,
        "envío registrado",
        true,
      ) +
      ui.kpi(
        "Pendientes",
        h.number(s.pending),
        "clock-3",
        null,
        "en espera de envío",
      ) +
      ui.kpi(
        "Con error",
        h.number(s.errors),
        "triangle-alert",
        null,
        "revisar el mensaje registrado",
      ) +
      "</section>";
    var chart =
      '<section class="card">' +
      ui.cardHeader(
        "Envíos realizados por día",
        "Comprobantes con envío registrado en el periodo",
      ) +
      '<div class="card-body">' +
      (s.total
        ? '<div class="chart-frame"><canvas id="mail-chart" role="img" aria-label="Cantidad de comprobantes enviados por día."></canvas></div>'
        : h.empty()) +
      "</div></section>";
    var result =
      '<section class="metric-panel"><span class="metric-icon">' +
      h.icon("send") +
      '</span><h2>Resultado del envío</h2><strong class="big-number num">' +
      h.pct(h.rate(s.sent, s.total)) +
      '</strong><p>Comprobantes enviados en la selección.</p><div class="mail-state-counts"><div>' +
      h.icon("clock-3") +
      h.number(s.pending) +
      ' pendientes</div><div class="error-row">' +
      h.icon("triangle-alert") +
      h.number(s.errors) +
      ' con error</div></div><div class="compact-note"><strong>Enviado</strong> indica un envío registrado; no confirma lectura ni entrega.</div></section>';
    var table = ui.table({
      id: "email",
      title: "Cola de comprobantes",
      subtitle: "Estado del correo, intentos y programación registrada",
      rows: c.rows,
      searchFields: ["id", "recipient", "invoiceId", "statusLabel", "error"],
      searchPlaceholder: "Buscar venta, correo o error…",
      sortKey: "createdAt",
      columns: [
        {
          key: "id",
          label: "Venta",
          render: function (r) {
            return h.reference(r.id);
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
          key: "attempts",
          label: "Intentos",
          align: "right",
          render: function (r) {
            return h.number(r.attempts);
          },
        },
        {
          key: "nextTry",
          label: "Próximo intento",
          render: function (r) {
            return h.timestamp(r.nextTry);
          },
        },
        {
          key: "sentAt",
          label: "Enviado el",
          render: function (r) {
            return h.timestamp(r.sentAt);
          },
        },
        {
          key: "error",
          label: "Detalle",
          render: function (r) {
            return (
              '<span class="table-note">' +
              h.escape(
                r.error ||
                  (r.status === "pending" ? "En espera" : "Sin incidencias"),
              ) +
              "</span>"
            );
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
          "Detalle del comprobante por correo",
          r,
          [
            ["Correo enmascarado", r.recipient],
            ["Intentos registrados", r.attempts],
            ["Pedido", r.orderId, true],
            ["Factura vinculada", r.invoiceId, true],
            ["Próximo intento", h.timestamp(r.nextTry)],
            ["Enviado el", h.timestamp(r.sentAt)],
            ["Entorno", r.environmentName],
          ],
          "Los destinatarios están enmascarados. Esta vista no envía ni reenvía correos.",
        );
      },
    });
    return (
      kpis + '<div class="report-grid">' + chart + result + "</div>" + table
    );
  }
  function after(c) {
    if (c.rows.length) {
      var series = SB.store.timeline(c.rows, c.state.period, "sent");
      SB.charts.bars("mail-chart", series.labels, series.values, "#5b976a");
    }
  }
  ui.mount("email", render, after);
})();
