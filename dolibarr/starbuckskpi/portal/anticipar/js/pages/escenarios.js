/* 3.7.6.3 · Simulación de escenarios sobre los últimos 30 días (js/sb-calculos.js, escenario). */
(function () {
  "use strict";
  var h = SB.h, ui = SB.ui, A = SB.academico, sc = { pedidos: 0, ticket: 0, costo: 0, delivery: 0 };
  var CAMPOS = [["pedidos", "Cambio en número de ventas"], ["ticket", "Cambio en ticket (precio o mezcla)"], ["costo", "Cambio en costo de productos"], ["delivery", "Cambio en comisión de Delivery"]];
  function resultado(ctx) {
    var C = SBCalc, F = SBCat.F, meta = SB_DATASET.meta;
    var c = C.context(C.addDays(meta.hasta, -29), meta.hasta, ctx.state.sede), r = C.escenario(c, sc);
    return { r: r, dv: r.venta_neta_ht - r.base.venta_neta_ht, dc: r.contribucion_ht - r.base.contribucion_ht, F: F, C: C };
  }
  function bloque(ctx) {
    var x = resultado(ctx), F = x.F, r = x.r, s = function (v) { return Math.abs(v) < 0.005 ? "sin cambio" : (v > 0 ? "+" : "−") + F.money(Math.abs(v)); };
    return '<section class="kpi-grid academic-kpis">' + ui.kpi("Venta neta en 30 días", h.escape(F.money0(r.venta_neta_ht)), "wallet", null, h.escape(s(x.dv)) + " frente a la base", true) +
      ui.kpi("Contribución en 30 días", h.escape(F.money0(r.contribucion_ht)), "piggy-bank", null, h.escape(s(x.dc)) + " frente a la base") +
      ui.kpi("Contribución / venta", h.escape(F.pct(x.C.ratio(r.contribucion_ht, r.venta_neta_ht))), "percent", null, "base " + h.escape(F.pct(x.C.ratio(r.base.contribucion_ht, r.base.venta_neta_ht)))) +
      ui.kpi("Base: ventas en 30 días", h.number(r.base.transacciones), "receipt-text", null, "últimos 30 días con datos") + "</section>" +
      A.lectura({ vemos: "Base de los últimos 30 días con datos: venta " + F.money0(r.base.venta_neta_ht) + " y contribución " + F.money0(r.base.contribucion_ht) + ". Supuestos: ventas " + sc.pedidos + " %, ticket " + sc.ticket + " %, costo " + sc.costo + " %, comisión de Delivery " + sc.delivery + " %.",
        deducimos: Math.abs(x.dc) < 1 ? "Sin cambios en los supuestos." : "Con estos supuestos la contribución " + (x.dc > 0 ? "sube " : "baja ") + F.money0(Math.abs(x.dc)) + " (" + F.pct(Math.abs(x.C.ratio(x.dc, r.base.contribucion_ht))) + ")." },
        { decision: SBCat.DECISION["3.7.6.3"] + " Es un cálculo con los supuestos que usted elige, no un pronóstico.", vista: "Ventas académicas por canal (sbpe_venta)" });
  }
  function draw(ctx) {
    if (!A.listo()) return { html: A.cargando() };
    ui.setExport(function () {
      var x = resultado(ctx), F = x.F;
      return { kpis: [["Venta neta", F.money0(x.r.venta_neta_ht)], ["Contribución", F.money0(x.r.contribucion_ht)]], headers: ["Canal", "Venta base", "Venta escenario", "Contribución base", "Contribución escenario"],
        rows: x.r.porCanal.map(function (g) { return [F.canal(g.canal), F.money(g.base_neto), F.money(g.neto), F.money(g.base_contrib), F.money(g.contribucion)]; }), filename: "escenario" };
    });
    var form = '<section class="card full-row">' + ui.cardHeader("Supuestos", "Mueva cada supuesto entre −30 % y +30 %; el resultado se recalcula al instante.") + '<div class="scenario-form">' +
      CAMPOS.map(function (c) { return '<label>' + c[1] + ': <output id="o-' + c[0] + '">' + (sc[c[0]] > 0 ? "+" : "") + sc[c[0]] + ' %</output><input type="range" min="-30" max="30" step="1" value="' + sc[c[0]] + '" data-esc="' + c[0] + '" aria-label="' + c[1] + '"></label>'; }).join("") +
      "</div></section>";
    return { html: form + '<div id="esc-result">' + bloque(ctx) + "</div>", after: function () {
      document.querySelectorAll("[data-esc]").forEach(function (inp) {
        inp.addEventListener("input", function () {
          sc[inp.dataset.esc] = +inp.value;
          document.getElementById("o-" + inp.dataset.esc).textContent = (inp.value > 0 ? "+" : "") + inp.value + " %";
          document.getElementById("esc-result").innerHTML = bloque(ctx); ui.icons();
        });
      });
    } };
  }
  A.montar("escenarios", draw);
})();
