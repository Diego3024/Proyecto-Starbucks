(function(){
  "use strict";
  var h=SB.h,ui=SB.ui;
  function render(c){var s=c.summary;
    ui.setExport(()=>({kpis:[["Incidencias",s.total],["Abiertas",s.open],["Cerradas",s.closed],["Resolución media (horas)",s.averageHours==null?"Sin medición":h.number(s.averageHours)]],
      headers:["Ticket","Asunto","Sede","Severidad","Responsable","Estado actual","Creado","Cerrado","Resolución horas"],
      rows:ui.tableRows('tickets').map(r=>[r.id,r.subject,r.site,r.severity,r.assignee,r.statusLabel,h.timestamp(r.createdAt),h.timestamp(r.closedAt),r.resolutionHours==null?"":r.resolutionHours])}));
    var metrics='<section class="kpi-grid">'+ui.kpi('Incidencias del período',h.number(s.total),'tickets',null,'por fecha de creación',true)+
      ui.kpi('Abiertas actualmente',h.number(s.open),'clock-3',null,'estado actual de esta selección')+
      ui.kpi('Cerradas',h.number(s.closed),'circle-check',null,'con cierre registrado')+
      ui.kpi('Resolución media',s.averageHours==null?'Sin medición':h.number(s.averageHours)+' h','timer',null,'sólo cerradas con fechas válidas')+'</section>';
    var chart='<section class="card">'+ui.cardHeader('Incidencias creadas por día','Volumen del período; no mide caídas del servidor')+'<div class="card-body">'+(s.total?'<div class="chart-frame"><canvas id="tickets-chart" role="img" aria-label="Incidencias por día"></canvas></div>':h.empty())+'</div></section>';
    var side='<section class="metric-panel"><span class="metric-icon">'+h.icon('headset')+'</span><h2>Prioridad de atención</h2><strong class="big-number">'+h.number(s.critical)+'</strong><p>Abiertas de severidad alta o bloqueante en esta selección.</p><div class="compact-note">'+h.number(s.cancelled)+' canceladas. La severidad procede del ticket; no se asigna un SLA inexistente. El estado se consulta ahora, aunque la fecha de creación sea histórica.</div></section>';
    var table=ui.table({id:'tickets',title:'Cola de soporte',subtitle:'Estado actual de los tickets creados en el período seleccionado',rows:c.rows,searchFields:['id','subject','site','assignee','severity','statusLabel'],sortKey:'createdAt',
      columns:[{key:'id',label:'Ticket',render:r=>h.reference(r.id)},{key:'subject',label:'Asunto'},{key:'site',label:'Sede'},{key:'severity',label:'Severidad'},{key:'assignee',label:'Responsable'},
        {key:'status',label:'Estado',render:r=>h.status(r.status,r.statusLabel)},{key:'createdAt',label:'Creado',render:r=>h.timestamp(r.createdAt)},{key:'action',label:'Detalle',sortable:false,render:r=>ui.detailButton(r.id)}],
      onDetail:r=>ui.recordDetail('Detalle de incidencia',r,[["Asunto",r.subject],["Sede",r.site],["Responsable",r.assignee],["Severidad",r.severity],["Creada",h.timestamp(r.createdAt)],["Cerrada",h.timestamp(r.closedAt)],["Resolución",r.resolutionHours==null?'Sin cierre medible':h.number(r.resolutionHours)+' horas']],
        'Sólo lectura. No se muestran mensajes, correos ni notas privadas del ticket.')});
    return metrics+'<div class="report-grid">'+chart+side+'</div>'+table;
  }
  ui.mount('tickets',render,c=>{if(c.rows.length){var t=SB.store.timeline(c.rows,c.state.period);SB.charts.bars('tickets-chart',t.labels,t.values,'#388360',false);}});
})();
