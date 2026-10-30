/* Renders report templates with actual UI helpers, without a browser or server. */
const { test }=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'../../dolibarr/starbuckskpi/portal');
function templates(area){
  const c=vm.createContext({Intl,URLSearchParams,document:{body:{dataset:{page:'overview'}}},SB_BOOTSTRAP:{assets:'/',payload:{providers:['mercadopago']}}});c.window=c;
  function run(file){vm.runInContext(fs.readFileSync(path.join(base,area,'js',file),'utf8'),c);}
  run('config.js');run('helpers.js');
  if(area==='operaciones')run('operations.js');if(area==='ti')run('technical.js');
  c.SB.portalLink=()=>'/reportes.php';run('ui.js');
  c.SB.ui.mount=(id,render)=>{c.render=render;};
  if(area==='operaciones')run('report-kit.js');
  return {c,run};
}
test('All eighteen templates render empty ERP results without invalid numbers',()=>{
  for(const [area,pages] of Object.entries({direccion:['overview','sales','products','profitability','customers'],operaciones:['sales','cash','stock','ledger','inventory','orders','expiry'],ti:['tickets','health','payments','notifications','email','consistency']})){
    for(const page of pages){
      const {c,run}=templates(area);
      c.SB.periodDays=()=>23;
      c.SB_BOOTSTRAP.payload={products:[],sales:[],customers:{},providers:['mercadopago'],payments:[],notifications:[],emails:[],audits:[]};c.SB_BOOTSTRAP.meta={periods:['2026-10']};
      if(area!=='operaciones')run('data.js');
      const product={id:'1',name:'Producto',unit:'ud'};
      c.SB.data={products:[product]};
      const summary=area==='direccion'?c.SB.store.summarize([]):area==='ti'?c.SB.store.summary(page,[]):c.SB.store.summary(page,[]);
      c.SB.config.categories=[{id:'all',name:'Todas'}];
      run('pages/'+page+'.js');
      const ctx={rows:[],priorRows:[],products:[],customers:[],categories:[],summary,prior:summary,priorPeriod:'2026-09',state:{period:'2026-10',date:'2026-10-23',warehouse:'all',status:'all',kind:'all',product:'1'},page:{id:page}};
      const html=c.render(ctx);
      assert.equal(typeof html,'string',area+'/'+page);assert.doesNotMatch(html,/NaN|Infinity|undefined/,area+'/'+page);
      if(area==='direccion'&&page==='overview')assert.doesNotMatch(html,/S\/\s*0<\/strong> corresponden al margen/);
    }
  }
});
test('ERP labels remain text in category breakdowns and product leader cards',()=>{
  const {c,run}=templates('direccion');
  const attack='<img src=x onerror=alert(1)>';
  assert.doesNotMatch(c.SB.ui.breakdown([{name:attack,value:1,color:'#fff'}],1),/<img/);
  run('pages/products.js');
  const html=c.render({summary:{units:1,revenue:100},prior:{units:1},products:[{id:'1',name:attack,categoryName:attack,price:100,revenue:100,units:1}],state:{period:'2026-10'}});
  assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
});
test('CSV exports keep criteria, escape delimiters and neutralize spreadsheet formulas',()=>{
  for(const area of ['direccion','operaciones','ti']){
    const {c,run}=templates(area);c.SB.reportCriteria='Datos académicos';run('exports.js');
    const csv=c.SB.exports.csvString({title:'Informe',period:'Octubre',category:'Todas',headers:['Nombre'],rows:[['=SUM(A1:A2)'],['A;B"C']]});
    assert.match(csv,/Criterios/);assert.match(csv,/'=SUM/);assert.match(csv,/"A;B""C"/);
  }
});
test('Product photos preserve product labels as escaped text',()=>{
  const {c}=templates('direccion');c.SB_BOOTSTRAP.moduleRoot='/dolibarr/custom/starbuckskpi';
  const photo=c.SB.h.photo({name:'Café "especial" <nuevo>',image:'img/products/latte.png'});
  assert.match(photo,/src="\/dolibarr\/custom\/starbuckskpi\/img\/products\/latte.png"/);
  assert.match(photo,/alt="Café &quot;especial&quot; &lt;nuevo&gt;"/);
  assert.match(photo,/loading="lazy"/);
});
test('Operations date control is a calendar and current stock stays explicitly fixed',()=>{
  const {c}=templates('operaciones');
  const html=c.SB.ui.calendar('2026-02-01','ledger','2026-10-30');
  assert.match(html,/type="date"/);assert.match(html,/aria-label="Fecha de corte"/);assert.doesNotMatch(html,/<select|disabled/);
  assert.match(c.SB.ui.calendar('2026-10-30','stock','2026-10-30'),/disabled/);
});
test('Both SUNAT-style views retain opening, metadata and chronological rows in exports',()=>{
  for(const mode of ['physical','valued']){
    const {c,run}=templates('operaciones');let captured,source;
    const p={id:'1',ref:'SKU-1',name:'Producto <especial>',unit:'ud'};
    c.SB.data={products:[p]};c.SB.config.warehouses=[{id:'2',name:'Almacén Lima'}];
    c.SB_BOOTSTRAP.payload.company={name:'Empresa académica',ruc:null};
    c.SB.ui.table=options=>{captured=options;return '<table></table>';};
    c.SB.ui.tableRows=()=>captured.rows;c.SB.ui.setExport=f=>{source=f;};
    run('pages/ledger.js');
    const rows=c.SB.store.ledger([{id:'M1',date:'2026-01-02',time:'10:00',product:'1',warehouse:'2',value:10,unitCost:2,unit:'ud'}],{date:'2026-01-31',product:'1'});
    const ctx={page:{id:'ledger'},state:{date:'2026-01-31',warehouse:'2',product:'1',ledgerFormat:mode},rows,summary:c.SB.store.summary('ledger',rows)};
    const html=c.render(ctx),out=source();
    assert.match(html,new RegExp(mode==='physical'?'12\\.1':'13\\.1'));assert.match(html,/Promedio ponderado|No aplica/);assert.doesNotMatch(html,/<especial>/);
    assert.equal(captured.rows[0].isOpening,true);assert.equal(captured.rows.length,2);assert.equal(captured.searchable,false);
    assert.equal(captured.columns.length,mode==='valued'?15:9);
    assert.equal(out.rows.length,2);assert.ok(out.metadata.some(r=>r[0]==='RUC'&&r[1]==='Pendiente de registrar'));
    assert.equal(out.headers.some(h=>h.includes('costo unitario')),mode==='valued');
  }
});
test('Technical native views render actual rows and escape ticket labels',()=>{
  for(const page of ['tickets','health','payments','consistency']){
    const {c,run}=templates('ti');let table;
    c.SB_BOOTSTRAP.payload={payments:[],notifications:[],emails:[],audits:[],tickets:[],health:[],providers:['dolibarr'],availability:{nativePayments:3000,tickets:168}};
    c.SB_BOOTSTRAP.meta={today:'2026-10-30'};c.SB.periodDays=()=>31;run('data.js');
    const row={id:'TK1',date:'2026-01-01',period:'2026-01',subject:'<script>alert(1)</script>',site:'Lima',assignee:'Soporte',severity:'HIGH',status:'open',statusLabel:'En curso',createdAt:'2026-01-01T10:00:00-05:00'};
    const rows=page==='tickets'?[row]:page==='health'?[{id:'units',name:'Productos sin unidad',scope:'Catálogo',status:'review',affected:59,statusLabel:'Por revisar'}]:[];
    c.SB.ui.table=o=>{table=o;return '<table></table>';};c.SB.ui.tableRows=()=>table.rows;
    run('pages/'+page+'.js');const summary=c.SB.store.summary(page,rows);
    const html=c.render({rows,summary,prior:summary,state:{period:'2026-01',status:'all'}});
    assert.doesNotMatch(html,/NaN|undefined|Infinity|<script>/);assert.ok(table);
    if(page==='tickets')assert.equal(table.rows[0].id,'TK1');
    if(page==='health')assert.match(html,/3[.,]?000/);
  }
});
test('Featured products distinguish net revenue from units without shuffling the ranking',()=>{
  const {c,run}=templates('direccion');
  const rows=[{id:'1',name:'Artículo caro',categoryName:'Merch',revenue:10000,units:1,price:10000},{id:'2',name:'Café popular',categoryName:'Bebidas',revenue:5000,units:100,price:50}];
  c.SB.periodDays=()=>30;
  const summary={units:101,revenue:15000,invoices:50,customers:30,recurring:5,margin:.5,gross:7500};
  run('pages/overview.js');
  let html=c.render({products:rows,summary,prior:summary,priorPeriod:'2026-05',categories:[],state:{period:'2026-06'}});
  let net=html.split('Destacados por ventas netas')[1].split('Más vendidos por unidades')[0];
  let units=html.split('Más vendidos por unidades')[1];
  assert.ok(net.indexOf('Artículo caro')<net.indexOf('Café popular'));
  assert.ok(units.indexOf('Café popular')<units.indexOf('Artículo caro'));
  run('pages/products.js');html=c.render({products:rows,summary,prior:summary,state:{period:'2026-06'}});
  assert.match(html,/Más vendido por unidades: <strong>Café popular/);
  assert.equal(rows[0].id,'1','Template does not mutate the factual revenue order');
});
