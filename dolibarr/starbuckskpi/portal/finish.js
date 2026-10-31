(function () {
  'use strict';
  const B = window.SB_BOOTSTRAP;
  const names = { direccion: 'Alta dirección', operaciones: 'Área operativa', ti: 'Área técnica', anticipar: 'Anticipar' };
  const first = { direccion: 'overview', operaciones: 'sales', ti: 'tickets', anticipar: 'demanda' };
  const side = document.querySelector('.sidebar');
  if (!side) return; // la página se está recargando con los filtros del servidor
  const group = document.createElement('div'); group.className = 'portal-area-switch';
  const label = document.createElement('label'); label.textContent = 'Área de reportes';
  const select = document.createElement('select'); select.setAttribute('aria-label', 'Área de reportes');
  Object.keys(names).forEach(area => { const option = document.createElement('option'); option.value = area; option.textContent = names[area]; option.selected = area === B.area; select.append(option); });
  select.addEventListener('change', () => { location.href = location.pathname + '?' + new URLSearchParams({ area: select.value, reporte: first[select.value] }); });
  label.append(select); group.append(label); side.querySelector('.brand').after(group);
  const back = document.createElement('a'); back.href = B.erpHome; back.className = 'portal-back'; back.textContent = '← Volver a Dolibarr';
  side.querySelector('.sidebar-profile').after(back);
  const topDate = document.querySelector('.topbar-date');
  if (topDate) topDate.textContent = (B.area === 'direccion' ? 'Última factura · ' + B.meta.cutoff : 'Consulta · ' + B.meta.today);
  const profile = document.querySelector('.top-profile strong'); if (profile) profile.textContent = B.login;
  const badge = document.querySelector('.badge-demo'); if (badge) badge.textContent = 'Datos académicos · Dolibarr';
  const note = document.createElement('div'); note.className = 'portal-data-note'; note.setAttribute('role', 'note');
  const common = 'Fuente: registros actuales de Dolibarr. Datos académicos; no representan operaciones reales de Starbucks.';
  const notes = {
    direccion: ' Importes netos en PEN. Se incluyen facturas normales válidas, pagadas o pendientes. El margen usa el costo histórico de cada línea; no es utilidad neta. Meses parciales se comparan con el mes anterior completo.',
    operaciones: ' Facturado no equivale a cobrado. Stock y lotes corresponden al saldo actual consultado el ' + B.meta.today + '; no son saldos históricos. Los pedidos pendientes se calculan con expediciones/recepciones registradas.',
    ti: ' Incidencias, pagos y facturas consultados en el ERP. Los datos académicos no representan cobros reales. Las integraciones sin registros se explican en Calidad de datos; no se inventan eventos ni correos.',
    anticipar: ' Proyecciones con métodos simples sobre la cohorte académica, con su error de prueba. Orientan la decisión; no son modelos entrenados ni garantías.'
  };
  note.textContent = common + notes[B.area];
  if (SB.isAcademic && SB.isAcademic(B.page)) note.textContent = 'Fuente: tablas académicas de la cohorte Perú en Dolibarr (ventas, compras, capacidad, encuestas, monitoreo y tienda web). Mismos cálculos del dashboard de 24 reportes. Datos académicos; no representan operaciones reales de Starbucks.';
  if (B.area === 'operaciones' && B.page === 'cash') note.textContent += B.payload.cashRecords ? ' Existen cierres en el ERP, pero falta configurar y validar la relación POS–almacén y la semántica del arqueo. Sus importes no se presentan hasta completar esa validación.' : ' No hay cierres de caja registrados en esta instalación.';
  document.querySelector('.filters').after(note);
  const footer = document.querySelector('.page-footer'); if (footer) footer.lastElementChild.textContent = 'Dolibarr · lectura sin modificar registros';
  function updateEmpty(context) {
  if (B.area === 'operaciones' && ['cash', 'inventory'].includes(B.page) && !context.rows.length) {
    document.querySelectorAll('.kpi-value').forEach(n => { n.textContent = '—'; });
    const panel = document.querySelector('.metric-panel');
    if (panel) panel.innerHTML = '<h2>Sin registros disponibles</h2><p>No hay ' + (B.page === 'cash' ? 'cierres de caja' : 'inventarios físicos confirmados') + ' para esta selección. No se interpreta esta ausencia como un resultado correcto o una diferencia de cero.</p>';
  }
  }
  SB.onPortalRender = updateEmpty;
  updateEmpty(SB.ui.context());
})();
