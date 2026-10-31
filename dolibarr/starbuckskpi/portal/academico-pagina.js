/* Página del portal que muestra un reporte del dashboard de 24 (definido en config.js con «academic»). */
(function () {
  "use strict";
  var page = SB.config.pages.find(function (p) { return p.id === document.body.dataset.page; });
  SB.academico.montar(page.id, function (ctx) { return SB.academico.reporte(page.academic, ctx.state, SB_BOOTSTRAP.area); });
})();
