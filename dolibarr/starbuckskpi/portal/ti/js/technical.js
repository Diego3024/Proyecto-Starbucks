(function () {
  "use strict";
  var h = SB.h;
  h.timestamp = function (value) {
    if (!value) return "—";
    return new Intl.DateTimeFormat("es-PE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Lima",
    })
      .format(new Date(value))
      .replace(",", "");
  };
  h.shortKey = function (value) {
    return value ? value.slice(0, 6) + "…" + value.slice(-4) : "—";
  };
  h.environment = function (value) {
    var label =
      value === "academic" ? "Académico" : value === "test"
        ? "Pruebas"
        : value === "unknown"
          ? "Sin clasificar"
          : "Producción";
    return (
      '<span class="badge ' +
      (value === "test" ? "badge-gold" : "badge-neutral") +
      '">' +
      h.escape(label) +
      "</span>"
    );
  };
  h.status = function (status, label) {
    var color = ["paid", "processed", "sent", "ok", "closed"].includes(status)
      ? "badge-green"
      : ["pending", "retry", "missing_payment", "amount_mismatch", "pending_balance", "open", "review"].includes(
            status,
          )
        ? "badge-gold"
        : "badge-red";
    return (
      '<span class="badge status-badge ' +
      color +
      '"><span class="status-dot"></span>' +
      h.escape(label) +
      "</span>"
    );
  };
  h.reference = function (value) {
    return value
      ? '<span class="reference">' + h.escape(value) + "</span>"
      : '<span class="muted">—</span>';
  };
  h.rate = function (value, total) {
    return total ? value / total : null;
  };
  h.empty = function () {
    return (
      '<div class="empty-report">' +
      h.icon("filter-x") +
      "<strong>No hay registros para estos filtros</strong><p>Prueba con otro estado, entorno o periodo. Puedes restablecer los filtros.</p></div>"
    );
  };
})();
