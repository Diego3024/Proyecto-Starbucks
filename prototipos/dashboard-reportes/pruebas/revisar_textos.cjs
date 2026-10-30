// Busca códigos internos y frases mal formadas en todo lo que el dashboard muestra (textos, ejes, leyendas y tablas).
// Uso: node prototipos/dashboard-reportes/pruebas/revisar_textos.cjs   (sale con código 1 si encuentra problemas)
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
const load = f => new Function(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).call(globalThis);
load('datos/dataset.js'); load('modulo/js/sb-calculos.js'); load('modulo/js/sb-catalogo.js');
const C = SBCalc, K = SBCat;
const PERMITIDO = /^(REF|IGV|CSAT|OTIF|ABC|TI|PEN|PDF|SMTP|SQL|CSV|ERP|API|WEB-SIM-\d+|DEMOX?-[A-Z0-9-]+|SIM-.*|MP-\d+|SBPEDEMO\d+|EXT2526\w*|ISO)$/;
const reglas = [
  [/\b\d{4}-\d{2}(?!-\d)\b/, 'código año-semana o año-mes sin formato'],
  [/\b\d{4}-\d{2}-\d{2}\b/, 'fecha ISO sin formato'],
  [/\bundefined\b|\bNaN\b|\bnull\b|\[object/, 'valor indefinido'],
  [/\s{2,}|\s[,.;:]|\.\./, 'espacios o puntuación dobles'],
  [/(?:^|[^\d.,])1 (?!de\b|vez\b)(?:[a-záéíóúñ]+ )?[a-záéíóúñ]+(?:es|os|as)\b/, 'concordancia: «1» con plural'],
  [/\b[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ_]{3,}\b/g, 'palabra en MAYÚSCULAS (código interno)']
];
const hallazgos = new Map();
function revisar(donde, texto) {
  if (texto == null || typeof texto === 'number') return;
  // Las referencias de documentos y productos (SB-HOT-LATTE, DEMOX-OC00179, WEB-SIM-000123) son válidas: se ignoran.
  const t = String(texto).replace(/\b(?=[A-Z0-9-]*[A-Z])[A-Z0-9]+(?:-[A-Z0-9]+)+\b/g, 'REF');
  for (const [re, motivo] of reglas) {
    const m = t.match(re); if (!m) continue;
    const malos = re.global ? m.filter(x => !PERMITIDO.test(x)) : [m[0]];
    if (!malos.length) continue;
    const k = motivo + ' · ' + donde.replace(/ celda .*/, ' (tabla)');
    if (!hallazgos.has(k)) hallazgos.set(k, donde + ' → «' + t.slice(0, 110) + '»');
  }
}
function recorrerSpec(donde, s) {
  if (!s) return; revisar(donde + ' título', s.titulo); revisar(donde + ' nota', s.nota);
  (s.labels || []).forEach(l => revisar(donde + ' eje', l)); (s.series || []).forEach(x => revisar(donde + ' serie', x.label)); (s.extra || []).forEach(x => revisar(donde + ' tooltip', x));
}
const ctxs = [['2026-10-20', '2026-10-23', 3, ''], ['2026-09-24', '2026-10-23', 6, 'WEB'], ['2026-09-24', '2026-10-23', 0, ''], ['2025-01-01', '2026-10-23', 0, ''], ['2026-10-01', '2026-10-23', 3, 'WEB'], ['2025-03-01', '2025-03-31', 1, 'DELIVERY']];
for (const [a, b, s, canal] of ctxs) for (const web of ['sim', 'real']) for (const local of ['', 'PE-PUN', 'PE-AYA']) {
  const c = C.context(a, b, s, canal, 'anio', web, local), p = C.previous(c);
  for (const A of K.AREAS) {
    A.kpis(c, p).forEach(k => { revisar(A.key + ' KPI', k.label); revisar(A.key + ' KPI', k.valor); revisar(A.key + ' KPI', k.sub); k.delta && revisar(A.key + ' KPI', k.delta.txt); });
    A.lectura(c, p).forEach(l => { revisar(A.key + ' lectura', l.t); revisar(A.key + ' lectura', l.base); });
    A.charts(c, p).forEach(x => recorrerSpec(A.key + ' gráfico', x));
    for (const id of A.reportes) {
      const r = K.R[id].compute(c, p), w = 'reporte ' + id;
      ['valor', 'vemos', 'deducimos', 'nota'].forEach(k => revisar(w + ' ' + k, r[k]));
      recorrerSpec(w + ' gráfico', r.chart);
      if (r.tabla) { r.tabla.cols.forEach(cl => revisar(w + ' columna', cl[1])); r.tabla.rows.forEach(row => r.tabla.cols.forEach(cl => !cl[2] && revisar(w + ' celda ' + cl[1], row[cl[0]]))); }
    }
  }
}
// Pestaña Anticipar: tablas que arma la interfaz
for (const r of C.coberturaStock(0)) revisar('Anticipar cobertura', K.F.nivel(r.nivel));
for (const r of C.abandono(0, '2026-10-23').clientes.slice(0, 50)) { revisar('Anticipar abandono', K.F.nivel(r.nivel)); revisar('Anticipar abandono', K.F.cliente(r.cliente_id)); }
console.log(hallazgos.size ? [...hallazgos].map(([k, v]) => '• ' + k + '\n    ' + v).join('\n') : 'Sin hallazgos.');
process.exit(hallazgos.size ? 1 : 0);
