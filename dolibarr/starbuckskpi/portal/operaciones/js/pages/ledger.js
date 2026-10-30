(function () {
  "use strict";
  var h = SB.h, k = SB.report;
  function valued(c) { return c.state.ledgerFormat !== "physical"; }
  function title(c) { return valued(c) ? "Formato 13.1 · Inventario permanente valorizado" : "Formato 12.1 · Inventario permanente en unidades físicas"; }
  function product(c) { return SB.data.products.find(p => p.id === c.state.product) || {ref:"",name:"Producto sin seleccionar",unit:"sin unidad"}; }
  function metadata(c) {
    var p = product(c), company = SB_BOOTSTRAP.payload.company || {};
    var warehouse = SB.config.warehouses.find(w => w.id === c.state.warehouse);
    return [
      ["Período", c.state.date.slice(0,7) + " · corte " + h.dateLabel(c.state.date)],
      ["Razón social", company.name || "Pendiente de registrar"],
      ["RUC", company.ruc || "Pendiente de registrar"],
      ["Establecimiento / almacén", warehouse ? warehouse.name : "Pendiente"],
      ["Código de existencia", p.ref || p.id || "Pendiente"],
      ["Descripción", p.name],
      ["Tipo de existencia · tabla 5", "Pendiente de clasificación tributaria"],
      ["Unidad de medida", p.unit + " · código tabla 6 pendiente de validar"],
      ["Método de valuación", valued(c) ? "Promedio ponderado móvil · cálculo de consulta" : "No aplica a esta vista"],
      ["Alcance", "Reporte académico de consulta. Referencias internas; no es un archivo PLE validado."],
    ];
  }
  function opening(c) {
    var p = product(c), s = c.summary;
    return {id:"OPEN-"+c.state.date+"-"+c.state.warehouse+"-"+c.state.product, sequence:0, isOpening:true,
      date:c.state.date.slice(0,7)+"-01",time:"00:00:00",productName:p.name,unit:p.unit,reference:"Saldo inicial",
      documentType:"",documentSeries:"",documentNumber:"Saldo inicial",operationCode:"16",operationName:"Saldo inicial",
      label:"Saldo reconstruido al inicio del mes",entry:s.opening,exit:0,balance:s.opening,
      entryUnitCost:s.opening>0 && s.openingValueCents!=null?s.openingValueCents/(100*s.opening):null,
      entryValueCents:s.openingValueCents,exitUnitCost:null,exitValueCents:0,
      balanceUnitCost:s.opening>0 && s.openingValueCents!=null?s.openingValueCents/(100*s.opening):null,
      balanceValueCents:s.openingValueCents,status:"opening",statusLabel:"Saldo inicial"};
  }
  function unitCost(v) { return v == null ? "Sin costo" : new Intl.NumberFormat("es-PE",{minimumFractionDigits:4,maximumFractionDigits:4}).format(v); }
  function number(v) { return v == null || v === "" ? "—" : h.escape(v); }
  function columns(c) {
    var cols = [k.col("date","Fecha",h.dateLabel),k.col("documentType","Tipo doc.",number),k.col("documentSeries","Serie",number),
      k.col("documentNumber","Número / ref. interna",number),k.col("operationCode","Tipo operación",function(v,r){return h.escape((v || "99")+" · "+(r.operationName || "Otros"));})];
    [ ["entry","Entradas"], ["exit","Salidas"], ["balance","Saldo final"] ].forEach(function(pair){
      cols.push(k.col(pair[0], valued(c) ? "Cantidad" : pair[1], h.number, true));
      if (valued(c)) {
        cols.push(k.col(pair[0]+"UnitCost","Costo unitario",(v,r)=>r[pair[0]]?unitCost(v):"—",true));
        cols.push(k.col(pair[0]+"ValueCents","Costo total",k.money,true));
      }
    });
    return cols.map(col => Object.assign(col,{sortable:false}));
  }
  function fields(c) {
    var fields = [["Fecha","date",v=>v.split('-').reverse().join('/')],["Tipo doc.","documentType"],["Serie","documentSeries"],
      ["Número / referencia interna","documentNumber"],["Tipo operación (referencial)","operationCode"]];
    [["entry","Entrada"],["exit","Salida"],["balance","Saldo final"]].forEach(function(pair){
      fields.push([pair[1]+" cantidad",pair[0]]);
      if (valued(c)) { fields.push([pair[1]+" costo unitario PEN",pair[0]+"UnitCost",(v,r)=>r[pair[0]]?unitCost(v):"—"]);fields.push([pair[1]+" costo total PEN",pair[0]+"ValueCents",k.money]); }
    });
    return fields;
  }
  k.register({
    id:"ledger", exportTitle:title, metadata:metadata, formatId:c=>valued(c)?"sunat-valued":"sunat-physical",
    totals:function(c){var s=c.summary,entryValue=s.openingValueCents==null||s.entryValueCents==null?null:s.openingValueCents+s.entryValueCents;
      return ["Totales con saldo inicial","","","",""] .concat(valued(c)?[s.opening+s.entries,"",h.moneyFull(entryValue),s.exits,"",h.moneyFull(s.exitValueCents),s.closing,"",h.moneyFull(s.closingValueCents)]:[s.opening+s.entries,s.exits,s.closing]);},
    before:function(c){return '<section class="card ledger-heading"><h2>'+h.escape(title(c))+'</h2><dl>'+metadata(c).map(r=>'<div><dt>'+h.escape(r[0])+'</dt><dd>'+h.escape(r[1])+'</dd></div>').join("")+'</dl></section>';},
    metrics:function(c){var s=c.summary,u=product(c).unit==='sin unidad'?"":product(c).unit;return [
      ["Saldo inicial",h.qty(s.opening,u),"package","al inicio del mes"],
      ["Entradas del período",h.qty(s.entries,u),"arrow-down-left","sin sumar nuevamente el saldo inicial"],
      ["Salidas del período",h.qty(s.exits,u),"arrow-up-right","incluye ajustes negativos"],
      ["Saldo al corte",h.qty(s.closing,u),"scale",valued(c)?"Valor: "+h.moneyFull(s.closingValueCents):"inicial + entradas − salidas"]
    ];},
    chart:function(c){return k.chart("Evolución del saldo","Secuencia cronológica por producto y almacén","ledger-chart",c.rows.length);},
    side:function(c){return k.panel(h.escape(product(c).name),h.qty(c.summary.closing,product(c).unit),h.number(c.summary.total)+" movimientos del período.",
      valued(c)?"Los ingresos usan su costo registrado; las salidas se valorizan al promedio móvil. Si falta el costo histórico, el importe se muestra sin medición.":"Incluye el saldo inicial y los movimientos del mes hasta el corte. Cada almacén conserva su propio registro.","package-search");},
    after:function(c){SB.charts.series("ledger-chart",["Inicio"].concat(c.rows.map(r=>r.date.slice(8)+"/"+r.date.slice(5,7))),
      [{label:"Saldo",data:[c.summary.opening].concat(c.rows.map(r=>r.balance)),backgroundColor:"#00624112"}],{line:true,unit:product(c).unit});},
    tableTitle:title, subtitle:"Documento de traslado, comprobante o documento interno · entradas, salidas y saldo final",
    tableRows:function(c){return [opening(c)].concat(c.rows);},searchable:false,sortKey:"sequence",sortDir:"asc",
    headerGroups:function(c){return [{label:"Documento",span:4},{label:"Operación",span:1},{label:"Entradas",span:valued(c)?3:1},{label:"Salidas",span:valued(c)?3:1},{label:"Saldo final",span:valued(c)?3:1},{label:"Detalle",span:1}];},
    columns:columns,exportFields:fields,
    detailTitle:"Sustento del movimiento",
    detailFields:[["Referencia","reference",null,true],["Producto","productName"],["Fecha","date",h.dateLabel],["Hora","time"],
      ["Concepto","label"],["Tipo operación (referencial)","operationName"],["Entrada","entry",k.quantity],["Salida","exit",k.quantity],
      ["Saldo posterior","balance",k.quantity],["Valor del saldo PEN","balanceValueCents",k.money]],
    detailNote:"Las referencias corresponden a documentos internos del ERP. No se inventan series ni códigos de comprobantes tributarios.",
    notes:function(c){return k.note("<strong>Totales del período:</strong> entradas "+h.qty(c.summary.entries,product(c).unit)+" · salidas "+h.qty(c.summary.exits,product(c).unit)+" · saldo final "+h.qty(c.summary.closing,product(c).unit)+
      (valued(c)?" · valor final "+h.moneyFull(c.summary.closingValueCents):"")+". Formato de consulta basado en SUNAT 12.1/13.1. Completar y validar RUC, tipos de existencia, unidad y documentos tributarios antes de cualquier uso fiscal. Los códigos de operación son referenciales; los ajustes no se clasifican automáticamente como merma.");}
  });
})();
