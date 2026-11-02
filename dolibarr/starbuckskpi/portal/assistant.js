(function(){
 'use strict';
 const b=window.SB_BOOTSTRAP;if(!b)return;
 const launcher=document.createElement('button');launcher.className='ai-launch';launcher.textContent='✦ Asistente';launcher.setAttribute('aria-expanded','false');launcher.setAttribute('aria-controls','ai-panel');
 const panel=document.createElement('aside');panel.id='ai-panel';panel.className='ai-panel';panel.hidden=true;panel.setAttribute('aria-label','Asesor de dirección');
 panel.innerHTML='<header><div><strong>✦ Asesor de dirección</strong><small id="ai-status">Conversemos sobre tu negocio</small></div><button type="button" id="ai-close" aria-label="Cerrar asistente">×</button></header><div class="ai-messages" role="log" aria-live="polite"></div><div class="ai-suggestions"><button type="button">En los últimos 3 meses, ¿cuáles son los productos menos vendidos?</button><button type="button">¿Qué harías para vender más el próximo mes?</button><button type="button" id="ai-clear">Nueva conversación</button></div><form class="ai-form"><label for="ai-question">Consulta cifras, pide consejo o explora una idea</label><textarea id="ai-question" rows="2" maxlength="1500" placeholder="Ej.: ¿Cómo mejorarías la venta de estos productos?"></textarea><div><button type="button" id="ai-mic">🎙 Hablar</button><label class="ai-read"><input type="checkbox" id="ai-speak" checked> Leer respuesta</label><button type="submit" id="ai-send">Enviar</button></div></form><p class="ai-note">Datos académicos. Las cifras se respaldan con las fuentes permitidas de Dolibarr. Los consejos son propuestas. Gemini recibe tu consulta y resúmenes.</p>';
 document.body.append(launcher,panel);
 const messages=panel.querySelector('.ai-messages'),input=panel.querySelector('textarea'),status=panel.querySelector('#ai-status'),send=panel.querySelector('#ai-send'),mic=panel.querySelector('#ai-mic');
 let history=[],records=[],busy=false,recognition=null,listening=false,controller=null,leaving=false,restoring=true,pendingQuestion='',autoSubmitSpeech=false;
 let memory=null;try{memory=window.SBAssistantSession?.create(window.sessionStorage,b.assistantConversationId||b.login+':'+b.meta.entity);}catch(_){}
 const saved=memory?.load();
 function contextOf(data){if(data?.context)return data.context;const e=data?.evidence;if(!e?.period||!e?.comparison)return null;return {analysis:{from:e.period[0],to:e.period[1],prior_from:e.comparison[0],prior_to:e.comparison[1],product:e.products?.length===1?e.products[0].ref:'',ranking:{direction:e.ranking?.order||'desc',metric:e.ranking?.metric||'units'}},focusRefs:e.ranking?.order==='asc'?(e.ranking.rows||[]).map(r=>r.ref):[]};}
 let conversationContext=saved?.context||null;
 if(!conversationContext)for(const record of [...(saved?.messages||[])].reverse()){conversationContext=contextOf(record.data);if(conversationContext)break;}
 function save(){if(!restoring&&!leaving)memory?.save({messages:records,history:history.slice(-10),context:conversationContext,open:!panel.hidden,draft:input.value,speak:panel.querySelector('#ai-speak').checked,pending:busy,pendingQuestion});}
 function choices(block,data,question){for(const choice of data.choices||[]){const button=document.createElement('button');button.type='button';button.textContent=choice.label+' · '+choice.ref;button.addEventListener('click',()=>{input.value=question+' Producto exacto: '+choice.ref;panel.querySelector('form').requestSubmit();});block.append(button);}}
 function message(role,text,data=null,question=''){const block=document.createElement('div');block.className='ai-message ai-'+role;const label=document.createElement('strong');label.textContent=role==='user'?'Tú':'Asistente';const content=document.createElement('p');content.textContent=text;block.append(label,content);messages.append(block);records.push({role,text,data,question});if(data){facts(block,data);choices(block,data,question);}messages.scrollTop=messages.scrollHeight;save();return block;}
 function stop(){autoSubmitSpeech=false;if(recognition)recognition.stop();if(window.speechSynthesis)window.speechSynthesis.cancel();}
 function toggle(open,focus=true){panel.hidden=!open;launcher.hidden=open;launcher.setAttribute('aria-expanded',String(open));if(focus){if(open)input.focus();else{stop();launcher.focus();}}save();}
 launcher.addEventListener('click',()=>toggle(true));panel.querySelector('#ai-close').addEventListener('click',()=>toggle(false));
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
 function greet(){message('assistant','Hola, '+b.login+'. Podemos revisar las cifras del negocio y pensar juntos qué hacer: ventas, campañas, operaciones o gestión del equipo. Conservaré el contexto de nuestra conversación al cambiar de reporte.');}
 if(saved){for(const r of saved.messages)message(r.role,r.text,r.data,r.question);history=Array.isArray(saved.history)?saved.history.slice(-10):[];input.value=saved.pending?saved.pendingQuestion||saved.draft||'':saved.draft||'';panel.querySelector('#ai-speak').checked=saved.speak!==false;toggle(!!saved.open,false);if(saved.pending)message('assistant','La consulta se interrumpió al cambiar de página. Conservé tu pregunta; puedes enviarla otra vez.');}else greet();
 restoring=false;save();
 panel.querySelector('#ai-clear').addEventListener('click',()=>{if(busy)return;stop();records=[];history=[];conversationContext=null;messages.replaceChildren();input.value='';greet();save();input.focus();});
 input.addEventListener('input',save);panel.querySelector('#ai-speak').addEventListener('change',()=>{if(!panel.querySelector('#ai-speak').checked)stop();save();});
 panel.querySelectorAll('.ai-suggestions button:not(#ai-clear)').forEach(button=>button.addEventListener('click',()=>{input.value=button.textContent;panel.querySelector('form').requestSubmit();}));
 function facts(block,data){if(!data.evidence)return;const e=data.evidence,details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=data.mode==='advice'?'Ver respaldo del consejo en Dolibarr':'Ver cifras consultadas en Dolibarr';details.append(summary);
 const fmt=new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'});const p=document.createElement('p');p.textContent='Del '+(e.period||[]).join(' al ')+'. '+(e.periodLabel||'')+'. '+(e.current?'Facturado neto: '+fmt.format(Number(e.current.net_cents)/100)+'. Unidades: '+e.current.units+'. Comprobantes: '+e.current.invoices+'. ':'')+'Última factura disponible: '+(e.latestInvoice||'sin medición')+'. Consulta: '+new Date(e.queriedAt).toLocaleString('es-PE');details.append(p);
 if(e.ranking?.rows?.length&&data.mode!=='advice'){const table=document.createElement('table'),caption=document.createElement('caption');caption.textContent=(e.ranking.order==='asc'?'Menos':'Más')+' vendidos por '+(e.ranking.metric==='units'?'unidades':'venta neta')+'; incluye cero ventas';table.append(caption);const head=document.createElement('tr');for(const text of ['Ref.','Producto','Unid.','Neto']){const th=document.createElement('th');th.textContent=text;th.setAttribute('scope','col');head.append(th);}table.append(head);for(const r of e.ranking.rows){const tr=document.createElement('tr');for(const value of [r.ref,r.product,r.units,fmt.format(Number(r.net_cents)/100)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}table.append(tr);}details.append(table);}
 if(e.sourcesConsulted){const p=document.createElement('p');p.textContent='Fuentes consultadas: '+e.sourcesConsulted.join('; ')+'. Stock, pendientes y estados son actuales; ventas, movimientos y conteos usan las fechas indicadas.';details.append(p);}
 const cross=e.crossSources||{},summaryLines=[];
 if(cross.stock?.status==='available'){const s=cross.stock.data;summaryLines.push('Stock actual: '+s.currentStock.length+' referencias consultadas al '+s.snapshotDate+'. Conteos del período: '+s.inventoryInPeriod.inventories+' inventarios y '+s.inventoryInPeriod.differences+' líneas con diferencias.');}
 if(cross.orders?.status==='available')summaryLines.push('Pedidos de clientes: '+cross.orders.data.createdInPeriod.documents+' creados en el período; '+cross.orders.data.pendingNow.documents+' pendientes actuales.');
 if(cross.purchases?.status==='available')summaryLines.push('Compras: '+cross.purchases.data.createdInPeriod.documents+' creadas en el período; '+cross.purchases.data.pendingNow.documents+' pendientes actuales de recepción.');
 if(cross.payments?.status==='available')summaryLines.push('Cobros asignados del período: '+fmt.format(Number(cross.payments.data.collectionsInPeriod.allocated_cents)/100)+'. Facturas con diferencia de cabecera y líneas: '+cross.payments.data.invoiceConsistency.header_line_mismatches+'.');
 if(cross.tickets?.status==='available')summaryLines.push('Incidencias creadas en el período: '+cross.tickets.data.createdInPeriodByState.reduce((n,r)=>n+Number(r.incidents),0)+', con su estado actual.');
 for(const text of summaryLines){const p=document.createElement('p');p.textContent=text;details.append(p);}
 for(const source of data.sources||[]){if(!/^reportes\.php\?/.test(source.url||''))continue;const a=document.createElement('a');a.textContent=source.label;a.href=b.moduleRoot+'/'+source.url;details.append(a,document.createElement('br'));}block.append(details);}
 panel.querySelector('form').addEventListener('submit',async e=>{
  e.preventDefault();const question=input.value.trim();if(!question||busy)return;stop();busy=true;pendingQuestion=question;send.disabled=true;mic.disabled=true;status.textContent='Preparando tu respuesta…';message('user',question);input.value='';save();controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),110000);
  try{const state=window.SB?.ui?.context()?.state||{};const form=new FormData();form.set('token',b.assistantToken);form.set('action','ask');form.set('question',question);form.set('period',state.period||state.date?.slice(0,7)||b.meta.cutoff.slice(0,7));form.set('history',JSON.stringify(history.slice(-10)));
   form.set('context',JSON.stringify(conversationContext));
   const response=await fetch(b.moduleRoot+'/assistant.php',{method:'POST',credentials:'same-origin',body:form,signal:controller.signal});const type=response.headers.get('content-type')||'';if(!type.includes('application/json'))throw new Error('La sesión terminó o el servidor rechazó la consulta. Actualiza la página.');const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudo consultar.');
   conversationContext=contextOf(data)||conversationContext;message('assistant',data.answer,data,question);history.push({role:'user',text:question},{role:'assistant',text:data.answer});history=history.slice(-10);status.textContent='Respuesta recibida';
   if(!panel.hidden&&panel.querySelector('#ai-speak').checked&&window.speechSynthesis){const voice=new SpeechSynthesisUtterance(data.answer.replace(/[*#`]/g,''));voice.lang='es-PE';window.speechSynthesis.speak(voice);}
  }catch(error){if(!leaving){message('assistant',error.name==='AbortError'?'La consulta tardó demasiado. Intenta nuevamente.':error.message);status.textContent='Consulta no completada';}}
  finally{clearTimeout(timeout);busy=false;pendingQuestion='';send.disabled=false;mic.disabled=false;controller=null;save();}
 });
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 mic.addEventListener('click',()=>{
  if(listening){recognition.stop();return;}
  if(!window.isSecureContext){message('assistant','Para usar el micrófono abre Dolibarr mediante HTTPS con un certificado de confianza. Puedes escribir mientras tanto.');return;}
  if(!SR){message('assistant','Este navegador no admite dictado. Usa Chrome o Edge compatible, o escribe tu pregunta.');return;}
  stop();autoSubmitSpeech=true;recognition=new SR();recognition.lang='es-PE';recognition.interimResults=true;recognition.continuous=false;let finalText='';
  recognition.onstart=()=>{listening=true;mic.textContent='■ Terminar';status.textContent='Escuchando… El dictado puede usar el servicio de voz del navegador';};
  recognition.onresult=e=>{let preview='';for(let i=0;i<e.results.length;i++){preview+=e.results[i][0].transcript;if(e.results[i].isFinal)finalText=e.results[i][0].transcript;}input.value=preview;};
  recognition.onerror=()=>{status.textContent='No se pudo escuchar. Revisa el permiso del micrófono o escribe.';};
  recognition.onend=()=>{listening=false;mic.textContent='🎙 Hablar';if(autoSubmitSpeech&&finalText&&!busy&&!panel.hidden){input.value=finalText;panel.querySelector('form').requestSubmit();}};
  recognition.start();
 });
 window.addEventListener('pagehide',()=>{save();leaving=true;stop();if(controller)controller.abort();});
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
})();
