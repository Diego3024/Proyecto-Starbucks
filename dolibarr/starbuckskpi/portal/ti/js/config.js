(function () {
  "use strict";
  window.SB = window.SB || {};
  SB.config = {
    name: "Starbucks · Área técnica",
    version: "1.0.0",
    defaultPeriod: "",
    cutoff: "",
    periods: [],
    environments: [
      { id: "all", name: "Todos los entornos" },
      { id: "test", name: "Pruebas" },
      { id: "unknown", name: "Sin clasificar" },
    ],
    colors: {
      green: "#006241",
      mint: "#97c5a0",
      amber: "#d2ac63",
      red: "#cc756e",
      neutral: "#dbe6d7",
    },
    pages: [
      {
        id: "payments",
        title: "Estado de pagos digitales",
        shortTitle: "Pagos digitales",
        file: "index.html",
        icon: "credit-card",
        description: "Una visión de las operaciones con Mercado Pago y Culqi.",
        statuses: [
          { id: "paid", name: "Pagada" },
          { id: "pending", name: "Pendiente" },
          { id: "failed", name: "Con error" },
        ],
      },
      {
        id: "notifications",
        title: "Notificaciones de Mercado Pago",
        shortTitle: "Notificaciones",
        file: "pages/notificaciones.html",
        icon: "bell-ring",
        description: "Control de eventos recibidos y su procesamiento.",
        statuses: [
          { id: "processed", name: "Procesado" },
          { id: "retry", name: "En reintento" },
          { id: "error", name: "Con error" },
        ],
      },
      {
        id: "email",
        title: "Comprobantes por correo",
        shortTitle: "Comprobantes por correo",
        file: "pages/correos.html",
        icon: "mail",
        description:
          "Seguimiento de envíos asociados a ventas de Mercado Pago.",
        statuses: [
          { id: "sent", name: "Enviado" },
          { id: "pending", name: "Pendiente" },
          { id: "error", name: "Con error" },
        ],
      },
      {
        id: "consistency",
        title: "Consistencia de ventas digitales",
        shortTitle: "Consistencia de ventas",
        file: "pages/consistencia.html",
        icon: "list-checks",
        description:
          "Validación de pagos, pedidos, facturas y cobros de Mercado Pago.",
        statuses: [
          { id: "ok", name: "Consistente" },
          { id: "missing_invoice", name: "Sin factura" },
          { id: "missing_payment", name: "Sin cobro" },
          { id: "amount_mismatch", name: "Importe diferente" },
        ],
      },
    ],
  };
})();
