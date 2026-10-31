/* Anticipar no usa el detalle de ventas del portal: sus cálculos leen los datos académicos (portal/academico.js). */
(function () {
  "use strict";
  function summarize() { return { revenue: 0, cost: null, gross: null, margin: null, units: 0, invoices: 0, ticket: 0, customers: 0, recurring: 0, recurrence: null }; }
  SB.store = {
    products: [], periods: SB_BOOTSTRAP.meta.periods,
    getSales: function () { return []; }, summarize: summarize,
    byProduct: function () { return []; }, byCategory: function () { return []; }, byCustomer: function () { return []; },
    series: function () { return { labels: [], values: [], counts: [] }; }, getProduct: function () { return null; },
  };
})();
