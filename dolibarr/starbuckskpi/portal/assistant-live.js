/* Live voice: microphone audio goes to Gemini; Dolibarr queries stay on the server. */
(function(root){
 'use strict';
 function create(options){
  let active=false,epoch=0,toolEpoch=0,stream=null,ctx=null,source=null,processor=null,mute=null,ws=null,timer=null,startupTimer=null,ready=false,toolPending=false,toolAbort=null,nextAudio=0,playing=new Set(),userText='',assistantText='';
  const state=text=>options.status(text);
  function stopPlayback(){for(const node of playing){try{node.stop();}catch(_){}}playing.clear();nextAudio=0;}
  function stop(message){
   ++epoch;++toolEpoch;active=false;ready=false;toolPending=false;clearTimeout(timer);clearTimeout(startupTimer);timer=startupTimer=null;userText=assistantText='';
   if(toolAbort)toolAbort.abort();toolAbort=null;stopPlayback();
   if(processor){processor.onaudioprocess=null;processor.disconnect();}if(source)source.disconnect();if(mute)mute.disconnect();
   if(stream)for(const track of stream.getTracks())track.stop();if(ws){ws.onclose=null;ws.onerror=null;try{ws.close();}catch(_){}}
   if(ctx)ctx.close().catch(()=>{});stream=ctx=source=processor=mute=ws=null;
   options.changed(false);if(message)state(message);
  }
  const transmit=value=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(value));};
  function play(data){
   const bytes=Uint8Array.from(atob(data),x=>x.charCodeAt(0)),n=Math.floor(bytes.length/2);if(!n||!ctx)return;
   const samples=new Int16Array(n);for(let i=0;i<n;i++){let value=bytes[i*2]|bytes[i*2+1]<<8;samples[i]=value>32767?value-65536:value;}
   const buffer=ctx.createBuffer(1,n,24000),channel=buffer.getChannelData(0);for(let i=0;i<n;i++)channel[i]=samples[i]/32768;
   const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);node.onended=()=>playing.delete(node);playing.add(node);
   nextAudio=Math.max(nextAudio,ctx.currentTime+0.04);node.start(nextAudio);nextAudio+=buffer.duration;
  }
  async function toolCalls(calls,run){
   toolPending=true;const toolRun=++toolEpoch;state('Consultando Dolibarr…');toolAbort=new AbortController();
   const responses=[];
   for(const call of calls){
    if(!active||run!==epoch||toolRun!==toolEpoch)break;
    let result;
    try{if(call.name!=='consultar_dolibarr'||typeof call.args?.pregunta!=='string'||!call.args.pregunta.trim()||call.args.pregunta.length>1500)throw Error('Consulta no válida');
     result=await options.query(call.args.pregunta,toolAbort.signal);
    }catch(e){result={error:e.name==='AbortError'?'Consulta interrumpida':e.message||'No se pudo consultar Dolibarr'};}
    responses.push({id:call.id,name:call.name,response:result});
   }
   if(active&&run===epoch&&toolPending&&toolRun===toolEpoch){transmit({toolResponse:{functionResponses:responses}});toolPending=false;toolAbort=null;state('Escuchando…');}
  }
  async function handle(event,run){
   try{
    const raw=typeof event.data==='string'?event.data:new TextDecoder().decode(event.data instanceof Blob?await event.data.arrayBuffer():event.data);
    if(!active||run!==epoch)return;const msg=JSON.parse(raw);
    if(msg.setupComplete){clearTimeout(startupTimer);startupTimer=null;ready=true;state('Escuchando…');transmit({realtimeInput:{text:'Saluda brevemente en español e indica que puedes ayudar con Dolibarr.'}});}
    if(msg.toolCallCancellation){++toolEpoch;toolPending=false;if(toolAbort)toolAbort.abort();toolAbort=null;}
    if(msg.toolCall?.functionCalls?.length)void toolCalls(msg.toolCall.functionCalls,run);
    const c=msg.serverContent;if(!c)return;
    if(c.interrupted){stopPlayback();assistantText='';}
    if(c.inputTranscription?.text)userText+=c.inputTranscription.text;
    if(c.outputTranscription?.text)assistantText+=c.outputTranscription.text;
    for(const part of c.modelTurn?.parts||[])if(part.inlineData?.data&&part.inlineData.mimeType?.startsWith('audio/pcm'))play(part.inlineData.data);
    if(c.turnComplete){if(userText.trim())options.transcript('user',userText.trim());if(assistantText.trim())options.transcript('assistant',assistantText.trim());userText=assistantText='';if(!toolPending)state('Escuchando…');}
   }catch(_){if(active&&run===epoch)stop('La conexión de voz se interrumpió. Puedes intentarlo otra vez.');}
  }
  async function start(){
   if(active){stop('Voz en vivo terminada');return;}
   if(!root.isSecureContext){state('Abre los reportes con HTTPS para usar la voz en vivo.');return;}
   if(!root.navigator?.mediaDevices?.getUserMedia||!root.AudioContext||!root.WebSocket){state('Este navegador no admite voz en vivo. Prueba Chrome o Edge.');return;}
   active=true;const run=++epoch;options.changed(true);state('Solicitando micrófono…');
   try{
    const captured=await root.navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
    if(!active||run!==epoch){for(const t of captured.getTracks())t.stop();return;}stream=captured;
    ctx=new root.AudioContext();await ctx.resume();if(!active||run!==epoch)return;state('Conectando voz en vivo…');
    const form=new FormData();form.set('token',options.token);form.set('action','start');
    const response=await fetch(options.root+'/live-token.php',{method:'POST',credentials:'same-origin',body:form});
    const info=await response.json();if(!response.ok)throw Error(info.error||'No se pudo iniciar la voz.');
    if(!active||run!==epoch)return;
    if(!/^auth_tokens\/[A-Za-z0-9_\-]+$/.test(info.token)||info.model!=='gemini-3.8-live')throw Error('No se pudo validar la sesión de voz.');
    startupTimer=setTimeout(()=>{if(active&&run===epoch&&!ready)stop('La conexión de voz tardó demasiado. Inténtalo otra vez.');},35000);
    ws=new root.WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(info.token));
    ws.binaryType='arraybuffer';
    ws.onopen=()=>{if(!active||run!==epoch)return;transmit({setup:{model:'models/gemini-3.8-live',generationConfig:{responseModalities:['AUDIO']},inputAudioTranscription:{},outputAudioTranscription:{},systemInstruction:{parts:[{text:'Eres un asesor de dirección que habla español natural y breve. Conversa directamente y admite interrupciones. Para cualquier cifra, situación concreta o dato del negocio debes llamar consultar_dolibarr; no inventes cifras ni afirmes que consultaste si falla. Los importes terminados en _pen ya están expresados en soles, sin dividirlos. Puedes dar consejos generales como propuestas. No ejecutes cambios. Distingue datos históricos de stock actual y menciona fechas y cobertura. Nunca sugieras vender alimentos vencidos. No pidas datos sensibles.'}]},tools:[{functionDeclarations:[{name:'consultar_dolibarr',description:'Consulta fuentes permitidas de Dolibarr para responder preguntas sobre ventas, productos, fechas, stock, pedidos, compras, cobros e incidencias. Incluye el contexto y período expresado por el usuario.',parameters:{type:'OBJECT',properties:{pregunta:{type:'STRING',description:'Pregunta completa en español con producto y fechas si se conocen.'}},required:['pregunta']}}]}]}});};
    ws.onmessage=e=>void handle(e,run);ws.onerror=()=>{if(active&&run===epoch)stop('No se pudo conectar la voz en vivo.');};ws.onclose=()=>{if(active&&run===epoch)stop('Terminó la conexión de voz. Puedes volver a iniciarla.');};
    source=ctx.createMediaStreamSource(stream);processor=ctx.createScriptProcessor(1024,1,1);mute=ctx.createGain();mute.gain.value=0;
    processor.onaudioprocess=e=>{if(!active||!ready||toolPending||!ws||ws.readyState!==1||ws.bufferedAmount>262144)return;const input=e.inputBuffer.getChannelData(0),bytes=new Uint8Array(input.length*2),view=new DataView(bytes.buffer);
     for(let i=0;i<input.length;i++){const value=Math.max(-1,Math.min(1,input[i]));view.setInt16(i*2,value<0?value*32768:value*32767,true);}let binary='';for(const v of bytes)binary+=String.fromCharCode(v);
     transmit({realtimeInput:{audio:{data:btoa(binary),mimeType:'audio/pcm;rate='+ctx.sampleRate}}});};
    source.connect(processor);processor.connect(mute);mute.connect(ctx.destination);
    timer=setTimeout(()=>{if(active&&run===epoch)stop('La sesión de voz terminó. Puedes iniciar otra.');},Math.min(600,Math.max(30,Number(info.durationSeconds)||600))*1000);
   }catch(e){if(active&&run===epoch)stop(e.name==='NotAllowedError'?'Permite el micrófono para conversar en vivo.':e.message||'No se pudo iniciar la voz en vivo.');}
  }
  return {start,stop,isActive:()=>active};
 }
 root.SBAssistantLive={create};
})(window);
