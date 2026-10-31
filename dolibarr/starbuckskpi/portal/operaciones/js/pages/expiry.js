(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  function entries(c) {
    var labels = [
      ["expired", "Vencidos", "#cc756e"],
      ["soon", "Hasta 7 días", "#d2ac63"],
      ["upcoming", "8–30 días", "#8fb89b"],
      ["healthy", "Más de 30 días", "#006241"],
      ["unknown", "Sin fecha", "#b9c0b2"],
    ];
    return labels.map(function (a) {
      return {
        name: a[1],
        color: a[2],
        value: c.rows.filter(function (r) {
          return r.status === a[0];
        }).length,
      };
    });
  }
  k.register({
    id: "expiry",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Lotes con stock",
          h.number(s.total),
          "package",
          "cantidad de lotes, no unidades",
        ],
        [
          "Lotes vencidos",
          h.number(s.expired),
          "circle-alert",
          "vencimiento anterior al corte",
        ],
        [
          "Vencen hasta en 7 días",
          h.number(s.soon),
          "clock-3",
          "incluye vencimientos de hoy",
        ],
        [
          "Con más de 7 días",
          h.number(s.later),
          "calendar-check",
          "lotes con fecha posterior",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Lotes por vencimiento",
        "Clasificación respecto de la fecha de corte",
        "expiry-chart",
        c.rows.length,
        SB.ui.legend(
          entries(c).filter(function (e) {
            return e.value;
          }),
          c.summary.total,
        ),
      );
    },
    side: function (c) {
      return k.listPanel(
        "Lotes prioritarios",
        c.rows
          .filter(function (r) {
            return r.days !== null && r.days <= 7;
          })
          .sort(function (a, b) {
            return a.days - b.days;
          })
          .slice(0, 4)
          .map(function (r) {
            return {
              title: r.productName,
              text: r.batch + " · " + r.quantity + " " + r.unit,
              value:
                r.days < 0
                  ? "Hace " + -r.days + " d"
                  : r.days === 0
                    ? "Hoy"
                    : r.days + " d",
              icon: r.days < 0 ? "circle-alert" : "calendar-clock",
            };
          }),
        "Revisa los lotes vencidos y aplica el protocolo interno antes de cualquier uso o despacho.",
      );
    },
    after: function (c) {
      SB.charts.donut("expiry-chart", entries(c));
    },
    tableTitle: "Lotes disponibles por fecha",
    subtitle:
      "Orden sugerido por vencimiento · cantidades por producto y unidad",
    sortKey: "expiry",
    sortDir: "asc",
    columns: [
      k.col("batch", "Lote", k.ref),
      k.col("productName", "Producto"),
      k.col("quantity", "Disponible", k.quantity, true),
      k.col("expiry", "Vencimiento", function (v) {
        return v ? h.dateLabel(v) : "Sin fecha";
      }),
      k.col(
        "days",
        "Días al corte",
        function (v) {
          return v === null ? "—" : v === 0 ? "Hoy" : h.signed(v);
        },
        true,
      ),
      k.col("status", "Situación", k.status),
    ],
    searchFields: ["id", "batch", "productName", "statusLabel"],
    exportFields: [
      ["Lote", "batch"],
      ["Código", "product"],
      ["Producto", "productName"],
      ["Unidad", "unit"],
      ["Cantidad", "quantity"],
      [
        "Vencimiento",
        "expiry",
        function (v) {
          return v ? h.dateLabel(v) : "Sin fecha";
        },
      ],
      [
        "Días al corte",
        "days",
        function (v) {
          return v === null ? "" : v;
        },
      ],
      ["Situación", "statusLabel"],
      ["Campo utilizado", "dateField"],
    ],
    detailTitle: "Detalle del lote",
    detailFields: [
      ["Lote", "batch", null, true],
      ["Producto", "productName"],
      ["Almacén", "warehouseName"],
      ["Fecha del corte", "date", h.dateLabel],
      [
        "Cantidad disponible",
        "quantity",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Vencimiento",
        "expiry",
        function (v) {
          return v ? h.dateLabel(v) : "Sin fecha";
        },
      ],
      [
        "Días al corte",
        "days",
        function (v) {
          return v === null ? "Sin fecha" : h.signed(v);
        },
      ],
      ["Origen de la fecha", "dateField"],
    ],
    detailNote:
      "Este reporte usa eatby como fecha de vencimiento. sellby es una fecha distinta y debe definirse su uso con el negocio.",
    before: function (c) {
      // Merma del mes hasta el corte (reporte 3.7.1.2 del dashboard de 24): los lotes muestran el saldo, la merma lo que ya se perdió.
      return SB.academico ? SB.academico.seccion("3.7.1.2", c.state, "operaciones", "Merma del mes y lotes por vencer", 8) : "";
    },
    notes: function () {
      return k.note(
        "Solo se muestran lotes con existencia positiva. Los grupos son excluyentes: vencidos, de hoy a 7 días, de 8 a 30, más de 30 y sin fecha.",
      );
    },
  });
})();
