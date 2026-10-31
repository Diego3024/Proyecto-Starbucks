(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function render(c) {
    var s = c.summary,
      identified = c.rows
        .filter(function (r) {
          return !!r.customerId;
        })
        .reduce(function (sum, r) {
          return sum + r.net;
        }, 0);
    ui.setExport(function () {
      return {
        kpis: [
          ["Clientes identificados", h.number(s.customers)],
          ["Clientes recurrentes", h.number(s.recurring)],
          ["Tasa de recurrencia", h.pct(s.recurrence)],
          ["Ventas identificadas", h.money(identified)],
        ],
        headers: [
          "Cliente",
          "Compras",
          "Venta neta acumulada",
          "Ticket promedio neto",
          "Última compra",
          "Tipo",
        ],
        rows: ui.tableRows("customers").map(function (r) {
          return [
            r.id,
            r.invoices,
            h.moneyFull(r.revenue),
            h.moneyFull(r.ticket),
            r.lastDate,
            r.type,
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Clientes identificados",
        h.number(s.customers),
        "users-round",
        h.change(s.customers, c.prior.customers),
        (SB.compareLabel ? SB.compareLabel() : "vs. mes anterior"),
        true,
      ) +
      ui.kpi(
        "Clientes recurrentes",
        h.number(s.recurring),
        "repeat-2",
        null,
        "más de un comprobante",
      ) +
      ui.kpi(
        "Tasa de recurrencia",
        h.pct(s.recurrence),
        "heart-handshake",
        null,
        "sobre clientes identificados",
      ) +
      ui.kpi(
        "Ventas identificadas",
        h.money(identified),
        "badge-check",
        null,
        "ventas asociadas a un cliente",
      ) +
      "</section>";
    var frequency =
      '<section class="card">' +
      ui.cardHeader(
        "Frecuencia de compra",
        "Número de compras por cliente identificado",
      ) +
      '<div class="card-body"><div class="chart-frame"><canvas id="frequency-chart" role="img" aria-label="Clientes agrupados en una compra, dos a cuatro y cinco o más compras."></canvas></div></div><p class="card-footnote">El cálculo considera los comprobantes del periodo y categoría seleccionados.</p></section>';
    var identification =
      '<section class="card">' +
      ui.cardHeader(
        "Identificación de ventas",
        "Participación sobre los ingresos netos",
      ) +
      '<div class="card-body"><div class="donut-frame"><canvas id="identified-chart" role="img" aria-label="Ventas identificadas frente a consumidor final, detalladas debajo."></canvas><div class="donut-label"><strong>' +
      h.pct(s.revenue ? identified / s.revenue : 0) +
      "</strong><span>ventas identificadas</span></div></div>" +
      ui.breakdown(
        [
          { name: "Identificadas", value: identified, color: "#006241" },
          {
            name: "Consumidor final",
            value: s.revenue - identified,
            color: "#ccdcca",
          },
        ],
        s.revenue,
        true,
      ) +
      "</div></section>";
    var table = ui.table({
      id: "customers",
      title: "Clientes con mayor compra",
      subtitle: "Solo se incluyen clientes identificados",
      rows: c.customers,
      searchFields: ["name", "id", "type"],
      searchPlaceholder: "Buscar código o tipo…",
      sortKey: "revenue",
      pageSize: 8,
      columns: [
        {
          key: "id",
          label: "Cliente",
          render: function (r) {
            return (
              '<div class="product-cell"><span class="customer-avatar">' +
              h.escape(r.id.slice(-2)) +
              '</span><div><strong class="strong">' +
              h.escape(r.name) +
              '</strong><small style="display:block;color:#98a28f;font-size:8px;margin-top:4px">Cliente identificado</small></div></div>'
            );
          },
        },
        {
          key: "invoices",
          label: "Compras",
          align: "right",
          render: function (r) {
            return h.number(r.invoices);
          },
        },
        {
          key: "revenue",
          label: "Venta acumulada",
          align: "right",
          render: function (r) {
            return '<span class="strong">' + h.money(r.revenue) + "</span>";
          },
        },
        {
          key: "lastDate",
          label: "Última compra",
          render: function (r) {
            return h.dateLabel(r.lastDate);
          },
        },
        {
          key: "type",
          label: "Tipo",
          render: function (r) {
            return (
              '<span class="badge ' +
              (r.invoices > 1 ? "badge-green" : "badge-neutral") +
              '">' +
              r.type +
              "</span>"
            );
          },
        },
        {
          key: "action",
          label: '<span class="sr-only">Detalle</span>',
          sortable: false,
          align: "right",
          render: function (r) {
            return ui.detailButton(r.id, r.id);
          },
        },
      ],
      onDetail: showCustomer,
    });
    return (
      kpis +
      '<div class="report-grid">' +
      frequency +
      identification +
      "</div>" +
      table +
      '<p class="help-line">Consumidor final no se utiliza para calcular clientes únicos ni recurrencia. Se muestran los clientes de la instalación académica.</p>'
    );
  }
  function showCustomer(c) {
    var rows = c.rows.slice().sort(function (a, b) {
      return (b.date + b.time).localeCompare(a.date + a.time);
    });
    ui.dialog(
      c.name + " · Detalle de compras",
      '<div class="detail-grid"><div class="detail-item"><small>Compras del periodo</small><strong>' +
        c.invoices +
        '</strong></div><div class="detail-item"><small>Venta neta acumulada</small><strong>' +
        h.money(c.revenue) +
        '</strong></div><div class="detail-item"><small>Ticket promedio neto</small><strong>' +
        h.moneyFull(c.ticket) +
        '</strong></div><div class="detail-item"><small>Última compra</small><strong style="font-size:15px">' +
        h.dateLabel(c.lastDate) +
        '</strong></div></div><h3>Líneas de los comprobantes del periodo</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Fecha</th><th>Producto</th><th class="right">Importe neto</th></tr></thead><tbody>' +
        rows
          .slice(0, 20)
          .map(function (r) {
            var p = SB.store.getProduct(r.productId);
            return (
              "<tr><td>" +
              h.dateLabel(r.date) +
              "</td><td>" +
              '<span class="portal-product-cell">' + (p ? h.photo(p) : "") + "<span>" + h.escape(p ? p.name : r.productName) + "</span></span>" +
              '</td><td class="right num">' +
              h.moneyFull(r.net) +
              "</td></tr>"
            );
          })
          .join("") +
        '</tbody></table></div><p class="help-line" style="margin-top:15px">Detalle sujeto a los filtros actuales. Datos de Dolibarr.</p>',
    );
  }
  function after(c) {
    var bins = [0, 0, 0];
    c.customers.forEach(function (r) {
      bins[r.invoices === 1 ? 0 : r.invoices <= 4 ? 1 : 2]++;
    });
    SB.charts.frequency(
      "frequency-chart",
      ["1 compra", "2 a 4 compras", "5 o más compras"],
      bins,
    );
    var identified = c.rows.reduce(function (sum, r) {
      return sum + (r.customerId ? r.net : 0);
    }, 0);
    SB.charts.donut("identified-chart", [
      { name: "Identificadas", value: identified, color: "#006241" },
      {
        name: "Consumidor final",
        value: c.summary.revenue - identified,
        color: "#ccdcca",
      },
    ]);
  }
  ui.mount("customers", render, after);
})();
