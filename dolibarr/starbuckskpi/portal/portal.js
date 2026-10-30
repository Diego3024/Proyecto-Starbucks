/* Shared Dolibarr navigation and configuration; all data comes from the authenticated PHP page. */
(function () {
  'use strict';
  const B = window.SB_BOOTSTRAP, config = SB.config;
  SB.reportCriteria = 'Datos académicos de Dolibarr; lectura sin modificar registros. ' + ({
    direccion: 'Facturas normales válidas; importes netos PEN. Margen bruto con costo histórico, sin utilidad neta. Mes parcial frente al mes anterior completo.',
    operaciones: 'Facturado no equivale a cobrado. Stock y lotes actuales al ' + B.meta.today + '. Kárdex reconstruido; pedidos abiertos actuales. Caja/inventario sin registros no equivalen a conciliación correcta.',
    ti: 'Mercado Pago: registros existentes, sin cobrar ni enviar correos. Envío registrado no confirma entrega. No cubre pagos parciales, anticipos ni notas de crédito.'
  })[B.area];
  if (B.area === 'operaciones' && B.page === 'ledger') SB.reportCriteria += ' Formato de consulta 12.1/13.1 por producto y almacén. Promedio ponderado móvil; costos faltantes sin medición. Referencias internas y códigos de operación referenciales. No es un PLE validado.';
  if (B.area === 'operaciones' && B.page === 'cash') SB.reportCriteria += ' Cobros asignados a facturas normales válidas, según fecha del pago. No cubre anticipos sin asignar ni notas de crédito. Sin cierres no se calcula diferencia de caja.';
  SB.portalLink = function (id, state) {
    const params = new URLSearchParams({ area: B.area, reporte: id });
    if (state) {
      const keys = { period: 'periodo', category: 'categoria', date: 'fecha', warehouse: 'almacen', status: 'estado', product: 'producto', kind: 'tipo', ledgerFormat:'formato', environment: 'entorno', gateway: 'pasarela' };
      Object.keys(keys).forEach(k => { if (state[k] != null) params.set(keys[k], state[k]); });
    }
    return location.pathname + '?' + params.toString();
  };
  SB.refreshLinks = function (state) {
    document.querySelectorAll('.nav-item').forEach(a => {
      const id = new URL(a.href, location.href).searchParams.get('reporte');
      if (id) a.href = SB.portalLink(id, state);
    });
  };
  SB.periodDays = function (period) {
    const days = new Date(Date.UTC(+period.slice(0, 4), +period.slice(5, 7), 0)).getUTCDate();
    return period === B.meta.cutoff.slice(0, 7) ? Math.min(days, +B.meta.cutoff.slice(8, 10)) : days;
  };
  config.cutoff = B.meta.cutoff;
  config.defaultPeriod = B.meta.cutoff.slice(0, 7);
  if (B.area === 'direccion') config.categories = B.payload.categories;
  if (B.area === 'operaciones') {
    const receiptDates = (B.payload.data.cash || []).map(r => r.date).sort();
    config.defaultDate = B.page === 'cash' && receiptDates.length ? receiptDates[receiptDates.length - 1] : (['sales', 'ledger'].includes(B.page) ? B.meta.lastSaleDate : B.meta.today);
    config.dates = ['stock', 'expiry'].includes(B.page) ? [B.meta.today] : B.payload.dates;
    config.warehouses = B.payload.warehouses;
    config.defaultWarehouse = 'all';
    const sales = config.pages.find(p => p.id === 'sales');
    sales.title = 'Ventas facturadas del día';
    sales.description = 'Facturas válidas de la jornada, con sus impuestos y situación de pago.';
    sales.statusLabel = 'Situación de pago';
    sales.statuses = [{ id: 'paid', name: 'Pagada' }, { id: 'unpaid', name: 'Pendiente de pago' }];
  }
  if (B.area === 'ti') {
    config.periods = B.meta.periods;
    config.environments = [{ id: 'all', name: 'Todos los entornos' }, { id: 'production', name: 'Producción' }, { id: 'test', name: 'Pruebas' }, { id: 'unknown', name: 'Sin clasificar' }];
    config.pages[0].description = 'Operaciones de Mercado Pago registradas en Dolibarr; esta vista no realiza cobros.';
  }
  const current = new URL(location.href);
  current.searchParams.set('area', B.area); current.searchParams.set('reporte', B.page);
  history.replaceState(null, '', current);
})();
