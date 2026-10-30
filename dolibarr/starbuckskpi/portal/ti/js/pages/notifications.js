(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function entries(s) {
    return [
      { name: "Procesados", value: s.processed, color: "#006241" },
      { name: "En reintento", value: s.retry, color: "#d2ac63" },
      { name: "Con error", value: s.errors, color: "#cc756e" },
    ];
  }
  function render(c) {
    var s = c.summary;
    ui.setExport(function () {
      return {
        kpis: [
          ["Eventos recibidos", h.number(s.total)],
          ["Procesados", h.number(s.processed)],
          ["En reintento", h.number(s.retry)],
          ["Con error", h.number(s.errors)],
        ],
        headers: [
          "Evento",
          "Clave de evento",
          "Referencia MP",
          "Venta asociada",
          "Recibido",
          "Estado",
          "Próximo intento",
          "Error",
        ],
        rows: ui.tableRows("notifications").map(function (r) {
          return [
            r.id,
            r.eventKey,
            r.providerId,
            r.saleId,
            h.timestamp(r.createdAt),
            r.statusLabel,
            h.timestamp(r.nextTry),
            r.error || "",
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Eventos recibidos",
        h.number(s.total),
        "inbox",
        h.change(s.total, c.prior.total),
        "vs. mes anterior",
        true,
      ) +
      ui.kpi(
        "Procesados",
        h.number(s.processed),
        "circle-check",
        null,
        "eventos registrados como procesados",
      ) +
      ui.kpi(
        "En reintento",
        h.number(s.retry),
        "refresh-cw",
        null,
        "en cola o con reintento programado",
      ) +
      ui.kpi(
        "Con error",
        h.number(s.errors),
        "circle-alert",
        null,
        "requieren revisar su detalle",
      ) +
      "</section>";
    var chart =
      '<section class="card">' +
      ui.cardHeader(
        "Eventos recibidos por día",
        "Volumen del periodo y los estados seleccionados",
      ) +
      '<div class="card-body">' +
      (s.total
        ? '<div class="chart-frame"><canvas id="events-chart" role="img" aria-label="Eventos recibidos por día del periodo."></canvas></div>'
        : h.empty()) +
      "</div></section>";
    var status =
      '<section class="card event-state-card">' +
      ui.cardHeader(
        "Estado de procesamiento",
        "Distribución de eventos recibidos",
      ) +
      '<div class="card-body"><div class="donut-frame"><canvas id="event-status-chart" role="img" aria-label="Estados de procesamiento, detallados debajo del gráfico."></canvas><div class="donut-label"><strong>' +
      h.number(s.total) +
      "</strong><span>eventos</span></div></div>" +
      ui.legend(entries(s), s.total) +
      "</div></section>";
    var table = ui.table({
      id: "notifications",
      title: "Bandeja de eventos",
      subtitle: "Registros recibidos y próximos intentos según el sistema",
      rows: c.rows,
      searchFields: [
        "id",
        "eventKey",
        "providerId",
        "saleId",
        "statusLabel",
        "error",
      ],
      searchPlaceholder: "Buscar evento o referencia…",
      sortKey: "createdAt",
      columns: [
        {
          key: "id",
          label: "Evento",
          render: function (r) {
            return (
              '<span class="reference">' + h.shortKey(r.eventKey) + "</span>"
            );
          },
        },
        {
          key: "providerId",
          label: "Referencia MP",
          render: function (r) {
            return h.reference(r.providerId);
          },
        },
        {
          key: "createdAt",
          label: "Recibido",
          render: function (r) {
            return h.timestamp(r.createdAt);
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
          key: "nextTry",
          label: "Próximo intento",
          render: function (r) {
            return h.timestamp(r.nextTry);
          },
        },
        {
          key: "error",
          label: "Detalle",
          render: function (r) {
            return (
              '<span class="table-note">' +
              h.escape(r.error || "Sin incidencias") +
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
          "Detalle de la notificación",
          r,
          [
            ["Clave completa de evento", r.eventKey, true],
            ["Referencia Mercado Pago", r.providerId, true],
            ["Venta asociada", r.saleId, true],
            ["Entorno", r.environmentName],
            ["Recibido", h.timestamp(r.createdAt)],
            ["Próximo intento", h.timestamp(r.nextTry)],
          ],
          "Los reintentos se muestran como información registrada. Esta vista no ejecuta eventos ni llama al proveedor.",
        );
      },
    });
    return (
      kpis + '<div class="report-grid">' + chart + status + "</div>" + table
    );
  }
  function after(c) {
    var series = SB.store.timeline(c.rows, c.state.period);
    if (c.rows.length) {
      var first = series.values.findIndex(function (value) {
        return value > 0;
      });
      var last = series.values.length - 1;
      while (last > first && series.values[last] === 0) last--;
      SB.charts.bars(
        "events-chart",
        series.labels.slice(first, last + 1),
        series.values.slice(first, last + 1),
      );
    }
    SB.charts.donut("event-status-chart", entries(c.summary));
  }
  ui.mount("notifications", render, after);
})();
