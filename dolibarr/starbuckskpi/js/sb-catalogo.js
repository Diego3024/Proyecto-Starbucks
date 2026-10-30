/*
 * Catálogo del dashboard (reportes.php): áreas, KPI de portada, deducciones y los 24 reportes
 * (18 descriptivos + Pareto + ABC + 3 de integración web: 21, 22 y 23 + 24 clientes potenciales web).
 * IDs, títulos y decisiones vienen de dolibarr/starbuckskpi/lib/reports.php; vistas de lib/peru.php (sb_pe_catalog).
 * Cada compute(c, p) recibe el contexto actual y el del período anterior de igual duración.
 */
(function (root) {
  'use strict';
  const C = root.SBCalc;

  // ---------- formato igual al módulo (sb_pe_number): miles con punto y decimales con coma ----------
  const nf = (v, d) => { const s = Math.abs(v).toFixed(d).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (v < 0 ? '−' : '') + s.join(','); };
  const F = {
    money: v => v == null ? 'Sin medición' : 'S/ ' + nf(v, 2),
    money0: v => v == null ? 'Sin medición' : 'S/ ' + nf(v, 0),
    pct: (v, d = 1) => v == null ? 'Sin medición' : nf(v, d) + ' %',
    n: (v, d = 0) => v == null ? 'Sin medición' : nf(v, d),
    date: d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—',
    sede: id => { if (+id === 0) return 'Tienda web (operación)'; const s = C.table('sedes').find(x => x.sede_id === +id); return s ? s.sede.replace(/^Sede simulada /, '') : 'Sin sede asignada'; },
    prod: id => { const p = C.table('productos').find(x => x.fk_product === +id); return p ? p.producto : '#' + id; },
    mes: m => ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+m.slice(5, 7) - 1] + ' de ' + m.slice(0, 4),
    canal: k => ({ TIENDA: 'Tienda', RECOJO: 'Recojo', DELIVERY: 'Delivery', WEB: 'Web' })[k] || k,
    // Textos legibles para códigos guardados en la base (nunca se muestran los códigos en pantalla).
    causa: k => ({ DEMORA: 'Demora', PRODUCTO: 'Producto', ATENCION: 'Atención', PAGO_WEB: 'Pago web' })[k] || cap(k),
    servicio: k => ({ CONEXION: 'Conexión', PAGOS: 'Pagos', PEDIDOS: 'Pedidos' })[k] || cap(k),
    estadoStock: k => ({ SIN_STOCK: 'Sin stock', BAJO_MINIMO: 'Bajo mínimo', NORMAL: 'Normal' })[k] || cap(k),
    alerta: k => ({ STOCK: 'Stock', RECLAMOS: 'Reclamos', TI: 'Sistemas (TI)' })[k] || cap(k),
    severidad: k => ({ ALTA: 'Alta', MEDIA: 'Media', BAJA: 'Baja' })[k] || cap(k),
    nivel: k => ({ ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo', SIN_HISTORIAL: 'Sin historial', URGENTE: 'Urgente (< 7 días)', PRONTO: 'Pronto (7–14 días)', CUBIERTO: 'Cubierto (≥ 14 días)', SIN_CONSUMO: 'Sin consumo' })[k] || cap(k),
    local: code => { if (!code) return 'Sin local'; const l = C.table('locales').find(x => x.code === code); return l ? l.label : code; },
    segmento: k => ({ CALIENTE: 'Caliente', TIBIO: 'Tibio', FRIO: 'Frío', UNA_COMPRA: 'Una sola compra', CLIENTE: 'Cliente' })[k] || cap(k),
    cliente: id => { const r = C.table('clientes').find(x => x.cliente_id === +id); return r ? r.codigo + ' · ' + r.nombre : 'Cliente #' + id; },
    dt: v => v ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) + (v.length > 10 ? ' ' + v.slice(11, 16) : '') : '—',
    semana: k => { // '2026-39' (semana ISO) → 'Sem. 21/09'
      const y = +k.slice(0, 4), w = +k.slice(5), j4 = new Date(Date.UTC(y, 0, 4)), lun = new Date(j4 - ((j4.getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5);
      return 'Sem. ' + String(lun.getUTCDate()).padStart(2, '0') + '/' + String(lun.getUTCMonth() + 1).padStart(2, '0'); },
    horas: h => h == null ? 'Sin medición' : (h < 48 ? nf(h, 1) + ' h' : nf(h / 24, 1) + ' días')
  };
  function cap(k) { k = String(k == null ? '' : k).replace(/_/g, ' ').toLowerCase(); return k.charAt(0).toUpperCase() + k.slice(1); }
  // Cantidad con concordancia: N(1, 'sede', 'sedes') → «1 sede»; N(3, …) → «3 sedes».
  const pl = (n, s1, sN) => (Math.abs(+n) === 1 ? s1 : sN);
  const N = (n, s1, sN) => F.n(n) + ' ' + pl(n, s1, sN);
  const top = (arr, key, dir = -1) => [...arr].filter(r => r[key] != null).sort((a, b) => dir * (a[key] - b[key]))[0];

  // Metas propuestas para el semáforo: SUPUESTOS para que el grupo los apruebe o cambie (no vienen de Starbucks).
  const METAS = {
    puntualidad: { meta: 90, alerta: 80, texto: 'Meta propuesta ≥ 90 % (alerta < 80 %)' },
    otif: { meta: 90, alerta: 75, texto: 'Meta propuesta ≥ 90 % (alerta < 75 %)' },
    csat: { meta: 85, alerta: 75, texto: 'Meta propuesta ≥ 85 % (alerta < 75 %)' },
    disponibilidad: { meta: 99.95, alerta: 99.5, texto: 'Meta ≥ 99,95 %, la misma regla de alertas del módulo (alerta < 99,5 %)' }
  };
  function estado(v, m) {
    if (v == null) return { cls: 'none', txt: 'Sin medición' };
    const g = METAS[m]; return v >= g.meta ? { cls: 'good', txt: 'En meta' } : (v >= g.alerta ? { cls: 'warn', txt: 'Bajo meta' } : { cls: 'bad', txt: 'Crítico' });
  }
  function delta(a, b, fmt, invert, pp) { // a = actual, b = anterior; pp = umbral en puntos porcentuales (indicadores en %)
    if (a == null || b == null) return { cls: 'flat', txt: 'Sin período anterior comparable' };
    if (pp) {
      const dp = a - b;
      if (Math.abs(dp) < pp) return { cls: 'flat', txt: '≈ igual que el período anterior (' + fmt(b) + ')' };
      const good = invert ? dp < 0 : dp > 0;
      return { cls: good ? 'up' : 'down', txt: (dp > 0 ? '▲ ' : '▼ ') + nf(Math.abs(dp), pp < .1 ? 3 : 1) + ' puntos vs. período anterior (' + fmt(b) + ')' };
    }
    if (!b) return a ? { cls: invert ? 'down' : 'up', txt: 'El período anterior fue 0' } : { cls: 'flat', txt: 'Igual que el período anterior (0)' };
    const d = 100 * (a - b) / Math.abs(b);
    if (Math.abs(d) < 0.5) return { cls: 'flat', txt: '≈ igual que el período anterior (' + fmt(b) + ')' };
    const up = d > 0, good = invert ? !up : up;
    return { cls: good ? 'up' : 'down', txt: (up ? '▲ ' : '▼ ') + nf(Math.abs(d), 1) + ' % vs. período anterior (' + fmt(b) + ')' };
  }

  // Decisiones sugeridas: textos de lib/reports.php (sin cambios), más los de Pareto/ABC y los propuestos.
  const DECISION = {
    '3.7.1.1': 'Confirmar el conteo y solicitar reposición o un traslado autorizado.',
    '3.7.1.2': 'Aplicar primero el lote apto más antiguo y retirar el vencido.',
    '3.7.1.3': 'Priorizar el insumo afectado y actualizar la oferta del canal.',
    '3.7.1.4': 'Comparar el modelo con una previsión sencilla antes de modificar pedidos.',
    '3.7.1.5': 'Revisar incumplimientos repetidos y preparar alternativas aprobadas.',
    '3.7.1.6': 'Reclamar entregas atrasadas antes de emitir un pedido duplicado.',
    '3.7.2.1': 'Comparar transacciones y capacidad antes de activar una promoción.',
    '3.7.2.2': 'Revisar promociones de alta venta y bajo margen.',
    '3.7.2.3': 'Ajustar promociones o condiciones del canal con bajo margen.',
    '3.7.2.4': 'Contrastar ticket, frecuencia y margen antes de ofrecer complementos.',
    '3.7.3.1': 'Ajustar secuencia de pedidos y revisar tramos de retraso.',
    '3.7.3.2': 'Redistribuir apoyo entre estaciones o ajustar la promesa de entrega.',
    '3.7.4.1': 'Comparar visitas antes y después de campañas.',
    '3.7.4.2': 'Probar una acción acotada y comprobar su efecto.',
    '3.7.4.3': 'Examinar canales con menor valoración junto a tiempos y reclamos.',
    '3.7.4.4': 'Asignar casos abiertos y escalar causas repetidas.',
    '3.7.5.1': 'Ajustar descansos o apoyo durante la hora más demandada.',
    '3.7.5.2': 'Activar contingencia y comunicar los canales afectados.',
    '3.7.6.1': 'Comparar tendencias antes de asignar una revisión.',
    '3.7.6.2': 'Priorizar quiebres, incidentes digitales y reclamos acumulados.',
    '3.7.6.3': 'Validar supuestos antes de decidir cambios comerciales.',
    '21': 'Revisar en qué paso se pierden los pedidos web (cancelación, rechazo del pago) antes de invertir en más tráfico.',
    '22': 'Regularizar primero los pagos aprobados sin pedido ni factura más antiguos; nunca volver a cobrar al cliente.',
    '23': 'Atender las incidencias abiertas por antigüedad y corregir la causa del tipo más frecuente.',
    '24': 'Contactar primero a los calientes que aceptaron promociones (recordatorio o ayuda con el pago) y medir cuántos compran; invertir en los orígenes que más convierten.',
    PARETO: 'Asegurar disponibilidad y seguimiento de los productos que concentran el 80 % de las unidades.',
    ABC: 'Control frecuente para A, revisión periódica para B y control simplificado para C.'
  };

  const sedesIds = () => C.table('sedes').map(s => s.sede_id);
  const mesDe = c => c.to.slice(0, 7);
  const largo = c => c.days > 92; // en períodos largos se agrupa por mes
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const etMes = m => MES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const noAplica = c => ({ valor: 'No aplica', estado: { cls: 'none', txt: 'Otro canal' }, vemos: `Este reporte es del canal web; el filtro de canal está en «${F.canal(c.canal)}».`, deducimos: 'Elija «Todos» o «Web» en Canal.' });
  const sinReal = c => c.web === 'real' && c.branch ? ' La operación real no tiene sede simulada: elija «Todas las sedes» para verla.' : '';

  // ---------- reportes ----------
  const R = {};
  const def = (id, o) => { R[id] = Object.assign({ id, decision: DECISION[id] }, o); };

  def('3.7.6.1', { titulo: 'Resumen de KPI por sede', vista: 'sbpe_r_3761_resumen_kpi', compute(c) {
    const v = C.ventas(c), st = C.stock(c), sat = C.satisfaccion(c), dis = C.disponibilidad(c);
    const abiertos = C.alertas(c).filter(a => a.tipo === 'RECLAMOS');
    const rows = v.porSede.map(s => {
      const id = +s.clave, cs = sat.porSede.find(x => x.sede_id === id), d = dis.porSedeServicio.filter(x => +x.clave.split('|')[0] === id);
      const obs = d.reduce((a, x) => a + x.segundos_observados, 0), ok = d.reduce((a, x) => a + x.segundos_disponibles, 0);
      return { sede: F.sede(id), transacciones: s.transacciones, venta: s.venta_neta_ht, contrib: s.contribucion_ht, contrib_pct: s.contribucion_pct, ticket: s.ticket_neto_ht, punt: s.puntualidad_pct,
        sin_stock: st.filter(x => x.sede_id === id && x.stock_actual <= 0).length, reclamos: (abiertos.find(a => a.sede_id === id) || {}).valor || 0, csat: cs ? cs.csat_pct : null, disp: C.ratio(ok, obs) };
    }).sort((a, b) => b.venta - a.venta);
    const best = top(rows, 'contrib_pct'), worst = top(rows, 'contrib_pct', 1);
    return { valor: F.money(v.venta_neta_ht), vemos: `${N(rows.length, 'sede', 'sedes')} con ${N(v.transacciones, 'venta', 'ventas')} y ${F.money(v.venta_neta_ht)} de venta neta sin IGV.`,
      deducimos: rows.length > 1 ? `${best.sede} retiene más de cada sol vendido (${F.pct(best.contrib_pct)} de contribución) y ${worst.sede} menos (${F.pct(worst.contrib_pct)}). Una sede que vende mucho no es necesariamente la que más aporta.` : 'Con una sola sede seleccionada no hay comparación entre sedes.',
      chart: { type: 'hbar', labels: rows.map(r => r.sede), series: [{ label: 'Venta neta (S/)', data: rows.map(r => r.venta) }], fmt: 'money' },
      tabla: { cols: [['sede', 'Sede'], ['transacciones', 'Ventas', 'n'], ['venta', 'Venta neta', 'money'], ['contrib', 'Contribución', 'money'], ['contrib_pct', 'Contrib. %', 'pct'], ['ticket', 'Ticket', 'money'], ['punt', 'Puntualidad', 'pct'], ['sin_stock', 'Sin stock', 'n'], ['reclamos', 'Reclamos abiertos', 'n'], ['csat', 'CSAT', 'pct'], ['disp', 'Disponibilidad', 'pct3']], rows } };
  } });

  def('3.7.2.1', { titulo: 'Ventas durante la jornada', vista: 'sbpe_r_3721_ventas', compute(c) {
    const v = C.ventas(c), rows = v.porHora.map(h => ({ hora: String(h.clave).padStart(2, '0') + ':00', transacciones: h.transacciones, venta: h.venta_neta_ht, pct: C.ratio(h.venta_neta_ht, v.venta_neta_ht) })).sort((a, b) => a.hora < b.hora ? -1 : 1);
    const pico = top(rows, 'venta');
    return { valor: F.n(v.transacciones) + ' ventas', vemos: rows.length ? `Las ventas se registran en ${rows.length} horas del día: ${rows.map(r => r.hora).join(', ')}. La de mayor venta es ${pico.hora} con ${F.pct(pico.pct)} del total.` : 'Sin ventas en el período.',
      deducimos: rows.length ? (rows.length <= 3 ? 'Toda la demanda se concentra en pocos picos. Es ahí donde conviene reforzar personal y stock listo; una promoción fuera de esos picos aprovecharía capacidad ociosa. (En la muestra sintética los horarios son fijos.)' : `El pico de ${pico.hora} marca cuándo reforzar atención.`) : '—',
      chart: { type: 'bar', labels: rows.map(r => r.hora), series: [{ label: 'Venta neta (S/)', data: rows.map(r => r.venta) }], fmt: 'money' },
      tabla: { cols: [['hora', 'Hora'], ['transacciones', 'Ventas', 'n'], ['venta', 'Venta neta', 'money'], ['pct', '% del día', 'pct']], rows } };
  } });

  def('3.7.2.2', { titulo: 'Margen de contribución por categoría', vista: 'sbpe_r_3722_margen_categoria', compute(c) {
    const rows = C.categorias(c); if (!rows.length) return { valor: 'Sin ventas', vemos: 'Sin ventas en el período.', deducimos: '—' };
    const vende = rows[0], margen = top(rows, 'contribucion_pct'), bajo = top(rows, 'contribucion_pct', 1);
    return { valor: F.pct(C.ratio(rows.reduce((a, r) => a + r.contribucion_ht, 0), rows.reduce((a, r) => a + r.venta_neta_ht, 0))),
      vemos: `${vende.categoria} es la categoría que más vende (${F.money(vende.venta_neta_ht)}). ${margen.categoria} deja el mayor margen: ${F.pct(margen.contribucion_pct)} de cada venta.`,
      deducimos: vende.categoria !== margen.categoria ? `Lo que más se vende (${vende.categoria}) no es lo más rentable: deja ${F.pct(vende.contribucion_pct)} frente a ${F.pct(margen.contribucion_pct)} de ${margen.categoria}. Impulsar ${margen.categoria} mejora la contribución sin vender más unidades.` : `${vende.categoria} vende más y además deja el mayor margen; ${bajo.categoria} es la categoría a revisar (${F.pct(bajo.contribucion_pct)}).`,
      chart: { type: 'bar', labels: rows.map(r => r.categoria), series: [{ label: 'Contribución (S/)', data: rows.map(r => r.contribucion_ht) }], fmt: 'money' },
      tabla: { cols: [['categoria', 'Categoría'], ['unidades', 'Unidades', 'n'], ['venta_neta_ht', 'Venta neta', 'money'], ['costo_producto_ht', 'Costo producto', 'money'], ['costos_canal_asignados_ht', 'Costo canal asignado', 'money'], ['contribucion_ht', 'Contribución', 'money'], ['contribucion_pct', 'Contrib. %', 'pct']], rows } };
  } });

  def('3.7.2.3', { titulo: 'Contribución por canal', vista: 'sbpe_r_3723_contribucion_canal', compute(c) {
    const rows = C.ventas(c).porCanal.map(g => ({ canal: F.canal(g.clave), clave: g.clave, transacciones: g.transacciones, venta: g.venta_neta_ht, costo: g.costo_producto_ht, canal_c: g.costo_canal_ht, contrib: g.contribucion_ht, pct: g.contribucion_pct }));
    if (!rows.length) return { valor: 'Sin ventas', vemos: 'Sin ventas en el período.', deducimos: '—' };
    const hi = top(rows, 'pct'), lo = top(rows, 'pct', 1);
    return { valor: `${lo.canal}: ${F.pct(lo.pct)}`, vemos: `Por cada S/ 100 vendidos quedan S/ ${nf(hi.pct, 0)} en ${hi.canal} y S/ ${nf(lo.pct, 0)} en ${lo.canal}, después de costo de producto, comisión y empaque.`,
      deducimos: hi.pct - lo.pct >= 3 ? `${lo.canal} vende pero deja menos: la diferencia (${nf(hi.pct - lo.pct, 1)} puntos) se explica por su costo de canal (${F.money(lo.canal_c)}). Antes de promocionar ${lo.canal}, revisar la comisión o un pedido mínimo.` : 'Los canales dejan una contribución parecida; ningún canal destaca por bajo margen.',
      chart: { type: 'bar', labels: rows.map(r => r.canal), series: [{ label: 'Contribución % sobre venta neta', data: rows.map(r => r.pct) }], fmt: 'pct' },
      tabla: { cols: [['canal', 'Canal'], ['transacciones', 'Ventas', 'n'], ['venta', 'Venta neta', 'money'], ['costo', 'Costo producto', 'money'], ['canal_c', 'Comisión + empaque', 'money'], ['contrib', 'Contribución', 'money'], ['pct', 'Contrib. %', 'pct']], rows } };
  } });

  def('3.7.2.4', { titulo: 'Ticket promedio', vista: 'sbpe_r_3724_ticket_promedio', compute(c, p) {
    const v = C.ventas(c), pv = C.ventas(p), rows = (largo(c) ? v.porMes : v.porSemana).map(w => ({ semana: w.clave, transacciones: w.transacciones, venta: w.venta_neta_ht, ticket: w.ticket_neto_ht })).sort((a, b) => a.semana < b.semana ? -1 : 1);
    const d = delta(v.ticket_neto_ht, pv.ticket_neto_ht, F.money);
    return { valor: F.money(v.ticket_neto_ht), vemos: `Cada venta deja en promedio ${F.money(v.ticket_neto_ht)} sin IGV (${F.money(v.ticket_con_impuesto)} con IGV). ${d.txt}.`,
      deducimos: d.cls === 'flat' ? 'El ticket se mantiene estable: el crecimiento tendría que venir de más visitas o de complementos (por ejemplo, alimento con bebida).' : (d.cls === 'up' ? 'Cada cliente gasta más que antes. Conviene confirmar que no se deba solo a precios y que el margen acompañe (ver 3.7.2.2).' : 'Cada cliente gasta menos que antes: revisar promociones con descuento y la mezcla de productos.'),
      chart: { type: 'line', labels: rows.map(r => largo(c) ? etMes(r.semana) : F.semana(r.semana)), series: [{ label: largo(c) ? 'Ticket neto por mes (S/)' : 'Ticket neto por semana (S/)', data: rows.map(r => r.ticket) }], fmt: 'money' },
      tabla: { cols: [['etiqueta', largo(c) ? 'Mes' : 'Semana (desde el lunes)'], ['transacciones', 'Ventas', 'n'], ['venta', 'Venta neta', 'money'], ['ticket', 'Ticket neto', 'money']], rows: rows.map(r => Object.assign({ etiqueta: largo(c) ? etMes(r.semana) : F.semana(r.semana) }, r)) }, nota: 'Ticket = suma de ventas ÷ transacciones; no se promedian los tickets de las sedes.' };
  } });

  def('3.7.4.1', { titulo: 'Frecuencia y recurrencia de compra', vista: 'sbpe_r_3741_recurrencia', compute(c) {
    const r = C.recurrencia(c), rows = r.porSede.map(s => ({ sede: F.sede(s.sede_id), clientes: s.clientes_identificados, recurrentes: s.clientes_recurrentes, pct: s.recurrencia_pct, compras: s.compras, cpc: s.compras_por_cliente }));
    return { valor: F.pct(r.recurrencia_pct), vemos: `${F.n(r.recurrentes)} de ${F.n(r.clientes)} clientes identificados compraron dos o más veces en el período (contados una vez aunque compren en varias sedes). Promedio: ${F.n(C.ratio(r.compras, r.clientes, 1), 1)} compras por cliente.`,
      deducimos: r.recurrencia_pct >= 90 ? 'Casi todos los clientes vuelven: la prioridad es conseguir clientes nuevos, no retener. (Una recurrencia tan alta es propia de la muestra sintética; con datos reales suele ser menor.)' : 'Hay clientes que compran una sola vez: medir si una campaña de segunda compra cambia este porcentaje.',
      chart: { type: 'bar', labels: rows.map(r => r.sede), series: [{ label: 'Compras por cliente', data: rows.map(r => r.cpc) }], fmt: 'n1' },
      tabla: { cols: [['sede', 'Sede'], ['clientes', 'Clientes', 'n'], ['recurrentes', 'Recurrentes', 'n'], ['pct', 'Recurrencia', 'pct'], ['compras', 'Compras', 'n'], ['cpc', 'Compras/cliente', 'n1']], rows } };
  } });

  def('3.7.6.2', { titulo: 'Alertas ejecutivas', vista: 'sbpe_r_3762_alertas', compute(c) {
    const a = C.alertas(c), rows = a.map(x => ({ tipo: F.alerta(x.tipo), sede: F.sede(x.sede_id), referencia: x.tipo === 'STOCK' ? F.prod(x.referencia) : (x.tipo === 'TI' ? F.servicio(x.referencia) : 'Reclamos abiertos'), severidad: F.severidad(x.severidad), valor: x.tipo === 'TI' ? F.pct(x.valor, 3) : F.n(x.valor) }));
    const by = t => a.filter(x => x.tipo === t).length;
    return { valor: N(a.length, 'alerta', 'alertas'), vemos: `${N(by('STOCK'), 'producto', 'productos')} sin stock en alguna sede, ${N(by('RECLAMOS'), 'sede', 'sedes')} con reclamos abiertos y ${N(by('TI'), 'servicio', 'servicios')} con disponibilidad bajo 99,95 %.`,
      deducimos: a.length ? 'Atender primero las de severidad alta (stock en cero y caídas de sistemas): son las que detienen la venta. Las alertas son reglas calculadas; todavía no se envían ni se asignan.' : 'No hay alertas con estas reglas en el período.',
      chart: { type: 'bar', labels: ['Stock', 'Reclamos', 'Sistemas (TI)'], series: [{ label: 'Alertas', data: [by('STOCK'), by('RECLAMOS'), by('TI')] }], fmt: 'n' },
      tabla: { cols: [['severidad', 'Severidad'], ['tipo', 'Tipo'], ['sede', 'Sede'], ['referencia', 'Referencia'], ['valor', 'Valor observado']], rows } };
  } });

  def('PARETO', { titulo: 'Pareto de productos (mes del corte)', vista: 'lib/pareto.php · llx_facturedet', compute(c) {
    const m = mesDe(c), p = C.pareto(m, c.branch), vend = p.rows.filter(r => r.unidades > 0).slice(0, 15);
    const ult = p.rows[p.vital - 1], sig = p.rows[p.vital];
    const parejo = ult && sig && sig.unidades > 0 && sig.unidades >= 0.95 * ult.unidades;
    const rows = p.rows.map((r, i) => ({ orden: i + 1, producto: r.producto, ref: r.ref, unidades: r.unidades, part: p.total ? r.participacion_pct : null, acum: p.total ? r.acumulado_pct : null, grupo: r.grupo_80 ? 'Sí' : '' }));
    return { valor: p.total ? `${p.vital} de ${p.rows.length} productos` : 'Sin ventas', vemos: p.total ? `En ${F.mes(m)} se vendieron ${F.n(p.total)} unidades. ${p.vital} productos alcanzan el 80 % de esas unidades; ${p.vendidos} productos tuvieron alguna venta y ${p.rows.length - p.vendidos} ninguna.` : `Sin ventas en ${F.mes(m)} para esta sede.`,
      deducimos: p.total ? `Pocas referencias sostienen la demanda: si faltan esos ${p.vital} productos se pierde la mayor parte de las ventas. Son los primeros a vigilar en stock.${parejo ? ` Ojo: el producto n.º ${p.vital + 1} (${sig.producto}, ${F.n(sig.unidades)} u) vende casi lo mismo que el n.º ${p.vital} (${F.n(ult.unidades)} u); el corte del 80 % no separa un grupo realmente distinto, así que conviene vigilarlos juntos.` : ''} Los ${p.rows.length - p.vendidos} sin venta son candidatos a revisar en el catálogo.` : '—',
      chart: { type: 'bar', labels: vend.map(r => r.producto.length > 22 ? r.producto.slice(0, 21) + '…' : r.producto), series: [{ label: 'Unidades vendidas', data: vend.map(r => r.unidades), colors: vend.map(r => r.grupo_80 ? '#0b6747' : '#9fc8b3') }], fmt: 'n', extra: vend.map(r => 'Acumulado: ' + F.pct(r.acumulado_pct)), legend: [['#0b6747', 'Grupo que alcanza el 80 %'], ['#9fc8b3', 'Resto con ventas']], rotate: true },
      tabla: { cols: [['orden', '#', 'n'], ['producto', 'Producto'], ['ref', 'Ref.'], ['unidades', 'Unidades', 'n'], ['part', 'Participación', 'pct'], ['acum', 'Acumulado', 'pct'], ['grupo', 'Grupo 80 %']], rows },
      nota: 'El gráfico muestra los 15 productos más vendidos; la tabla, los 62. Mes completo del corte. Alcance del módulo: todas las facturas válidas o pagadas de la entidad (cohorte + ventas operativas) y los 62 productos físicos.' };
  } });

  def('ABC', { titulo: 'Clasificación ABC del inventario (mes del corte)', vista: 'lib/abc.php · llx_facturedet + llx_product_stock', compute(c) {
    const m = mesDe(c), a = C.abc(m, c.branch, 'ventas'), g = a.groups;
    const rows = a.rows.map(r => ({ clase: r.clase, producto: r.producto, unidades: r.unidades, valor: r.valor_abc, part: r.participacion_abc, stock: r.stock_actual }));
    return { valor: `A: ${g.A.productos} productos`, vemos: a.total ? `Clase A: ${g.A.productos} productos con ${F.pct(C.ratio(g.A.valor, a.total))} de la venta neta. B: ${g.B.productos} productos (${F.pct(C.ratio(g.B.valor, a.total))}). C: ${g.C.productos} productos (${F.pct(C.ratio(g.C.valor, a.total))}).` : 'Sin valor en el mes.',
      deducimos: a.total ? `El control de inventario debe concentrarse en los ${g.A.productos} productos A: conteo frecuente y reposición prioritaria.${g.A.sin_stock ? ` Atención: ${g.A.sin_stock} producto(s) A no tiene(n) stock ahora.` : ''} Los ${g.C.productos} C admiten un control más simple.` : '—',
      chart: { type: 'bar', labels: ['A', 'B', 'C'].map(k => `Clase ${k} · ${g[k].productos} prod.`), series: [{ label: 'Venta neta (S/)', data: ['A', 'B', 'C'].map(k => g[k].valor), colors: ['#08734f', '#d89b21', '#829e90'] }], fmt: 'money' },
      tabla: { cols: [['clase', 'Clase'], ['producto', 'Producto'], ['unidades', 'Unidades', 'n'], ['valor', 'Venta neta', 'money'], ['part', 'Participación', 'pct'], ['stock', 'Stock actual', 'n']], rows },
      nota: 'Criterio: venta neta sin IGV del mes. A ≈ primer 80 %, B hasta 95 %, C el resto. El stock es el saldo actual.' };
  } });

  // ---------- Operaciones ----------
  def('3.7.1.1', { titulo: 'Productos con menor stock', vista: 'sbpe_r_3711_stock', compute(c) {
    const st = C.stock(c), rows = [...st].sort((a, b) => a.stock_actual - b.stock_actual).map(s => ({ sede: F.sede(s.sede_id), producto: F.prod(s.fk_product), stock: s.stock_actual, minimo: s.minimo, estado: F.estadoStock(s.estado), cob: s.dias_cobertura_historica }));
    const sin = st.filter(s => s.estado === 'SIN_STOCK'), bajo = st.filter(s => s.estado === 'BAJO_MINIMO');
    const peor = Object.entries(st.filter(s => s.estado !== 'NORMAL').reduce((m, s) => (m[s.sede_id] = (m[s.sede_id] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1])[0];
    const ids = c.branch ? [c.branch] : sedesIds();
    return { valor: `${sin.length} sin stock · ${bajo.length} bajo mínimo`, vemos: `De ${st.length} combinaciones producto–sede, ${sin.length} están en cero y ${bajo.length} por debajo del mínimo (saldo actual al ${F.date(c.stock_date)}).`,
      deducimos: sin.length + bajo.length ? `${peor ? F.sede(peor[0]) + ' es la sede con más productos en riesgo (' + peor[1] + '). ' : ''}${sin.length ? 'Los productos en cero ya están perdiendo ventas: ' + [...new Set(sin.map(s => F.prod(s.fk_product)))].join(', ') + '. ' : ''}Ver «Anticipar» para la fecha estimada en que se agota cada uno.` : 'Todo el stock está sobre el mínimo.',
      chart: { type: 'stack', labels: ids.map(F.sede), series: [['SIN_STOCK', 'Sin stock', '#d03b3b'], ['BAJO_MINIMO', 'Bajo mínimo', '#fab219'], ['NORMAL', 'Normal', '#0ca30c']].map(([k, l, col]) => ({ label: l, color: col, data: ids.map(id => st.filter(s => s.sede_id === id && s.estado === k).length) })), fmt: 'n' },
      tabla: { cols: [['sede', 'Sede'], ['producto', 'Producto'], ['stock', 'Stock', 'n'], ['minimo', 'Mínimo', 'n'], ['estado', 'Estado'], ['cob', 'Días de cobertura (histórica)', 'n1']], rows } };
  } });

  def('3.7.1.2', { titulo: 'Productos próximos a vencer y merma', vista: 'sbpe_r_3712_vencimiento_merma', compute(c) {
    const m = C.mermas(c), byP = {};
    for (const x of m.mermas) byP[x.fk_product] = (byP[x.fk_product] || 0) + x.valor_ht;
    const prods = Object.entries(byP).sort((a, b) => b[1] - a[1]);
    const rows = m.mermas.map(x => ({ tipo: 'Merma registrada', fecha: F.date(x.fecha), sede: F.sede(x.sede_id), producto: F.prod(x.fk_product), cantidad: x.cantidad, valor: x.valor_ht }))
      .concat(m.lotes.map(x => ({ tipo: 'Lote por vencer', fecha: F.date(x.vence), sede: F.sede(x.sede_id), producto: F.prod(x.fk_product), cantidad: x.cantidad, valor: x.valor_ht })));
    return { valor: F.money(m.merma_ht), vemos: `Merma registrada en el período: ${F.n(m.merma_unidades)} unidades por ${F.money(m.merma_ht)} a costo. Lotes que vencen en los 3 días posteriores al corte: ${m.lotes.length} (${F.money(m.lotes_ht)}).`,
      deducimos: prods.length ? `${F.prod(prods[0][0])} concentra la mayor pérdida (${F.money(prods[0][1])}). ${m.lotes.length ? 'Usar primero esos lotes próximos a vencer evita que se conviertan en la merma de la próxima semana.' : ''}` : (m.lotes.length ? 'No hubo merma registrada, pero hay lotes por vencer: priorizarlos en la venta.' : 'Sin merma ni lotes por vencer en el período.'),
      chart: { type: 'hbar', labels: prods.map(p => F.prod(p[0])), series: [{ label: 'Merma a costo (S/)', data: prods.map(p => p[1]) }], fmt: 'money' },
      tabla: { cols: [['tipo', 'Tipo'], ['fecha', 'Fecha'], ['sede', 'Sede'], ['producto', 'Producto'], ['cantidad', 'Cantidad', 'n'], ['valor', 'Valor (S/)', 'money']], rows } };
  } });

  def('3.7.1.3', { titulo: 'Quiebres de stock', vista: 'sbpe_r_3713_quiebres', compute(c) {
    const q = C.quiebres(c), rows = q.incidentes.map(x => ({ sede: F.sede(x.sede_id), producto: F.prod(x.fk_product), inicio: F.dt(x.inicio), fin: x.fin ? F.dt(x.fin) : 'Abierto', horas: x.horas }));
    return { valor: N(q.incidentes.length, 'incidente', 'incidentes'), vemos: `${N(q.incidentes.length, 'quiebre registrado', 'quiebres registrados')} en el período, ${F.n(q.horas, 1)} horas sin producto; ${q.sin_stock} ${pl(q.sin_stock, 'combinación sigue', 'combinaciones siguen')} en cero al corte.`,
      deducimos: q.incidentes.length ? 'Cada hora en quiebre es venta perdida del producto y, a veces, del pedido completo. Si se repite el mismo producto, revisar el punto de reposición.' : 'Sin quiebres registrados en el período.',
      chart: { type: 'hbar', labels: rows.map(r => r.sede + ' · ' + r.producto), series: [{ label: 'Horas en quiebre', data: rows.map(r => r.horas) }], fmt: 'n1' },
      tabla: { cols: [['sede', 'Sede'], ['producto', 'Producto'], ['inicio', 'Inicio'], ['fin', 'Fin'], ['horas', 'Horas en el período', 'n1']], rows } };
  } });

  def('3.7.1.5', { titulo: 'Cumplimiento OTIF de proveedores', vista: 'sbpe_r_3715_proveedores', meta: 'otif', compute(c) {
    const k = C.compras(c), rows = k.proveedores.map(p => ({ proveedor: p.proveedor, exigibles: p.ordenes_exigibles, otif: p.ordenes_otif, pct: p.otif_pct })).sort((a, b) => a.pct - b.pct);
    const peor = rows[0];
    return { valor: F.pct(k.otif_pct), estado: estado(k.otif_pct, 'otif'), vemos: `De ${N(k.exigibles, 'orden que debía', 'órdenes que debían')} llegar en el período, ${k.otif} ${pl(k.otif, 'llegó completa', 'llegaron completas')} y a tiempo (OTIF ${F.pct(k.otif_pct)}).`,
      deducimos: peor ? `${peor.proveedor} es el menos confiable (${F.pct(peor.pct)}). Con este nivel conviene pedir con más anticipación o tener un proveedor alterno; los quiebres de stock pueden empezar aquí.` : 'Sin órdenes exigibles en el período.',
      chart: { type: 'bar', labels: rows.map(r => r.proveedor), series: [{ label: 'OTIF %', data: rows.map(r => r.pct) }], fmt: 'pct', metaLine: METAS.otif.meta },
      tabla: { cols: [['proveedor', 'Proveedor'], ['exigibles', 'Órdenes exigibles', 'n'], ['otif', 'Completas y a tiempo', 'n'], ['pct', 'OTIF', 'pct']], rows }, nota: 'OTIF = órdenes completas recibidas a tiempo ÷ órdenes exigibles (fecha prometida dentro del período).' };
  } });

  def('3.7.1.6', { titulo: 'Órdenes de compra pendientes', vista: 'sbpe_r_3716_oc_pendientes', compute(c) {
    const k = C.compras(c), rows = k.pendientes.map(p => ({ oc: p.oc, proveedor: p.proveedor, sede: F.sede(p.sede_id), producto: F.prod(p.fk_product), prometida: F.date(p.prometida_en), pendiente: p.pendiente, atraso: p.dias_atraso })).sort((a, b) => b.atraso - a.atraso);
    const max = rows[0];
    return { valor: `${k.ordenes_pendientes} órdenes`, vemos: `${k.ordenes_pendientes} órdenes tienen ${F.n(k.unidades_pendientes)} unidades por recibir al corte; ${k.lineas_atrasadas} líneas ya pasaron su fecha prometida.`,
      deducimos: max ? (max.atraso > 0 ? `La más atrasada es ${max.oc} (${max.proveedor}, ${max.atraso} días). Reclamarla antes de emitir otra orden evita pedir dos veces lo mismo.` : 'Las órdenes pendientes aún están dentro de plazo.') : 'No hay órdenes pendientes.',
      chart: { type: 'bar', labels: (c.branch ? [c.branch] : sedesIds()).map(F.sede), series: [{ label: 'Unidades pendientes', data: (c.branch ? [c.branch] : sedesIds()).map(id => k.pendientes.filter(p => p.sede_id === id).reduce((a, p) => a + p.pendiente, 0)) }], fmt: 'n' },
      tabla: { cols: [['oc', 'Orden'], ['proveedor', 'Proveedor'], ['sede', 'Sede'], ['producto', 'Producto'], ['prometida', 'Prometida'], ['pendiente', 'Pendiente', 'n'], ['atraso', 'Días de atraso', 'n']], rows } };
  } });

  def('3.7.3.1', { titulo: 'Pedidos entregados a tiempo', vista: 'sbpe_r_3731_entregas', meta: 'puntualidad', compute(c) {
    const v = C.ventas(c), rows = v.porCanal.map(g => ({ canal: F.canal(g.clave), pedidos: g.transacciones, evaluables: g.evaluables, a_tiempo: g.a_tiempo, pct: g.puntualidad_pct, min: g.minutos }));
    const lo = top(rows, 'pct', 1), hi = top(rows, 'pct');
    return { valor: F.pct(v.puntualidad_pct), estado: estado(v.puntualidad_pct, 'puntualidad'), vemos: `${F.n(v.a_tiempo)} de ${F.n(v.evaluables)} pedidos evaluables se entregaron a tiempo (${F.pct(v.puntualidad_pct)}).`,
      deducimos: lo ? (hi.pct - lo.pct < 2 ? `Todos los canales tienen una puntualidad parecida (≈ ${F.pct(lo.pct)}): el retraso no depende del canal sino del proceso de preparación. Revisar la promesa de tiempo (${F.n(lo.min, 0)} min promedio de entrega).` : `${lo.canal} es el canal con más retrasos (${F.pct(lo.pct)}); empezar la mejora por ahí.`) : '—',
      chart: { type: 'bar', labels: rows.map(r => r.canal), series: [{ label: 'Puntualidad %', data: rows.map(r => r.pct) }], fmt: 'pct', metaLine: METAS.puntualidad.meta },
      tabla: { cols: [['canal', 'Canal'], ['pedidos', 'Pedidos', 'n'], ['evaluables', 'Evaluables', 'n'], ['a_tiempo', 'A tiempo', 'n'], ['pct', 'Puntualidad', 'pct'], ['min', 'Minutos de entrega', 'n1']], rows }, nota: 'Evaluable: pedido entregado o cuyo plazo venció antes del corte. Un pedido pendiente vencido cuenta como incumplido.' };
  } });

  def('3.7.3.2', { titulo: 'Eficiencia operativa de la tienda', vista: 'sbpe_r_3732_capacidad', compute(c) {
    const k = C.capacidad(c), rows = k.porHora.map(h => ({ hora: String(h.hora).padStart(2, '0') + ':00', pedidos: h.pedidos, capacidad: h.capacidad_pedidos, pct: h.utilizacion_pct }));
    if (!k.franjas) return { valor: 'Sin medición', vemos: 'No hay franjas de capacidad registradas en este período.', deducimos: '—' };
    const pico = top(rows, 'pct');
    return { valor: F.pct(k.utilizacion_pct), vemos: `Se atendieron ${F.n(k.pedidos)} pedidos frente a una capacidad registrada de ${F.n(k.capacidad_pedidos)} (${F.pct(k.utilizacion_pct)}). La hora más cargada es ${pico.hora} con ${F.pct(pico.pct)}.`,
      deducimos: k.utilizacion_pct < 30 ? 'La tienda trabaja muy por debajo de su capacidad registrada. O sobra personal en muchas horas, o el dato de capacidad está sobrestimado: hay que validar ese supuesto antes de usar este indicador para decidir turnos.' : 'Revisar las horas sobre 85 %: ahí se arriesga la puntualidad.',
      chart: { type: 'bar', labels: rows.map(r => r.hora), series: [{ label: 'Utilización %', data: rows.map(r => r.pct) }], fmt: 'pct', noMax: true },
      tabla: { cols: [['hora', 'Hora'], ['pedidos', 'Pedidos', 'n'], ['capacidad', 'Capacidad', 'n'], ['pct', 'Utilización', 'pct']], rows } };
  } });

  def('3.7.4.3', { titulo: 'Satisfacción del cliente (CSAT)', vista: 'sbpe_r_3743_satisfaccion', meta: 'csat', compute(c) {
    const s = C.satisfaccion(c), rows = s.porSede.map(x => ({ sede: F.sede(x.sede_id), respuestas: x.respuestas, satisfechos: x.satisfechos, nota: x.nota_media, pct: x.csat_pct })).sort((a, b) => a.pct - b.pct);
    const lo = rows[0], hi = rows[rows.length - 1];
    return { valor: F.pct(s.csat_pct), estado: estado(s.csat_pct, 'csat'), vemos: `${F.n(s.satisfechos)} de ${N(s.respuestas, 'respuesta', 'respuestas')} ${pl(s.satisfechos, 'dio', 'dieron')} nota 4 o 5 (CSAT ${F.pct(s.csat_pct)}, nota media ${F.n(s.nota_media, 2)}).`,
      deducimos: rows.length > 1 ? `${lo.sede} tiene la menor satisfacción (${F.pct(lo.pct)}) y ${hi.sede} la mayor (${F.pct(hi.pct)}). Con ${lo.respuestas} respuestas por sede la muestra es pequeña: una diferencia de una o dos notas cambia mucho el porcentaje.` : 'Comparar con las otras sedes para saber si es un problema local.',
      chart: { type: 'bar', labels: rows.map(r => r.sede), series: [{ label: 'CSAT %', data: rows.map(r => r.pct) }], fmt: 'pct', metaLine: METAS.csat.meta },
      tabla: { cols: [['sede', 'Sede'], ['respuestas', 'Respuestas', 'n'], ['satisfechos', 'Nota 4–5', 'n'], ['nota', 'Nota media', 'n2'], ['pct', 'CSAT', 'pct']], rows } };
  } });

  def('3.7.4.4', { titulo: 'Reclamos y tiempo de resolución', vista: 'sbpe_r_3744_reclamos', compute(c) {
    const r = C.reclamos(c), rows = r.porCausa.map(x => ({ causa: F.causa(x.causa), reclamos: x.reclamos, abiertos: x.abiertos }));
    return { valor: N(r.reclamos, 'reclamo', 'reclamos'), vemos: `${N(r.reclamos, 'reclamo abierto', 'reclamos abiertos')} en el período: ${N(r.cerrados, 'cerrado', 'cerrados')} (en ${F.n(r.horas_resolucion_media, 1)} h promedio) y ${r.abiertos_cohorte} ${pl(r.abiertos_cohorte, 'sigue abierto', 'siguen abiertos')}. En total hay ${N(r.abiertos_al_corte, 'abierto', 'abiertos')} al corte.`,
      deducimos: rows.length ? (rows.length > 1 && rows[0].reclamos === rows[rows.length - 1].reclamos ? 'Las causas se reparten por igual (demora, producto y atención): no hay una sola causa que corregir. La prioridad es cerrar los abiertos más antiguos.' : `«${rows[0].causa}» es la causa más frecuente: atacarla primero reduce más reclamos.`) : 'Sin reclamos en el período.',
      chart: { type: 'bar', labels: rows.map(x => x.causa), series: [{ label: 'Reclamos', data: rows.map(x => x.reclamos) }], fmt: 'n' },
      tabla: { cols: [['causa', 'Causa'], ['reclamos', 'Reclamos', 'n'], ['abiertos', 'Abiertos', 'n']], rows } };
  } });

  def('3.7.5.1', { titulo: 'Dotación y carga de trabajo', vista: 'sbpe_r_3751_dotacion', compute(c) {
    const k = C.capacidad(c), rows = k.porSede.map(s => ({ sede: F.sede(s.sede_id), pedidos: s.pedidos, horas: s.horas_persona, carga: s.pedidos_por_hora_persona }));
    if (!k.franjas) return { valor: 'Sin medición', vemos: 'Sin franjas de dotación en este período.', deducimos: '—' };
    return { valor: F.n(k.pedidos_por_hora_persona, 2) + ' ped./h-persona', vemos: `${F.n(k.pedidos)} pedidos en ${F.n(k.horas_persona, 0)} horas-persona registradas: ${F.n(k.pedidos_por_hora_persona, 2)} pedidos por hora-persona.`,
      deducimos: (() => { const h = C.capacidad(c).porHora, pico = top(h, 'pedidos'), valle = top(h, 'pedidos', 1);
        return `La carga es baja en todas las sedes (${F.n(k.pedidos_por_hora_persona, 2)} pedidos por hora-persona). La hora con más pedidos es ${String(pico.hora).padStart(2, '0')}:00 y la de menos ${String(valle.hora).padStart(2, '0')}:00, pero la dotación registrada casi no cambia entre horas: mover personal de las horas valle a las pico daría la misma atención con menos horas-persona (decisión a validar con datos reales).`; })(),
      chart: { type: 'bar', labels: rows.map(r => r.sede), series: [{ label: 'Pedidos por hora-persona', data: rows.map(r => r.carga) }], fmt: 'n2' },
      tabla: { cols: [['sede', 'Sede'], ['pedidos', 'Pedidos', 'n'], ['horas', 'Horas-persona', 'n1'], ['carga', 'Pedidos/h-persona', 'n2']], rows } };
  } });

  // ---------- Sistemas y soporte TI ----------
  def('3.7.5.2', { titulo: 'Disponibilidad de sistemas críticos', vista: 'sbpe_r_3752_disponibilidad', meta: 'disponibilidad', compute(c) {
    const d = C.disponibilidad(c), rows = d.porServicio.map(s => ({ servicio: F.servicio(s.clave), horas: s.segundos_observados / 3600, pct: s.disponibilidad_pct, caida: s.minutos_caida })).sort((a, b) => a.pct - b.pct);
    if (d.disponibilidad_pct == null) return { valor: 'Sin medición', estado: estado(null), vemos: 'No hay monitoreo en este período. No se supone 100 %.', deducimos: '—' };
    return { valor: F.pct(d.disponibilidad_pct, 3), estado: estado(d.disponibilidad_pct, 'disponibilidad'), vemos: `Los servicios estuvieron disponibles ${F.pct(d.disponibilidad_pct, 3)} del tiempo observado: ${F.n(d.minutos_caida, 0)} minutos de caída en ${d.caidas} eventos.`,
      deducimos: `${rows[0].servicio} es el servicio con más caída (${F.n(rows[0].caida, 0)} min). Bajo la meta de 99,95 % cada sede pierde ventas mientras el sistema no responde: preparar contingencia (cobro manual, pedidos en papel) y revisar la causa del servicio más inestable. El monitoreo es académico sintético, no medición real.`,
      chart: { type: 'bar', labels: d.caidaDia.map(x => d.agrupado === 'mes' ? etMes(x.fecha) : F.date(x.fecha).slice(0, 5)), series: [{ label: 'Minutos de caída', data: d.caidaDia.map(x => x.minutos) }], fmt: 'n', titulo: d.agrupado === 'mes' ? 'Minutos de caída por mes' : 'Minutos de caída por día' },
      tabla: { cols: [['servicio', 'Servicio'], ['horas', 'Horas observadas', 'n'], ['pct', 'Disponibilidad', 'pct3'], ['caida', 'Minutos de caída', 'n']], rows } };
  } });

  // ---------- Integración web (21, 22, 23) ----------
  const ESTADOS_WEB = [['Pagado', '#0b6747'], ['Pendiente', '#fab219'], ['Cancelado o expirado', '#9aa59f'], ['Rechazado', '#d03b3b']];
  const w0 = c => { const r = C.web(c).rango_real; return r ? F.date(r[0]) + ' al ' + F.date(r[1]) : 'registro'; };
  const fuenteWeb = c => c.web === 'real' ? 'operación real de la tienda (llx_demomercadopago_sale + llx_demomp_web_cart). Sus pedidos reales (del ${w0(c)}) se muestran todos con su estado actual, sin filtro de fechas ni de sede: solo se conoce su estado de hoy' : 'simulación académica (sbpe_web_pedido)';
  def('21', { titulo: 'Pedidos y cobros de la tienda web', vista: 'sbpe_web_pedido, sbpe_web_intento · o llx_demomercadopago_sale en «Operación real»', compute(c, p) {
    const w = C.web(c); if (!w.aplica) return noAplica(c);
    if (!w.total && !w.cobros) return { valor: 'Sin pedidos', vemos: 'No hay pedidos web en el período.' + sinReal(c), deducimos: '—' };
    const pw = C.web(p), d = delta(w.conversion_pct, pw.aplica ? pw.conversion_pct : null, x => F.pct(x), false, .5);
    const perdidos = w.cancelados + w.rechazados;
    const rows = w.serie.map(x => ({ periodo: largo(c) ? etMes(x.periodo) : F.semana(x.periodo), creados: x.creados, pag: x.Pagado || 0, pen: x.Pendiente || 0, can: x['Cancelado o expirado'] || 0, rec: x.Rechazado || 0, conv: x.conversion_pct }));
    return { valor: `${N(w.pagados, 'pagado', 'pagados')} · ${F.pct(w.conversion_pct)}`, estado: w.conversion_pct >= 85 ? { cls: 'good', txt: 'Conversión alta' } : (w.conversion_pct >= 70 ? { cls: 'warn', txt: 'Revisar' } : { cls: 'bad', txt: 'Baja conversión' }),
      vemos: `Se ${pl(w.total, 'creó', 'crearon')} ${N(w.total, 'pedido web', 'pedidos web')}: ${N(w.pagados, 'pagado', 'pagados')} (conversión ${F.pct(w.conversion_pct)}), ${N(w.pendientes, 'pendiente', 'pendientes')} al corte, ${N(w.cancelados, 'cancelado o expirado', 'cancelados o expirados')} y ${N(w.rechazados, 'rechazado', 'rechazados')}. Cobros ocurridos en el período: ${F.money(w.cobrado)} con IGV en ${N(w.cobros, 'pago', 'pagos')}. ${d.cls === 'flat' ? 'La conversión es similar a la del período anterior' : 'La conversión ' + (d.cls === 'up' ? 'subió ' : 'bajó ') + d.txt.replace(/^[▲▼] /, '')}.`,
      deducimos: perdidos ? `De cada 100 pedidos web se pierden ${F.n(C.ratio(perdidos, w.total), 0)}: ${F.pct(C.ratio(w.cancelados, w.total), 0)} por abandono o cancelación y ${F.pct(C.ratio(w.rechazados, w.total), 0)} por pago rechazado. El ${F.pct(w.primer_intento_pct, 0)} de los pagados paga al primer intento; cuando hay rechazo, el cliente suele reintentar. Reducir abandonos (tiempo de reserva, pasos del checkout) rinde más que atraer más visitas.` : 'Todos los pedidos creados terminaron pagados.',
      chart: { type: 'stack', labels: rows.map(r => r.periodo), series: ESTADOS_WEB.map(([k, col], i) => ({ label: k, color: col, data: rows.map(r => [r.pag, r.pen, r.can, r.rec][i]) })), fmt: 'n', titulo: largo(c) ? 'Pedidos web por mes y estado al corte' : 'Pedidos web por semana y estado al corte' },
      tabla: { cols: [['periodo', largo(c) ? 'Mes' : 'Semana (desde el lunes)'], ['creados', 'Creados', 'n'], ['pag', 'Pagados', 'n'], ['pen', 'Pendientes', 'n'], ['can', 'Cancelados/expirados', 'n'], ['rec', 'Rechazados', 'n'], ['conv', 'Conversión', 'pct']], rows },
      nota: `Datos: ${fuenteWeb(c)}. Conversión = pedidos pagados ÷ pedidos creados en el período (pedidos únicos aunque tengan varios intentos), según su estado al corte. «Cobros del período» es otra lectura: pagos aprobados en esas fechas aunque el pedido sea anterior.` };
  } });
  def('22', { titulo: 'Trazabilidad de compras web', vista: 'sbpe_web_pedido → llx_commande, llx_facture, llx_stock_mouvement', compute(c) {
    const w = C.web(c); if (!w.aplica) return noAplica(c);
    if (!w.total && !w.pendientes_corte.length) return { valor: 'Sin pedidos', vemos: 'No hay pedidos web en el período.' + sinReal(c), deducimos: '—' };
    const pend = [...w.pendientes_corte].sort((a, b) => b.horas - a.horas), viejo = pend[0];
    const rows = pend.length ? pend.map(p => ({ ref: p.ref, sede: F.sede(p.sede_id), aprobado: F.date(p.aprobado_en.slice(0, 10)) + ' ' + p.aprobado_en.slice(11, 16), monto: p.monto_ttc, antig: F.horas(p.horas) })) : null;
    return { valor: `${N(pend.length, 'pago', 'pagos')} sin sincronizar`, estado: pend.length ? { cls: 'bad', txt: 'Pagos sin registrar' } : { cls: 'good', txt: 'Todo integrado' },
      vemos: `De ${N(w.pagados, 'pedido pagado', 'pedidos pagados')} en el período, ${F.n(w.integrados)} (${F.pct(w.integrados_pct)}) ${pl(w.integrados, 'tiene', 'tienen')} pedido y factura en Dolibarr. La sincronización tarda una mediana de ${F.n(w.sync_mediana_s, 0)} s; ${w.sync_lentas} ${pl(w.sync_lentas, 'tardó', 'tardaron')} más de 5 minutos. Al corte hay ${N(pend.length, 'pago aprobado', 'pagos aprobados')} sin sincronizar${viejo ? `, el más antiguo con ${F.horas(viejo.horas)} de espera` : ''}.`,
      deducimos: pend.length ? `Son ventas ya cobradas que todavía no tienen factura ni descuentan stock: el inventario aparenta más producto del real y el cliente no recibe su comprobante. Regularizar primero ${viejo.ref}. Un pago aprobado con sincronización pendiente no es un pago rechazado.` : `Todas las compras pagadas quedaron registradas en Dolibarr. ${w.sync_lentas ? `Aun así, ${w.sync_lentas} tardaron más de 5 minutos: conviene revisar esos días.` : ''}`,
      chart: { type: 'hbar', labels: w.embudo.map(e => e[0]), series: [{ label: 'Pedidos', data: w.embudo.map(e => e[1]) }], fmt: 'n', titulo: 'Recorrido de los pedidos del período (al corte)' },
      tabla: rows ? { cols: [['ref', 'Pedido web'], ['sede', 'Sede'], ['aprobado', 'Pago aprobado'], ['monto', 'Monto con IGV', 'money'], ['antig', 'Espera al corte']], rows }
        : { cols: [['paso', 'Paso'], ['n', 'Pedidos', 'n']], rows: w.embudo.map(e => ({ paso: e[0], n: e[1] })) },
      nota: `Datos: ${fuenteWeb(c)}. Integración completa = pago aprobado + pedido y factura nativos + stock descontado. Las relaciones uno a varios no duplican ventas: se cuentan pedidos únicos.` };
  } });
  const TIPOS = { SYNC_FALLIDA: 'Sincronización fallida', CORREO_FALLIDO: 'Correo fallido', COMPROBANTE_FALTANTE: 'Comprobante faltante', WEBHOOK_REINTENTO: 'Aviso de pago reprocesado' };
  const COL_TIPO = { SYNC_FALLIDA: '#2a78d6', CORREO_FALLIDO: '#eb6834', COMPROBANTE_FALTANTE: '#1baf7a', WEBHOOK_REINTENTO: '#eda100' };
  def('23', { titulo: 'Incidencias y comprobantes', vista: 'sbpe_web_incidencia, sbpe_web_pedido (comprobante, correo)', compute(c) {
    const w = C.web(c); if (!w.aplica) return noAplica(c);
    if (!w.incidencias.length && !w.abiertas_corte.length && !w.total) return { valor: 'Sin registros', vemos: 'No hay incidencias ni pedidos web en el período.' + sinReal(c), deducimos: '—' };
    const pico = [...w.incSerie].map(m => ({ mes: m.mes, n: Object.keys(TIPOS).reduce((a, k) => a + (m[k] || 0), 0), m })).sort((a, b) => b.n - a.n)[0];
    const tipoPico = pico ? Object.keys(TIPOS).sort((a, b) => (pico.m[b] || 0) - (pico.m[a] || 0))[0] : null;
    const rows = w.porTipo.map(t => ({ tipo: TIPOS[t.tipo] || t.tipo, n: t.incidencias, cerr: t.cerradas, res: t.resolucion_h, ab: t.abiertas_corte }));
    const tipos = Object.keys(TIPOS).filter(k => w.incSerie.some(m => m[k]));
    return { valor: `${N(w.abiertas_corte.length, 'abierta', 'abiertas')} al corte`, estado: w.abiertas_corte.length ? { cls: 'warn', txt: 'Por atender' } : { cls: 'good', txt: 'Sin pendientes' },
      vemos: `${N(w.incidencias.length, 'incidencia registrada', 'incidencias registradas')} en el período (resolución media ${F.horas(w.resolucion_media_h)}). Al corte ${pl(w.abiertas_corte.length, 'sigue abierta', 'siguen abiertas')} ${w.abiertas_corte.length}. Comprobantes pendientes: ${w.comprobantes_pendientes.length}; correos de comprobante sin enviar: ${w.correos_pendientes.length}.`,
      deducimos: pico && pico.n > 2 ? `El mes con más incidencias fue ${etMes(pico.mes)} (${pico.n}), sobre todo «${TIPOS[tipoPico]}»: un pico así apunta a una causa común (por ejemplo, la configuración del correo), no a casos aislados. Corregir la causa evita repetirlo. Un comprobante registrado no prueba que el PDF sea legible, y un correo enviado no prueba que llegó.` : 'Las incidencias son pocas y se resuelven; mantener el seguimiento de las abiertas por antigüedad.',
      chart: { type: 'stack', labels: w.incSerie.map(m => etMes(m.mes)), series: tipos.map(k => ({ label: TIPOS[k], color: COL_TIPO[k], data: w.incSerie.map(m => m[k] || 0) })), fmt: 'n', titulo: 'Incidencias por mes y tipo' },
      tabla: { cols: [['tipo', 'Tipo'], ['n', 'En el período', 'n'], ['cerr', 'Cerradas', 'n'], ['res', 'Resolución media (h)', 'n1'], ['ab', 'Abiertas al corte', 'n']], rows },
      nota: `Datos: ${fuenteWeb(c)}. El tiempo de resolución solo se calcula para incidencias con apertura y cierre registrados. En la operación real solo se conoce el estado actual, no el historial.` };
  } });

  // ---------- 24 · Clientes potenciales (web) ----------
  const ACCION = f => !f.acepta_promos ? 'Sin permiso de promociones: no contactar' : (f.segmento === 'CALIENTE' ? (f.motivo === 'Pago rechazado' ? 'Ayudar con el pago (otro medio o reintento)' : 'Recordatorio del carrito')
    : (f.segmento === 'TIBIO' ? 'Cupón de primera compra' : 'Campaña de reactivación'));
  def('24', { titulo: 'Clientes potenciales de la tienda web', vista: 'sbpe_web_registro, sbpe_web_pedido, llx_societe (prospectos) · llx_demomp_local', compute(c) {
    const P = C.potenciales(c); if (!P.aplica) return noAplica(c);
    if (!P.potenciales.length && !P.registrados_periodo) return { valor: 'Sin registros', vemos: 'No hay personas registradas en la tienda web para estos filtros.' + sinReal(c), deducimos: '—' };
    const activos = P.caliente + P.tibio, topL = P.porLocal.filter(l => l.activos > 0).slice(0, 3);
    const fuera = P.porLocal.filter(l => l.local_code && !['PE-LIM', 'PE-ARE', 'PE-CUS', 'PE-LAL', 'PE-LAM', 'PE-PIU'].includes(l.local_code));
    const og = P.porOrigen.filter(o => o.registrados >= (c.local ? 3 : 10)), mejor = top(og, 'conversion_pct'), peor = top(og, 'conversion_pct', 1);
    const lista = P.potenciales.slice(0, 300), loc = P.porLocal.slice(0, 12);
    return { valor: N(activos, 'potencial activo', 'potenciales activos'), estado: P.caliente ? { cls: 'warn', txt: N(P.caliente, 'caliente', 'calientes') } : { cls: 'none', txt: 'Sin calientes' },
      vemos: `${c.local ? 'En ' + F.local(c.local) + ', hay' : 'Al corte hay'} ${N(P.potenciales.length, 'persona registrada', 'personas registradas')} en la tienda web que todavía no ${pl(P.potenciales.length, 'compra', 'compran')}: ${N(P.caliente, 'caliente', 'calientes')} (${pl(P.caliente, 'intentó', 'intentaron')} comprar en los últimos 30 días), ${N(P.tibio, 'tibia', 'tibias')} y ${N(P.frio, 'fría', 'frías')}. Dejaron ${F.money(P.monto_sin_pagar)} en pedidos sin pagar. Además, ${N(P.una_compra, 'cliente compró', 'clientes compraron')} una sola vez. ${P.registrados_periodo ? `De ${pl(P.registrados_periodo, 'la persona registrada', 'las ' + F.n(P.registrados_periodo) + ' personas registradas')} en el período, ${F.pct(P.conversion_pct)} ya compró.` : 'Nadie se registró en el período elegido.'}`,
      deducimos: [topL.length && !c.local ? `Los locales con más potenciales activos son ${topL.map(l => F.local(l.local_code) + ' (' + l.activos + ')').join(', ')}.` : '',
        fuera.length && !c.local ? `${(t => N(t, 'potencial está', 'potenciales están'))(fuera.reduce((x, l) => x + l.potenciales, 0))} en departamentos sin sede propia (por ejemplo ${fuera.slice(0, 3).map(l => F.local(l.local_code)).join(', ')}): son la demanda a evaluar para abrir o cubrir esos locales.` : '',
        (() => { const m = Object.entries(P.potenciales.filter(f => f.motivo !== 'Sin pedido').reduce((o, f) => (o[f.motivo] = (o[f.motivo] || 0) + 1, o), {})).sort((x, y) => y[1] - x[1])[0];
          return m ? `El motivo más común entre quienes intentaron comprar es «${m[0].toLowerCase()}» (${N(m[1], 'caso', 'casos')}); ${N(P.potenciales.filter(f => f.motivo === 'Sin pedido').length, 'persona aún no hizo', 'personas aún no hicieron')} ningún pedido.` : ''; })(),
        mejor && peor && mejor !== peor ? `Por origen, ${mejor.origen} convierte ${F.pct(mejor.conversion_pct, 0)} de sus registros y ${peor.origen} solo ${F.pct(peor.conversion_pct, 0)}: atraer más personas por ${peor.origen} no basta si no terminan comprando.` : '',
        P.rechazados_calientes ? `${N(P.rechazados_calientes, 'caliente tuvo', 'calientes tuvieron')} el pago rechazado: no es falta de interés, conviene ayudarles a completar el pago.` : ''].filter(Boolean).join(' ') || 'Pocos registros para sacar conclusiones.',
      chart: { type: 'stack', horizontal: true, labels: loc.map(l => F.local(l.local_code)), titulo: c.local ? 'Potenciales del local por segmento' : 'Potenciales por local (12 con más activos)',
        series: [['caliente', 'Caliente', '#eb6834'], ['tibio', 'Tibio', '#eda100'], ['frio', 'Frío', '#2a78d6']].map(([k, l, col]) => ({ label: l, color: col, data: loc.map(x => x[k]) })), fmt: 'n' },
      tabla: { cols: [['cliente', 'Persona'], ['local', 'Local'], ['origen', 'Origen'], ['registro', 'Registro'], ['ultimo', 'Último intento'], ['sin_pagar', 'Pedidos sin pagar', 'n'], ['monto', 'Monto sin pagar', 'money'], ['motivo', 'Motivo'], ['segmento', 'Segmento'], ['accion', 'Acción sugerida']],
        rows: lista.map(f => ({ cliente: F.cliente(f.cliente_id), local: F.local(f.local_code), origen: f.origen, registro: F.dt(f.registrado_en).slice(0, 10), ultimo: f.ultimo_intento ? F.dt(f.ultimo_intento) : '—',
          sin_pagar: f.sin_pagar, monto: f.monto_sin_pagar, motivo: f.motivo, segmento: F.segmento(f.segmento), accion: ACCION(f) })) },
      nota: `Potencial = registrado en la web sin compra pagada al corte. Caliente: intentó comprar en los últimos 30 días; tibio: hace 31–90 días o se registró hace 60 días o menos sin pedido; frío: el resto. Es una regla para priorizar contactos, no un modelo entrenado. Solo se sugiere contactar a quien aceptó promociones. La tabla muestra hasta 300 personas; el CSV, las mismas. Datos: ${c.web === 'real' ? 'operación real (compradores sin compra pagada; sin nombres ni correos)' : 'simulación académica (sbpe_web_registro y prospectos de Dolibarr)'}.` };
  } });

  // ---------- áreas ----------
  const pend = (label, rep) => ({ label, pendiente: true, valor: 'Pendiente', sub: `Se habilita con el reporte ${rep}.` });
  const AREAS = [
    { key: 'direccion', titulo: 'Alta dirección', sub: '¿Cómo vendemos y dónde ganamos?', tipo: 'desc',
      pregunta: '¿Cuánto vendemos, cuánto nos queda y qué sedes, canales y productos lo explican?',
      reportes: ['3.7.6.1', '3.7.2.1', '3.7.2.2', '3.7.2.3', '3.7.2.4', '3.7.4.1', '3.7.6.2', 'PARETO', 'ABC', '21', '24'],
      kpis(c, p) {
        const v = C.ventas(c), pv = C.ventas(p);
        return [
          { label: 'Venta neta (sin IGV)', valor: F.money(v.venta_neta_ht), sub: `${F.n(v.transacciones)} ventas`, delta: delta(v.venta_neta_ht, pv.venta_neta_ht, F.money0),
            info: { mide: 'Lo facturado en el período, sin impuesto.', calculo: 'Suma de total_ht de las facturas de la cohorte.', fuente: 'sbpe_v_venta (llx_facture)', ojo: 'Facturado no es cobrado: estas facturas sintéticas no tienen pago.' } },
          { label: 'Contribución', valor: F.money(v.contribucion_ht), sub: `${F.pct(v.contribucion_pct)} de la venta neta`, delta: delta(v.contribucion_ht, pv.contribucion_ht, F.money0),
            info: { mide: 'Lo que queda de la venta después de pagar el producto, la comisión y el empaque.', calculo: 'Venta neta − costo de producto − comisión − empaque.', fuente: 'sbpe_v_contribucion', ojo: 'No es utilidad neta: no descuenta alquiler, sueldos ni otros costos fijos.' } },
          { label: 'Ticket promedio', valor: F.money(v.ticket_neto_ht), sub: 'por venta, sin IGV', delta: delta(v.ticket_neto_ht, pv.ticket_neto_ht, F.money),
            info: { mide: 'Cuánto gasta en promedio cada venta.', calculo: 'Venta neta total ÷ número de ventas (no se promedian las sedes).', fuente: 'sbpe_r_3724_ticket_promedio', ojo: 'Puede subir por precio y no por más productos.' } },
          (() => { const w = C.web(c), pw = C.web(p);
            if (!w.aplica) return { label: 'Pedidos web pagados', pendiente: true, valor: 'No aplica', sub: 'El filtro de canal no es Web.' };
            return { label: 'Pedidos web pagados', valor: F.n(w.pagados), sub: `conversión ${F.pct(w.conversion_pct)} · ${F.money0(w.cobrado)} cobrados`, delta: delta(w.pagados, pw.aplica ? pw.pagados : null, F.n),
              info: { mide: 'Pedidos de la tienda web creados en el período que quedaron pagados.', calculo: 'Pedidos pagados ÷ pedidos creados = conversión (reporte 21).', fuente: c.web === 'real' ? 'llx_demomercadopago_sale + llx_demomp_web_cart' : 'sbpe_web_pedido (simulación)', ojo: c.web === 'real' ? 'Operación real: pocos pedidos y de prueba técnica.' : 'Datos web simulados; no son cobros reales.' } }; })()
        ];
      },
      lectura(c, p) {
        const v = C.ventas(c), pv = C.ventas(p), out = [];
        const d = delta(v.venta_neta_ht, pv.venta_neta_ht, F.money0);
        out.push({ t: `La venta neta fue ${F.money(v.venta_neta_ht)}: ${d.cls === 'flat' ? 'prácticamente igual que el período anterior' : (d.cls === 'up' ? 'subió' : 'bajó') + ' ' + d.txt.replace(/^[▲▼] /, '').replace(' vs. período anterior', ' frente al período anterior')}.`, base: c.comparar === 'anio' ? '3.7.2.1 · comparación con las mismas fechas del año anterior' : '3.7.2.1 · comparación con los días inmediatamente anteriores de igual duración' });
        if (!c.branch && v.porSede.length > 1) {
          const s = [...v.porSede].sort((a, b) => b.venta_neta_ht - a.venta_neta_ht), hi = s[0], lo = s[s.length - 1];
          out.push({ t: `${F.sede(hi.clave)} es la sede que más vende (${F.pct(C.ratio(hi.venta_neta_ht, v.venta_neta_ht))} del total) y ${F.sede(lo.clave)} la que menos (${F.pct(C.ratio(lo.venta_neta_ht, v.venta_neta_ht))}); la brecha entre ambas es ${F.money(hi.venta_neta_ht - lo.venta_neta_ht)}.${hi.transacciones === lo.transacciones ? ' Ambas tienen el mismo número de ventas: la diferencia viene del ticket (lo que gasta cada cliente).' : ''}`, base: '3.7.6.1 · venta y ticket por sede' });
        }
        const ch = v.porCanal; if (ch.length > 1) { const hi = top(ch, 'contribucion_pct'), lo = top(ch, 'contribucion_pct', 1);
          out.push({ t: `Por cada S/ 100 vendidos, ${F.canal(lo.clave)} deja S/ ${nf(lo.contribucion_pct, 0)} y ${F.canal(hi.clave)} S/ ${nf(hi.contribucion_pct, 0)}. Vender más por ${F.canal(lo.clave)} aporta menos por la comisión.`, base: '3.7.2.3 · contribución ÷ venta neta por canal' }); }
        const cat = C.categorias(c); if (cat.length > 1) { const m = top(cat, 'contribucion_pct');
          if (m.categoria !== cat[0].categoria) out.push({ t: `${cat[0].categoria} es lo que más se vende, pero ${m.categoria} deja más margen (${F.pct(m.contribucion_pct)} frente a ${F.pct(cat[0].contribucion_pct)}).`, base: '3.7.2.2 · margen de contribución por categoría' }); }
        const w = C.web(c); if (w.aplica && w.total) out.push({ t: `La tienda web convirtió ${F.pct(w.conversion_pct, 0)} de sus ${F.n(w.total)} pedidos en ventas pagadas; ${w.cancelados + w.rechazados} se perdieron por abandono o pago rechazado.`, base: '21 · pedidos pagados ÷ creados' });
        const P = C.potenciales(c); if (P.aplica && P.potenciales.length) out.push({ t: `Hay ${N(P.caliente + P.tibio, 'cliente potencial activo', 'clientes potenciales activos')} en la web (${N(P.caliente, 'caliente', 'calientes')}) que aún no ${pl(P.caliente + P.tibio, 'compra', 'compran')}${c.local ? ' en ' + F.local(c.local) : ''}; dejaron ${F.money0(P.monto_sin_pagar)} en pedidos sin pagar.`, base: '24 · registrados sin compra pagada al corte' });
        const pa = C.pareto(mesDe(c), c.branch); if (pa.total) out.push({ t: `En ${F.mes(pa.mes)}, ${pa.vital} de ${pa.rows.length} productos explican el 80 % de las unidades vendidas: son los que no pueden faltar.`, base: 'Pareto · unidades acumuladas' });
        return out;
      },
      charts(c, p) {
        const v = C.ventas(c), s = [...v.porSede].sort((a, b) => b.venta_neta_ht - a.venta_neta_ht);
        let evol;
        if (largo(c)) {
          const meses = v.porMes.sort((a, b) => a.clave < b.clave ? -1 : 1), series = [{ label: 'Venta neta (S/)', data: meses.map(m => m.venta_neta_ht) }];
          if (c.comparar === 'anio') { const pm = Object.fromEntries(C.ventas(p).porMes.map(m => [m.clave, m.venta_neta_ht])); series.push({ label: 'Mismo mes del año anterior', color: '#9aa59f', data: meses.map(m => pm[(+m.clave.slice(0, 4) - 1) + m.clave.slice(4)] ?? null) }); }
          evol = { titulo: 'Venta neta por mes', nota: c.comparar === 'anio' ? 'Barras verdes: período elegido; grises: el mismo mes un año antes.' : 'Elija «Comparar con: mismo período del año anterior» para ver cada mes frente al del año pasado.', type: 'bar', labels: meses.map(m => etMes(m.clave)), series, fmt: 'money' };
        } else evol = { titulo: 'Venta neta por día', nota: 'Línea: venta diaria (S/, sin IGV). Pase el cursor para ver cada día.', type: 'line', labels: v.porDia.map(d => F.date(d.fecha).slice(0, 5)), series: [{ label: 'Venta neta (S/)', data: v.porDia.map(d => d.venta_neta_ht) }], fmt: 'money' };
        return [
          evol,
          { titulo: 'Venta neta por sede', nota: 'Ordenado de mayor a menor.', type: 'hbar', labels: s.map(x => F.sede(x.clave)), series: [{ label: 'Venta neta (S/)', data: s.map(x => x.venta_neta_ht) }], fmt: 'money' }
        ];
      } },
    { key: 'operaciones', titulo: 'Operaciones', sub: '¿Tenemos producto y cumplimos?', tipo: 'desc',
      pregunta: '¿Hay producto para vender, llegan las compras, entregamos a tiempo y el cliente sale satisfecho?',
      reportes: ['3.7.1.1', '3.7.1.2', '3.7.1.3', '3.7.1.5', '3.7.1.6', '3.7.3.1', '3.7.3.2', '3.7.4.3', '3.7.4.4', '3.7.5.1'],
      kpis(c, p) {
        const st = C.stock(c), m = C.mermas(c), pm = C.mermas(p), v = C.ventas(c), pv = C.ventas(p), k = C.compras(c);
        const sin = st.filter(s => s.estado === 'SIN_STOCK').length, bajo = st.filter(s => s.estado === 'BAJO_MINIMO').length;
        return [
          { label: 'Productos sin stock', valor: F.n(sin), sub: `${bajo} más bajo el mínimo · saldo al ${F.date(c.stock_date)}`, estado: sin ? { cls: 'bad', txt: 'Revisar' } : { cls: 'good', txt: 'Sin faltantes' },
            info: { mide: 'Combinaciones producto–sede con existencia cero ahora.', calculo: 'stock_actual ≤ 0 en sbpe_v_stock.', fuente: 'sbpe_r_3711_stock', ojo: 'Es el saldo actual: no cambia al mover las fechas.' } },
          { label: 'Merma del período', valor: F.money(m.merma_ht), sub: `${F.n(m.merma_unidades)} unidades a costo`, delta: delta(m.merma_ht, pm.merma_ht, F.money, true),
            info: { mide: 'Producto perdido (vencido, dañado) valorizado a su costo.', calculo: 'cantidad × costo unitario de sbpe_merma.', fuente: 'sbpe_r_3712_vencimiento_merma', ojo: 'Si sube es malo: por eso aquí la flecha hacia arriba se pinta en rojo.' } },
          { label: 'Puntualidad de entregas', valor: F.pct(v.puntualidad_pct), sub: `${F.n(v.a_tiempo)} de ${F.n(v.evaluables)} pedidos`, estado: estado(v.puntualidad_pct, 'puntualidad'), delta: delta(v.puntualidad_pct, pv.puntualidad_pct, x => F.pct(x), false, .5),
            info: { mide: 'Qué parte de los pedidos llegó dentro del tiempo prometido.', calculo: 'Pedidos a tiempo ÷ pedidos evaluables.', fuente: 'sbpe_r_3731_entregas', ojo: METAS.puntualidad.texto } },
          { label: 'Órdenes de compra pendientes', valor: F.n(k.ordenes_pendientes), sub: `${F.n(k.unidades_pendientes)} unidades · ${k.lineas_atrasadas} líneas atrasadas`, estado: k.lineas_atrasadas ? { cls: 'warn', txt: 'Con atraso' } : { cls: 'good', txt: 'Al día' },
            info: { mide: 'Órdenes a proveedores con unidades aún no recibidas al corte.', calculo: 'Cuenta órdenes (no unidades) con solicitada > recibida.', fuente: 'sbpe_r_3716_oc_pendientes', ojo: 'Se cuentan órdenes; las unidades se muestran debajo.' } }
        ];
      },
      lectura(c) {
        const st = C.stock(c), v = C.ventas(c), k = C.compras(c), s = C.satisfaccion(c), cap = C.capacidad(c), out = [];
        const sin = [...new Set(st.filter(x => x.estado === 'SIN_STOCK').map(x => F.prod(x.fk_product)))];
        out.push({ t: sin.length ? `Hay producto agotado ahora mismo (${sin.join(', ')}) y ${st.filter(x => x.estado === 'BAJO_MINIMO').length} combinaciones bajo el mínimo: es la acción más urgente porque ya se pierden ventas.` : 'No hay productos agotados en este momento.', base: '3.7.1.1 · saldo actual frente al mínimo' });
        if (k.exigibles) out.push({ t: k.otif_pct >= METAS.otif.meta ? `Los proveedores cumplen: ${F.pct(k.otif_pct, 0)} de las compras llegan completas y a tiempo.` : `Solo ${F.pct(k.otif_pct, 0)} de las compras llegan completas y a tiempo. Los proveedores poco confiables explican parte de los faltantes: pedir antes o tener alterno.`, base: '3.7.1.5 · OTIF por proveedor' });
        if (v.puntualidad_pct != null) {
          const bajo = v.puntualidad_pct < METAS.puntualidad.meta;
          out.push({ t: `Se entrega a tiempo ${F.pct(v.puntualidad_pct, 0)} de los pedidos${bajo ? `, lejos de la meta propuesta de ${METAS.puntualidad.meta} %` : ', dentro de la meta propuesta'}.` + (cap.franjas ? (bajo && cap.utilizacion_pct < 50 ? ` Como la capacidad se usa solo al ${F.pct(cap.utilizacion_pct)}, el retraso no viene de falta de capacidad: revisar la promesa de tiempo y la preparación.` : '') : ' (Sin datos de capacidad en estas fechas para saber si el retraso es por saturación.)'), base: '3.7.3.1 + 3.7.3.2 · puntualidad frente a utilización' });
        }
        if (s.respuestas) out.push({ t: `La satisfacción es ${F.pct(s.csat_pct, 0)} (${N(s.respuestas, 'respuesta', 'respuestas')}). Con muestras pequeñas, mirar la tendencia y no una sola semana.`, base: '3.7.4.3 · CSAT' });
        return out;
      },
      charts(c) {
        const st = C.stock(c), ids = c.branch ? [c.branch] : sedesIds(), cap = C.capacidad(c);
        return [
          { titulo: 'Stock por estado y sede', nota: 'Combinaciones producto–sede. Saldo actual.', type: 'stack', labels: ids.map(F.sede), series: [['SIN_STOCK', 'Sin stock', '#d03b3b'], ['BAJO_MINIMO', 'Bajo mínimo', '#fab219'], ['NORMAL', 'Normal', '#0ca30c']].map(([k, l, col]) => ({ label: l, color: col, data: ids.map(id => st.filter(s => s.sede_id === id && s.estado === k).length) })), fmt: 'n' },
          cap.franjas ? { titulo: 'Uso de la capacidad por hora', nota: `Pedidos atendidos ÷ capacidad registrada. Máximo: ${F.pct(Math.max(...cap.porHora.map(h => h.utilizacion_pct || 0)))}; la capacidad registrada supera mucho a los pedidos.`, type: 'bar', labels: cap.porHora.map(h => String(h.hora).padStart(2, '0') + ':00'), series: [{ label: 'Utilización %', data: cap.porHora.map(h => h.utilizacion_pct) }], fmt: 'pct', noMax: true }
            : { titulo: 'Pedidos frente a capacidad', nota: 'Sin franjas de capacidad en este período.', empty: true }
        ];
      } },
    { key: 'ti', titulo: 'Sistemas y soporte TI', sub: '¿Los sistemas funcionan?', tipo: 'desc',
      pregunta: '¿Estuvieron disponibles los sistemas que permiten vender y cobrar? (TI = sistemas y soporte, no supervisión del negocio.)',
      reportes: ['3.7.5.2', '22', '23'],
      kpis(c, p) {
        const d = C.disponibilidad(c), pd = C.disponibilidad(p);
        return [
          { label: 'Disponibilidad de sistemas', valor: F.pct(d.disponibilidad_pct, 3), sub: d.disponibilidad_pct == null ? 'Sin monitoreo en el período' : `${F.n(d.minutos_caida, 0)} min de caída · ${d.caidas} eventos`, estado: estado(d.disponibilidad_pct, 'disponibilidad'), delta: delta(d.disponibilidad_pct, pd.disponibilidad_pct, x => F.pct(x, 3), false, .005),
            info: { mide: 'Parte del tiempo observado en que pedidos, pagos y conexión respondieron.', calculo: 'Segundos disponibles ÷ segundos observados (sin ventanas programadas).', fuente: 'sbpe_r_3752_disponibilidad', ojo: 'Monitoreo académico sintético, no medición real de servidores.' } },
          ...(() => { const w = C.web(c);
            if (!w.aplica) return ['Sincronizaciones pendientes', 'Incidencias abiertas', 'Comprobantes pendientes'].map(l => ({ label: l, pendiente: true, valor: 'No aplica', sub: 'El filtro de canal no es Web.' }));
            const f = c.web === 'real' ? 'operación real' : 'simulación';
            return [
              { label: 'Sincronizaciones pendientes', valor: F.n(w.pendientes_corte.length), sub: w.pendientes_corte.length ? `pagos aprobados sin pedido/factura · el más antiguo ${F.horas(Math.max(...w.pendientes_corte.map(x => x.horas)))}` : 'todos los pagos están registrados',
                estado: w.pendientes_corte.length ? { cls: 'bad', txt: 'Regularizar' } : { cls: 'good', txt: 'Al día' },
                info: { mide: 'Pagos web aprobados que aún no generaron pedido y factura en Dolibarr (sync_failed).', calculo: 'Pagos aprobados hasta el corte sin sincronización hasta el corte (reporte 22).', fuente: 'sbpe_web_pedido · ' + f, ojo: 'No es un pago rechazado: el cliente ya pagó.' } },
              { label: 'Incidencias abiertas', valor: F.n(w.abiertas_corte.length), sub: `${F.n(w.incidencias.length)} registradas en el período`, estado: w.abiertas_corte.length ? { cls: 'warn', txt: 'Por atender' } : { cls: 'good', txt: 'Sin pendientes' },
                info: { mide: 'Problemas de integración aún sin cerrar al corte: sincronización, correo, comprobante, avisos de pago.', calculo: 'Abiertas antes del corte y sin cierre hasta el corte (reporte 23).', fuente: 'sbpe_web_incidencia · ' + f, ojo: 'Incluye incidencias abiertas antes del período elegido.' } },
              { label: 'Comprobantes pendientes', valor: F.n(w.comprobantes_pendientes.length), sub: `${N(w.correos_pendientes.length, 'correo', 'correos')} de comprobante sin enviar`, estado: w.comprobantes_pendientes.length + w.correos_pendientes.length ? { cls: 'warn', txt: 'Revisar' } : { cls: 'good', txt: 'Al día' },
                info: { mide: 'Compras integradas sin comprobante interno generado al corte.', calculo: 'Integradas hasta el corte sin comprobante hasta el corte (reporte 23).', fuente: 'sbpe_web_pedido · ' + f, ojo: 'Un comprobante registrado no prueba que el PDF sea legible; un correo enviado no prueba que llegó.' } }
            ]; })()
        ];
      },
      lectura(c) {
        const d = C.disponibilidad(c), w = C.web(c), out = [];
        if (w.aplica && (w.total || w.pendientes_corte.length)) {
          out.push({ t: w.pendientes_corte.length ? `Hay ${N(w.pendientes_corte.length, 'pago web aprobado que no llegó', 'pagos web aprobados que no llegaron')} a Dolibarr (sin pedido, factura ni descuento de stock). Es lo primero que TI debe regularizar: el dinero ya entró y el inventario está sobrestimado.` : `${pl(w.integrados, 'La compra web pagada del período quedó registrada', 'Las ' + F.n(w.integrados) + ' compras web pagadas del período quedaron registradas')} en Dolibarr (mediana ${F.n(w.sync_mediana_s, 0)} s).`, base: '22 · pagos aprobados sin sincronizar al corte' });
          out.push({ t: `${N(w.abiertas_corte.length, 'incidencia de integración sigue abierta', 'incidencias de integración siguen abiertas')}; además hay ${N(w.comprobantes_pendientes.length, 'comprobante', 'comprobantes')} y ${N(w.correos_pendientes.length, 'correo pendiente', 'correos pendientes')}.`, base: '23 · incidencias abiertas al corte' });
        }
        if (d.disponibilidad_pct == null) return out.concat([{ t: 'No hay monitoreo en este período. Sin medición no se asume 100 %.', base: '3.7.5.2' }]);
        const s = [...d.porServicio].sort((a, b) => a.disponibilidad_pct - b.disponibilidad_pct);
        return out.concat([
          { t: `Los sistemas estuvieron disponibles ${F.pct(d.disponibilidad_pct, 3)} del tiempo: suena alto, pero equivale a ${F.n(d.minutos_caida / 60, 1)} horas sin servicio sumando ${c.branch ? 'sus tres servicios' : 'sedes y servicios'}, por debajo de la meta de 99,95 %.`, base: '3.7.5.2 · segundos disponibles ÷ observados' },
          { t: `${F.servicio(s[0].clave)} es el servicio más inestable (${F.n(s[0].minutos_caida, 0)} min de caída). Es el primero a revisar y para el que conviene tener contingencia.`, base: '3.7.5.2 · minutos de caída por servicio' },
          { t: c.web === 'real' ? 'Está viendo la operación real de la tienda web: son pocos pedidos y en su mayoría pruebas técnicas, así que sirven para comprobar el circuito, no para sacar conclusiones.' : 'Los datos web son una simulación académica (sbpe_web_*), separada de los cobros reales; cambie «Datos web» a «Operación real» para ver la tienda verdadera.', base: 'Fuente de datos web' }
        ]);
      },
      charts(c) {
        const w = C.web(c), d = C.disponibilidad(c);
        const integ = w.aplica ? { titulo: 'Estados de integración de los pedidos web', nota: 'Cuántos pedidos del período llegan a cada paso, al corte.', type: 'hbar', labels: w.embudo.map(e => e[0]), series: [{ label: 'Pedidos', data: w.embudo.map(e => e[1]) }], fmt: 'n' }
          : { titulo: 'Estados de integración de los pedidos web', empty: true, nota: 'No aplica: el filtro de canal no es Web.' };
        const tipos = w.aplica ? w.porTipo : [];
        const casos = tipos.length ? { titulo: 'Incidencias por tipo', nota: 'Barras: cerradas y aún abiertas al corte.', type: 'stack', labels: tipos.map(t => TIPOS[t.tipo] || t.tipo),
          series: [{ label: 'Cerradas', color: '#0ca30c', data: tipos.map(t => t.cerradas) }, { label: 'Abiertas al corte', color: '#d03b3b', data: tipos.map(t => t.abiertas_corte) }], fmt: 'n' }
          : (d.disponibilidad_pct == null ? { titulo: 'Incidencias por tipo', empty: true, nota: 'Sin incidencias ni monitoreo en el período.' }
            : { titulo: 'Minutos de caída por servicio', nota: 'Sin incidencias web; se muestra la disponibilidad.', type: 'bar', labels: d.porServicio.map(x => F.servicio(x.clave)), series: [{ label: 'Minutos de caída', data: d.porServicio.map(x => x.minutos_caida) }], fmt: 'n' });
        return [integ, casos];
      } }
  ];

  root.SBCat = { R, AREAS, F, METAS, estado, delta, nf, DECISION, etMes, largo };
})(typeof window !== 'undefined' ? window : globalThis);
