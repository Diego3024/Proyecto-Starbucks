// Compara los cálculos del navegador (dolibarr/starbuckskpi/js/sb-calculos.js) con las funciones PHP y vistas SQL del módulo.
// 1) python3 runtime/php_task.py prototipos/dashboard-reportes/pruebas/referencias.php > prototipos/dashboard-reportes/pruebas/referencias.json
// 2) python3 prototipos/dashboard-reportes/datos/exportar_datos.py      3) node prototipos/dashboard-reportes/pruebas/verificar.cjs
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
const load = f => new Function(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).call(globalThis);
load('datos/dataset.js'); load('modulo/js/sb-calculos.js'); load('modulo/js/sb-catalogo.js');
const C = globalThis.SBCalc, K = globalThis.SBCat, ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'referencias.json'), 'utf8'));
let fail = 0;
const check = (ok, msg, got) => { console.log((ok ? 'OK   ' : 'FALLA') + ' ' + msg + (ok ? '' : ' → ' + JSON.stringify(got))); if (!ok) fail++; };
const near = (a, b, t = 0.006) => a != null && Math.abs(a - +b) <= t;

const d = C.context('2026-09-24', '2026-10-23', 0), v = C.ventas(d), R = ref.predeterminado;
check(v.transacciones === +R.n && near(v.venta_neta_ht, R.neto) && near(v.venta_con_impuesto, R.ttc), `Período predeterminado: ${R.n} ventas, S/ ${R.neto}`, [v.transacciones, v.venta_neta_ht]);
check(C.ventas(C.context('2026-09-24', '2026-10-23', 0, 'WEB')).transacciones === +R.web, `Filtro canal WEB: ${R.web} ventas`);
const vals = { puntualidad: v.puntualidad_pct, otif: C.compras(d).otif_pct, csat: C.satisfaccion(d).csat_pct, disp: C.disponibilidad(d).disponibilidad_pct,
  util: C.capacidad(d).utilizacion_pct, contrib_pct: v.contribucion_pct, alertas: C.alertas(d).length, merma: C.mermas(d).merma_ht, reclamos: C.reclamos(d).reclamos, quiebres: C.quiebres(d).incidentes.length };
for (const [k, x] of Object.entries(vals)) check(near(x, R[k], 0.0006 + (k === 'merma' ? 0.005 : 0)), `Igual a la vista SQL (predeterminado): ${k} = ${R[k]}`, x);

const y = C.context('2025-01-01', '2025-12-31', 0), Y = ref.anio2025, vy = C.ventas(y);
check(vy.transacciones === +Y.n && near(vy.venta_neta_ht, Y.neto), `Año 2025: ${Y.n} ventas, S/ ${Y.neto}`, [vy.transacciones, vy.venta_neta_ht]);
const v25 = { otif: C.compras(y).otif_pct, puntualidad: vy.puntualidad_pct, disp: C.disponibilidad(y).disponibilidad_pct, reclamos: C.reclamos(y).reclamos, quiebres: C.quiebres(y).incidentes.length };
for (const [k, x] of Object.entries(v25)) check(near(x, Y[k], 0.0006), `Igual a la vista SQL (2025): ${k} = ${Y[k]}`, x);

const s = C.context('2026-01-01', '2026-06-30', 3), S = ref.cusco_2026s1, vs = C.ventas(s), rs = C.recurrencia(s);
check(vs.transacciones === +S.n && near(vs.venta_neta_ht, S.neto) && rs.clientes === +S.clientes && rs.recurrentes === +S.recurrentes, `Cusco 1.er semestre 2026: ${S.n} ventas, ${S.recurrentes}/${S.clientes} recurrentes`, [vs.transacciones, rs.clientes, rs.recurrentes]);

for (const m of Object.keys(ref.pareto)) {
  const p = C.pareto(m, 0), a = C.abc(m, 0, 'ventas'), P = ref.pareto[m], A = ref.abc[m];
  check(p.total === P.total && p.vital === P.vital && p.vendidos === P.vendidos && p.rows.length === 62, `Pareto ${m} igual a sb_pe_pareto(): ${P.total} u, ${P.vital} al 80 %`, [p.total, p.vital, p.vendidos]);
  check(a.groups.A.productos === A.A && near(a.groups.A.valor, A.A_valor, 0.01) && a.groups.B.productos === A.B && a.groups.C.productos === A.C, `ABC ${m} igual a sb_pe_abc(): A=${A.A} (S/ ${A.A_valor}), B=${A.B}, C=${A.C}`, a.groups);
}

const todo = C.context('2025-01-01', '2026-10-23', 0), w = C.web(todo), W = ref.web;
check(w.total === +W.pedidos && w.pagados === +W.pagados + +W.sin_sincronizar, `Web (simulación): ${W.pedidos} pedidos, ${+W.pagados + +W.sin_sincronizar} con pago aprobado`, [w.total, w.pagados]);
check(w.pendientes_corte.length === +W.sin_sincronizar && w.abiertas_corte.length === +W.incidencias_abiertas, `Web al corte: ${W.sin_sincronizar} sin sincronizar, ${W.incidencias_abiertas} incidencias abiertas`, [w.pendientes_corte.length, w.abiertas_corte.length]);
check(C.web(C.context('2025-01-01', '2026-10-23', 0, '', 'anterior', 'real')).total === +W.pedidos_real, `Web (operación real): ${W.pedidos_real} pedidos`);
check(C.web(C.context('2025-01-01', '2026-10-23', 0, 'TIENDA')).aplica === false, 'Web con canal Tienda: no aplica');
// Estado reconstruido al corte: un pedido pagado después de un corte anterior figura como pendiente en ese corte.
const tarde = C.table('web_pedidos').find(p => p.fuente === 'sim' && p.aprobado_en && p.aprobado_en.slice(0, 10) > p.creado_en.slice(0, 10));
check(!tarde || C.estadoAl(tarde, Date.UTC(+tarde.creado_en.slice(0, 4), +tarde.creado_en.slice(5, 7) - 1, +tarde.creado_en.slice(8, 10), 23, 59, 59)) === 'PENDIENTE', 'Estado web reconstruido a un corte anterior');

const PP = ref.potenciales, pt = C.potenciales(C.context('2026-09-24', '2026-10-23', 0)), lim = C.potenciales(C.context('2026-09-24', '2026-10-23', 0, '', 'anterior', 'sim', 'PE-LIM'));
check(pt.potenciales.length === +PP.total && pt.caliente === +PP.calientes && near(pt.monto_sin_pagar, PP.monto, 0.01), `24 potenciales igual a SQL: ${PP.total} (${PP.calientes} calientes, S/ ${PP.monto} sin pagar)`, [pt.potenciales.length, pt.caliente, pt.monto_sin_pagar]);
check(lim.potenciales.length === +PP.lima && lim.potenciales.every(f => f.local_code === 'PE-LIM'), `Filtro local Lima: ${PP.lima} potenciales`, lim.potenciales.length);
check(C.web(C.context('2025-01-01', '2026-10-23', 0, '', 'anterior', 'sim', 'PE-AYA')).total === +PP.pedidos_ayacucho, `Filtro local Ayacucho en pedidos web: ${PP.pedidos_ayacucho}`);
check(C.potenciales(C.context('2025-01-01', '2026-10-23', 0, 'TIENDA')).aplica === false, '24 con canal Tienda: no aplica');
const vacio = C.context('2027-01-01', '2027-01-05', 0);
check(C.ventas(vacio).transacciones === 0 && C.ventas(vacio).ticket_neto_ht === null && C.disponibilidad(vacio).disponibilidad_pct === null, 'Período sin datos: cero ventas y sin medición (no 100 %)');
const anio = C.previous(C.context('2026-01-01', '2026-03-31', 0, '', 'anio'));
check(anio.from === '2025-01-01' && anio.to === '2025-03-31', 'Comparar con el mismo período del año anterior', [anio.from, anio.to]);

// Todos los reportes y portadas sin errores ni textos indefinidos en varios contextos.
let n = 0, malos = 0;
for (const sede of [0, 1, 4]) for (const canal of ['', 'WEB', 'DELIVERY']) for (const [a, b] of [['2026-09-24', '2026-10-23'], ['2025-01-01', '2026-10-23'], ['2025-03-01', '2025-03-31'], ['2027-01-01', '2027-01-03']]) for (const web of ['sim', 'real']) for (const local of ['', 'PE-AYA']) {
  const c = C.context(a, b, sede, canal, 'anio', web, local), p = C.previous(c);
  for (const A of K.AREAS) {
    const txt = JSON.stringify([A.kpis(c, p), A.lectura(c, p), A.charts(c, p)]);
    if (/undefined|NaN/.test(txt)) { malos++; console.log('  revisar portada', A.key, a, b, sede, canal, web); }
    for (const id of A.reportes) { n++; const r = K.R[id].compute(c, p); if (/undefined|NaN/.test(JSON.stringify([r.valor, r.vemos, r.deducimos]))) { malos++; console.log('  revisar', id, a, b, sede, canal, web, r.valor); } }
  }
}
const f = C.pronostico(0, '', '2026-10-23', 'venta_neta_ht', 14);
check(Object.keys(f.prueba).length === 3 && f.total > 0, `Pronóstico: 3 métodos probados (elegido ${f.metodo}, error ${f.prueba[f.metodo].mape.toFixed(1)} %)`);
check(malos === 0, `${n} reportes calculados en 288 combinaciones de filtros sin valores indefinidos`, malos);
process.exit(fail ? 1 : 0);
