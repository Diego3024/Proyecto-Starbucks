import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(
  new URL('../portal/anticipar/js/pages/escenarios.js', import.meta.url),
  'utf8'
);

const sandbox = {
  window: { SB_APP: {} },
  document: { readyState: 'loading', addEventListener() {} },
  console,
};
vm.runInNewContext(code, sandbox);

const { SCENARIOS, computeSimulation } = sandbox.window.SB_SIM_ENGINE;
assert.ok(Array.isArray(SCENARIOS) && SCENARIOS.length >= 20, `Se esperaban >=20 escenarios, hay ${SCENARIOS.length}`);

// 1. Verificar escenario positivo (Navidad) y cierre total (-100%)
const nav = SCENARIOS.find((s) => s.id === 'navidad_alta_demanda');
const cierre = SCENARIOS.find((s) => s.id === 'incendio_cierre_total');
assert.ok(nav && nav.vol > 0, 'Debe existir escenario de alta demanda positivo');
assert.ok(cierre && cierre.vol === -100, 'Debe existir escenario de cierre total (-100%)');

// 2. Coherencia matemática exacta (base = S/ 182,151)
const base = { sales: 182151, cost: 73771, deliveryPct: 0.06 };
const resBase = computeSimulation(base, { vol: 0, ticket: 0, cost: 0, deliv: 0 });
assert.equal(resBase.simSales, 182151);
assert.equal(resBase.deltaSales, 0);

const resCierre = computeSimulation(base, { vol: -100, ticket: 0, cost: 0, deliv: 0 });
assert.equal(resCierre.simSales, 0);
assert.equal(resCierre.simContrib, 0);

const resNav = computeSimulation(base, { vol: 35, ticket: 8, cost: 4, deliv: 6 });
assert.ok(resNav.simSales > base.sales, 'Navidad debe incrementar ventas simuladas');
assert.ok(resNav.simContrib > resBase.baseContrib, 'Navidad debe incrementar contribución');

// 3. Coherencia en supuestos genéricos (-20%, -5%, +15%, +12%) — fuente única de verdad
const resGen = computeSimulation(base, { vol: -20, ticket: -5, cost: 15, deliv: 12 });
const expectedMargin = Number(((resGen.simContrib / resGen.simSales) * 100).toFixed(1));
assert.equal(resGen.simMargin, expectedMargin, 'Margen simulado debe cuadrar exactamente con contribución/venta');

console.log(`escenarios_test.mjs: ALL PASSED (${SCENARIOS.length} escenarios verificados)`);
