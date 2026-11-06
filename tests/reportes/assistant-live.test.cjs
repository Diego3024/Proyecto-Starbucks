const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../../dolibarr/starbuckskpi/portal/assistant-live.js'),'utf8');
function environment(query){
 let socket,trackStopped=false,context,playbackStopped=false;
 const track={stop(){trackStopped=true;}},stream={getTracks:()=>[track]};
 class AudioContext{
  constructor(){context=this;this.sampleRate=48000;this.currentTime=0;this.destination={};}
  resume(){return Promise.resolve();}close(){return Promise.resolve();}createMediaStreamSource(){return {connect(){},disconnect(){}};}
  createScriptProcessor(){return this.processor={connect(){},disconnect(){},onaudioprocess:null};}createGain(){return {gain:{value:1},connect(){},disconnect(){}};}
  createBuffer(ch,n,rate){return {duration:n/rate,getChannelData(){return new Float32Array(n);}};}
  createBufferSource(){return {connect(){},start(){},stop(){playbackStopped=true;}};}
 }
 class WebSocket{constructor(){socket=this;this.readyState=1;this.bufferedAmount=0;this.sent=[];}send(text){this.sent.push(JSON.parse(text));}close(){this.readyState=3;}}
 const statuses=[],messages=[],states=[],root={isSecureContext:true,navigator:{mediaDevices:{getUserMedia:async()=>stream}},AudioContext,WebSocket};
 const sandbox={window:root,FormData,AbortController,TextDecoder,Blob,Uint8Array,Int16Array,Float32Array,DataView,JSON,Math,Number,Set,setTimeout,clearTimeout,atob,btoa,fetch:async()=>({ok:true,json:async()=>({token:'auth_tokens/abc_123',model:'gemini-3.8-live',durationSeconds:240})})};vm.createContext(sandbox);vm.runInContext(script,sandbox);
 const live=root.SBAssistantLive.create({root:'/module',token:'csrf',status:s=>statuses.push(s),changed:s=>states.push(s),transcript:(role,text)=>messages.push({role,text}),query});
 return {live,get socket(){return socket;},get context(){return context;},get stopped(){return trackStopped;},get playbackStopped(){return playbackStopped;},statuses,messages,states};
}
test('Live audio starts only after setup, interrupts playback, and releases microphone on stop',async()=>{
 const e=environment(async()=>({respuesta:'ocho unidades'}));await e.live.start();e.socket.onopen();
 assert.equal(e.socket.sent[0].setup.model,'models/gemini-3.8-live');
 const chunk={inputBuffer:{getChannelData:()=>new Float32Array([0,0.5,-0.5])}};e.context.processor.onaudioprocess(chunk);assert.equal(e.socket.sent.length,1);
 await e.socket.onmessage({data:JSON.stringify({setupComplete:{}})});e.context.processor.onaudioprocess(chunk);assert.ok(e.socket.sent.some(m=>m.realtimeInput?.audio?.mimeType==='audio/pcm;rate=48000'));
 await e.socket.onmessage({data:JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:'AAABAA=='}}]}}})});
 await e.socket.onmessage({data:JSON.stringify({serverContent:{interrupted:true}})});assert.ok(e.playbackStopped);
 e.live.stop();assert.ok(e.stopped);assert.equal(e.socket.readyState,3);assert.equal(e.states.at(-1),false);
});
test('Live tool calls pause audio, query Dolibarr, and discard cancelled responses',async()=>{
 let resolve;const e=environment(()=>new Promise(r=>resolve=r));await e.live.start();e.socket.onopen();await e.socket.onmessage({data:JSON.stringify({setupComplete:{}})});
 await e.socket.onmessage({data:JSON.stringify({toolCall:{functionCalls:[{id:'1',name:'consultar_dolibarr',args:{pregunta:'ventas en septiembre'}}]}})});
 const before=e.socket.sent.length;e.context.processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array([0])}});assert.equal(e.socket.sent.length,before);
 await e.socket.onmessage({data:JSON.stringify({toolCallCancellation:{ids:['1']}})});resolve({respuesta:'resultado antiguo'});await new Promise(r=>setTimeout(r,0));assert.equal(e.socket.sent.some(m=>m.toolResponse),false);e.live.stop();
});
