(function () {
  "use strict";
  var h = SB.h;
  h.rate = function (a, b) {
    return b ? a / b : null;
  };
  h.reference = function (v) {
    return '<span class="reference">' + h.escape(v || "—") + "</span>";
  };
  h.timestamp = function (v) {
    return v
      ? new Intl.DateTimeFormat("es-PE", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "America/Lima",
        }).format(new Date(v))
      : "—";
  };
  h.qty = function (v, u) {
    return h.number(v) + " " + h.escape(u);
  };
  h.signed = function (v) {
    return (v > 0 ? "+" : "") + h.number(v);
  };
  h.days = function (a, b) {
    return Math.round(
      (new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / 86400000,
    );
  };
  h.status = function (s, label) {
    var good = ["ok", "healthy", "cash", "card", "paid", "entry"].includes(s),
      bad = ["expired", "zero", "difference", "overdue"].includes(s);
    return (
      '<span class="badge status-badge ' +
      (good ? "badge-green" : bad ? "badge-red" : "badge-gold") +
      '"><span class="status-dot"></span>' +
      h.escape(label) +
      "</span>"
    );
  };
  h.empty = function () {
    return (
      '<div class="empty-report">' +
      h.icon("filter-x") +
      "<strong>No hay registros para estos filtros</strong><p>Prueba con otra fecha, almacén o situación. Puedes restablecer los filtros.</p></div>"
    );
  };
  function sum(rows, key) {
    return rows.reduce(function (a, r) {
      return a + (r[key] || 0);
    }, 0);
  }
  function validDate(value, max) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var d = new Date(value + "T12:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value && (!max || value <= max);
  }
  function ledger(rows, state) {
    var first = state.date.slice(0, 7) + "-01", quantity = 0, value = 0;
    var opening = 0, openingValue = 0;
    var ordered = rows.filter(r => r.product === state.product && r.date <= state.date)
      .slice().sort((a,b) => (a.date+a.time+a.id).localeCompare(b.date+b.time+b.id));
    var result = [];
    ordered.forEach(function (r) {
      var entry = Math.max(0, r.value), exit = Math.max(0, -r.value), before = quantity;
      var entryCost = entry && r.unitCost != null ? r.unitCost : null;
      var exitCost = exit && before > 0 && value != null ? value / (100 * before) : null;
      var entryValue = entry ? (entryCost == null ? null : Math.round(entry * entryCost * 100)) : 0;
      var exitValue = exit ? (exitCost == null ? null : Math.round(exit * exitCost * 100)) : 0;
      if (entry) value = value == null || entryValue == null ? null : value + entryValue;
      if (exit) value = value == null || exitValue == null ? null : value - exitValue;
      quantity += r.value;
      if (Math.abs(quantity) < 1e-9) { quantity = 0; value = 0; }
      if (quantity < 0) value = null;
      if (r.date < first) { opening = quantity; openingValue = value; return; }
      result.push(Object.assign({}, r, { entry:entry, exit:exit, opening:opening, balance:quantity,
        entryUnitCost:entryCost, exitUnitCost:exitCost, entryValueCents:entryValue, exitValueCents:exitValue,
        balanceUnitCost:quantity > 0 && value != null ? value/(100*quantity) : (quantity===0 ? 0 : null),
        balanceValueCents:value, sequence:result.length+1 }));
    });
    result.opening = opening; result.openingValueCents = openingValue;
    result.closingValueCents = value;
    return result;
  }
  function query(id, state, unfiltered) {
    var rows = SB.data[id].filter(function (r) {
      return state.warehouse === "all" || r.warehouse === state.warehouse;
    });
    if (["sales", "cash", "stock", "expiry"].includes(id))
      rows = rows.filter(function (r) {
        return r.date === state.date;
      });
    if (id === "ledger") {
      rows = ledger(rows, state);
    }
    if (id === "inventory") {
      rows = rows.filter(function (r) {
        return r.date <= state.date;
      });
      var latest = rows
        .map(function (r) {
          return r.date;
        })
        .sort()
        .pop();
      rows = rows.filter(function (r) {
        return r.date === latest;
      });
    }
    if (id === "stock")
      rows = rows.map(function (r) {
        var status =
          r.quantity <= 0 ? "zero" : r.quantity < r.minimum ? "low" : "ok";
        return Object.assign({}, r, {
          status: status,
          statusLabel: {
            zero: "Sin stock",
            low: "Stock bajo",
            ok: "Suficiente",
          }[status],
          replenish:
            r.quantity < r.minimum ? Math.max(0, r.target - r.quantity) : 0,
          inventoryValueCents: r.costCents == null ? null : Math.round(r.quantity * r.costCents),
        });
      });
    if (id === "orders")
      rows = rows
        .filter(function (r) {
          return (
            r.created <= state.date &&
            r.pending > 0 &&
            (state.kind === "all" || r.kind === state.kind)
          );
        })
        .map(function (r) {
          var late = r.due && r.due < state.date;
          return Object.assign({}, r, {
            status: late ? "overdue" : "on_time",
            statusLabel: late ? "Con retraso" : "En plazo",
            lateDays: late ? h.days(state.date, r.due) : 0,
          });
        });
    if (id === "expiry")
      rows = rows
        .filter(function (r) {
          return r.quantity > 0;
        })
        .map(function (r) {
          var days = r.expiry ? h.days(r.expiry, state.date) : null,
            status =
              days === null
                ? "unknown"
                : days < 0
                  ? "expired"
                  : days <= 7
                    ? "soon"
                    : days <= 30
                      ? "upcoming"
                      : "healthy";
          return Object.assign({}, r, {
            days: days,
            status: status,
            statusLabel: {
              unknown: "Sin fecha",
              expired: "Vencido",
              soon: "Hasta 7 días",
              upcoming: "8–30 días",
              healthy: "Más de 30 días",
            }[status],
          });
        });
    if (!unfiltered && state.status !== "all")
      rows = rows.filter(function (r) {
        return r.status === state.status;
      });
    return rows;
  }
  function summary(id, rows) {
    var s = { total: rows.length };
    if (id === "sales") {
      s.net = sum(rows, "netCents");
      s.tax = sum(rows, "taxCents");
      s.gross = sum(rows, "grossCents");
      s.tickets = new Set(
        rows.map(function (r) {
          return r.invoiceId || r.id;
        }),
      ).size;
      s.units = sum(rows, "quantity");
      s.ticket = s.tickets ? Math.round(s.net / s.tickets) : 0;
    }
    if (id === "cash") {
      s.receipts = sum(rows, "receiptsCents");
      s.cashReceipts = sum(
        rows.filter(function (r) {
          return r.method === "cash";
        }),
        "receiptsCents",
      );
      s.hasReconciliation = rows.length > 0 && rows.every(r => ["openingCents", "expectedCents", "declaredCents", "differenceCents"].every(k => r[k] != null));
      ["opening", "expected", "declared", "difference"].forEach(k => { s[k] = s.hasReconciliation ? sum(rows, k + "Cents") : null; });
      s.cashExpected = s.hasReconciliation ? sum(rows.filter(r => r.method === "cash"), "expectedCents") : null;
    }
    if (id === "stock") {
      s.low = rows.filter(function (r) {
        return r.quantity < r.minimum;
      }).length;
      s.zero = rows.filter(function (r) {
        return r.quantity <= 0;
      }).length;
      s.ok = rows.filter(function (r) {
        return r.status === "ok";
      }).length;
      s.value = rows.some(r => r.quantity > 0 && r.costCents == null) ? null : sum(rows, "inventoryValueCents");
    }
    if (id === "ledger") {
      s.opening = rows.opening == null ? (rows.length ? rows[0].opening : 0) : rows.opening;
      s.entries = sum(rows, "entry");
      s.exits = sum(rows, "exit");
      s.closing = s.opening + s.entries - s.exits;
      s.openingValueCents = rows.openingValueCents == null ? null : rows.openingValueCents;
      s.closingValueCents = rows.closingValueCents == null ? null : rows.closingValueCents;
      s.entryValueCents = rows.some(r => r.entry && r.entryValueCents == null) ? null : sum(rows, "entryValueCents");
      s.exitValueCents = rows.some(r => r.exit && r.exitValueCents == null) ? null : sum(rows, "exitValueCents");
    }
    if (id === "inventory") {
      s.differences = rows.filter(function (r) {
        return r.difference !== 0;
      }).length;
      s.ok = s.total - s.differences;
      s.impact = sum(rows, "impactCents");
      s.date = rows.length ? rows[0].date : null;
      var inventories = Array.from(new Set(rows.map(r => r.inventoryId)));
      s.inventoryId = inventories.length === 1 ? inventories[0] : null;
      s.inventoryCount = inventories.length;
    }
    if (id === "orders") {
      s.clients = new Set(rows.filter(r => r.kind === "client").map(r => r.reference)).size;
      s.purchases = new Set(rows.filter(r => r.kind === "supplier").map(r => r.reference)).size;
      s.overdue = new Set(rows.filter(r => r.status === "overdue").map(r => r.reference)).size;
      s.purchaseValue = sum(
        rows.filter(function (r) {
          return r.kind === "supplier";
        }),
        "pendingCents",
      );
    }
    if (id === "expiry") {
      s.expired = rows.filter(function (r) {
        return r.status === "expired";
      }).length;
      s.soon = rows.filter(function (r) {
        return r.status === "soon";
      }).length;
      s.later = rows.filter(function (r) {
        return r.status === "upcoming" || r.status === "healthy";
      }).length;
    }
    return s;
  }
  function group(rows, key, value) {
    var map = {};
    rows.forEach(function (r) {
      var k = r[key];
      map[k] = (map[k] || 0) + (value ? r[value] : 1);
    });
    return Object.keys(map).map(function (k) {
      return { name: k, value: map[k] };
    });
  }
  SB.store = { query: query, summary: summary, sum: sum, group: group, validDate: validDate, ledger: ledger };
})();
