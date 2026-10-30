<?php
/** Estructura HTML del dashboard de reportes, compartida por reportes.php y el prototipo. */
function sb_rep_html($titulo = 'Reportes de gestión')
{
    $h = function ($v) { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); };
    return '<div class="sb-proto"><div class="sb-shell">
  <header class="sb-hero"><div><div class="sb-eyebrow">Proyecto académico · Dolibarr · módulo starbuckskpi</div>
    <h1>'.$h($titulo).'</h1><p>Primero vemos <b>qué pasó</b>, luego <b>qué deducimos</b> y al final <b>qué podría pasar</b>.</p></div>
    <span class="sb-badge-demo" id="sb-badge">Datos sintéticos</span></header>
  <form class="sb-filters" id="sb-filters" aria-label="Filtros">
    <label>Acceso rápido<select id="f-preset"></select></label>
    <label>Desde<input type="date" name="desde" id="f-desde"></label>
    <label>Hasta (corte)<input type="date" name="hasta" id="f-hasta"></label>
    <button type="submit" class="sb-btn sb-btn-primary">Aplicar fechas</button>
    <label>Sede<select name="sede" id="f-sede"><option value="0">Todas las sedes</option></select></label>
    <label>Canal<select name="canal" id="f-canal"><option value="">Todos</option><option value="TIENDA">Tienda</option><option value="RECOJO">Recojo</option><option value="DELIVERY">Delivery</option><option value="WEB">Web</option></select></label>
    <label>Comparar con<select name="comparar" id="f-comparar"><option value="anterior">Período anterior</option><option value="anio">Mismo período del año anterior</option></select></label>
    <label>Local web (21–24)<select name="local" id="f-local"><option value="">Todos los locales</option></select></label>
    <label>Datos web (21–24)<select name="web" id="f-web"><option value="sim">Simulación académica</option><option value="real">Operación real</option></select></label>
  </form>
  <p class="sb-context" id="sb-context" aria-live="polite"></p>
  <nav class="sb-tabs" role="tablist" aria-label="Áreas del dashboard" id="sb-tabs"></nav>
  <section id="sb-view" aria-live="polite"></section>
  <p class="sb-foot" id="sb-foot"></p>
</div></div>';
}
