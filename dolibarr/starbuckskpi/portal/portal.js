/* Shared Dolibarr navigation and configuration; all data comes from the authenticated PHP page. */
(function () {
  'use strict';
  const B = window.SB_BOOTSTRAP, config = SB.config;
  SB.reportCriteria = 'Datos académicos de Dolibarr; lectura sin modificar registros. ' + ({
    direccion: 'Facturas normales válidas; importes netos PEN. Margen bruto con costo histórico, sin utilidad neta. Mes parcial frente al mes anterior completo.',
    operaciones: 'Facturado no equivale a cobrado. Stock y lotes actuales al ' + B.meta.today + '. Kárdex reconstruido; pedidos abiertos actuales. Caja/inventario sin registros no equivalen a conciliación correcta.',
    ti: 'Registros nativos de Dolibarr y pasarela separados por origen. Tickets por fecha de creación y estado actual. Consistencia de facturas normales; saldo pendiente no equivale a fallo técnico. Calidad de datos al momento de consulta. Sin cobros ni envíos.'
    , anticipar: 'Proyecciones con métodos simples sobre la cohorte académica (tablas sbpe_*), con su error de prueba; no son modelos entrenados.'
  })[B.area];
  if (B.area === 'operaciones' && B.page === 'ledger') SB.reportCriteria += ' Formato de consulta 12.1/13.1 por producto y almacén. Promedio ponderado móvil; costos faltantes sin medición. Referencias internas y códigos de operación referenciales. No es un PLE validado.';
  if (B.area === 'operaciones' && B.page === 'cash') SB.reportCriteria += ' Cobros asignados a facturas normales válidas, según fecha del pago. No cubre anticipos sin asignar ni notas de crédito. Sin cierres no se calcula diferencia de caja.';
  SB.portalLink = function (id, state) {
    const params = new URLSearchParams({ area: B.area, reporte: id });
    if (state) {
      const keys = { period: 'periodo', category: 'categoria', date: 'fecha', warehouse: 'almacen', status: 'estado', product: 'producto', kind: 'tipo', ledgerFormat:'formato', environment: 'entorno', gateway: 'pasarela', sede: 'sede', compare: 'comparar', horizon: 'horizonte' };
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
    return B.area !== 'ti' && period === B.meta.cutoff.slice(0, 7) ? Math.min(days, +B.meta.cutoff.slice(8, 10)) : days;
  };
  config.cutoff = B.meta.cutoff;
  config.defaultPeriod = B.meta.cutoff.slice(0, 7);
  if (B.area === 'direccion') config.categories = B.payload.categories;
  if (B.area === 'operaciones') {
    const receiptDates = (B.payload.data.cash || []).map(r => r.date).sort();
    config.defaultDate = B.page === 'cash'
      ? ((B.meta.filter || {}).fecha || (receiptDates.length ? receiptDates[receiptDates.length - 1] : B.meta.today))
      : (['sales', 'ledger'].includes(B.page) ? B.meta.lastSaleDate : B.meta.today);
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
    config.periods = Array.from(new Set(B.meta.periods.concat(B.payload.periods || []))).sort();
    config.environments = [{ id: 'all', name: 'Todos los entornos' }, { id: 'academic', name: 'Académico' }, { id: 'production', name: 'Producción' }, { id: 'test', name: 'Pruebas' }, { id: 'unknown', name: 'Sin clasificar' }];
    const availability = B.payload.availability || {};
    config.pages = config.pages.filter(p => p.id === B.page || (p.id !== 'notifications' || availability.notifications) && (p.id !== 'email' || availability.emails));
    config.defaultPeriod = (B.payload.latestPeriods || {})[B.page] || config.defaultPeriod;
  }
  // Reportes del dashboard de 24 que no existían en el portal: misma navegación y diseño, cálculos de js/sb-catalogo.js.
  const academicas = {
    direccion: [
      { id: 'alertas', academic: '3.7.6.2', title: 'Alertas ejecutivas', shortTitle: 'Alertas', icon: 'bell-ring', description: 'Lo que requiere atención: quiebres, incidentes de sistemas y reclamos acumulados.' },
      { id: 'canal', academic: '3.7.2.3', title: 'Contribución por canal', shortTitle: 'Canales', icon: 'split', description: 'Cuánto aporta cada canal (tienda, recojo, delivery y web) después del costo.' },
      { id: 'abc', academic: 'ABC', title: 'Clasificación ABC del inventario', shortTitle: 'ABC', icon: 'layers', description: 'Productos A, B y C según su peso en la venta del mes, con su stock actual.' },
      { id: 'potenciales', academic: '24', title: 'Clientes potenciales de la tienda web', shortTitle: 'Potenciales web', icon: 'user-search', description: 'Personas registradas en la tienda web que aún no compran, por local y segmento.' }
    ],
    operaciones: [
      { id: 'quiebres', academic: '3.7.1.3', title: 'Quiebres de stock', shortTitle: 'Quiebres', icon: 'package-x', description: 'Productos que se agotaron en una sede, cuánto duró y qué venta se perdió.' },
      { id: 'otif', academic: '3.7.1.5', title: 'Cumplimiento OTIF de proveedores', shortTitle: 'OTIF proveedores', icon: 'truck', description: 'Entregas completas y a tiempo de cada proveedor.' },
      { id: 'puntualidad', academic: '3.7.3.1', title: 'Pedidos entregados a tiempo', shortTitle: 'Puntualidad', icon: 'timer', description: 'Pedidos de clientes entregados dentro de la hora prometida.' },
      { id: 'capacidad', academic: '3.7.3.2', title: 'Eficiencia operativa de la tienda', shortTitle: 'Capacidad', icon: 'gauge', description: 'Pedidos atendidos frente a la capacidad registrada por hora.' },
      { id: 'dotacion', academic: '3.7.5.1', title: 'Dotación y carga de trabajo', shortTitle: 'Dotación', icon: 'users', description: 'Personal programado frente a la demanda de cada franja.' },
      { id: 'csat', academic: '3.7.4.3', title: 'Satisfacción del cliente (CSAT)', shortTitle: 'Satisfacción', icon: 'smile', description: 'Clientes satisfechos según las encuestas, por canal y sede.' }
    ],
    ti: [
      { id: 'disponibilidad', academic: '3.7.5.2', title: 'Disponibilidad de sistemas críticos', shortTitle: 'Disponibilidad', icon: 'activity', description: 'Tiempo en servicio de conexión, pagos y pedidos, con sus caídas.' }
    ]
  };
  (academicas[B.area] || []).forEach(p => config.pages.push(Object.assign({ file: '', statuses: [], statusLabel: '' }, p)));
  SB.compareLabel = () => ((B.meta.filter || {}).comparar === 'anio' ? 'vs. mismo mes del año anterior' : 'vs. mes anterior');
  SB.isAcademic = id => !!(config.pages.find(p => p.id === id) || {}).academic;
  if (SB.isAcademic(B.page)) SB.reportCriteria = 'Datos académicos de la cohorte Perú (tablas sbpe_*), mismos cálculos del dashboard de 24 reportes; lectura sin modificar registros. Período: mes elegido (en el Área operativa, mes hasta la fecha elegida).';
  const current = new URL(location.href);
  current.searchParams.set('area', B.area); current.searchParams.set('reporte', B.page);
  history.replaceState(null, '', current);
})();
