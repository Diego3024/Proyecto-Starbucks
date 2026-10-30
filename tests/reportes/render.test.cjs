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
test('All sixteen templates render empty ERP results without invalid numbers',()=>{
  for(const [area,pages] of Object.entries({direccion:['overview','sales','products','profitability','customers'],operaciones:['sales','cash','stock','ledger','inventory','orders','expiry'],ti:['payments','notifications','email','consistency']})){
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
