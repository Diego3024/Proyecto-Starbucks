(function(){
 'use strict';
 const b=window.SB_BOOTSTRAP;if(!b)return;
 const launcher=document.createElement('button');launcher.className='ai-launch';launcher.textContent='✦ Asistente';launcher.setAttribute('aria-expanded','false');launcher.setAttribute('aria-controls','ai-panel');
 const panel=document.createElement('aside');panel.id='ai-panel';panel.className='ai-panel';panel.hidden=true;panel.setAttribute('aria-label','Asistente de reportes');
 panel.innerHTML='<header><div><strong>✦ Asistente de reportes</strong><small id="ai-status">Consulta de ventas con respaldo</small></div><button type="button" id="ai-close" aria-label="Cerrar asistente">×</button></header><div class="ai-messages" role="log" aria-live="polite"></div><div class="ai-suggestions"><button type="button">¿Cuánto vendimos en el período seleccionado?</button><button type="button">Compara con el mes anterior y propón tres acciones</button></div><form class="ai-form"><label for="ai-question">Pregunta por un producto, período o tendencia</label><textarea id="ai-question" rows="2" maxlength="1500" placeholder="Ej.: ¿Cuánto vendimos de Latte en septiembre?"></textarea><div><button type="button" id="ai-mic">🎙 Hablar</button><label class="ai-read"><input type="checkbox" id="ai-speak" checked> Leer respuesta</label><button type="submit" id="ai-send">Enviar</button></div></form><p class="ai-note">Ventas académicas. Las estrategias son propuestas. Tu consulta y un resumen de cifras se envían a Gemini.</p>';
 document.body.append(launcher,panel);
 const messages=panel.querySelector('.ai-messages'),input=panel.querySelector('textarea'),status=panel.querySelector('#ai-status'),send=panel.querySelector('#ai-send'),mic=panel.querySelector('#ai-mic');
 let history=[],busy=false,recognition=null,listening=false,controller=null;
 function message(role,text){const block=document.createElement('div');block.className='ai-message ai-'+role;const label=document.createElement('strong');label.textContent=role==='user'?'Tú':'Asistente';const content=document.createElement('p');content.textContent=text;block.append(label,content);messages.append(block);messages.scrollTop=messages.scrollHeight;return block;}
 function stop(){if(recognition)recognition.stop();if(window.speechSynthesis)window.speechSynthesis.cancel();}
 function toggle(open){panel.hidden=!open;launcher.hidden=open;launcher.setAttribute('aria-expanded',String(open));if(open)input.focus();else{stop();launcher.focus();}}
 launcher.addEventListener('click',()=>toggle(true));panel.querySelector('#ai-close').addEventListener('click',()=>toggle(false));
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
 message('assistant','Hola, '+b.login+'. Puedes consultar ventas por producto y fecha, comparar meses y preparar acciones comerciales con cifras de Dolibarr.');
 panel.querySelectorAll('.ai-suggestions button').forEach(button=>button.addEventListener('click',()=>{input.value=button.textContent;panel.querySelector('form').requestSubmit();}));
 function facts(block,data){if(!data.evidence)return;const e=data.evidence,details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Ver cifras consultadas en Dolibarr';details.append(summary);
 const fmt=new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'});const p=document.createElement('p');p.textContent='Del '+e.period.join(' al ')+'. Facturado neto: '+fmt.format(Number(e.current.net_cents)/100)+'. Unidades: '+e.current.units+'. Comprobantes: '+e.current.invoices+'. Última factura disponible: '+(e.latestInvoice||'sin registros')+'. Consulta: '+new Date(e.queriedAt).toLocaleString('es-PE');details.append(p);
 for(const source of data.sources||[]){const a=document.createElement('a');a.textContent=source.label;a.href=b.moduleRoot+'/'+source.url;details.append(a);}block.append(details);}
 panel.querySelector('form').addEventListener('submit',async e=>{
  e.preventDefault();const question=input.value.trim();if(!question||busy)return;stop();busy=true;send.disabled=true;mic.disabled=true;status.textContent='Consultando datos…';message('user',question);input.value='';controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),110000);
  try{const state=window.SB?.ui?.context()?.state||{};const form=new FormData();form.set('token',b.assistantToken);form.set('action','ask');form.set('question',question);form.set('period',state.period||state.date?.slice(0,7)||b.meta.cutoff.slice(0,7));form.set('history',JSON.stringify(history.slice(-4)));
   const response=await fetch(b.moduleRoot+'/assistant.php',{method:'POST',credentials:'same-origin',body:form,signal:controller.signal});const type=response.headers.get('content-type')||'';if(!type.includes('application/json'))throw new Error('La sesión terminó o el servidor rechazó la consulta. Actualiza la página.');const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudo consultar.');
   const block=message('assistant',data.answer);facts(block,data);for(const choice of data.choices||[]){const button=document.createElement('button');button.type='button';button.textContent=choice.label+' · '+choice.ref;button.addEventListener('click',()=>{input.value=question+' Producto exacto: '+choice.ref;panel.querySelector('form').requestSubmit();});block.append(button);}history.push({role:'user',text:question},{role:'assistant',text:data.answer});history=history.slice(-6);status.textContent='Respuesta recibida';
   if(!panel.hidden&&panel.querySelector('#ai-speak').checked&&window.speechSynthesis){const voice=new SpeechSynthesisUtterance(data.answer.replace(/[*#`]/g,''));voice.lang='es-PE';window.speechSynthesis.speak(voice);}
  }catch(error){message('assistant',error.name==='AbortError'?'La consulta tardó demasiado. Intenta nuevamente.':error.message);status.textContent='Consulta no completada';}
  finally{clearTimeout(timeout);busy=false;send.disabled=false;mic.disabled=false;controller=null;}
 });
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 mic.addEventListener('click',()=>{
  if(listening){recognition.stop();return;}
  if(!window.isSecureContext){message('assistant','Para usar el micrófono abre Dolibarr mediante HTTPS con un certificado de confianza. Puedes escribir mientras tanto.');return;}
  if(!SR){message('assistant','Este navegador no admite dictado. Usa Chrome o Edge compatible, o escribe tu pregunta.');return;}
  stop();recognition=new SR();recognition.lang='es-PE';recognition.interimResults=true;recognition.continuous=false;let finalText='';
  recognition.onstart=()=>{listening=true;mic.textContent='■ Terminar';status.textContent='Escuchando… El dictado puede usar el servicio de voz del navegador';};
  recognition.onresult=e=>{let preview='';for(let i=0;i<e.results.length;i++){preview+=e.results[i][0].transcript;if(e.results[i].isFinal)finalText=e.results[i][0].transcript;}input.value=preview;};
  recognition.onerror=()=>{status.textContent='No se pudo escuchar. Revisa el permiso del micrófono o escribe.';};
  recognition.onend=()=>{listening=false;mic.textContent='🎙 Hablar';if(finalText&&!busy&&!panel.hidden){input.value=finalText;panel.querySelector('form').requestSubmit();}};
  recognition.start();
 });
 window.addEventListener('pagehide',()=>{stop();if(controller)controller.abort();});
})();
