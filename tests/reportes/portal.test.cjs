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
test('Calendar accepts quiet days and leap dates, rejects malformed and future dates', () => {
  const s=ops({});
  assert.equal(s.store.validDate('2026-02-01','2026-10-30'),true);
  assert.equal(s.store.validDate('2024-02-29','2026-10-30'),true);
  for (const d of ['2026-02-29','2026-01-32','2026-1-02','','bad','2026-11-01']) assert.equal(s.store.validDate(d,'2026-10-30'),false,d);
});
test('Valued ledger applies moving average and reconciles quantities and cents per warehouse', () => {
  const m=(id,value,cost,date='2026-01-01',warehouse='1')=>({id,date,time:'10:00',product:'1',warehouse,value,unitCost:cost});
  const s=ops({ledger:[m('1',10,2),m('2',10,4),m('3',-5,99),m('4',1,3),m('5',-1,99,'2026-01-02'),m('6',999,999,'2026-01-01','2')]});
  const rows=s.store.query('ledger',{...filters,date:'2026-01-31'}),r=s.store.summary('ledger',rows);
  assert.equal(rows[2].exitUnitCost,3);assert.equal(rows[2].balanceValueCents,4500);
  assert.equal(r.entries,21);assert.equal(r.exits,6);assert.equal(r.closing,15);
  assert.equal(r.entryValueCents,6300);assert.equal(r.exitValueCents,1800);assert.equal(r.closingValueCents,4500);
});
test('Historical costs carry into a quiet month; missing costs remain unknown until stock is exhausted', () => {
  let s=ops({ledger:[{id:'1',date:'2026-01-01',time:'10:00',product:'1',warehouse:'1',value:2,unitCost:5}]});
  let r=s.store.summary('ledger',s.store.query('ledger',{...filters,date:'2026-02-28'}));
  assert.equal(r.opening,2);assert.equal(r.closingValueCents,1000);
  s.data.ledger[0].unitCost=null;
  r=s.store.summary('ledger',s.store.query('ledger',{...filters,date:'2026-02-28'}));assert.equal(r.closingValueCents,null);
  s.data.ledger.push({id:'2',date:'2026-01-02',time:'10:00',product:'1',warehouse:'1',value:-2,unitCost:99},{id:'3',date:'2026-01-03',time:'10:00',product:'1',warehouse:'1',value:3,unitCost:2});
  r=s.store.summary('ledger',s.store.query('ledger',{...filters,date:'2026-02-28'}));assert.equal(r.closing,3);assert.equal(r.closingValueCents,600);
});
test('Recorded receipts do not imply that the cash drawer reconciles', () => {
  const s=ops({}),r=s.store.summary('cash',[
    {method:'cash',receiptsCents:1200,openingCents:null,expectedCents:null,declaredCents:null,differenceCents:null},
    {method:'card',receiptsCents:3000,openingCents:null,expectedCents:null,declaredCents:null,differenceCents:null},
  ]);
  assert.equal(r.receipts,4200);assert.equal(r.cashReceipts,1200);assert.equal(r.hasReconciliation,false);assert.equal(r.difference,null);assert.equal(r.expected,null);
});
test('Technical native reports show support, classify pending balances and retain snapshot controls', () => {
  const payload={payments:[],notifications:[],emails:[],audits:[{period:'2026-01',environment:'academic',status:'pending_balance',hasInvoice:true,hasPayment:false},{period:'2026-01',environment:'academic',status:'ok',hasInvoice:true,hasPayment:true}],
    tickets:[{period:'2026-01',environment:'academic',status:'open',severity:'HIGH'},{period:'2026-01',environment:'academic',status:'closed',severity:'LOW',resolutionHours:4},{period:'2026-01',environment:'academic',status:'closed',severity:'NORMAL',resolutionHours:8}],
    health:[{period:'snapshot',environment:'all',status:'review',affected:59}],providers:['dolibarr']};
  const s=load('ti',['helpers.js','technical.js','data.js'],{payload});
  const f={period:'2026-01',environment:'academic',status:'all',gateway:'all'};
  let r=s.store.summary('tickets',s.store.query('tickets',f));assert.equal(r.total,3);assert.equal(r.open,1);assert.equal(r.critical,1);assert.equal(r.averageHours,6);
  r=s.store.summary('consistency',s.store.query('consistency',f));assert.equal(r.consistent,2);assert.equal(r.issues,0);assert.equal(r.pendingBalance,1);
  assert.equal(s.store.query('health',{...f,period:'2025-01',environment:'production'}).length,1);
  assert.equal(s.store.query('tickets',{...f,status:'closed'}).length,2);
});
