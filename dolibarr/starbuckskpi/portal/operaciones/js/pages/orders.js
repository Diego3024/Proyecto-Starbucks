(function () {
  "use strict";
  var h = SB.h,
    k = SB.report;
  k.register({
    id: "orders",
    metrics: function (c) {
      var s = c.summary;
      return [
        [
          "Pedidos de clientes",
          h.number(s.clients),
          "shopping-bag",
          "pedidos abiertos de la selección",
        ],
        [
          "Compras por recibir",
          h.number(s.purchases),
          "truck",
          "órdenes con cantidad pendiente",
        ],
        [
          "Con retraso",
          h.number(s.overdue),
          "triangle-alert",
          "fecha prevista anterior al corte",
        ],
        [
          "Compras pendientes sin IGV",
          h.money(s.purchaseValue),
          "coins",
          "cantidad pendiente × precio registrado",
        ],
      ];
    },
    chart: function (c) {
      return k.chart(
        "Pendientes por estado registrado",
        "Número de documentos abiertos",
        "orders-chart",
        c.rows.length,
      );
    },
    side: function (c) {
      return k.listPanel(
        "Entregas con retraso",
        c.rows
          .filter(function (r) {
            return r.status === "overdue";
          })
          .sort(function (a, b) {
            return b.lateDays - a.lateDays;
          })
          .slice(0, 4)
          .map(function (r) {
            return {
              title: r.reference + " · " + r.kindName,
              text: r.productName + " · previsto " + h.dateLabel(r.due),
              value: r.lateDays + " d",
            };
          }),
        "Retraso: fecha prevista anterior al corte. Una entrega para hoy todavía está en plazo.",
      );
    },
    after: function (c) {
      var documents = Array.from(new Map(c.rows.map(r => [r.kind + r.reference, r])).values());
      var g = SB.store.group(documents, "workflow");
      SB.charts.series(
        "orders-chart",
        g.map(function (r) {
          return r.name;
        }),
        [
          {
            label: "Documentos",
            data: g.map(function (r) {
              return r.value;
            }),
            backgroundColor: ["#006241", "#80ac8b", "#c8b080", "#a4b890"],
          },
        ],
        { horizontal: true },
      );
    },
    tableTitle: "Líneas de pedidos y compras pendientes",
    subtitle: "Clientes y proveedores · cantidades y precios registrados en Dolibarr",
    sortKey: "due",
    sortDir: "asc",
    columns: [
      k.col("reference", "Documento", k.ref),
      k.col("kindName", "Tipo"),
      k.col("thirdParty", "Tercero"),
      k.col("productName", "Producto"),
      k.col("pending", "Pendiente", k.quantity, true),
      k.col("due", "Fecha prevista", h.dateLabel),
      k.col("workflow", "Estado"),
      k.col("status", "Situación", k.status),
    ],
    searchFields: [
      "reference",
      "thirdParty",
      "productName",
      "workflow",
      "statusLabel",
    ],
    exportFields: [
      ["Documento", "reference"],
      ["Tipo", "kindName"],
      ["Tercero", "thirdParty"],
      ["Producto", "productName"],
      ["Unidad", "unit"],
      ["Cantidad pedida", "ordered"],
      ["Atendida o recibida", "received"],
      ["Cantidad pendiente", "pending"],
      ["Pendiente sin IGV", "pendingCents", k.money],
      ["Fecha prevista", "due", h.dateLabel],
      ["Estado", "workflow"],
      ["Situación", "statusLabel"],
      ["Días de retraso", "lateDays"],
    ],
    detailTitle: "Detalle del pedido",
    detailFields: [
      ["Documento", "reference", null, true],
      ["Tipo", "kindName"],
      ["Tercero", "thirdParty"],
      ["Producto", "productName"],
      [
        "Cantidad pedida",
        "ordered",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Atendida o recibida",
        "received",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      [
        "Cantidad pendiente",
        "pending",
        function (v, r) {
          return v + " " + r.unit;
        },
      ],
      ["Valor pendiente sin IGV", "pendingCents", k.money],
      ["Fecha de creación", "created", h.dateLabel],
      ["Fecha prevista", "due", h.dateLabel],
      ["Estado registrado", "workflow"],
      ["Días de retraso", "lateDays"],
    ],
    detailNote:
      "Los pedidos abiertos no representan ventas facturadas. El importe pendiente usa cantidades restantes, no el total completo de la orden.",
    notes: function () {
      return k.note(
        "Estados de Dolibarr: las cantidades pendientes descuentan expediciones o recepciones registradas. Los documentos sin relación de almacén aparecen sin asignar.",
      );
    },
  });
})();
