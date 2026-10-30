/*
 * Cálculos del dashboard de reportes (reportes.php). Sin DOM: se prueba con Node (prototipos/dashboard-reportes/pruebas).
 * Replica las fórmulas de lib/peru.php, lib/peru-views.json, lib/pareto.php y lib/abc.php sobre window.SB_DATASET
 * (lib/reportes-datos.php). Contexto = parámetros GET: desde, hasta, sede (0 = todas), canal, comparar, web, local (departamento web).
 * Los porcentajes consolidados suman numeradores y denominadores; nunca se promedian sedes.
 */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const cache = {};
  const ds = () => root.SB_DATASET;

  function table(name) {
    if (!cache['t:' + name]) {
      const t = ds()[name] || { cols: [], rows: [] };
      cache['t:' + name] = t.rows.map(r => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])));
    }
    return cache['t:' + name];
  }
  function memo(key, fn) { return key in cache ? cache[key] : (cache[key] = fn()); }
  function reset() { for (const k of Object.keys(cache)) delete cache[k]; }

  // Fechas 'AAAA-MM-DD[ HH:MM[:SS]]' como hora local de Lima sin zona (igual que DATETIME de MariaDB).
  const ms = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0));
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (d, n) => iso(ms(d) + n * DAY);
  const addYears = (d, n) => { const y = +d.slice(0, 4) + n, md = d.slice(5); return md === '02-29' ? y + '-02-28' : y + '-' + md; };
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
  const ratio = (n, d, scale = 100) => (d ? scale * n / d : null);
  const sum = (arr, f) => arr.reduce((a, r) => a + (typeof f === 'function' ? f(r) : (+r[f] || 0)), 0);
  const groupBy = (arr, key) => arr.reduce((m, r) => { const k = typeof key === 'function' ? key(r) : r[key]; (m[k] = m[k] || []).push(r); return m; }, {});
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };

  function isoWeek(d) { // DATE_FORMAT(fecha,'%x-%v')
    const t = new Date(ms(d)); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3);
    const y = t.getUTCFullYear(); const first = new Date(Date.UTC(y, 0, 4));
    const w = 1 + Math.round(((t - first) / DAY - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
    return y + '-' + String(w).padStart(2, '0');
  }

  const CANALES = ['TIENDA', 'RECOJO', 'DELIVERY', 'WEB'];
  function context(desde, hasta, sede, canal, comparar, web, local) {
    const meta = ds().meta;
    let from = desde || addDays(meta.hasta, -29), to = hasta || meta.hasta, error = '';
    if (from > to || daysBetween(from, to) > 800) { error = 'El período debe ser válido y abarcar como máximo 800 días.'; from = addDays(meta.hasta, -29); to = meta.hasta; }
    const branch = +sede || 0, end = addDays(to, 1);
    return { from, to, end, branch, canal: CANALES.includes(canal) ? canal : '', comparar: comparar === 'anio' ? 'anio' : 'anterior', web: web === 'real' ? 'real' : 'sim',
      local: /^[A-Z]{2}-[A-Z]{2,5}$/.test(local || '') ? local : '', error, days: daysBetween(from, end), endMs: ms(end), cutoffMs: ms(end) - 1000, stock_date: meta.stock_date };
  }
  function previous(c) { // período anterior de igual duración, o las mismas fechas del año anterior
    const p = c.comparar === 'anio' ? [addYears(c.from, -1), addYears(c.to, -1)] : [addDays(c.from, -c.days), addDays(c.from, -1)];
    return context(p[0], p[1], c.branch, c.canal, c.comparar, c.web, c.local);
  }
  const inScope = (r, c) => !c.branch || r.sede_id === c.branch;
  const inCanal = (r, c) => !c.canal || r.canal === c.canal;
  const inDays = (fecha, c) => fecha >= c.from && fecha <= c.to;
  const sig = (c, todo) => c.from + '|' + c.to + '|' + c.branch + '|' + (todo ? '*' : c.canal);

  function facturas(c, todosCanales) {
    return memo('f:' + sig(c, todosCanales), () => {
      const finMs = ms(addDays(ds().meta.hasta, 1));
      return table('facturas').filter(r => inScope(r, c) && (todosCanales || inCanal(r, c)) && inDays(r.fecha, c)).map(r => {
        const reg = finMs - r.min_hasta_fin * 6e4, prom = reg + r.min_prometida * 6e4;
        // Una entrega posterior al fin del período no califica retrospectivamente (igual que sbpe_v_venta).
        const ent = r.min_entregada == null ? null : reg + r.min_entregada * 6e4;
        const entregada = ent != null && ent < c.endMs ? ent : null;
        return Object.assign({}, r, { reg, entregada, a_tiempo: entregada != null && entregada <= prom ? 1 : 0,
          evaluable: entregada != null || prom <= c.cutoffMs ? 1 : 0, minutos_entrega: entregada != null ? (entregada - reg) / 6e4 : null });
      });
    });
  }

  function ventas(c) {
    return memo('v:' + sig(c), () => {
      const f = facturas(c);
      const n = f.length, neto = sum(f, 'venta_neta_ht'), ttc = sum(f, 'venta_con_impuesto'), contrib = sum(f, 'contribucion_ht');
      const fold = key => Object.entries(groupBy(f, key)).map(([k, g]) => ({
        clave: k, transacciones: g.length, venta_neta_ht: sum(g, 'venta_neta_ht'), venta_con_impuesto: sum(g, 'venta_con_impuesto'),
        costo_producto_ht: sum(g, 'costo_producto_ht'), costo_canal_ht: sum(g, 'costo_canal_ht'), contribucion_ht: sum(g, 'contribucion_ht'),
        a_tiempo: sum(g, 'a_tiempo'), evaluables: sum(g, 'evaluable'), entregados: g.filter(r => r.entregada != null).length,
        minutos: mean(g.filter(r => r.minutos_entrega != null).map(r => r.minutos_entrega))
      })).map(g => Object.assign(g, { ticket_neto_ht: ratio(g.venta_neta_ht, g.transacciones, 1), contribucion_pct: ratio(g.contribucion_ht, g.venta_neta_ht), puntualidad_pct: ratio(g.a_tiempo, g.evaluables) }));
      const dias = []; for (let d = c.from; d <= c.to; d = addDays(d, 1)) dias.push(d);
      const porDiaMap = groupBy(f, 'fecha');
      return {
        facturas: f, transacciones: n, venta_neta_ht: neto, venta_con_impuesto: ttc, contribucion_ht: contrib,
        costo_producto_ht: sum(f, 'costo_producto_ht'), costo_canal_ht: sum(f, 'costo_canal_ht'), ticket_neto_ht: ratio(neto, n, 1), ticket_con_impuesto: ratio(ttc, n, 1),
        contribucion_pct: ratio(contrib, neto), a_tiempo: sum(f, 'a_tiempo'), evaluables: sum(f, 'evaluable'), puntualidad_pct: ratio(sum(f, 'a_tiempo'), sum(f, 'evaluable')),
        porDia: dias.map(d => ({ fecha: d, transacciones: (porDiaMap[d] || []).length, venta_neta_ht: sum(porDiaMap[d] || [], 'venta_neta_ht') })),
        porSede: fold('sede_id'), porCanal: fold('canal'), porHora: fold('hora'), porSemana: fold(r => isoWeek(r.fecha)), porMes: fold(r => r.fecha.slice(0, 7))
      };
    });
  }

  function categorias(c) {
    const prod = Object.fromEntries(table('productos').map(p => [p.fk_product, p]));
    const l = table('lineas').filter(r => inScope(r, c) && inCanal(r, c) && inDays(r.fecha, c));
    return Object.entries(groupBy(l, r => prod[r.fk_product].categoria)).map(([cat, g]) => {
      const v = sum(g, 'venta_neta_ht'), co = sum(g, 'costo_producto_ht'), ca = sum(g, 'costos_canal_asignados_ht');
      return { categoria: cat.replace(/^DEMO Perú · /, ''), venta_neta_ht: v, costo_producto_ht: co, costos_canal_asignados_ht: ca, contribucion_ht: v - co - ca, contribucion_pct: ratio(v - co - ca, v), unidades: sum(g, 'cantidad') };
    }).sort((a, b) => b.venta_neta_ht - a.venta_neta_ht);
  }

  function recurrencia(c) {
    const f = facturas(c).filter(r => r.cliente_id != null);
    const porSede = Object.entries(groupBy(f, 'sede_id')).map(([s, g]) => {
      const cl = Object.values(groupBy(g, 'cliente_id')).map(x => x.length);
      return { sede_id: +s, clientes_identificados: cl.length, clientes_recurrentes: cl.filter(x => x >= 2).length, compras: sum(cl, x => x) };
    }).map(r => Object.assign(r, { recurrencia_pct: ratio(r.clientes_recurrentes, r.clientes_identificados), compras_por_cliente: ratio(r.compras, r.clientes_identificados, 1) }));
    const tot = Object.values(groupBy(f, 'cliente_id')).map(x => x.length);
    return { porSede, clientes: tot.length, recurrentes: tot.filter(x => x >= 2).length, compras: sum(tot, x => x), recurrencia_pct: ratio(tot.filter(x => x >= 2).length, tot.length) };
  }

  function unidadesVendidas(c) { // sbpe_v_salida_periodo (todas las ventas: el stock es compartido por los canales)
    const m = {};
    for (const r of table('lineas')) if (inScope(r, c) && inDays(r.fecha, c)) m[r.sede_id + '-' + r.fk_product] = (m[r.sede_id + '-' + r.fk_product] || 0) + r.cantidad;
    return m;
  }
  function stock(c) { // sbpe_r_3711_stock: saldo actual, no histórico
    const vend = unidadesVendidas(c);
    return table('stock').filter(r => inScope(r, c)).map(r => {
      const u = vend[r.sede_id + '-' + r.fk_product] || 0;
      return Object.assign({}, r, { unidades_vendidas_periodo: u, estado: r.stock_actual <= 0 ? 'SIN_STOCK' : (r.stock_actual <= r.minimo ? 'BAJO_MINIMO' : 'NORMAL'),
        dias_cobertura_historica: u ? r.stock_actual * c.days / u : null });
    });
  }
  function quiebres(c) {
    const hasta = c.endMs, desde = ms(c.from);
    const inc = table('quiebres').filter(q => inScope(q, c) && ms(q.inicio) < hasta && (q.fin ? ms(q.fin) : hasta) > desde)
      .map(q => Object.assign({}, q, { horas: (Math.min(q.fin ? ms(q.fin) : hasta, hasta) - Math.max(ms(q.inicio), desde)) / 36e5 }));
    return { incidentes: inc, horas: sum(inc, 'horas'), sin_stock: stock(c).filter(s => s.stock_actual <= 0).length };
  }
  function mermas(c) {
    const m = table('mermas').filter(r => inScope(r, c) && inDays(r.fecha, c));
    const lotes = table('lotes').filter(r => inScope(r, c) && r.vence >= c.to && r.vence <= addDays(c.to, 3));
    return { mermas: m, merma_ht: sum(m, 'valor_ht'), merma_unidades: sum(m, 'cantidad'), lotes, lotes_ht: sum(lotes, 'valor_ht') };
  }
  function compras(c) { // sbpe_v_linea_oc, sbpe_r_3715_proveedores, sbpe_r_3716_oc_pendientes
    return memo('oc:' + sig(c, true), () => {
      const rec = groupBy(table('recepciones').filter(r => ms(r.recibida_en) < c.endMs), 'linea_id');
      const lineas = table('oc_lineas').filter(l => inScope(l, c) && l.estado !== 'CANCELADA' && ms(l.creada_en) < c.endMs).map(l => {
        const rs = rec[l.linea_id] || [];
        return Object.assign({}, l, { recibida: sum(rs, 'cantidad'), recibida_a_tiempo: sum(rs.filter(r => ms(r.recibida_en) <= ms(l.prometida_en)), 'cantidad') });
      });
      const ordenes = Object.values(groupBy(lineas, 'oc')).map(g => ({
        oc: g[0].oc, proveedor: g[0].proveedor, sede_id: g[0].sede_id, prometida_en: g[0].prometida_en, solicitadas: sum(g, 'solicitada'), recibidas: sum(g, 'recibida'),
        pendientes: sum(g, r => Math.max(r.solicitada - r.recibida, 0)), otif: g.every(r => r.solicitada - r.recibida_a_tiempo <= 0) ? 1 : 0 }));
      const exigibles = ordenes.filter(o => o.prometida_en.slice(0, 10) >= c.from && ms(o.prometida_en) < c.endMs);
      const proveedores = Object.entries(groupBy(exigibles, 'proveedor')).map(([p, g]) => ({ proveedor: p, ordenes_exigibles: g.length, ordenes_otif: sum(g, 'otif'), otif_pct: ratio(sum(g, 'otif'), g.length) }));
      const pendientes = lineas.filter(l => l.solicitada > l.recibida).map(l => Object.assign({}, l, { pendiente: l.solicitada - l.recibida, dias_atraso: Math.max(0, Math.floor((c.cutoffMs - ms(l.prometida_en)) / DAY)) }));
      const otifMes = Object.entries(groupBy(exigibles, o => o.prometida_en.slice(0, 7))).map(([m, g]) => ({ mes: m, otif_pct: ratio(sum(g, 'otif'), g.length), ordenes: g.length })).sort((a, b) => a.mes < b.mes ? -1 : 1);
      return { ordenes, exigibles: exigibles.length, otif: sum(exigibles, 'otif'), otif_pct: ratio(sum(exigibles, 'otif'), exigibles.length), proveedores, pendientes, otifMes,
        ordenes_pendientes: new Set(pendientes.map(p => p.oc)).size, unidades_pendientes: sum(pendientes, 'pendiente'), lineas_atrasadas: pendientes.filter(p => p.dias_atraso > 0).length };
    });
  }

  function franjas() { // capacidad comprimida (una fila por sede y día) → franjas horarias
    return memo('franjas', () => {
      const out = [];
      for (const r of table('capacidad')) {
        const per = String(r.personas).split(',').map(Number), cap = String(r.capacidad).split(',').map(Number);
        per.forEach((p, i) => { const h = r.h0 + i; out.push({ sede_id: r.sede_id, fecha: r.fecha, hora: h, inicio: r.fecha + ' ' + String(h).padStart(2, '0'), personas_presentes: p, capacidad_pedidos: cap[i] }); });
      }
      return out;
    });
  }
  function capacidad(c) { // sbpe_v_capacidad: franjas completas del período; los pedidos son de todos los canales de la sede
    const ped = {};
    for (const f of facturas(c, true)) { const k = f.sede_id + '|' + iso(f.reg) + ' ' + String(new Date(f.reg).getUTCHours()).padStart(2, '0'); ped[k] = (ped[k] || 0) + 1; }
    const fr = franjas().filter(r => inScope(r, c) && inDays(r.fecha, c)).map(r => Object.assign({}, r, { pedidos: ped[r.sede_id + '|' + r.inicio] || 0, horas_persona: r.personas_presentes }));
    const agg = (g) => ({ pedidos: sum(g, 'pedidos'), capacidad_pedidos: sum(g, 'capacidad_pedidos'), horas_persona: sum(g, 'horas_persona') });
    const fin = r => Object.assign(r, { utilizacion_pct: ratio(r.pedidos, r.capacidad_pedidos), pedidos_por_hora_persona: ratio(r.pedidos, r.horas_persona, 1) });
    const porHora = Object.entries(groupBy(fr, 'hora')).map(([h, g]) => fin(Object.assign({ hora: +h }, agg(g)))).sort((a, b) => a.hora - b.hora);
    const porSede = Object.entries(groupBy(fr, 'sede_id')).map(([s, g]) => fin(Object.assign({ sede_id: +s }, agg(g))));
    const t = fin(agg(fr));
    return Object.assign(t, { franjas: fr.length, porHora, porSede });
  }

  function reclamos(c) { // sbpe_v_ticket_periodo + sbpe_v_reclamos_abiertos
    const all = table('tickets').filter(t => inScope(t, c) && inCanal(t, c));
    const per = all.filter(t => ms(t.apertura) >= ms(c.from) && ms(t.apertura) < c.endMs).map(t => {
      const cerrado = t.cierre && ms(t.cierre) < c.endMs;
      return Object.assign({}, t, { cerrado, horas_resolucion: cerrado ? (ms(t.cierre) - ms(t.apertura)) / 36e5 : null, horas_abierto: cerrado ? null : (c.cutoffMs - ms(t.apertura)) / 36e5 });
    });
    const porCausa = Object.entries(groupBy(per, 'causa')).map(([k, g]) => ({ causa: k, reclamos: g.length, abiertos: g.filter(t => !t.cerrado).length })).sort((a, b) => b.reclamos - a.reclamos);
    return { tickets: per, reclamos: per.length, abiertos_cohorte: per.filter(t => !t.cerrado).length, cerrados: per.filter(t => t.cerrado).length,
      horas_resolucion_media: mean(per.filter(t => t.cerrado).map(t => t.horas_resolucion)), abiertos_al_corte: all.filter(t => ms(t.apertura) < c.endMs && (!t.cierre || ms(t.cierre) >= c.endMs)).length, porCausa };
  }
  function satisfaccion(c) { // sbpe_r_3743_satisfaccion
    const e = table('encuestas').filter(r => inScope(r, c) && inCanal(r, c) && inDays(r.fecha, c));
    const fold = key => Object.entries(groupBy(e, key)).map(([s, g]) => ({ clave: s, respuestas: g.length, satisfechos: g.filter(r => r.nota >= 4).length, nota_media: mean(g.map(r => r.nota)) }))
      .map(r => Object.assign(r, { csat_pct: ratio(r.satisfechos, r.respuestas) }));
    return { respuestas: e.length, satisfechos: e.filter(r => r.nota >= 4).length, nota_media: mean(e.map(r => r.nota)), csat_pct: ratio(e.filter(r => r.nota >= 4).length, e.length),
      porSede: fold('sede_id').map(r => Object.assign(r, { sede_id: +r.clave })), porMes: fold(r => r.fecha.slice(0, 7)).sort((a, b) => a.clave < b.clave ? -1 : 1) };
  }
  function disponibilidad(c) { // sbpe_v_disponibilidad
    const a = ms(c.from), b = c.endMs;
    const iv = table('monitoreo').filter(m => inScope(m, c) && ms(m.inicio) < b && ms(m.fin) > a).map(m => {
      const s = (Math.min(ms(m.fin), b) - Math.max(ms(m.inicio), a)) / 1000; return Object.assign({}, m, { obs: s, disp: m.disponible ? s : 0 });
    });
    const fold = key => Object.entries(groupBy(iv, key)).map(([k, g]) => ({ clave: k, segundos_observados: sum(g, 'obs'), segundos_disponibles: sum(g, 'disp') }))
      .map(r => Object.assign(r, { disponibilidad_pct: ratio(r.segundos_disponibles, r.segundos_observados), minutos_caida: (r.segundos_observados - r.segundos_disponibles) / 60 }));
    const caidaDia = Object.entries(groupBy(iv.filter(m => !m.disponible), m => m.inicio.slice(0, c.days > 120 ? 7 : 10))).map(([d, g]) => ({ fecha: d, minutos: sum(g, 'obs') / 60, eventos: g.length })).sort((x, y) => x.fecha < y.fecha ? -1 : 1);
    const obs = sum(iv, 'obs'), disp = sum(iv, 'disp');
    return { segundos_observados: obs, segundos_disponibles: disp, disponibilidad_pct: ratio(disp, obs), minutos_caida: (obs - disp) / 60, caidas: iv.filter(m => !m.disponible).length,
      porServicio: fold('servicio'), porSedeServicio: fold(m => m.sede_id + '|' + m.servicio), caidaDia, agrupado: c.days > 120 ? 'mes' : 'dia' };
  }
  function alertas(c) { // sbpe_r_3762_alertas
    const out = [];
    for (const s of stock(c)) if (s.stock_actual <= 0) out.push({ tipo: 'STOCK', sede_id: s.sede_id, referencia: s.fk_product, severidad: 'ALTA', valor: s.stock_actual });
    const ab = groupBy(table('tickets').filter(t => inScope(t, c) && ms(t.apertura) < c.endMs && (!t.cierre || ms(t.cierre) >= c.endMs)), 'sede_id');
    for (const [s, g] of Object.entries(ab)) out.push({ tipo: 'RECLAMOS', sede_id: +s, referencia: 'ABIERTOS', severidad: 'MEDIA', valor: g.length });
    for (const r of disponibilidad(c).porSedeServicio) if (r.disponibilidad_pct != null && r.disponibilidad_pct < 99.95) { const [s, sv] = r.clave.split('|'); out.push({ tipo: 'TI', sede_id: +s, referencia: sv, severidad: 'ALTA', valor: r.disponibilidad_pct }); }
    return out;
  }

  // ---------- Integración web: reportes 21, 22 y 23 ----------
  // fuente 'sim' = sbpe_web_* (académica); 'real' = operación de la tienda (sin sede simulada: solo con «Todas las sedes»).
  const t2 = v => (v ? ms(v) : null);
  function webBase(c) {
    if (c.canal && c.canal !== 'WEB') return null; // no aplica a otros canales
    return table('web_pedidos').filter(p => p.fuente === c.web && (!c.branch || p.sede_id === c.branch) && (!c.local || p.local_code === c.local));
  }
  function estadoAl(p, cut) {
    if (t2(p.aprobado_en) != null && t2(p.aprobado_en) <= cut) return t2(p.sincronizado_en) != null && t2(p.sincronizado_en) <= cut && p.fk_facture ? 'INTEGRADO' : 'SIN_SINCRONIZAR';
    if (t2(p.cerrado_en) != null && t2(p.cerrado_en) <= cut) return ({ cancelled: 'CANCELADO', expired: 'EXPIRADO', rejected: 'RECHAZADO' })[p.estado] || 'CANCELADO';
    return 'PENDIENTE';
  }
  function web(c) {
    const base = webBase(c);
    if (!base) return { aplica: false };
    // Operación real: solo se conoce el estado actual de cada pedido (y llega hasta después del corte de la cohorte): se muestran todos.
    const real = c.web === 'real';
    if (real) c = Object.assign({}, c, { from: '2000-01-01', endMs: Infinity, cutoffMs: Infinity, days: 999 });
    const cut = c.cutoffMs, a = ms(c.from);
    const creados = base.filter(p => t2(p.creado_en) >= a && t2(p.creado_en) < c.endMs).map(p => Object.assign({}, p, { al_corte: estadoAl(p, cut) }));
    const cuenta = k => creados.filter(p => p.al_corte === k).length;
    const pagados = creados.filter(p => p.al_corte === 'INTEGRADO' || p.al_corte === 'SIN_SINCRONIZAR');
    const cobrosPeriodo = base.filter(p => t2(p.aprobado_en) != null && t2(p.aprobado_en) >= a && t2(p.aprobado_en) < c.endMs);
    const grupo = k => ({ INTEGRADO: 'Pagado', SIN_SINCRONIZAR: 'Pagado', PENDIENTE: 'Pendiente', CANCELADO: 'Cancelado o expirado', EXPIRADO: 'Cancelado o expirado', RECHAZADO: 'Rechazado' })[k];
    const clavePer = c.days > 120 ? (p => p.creado_en.slice(0, 7)) : (p => isoWeek(p.creado_en.slice(0, 10)));
    const serie = Object.entries(groupBy(creados, clavePer)).map(([k, g]) => {
      const o = { periodo: k, creados: g.length }; for (const x of g) { const gg = grupo(x.al_corte); o[gg] = (o[gg] || 0) + 1; }
      o.conversion_pct = ratio(o.Pagado || 0, g.length); return o;
    }).sort((x, y) => x.periodo < y.periodo ? -1 : 1);
    // 22 · trazabilidad (pagados creados en el período) y pendientes al corte (cualquier fecha)
    const integrados = pagados.filter(p => p.al_corte === 'INTEGRADO');
    const sinc = integrados.map(p => (t2(p.sincronizado_en) - t2(p.aprobado_en)) / 1000);
    const ahora = real ? Math.max(...base.map(p => t2(p.creado_en))) : cut;
    const pendCorte = base.filter(p => estadoAl(p, cut) === 'SIN_SINCRONIZAR').map(p => Object.assign({}, p, { horas: (ahora - t2(p.aprobado_en)) / 36e5 }));
    const conComp = integrados.filter(p => t2(p.comprobante_en) != null && t2(p.comprobante_en) <= cut);
    const conCorreo = conComp.filter(p => t2(p.correo_enviado_en) != null && t2(p.correo_enviado_en) <= cut);
    const embudo = [['Pedidos creados', creados.length], ['Pago aprobado', pagados.length], ['Pedido y factura en Dolibarr', integrados.length],
      ['Stock descontado', integrados.filter(p => p.stock_descontado).length], ['Comprobante generado', conComp.length], ['Correo enviado', conCorreo.length]];
    // 23 · incidencias y comprobantes
    const localDe = c.local ? new Map(table('web_pedidos').filter(p => p.fuente === c.web).map(p => [p.id, p.local_code])) : null;
    const inc = table('web_incidencias').filter(i => i.fuente === c.web && (!c.branch || i.sede_id === c.branch) && (!localDe || localDe.get(i.fk_pedido) === c.local));
    const incPer = inc.filter(i => t2(i.abierta_en) >= a && t2(i.abierta_en) < c.endMs).map(i => Object.assign({}, i, { cerrada: i.cerrada_en && t2(i.cerrada_en) < c.endMs }));
    const abiertasCorte = inc.filter(i => t2(i.abierta_en) < c.endMs && (!i.cerrada_en || t2(i.cerrada_en) >= c.endMs)).map(i => Object.assign({}, i, { horas: (ahora - t2(i.abierta_en)) / 36e5 }));
    const porTipo = Object.entries(groupBy(incPer, 'tipo')).map(([k, g]) => ({ tipo: k, incidencias: g.length, cerradas: g.filter(i => i.cerrada).length,
      resolucion_h: mean(g.filter(i => i.cerrada).map(i => (t2(i.cerrada_en) - t2(i.abierta_en)) / 36e5)), abiertas_corte: abiertasCorte.filter(i => i.tipo === k).length })).sort((x, y) => y.incidencias - x.incidencias);
    for (const i of abiertasCorte) if (!porTipo.find(x => x.tipo === i.tipo)) porTipo.push({ tipo: i.tipo, incidencias: 0, cerradas: 0, resolucion_h: null, abiertas_corte: abiertasCorte.filter(x => x.tipo === i.tipo).length });
    const integradosCorte = base.filter(p => estadoAl(p, cut) === 'INTEGRADO');
    const compPend = integradosCorte.filter(p => !(t2(p.comprobante_en) != null && t2(p.comprobante_en) <= cut));
    const correoPend = integradosCorte.filter(p => t2(p.comprobante_en) != null && t2(p.comprobante_en) <= cut && !(t2(p.correo_enviado_en) != null && t2(p.correo_enviado_en) <= cut));
    const incSerie = Object.entries(groupBy(incPer, i => i.abierta_en.slice(0, 7))).map(([m, g]) => { const o = { mes: m }; for (const i of g) o[i.tipo] = (o[i.tipo] || 0) + 1; return o; }).sort((x, y) => x.mes < y.mes ? -1 : 1);
    const fechas = base.map(p => p.creado_en).sort();
    return { aplica: true, fuente: c.web, real, rango_real: real && fechas.length ? [fechas[0].slice(0, 10), fechas[fechas.length - 1].slice(0, 10)] : null, creados, total: creados.length, pagados: pagados.length, pendientes: cuenta('PENDIENTE'), cancelados: cuenta('CANCELADO') + cuenta('EXPIRADO'),
      rechazados: cuenta('RECHAZADO'), conversion_pct: ratio(pagados.length, creados.length), cobrado: sum(cobrosPeriodo, 'monto_ttc'), cobros: cobrosPeriodo.length,
      intentos_medios: mean(pagados.map(p => p.intentos)), primer_intento_pct: ratio(pagados.filter(p => p.intentos === 1).length, pagados.length), serie,
      integrados: integrados.length, integrados_pct: ratio(integrados.length, pagados.length), sync_mediana_s: median(sinc), sync_lentas: sinc.filter(s => s > 300).length,
      pendientes_corte: pendCorte, embudo, incidencias: incPer, abiertas_corte: abiertasCorte, porTipo, incSerie,
      resolucion_media_h: mean(incPer.filter(i => i.cerrada).map(i => (t2(i.cerrada_en) - t2(i.abierta_en)) / 36e5)), comprobantes_pendientes: compPend, correos_pendientes: correoPend };
  }

  // ---------- 24 · Clientes potenciales de la tienda web ----------
  // Potencial = persona registrada en la web (o comprador real sin compra pagada) que al corte todavía no tiene una compra pagada.
  // Caliente: intentó comprar en los últimos 30 días. Tibio: intentó hace 31–90 días, o se registró hace ≤ 60 días sin pedido. Frío: el resto.
  function potenciales(c) {
    if (c.canal && c.canal !== 'WEB') return { aplica: false };
    const real = c.web === 'real', locs = Object.fromEntries(table('locales').map(l => [l.code, l]));
    const sedeDe = code => (locs[code] ? locs[code].sede_id : 0);
    const peds = table('web_pedidos').filter(p => p.fuente === c.web);
    const ahora = real ? Math.max(0, ...peds.map(p => t2(p.creado_en))) + 1000 : c.cutoffMs, a = real ? -Infinity : ms(c.from), fin = real ? Infinity : c.endMs;
    const porCliente = groupBy(peds.filter(p => t2(p.creado_en) <= ahora), 'cliente_id');
    const regs = table('web_registros').filter(r => r.fuente === c.web && t2(r.registrado_en) <= ahora && (!c.branch || sedeDe(r.local_code) === c.branch) && (!c.local || r.local_code === c.local));
    const MOTIVO = { RECHAZADO: 'Pago rechazado', EXPIRADO: 'Abandonó el pago', CANCELADO: 'Canceló el pedido', PENDIENTE: 'Pago pendiente' };
    const filas = regs.map(r => {
      const ps = (porCliente[r.cliente_id] || []).map(p => Object.assign({}, p, { al: estadoAl(p, ahora) }));
      const pagados = ps.filter(p => p.al === 'INTEGRADO' || p.al === 'SIN_SINCRONIZAR'), sin = ps.filter(p => !(p.al === 'INTEGRADO' || p.al === 'SIN_SINCRONIZAR'));
      const ultimo = sin.length ? sin.reduce((x, y) => (x.creado_en > y.creado_en ? x : y)) : null;
      const dias = ultimo ? (ahora - t2(ultimo.creado_en)) / DAY : null, diasReg = (ahora - t2(r.registrado_en)) / DAY;
      const segmento = pagados.length ? (pagados.length === 1 ? 'UNA_COMPRA' : 'CLIENTE') : (dias != null && dias <= 30 ? 'CALIENTE' : ((dias != null && dias <= 90) || (dias == null && diasReg <= 60) ? 'TIBIO' : 'FRIO'));
      return { cliente_id: r.cliente_id, local_code: r.local_code || '', origen: r.origen, registrado_en: r.registrado_en, acepta_promos: r.acepta_promos, pedidos: ps.length, pagados: pagados.length,
        sin_pagar: sin.length, monto_sin_pagar: sum(sin, 'monto_ttc'), ultimo_intento: ultimo ? ultimo.creado_en : null, dias_ultimo: dias, motivo: ultimo ? MOTIVO[ultimo.al] || 'Sin pago' : 'Sin pedido', segmento,
        en_periodo: t2(r.registrado_en) >= a && t2(r.registrado_en) < fin };
    });
    const pot = filas.filter(f => ['CALIENTE', 'TIBIO', 'FRIO'].includes(f.segmento));
    const cuenta = k => pot.filter(f => f.segmento === k).length;
    const periodo = filas.filter(f => f.en_periodo);
    const porOrigen = Object.entries(groupBy(periodo, 'origen')).map(([o, g]) => ({ origen: o, registrados: g.length, compraron: g.filter(f => f.pagados > 0).length }))
      .map(x => Object.assign(x, { conversion_pct: ratio(x.compraron, x.registrados) })).sort((x, y) => y.registrados - x.registrados);
    const porLocal = Object.entries(groupBy(pot, f => f.local_code || '')).map(([l, g]) => ({ local_code: l, potenciales: g.length, caliente: g.filter(f => f.segmento === 'CALIENTE').length,
      tibio: g.filter(f => f.segmento === 'TIBIO').length, frio: g.filter(f => f.segmento === 'FRIO').length, monto: sum(g, 'monto_sin_pagar') }))
      .map(x => Object.assign(x, { activos: x.caliente + x.tibio })).sort((x, y) => y.activos - x.activos || y.potenciales - x.potenciales);
    const orden = { CALIENTE: 0, TIBIO: 1, FRIO: 2 };
    return { aplica: true, real, potenciales: pot.sort((x, y) => orden[x.segmento] - orden[y.segmento] || (x.dias_ultimo ?? 1e9) - (y.dias_ultimo ?? 1e9)),
      caliente: cuenta('CALIENTE'), tibio: cuenta('TIBIO'), frio: cuenta('FRIO'), una_compra: filas.filter(f => f.segmento === 'UNA_COMPRA').length,
      monto_sin_pagar: sum(pot, 'monto_sin_pagar'), rechazados_calientes: pot.filter(f => f.segmento === 'CALIENTE' && f.motivo === 'Pago rechazado').length,
      registrados_periodo: periodo.length, con_pedido_periodo: periodo.filter(f => f.pedidos > 0).length, compraron_periodo: periodo.filter(f => f.pagados > 0).length,
      conversion_pct: ratio(periodo.filter(f => f.pagados > 0).length, periodo.length), porOrigen, porLocal, locales: table('locales').length };
  }

  // Pareto mensual y ABC: alcance del módulo (todas las facturas válidas y productos físicos de la entidad).
  function pareto(mes, branch) {
    const v = {};
    for (const r of table('pareto_mes')) if (r.mes === mes && (!branch || r.sede_id === branch)) {
      const x = v[r.fk_product] = v[r.fk_product] || { unidades: 0, venta_neta_ht: 0, costo: 0, lineas_sin_costo: 0 };
      x.unidades += r.unidades; x.venta_neta_ht += r.venta_neta_ht; x.costo += r.costo; x.lineas_sin_costo += r.lineas_sin_costo;
    }
    const rows = table('productos').map(p => Object.assign({ fk_product: p.fk_product, ref: p.ref, producto: p.producto }, v[p.fk_product] || { unidades: 0, venta_neta_ht: 0, costo: 0, lineas_sin_costo: 0 }))
      .sort((a, b) => b.unidades - a.unidades || a.ref.localeCompare(b.ref, 'es', { sensitivity: 'base' }));
    const total = sum(rows, 'unidades'); let run = 0, vital = 0;
    for (const r of rows) { const before = run; run += r.unidades; r.participacion_pct = total ? 100 * r.unidades / total : 0; r.acumulado_pct = total ? 100 * run / total : 0; r.grupo_80 = total > 0 && r.unidades > 0 && before < 0.8 * total; if (r.grupo_80) vital++; }
    return { mes, rows, total, vital, vendidos: rows.filter(r => r.unidades > 0).length };
  }
  function abc(mes, branch, basis) {
    basis = basis === 'costo' ? 'costo' : 'ventas';
    const p = pareto(mes, branch);
    const st = {}; for (const s of table('stock_entidad')) if (!branch || s.sede_id === branch) st[s.fk_product] = (st[s.fk_product] || 0) + s.stock;
    let total = 0, missing = 0;
    const rows = p.rows.map(r => {
      const valor = basis === 'ventas' ? r.venta_neta_ht : (r.lineas_sin_costo ? null : r.costo);
      if (valor == null) missing++; else total += Math.max(0, valor);
      return Object.assign({}, r, { stock_actual: st[r.fk_product] || 0, valor_abc: valor });
    }).sort((a, b) => (a.valor_abc == null) - (b.valor_abc == null) || (b.valor_abc - a.valor_abc) || a.ref.localeCompare(b.ref));
    let run = 0; const groups = {}; for (const g of ['A', 'B', 'C', 'PENDIENTE']) groups[g] = { productos: 0, valor: 0, sin_stock: 0 };
    for (const r of rows) {
      if (r.valor_abc == null) { r.clase = 'PENDIENTE'; r.acumulado_abc = null; }
      else { const before = total ? 100 * run / total : 0, val = Math.max(0, r.valor_abc); r.clase = val <= 0 ? 'C' : (before < 80 ? 'A' : (before < 95 ? 'B' : 'C')); run += val; r.participacion_abc = total ? 100 * val / total : null; r.acumulado_abc = total ? 100 * run / total : null; }
      const g = groups[r.clase]; g.productos++; g.valor += Math.max(0, +r.valor_abc || 0); if (r.stock_actual <= 0) g.sin_stock++;
    }
    return { mes, basis, rows, groups, total, missing };
  }

  // ---------- Analítica predictiva (3.7.1.4, 3.7.4.2, 3.7.6.3) ----------
  // Métodos simples y explicables, elegidos por su error en una prueba retrospectiva de 28 días; no son modelos entrenados.
  function serieDiaria(branch, canal, hasta) {
    const meta = ds().meta, m = {};
    for (const f of table('facturas')) if ((!branch || f.sede_id === branch) && (!canal || f.canal === canal) && f.fecha <= hasta) {
      const x = m[f.fecha] = m[f.fecha] || { transacciones: 0, venta_neta_ht: 0 }; x.transacciones++; x.venta_neta_ht += f.venta_neta_ht;
    }
    const out = []; for (let d = meta.desde; d <= hasta; d = addDays(d, 1)) out.push(Object.assign({ fecha: d }, m[d] || { transacciones: 0, venta_neta_ht: 0 }));
    return out;
  }
  const METODOS = {
    promedio28: { nombre: 'Promedio de los últimos 28 días', f: (h) => mean(h.vals.slice(-28)) },
    semana4: { nombre: 'Mismo día de la semana (últimas 4 semanas)', f: (h, fecha) => { const w = new Date(ms(fecha)).getUTCDay(), v = []; for (let i = h.vals.length - 1; i >= 0 && i >= h.vals.length - 28; i--) if (new Date(ms(h.fechas[i])).getUTCDay() === w) v.push(h.vals[i]); return mean(v); } },
    anual: { nombre: 'Mismo día del año anterior × tendencia reciente', minimo: 364 + 28, f: (h, fecha) => {
      const idx = Object.create(null); h.fechas.forEach((d, i) => { idx[d] = i; });
      const ref = idx[addDays(fecha, -364)]; if (ref == null) return null;
      const n = h.vals.length, ahora = mean(h.vals.slice(n - 28)), antes = mean(h.vals.slice(n - 28 - 364, n - 364));
      return antes ? h.vals[ref] * ahora / antes : null; } }
  };
  function pronostico(branch, canal, hasta, campo, h) {
    h = h || 14; campo = campo || 'venta_neta_ht';
    const serie = serieDiaria(branch, canal, hasta), vals = serie.map(s => s[campo]), fechas = serie.map(s => s.fecha), B = 28;
    const prueba = {};
    for (const [k, m] of Object.entries(METODOS)) {
      if (m.minimo && vals.length - B < m.minimo) continue;
      const cut = vals.length - B, hist = { vals: vals.slice(0, cut), fechas: fechas.slice(0, cut) }, errs = [];
      for (let i = 0; i < B; i++) { const pred = m.f(hist, fechas[cut + i]); if (pred != null) errs.push({ real: vals[cut + i], pred }); }
      if (errs.length) prueba[k] = { nombre: m.nombre, mae: mean(errs.map(e => Math.abs(e.real - e.pred))), mape: mean(errs.filter(e => e.real).map(e => 100 * Math.abs(e.real - e.pred) / e.real)), residuos: errs.map(e => e.real - e.pred) };
    }
    const mejor = Object.keys(prueba).sort((a, b) => prueba[a].mae - prueba[b].mae)[0];
    const s = sd(prueba[mejor].residuos) || 0, hist = { vals, fechas }, fut = [];
    for (let i = 1; i <= h; i++) { const d = addDays(hasta, i); const p = METODOS[mejor].f(hist, d) ?? 0; fut.push({ fecha: d, valor: p, bajo: Math.max(0, p - 1.28 * s), alto: p + 1.28 * s }); }
    const total = sum(fut, 'valor'), anterior = sum(serie.slice(-h), campo), anio = sum(serie.filter(x => x.fecha > addYears(hasta, -1) && x.fecha <= addDays(addYears(hasta, -1), h)), campo);
    return { historia: serie.slice(-84), futuro: fut, metodo: mejor, prueba, total, total_bajo: Math.max(0, total - 1.28 * s * Math.sqrt(h)), total_alto: total + 1.28 * s * Math.sqrt(h), horizonte: h,
      ultimos: anterior, mismo_periodo_anio: anio || null, variacion_pct: ratio(sd(vals.slice(-56)), mean(vals.slice(-56))) };
  }
  function coberturaStock(branch, dias) { // consumo de los últimos 28 días hasta la fecha del saldo
    dias = dias || 14;
    const sdte = ds().meta.stock_date, desde = addDays(sdte, -27), cons = {};
    for (const l of table('lineas')) if (l.fecha >= desde && l.fecha <= sdte) cons[l.sede_id + '-' + l.fk_product] = (cons[l.sede_id + '-' + l.fk_product] || 0) + l.cantidad;
    return table('stock').filter(r => !branch || r.sede_id === branch).map(r => {
      const diario = (cons[r.sede_id + '-' + r.fk_product] || 0) / 28, cobertura = diario ? r.stock_actual / diario : null;
      return Object.assign({}, r, { consumo_diario: diario, dias_cobertura: cobertura, fecha_quiebre: cobertura == null ? null : addDays(sdte, Math.floor(cobertura)),
        reponer: Math.max(0, Math.ceil(diario * dias + r.minimo - r.stock_actual)), nivel: cobertura == null ? 'SIN_CONSUMO' : (cobertura < 7 ? 'URGENTE' : (cobertura < 14 ? 'PRONTO' : 'CUBIERTO')) });
    }).sort((a, b) => (a.dias_cobertura ?? 1e9) - (b.dias_cobertura ?? 1e9));
  }
  function riesgoClientes(branch, corte) {
    const compras = groupBy(table('facturas').filter(f => f.cliente_id != null && (!branch || f.sede_id === branch) && f.fecha <= corte), 'cliente_id');
    return Object.entries(compras).map(([cl, g]) => {
      const fechas = [...new Set(g.map(x => x.fecha))].sort(), gaps = fechas.slice(1).map((d, i) => daysBetween(fechas[i], d));
      const intervalo = median(gaps), recencia = daysBetween(fechas[fechas.length - 1], corte);
      let nivel = 'SIN_HISTORIAL';
      if (fechas.length >= 3 && intervalo) nivel = recencia >= 14 && recencia > 2 * intervalo ? 'ALTO' : (recencia >= 7 && recencia > 1.5 * intervalo ? 'MEDIO' : 'BAJO');
      return { cliente_id: +cl, compras: g.length, gasto_ht: sum(g, 'venta_neta_ht'), ultima: fechas[fechas.length - 1], intervalo_tipico: intervalo, recencia, nivel };
    });
  }
  function abandono(branch, corte) {
    // Solo clientes «vigentes»: los que no compran hace más de 180 días se informan aparte como ya perdidos.
    const actual = riesgoClientes(branch, corte), vig = actual.filter(r => r.recencia <= 180);
    const corteAnt = addDays(corte, -30), antes = riesgoClientes(branch, corteAnt).filter(r => r.recencia <= 180);
    const volvio = new Set(table('facturas').filter(f => f.cliente_id != null && (!branch || f.sede_id === branch) && f.fecha > corteAnt && f.fecha <= corte).map(f => f.cliente_id));
    const marcados = antes.filter(r => r.nivel === 'ALTO' || r.nivel === 'MEDIO'), noMarcados = antes.filter(r => r.nivel === 'BAJO');
    const cuenta = n => vig.filter(r => r.nivel === n).length;
    return { clientes: vig, perdidos: actual.length - vig.length, alto: cuenta('ALTO'), medio: cuenta('MEDIO'), bajo: cuenta('BAJO'), sin_historial: cuenta('SIN_HISTORIAL'),
      validacion: { corte: corteAnt, marcados: marcados.length, marcados_no_volvieron: marcados.filter(r => !volvio.has(r.cliente_id)).length,
        no_marcados: noMarcados.length, no_marcados_no_volvieron: noMarcados.filter(r => !volvio.has(r.cliente_id)).length } };
  }
  function escenario(c, p) { // 3.7.6.3: últimos 30 días hasta «hasta» como base; supuestos en %
    const base = ventas(context(addDays(c.to, -29), c.to, c.branch, c.canal, c.comparar, c.web)), k = x => 1 + (+x || 0) / 100;
    const porCanal = base.porCanal.map(g => {
      const n = g.transacciones * k(p.pedidos), t = g.ticket_neto_ht * k(p.ticket), neto = n * t;
      const costo = g.costo_producto_ht / g.transacciones * n * k(p.costo), canal = g.costo_canal_ht / g.transacciones * n * k(g.clave === 'DELIVERY' ? p.delivery : 0);
      return { canal: g.clave, base_neto: g.venta_neta_ht, base_contrib: g.contribucion_ht, neto, contribucion: neto - costo - canal };
    });
    return { base: { venta_neta_ht: base.venta_neta_ht, contribucion_ht: base.contribucion_ht, transacciones: base.transacciones }, porCanal, venta_neta_ht: sum(porCanal, 'neto'), contribucion_ht: sum(porCanal, 'contribucion') };
  }

  root.SBCalc = { context, previous, ventas, categorias, recurrencia, stock, quiebres, mermas, compras, capacidad, reclamos, satisfaccion, disponibilidad, alertas, web, estadoAl, potenciales,
    pareto, abc, pronostico, coberturaStock, abandono, escenario, table, reset, addDays, addYears, daysBetween, isoWeek, ratio, mean, CANALES };
})(typeof window !== 'undefined' ? window : globalThis);
