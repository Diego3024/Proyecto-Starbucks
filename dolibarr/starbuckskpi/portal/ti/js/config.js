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
        id:"tickets",title:"Incidencias y soporte",shortTitle:"Incidencias y soporte",file:"pages/incidencias.html",icon:"tickets",
        description:"Incidencias creadas en el período: estado actual, severidad, sede y tiempos de resolución registrados.",
        statuses:[{id:"open",name:"Abiertas"},{id:"closed",name:"Cerradas"},{id:"cancelled",name:"Canceladas"}]
      },
      {
        id: "payments",
        title: "Pagos y trazabilidad",
        shortTitle: "Pagos registrados",
        file: "index.html",
        icon: "credit-card",
        description: "Pagos nativos de Dolibarr y operaciones de pasarela, identificados por su origen y sin duplicar pagos vinculados.",
        statuses: [
          { id: "paid", name: "Registrado / confirmado" },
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
        title: "Consistencia de documentos",
        shortTitle: "Consistencia de ventas",
        file: "pages/consistencia.html",
        icon: "list-checks",
        description: "Comprueba importes de facturas y cobros. Un saldo pendiente registrado se distingue de un problema técnico.",
        statuses: [
          { id: "ok", name: "Consistente" },
          { id: "missing_invoice", name: "Sin factura" },
          { id: "missing_payment", name: "Sin cobro" },
          { id: "amount_mismatch", name: "Importe diferente" },
          { id: "pending_balance", name: "Saldo pendiente registrado" },
          { id: "status_mismatch", name: "Estado de pago por revisar" },
        ],
      },
      {
        id:"health",title:"Calidad de datos y fuentes",shortTitle:"Calidad de datos",file:"pages/calidad.html",icon:"database",
        description:"Controles del estado actual de inventario, asignaciones de pago y catálogo. No mide disponibilidad histórica del servidor.",
        statuses:[{id:"ok",name:"Sin diferencias detectadas"},{id:"review",name:"Por revisar"}]
      },
    ],
  };
})();
