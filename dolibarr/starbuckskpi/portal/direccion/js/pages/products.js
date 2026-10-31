(function () {
  "use strict";
  var h = SB.h,
    ui = SB.ui;
  function coffeeArt(icon) {
    return '<svg class="coffee-art" viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="70" fill="#dfebd7"/><ellipse cx="80" cy="132" rx="37" ry="5" fill="#bfd0b6" opacity=".5"/><path d="m48 54 9 71c1 10 45 10 46 0l9-71" fill="#fffef7" stroke="#e0e2d4" stroke-width="1.5"/><path d="m51 76 5 38c11 7 37 7 48 0l5-38c-15 7-43 7-58 0" fill="#006241"/><ellipse cx="80" cy="54" rx="32" ry="9" fill="#fffdf6" stroke="#dbdfd0" stroke-width="1.6"/><ellipse cx="80" cy="54" rx="27" ry="6" fill="#bc8b59"/><path d="M69 54c8-9 20-7 21-2s-10 9-12 0m-5-1c4-5 11-5 13-2" fill="none" stroke="#fff4d8" stroke-width="2" stroke-linecap="round"/><circle cx="80" cy="95" r="12" fill="none" stroke="#fff" stroke-width="1" opacity=".9"/><path d="M75 92h10v6c0 4-10 4-10 0zM85 93h2c4 0 4 5 0 5h-2M75 103h10" fill="none" stroke="#fff" stroke-width="1"/><path d="M71 36c-6-10 8-11 2-22M88 36c-6-10 8-11 2-22" fill="none" stroke="#9ab690" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  function render(c) {
    var s = c.summary,
      leader = c.products[0],
      rows = c.products,
      unitLeader = rows.slice().sort((a,b)=>b.units-a.units || b.revenue-a.revenue)[0];
    // Pareto (80/20): acumulado por ventas netas, de mayor a menor; «vital» = productos que suman el primer 80 %.
    var acumulado = 0;
    rows.forEach(function (p) {
      p.paretoVital = s.revenue ? acumulado / s.revenue < 0.8 : false;
      acumulado += p.revenue;
      p.paretoShare = s.revenue ? acumulado / s.revenue : 0;
    });
    var vitales = rows.filter(function (p) { return p.paretoVital; }).length;
    ui.setExport(function () {
      return {
        kpis: [
          ["Unidades vendidas", h.number(s.units)],
          ["Productos analizados", h.number(rows.length)],
          ["Explican el 80 % (Pareto)", h.number(vitales)],
          ["Líder en ingresos", leader ? leader.name : "—"],
          ["Líder por unidades", unitLeader ? unitLeader.name : "—"],
          [
            "Participación del líder",
            leader ? h.pct(leader.revenue / s.revenue) : "0%",
          ],
        ],
        headers: [
          "Producto",
          "Categoría",
          "Unidades",
          "Precio neto",
          "Ventas netas",
          "Participación",
          "Acumulado",
          "Pareto",
        ],
        rows: ui.tableRows("products").map(function (p) {
          return [
            p.name,
            p.categoryName,
            p.units,
            h.moneyFull(p.price),
            h.moneyFull(p.revenue),
            h.pct(s.revenue ? p.revenue / s.revenue : 0),
            h.pct(p.paretoShare),
            p.paretoVital ? "80 %" : "",
          ];
        }),
      };
    });
    var kpis =
      '<section class="kpi-grid">' +
      ui.kpi(
        "Unidades vendidas",
        h.number(s.units),
        "package",
        h.change(s.units, c.prior.units),
        (SB.compareLabel ? SB.compareLabel() : "vs. mes anterior"),
        true,
      ) +
      ui.kpi(
        "Productos analizados",
        h.number(rows.length),
        "layers",
        null,
        rows.length ? h.number(vitales) + " explican el 80 % de las ventas" : "con ventas en el periodo",
      ) +
      ui.kpi(
        "Líder en ingresos",
        leader ? h.escape(leader.name) : "—",
        "award",
        null,
        "producto con mayor venta neta",
      ) +
      ui.kpi(
        "Participación del líder",
        leader ? h.pct(leader.revenue / s.revenue) : "0%",
        "chart-pie",
        null,
        "sobre la selección actual",
      ) +
      "</section>";
    var chart =
      '<section class="card">' +
      ui.cardHeader(
        "Ingresos por producto",
        "Una comparación de su contribución a las ventas",
      ) +
      '<div class="card-body"><div class="chart-frame"><canvas id="product-chart" role="img" aria-label="Comparación de ingresos por producto, detallada en el ranking inferior."></canvas></div></div></section>';
    var featured =
      '<section class="card featured-product"><div class="feature-kicker">' +
      h.icon("sparkles") +
      "Destacado por ventas netas</div>" +
      (leader
        ? '<div class="portal-feature-image">' + h.photo(leader, "portal-feature-photo") + "</div>"
        : coffeeArt()) +
      "<h2>" +
      (leader ? h.escape(leader.name) : "Sin ventas") +
      "</h2><p>" +
      (leader
        ? h.escape(leader.categoryName)
        : "Ajusta los filtros del reporte") +
      '</p><div class="feature-stats"><div><strong class="num">' +
      (leader ? h.number(leader.units) : "0") +
      '</strong><span>UNIDADES VENDIDAS</span></div><div><strong class="num">' +
      (leader ? h.money(leader.revenue) : "S/ 0") +
      "</strong><span>VENTAS NETAS</span></div></div><p>Más vendido por unidades: <strong>" +
      (unitLeader ? h.escape(unitLeader.name) + " · " + h.number(unitLeader.units) : "Sin ventas") + "</strong></p></section>";
    var table = ui.table({
      id: "products",
      title: "Ranking comercial por ventas netas",
      rows: rows,
      searchFields: ["name", "id", "categoryName"],
      searchPlaceholder: "Buscar producto…",
      sortKey: "revenue",
      columns: [
        {
          key: "name",
          label: "Producto",
          render: function (p, i) {
            return ui.productCell(p, i + 1);
          },
        },
        {
          key: "units",
          label: "Unidades",
          align: "right",
          render: function (p) {
            return h.number(p.units);
          },
        },
        {
          key: "price",
          label: "Precio neto",
          align: "right",
          render: function (p) {
            return h.moneyFull(p.price);
          },
        },
        {
          key: "revenue",
          label: "Ventas netas",
          align: "right",
          render: function (p) {
            return '<span class="strong">' + h.money(p.revenue) + "</span>";
          },
        },
        {
          key: "revenue",
          label: "Participación",
          align: "right",
          render: function (p) {
            var value = s.revenue ? p.revenue / s.revenue : 0;
            return (
              '<div class="progress-cell"><span class="progress-track"><span class="progress-fill" style="display:block;width:' +
              value * 100 +
              '%"></span></span><span>' +
              h.pct(value) +
              "</span></div>"
            );
          },
        },
        {
          key: "paretoShare",
          label: "Acumulado",
          align: "right",
          render: function (p) {
            return h.pct(p.paretoShare) + (p.paretoVital ? ' <span class="badge badge-vital">80 %</span>' : "");
          },
        },
        {
          key: "action",
          label: '<span class="sr-only">Detalle</span>',
          sortable: false,
          align: "right",
          render: function (p) {
            return ui.detailButton(p.id, p.name);
          },
        },
      ],
      onDetail: ui.productDetail,
    });
    var pareto = rows.length
      ? '<section class="insight-card full-row academic-insight"><h2 class="insight-title">' + h.icon("sparkles") + 'Qué deducimos (Pareto)</h2><div class="insight-list"><p class="insight-item"><span>' +
        "<strong>" + h.number(vitales) + " de " + h.number(rows.length) + "</strong> productos (" + h.pct(vitales / rows.length) + ") explican el 80 % de las ventas netas del periodo. " +
        "Conviene asegurar su disponibilidad y seguimiento antes que el del resto; están marcados con «80 %» en el ranking.</span></p></div></section>"
      : "";
    return (
      kpis + pareto + '<div class="report-grid">' + chart + featured + "</div>" + table
    );
  }
  function after(c) {
    SB.charts.bar(
      "product-chart",
      c.products.map(function (p) {
        return p.name;
      }),
      c.products.map(function (p) {
        return p.revenue;
      }),
      true,
    );
  }
  ui.mount("products", render, after);
})();
