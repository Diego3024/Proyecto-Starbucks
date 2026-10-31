(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui,
    mode = "week";
  function render(c) {
    var s = c.summary,
      prior = c.prior,
      series = SB.store.series(c.rows, c.state.period, mode);
    var rows = series.values.map(function (value, i) {
      return {
        id: String(i).padStart(2, "0"),
        period:
          mode === "week"
            ? "Semana " + (i + 1)
            : c.state.period + "-" + series.labels[i],
        revenue: value,
        invoices: series.counts[i],
        ticket: series.counts[i] ? value / series.counts[i] : 0,
        share: s.revenue ? value / s.revenue : 0,
      };
    });
    ui.setExport(function () {
      return {
        kpis: [
          ["Ventas netas", h.money(s.revenue)],
          ["Comprobantes", h.number(s.invoices)],
          ["Ticket neto", h.moneyFull(s.ticket)],
          [
            "Crecimiento",
            prior.revenue
              ? h.pct(h.change(s.revenue, prior.revenue))
              : "Sin comparativo",
          ],
        ],
        headers: [
          "Periodo",
          "Comprobantes",
          "Ventas netas",
          "Ticket promedio neto",
          "Participación",
        ],
        rows: ui.tableRows("sales").map(function (r) {
          return [
            r.period,
            r.invoices,
            h.moneyFull(r.revenue),
            h.moneyFull(r.ticket),
            h.pct(r.share),
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Ventas netas",
        h.money(s.revenue),
        "wallet",
        h.change(s.revenue, prior.revenue),
        (SB.compareLabel ? SB.compareLabel() : "vs. mes anterior"),
        true,
      ) +
      ui.kpi(
        "Comprobantes",
        h.number(s.invoices),
        "receipt-text",
        h.change(s.invoices, prior.invoices),
        "comprobantes del periodo",
      ) +
      ui.kpi(
        "Ticket promedio neto",
        h.moneyFull(s.ticket),
        "shopping-bag",
        null,
        "ventas netas / comprobantes",
      ) +
      ui.kpi(
        "Crecimiento mensual",
        prior.revenue
          ? (s.revenue >= prior.revenue ? "+" : "") +
              h.pct(h.change(s.revenue, prior.revenue))
          : "—",
        "trending-up",
        null,
        prior.revenue
          ? "frente a " + h.periodLabel(c.priorPeriod).toLowerCase()
          : "sin comparativo disponible",
      ) +
      "</section>";
    var chart =
      '<section class="card">' +
      ui.cardHeader(
        "Ventas por " + (mode === "week" ? "semana" : "día"),
        mode === "week"
          ? "Bloques de 7 días; el último puede ser parcial"
          : "Importes netos del periodo",
        '<div class="segmented no-print" aria-label="Agrupar reporte"><button data-time="day" class="' +
          (mode === "day" ? "active" : "") +
          '" aria-pressed="' +
          (mode === "day") +
          '">Día</button><button data-time="week" class="' +
          (mode === "week" ? "active" : "") +
          '" aria-pressed="' +
          (mode === "week") +
          '">Semana</button></div>',
      ) +
      '<div class="card-body"><div class="chart-frame"><canvas id="sales-chart" role="img" aria-label="Ventas por periodo, detalladas en la tabla inferior."></canvas></div></div></section>';
    var categories =
      '<section class="card">' +
      ui.cardHeader(
        "Participación por categoría",
        "Dónde se concentran los ingresos",
      ) +
      '<div class="card-body">' +
      c.categories
        .map(function (cat) {
          return (
            '<div class="bar-item"><div class="bar-heading"><span>' +
            h.escape(cat.name) +
            '</span><strong class="num">' +
            h.pct(s.revenue ? cat.value / s.revenue : 0) +
            '</strong></div><div class="bar-track"><div class="bar-fill" style="width:' +
            (s.revenue ? (cat.value / s.revenue) * 100 : 0) +
            "%;background:" +
            cat.color +
            '"></div></div><div class="view-note"><span>Ventas netas</span><span class="num">' +
            h.money(cat.value) +
            "</span></div></div>"
          );
        })
        .join("") +
      '</div><p class="card-footnote">Los importes consideran la categoría seleccionada en los filtros.</p></section>';
    var table = ui.table({
      id: "sales",
      title: "Detalle " + (mode === "week" ? "semanal" : "diario"),
      subtitle: "Resultados consistentes con el gráfico y los indicadores",
      rows: rows,
      searchable: false,
      sortKey: "id",
      sortDir: "asc",
      columns: [
        {
          key: "period",
          label: "Periodo",
          render: function (r) {
            return '<strong class="strong">' + r.period + "</strong>";
          },
        },
        {
          key: "invoices",
          label: "Comprobantes",
          align: "right",
          render: function (r) {
            return h.number(r.invoices);
          },
        },
        {
          key: "revenue",
          label: "Ventas netas",
          align: "right",
          render: function (r) {
            return '<span class="strong">' + h.money(r.revenue) + "</span>";
          },
        },
        {
          key: "ticket",
          label: "Ticket neto",
          align: "right",
          render: function (r) {
            return h.moneyFull(r.ticket);
          },
        },
        {
          key: "share",
          label: "Participación",
          align: "right",
          render: function (r) {
            return h.pct(r.share);
          },
        },
      ],
    });
    return (
      kpis + '<div class="report-grid">' + chart + categories + "</div>" + table
    );
  }
  function after(c) {
    var series = SB.store.series(c.rows, c.state.period, mode);
    SB.charts.bar("sales-chart", series.labels, series.values, false);
    document.querySelectorAll("[data-time]").forEach(function (b) {
      b.addEventListener("click", function () {
        mode = b.dataset.time;
        ui.render();
      });
    });
  }
  ui.mount("sales", render, after);
})();
