(function(){
 'use strict';
 const b=window.SB_BOOTSTRAP;if(!b)return;
 const launcher=document.createElement('button');launcher.className='ai-launch';launcher.textContent='Asesor de dirección';launcher.setAttribute('aria-expanded','false');launcher.setAttribute('aria-controls','ai-panel');
 const panel=document.createElement('aside');panel.id='ai-panel';panel.className='ai-panel';panel.hidden=true;panel.setAttribute('aria-label','Asesor de dirección');
 panel.innerHTML='<header><div><strong>Asesor de dirección</strong><small id="ai-status">Análisis y toma de decisiones sobre Dolibarr</small></div><button type="button" id="ai-close" aria-label="Cerrar asistente">×</button></header><div class="ai-messages" role="log" aria-live="polite"></div><div class="ai-suggestions"><button type="button">En los últimos 3 meses, ¿cuáles son los productos menos vendidos?</button><button type="button">¿Qué harías para vender más el próximo mes?</button><button type="button" id="ai-clear">Nueva conversación</button></div><form class="ai-form"><label for="ai-question">Consulta cifras, pide consejo o explora una idea</label><textarea id="ai-question" rows="2" maxlength="1500" placeholder="Ej.: ¿Cómo mejorarías la venta de estos productos?"></textarea><div><button type="button" id="ai-mic">Dictar</button><button type="button" id="ai-live">Voz en vivo</button><label class="ai-read"><input type="checkbox" id="ai-speak" checked> Leer respuesta</label><button type="submit" id="ai-send">Enviar</button></div></form><p class="ai-note">Datos académicos. En voz en vivo, Gemini recibe el audio y los resúmenes consultados. Las cifras dependen de tus permisos.</p>';
 document.body.append(launcher,panel);
 const messages=panel.querySelector('.ai-messages'),input=panel.querySelector('textarea'),status=panel.querySelector('#ai-status'),send=panel.querySelector('#ai-send'),mic=panel.querySelector('#ai-mic'),liveButton=panel.querySelector('#ai-live');
 const note=panel.querySelector('.ai-note');if(note)note.append(' La sesión en vivo dura hasta 10 minutos.');
 let secureUrl=null;try{const url=new URL(b.assistantSecureUrl);if(url.protocol==='https:'&&!url.username&&!url.password)secureUrl=url;}catch(_){}
 if(!window.isSecureContext&&secureUrl){mic.textContent='Abrir HTTPS';mic.title='Abre los reportes con conexión segura para usar el micrófono';}
 let history=[],records=[],busy=false,recognition=null,listening=false,controller=null,leaving=false,restoring=true,pendingQuestion='',autoSubmitSpeech=false;
 let memory=null;try{memory=window.SBAssistantSession?.create(window.sessionStorage,b.assistantConversationId||b.login+':'+b.meta.entity);}catch(_){}
 const saved=memory?.load();
 function contextOf(data,question=''){if(data?.context)return data.context;const q=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(data?.mode==='advice'||/consej|estrateg|recomiend|recomenda|propon|sugier|campan|plan |vender mas|poder vender/.test(q))return null;const e=data?.evidence;if(!e?.period||!e?.comparison)return null;return {analysis:{from:e.period[0],to:e.period[1],prior_from:e.comparison[0],prior_to:e.comparison[1],product:e.products?.length===1?e.products[0].ref:'',ranking:{direction:e.ranking?.order||'desc',metric:e.ranking?.metric||'units'}},focusRefs:e.ranking?.order==='asc'?(e.ranking.rows||[]).map(r=>r.ref):[]};}
 let conversationContext=saved?.context||null;
 if(!conversationContext)for(const record of [...(saved?.messages||[])].reverse()){conversationContext=contextOf(record.data,record.question);if(conversationContext)break;}
 function save(){if(!restoring&&!leaving)memory?.save({messages:records,history:history.slice(-10),context:conversationContext,open:!panel.hidden,draft:input.value,speak:panel.querySelector('#ai-speak').checked,pending:busy,pendingQuestion});}
 function choices(block,data,question){for(const choice of data.choices||[]){const button=document.createElement('button');button.type='button';button.textContent=choice.label+' · '+choice.ref;button.addEventListener('click',()=>{input.value=question+' Producto exacto: '+choice.ref;panel.querySelector('form').requestSubmit();});block.append(button);}}
 function scenarioCard(block,text,question,data){
  const s=data?.scenario||null;
  if(!s||!(Number(s.baseSales)>0||Number(s.simSales)>0))return;
  const wrap=document.createElement('div');
  wrap.style.cssText='margin-top:10px;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;';
  const title=document.createElement('div');
  title.style.cssText='font-weight:700;font-size:12.5px;color:#006241;margin-bottom:4px;';
  title.textContent='Mini-dashboard de simulación: '+s.name;
  const sub=document.createElement('div');
  sub.style.cssText='font-size:11px;color:#475569;margin-bottom:8px;';
  sub.textContent=(s.sedeLabel||'Todas las sedes activas')+' · '+(s.baseLabel||'Últimos 30 días');
  const kpis=document.createElement('div');
  kpis.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;font-size:11.5px;';
  const fmtM=v=>(Number(v)<0?'-':'')+'S/ '+Math.abs(Math.round(Number(v)||0)).toLocaleString('es-PE');
  [['Venta 30d',fmtM(s.simSales)],['Contribución',fmtM(s.simContrib)],['Margen',Number(s.simMargin||0).toFixed(1)+' %']].forEach(([k,v])=>{
    const c=document.createElement('div');c.style.cssText='background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:6px;text-align:center;';
    c.innerHTML='<div style="color:#64748b;font-size:10.5px">'+k+'</div><div style="font-weight:700;color:#0f172a">'+v+'</div>';
    kpis.append(c);
  });
  const chBox=document.createElement('div');chBox.style.cssText='height:150px;position:relative;margin-bottom:10px;background:#fff;border-radius:6px;padding:6px;border:1px solid #e2e8f0;';
  const cv=document.createElement('canvas');chBox.append(cv);
  const btn=document.createElement('button');btn.type='button';
  btn.textContent='Descargar reporte ejecutivo PDF';
  btn.style.cssText='width:100%;background:#006241;color:#fff;border:none;padding:8px 12px;border-radius:6px;font-weight:600;font-size:12px;cursor:pointer;';
  btn.addEventListener('click',()=>{
    if(!window.jspdf?.jsPDF){alert('jsPDF no está disponible.');return;}
    const fullSc=(window.SB_ACTIVE_SCENARIO&&window.SB_ACTIVE_SCENARIO.name===s.name)?window.SB_ACTIVE_SCENARIO:s;
    const baseMargin=Number(fullSc.baseMargin ?? (Number(s.baseSales)>0?(Number(s.baseContrib)/Number(s.baseSales))*100:0)).toFixed(1);
    const doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
    doc.setFontSize(15);doc.setTextColor(0,98,65);
    doc.text('Starbucks Perú · Reporte Ejecutivo de Contingencia',14,18);
    doc.setFontSize(10);doc.setTextColor(71,85,105);
    doc.text('Escenario: '+s.name,14,25);
    doc.text('Alcance: '+(s.sedeLabel||'Todas las sedes')+' | '+(s.baseLabel||'Últimos 30 días'),14,31);
    doc.text('Generado por Asesor de dirección · '+new Date().toLocaleString('es-PE'),14,37);
    if(doc.autoTable){
      doc.autoTable({startY:42,head:[['Indicador (30 días)',s.baseLabel||'Base','Escenario simulado']],body:[['Venta neta',fmtM(s.baseSales),fmtM(s.simSales)],['Contribución neta',fmtM(s.baseContrib),fmtM(s.simContrib)],['Margen de contribución',baseMargin+' %',Number(s.simMargin||0).toFixed(1)+' %']],headStyles:{fillColor:[0,98,65]}});
      let y=doc.lastAutoTable.finalY+8;
      if(Array.isArray(fullSc.actions)&&fullSc.actions.length){
        doc.autoTable({startY:y,head:[['Área','Horizonte','Acción recomendada','KPI medible']],body:fullSc.actions,headStyles:{fillColor:[15,23,42]},styles:{fontSize:8}});
        y=doc.lastAutoTable.finalY+8;
      }
      doc.setFontSize(11);doc.setTextColor(0,98,65);doc.text('Recomendación del Asesor IA:',14,y);
      doc.setFontSize(9);doc.setTextColor(30,41,59);
      const lines=doc.splitTextToSize(text.replace(/\s+/g,' ').slice(0,2200),180);
      doc.text(lines,14,y+6);
    }
    doc.save('Reporte_Contingencia_'+(s.id||'simulacion')+'.pdf');
  });
  wrap.append(title,sub,kpis,chBox,btn);
  block.append(wrap);
  if(typeof Chart!=='undefined'){
    try{
      new Chart(cv.getContext('2d'),{
        type:'bar',
        data:{labels:['Venta neta','Contribución'],datasets:[{label:s.baseLabel||'Base (S/)',data:[s.baseSales,s.baseContrib],backgroundColor:'#94a3b8',borderRadius:4},{label:s.name,data:[s.simSales,s.simContrib],backgroundColor:Number(s.simContrib)<Number(s.baseContrib)?'#d97706':'#006241',borderRadius:4}]},
        options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10}}}},scales:{y:{beginAtZero:true,ticks:{font:{size:9}}}}}
      });
    }catch(e){}
  }
 }
 function message(role,text,data=null,question=''){const block=document.createElement('div');block.className='ai-message ai-'+role;const label=document.createElement('strong');label.textContent=role==='user'?'Tú':'Asistente';const content=document.createElement('p');content.textContent=text;block.append(label,content);messages.append(block);records.push({role,text,data,question});if(data){if(role==='assistant')scenarioCard(block,text,question,data);facts(block,data);choices(block,data,question);}messages.scrollTop=messages.scrollHeight;save();return block;}
 let live=null;
 function stop(){autoSubmitSpeech=false;if(recognition)recognition.stop();if(window.speechSynthesis)window.speechSynthesis.cancel();if(live?.isActive())live.stop();}
 function toggle(open,focus=true){panel.hidden=!open;launcher.hidden=open;launcher.setAttribute('aria-expanded',String(open));if(focus){if(open)input.focus();else{stop();launcher.focus();}}save();}
 launcher.addEventListener('click',()=>toggle(true));panel.querySelector('#ai-close').addEventListener('click',()=>toggle(false));
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
 function greet(){message('assistant','Hola, '+b.login+'. Podemos revisar las cifras del negocio y pensar juntos qué hacer: ventas, campañas, operaciones o gestión del equipo. Conservaré el contexto de nuestra conversación al cambiar de reporte.');}
 if(saved){for(const r of saved.messages)message(r.role,r.text,r.data,r.question);history=Array.isArray(saved.history)?saved.history.slice(-10):[];input.value=saved.pending?saved.pendingQuestion||saved.draft||'':saved.draft||'';panel.querySelector('#ai-speak').checked=saved.speak!==false;toggle(!!saved.open,false);if(saved.pending)message('assistant','La consulta se interrumpió al cambiar de página. Conservé tu pregunta; puedes enviarla otra vez.');}else greet();
 restoring=false;save();
 if(window.SBAssistantLive&&liveButton){
  live=window.SBAssistantLive.create({root:b.moduleRoot,token:b.assistantToken,status:text=>status.textContent=text,changed:on=>{liveButton.textContent=on?'■ Terminar voz':'◉ Voz en vivo';liveButton.setAttribute('aria-pressed',String(on));mic.disabled=on;send.disabled=on;},
   transcript:(role,text)=>{message(role,text);history.push({role,text});history=history.slice(-10);save();},
   query:async(question,signal)=>{const state=window.SB?.ui?.context()?.state||{},form=new FormData();form.set('token',b.assistantToken);form.set('action','ask');form.set('question',question);form.set('period',state.period||state.date?.slice(0,7)||b.meta.cutoff.slice(0,7));form.set('history',JSON.stringify(history.slice(-10)));form.set('context',JSON.stringify(conversationContext));form.set('voice_evidence','1');if(window.SB_ACTIVE_SCENARIO&&window.SB_ACTIVE_SCENARIO.id!=='base')form.set('scenario',JSON.stringify(window.SB_ACTIVE_SCENARIO));
    const response=await fetch(b.moduleRoot+'/assistant.php',{method:'POST',credentials:'same-origin',body:form,signal});const data=await response.json();if(!response.ok)throw Error(data.error||'No se pudo consultar Dolibarr.');
    conversationContext=contextOf(data)||conversationContext;if(data.evidence)message('assistant','Cifras consultadas en Dolibarr.',data,question);save();return {respuesta:data.answer,evidencia:data.liveEvidence||null,fuentes:data.sources||[],aclaracion:data.choices||[]};}
  });
  liveButton.addEventListener('click',()=>{if(live.isActive()){live.stop('Voz en vivo terminada');return;}if(busy)return;if(recognition)recognition.stop();if(window.speechSynthesis)window.speechSynthesis.cancel();void live.start();});
 }else if(liveButton){liveButton.disabled=true;liveButton.title='No se pudo cargar la voz en vivo; recarga la página.';}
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
   if(window.SB_ACTIVE_SCENARIO&&window.SB_ACTIVE_SCENARIO.id!=='base')form.set('scenario',JSON.stringify(window.SB_ACTIVE_SCENARIO));
   const response=await fetch(b.moduleRoot+'/assistant.php',{method:'POST',credentials:'same-origin',body:form,signal:controller.signal});const type=response.headers.get('content-type')||'';if(!type.includes('application/json'))throw new Error('La sesión terminó o el servidor rechazó la consulta. Actualiza la página.');const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudo consultar.');
   conversationContext=contextOf(data)||conversationContext;message('assistant',data.answer,data,question);history.push({role:'user',text:question},{role:'assistant',text:data.answer});history=history.slice(-10);status.textContent='Respuesta recibida';
   if(!panel.hidden&&panel.querySelector('#ai-speak').checked&&window.speechSynthesis){const voice=new SpeechSynthesisUtterance(data.answer.replace(/[*#`]/g,''));voice.lang='es-PE';window.speechSynthesis.speak(voice);}
  }catch(error){if(!leaving){if(!input.value)input.value=question;message('assistant',error.name==='AbortError'?'La consulta tardó demasiado. Tu pregunta está lista para reenviar.':error.message);status.textContent='Consulta no completada';}}
  finally{clearTimeout(timeout);busy=false;pendingQuestion='';send.disabled=false;mic.disabled=false;controller=null;save();}
 });
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 mic.addEventListener('click',()=>{
  if(listening){recognition.stop();return;}
  if(!window.isSecureContext){if(secureUrl){const state=window.SB?.ui?.context()?.state||{};if(state.period)secureUrl.searchParams.set('periodo',state.period);save();window.location.assign(secureUrl.href);}else message('assistant','Para usar el micrófono abre Dolibarr mediante HTTPS con un certificado de confianza. Puedes escribir mientras tanto.');return;}
  if(!SR){message('assistant','Este navegador no admite dictado. Usa Chrome o Edge compatible, o escribe tu pregunta.');return;}
  stop();autoSubmitSpeech=true;recognition=new SR();recognition.lang='es-PE';recognition.interimResults=true;recognition.continuous=false;let finalText='';
  recognition.onstart=()=>{listening=true;mic.textContent='■ Terminar';status.textContent='Escuchando… El dictado puede usar el servicio de voz del navegador';};
  recognition.onresult=e=>{let preview='';for(let i=0;i<e.results.length;i++){preview+=e.results[i][0].transcript;if(e.results[i].isFinal)finalText=e.results[i][0].transcript;}input.value=preview;};
  recognition.onerror=()=>{status.textContent='No se pudo escuchar. Revisa el permiso del micrófono o escribe.';};
  recognition.onend=()=>{listening=false;mic.textContent='🎙 Dictar';if(autoSubmitSpeech&&finalText&&!busy&&!panel.hidden){input.value=finalText;status.textContent='Dictado listo para revisar y enviar';input.focus();save();}};
  recognition.start();
 });
 window.addEventListener('pagehide',()=>{save();leaving=true;stop();if(controller)controller.abort();});
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
})();
