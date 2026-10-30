(function () {
  "use strict";
  var instances = [];
  function init() {
    if (!window.Chart) return;
    Chart.defaults.font.family = "Inter, 'Segoe UI', Arial, sans-serif";
    Chart.defaults.font.size = 10;
    Chart.defaults.color = "#91a08d";
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.animation.duration = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? 0
      : 350;
    Chart.defaults.plugins.tooltip.backgroundColor = "#153f2e";
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
  }
  function make(id, config) {
    var el = document.getElementById(id);
    if (!el) return;
    if (!window.Chart) {
      el.parentElement.innerHTML =
        '<p class="help-line">El gráfico no está disponible. Consulta el detalle en la tabla.</p>';
      return;
    }
    var chart = new Chart(el, config);
    instances.push(chart);
    return chart;
  }
  function base(horizontal) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            label: function (c) {
              return (
                c.dataset.label +
                ": " +
                SB.h.number(horizontal ? c.parsed.x : c.parsed.y)
              );
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: !!horizontal, color: "#eef2eb", drawTicks: false },
          border: { display: false },
          ticks: {
            padding: 10,
            maxTicksLimit: 9,
            precision: 0,
            font: { size: 9 },
            callback: horizontal
              ? function (v) {
                  return SB.h.number(v);
                }
              : function (v) {
                  return this.getLabelForValue(v);
                },
          },
        },
        y: {
          beginAtZero: true,
          grid: { display: !horizontal, color: "#eef2eb", drawTicks: false },
          border: { display: false },
          ticks: {
            padding: 9,
            maxTicksLimit: 5,
            precision: 0,
            font: { size: 9 },
            callback: horizontal
              ? function (v) {
                  return this.getLabelForValue(v);
                }
              : function (v) {
                  return SB.h.number(v);
                },
          },
        },
      },
    };
  }
  function bars(id, labels, values, color, horizontal) {
    var options = base(horizontal);
    if (horizontal) options.indexAxis = "y";
    return make(id, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Registros",
            data: values,
            backgroundColor: color || "#388360",
            borderRadius: 5,
            borderSkipped: false,
            maxBarThickness: horizontal ? 24 : 28,
          },
        ],
      },
      options: options,
    });
  }
  function gateways(id, groups) {
    var options = base(true);
    options.indexAxis = "y";
    options.scales.x.stacked = true;
    options.scales.y.stacked = true;
    options.plugins.tooltip.callbacks.label = function (c) {
      return c.dataset.label + ": " + SB.h.number(c.parsed.x);
    };
    return make(id, {
      type: "bar",
      data: {
        labels: groups.map(function (g) {
          return g.name;
        }),
        datasets: [
          {
            label: "Registrados / confirmados",
            data: groups.map(function (g) {
              return g.paid;
            }),
            backgroundColor: "#006241",
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 28,
          },
          {
            label: "Pendientes",
            data: groups.map(function (g) {
              return g.pending;
            }),
            backgroundColor: "#d2ac63",
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 28,
          },
          {
            label: "Con error",
            data: groups.map(function (g) {
              return g.failed;
            }),
            backgroundColor: "#cc756e",
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 28,
          },
        ],
      },
      options: options,
    });
  }
  function donut(id, entries) {
    return make(id, {
      type: "doughnut",
      data: {
        labels: entries.map(function (e) {
          return e.name;
        }),
        datasets: [
          {
            data: entries.map(function (e) {
              return e.value;
            }),
            backgroundColor: entries.map(function (e) {
              return e.color;
            }),
            borderColor: "#fff",
            borderWidth: 4,
            borderRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "78%",
        plugins: {
          tooltip: {
            callbacks: {
              label: function (c) {
                return c.label + ": " + SB.h.number(c.raw);
              },
            },
          },
        },
      },
    });
  }
  SB.charts = {
    init: init,
    bars: bars,
    gateways: gateways,
    donut: donut,
    destroy: function () {
      instances.forEach(function (c) {
        c.destroy();
      });
      instances = [];
    },
    all: function () {
      return instances;
    },
  };
})();
