(function () {
  "use strict";
  var instances = [];
  function init() {
    if (!window.Chart) return;
    Chart.defaults.font.family = "Inter, 'Segoe UI', Arial, sans-serif";
    Chart.defaults.font.size = 10;
    Chart.defaults.color = "#91a08d";
    Chart.defaults.animation.duration = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? 0
      : 450;
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = "#153f2e";
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.titleFont = { size: 10, weight: "normal" };
    Chart.defaults.plugins.tooltip.bodyFont = { size: 11, weight: "600" };
  }
  function destroy() {
    instances.forEach(function (c) {
      c.destroy();
    });
    instances = [];
  }
  function make(id, config) {
    var el = document.getElementById(id);
    if (!el) return null;
    if (!window.Chart) {
      var warning = document.createElement("div");
      warning.className = "no-data-chart";
      warning.textContent =
        "No se pudo cargar el gráfico. El detalle está disponible en las tablas.";
      el.parentElement.appendChild(warning);
      return null;
    }
    var c = new Chart(el, config);
    instances.push(c);
    return c;
  }
  function cartesian(horizontal) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 7, right: 6 } },
      interaction: { intersect: false, mode: "index" },
      plugins: {
        tooltip: {
          callbacks: {
            label: function (ctx) {
              return (
                ctx.dataset.label +
                ": " +
                SB.h.money(horizontal ? ctx.parsed.x : ctx.parsed.y)
              );
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: !!horizontal, color: "#f0f3ec", drawTicks: false },
          border: { display: false },
          ticks: {
            padding: 12,
            maxTicksLimit: 9,
            font: { size: 9 },
            callback: horizontal
              ? function (v) {
                  return SB.h.compact(v);
                }
              : function (v) {
                  return this.getLabelForValue(v);
                },
          },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { display: !horizontal, color: "#f0f3ec", drawTicks: false },
          ticks: {
            maxTicksLimit: 5,
            padding: 10,
            font: { size: 9 },
            callback: horizontal
              ? function (v) {
                  return this.getLabelForValue(v);
                }
              : function (v) {
                  return SB.h.compact(v);
                },
          },
        },
      },
    };
  }
  function line(id, labels, values, prior, priorLabel) {
    var el = document.getElementById(id);
    if (!el) return;
    var ctx = el.getContext("2d"),
      gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, "#87b28b35");
    gradient.addColorStop(1, "#87b28b00");
    var datasets = [
      {
        label: "Periodo seleccionado",
        data: values,
        borderColor: "#006241",
        backgroundColor: gradient,
        fill: true,
        borderWidth: 2.3,
        tension: 0.38,
        pointRadius: 0,
        pointHoverRadius: 4,
      },
    ];
    if (prior && prior.length)
      datasets.push({
        label: priorLabel || "Periodo anterior",
        data: prior,
        borderColor: "#b5cbb8",
        borderDash: [5, 5],
        borderWidth: 1.6,
        tension: 0.38,
        pointRadius: 0,
        fill: false,
      });
    return make(id, {
      type: "line",
      data: { labels: labels, datasets: datasets },
      options: cartesian(false),
    });
  }
  function bar(id, labels, values, horizontal) {
    var opts = cartesian(horizontal);
    if (horizontal) opts.indexAxis = "y";
    return make(id, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Ventas netas",
            data: values,
            backgroundColor: horizontal
              ? ["#006241", "#7baa80", "#98bd96", "#b0c8a2", "#cad9bf"]
              : "#3d8763",
            borderRadius: 5,
            borderSkipped: false,
            maxBarThickness: horizontal ? 20 : 34,
          },
        ],
      },
      options: opts,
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
            borderWidth: 4,
            borderColor: "#fff",
            borderRadius: 3,
            hoverOffset: 3,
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
              label: function (ctx) {
                var total = ctx.dataset.data.reduce(function (a, b) {
                  return a + b;
                }, 0);
                return ctx.label + ": " + SB.h.pct(total ? ctx.raw / total : 0);
              },
            },
          },
        },
      },
    });
  }
  function frequency(id, labels, values) {
    var options = cartesian(false);
    options.plugins.tooltip.callbacks.label = function (c) {
      return SB.h.number(c.parsed.y) + " clientes";
    };
    options.scales.y.ticks.callback = function (v) {
      return SB.h.number(v);
    };
    options.scales.y.ticks.precision = 0;
    return make(id, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Clientes",
            data: values,
            backgroundColor: ["#006241", "#8cba8f", "#c3d6b5"],
            borderRadius: 5,
            borderSkipped: false,
            maxBarThickness: 55,
          },
        ],
      },
      options: options,
    });
  }
  SB.charts = {
    init: init,
    destroy: destroy,
    line: line,
    bar: bar,
    donut: donut,
    frequency: frequency,
    all: function () {
      return instances;
    },
  };
})();
