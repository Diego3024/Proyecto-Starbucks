(function () {
  "use strict";
  var money = new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    maximumFractionDigits: 0,
  });
  var moneyFull = new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
  });
  var integer = new Intl.NumberFormat("es-PE");
  var percent = new Intl.NumberFormat("es-PE", {
    style: "percent",
    maximumFractionDigits: 1,
  });
  function escape(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  }
  function periodLabel(period) {
    var text = new Intl.DateTimeFormat("es-PE", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(period + "-01T12:00:00Z"));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  function dateLabel(date) {
    if (!date) return "—";
    return new Intl.DateTimeFormat("es-PE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(date + "T12:00:00Z"));
  }
  function previous(period) {
    var d = new Date(period + "-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  }
  function change(value, prior) {
    return value != null && prior != null && prior !== 0 ? (value - prior) / prior : null;
  }
  function icon(name, cls) {
    return (
      '<i data-lucide="' +
      escape(name) +
      '"' +
      (cls ? ' class="' + escape(cls) + '"' : "") +
      ' aria-hidden="true"></i>'
    );
  }
  function photo(product, className) {
    var p = product || {};
    if (!p.image) return icon(p.icon || "coffee");
    return '<img class="' + escape(className || "product-photo") + '" src="' +
      escape((SB_BOOTSTRAP.moduleRoot || "") + "/" + p.image) + '" alt="' +
      escape(p.name || "Producto") + '" title="' + escape(p.imageNote || "Foto referencial") +
      '" loading="lazy" decoding="async">';
  }
  function pct(value) {
    return value == null || !Number.isFinite(value) ? "Sin medición" : percent.format(value);
  }
  SB.h = {
    money: function (n) {
      return n == null ? "Sin medición" : money.format(n / 100);
    },
    moneyFull: function (n) {
      return n == null ? "Sin medición" : moneyFull.format(n / 100);
    },
    number: function (n) {
      return integer.format(n || 0);
    },
    pct: pct,
    escape: escape,
    periodLabel: periodLabel,
    dateLabel: dateLabel,
    previous: previous,
    change: change,
    icon: icon,
    photo: photo,
    compact: function (n) {
      return (
        "S/ " +
        new Intl.NumberFormat("es-PE", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(n / 100)
      );
    },
  };
})();
