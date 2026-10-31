(function () {
  "use strict";
  window.SB = window.SB || {};
  SB.config = {
    name: "Starbucks · Anticipar",
    version: "1.0.0",
    cutoff: "",
    defaultPeriod: "",
    pages: [
      { id: "demanda", title: "Demanda de los próximos días", shortTitle: "Demanda", icon: "chart-spline", description: "Venta esperada con su rango probable y el error de cada método probado." },
      { id: "cobertura", title: "Cobertura de stock", shortTitle: "Cobertura", icon: "package-search", description: "Cuándo se agotaría cada producto en cada sede si se sigue vendiendo al mismo ritmo." },
      { id: "abandono", title: "Riesgo de abandono de clientes", shortTitle: "Abandono", icon: "user-x", description: "Clientes frecuentes que llevan más tiempo del habitual sin comprar." },
      { id: "escenarios", title: "Simulación de escenarios", shortTitle: "Escenarios", icon: "sliders-vertical", description: "Efecto en venta y contribución de cambiar ventas, ticket, costo o comisión." },
      { id: "guia", title: "Cómo leer los reportes", shortTitle: "Cómo leer", icon: "book-open", description: "Qué mide cada área, glosario y origen de los datos." },
    ],
    categories: [{ id: "all", name: "Todas las categorías" }],
    colors: ["#006241", "#9ac5a1", "#c4ab7b", "#63816c", "#cbdcc6"],
  };
})();
