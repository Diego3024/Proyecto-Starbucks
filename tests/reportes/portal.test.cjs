/* Run: node --test tests/reportes/portal.test.cjs. No browser or ERP writes. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../dolibarr/starbuckskpi/portal');
function load(area, files, bootstrap = {}) {
  const c = vm.createContext({ SB: {}, SB_BOOTSTRAP: bootstrap, Intl });
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, area, 'js', f), 'utf8'), c);
  return c.SB;
}
const products = [{ id: '1', name: 'Producto A' }, { id: '2', name: 'Producto B' }];
const sales = [
  { id:'F1', date:'2026-10-02', productId:'1', customerId:'C1', qty:2, net:2000, cost:800 },
  { id:'F1', date:'2026-10-02', productId:'2', customerId:'C1', qty:1, net:500, cost:200 },
  { id:'F2', date:'2026-10-03', productId:'1', customerId:'C1', qty:1, net:1000, cost:400 },
];
test('Multiline invoices count once; recurrence counts purchases, not lines', () => {
  const s=load('direccion',['data.js'],{ payload:{ products,sales,customers:{ C1:'Cliente' } },meta:{ periods:['2026-10'] } });
  const r=s.store.summarize(sales);
  assert.equal(r.invoices,2);assert.equal(r.revenue,3500);assert.equal(r.ticket,1750);
  assert.equal(r.gross,2100);assert.equal(r.margin,.6);assert.equal(r.recurring,1);
  assert.equal(s.store.byCustomer(sales)[0].invoices,2);
});
test('Missing historical costs and empty denominators remain unmeasured', () => {
  const s=load('direccion',['helpers.js','data.js'],{ payload:{ products,sales,customers:{} },meta:{ periods:[] } });
  assert.equal(s.store.summarize([{...sales[0],cost:null}]).gross,null);
  assert.equal(s.store.summarize([]).margin,null);
  assert.equal(s.h.pct(null),'Sin medición');assert.equal(s.h.change(null,100),null);
  assert.equal(s.h.dateLabel(null),'—');
});
function ops(data) {const s=load('operaciones',['helpers.js','operations.js']);s.data=data;return s;}
test('Inventory summary identifies multiple counts across warehouses', () => {
  const s=ops({});
  let r=s.store.summary('inventory',[
    { inventoryId:'INV1',date:'2026-01-31',difference:0,impactCents:0 },
    { inventoryId:'INV1',date:'2026-01-31',difference:-1,impactCents:-300 },
    { inventoryId:'INV2',date:'2026-01-31',difference:0,impactCents:0 },
  ]);
  assert.equal(r.inventoryCount,2);assert.equal(r.inventoryId,null);assert.equal(r.differences,1);
  r=s.store.summary('inventory',[{ inventoryId:'INV1',date:'2026-01-31',difference:0,impactCents:0 }]);
  assert.equal(r.inventoryCount,1);assert.equal(r.inventoryId,'INV1');
  r=s.store.summary('inventory',[]);assert.equal(r.inventoryCount,0);assert.equal(r.inventoryId,null);
});
const filters={ date:'2026-10-20',warehouse:'1',status:'all',kind:'all',product:'1' };
test('Kardex carries opening stock into a month without movements and respects warehouse', () => {
  const s=ops({ ledger:[
    { id:'1',date:'2026-09-01',time:'10:00',product:'1',warehouse:'1',value:100 },
    { id:'2',date:'2026-09-01',time:'10:00',product:'1',warehouse:'2',value:999 },
  ] });
  assert.equal(s.store.summary('ledger',s.store.query('ledger',filters)).closing,100);
  s.data.ledger.push({ id:'3',date:'2026-10-02',time:'10:00',product:'1',warehouse:'1',value:-7 });
  const r=s.store.query('ledger',filters);
  assert.equal(r[0].balance,93);assert.equal(s.store.summary('ledger',r).opening,100);
});
test('Distinct orders and partial receipts preserve document counts and pending amounts', () => {
  const rows=[{ reference:'CF1',kind:'supplier',status:'overdue',pendingCents:100 },{ reference:'CF1',kind:'supplier',status:'overdue',pendingCents:200 },{ reference:'C1',kind:'client',status:'on_time' }];
  const r=ops({}).store.summary('orders',rows);
  assert.equal(r.purchases,1);assert.equal(r.clients,1);assert.equal(r.overdue,1);assert.equal(r.purchaseValue,300);
});
test('Stock valuation refuses to value positive stock without a recorded cost', () => {
  const s=ops({ stock:[{ date:filters.date,warehouse:'1',quantity:3,minimum:5,target:8,costCents:null }] });
  const rows=s.store.query('stock',filters);
  assert.equal(rows[0].status,'low');assert.equal(rows[0].replenish,5);
  assert.equal(s.store.summary('stock',rows).value,null);
});
test('Technical reports filter environment and exclude unrelated lifecycle states', () => {
  const s=load('ti',['helpers.js','technical.js','data.js'],{payload:{payments:[{period:'2026-10',environment:'test',gateway:'mercadopago',status:'paid',amountCents:500},{period:'2026-10',environment:'production',gateway:'mercadopago',status:'pending',amountCents:800}],notifications:[],emails:[],audits:[],providers:['mercadopago']}});
  const rows=s.store.query('payments',{period:'2026-10',environment:'test',status:'all',gateway:'all'});
  assert.equal(s.store.summary('payments',rows).collected,500);
  assert.equal(s.h.pct(s.h.rate(0,0)),'Sin medición');
});
