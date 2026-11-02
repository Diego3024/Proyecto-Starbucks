const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'../../dolibarr/starbuckskpi/portal');
class Storage{map=new Map();get length(){return this.map.size;}key(i){return [...this.map.keys()][i];}getItem(k){return this.map.get(k)||null;}setItem(k,v){this.map.set(k,v);}removeItem(k){this.map.delete(k);}}
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.value='';this.checked=true;this.hidden=false;this.scrollHeight=10;}
 set innerHTML(text){this.html=text;if(this.tag==='aside'){
  this.controls={};for(const selector of ['.ai-messages','textarea','#ai-status','#ai-send','#ai-mic','#ai-close','#ai-speak','#ai-clear','form'])this.controls[selector]=new Element(selector);
  this.suggestions=[new Element('button'),new Element('button')];
 }}
 querySelector(s){return this.controls[s];}querySelectorAll(){return this.suggestions;}
 setAttribute(k,v){this.attrs[k]=v;}append(...v){this.children.push(...v);}replaceChildren(...v){this.children=v;}focus(){}
 addEventListener(k,f){this.events[k]=f;}async fire(k,event={}){return this.events[k]?.({preventDefault(){},...event});}
}
function openPage(storage,area){
 const document={body:new Element('body'),createElement:tag=>new Element(tag)},listeners={};
 const response={answer:'Vaso Siren: 8 unidades',evidence:{period:['2026-08-01','2026-10-31'],queriedAt:'2026-11-02T10:00:00-05:00',ranking:{order:'asc',metric:'units',rows:[{ref:'MER-SIREN-01',product:'Vaso Siren',units:8,net_cents:63521}]},sourcesConsulted:['Ventas','Stock']},sources:[{label:'Productos',url:'reportes.php?area=direccion'}]};
 const context={document,Intl,Date,FormData,AbortController,setTimeout,clearTimeout,location:{reload(){}},SB_BOOTSTRAP:{login:'miguel',area,meta:{entity:1,cutoff:'2026-10-23'},moduleRoot:'/dolibarr/custom/starbuckskpi',assistantConversationId:'same-user-session',assistantToken:'csrf'},SB:{ui:{context(){return {state:{period:'2026-10'}};}}},sessionStorage:storage,addEventListener:(k,f)=>listeners[k]=f,fetch:async()=>({ok:true,headers:{get(){return 'application/json';}},json:async()=>response})};
 context.window=context;vm.createContext(context);for(const file of ['assistant-session.js','assistant.js'])vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context);
 const [launcher,panel]=document.body.children;return {launcher,panel,controls:panel.controls,leave:()=>listeners.pagehide()};
}
test('Actual assistant script restores the conversation and evidence after report navigation, and can start a fresh conversation',async()=>{
 const storage=new Storage(),first=openPage(storage,'direccion');await first.launcher.fire('click');first.controls.textarea.value='En los últimos 3 meses productos menos vendidos';await first.controls.form.fire('submit');
 assert.equal(first.controls['.ai-messages'].children.length,3);first.leave();
 const second=openPage(storage,'operaciones');assert.equal(second.panel.hidden,false);assert.equal(second.controls['.ai-messages'].children.length,3);
 const answer=second.controls['.ai-messages'].children[2];assert.equal(answer.children[1].textContent,'Vaso Siren: 8 unidades');assert.ok(answer.children.some(e=>e.tag==='details'));
 await second.controls['#ai-clear'].fire('click');assert.equal(second.controls['.ai-messages'].children.length,1);second.leave();const third=openPage(storage,'ti');assert.equal(third.controls['.ai-messages'].children.length,1);
});
