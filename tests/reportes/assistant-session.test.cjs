const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../dolibarr/starbuckskpi/portal/assistant-session.js'),'utf8');
class Storage{map=new Map();get length(){return this.map.size;}key(i){return [...this.map.keys()][i];}getItem(k){return this.map.get(k)||null;}setItem(k,v){this.map.set(k,v);}removeItem(k){this.map.delete(k);}}
function page(storage,id,time=1000000){const window={};vm.runInNewContext(source,{window,Date});return window.SBAssistantSession.create(storage,id,()=>time);}
test('Conversation, evidence, open drawer and draft survive loading another report in the same session',()=>{
 const storage=new Storage(),first=page(storage,'user1-entity1-sessionA');
 const data={messages:[{role:'user',text:'en los ultimos 3 meses productos menos vendidos'},{role:'assistant',text:'Fechas agosto a octubre',data:{evidence:{period:['2026-08-01','2026-10-31'],ranking:{rows:[{ref:'ZERO',units:0}]}},sources:[{url:'reportes.php?area=direccion'}]}}],history:[{role:'user',text:'consulta'}],open:true,draft:'y el stock de ese producto',speak:false,pending:false};
 assert.equal(first.save(data),true);const nextReport=page(storage,'user1-entity1-sessionA').load();assert.deepEqual(JSON.parse(JSON.stringify(nextReport.messages)),data.messages);assert.equal(nextReport.open,true);assert.equal(nextReport.draft,data.draft);assert.equal(nextReport.speak,false);
});
test('Another user, entity or renewed session cannot restore the old conversation',()=>{
 const storage=new Storage();page(storage,'user1-entity1-A').save({messages:[{role:'user',text:'privado'}]});const other=page(storage,'user2-entity1-B');assert.equal(other.load(),null);other.save({messages:[]});assert.equal(page(storage,'user1-entity1-A').load(),null);
});
test('Expired or broken state is discarded; blocked storage does not break reporting',()=>{
 const storage=new Storage();page(storage,'A',100).save({messages:[]});assert.equal(page(storage,'A',7200200).load(),null);storage.setItem('sb-assistant-v2:A','invalid');assert.equal(page(storage,'A').load(),null);
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');}};assert.equal(page(blocked,'A').load(),null);assert.equal(page(blocked,'A').save({messages:[]}),false);
});
test('Interrupted question and bounded history survive navigation without automatically repeating a request',()=>{
 const storage=new Storage();page(storage,'A').save({messages:Array.from({length:30},(_,i)=>({role:'user',text:String(i)})),pending:true,pendingQuestion:'¿y el stock?',open:true});const data=page(storage,'A').load();assert.equal(data.messages.length,24);assert.equal(data.pendingQuestion,'¿y el stock?');assert.equal(data.pending,true);
});
