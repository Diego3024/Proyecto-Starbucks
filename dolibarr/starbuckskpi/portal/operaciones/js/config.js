window.SB = window.SB || {};
SB.config = {
  defaultDate: "",
  dates: [],
  defaultWarehouse: "all",
  warehouses: [],
  pages: [
    {
      id: "sales",
      file: "index.html",
      title: "Ventas del día",
      shortTitle: "Ventas del día",
      icon: "shopping-bag",
      description:
        "Consulta los comprobantes, los productos vendidos y los ingresos de la jornada.",
      statusLabel: "Medio de pago",
      statuses: [
        {
          id: "cash",
          name: "Efectivo",
        },
        {
          id: "card",
          name: "Tarjeta",
        },
      ],
    },
    {
      id: "cash",
      file: "pages/caja.html",
      title: "Cobros y cuadre de caja",
      shortTitle: "Cuadre de caja",
      icon: "wallet",
      description:
        "Consulta los cobros de la jornada y verifica si existe un arqueo para conciliar la caja.",
      statusLabel: "Situación",
      statuses: [
        { id: "unreconciled", name: "Sin arqueo" },
        {
          id: "ok",
          name: "Sin diferencia",
        },
        {
          id: "difference",
          name: "Con diferencia",
        },
      ],
    },
    {
      id: "stock",
      file: "pages/stock.html",
      title: "Stock y reposición",
      shortTitle: "Stock y reposición",
      icon: "package",
      description:
        "Revisa las existencias por almacén y prioriza los productos bajo el mínimo.",
      statusLabel: "Estado",
      statuses: [
        {
          id: "low",
          name: "Stock bajo",
        },
        {
          id: "zero",
          name: "Sin stock",
        },
        {
          id: "ok",
          name: "Stock suficiente",
        },
      ],
    },
    {
      id: "ledger",
      file: "pages/kardex.html",
      title: "Kárdex físico y valorizado",
      shortTitle: "Kárdex",
      icon: "arrow-left-right",
      description:
        "Consulta las vistas 12.1 y 13.1 por producto y almacén, desde el saldo inicial hasta el corte.",
      statusLabel: "",
      statuses: [],
    },
    {
      id: "inventory",
      file: "pages/inventario.html",
      title: "Diferencias de inventario",
      shortTitle: "Inventario",
      icon: "clipboard-check",
      description:
        "Contrasta el stock teórico con el conteo físico del último inventario disponible.",
      statusLabel: "Situación",
      statuses: [
        {
          id: "difference",
          name: "Con diferencia",
        },
        {
          id: "ok",
          name: "Sin diferencia",
        },
      ],
    },
    {
      id: "orders",
      file: "pages/pedidos.html",
      title: "Pedidos y compras pendientes",
      shortTitle: "Pedidos y compras",
      icon: "truck",
      description:
        "Consulta compromisos de clientes, compras por recibir y fechas de entrega vencidas.",
      statusLabel: "Situación",
      statuses: [
        {
          id: "overdue",
          name: "Con retraso",
        },
        {
          id: "on_time",
          name: "En plazo",
        },
      ],
    },
    {
      id: "expiry",
      file: "pages/vencimientos.html",
      title: "Lotes y vencimientos",
      shortTitle: "Lotes y vencimientos",
      icon: "calendar-clock",
      description:
        "Identifica lotes con stock vencidos o próximos a vencer para priorizar su revisión.",
      statusLabel: "Vencimiento",
      statuses: [
        {
          id: "expired",
          name: "Vencidos",
        },
        {
          id: "soon",
          name: "De hoy a 7 días",
        },
        {
          id: "upcoming",
          name: "De 8 a 30 días",
        },
        {
          id: "healthy",
          name: "Más de 30 días",
        },
        {
          id: "unknown",
          name: "Sin fecha",
        },
      ],
    },
  ],
};
