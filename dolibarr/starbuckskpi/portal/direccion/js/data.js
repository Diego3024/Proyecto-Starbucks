/* Consultas de lectura del ERP; no contiene generadores de demostración. */
(function(){ "use strict";
var products=SB_BOOTSTRAP.payload.products, sales=SB_BOOTSTRAP.payload.sales, periods=SB_BOOTSTRAP.meta.periods;
  function getSales(period, category, warehouse) {
    return sales.filter(function (r) {
      return (
        r.date.slice(0, 7) === period &&
        (category === "all" || !category || r.category === category) &&
        (!warehouse || r.warehouse === warehouse)
      );
    });
  }
  // Margen sobre las líneas con costo registrado; costCoverage indica qué parte de la venta lo tiene.
  // Sin ninguna línea con costo, el margen queda sin medición (no se inventa un costo).
  function summarize(rows) {
    var costed = 0, withCost = rows.filter(r => r.cost != null);
    var missingCost = !withCost.length;
    var revenue = 0,
      cost = 0,
      units = 0,
      invoices = new Set(),
      clients = new Map();
    rows.forEach(function (r) {
      revenue += r.net;
      if (r.cost != null) { cost += r.cost; costed += r.net; }
      units += r.qty;
      invoices.add(r.id);
      if (r.customerId) {
        if (!clients.has(r.customerId)) clients.set(r.customerId, new Set());
        clients.get(r.customerId).add(r.id);
      }
    });
    var recurring = Array.from(clients.values()).filter(function (set) {
      return set.size > 1;
    }).length;
    return {
      revenue: revenue,
      cost: missingCost ? null : cost,
      gross: missingCost ? null : costed - cost,
      margin: costed && !missingCost ? (costed - cost) / costed : null,
      costCoverage: revenue ? costed / revenue : null,
      units: units,
      invoices: invoices.size,
      ticket: invoices.size ? revenue / invoices.size : 0,
      customers: clients.size,
      recurring: recurring,
      recurrence: clients.size ? recurring / clients.size : null,
    };
  }
  function byProduct(rows) {
    return products
      .map(function (p) {
        var summary = summarize(
          rows.filter(function (r) {
            return r.productId === p.id;
          }),
        );
        return Object.assign({}, p, summary);
      })
      .filter(function (p) {
        return p.units > 0;
      })
      .sort(function (a, b) {
        return b.revenue - a.revenue;
      });
  }
  function byCategory(rows) {
    return SB.config.categories
      .filter(function (c) {
        return c.id !== "all";
      })
      .map(function (c, i) {
        return {
          id: c.id,
          name: c.name,
          value: summarize(
            rows.filter(function (r) {
              return r.category === c.id;
            }),
          ).revenue,
          color: SB.config.colors[i],
        };
      })
      .filter(function (c) {
        return c.value > 0;
      });
  }
  function byCustomer(rows) {
    var map = new Map();
    rows.forEach(function (r) {
      if (!r.customerId) return;
      if (!map.has(r.customerId))
        map.set(r.customerId, {
          id: r.customerId,
          name: SB_BOOTSTRAP.payload.customers[r.customerId] || "Cliente " + r.customerId,
          revenue: 0,
          purchases: new Set(),
          units: 0,
          lastDate: "",
          rows: [],
        });
      var c = map.get(r.customerId);
      c.revenue += r.net;
      c.purchases.add(r.id);
      c.units += r.qty;
      if (r.date > c.lastDate) c.lastDate = r.date;
      c.rows.push(r);
    });
    return Array.from(map.values())
      .map(function (c) {
        c.invoices = c.purchases.size;
        c.ticket = c.invoices ? c.revenue / c.invoices : 0;
        c.type = c.invoices > 1 ? "Recurrente" : "Primera compra";
        return c;
      })
      .sort(function (a, b) {
        return b.revenue - a.revenue || a.id.localeCompare(b.id);
      });
  }
  function series(rows, period, mode) {
    var year = +period.slice(0, 4),
      month = +period.slice(5, 7);
    var days = SB.periodDays(period);
    var n = mode === "week" ? Math.ceil(days / 7) : days;
    var values = Array(n).fill(0),
      counts = Array(n).fill(0),
      documents = Array.from({ length: n }, function () {
        return new Set();
      });
    rows.forEach(function (r) {
      var d = +r.date.slice(8, 10);
      var idx = mode === "week" ? Math.floor((d - 1) / 7) : d - 1;
      values[idx] += r.net;
      documents[idx].add(r.id);
    });
    counts = documents.map(function (ids) {
      return ids.size;
    });
    return {
      labels: values.map(function (_, i) {
        return mode === "week"
          ? "Sem. " + (i + 1)
          : String(i + 1).padStart(2, "0");
      }),
      values: values,
      counts: counts,
    };
  }
  function marginCaption(s, base) {
    return s.costCoverage != null && s.costCoverage < 0.9995 && s.margin != null
      ? "sobre el " + SB.h.pct(s.costCoverage) + " de la venta con costo registrado" : base;
  }
  SB.store = {
    marginCaption: marginCaption,
    products: products,
    periods: periods,
    getSales: getSales,
    summarize: summarize,
    byProduct: byProduct,
    byCategory: byCategory,
    byCustomer: byCustomer,
    series: series,
    getProduct: function (id) {
      return products.find(function (p) {
        return p.id === id;
      });
    },
  };
})();
