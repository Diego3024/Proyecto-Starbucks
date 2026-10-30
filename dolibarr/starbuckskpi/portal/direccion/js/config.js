(function () {
  "use strict";
  window.SB = window.SB || {};
  SB.config = {
    name: "Starbucks · Alta dirección",
    version: "1.0.0",
    cutoff: "",
    defaultPeriod: "",
    pages: [
      {
        id: "overview",
        title: "Resumen ejecutivo",
        file: "index.html",
        icon: "layout-dashboard",
        description: "Una mirada clara al desempeño de tu negocio.",
      },
      {
        id: "sales",
        title: "Reporte de ventas",
        file: "pages/ventas.html",
        icon: "chart-no-axes-combined",
        description: "Comprende cómo evolucionan tus ingresos y tus ventas.",
      },
      {
        id: "products",
        title: "Desempeño de productos",
        file: "pages/productos.html",
        icon: "coffee",
        description: "Descubre los productos que impulsan cada resultado.",
      },
      {
        id: "profitability",
        title: "Rentabilidad de productos",
        file: "pages/rentabilidad.html",
        icon: "chart-pie",
        description:
          "Una visión del margen bruto sobre los costos registrados.",
      },
      {
        id: "customers",
        title: "Clientes y recurrencia",
        file: "pages/clientes.html",
        icon: "users-round",
        description: "Conoce el comportamiento de tus clientes identificados.",
      },
    ],
    categories: [],
    colors: ["#006241", "#9ac5a1", "#c4ab7b", "#63816c", "#cbdcc6"],
  };
})();
