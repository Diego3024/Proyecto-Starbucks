(function(){
  "use strict";
  var h=SB.h,ui=SB.ui;
  function render(c){var s=c.summary,a=SB_BOOTSTRAP.payload.availability||{};
    ui.setExport(()=>({period:'Consulta actual · '+SB_BOOTSTRAP.meta.today,category:'Estado actual de la entidad · '+c.state.status,
      kpis:[["Controles",s.total],["Sin diferencias detectadas",s.ok],["Por revisar",s.review]],headers:['Control','Alcance','Resultado','Registros por revisar','Detalle'],rows:ui.tableRows('health').map(r=>[r.name,r.scope,r.statusLabel,r.affected,r.detail])}));
    var metrics='<section class="kpi-grid">'+ui.kpi('Controles evaluados',h.number(s.total),'database',null,'estado actual',true)+ui.kpi('Sin diferencias detectadas',h.number(s.ok),'shield-check',null,'en los controles enumerados')+
      ui.kpi('Controles por revisar',h.number(s.review),'triangle-alert',null,'no equivale a indisponibilidad')+ui.kpi('Fuentes nativas', 'Dolibarr','plug-zap',null,'lectura de la misma entidad')+'</section>';
    var chart='<section class="card">'+ui.cardHeader('Resultado de los controles','No constituye una auditoría integral del ERP')+'<div class="card-body">'+(s.total?'<div class="chart-frame"><canvas id="health-chart" role="img" aria-label="Resultado por control"></canvas></div>':h.empty())+'</div></section>';
    var sources='<section class="metric-panel"><span class="metric-icon">'+h.icon('database-zap')+'</span><h2>Fuentes disponibles</h2><p>'+h.number(a.tickets||0)+' incidencias · '+h.number(a.nativePayments||0)+' pagos nativos.</p><p>Mercado Pago: '+h.number(a.gatewayPayments||0)+' operaciones.<br>Notificaciones: '+h.number(a.notifications||0)+' · correos: '+h.number(a.emails||0)+'.</p><div class="compact-note">Estos conteos corresponden a todos los registros consultados. Una integración sin actividad no significa que la base esté desconectada. No se fabrican eventos ni se envían correos. No se han medido uptime, CPU ni respaldos.</div></section>';
    var table=ui.table({id:'health',title:'Controles de calidad de datos',subtitle:'Resultado al momento de consultar; sin filtro histórico',rows:c.rows,searchFields:['name','scope','statusLabel'],sortKey:'affected',
      columns:[{key:'name',label:'Control'},{key:'scope',label:'Alcance'},{key:'status',label:'Resultado',render:r=>h.status(r.status,r.statusLabel)},{key:'affected',label:'Por revisar',align:'right',render:r=>h.number(r.affected)},{key:'detail',label:'Observación'}]});
    return metrics+'<div class="report-grid">'+chart+sources+'</div>'+table;
  }
  ui.mount('health',render,c=>{if(c.rows.length)SB.charts.bars('health-chart',c.rows.map(r=>r.name),c.rows.map(r=>r.affected),c.rows.map(r=>r.status==='ok'?'#006241':'#d2ac63'),true);});
})();
