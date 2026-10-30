(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  k.register({
    id: "ledger",
    metrics: function (c) {
      var s = c.summary,
        u = c.rows.length ? c.rows[0].unit : "";
      return [
        ["Saldo inicial", h.qty(s.opening, u), "package", "al inicio del mes"],
        [
          "Entradas",
          h.qty(s.entries, u),
          "arrow-down-left",
          "movimientos positivos",
        ],
        [
          "Salidas y ajustes",
          h.qty(s.exits, u),
          "arrow-up-right",
          "movimientos negativos",
        ],
        [
          "Saldo al corte",
          h.qty(s.closing, u),
          "scale",
          "inicial + entradas − salidas",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Evolución del saldo",
        "Saldo acumulado por movimiento · unidad del producto",
        "ledger-chart",
        c.rows.length,
      );
    },
    side: function (c) {
      var s = c.summary,
        p = SB.data.products.find(function (p) {
          return p.id === c.state.product;
        });
      return k.panel(
        h.escape(p.name),
        h.qty(s.closing, p.unit),
        h.number(s.total) + " movimientos en el mes hasta el corte.",
        "Los ajustes de inventario se incluyen como movimientos. El saldo se reconstruye con los movimientos registrados; no sustituye un conteo físico.",
        "package-search",
      );
    },
    after: function (c) {
      var rows = c.rows;
      SB.charts.series(
        "ledger-chart",
        ["Inicio"].concat(
          rows.map(function (r) {
            return r.date.slice(8) + "/" + c.state.date.slice(5, 7);
          }),
        ),
        [
          {
            label: "Saldo",
            data: [c.summary.opening].concat(
              rows.map(function (r) {
                return r.balance;
              }),
            ),
            backgroundColor: "#00624112",
          },
        ],
        { line: true, unit: rows[0].unit },
      );
    },
    tableTitle: "Movimientos del producto",
    subtitle: "Desde el inicio del mes hasta la fecha de corte seleccionada",
    sortKey: "date",
    sortDir: "asc",
    columns: [
      k.col("date", "Fecha", h.dateLabel),
      k.col("reference", "Documento", k.ref),
      k.col("status", "Movimiento", k.status),
      k.col("label", "Concepto"),
      k.col(
        "entry",
        "Entrada",
        function (v, r) {
          return v ? h.qty(v, r.unit) : "—";
        },
        true,
      ),
      k.col(
        "exit",
        "Salida",
        function (v, r) {
          return v ? h.qty(v, r.unit) : "—";
        },
        true,
      ),
      k.col("balance", "Saldo", k.quantity, true),
    ],
    exportFields: [
      ["Fecha", "date", h.dateLabel],
      ["Hora", "time"],
      ["Documento", "reference"],
      ["Producto", "productName"],
      ["Tipo", "statusLabel"],
      ["Concepto", "label"],
      ["Unidad", "unit"],
      ["Entrada", "entry"],
      ["Salida", "exit"],
      ["Saldo", "balance"],
    ],
    detailTitle: "Detalle del movimiento",
    detailFields: [
      ["ID del movimiento", "id", null, true],
      ["Producto", "productName"],
      ["Fecha", "date", h.dateLabel],
      ["Hora", "time"],
      ["Documento", "reference", null, true],
      ["Concepto", "label"],
      [
        "Movimiento neto",
        "value",
        function (v, r) {
          return h.signed(v) + " " + r.unit;
        },
      ],
      [
        "Saldo posterior",
        "balance",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
    ],
    detailNote:
      "El signo determina la entrada o salida. Un ajuste tiene documento de inventario asociado.",
    notes: function () {
      return k.note(
        "El kárdex muestra el <strong>mes hasta el corte</strong>, mientras que stock muestra el saldo actual. Selecciona un producto para conservar una sola unidad de medida.",
      );
    },
  });
})();
