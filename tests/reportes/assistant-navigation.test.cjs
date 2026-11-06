const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'../../dolibarr/starbuckskpi/portal');
class Storage{map=new Map();get length(){return this.map.size;}key(i){return [...this.map.keys()][i];}getItem(k){return this.map.get(k)||null;}setItem(k,v){this.map.set(k,v);}removeItem(k){this.map.delete(k);}}
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.value='';this.checked=true;this.hidden=false;this.scrollHeight=10;}
 set innerHTML(text){this.html=text;if(this.tag==='aside'){
  this.controls={};for(const selector of ['.ai-messages','textarea','#ai-status','#ai-send','#ai-mic','#ai-live','#ai-close','#ai-speak','#ai-clear','form'])this.controls[selector]=new Element(selector);
  this.suggestions=[new Element('button'),new Element('button')];
 }}
 querySelector(s){return this.controls[s];}querySelectorAll(){return this.suggestions;}
 setAttribute(k,v){this.attrs[k]=v;}append(...v){this.children.push(...v);}replaceChildren(...v){this.children=v;}focus(){}
 addEventListener(k,f){this.events[k]=f;}async fire(k,event={}){return this.events[k]?.({preventDefault(){},...event});}
}
function openPage(storage,area,options={}){
 const document={body:new Element('body'),createElement:tag=>new Element(tag)},listeners={};
 const requests=[],navigations=[];
 const response={answer:'Vaso Siren: 8 unidades',evidence:{period:['2026-08-01','2026-10-31'],comparison:['2026-05-01','2026-07-31'],queriedAt:'2026-11-02T10:00:00-05:00',ranking:{order:'asc',metric:'units',rows:[{ref:'MER-SIREN-01',product:'Vaso Siren',units:8,net_cents:63521}]},sourcesConsulted:['Ventas','Stock']},sources:[{label:'Productos',url:'reportes.php?area=direccion'}]};
 const context={document,Intl,Date,FormData,AbortController,setTimeout,clearTimeout,location:{reload(){}},SB_BOOTSTRAP:{login:'miguel',area,meta:{entity:1,cutoff:'2026-10-23'},moduleRoot:'/dolibarr/custom/starbuckskpi',assistantConversationId:'same-user-session',assistantToken:'csrf'},SB:{ui:{context(){return {state:{period:'2026-10'}};}}},sessionStorage:storage,addEventListener:(k,f)=>listeners[k]=f,fetch:async()=>({ok:true,headers:{get(){return 'application/json';}},json:async()=>response})};
 context.URL=URL;context.isSecureContext=options.secure!==false;context.webkitSpeechRecognition=options.speech;context.SB_BOOTSTRAP.assistantSecureUrl=options.secureUrl;context.location.assign=url=>navigations.push(url);
 context.fetch=async(url,request)=>{requests.push(Object.fromEntries(request.body.entries()));return {ok:!options.fail,headers:{get(){return 'application/json';}},json:async()=>options.fail?{error:'Gemini tardó demasiado'}:response};};
 context.window=context;vm.createContext(context);for(const file of ['assistant-session.js','assistant.js'])vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context);
 const [launcher,panel]=document.body.children;return {launcher,panel,controls:panel.controls,requests,response,navigations,leave:()=>listeners.pagehide()};
}
test('Actual assistant script restores the conversation and evidence after report navigation, and can start a fresh conversation',async()=>{
 const storage=new Storage(),first=openPage(storage,'direccion');await first.launcher.fire('click');first.controls.textarea.value='En los últimos 3 meses productos menos vendidos';await first.controls.form.fire('submit');
 assert.equal(first.controls['.ai-messages'].children.length,3);first.leave();
 const second=openPage(storage,'operaciones');assert.equal(second.panel.hidden,false);assert.equal(second.controls['.ai-messages'].children.length,3);
 const answer=second.controls['.ai-messages'].children[2];assert.equal(answer.children[1].textContent,'Vaso Siren: 8 unidades');assert.ok(answer.children.some(e=>e.tag==='details'));
 await second.controls['#ai-clear'].fire('click');assert.equal(second.controls['.ai-messages'].children.length,1);second.leave();const third=openPage(storage,'ti');assert.equal(third.controls['.ai-messages'].children.length,1);
});
test('HTTP microphone offers the configured HTTPS route with current period; non-HTTPS targets are rejected',async()=>{
 const page=openPage(new Storage(),'direccion',{secure:false,secureUrl:'https://192.168.41.133:8443/dolibarr/custom/starbuckskpi/reportes.php?area=direccion'});
 assert.equal(page.controls['#ai-mic'].textContent,'Abrir HTTPS');await page.controls['#ai-mic'].fire('click');
 const url=new URL(page.navigations[0]);assert.equal(url.protocol,'https:');assert.equal(url.searchParams.get('periodo'),'2026-10');assert.equal(page.requests.length,0);
 const bad=openPage(new Storage(),'ti',{secure:false,secureUrl:'javascript:alert(1)'});await bad.controls['#ai-mic'].fire('click');assert.equal(bad.navigations.length,0);
});
test('Provider failure restores the question without adding failed turns to history or automatically resubmitting',async()=>{
 const storage=new Storage(),page=openPage(storage,'direccion',{fail:true});page.controls.textarea.value='¿Qué consejo me darías?';await page.controls.form.fire('submit');
 assert.equal(page.controls.textarea.value,'¿Qué consejo me darías?');assert.equal(page.requests.length,1);page.leave();
 const next=openPage(storage,'operaciones');assert.equal(next.controls.textarea.value,'¿Qué consejo me darías?');assert.equal(next.requests.length,0);
});
test('Dictation fills the question without sending it or starting live voice',async()=>{
 let instance;class Recognition{constructor(){instance=this;}start(){this.onstart();}stop(){}}
 const page=openPage(new Storage(),'direccion',{speech:Recognition});await page.launcher.fire('click');await page.controls['#ai-mic'].fire('click');
 const part=[{transcript:'ventas de septiembre'}];part.isFinal=true;instance.onresult({results:[part]});instance.onend();
 assert.equal(page.controls.textarea.value,'ventas de septiembre');assert.equal(page.requests.length,0);
 assert.equal(page.controls['#ai-status'].textContent,'Dictado listo para revisar y enviar');
});
test('Follow-up retains analysis period and product group across reports, migrates old evidence, and clear removes context',async()=>{
 const storage=new Storage(),first=openPage(storage,'direccion');first.controls.textarea.value='productos menos vendidos en los últimos 3 meses';await first.controls.form.fire('submit');first.leave();
 // Emulate a conversation saved by the previous release without structured context.
 for(const [key,value]of storage.map){const old=JSON.parse(value);delete old.context;old.messages.push({role:'assistant',text:'Consejo antiguo basado en octubre',question:'que consejo me darias poder vender mas en el proximo mes ?',data:{...first.response,evidence:{...first.response.evidence,period:['2026-10-01','2026-10-31']}}});storage.setItem(key,JSON.stringify(old));}
 const second=openPage(storage,'ti');second.controls.textarea.value='¿Qué consejo me darías para vender más?';second.response.mode='advice';await second.controls.form.fire('submit');
 const sent=JSON.parse(second.requests[0].context);assert.equal(sent.analysis.from,'2026-08-01');assert.equal(sent.analysis.to,'2026-10-31');assert.deepEqual(sent.focusRefs,['MER-SIREN-01']);
 const answer=second.controls['.ai-messages'].children.at(-1),details=answer.children.find(e=>e.tag==='details');assert.ok(details);assert.equal(details.children.some(e=>e.tag==='table'),false);
 await second.controls['#ai-clear'].fire('click');second.controls.textarea.value='Otra consulta';await second.controls.form.fire('submit');assert.equal(JSON.parse(second.requests[1].context),null);
});
