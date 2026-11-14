/* Interfaz del dashboard de reportes (reportes.php y prototipo). Parámetros en la URL con los nombres del módulo:
 * desde, hasta, sede, y además canal, comparar (anterior|anio), web (sim|real) y area. */
(function () {
  'use strict';
  function arrancar() {
  const C = window.SBCalc, K = window.SBCat, F = K.F, meta = window.SB_DATASET.meta;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const charts = [];
  const FMT = { money: F.money, money0: F.money0, pct: v => F.pct(v), pct3: v => F.pct(v, 3), n: v => F.n(v), n1: v => F.n(v, 1), n2: v => F.n(v, 2) };
  // Ejes: cifras cortas (S/ 4,5 mil) para que no se roten ni se encimen; el tooltip y la tabla muestran el valor exacto.
  const axisFmt = f => v => { if (f && f.startsWith('pct')) return F.n(v, 0) + ' %'; const a = Math.abs(v), pre = f && f.startsWith('money') ? 'S/ ' : '';
    return pre + (a >= 1e6 ? K.nf(v / 1e6, 1) + ' M' : a >= 1e3 ? K.nf(v / 1e3, a >= 1e4 ? 0 : 1) + ' mil' : K.nf(v, Number.isInteger(v) ? 0 : 1)); };
  const TABS = [...K.AREAS.map(a => ({ key: a.key, titulo: a.titulo, sub: a.sub })), { key: 'predictivo', titulo: 'Anticipar', sub: '¿Qué podría pasar?' }, { key: 'guia', titulo: 'Cómo leer', sub: 'Guía y glosario' }];

  const q = new URLSearchParams(location.search);
  const state = { desde: q.get('desde') || C.addDays(meta.hasta, -29), hasta: q.get('hasta') || meta.hasta, sede: +q.get('sede') || 0, area: q.get('area') || 'direccion',
    canal: q.get('canal') || '', comparar: q.get('comparar') || 'anterior', web: q.get('web') || 'sim', local: q.get('local') || '' };

  // ---------- filtros ----------
  const sel = $('#f-sede');
  for (const s of C.table('sedes')) sel.insertAdjacentHTML('beforeend', `<option value="${s.sede_id}">${esc(F.sede(s.sede_id))}</option>`);
  $('#f-desde').min = $('#f-hasta').min = meta.desde; $('#f-desde').max = $('#f-hasta').max = meta.hasta;
  // Accesos rápidos: meses y años disponibles en los datos (del más reciente al más antiguo).
  const preset = $('#f-preset'), años = [];
  for (let y = +meta.hasta.slice(0, 4); y >= +meta.desde.slice(0, 4); y--) años.push(y);
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const opts = [['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['365', 'Últimos 12 meses'], ['all', 'Todo el historial']]
    .concat(años.map(y => ['y' + y, 'Año ' + y + (y === +meta.hasta.slice(0, 4) ? ' (hasta el corte)' : '')]));
  for (let m = meta.hasta.slice(0, 7); m >= meta.desde.slice(0, 7); m = C.addDays(m + '-01', -1).slice(0, 7)) opts.push(['m' + m, MESES[+m.slice(5) - 1][0].toUpperCase() + MESES[+m.slice(5) - 1].slice(1) + ' ' + m.slice(0, 4)]);
  preset.innerHTML = '<option value="">Elegir…</option>' + opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  preset.addEventListener('change', () => {
    const v = preset.value; if (!v) return;
    const clip = d => d < meta.desde ? meta.desde : (d > meta.hasta ? meta.hasta : d);
    if (v === 'all') { state.desde = meta.desde; state.hasta = meta.hasta; }
    else if (v[0] === 'y') { state.desde = clip(v.slice(1) + '-01-01'); state.hasta = clip(v.slice(1) + '-12-31'); }
    else if (v[0] === 'm') { const m = v.slice(1); state.desde = clip(m + '-01'); state.hasta = clip(C.addDays(C.addDays(m + '-28', 4).slice(0, 7) + '-01', -1)); }
    else { state.hasta = meta.hasta; state.desde = clip(C.addDays(meta.hasta, -(+v - 1))); }
    preset.value = ''; render();
  });
  const fCanal = $('#f-canal'), fComp = $('#f-comparar'), fWeb = $('#f-web'), fLocal = $('#f-local');
  if (fLocal) for (const l of C.table('locales').filter(x => x.active)) fLocal.insertAdjacentHTML('beforeend', `<option value="${esc(l.code)}">${esc(l.label)}</option>`);
  function syncForm() { $('#f-desde').value = state.desde; $('#f-hasta').value = state.hasta; sel.value = state.sede; fCanal.value = state.canal; fComp.value = state.comparar; fWeb.value = state.web; if (fLocal) fLocal.value = state.local; }
  $('#sb-filters').addEventListener('submit', e => { e.preventDefault(); state.desde = $('#f-desde').value; state.hasta = $('#f-hasta').value; render(); });
  sel.addEventListener('change', () => { state.sede = +sel.value; render(); });
  fCanal.addEventListener('change', () => { state.canal = fCanal.value; render(); });
  fComp.addEventListener('change', () => { state.comparar = fComp.value; render(); });
  fWeb.addEventListener('change', () => { state.web = fWeb.value; render(); });
  if (fLocal) fLocal.addEventListener('change', () => { state.local = fLocal.value; render(); });

  // ---------- pestañas ----------
  $('#sb-tabs').innerHTML = TABS.map((t, i) => `<button type="button" role="tab" class="sb-tab" id="tab-${t.key}" data-area="${t.key}" aria-controls="sb-view"><b>${i < 3 ? (i + 1) + ' · ' : ''}${esc(t.titulo)}</b><small>${esc(t.sub)}</small></button>`).join('');
  $('#sb-tabs').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) { state.area = b.dataset.area; render(); } });
  $('#sb-tabs').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    const i = TABS.findIndex(t => t.key === state.area), n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    state.area = n.key; render(); $('#tab-' + n.key).focus();
  });

  // ---------- gráficos: Chart.js 3.7.1, la versión incluida en Dolibarr 24 (includes/nnnick/chartjs) ----------
  function chart(canvas, spec) {
    const fmt = FMT[spec.fmt] || FMT.n, horizontal = spec.type === 'hbar' || !!spec.horizontal, single = spec.series.length === 1;
    const ds = spec.series.map((s, i) => {
      const color = s.color || ['#0b6747', '#eb6834', '#1baf7a'][i];
      const base = { label: s.label, data: s.data, borderRadius: 4, borderSkipped: false };
      if (spec.type === 'line') return Object.assign(base, { borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: spec.labels.length > 40 ? 0 : 3, pointHoverRadius: 5, tension: 0.2 });
      return Object.assign(base, { backgroundColor: s.colors || color, maxBarThickness: 46, categoryPercentage: 0.8, barPercentage: 0.9 });
    });
    if (spec.metaLine != null) ds.push({ type: 'line', label: 'Meta propuesta (' + fmt(spec.metaLine) + ')', data: spec.labels.map(() => spec.metaLine), borderColor: '#898781', borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0 });
    const valueAxis = { beginAtZero: true, grid: { color: '#e1e0d9' }, ticks: { color: '#52514e', callback: axisFmt(spec.fmt) }, stacked: spec.type === 'stack' };
    if (spec.fmt && spec.fmt.startsWith('pct') && spec.metaLine == null && !spec.noMax) valueAxis.suggestedMax = 100;
    const catAxis = { grid: { display: false }, ticks: { color: '#52514e', autoSkip: !spec.rotate, maxRotation: spec.rotate ? 50 : 0, font: { size: spec.rotate ? 10 : 12 } }, stacked: spec.type === 'stack' };
    const c = new Chart(canvas, {
      type: spec.type === 'line' ? 'line' : 'bar', data: { labels: spec.labels, datasets: ds },
      options: { indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: spec.type === 'line' ? 'index' : 'nearest', intersect: spec.type !== 'line', axis: horizontal ? 'y' : 'x' },
        scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
        plugins: { legend: { display: !single || spec.metaLine != null, position: 'bottom', labels: { boxWidth: 12, color: '#21372f' } },
          tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ' + fmt(ctx.parsed[horizontal ? 'x' : 'y']), afterLabel: ctx => (spec.extra && ctx.datasetIndex === 0 ? spec.extra[ctx.dataIndex] : '') } } } }
    });
    charts.push(c); return c;
  }
  function chartCard(spec, cls) {
    const id = 'ch' + Math.random().toString(36).slice(2, 8);
    const legend = spec.legend ? `<div class="sb-legend">${spec.legend.map(([col, t]) => `<span><i style="background:${col}"></i>${esc(t)}</span>`).join('')}</div>` : '';
    const body = spec.empty ? `<p class="sb-note">${esc(spec.nota || 'Sin datos')}</p>` : `<div class="sb-canvas ${cls || ''}"><canvas id="${id}" role="img" aria-label="${esc(spec.titulo || spec.series[0].label)}. Los valores exactos están en la tabla del reporte."></canvas></div>${legend}`;
    return { html: `<div class="sb-card"><h3>${esc(spec.titulo || '')}</h3>${spec.nota && !spec.empty ? `<p class="sb-note">${esc(spec.nota)}</p>` : ''}${body}</div>`, mount: () => spec.empty || chart(document.getElementById(id), spec) };
  }

  // ---------- piezas ----------
  function kpiHtml(k, i) {
    const st = k.estado ? `<span class="sb-status sb-st-${k.estado.cls}">${esc(k.estado.txt)}</span>` : '';
    const dl = k.delta ? `<span class="sb-delta sb-delta-${k.delta.cls}">${esc(k.delta.txt)}</span>` : '';
    const info = k.info ? `<button type="button" class="sb-info" aria-expanded="false" aria-controls="kinfo${i}" title="¿Qué significa?">i</button>` : '';
    const panel = k.info ? `<dl class="sb-info-panel" id="kinfo${i}" hidden><dt>Qué mide</dt><dd>${esc(k.info.mide)}</dd><dt>Cómo se calcula</dt><dd>${esc(k.info.calculo)}</dd><dt>Fuente en Dolibarr</dt><dd>${esc(k.info.fuente)}</dd><dt>Cuidado</dt><dd>${esc(k.info.ojo)}</dd></dl>` : '';
    return `<article class="sb-kpi${k.pendiente ? ' sb-pending' : ''}"><div class="sb-kpi-label"><span>${esc(k.label)}</span>${info}</div><div class="sb-kpi-value">${esc(k.valor)}</div>${st}<div class="sb-kpi-sub">${esc(k.sub || '')}</div>${dl}${panel}</article>`;
  }
  function tableHtml(t) {
    const fmt = (v, f) => f ? (FMT[f] || FMT.n)(v) : esc(v);
    return `<div class="sb-table-wrap"><table class="sb-table"><thead><tr>${t.cols.map(c => `<th class="${c[2] ? 'n' : ''}">${esc(c[1])}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${t.cols.map(c => `<td class="${c[2] ? 'n' : ''}">${fmt(r[c[0]], c[2])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${t.cols.length}">Sin registros en el período.</td></tr>`}</tbody></table></div>`;
  }
  function csv(t, name) {
    const cell = v => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '﻿' + [t.cols.map(c => c[1]), ...t.rows.map(r => t.cols.map(c => typeof r[c[0]] === 'number' ? String(Math.round(r[c[0]] * 100) / 100).replace('.', ',') : r[c[0]]))].map(r => r.map(cell).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function reportHtml(id, c, p, mounts) {
    const def = K.R[id], r = def.compute(c, p), rid = 'rep-' + id.replace(/\./g, '-');
    const st = r.estado ? ` <span class="sb-status sb-st-${r.estado.cls}">${esc(r.estado.txt)}</span>` : '';
    let chartPart = '';
    if (r.chart) { const cc = chartCard(Object.assign({ titulo: '' }, r.chart)); chartPart = cc.html; mounts.push({ rid, fn: cc.mount }); }
    const label = def.propuesto ? 'Nuevo ' + id : id === 'PARETO' ? 'Pareto' : id === 'ABC' ? 'ABC' : id;
    const html = `<details class="sb-report${def.propuesto ? ' sb-proposed' : ''}" id="${rid}"><summary><span class="sb-rid">${esc(label)}</span><span class="sb-rtitle">${esc(def.titulo)}</span><span class="sb-rval">${esc(r.valor)}${st}</span><span class="sb-chev" aria-hidden="true">›</span></summary>
      <div class="sb-rbody"><div class="sb-explain"><p><b>Qué vemos.</b> ${esc(r.vemos)}</p><p><b>Qué deducimos.</b> ${esc(r.deducimos)}</p><p class="sb-decision"><b>Decisión sugerida:</b> ${esc(def.decision)}</p>
      ${r.nota ? `<p class="sb-source">${esc(r.nota)}</p>` : ''}<p class="sb-source">Fuente: ${esc(def.vista)}${def.meta ? ' · ' + esc(K.METAS[def.meta].texto) : ''}</p></div>
      <div>${chartPart}</div>${r.tabla ? `<div class="sb-rtable">${tableHtml(r.tabla)}<div class="sb-row-actions"><button type="button" class="sb-btn" data-csv="${esc(id)}">Descargar CSV</button></div></div>` : ''}</div></details>`;
    return { html, tabla: r.tabla };
  }

  // ---------- vistas ----------
  function areaView(a, c, p) {
    const mounts = [], tables = {};
    const kp = a.kpis(c, p), lec = a.lectura(c, p), ch = a.charts(c, p).map(s => chartCard(s));
    const reps = a.reportes.map(id => { const r = reportHtml(id, c, p, mounts); tables[id] = r.tabla; return r.html; });
    $('#sb-view').innerHTML = `<div class="sb-area-head"><span class="sb-type sb-type-desc">Analítica descriptiva · qué pasó</span><h2>${esc(a.titulo)}</h2><p>${esc(a.pregunta)}</p></div>
      <section class="sb-readout" aria-label="Lectura rápida"><h3>Lo que podemos deducir (lectura de 30 segundos)</h3><ol>${lec.map(l => `<li>${esc(l.t)}<span class="sb-why">Base: ${esc(l.base)}</span></li>`).join('')}</ol></section>
      <section class="sb-kpis" aria-label="Indicadores principales">${kp.map(kpiHtml).join('')}</section>
      <section class="sb-charts">${ch.map(x => x.html).join('')}</section>
      <section class="sb-reports"><h3 class="sb-section">Reportes de esta área (${a.reportes.length})</h3><p>Abra un reporte para ver qué muestra, qué se deduce, la decisión sugerida, el detalle y su CSV. Mismos IDs que en Dolibarr.</p>${reps.join('')}</section>`;
    ch.forEach(x => x.mount());
    // los gráficos de reportes se dibujan al abrirlos (más rápido y sin medir tamaños ocultos)
    for (const m of mounts) { const d = document.getElementById(m.rid); let done = false; d.addEventListener('toggle', () => { if (d.open && !done) { done = true; m.fn(); } }); }
    bindCommon(tables);
  }
  function bindCommon(tables) {
    $('#sb-view').querySelectorAll('.sb-info').forEach(b => b.addEventListener('click', () => { const p = document.getElementById(b.getAttribute('aria-controls')); p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); }));
    $('#sb-view').querySelectorAll('[data-csv]').forEach(b => b.addEventListener('click', () => csv(tables[b.dataset.csv], 'reporte_' + b.dataset.csv + '_' + state.desde + '_' + state.hasta + '_sede' + state.sede + (state.canal ? '_' + state.canal : ''))));
  }

  function predictiveView(c) {
    const horizonte = +state.horizonte || 14, campo = state.campo || 'venta_neta_ht', fmt = campo === 'venta_neta_ht' ? F.money : v => F.n(v, 1), fmt0 = campo === 'venta_neta_ht' ? F.money0 : v => F.n(v, 0);
    const fc = C.pronostico(c.branch, c.canal, c.to, campo, horizonte), pr = fc.prueba[fc.metodo], nH = horizonte;
    const cob = C.coberturaStock(c.branch, 14), urg = cob.filter(r => r.nivel === 'URGENTE'), pronto = cob.filter(r => r.nivel === 'PRONTO');
    const ab = C.abandono(c.branch, c.to), val = ab.validacion;
    const sc = state.esc || { pedidos: 0, ticket: 0, costo: 0, delivery: 0 };
    const recortado = c.to !== meta.hasta;
    const flat = fc.variacion_pct != null && fc.variacion_pct < 8;
    const tablesP = {
      cob: { cols: [['sede', 'Sede'], ['producto', 'Producto'], ['stock', 'Stock', 'n'], ['minimo', 'Mínimo', 'n'], ['consumo', 'Consumo diario', 'n2'], ['dias', 'Días de cobertura', 'n1'], ['quiebre', 'Se agotaría'], ['reponer', 'Reponer (14 días)', 'n'], ['nivel', 'Prioridad']],
        rows: cob.map(r => ({ sede: F.sede(r.sede_id), producto: F.prod(r.fk_product), stock: r.stock_actual, minimo: r.minimo, consumo: r.consumo_diario, dias: r.dias_cobertura, quiebre: r.dias_cobertura === 0 ? 'Ya agotado' : F.date(r.fecha_quiebre), reponer: r.reponer, nivel: F.nivel(r.nivel) })) },
      riesgo: { cols: [['cliente', 'Cliente'], ['compras', 'Compras', 'n'], ['ultima', 'Última compra'], ['intervalo', 'Compra cada (días)', 'n1'], ['recencia', 'Días sin comprar', 'n'], ['nivel', 'Riesgo']],
        rows: ab.clientes.sort((a, b) => b.recencia / (b.intervalo_tipico || 1) - a.recencia / (a.intervalo_tipico || 1)).slice(0, 15).map(r => ({ cliente: F.cliente(r.cliente_id), compras: r.compras, ultima: F.date(r.ultima), intervalo: r.intervalo_tipico, recencia: r.recencia, nivel: F.nivel(r.nivel) })) }
    };
    $('#sb-view').innerHTML = `<div class="sb-area-head"><span class="sb-type sb-type-pred">Analítica predictiva · qué podría pasar</span><h2>Anticipar</h2><p>Estimaciones a partir de la historia hasta el corte (${F.date(c.to)}). Son proyecciones con margen de error, no datos registrados.</p></div>
      <div class="sb-callout"><b>Cómo leer esta sección.</b> Cada estimación indica el método, cuánto se equivocó al probarlo con días ya conocidos y un rango probable. Se usan métodos sencillos y explicables (promedios y reglas), no modelos entrenados.${flat ? ' La muestra sintética es muy regular (18 ventas diarias, sin efecto del día de la semana), por eso las proyecciones salen casi planas; con ventas reales el mismo cálculo mostrará más variación.' : ''}${recortado ? ' Usted movió el corte: así puede comparar lo estimado con lo que realmente pasó después.' : ''}</div>

      <section class="sb-pred-grid">
        <div class="sb-card"><h3>3.7.1.4 · Demanda de los próximos ${nH} días</h3>
          <p class="sb-note">Últimos 84 días reales (línea verde) y estimación (línea naranja punteada) con su rango probable (franja).${c.canal ? ' Solo canal ' + esc(F.canal(c.canal)) + '.' : ''}</p>
          <label class="sb-note">Medir: <select id="p-campo"><option value="venta_neta_ht"${campo === 'venta_neta_ht' ? ' selected' : ''}>Venta neta (S/)</option><option value="transacciones"${campo === 'transacciones' ? ' selected' : ''}>Número de ventas</option></select>
            Horizonte: <select id="p-h"><option value="14"${nH === 14 ? ' selected' : ''}>14 días</option><option value="30"${nH === 30 ? ' selected' : ''}>30 días</option></select></label>
          <div class="sb-canvas sb-canvas-tall"><canvas id="p-chart" role="img" aria-label="Historia y pronóstico de demanda. Valores en el texto adjunto."></canvas></div></div>
        <div class="sb-card"><h3>Resultado</h3>
          <div class="sb-mini"><div><b>${esc(fmt0(fc.total))}</b><span>esperado en ${nH} días</span></div><div><b>${esc(fmt0(fc.total_bajo))}</b><span>escenario bajo</span></div><div><b>${esc(fmt0(fc.total_alto))}</b><span>escenario alto</span></div></div>
          <p><b>Qué estimamos.</b> Entre el ${F.date(fc.futuro[0].fecha)} y el ${F.date(fc.futuro[nH - 1].fecha)} se esperan unos ${esc(fmt(fc.total))}${campo === 'venta_neta_ht' ? ' de venta neta' : ' ventas'} (rango probable ${esc(fmt(fc.total_bajo))} – ${esc(fmt(fc.total_alto))}, ≈ 80 % de confianza). Como referencia: los últimos ${nH} días sumaron ${esc(fmt(fc.ultimos))}${fc.mismo_periodo_anio ? ` y las mismas fechas del año anterior ${esc(fmt(fc.mismo_periodo_anio))}` : ''}.</p>
          <p><b>¿Qué tan confiable?</b> Se probaron ${Object.keys(fc.prueba).length} métodos escondiendo los últimos 28 días reales; el elegido («${esc(pr.nombre)}») se equivocó en promedio ${F.pct(pr.mape)} por día.</p>
          ${tableHtml({ cols: [['m', 'Método probado'], ['mape', 'Error diario', 'pct']], rows: Object.values(fc.prueba).map(x => ({ m: x.nombre + (x === pr ? ' ✓ elegido' : ''), mape: x.mape })) })}
          <p class="sb-decision"><b>Uso sugerido:</b> ${esc(K.DECISION['3.7.1.4'])} Útil para planificar compras y turnos; no reemplaza el juicio del responsable.</p></div>
      </section>

      <section class="sb-card" style="margin-bottom:14px"><h3>¿Cuándo se agotaría cada producto? (cobertura de stock)</h3>
        <p class="sb-note">Saldo al ${F.date(meta.stock_date)} ÷ consumo diario promedio de los 28 días previos. Supone que se sigue vendiendo al mismo ritmo y que no llegan compras.</p>
        <div class="sb-mini"><div><b>${urg.length}</b><span>urgentes: se agotan en menos de 7 días</span></div><div><b>${pronto.length}</b><span>pronto: entre 7 y 14 días</span></div><div><b>${cob.filter(r => r.nivel === 'CUBIERTO').length}</b><span>cubiertos por 14 días o más</span></div></div>
        <p><b>Qué deducimos.</b> ${urg.length ? `Hay ${urg.length} combinaciones producto–sede que se agotarían antes del ${F.date(C.addDays(meta.stock_date, 7))}; la primera es ${esc(F.prod(urg[0].fk_product))} en ${esc(F.sede(urg[0].sede_id))}. Reponer la cantidad sugerida cubre 14 días de venta más el mínimo.` : 'Ningún producto se agotaría en la próxima semana al ritmo actual.'}</p>
        ${tableHtml(tablesP.cob)}<div class="sb-row-actions"><button type="button" class="sb-btn" data-csv="cob">Descargar CSV</button></div></section>

      <section class="sb-pred-grid">
        <div class="sb-card"><h3>3.7.4.2 · Riesgo de abandono de clientes</h3>
          <p class="sb-note">Regla: un cliente con 3 o más compras está en riesgo <b>alto</b> si lleva más del doble de su intervalo habitual sin comprar (y al menos 14 días), y <b>medio</b> si lleva más de 1,5 veces (y al menos 7 días).</p>
          <div class="sb-mini"><div><b>${ab.alto}</b><span>riesgo alto</span></div><div><b>${ab.medio}</b><span>riesgo medio</span></div><div><b>${ab.bajo}</b><span>riesgo bajo</span></div></div>
          <p class="sb-note">Se evalúan los clientes que compraron en los últimos 180 días; ${ab.perdidos} clientes que no compran hace más tiempo ya se consideran perdidos y no se cuentan aquí.</p>
          <p><b>Prueba de la regla.</b> Aplicada al ${F.date(val.corte)}, marcó ${val.marcados} ${val.marcados === 1 ? 'cliente' : 'clientes'} en riesgo; de ellos ${val.marcados_no_volvieron} no ${val.marcados_no_volvieron === 1 ? 'volvió' : 'volvieron'} en los 30 días siguientes. De los ${val.no_marcados} que consideró seguros, ${val.no_marcados_no_volvieron} no ${val.no_marcados_no_volvieron === 1 ? 'volvió' : 'volvieron'}.</p>
          <p><b>Qué deducimos.</b> ${ab.alto + ab.medio ? `Hay ${ab.alto + ab.medio} clientes para contactar con una acción acotada (por ejemplo, un cupón) y medir si vuelven.${val.marcados ? ` En la prueba, ${F.pct(C.ratio(val.marcados_no_volvieron, val.marcados), 0)} de los marcados efectivamente no volvió, frente a ${F.pct(C.ratio(val.no_marcados_no_volvieron, val.no_marcados), 0)} de los no marcados: la regla separa bien a quienes se van.` : ''}` : 'Hoy ningún cliente muestra señales de abandono: todos compran a su ritmo habitual.'}</p>
          <p class="sb-decision"><b>Uso sugerido:</b> ${esc(K.DECISION['3.7.4.2'])}</p>
          ${tableHtml(tablesP.riesgo)}</div>
        <div class="sb-card"><h3>3.7.6.3 · Simulación de escenarios</h3>
          <p class="sb-note">Base: últimos 30 días hasta el corte. Mueva los supuestos y vea el efecto en 30 días.</p>
          <div class="sb-sliders">
            ${[['pedidos', 'Cambio en número de ventas'], ['ticket', 'Cambio en ticket (precio o mezcla)'], ['costo', 'Cambio en costo de productos'], ['delivery', 'Cambio en comisión de Delivery']].map(([k, l]) => `<label>${l}: <output id="o-${k}">${sc[k] > 0 ? '+' : ''}${sc[k]} %</output><input type="range" min="-30" max="30" step="1" value="${sc[k]}" data-esc="${k}" aria-label="${l}"></label>`).join('')}
          </div>
          <div id="p-esc"></div>
          <p class="sb-decision"><b>Uso sugerido:</b> ${esc(K.DECISION['3.7.6.3'])} Es un cálculo con los supuestos que usted elige, no un pronóstico.</p></div>
      </section>`;

    // gráfico de pronóstico: historia + estimación + rango (3 series en un solo eje)
    const labels = fc.historia.map(h => h.fecha).concat(fc.futuro.map(f => f.fecha)).map(d => F.date(d).slice(0, 5));
    const nHist = fc.historia.length, pad = n => Array(n).fill(null);
    const last = fc.historia[nHist - 1][campo];
    charts.push(new Chart(document.getElementById('p-chart'), { type: 'line',
      data: { labels, datasets: [
        { label: 'Real', data: fc.historia.map(h => h[campo]).concat(pad(nH)), borderColor: '#0b6747', backgroundColor: '#0b6747', borderWidth: 2, pointRadius: 0, tension: 0.2 },
        { label: 'Rango alto', data: pad(nHist - 1).concat([last], fc.futuro.map(f => f.alto)), borderColor: 'transparent', pointRadius: 0, fill: false },
        { label: 'Rango probable', data: pad(nHist - 1).concat([last], fc.futuro.map(f => f.bajo)), borderColor: 'transparent', backgroundColor: 'rgba(217,121,25,.18)', pointRadius: 0, fill: '-1' },
        { label: 'Estimado', data: pad(nHist - 1).concat([last], fc.futuro.map(f => f.valor)), borderColor: '#d97919', backgroundColor: '#d97919', borderDash: [6, 4], borderWidth: 2, pointRadius: 0 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 10, maxRotation: 0, color: '#52514e' } }, y: { beginAtZero: true, grid: { color: '#e1e0d9' }, ticks: { color: '#52514e', callback: axisFmt(campo === 'venta_neta_ht' ? 'money' : 'n') } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, filter: i => i.text !== 'Rango alto' } }, tooltip: { filter: i => i.dataset.label !== 'Rango alto' && i.raw != null, callbacks: { label: x => x.dataset.label + ': ' + fmt(x.raw) } } } } }));
    $('#p-campo').addEventListener('change', e => { state.campo = e.target.value; render(); });
    $('#p-h').addEventListener('change', e => { state.horizonte = +e.target.value; render(); });

    function drawEsc() {
      const r = C.escenario(c, sc), dv = r.venta_neta_ht - r.base.venta_neta_ht, dc = r.contribucion_ht - r.base.contribucion_ht;
      const s = v => Math.abs(v) < 0.005 ? 'sin cambio' : (v > 0 ? '+' : '−') + F.money(Math.abs(v));
      $('#p-esc').innerHTML = `<div class="sb-mini"><div><b>${esc(F.money0(r.venta_neta_ht))}</b><span>venta neta (${esc(s(dv))})</span></div><div><b>${esc(F.money0(r.contribucion_ht))}</b><span>contribución (${esc(s(dc))})</span></div><div><b>${esc(F.pct(C.ratio(r.contribucion_ht, r.venta_neta_ht)))}</b><span>contribución / venta</span></div></div>
        <p><b>Lectura.</b> Base de los últimos 30 días: venta ${esc(F.money0(r.base.venta_neta_ht))} y contribución ${esc(F.money0(r.base.contribucion_ht))}. ${Math.abs(dc) < 1 ? 'Sin cambios en los supuestos.' : `Con estos supuestos la contribución ${dc > 0 ? 'sube' : 'baja'} ${esc(F.money0(Math.abs(dc)))} (${esc(F.pct(Math.abs(C.ratio(dc, r.base.contribucion_ht))))}).`}</p>`;
    }
    $('#sb-view').querySelectorAll('[data-esc]').forEach(inp => inp.addEventListener('input', () => { sc[inp.dataset.esc] = +inp.value; state.esc = sc; $('#o-' + inp.dataset.esc).textContent = (inp.value > 0 ? '+' : '') + inp.value + ' %'; drawEsc(); }));
    drawEsc();
    bindCommon(tablesP);
  }

  function guideView() {
    const areas = K.AREAS.map(a => `<li><b>${esc(a.titulo)}</b>: ${esc(a.pregunta)} <span class="sb-why">Reportes: ${a.reportes.map(id => K.R[id].propuesto ? 'nuevo ' + id : id).join(', ')}</span></li>`).join('');
    $('#sb-view').innerHTML = `<div class="sb-area-head"><h2>Cómo leer este dashboard</h2><p>Tres pasos, siempre en el mismo orden.</p></div>
      <section class="sb-steps">
        <div class="sb-step"><b class="sb-num">1</b><b>Qué pasó</b><p>Las 4 tarjetas de cada área muestran el valor del período, si está en meta (semáforo) y cómo cambió frente al período anterior o a las mismas fechas del año anterior («Comparar con»). El botón <b>i</b> explica qué mide y de dónde sale.</p></div>
        <div class="sb-step"><b class="sb-num">2</b><b>Qué deducimos</b><p>El recuadro «Lo que podemos deducir» traduce los números a frases con su base. Cada reporte desplegable trae «Qué vemos», «Qué deducimos» y la decisión sugerida que ya está en Dolibarr.</p></div>
        <div class="sb-step"><b class="sb-num">3</b><b>Qué podría pasar</b><p>La pestaña «Anticipar» proyecta demanda, cobertura de stock y riesgo de abandono, y permite simular escenarios. Siempre dice cuánto se equivocó el método al probarlo.</p></div>
      </section>
      <section class="sb-readout"><h3>Las tres áreas</h3><ol>${areas}</ol></section>
      <section class="sb-card"><h3>Glosario</h3><dl class="sb-glossary">
        <dt>Venta neta (sin IGV)</dt><dd>Lo facturado sin el impuesto. Facturado no significa cobrado.</dd>
        <dt>Contribución</dt><dd>Venta neta menos costo de producto, comisión y empaque. No es utilidad neta.</dd>
        <dt>Ticket promedio</dt><dd>Venta total ÷ número de ventas.</dd>
        <dt>Puntualidad</dt><dd>Pedidos entregados dentro del tiempo prometido ÷ pedidos evaluables.</dd>
        <dt>OTIF</dt><dd>«On time, in full»: órdenes de compra recibidas completas y a tiempo ÷ órdenes que debían llegar.</dd>
        <dt>CSAT</dt><dd>Respuestas con nota 4 o 5 ÷ respuestas recibidas.</dd>
        <dt>Pareto</dt><dd>Ordena productos de más a menos vendidos para ver cuántos explican el 80 % de las unidades.</dd>
        <dt>ABC</dt><dd>A = productos que suman ~80 % del valor, B el siguiente 15 %, C el resto. Sirve para decidir cuánto control dar a cada producto.</dd>
        <dt>Cliente potencial</dt><dd>Persona registrada en la tienda web que todavía no tiene una compra pagada. Caliente si intentó comprar en los últimos 30 días, tibio si fue hace 31–90 días o se registró hace poco, frío el resto.</dd>
        <dt>Disponibilidad</dt><dd>Tiempo en que el sistema respondió ÷ tiempo observado.</dd>
        <dt>Semáforo</dt><dd>Verde en meta, ámbar bajo meta, rojo crítico. Las metas son propuestas para que el grupo las apruebe: ${esc(Object.values(K.METAS).map(m => m.texto).join(' · '))}.</dd>
      </dl></section>
      <section class="sb-card" style="margin-top:14px"><h3>De dónde salen los datos</h3>
        <p>Cohorte académica <b>${esc(meta.lote)}</b> con su extensión 2025–2026: ${C.table('sedes').length} sedes ficticias, ${F.date(meta.desde)}–${F.date(meta.hasta)}, consultada en modo lectura el ${esc(meta.generado.slice(0, 16).replace('T', ' '))}. ${esc(meta.aviso)} Las facturas sintéticas no tienen pago. Stock y lotes son saldos actuales. Pareto y ABC usan todas las facturas válidas de la entidad, como en el módulo.</p>
        <p><b>Filtros.</b> Fechas (hasta 800 días) o un acceso rápido por mes o año; sede; canal (Tienda, Recojo, Delivery, Web: afecta ventas, entregas, clientes, satisfacción y reclamos, no el stock ni las compras); comparación con el período anterior o con el mismo período del año anterior; el local web (departamento elegido al comprar en la tienda) y la fuente de los reportes web: simulación académica u operación real de la tienda.</p>
        <p>Cada reporte conserva su ID y su vista SQL (<code>sbpe_r_*</code>); los reportes 21–24 leen <code>sbpe_web_*</code> (con el local que eligió el comprador) o, en «Operación real», <code>llx_demomercadopago_sale</code> sin datos personales. Las consultas son de solo lectura.</p></section>`;
  }

  function render() {
    charts.splice(0).forEach(ch => ch.destroy());
    const c = C.context(state.desde, state.hasta, state.sede, state.canal, state.comparar, state.web, state.local), p = C.previous(c);
    state.desde = c.from; state.hasta = c.to; syncForm();
    const u = new URLSearchParams(location.search); Object.entries({ desde: state.desde, hasta: state.hasta, sede: state.sede, canal: state.canal, comparar: state.comparar, web: state.web, local: state.local, area: state.area }).forEach(([k, v]) => u.set(k, v));
    history.replaceState(null, '', '?' + u);
    TABS.forEach(t => $('#tab-' + t.key).setAttribute('aria-selected', String(t.key === state.area)));
    $('#sb-context').innerHTML = (c.error ? `<span class="sb-error">${esc(c.error)}</span> ` : '') + `Período: <b>${F.date(c.from)} – ${F.date(c.to)}</b> (${c.days} días) · ${state.sede ? 'Sede ' + esc(F.sede(state.sede)) : 'Todas las sedes'} · ${c.canal ? 'Canal ' + esc(F.canal(c.canal)) : 'Todos los canales'} · comparado con ${F.date(p.from)} – ${F.date(p.to)}${c.comparar === 'anio' ? ' (año anterior)' : ''} · datos web: ${c.web === 'real' ? 'operación real' : 'simulación'}${c.local ? ' · local web ' + esc(F.local(c.local)) : ''} · PEN, sin IGV.`;
    $('#sb-badge').textContent = 'Datos sintéticos · ' + F.date(meta.desde) + ' – ' + F.date(meta.hasta);
    if (state.area === 'predictivo') predictiveView(c);
    else if (state.area === 'guia') guideView();
    else areaView(K.AREAS.find(a => a.key === state.area) || K.AREAS[0], c, p);
    $('#sb-foot').textContent = `Prototipo académico. ${meta.aviso} Datos exportados el ${meta.generado.slice(0, 10)}; no se modificó la base.`;
  }
  render();
  }
  // En Dolibarr los datos llegan por reportes.php?datos=1; en el prototipo vienen en datos/dataset.js.
  if (window.SB_DATASET) arrancar();
  else if (window.SB_DATASET_URL) {
    const v = document.getElementById('sb-view'); if (v) v.innerHTML = '<p class="sb-note">Cargando datos de Dolibarr…</p>';
    fetch(window.SB_DATASET_URL, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(d => { window.SB_DATASET = d; arrancar(); })
      .catch(e => { if (v) v.innerHTML = '<p class="sb-error">No se pudieron cargar los datos (' + String(e.message).replace(/[<>&]/g, '') + '). Recargue la página.</p>'; });
  }
})();
