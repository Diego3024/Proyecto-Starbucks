(function () {
  "use strict";
  var instances = [];
  function init() {
    if (!window.Chart) return;
    Chart.defaults.font.family = "Inter, 'Segoe UI', Arial, sans-serif";
    Chart.defaults.font.size = 10;
    Chart.defaults.color = "#87947f";
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.animation.duration = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? 0
      : 300;
    Chart.defaults.plugins.tooltip.backgroundColor = "#153f2e";
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
  }
  function make(id, config) {
    var el = document.getElementById(id);
    if (!el) return;
    if (!window.Chart) {
      el.parentElement.innerHTML =
        '<p class="help-line">Consulta los datos en la tabla del reporte.</p>';
      return;
    }
    var chart = new Chart(el, config);
    instances.push(chart);
    return chart;
  }
  function series(id, labels, datasets, opt) {
    opt = opt || {};
    var horizontal = !!opt.horizontal;
    function value(v) {
      return opt.currency
        ? SB.h.moneyFull(v)
        : SB.h.number(v) + (opt.unit ? " " + opt.unit : "");
    }
    var options = {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? "y" : "x",
      interaction: { mode: "index", intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            label: function (c) {
              return (
                c.dataset.label +
                ": " +
                value(horizontal ? c.parsed.x : c.parsed.y)
              );
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: horizontal, color: "#eef2eb" },
          border: { display: false },
          stacked: !!opt.stacked,
          ticks: {
            maxTicksLimit: 9,
            padding: 9,
            precision: 0,
            callback: function (v) {
              return horizontal
                ? opt.currency
                  ? SB.h.money(v)
                  : SB.h.number(v)
                : this.getLabelForValue(v);
            },
          },
        },
        y: {
          beginAtZero: !opt.line,
          stacked: !!opt.stacked,
          grid: { display: !horizontal, color: "#eef2eb" },
          border: { display: false },
          ticks: {
            maxTicksLimit: 6,
            padding: 9,
            precision: 0,
            callback: function (v) {
              return horizontal
                ? this.getLabelForValue(v)
                : opt.currency
                  ? SB.h.money(v)
                  : SB.h.number(v);
            },
          },
        },
      },
    };
    return make(id, {
      type: opt.line ? "line" : "bar",
      data: {
        labels: labels,
        datasets: datasets.map(function (d) {
          return Object.assign(
            {
              borderRadius: 5,
              borderSkipped: false,
              maxBarThickness: 28,
              backgroundColor: "#006241",
              borderColor: "#006241",
              borderWidth: opt.line ? 2 : 0,
              pointRadius: opt.line ? 3 : 0,
              tension: 0.25,
              fill: !!opt.line,
            },
            d,
          );
        }),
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
    series: series,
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
