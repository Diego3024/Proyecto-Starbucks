/* Registros reales de la instalación; no realiza llamadas a pasarelas. */
(function(){ "use strict";
var payments=SB_BOOTSTRAP.payload.payments,notifications=SB_BOOTSTRAP.payload.notifications,emails=SB_BOOTSTRAP.payload.emails,audits=SB_BOOTSTRAP.payload.audits;
function pad(n,length){return String(n).padStart(length||2,"0");}
  var sources = {
    payments: payments,
    notifications: notifications,
    email: emails,
    consistency: audits,
  };
  function query(page, filters) {
    return sources[page].filter(function (row) {
      return (
        row.period === filters.period &&
        (filters.environment === "all" ||
          row.environment === filters.environment) &&
        (filters.status === "all" || row.status === filters.status) &&
        (page !== "payments" ||
          filters.gateway === "all" ||
          row.gateway === filters.gateway)
      );
    });
  }
  function count(rows, status) {
    return rows.filter(function (row) {
      return row.status === status;
    }).length;
  }
  function sum(rows, key) {
    return rows.reduce(function (n, row) {
      return n + (row[key] || 0);
    }, 0);
  }
  function summary(page, rows) {
    if (page === "payments")
      return {
        total: rows.length,
        paid: count(rows, "paid"),
        pending: count(rows, "pending"),
        errors: count(rows, "failed"),
        collected: sum(
          rows.filter(function (p) {
            return p.status === "paid";
          }),
          "amountCents",
        ),
      };
    if (page === "notifications")
      return {
        total: rows.length,
        processed: count(rows, "processed"),
        retry: count(rows, "retry"),
        errors: count(rows, "error"),
      };
    if (page === "email")
      return {
        total: rows.length,
        sent: count(rows, "sent"),
        pending: count(rows, "pending"),
        errors: count(rows, "error"),
      };
    return {
      total: rows.length,
      consistent: count(rows, "ok"),
      issues: rows.length - count(rows, "ok"),
      withInvoice: rows.filter(function (r) {
        return r.hasInvoice;
      }).length,
      withPayment: rows.filter(function (r) {
        return r.hasPayment;
      }).length,
      missingInvoice: count(rows, "missing_invoice"),
      missingPayment: count(rows, "missing_payment"),
      differentAmount: count(rows, "amount_mismatch"),
    };
  }
  function timeline(rows, period, onlyStatus) {
    var days = SB.periodDays(period),
      values = Array(days).fill(0);
    rows.forEach(function (r) {
      if (!onlyStatus || r.status === onlyStatus)
        values[+r.date.slice(8, 10) - 1]++;
    });
    return {
      labels: values.map(function (_, i) {
        return pad(i + 1);
      }),
      values: values,
    };
  }
  function gatewayGroups(rows) {
    return SB_BOOTSTRAP.payload.providers.map(function (g) {
      var group = rows.filter(function (r) {
        return r.gateway === g;
      });
      return {
        name: g === "culqi" ? "Culqi" : "Mercado Pago",
        paid: count(group, "paid"),
        pending: count(group, "pending"),
        failed: count(group, "failed"),
        total: group.length,
      };
    });
  }
  SB.store = {
    query: query,
    summary: summary,
    count: count,
    sum: sum,
    timeline: timeline,
    gatewayGroups: gatewayGroups,
    sources: sources,
  };
})();
