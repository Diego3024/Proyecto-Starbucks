<?php
/** Peru descriptive reports: read-only SQL contexts, scoped to entity, branch and dates.
 * Views remain queryable in MariaDB at their default period. Request filters use CTEs,
 * so opening a report never changes sbpe_config for other users.
 */
function sb_pe_rows($db, $sql) {
    $res=$db->query($sql);
    if (!$res) { dol_syslog('Starbucks Peru: '.$db->lasterror(), LOG_ERR); throw new RuntimeException('No se pudo consultar el reporte.'); }
    $rows=array(); while ($r=$db->fetch_array($res)) { $rows[]=array_filter($r, 'is_string', ARRAY_FILTER_USE_KEY); }
    $db->free($res); return $rows;
}
function sb_pe_date($value) {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$value)) return false;
    $d=DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    return $d && $d->format('Y-m-d')===$value ? $value : false;
}
function sb_pe_context($db, $entity) {
    $cfg=sb_pe_rows($db, 'SELECT * FROM sbpe_config WHERE id=1');
    if (!$cfg) throw new RuntimeException('La cohorte Perú no está instalada.');
    $cfg=$cfg[0];
    $branches=sb_pe_rows($db, 'SELECT id,codigo,nombre FROM sbpe_sede WHERE entity='.(int)$entity.' AND pais=\'PE\' AND es_demo=1 ORDER BY id');
    $from=sb_pe_date(GETPOST('desde','alphanohtml')) ?: substr($cfg['desde'],0,10);
    $to=sb_pe_date(GETPOST('hasta','alphanohtml')) ?: date('Y-m-d',strtotime($cfg['hasta'].' -1 day'));
    $branch=(int)GETPOST('sede','int'); $ids=array_map('intval',array_column($branches,'id'));
    if ($branch && !in_array($branch,$ids,true)) $branch=0;
    $error='';
    if ($from>$to || strtotime($to)-strtotime($from)>366*86400) {
        $error='El período debe ser válido y abarcar como máximo 367 días.';
        $from=substr($cfg['desde'],0,10);$to=date('Y-m-d',strtotime($cfg['hasta'].' -1 day'));
    }
    return array('from'=>$from,'to'=>$to,'end'=>date('Y-m-d',strtotime($to.' +1 day')), 'cutoff'=>$to.' 23:59:59','branch'=>$branch,'branches'=>$branches,'entity'=>(int)$entity,'lot'=>$cfg['lote'],'error'=>$error,'stock_date'=>'2026-10-23');
}
function sb_pe_sql($view, $ctx, $tail='') {
    static $views=null; if ($views===null) $views=json_decode(file_get_contents(__DIR__.'/peru-views.json'),true);
    if (!isset($views[$view])) throw new InvalidArgumentException('Reporte no permitido.');
    $needed=array();
    $visit=function($name) use (&$visit,&$needed,$views) {
        if (isset($needed[$name])) return;
        preg_match_all('/\bsbpe_\w+\b/',$views[$name],$matches);
        foreach(array_unique($matches[0]) as $dependency) if (isset($views[$dependency])) $visit($dependency);
        $needed[$name]=true;
    }; $visit($view);
    $cte=array("pe_config AS (SELECT 1 id,CAST('".$ctx['from']." 00:00:00' AS DATETIME) desde,CAST('".$ctx['end']." 00:00:00' AS DATETIME) hasta,CAST('".$ctx['cutoff']."' AS DATETIME) corte,'PEN' moneda,'SBPEDEMO261023' lote)",
        'pe_sede AS (SELECT * FROM sbpe_sede WHERE entity='.(int)$ctx['entity'].($ctx['branch']?' AND id='.(int)$ctx['branch']:'').')');
    $replace=function($text) use ($views) {
        return preg_replace_callback('/\bsbpe_\w+\b/',function($m) use($views) {
            if($m[0]==='sbpe_config') return 'pe_config';
            if($m[0]==='sbpe_sede') return 'pe_sede';
            return isset($views[$m[0]])?'pe_'.$m[0]:$m[0];
        },$text);
    };
    foreach($needed as $name=>$unused) $cte[]='pe_'.$name.' AS ('.$replace($views[$name]).')';
    return 'WITH '.implode(",\n",$cte).' '.($tail?$replace($tail):'SELECT * FROM pe_'.$view);
}
function sb_pe_catalog() {
    return array(
      '3.7.1.1'=>array('sbpe_r_3711_stock','SKU y sede; stock actual de la cohorte, no reconstrucción histórica. La cobertura usa salidas del período.','SKU con stock bajo o cero','codigo','low','n',array('codigo','ref','producto','stock_actual','minimo','estado','dias_cobertura_historica')),
      '3.7.1.2'=>array('sbpe_r_3712_vencimiento_merma','Se distingue la merma registrada del valor referencial de lotes que vencen en los tres días posteriores al corte.','Valor de referencia / costo de merma (S/)','tipo','valor_ht','money',array('codigo','ref','tipo','lote','fecha','cantidad','valor_ht')),
      '3.7.1.3'=>array('sbpe_r_3713_quiebres','Los incidentes se recortan a las fechas elegidas. Un faltante local no se compensa con existencias de otra sede.','Horas de quiebre registrado','codigo','horas_quiebre_periodo','h',array('codigo','ref','producto','stock_actual','incidentes_periodo','horas_quiebre_periodo','sin_stock_actual')),
      '3.7.1.5'=>array('sbpe_r_3715_proveedores','OTIF: órdenes completas recibidas a tiempo / órdenes exigibles. El porcentaje consolidado se calcula con sus conteos.','OTIF por proveedor (%)','proveedor','otif_pct','pct',array('codigo','proveedor','ordenes_exigibles','ordenes_otif','otif_pct','unidades_solicitadas','unidades_recibidas')),
      '3.7.1.6'=>array('sbpe_r_3716_oc_pendientes','Pendiente = cantidad solicitada menos recibida al corte. Se excluyen órdenes canceladas.','Unidades pendientes por sede','codigo','pendiente','n',array('codigo','oc','proveedor','ref','prometida_en','estado','pendiente','dias_atraso')),
      '3.7.2.1'=>array('sbpe_r_3721_ventas','Facturas de venta nativas de la cohorte Perú, agrupadas por fecha, hora, canal y sede. Son ventas simuladas sin cobro.','Venta neta por hora (S/, sin IGV)','hora','venta_neta_ht','money',array('codigo','fecha','hora','canal','transacciones','venta_neta_ht','venta_con_impuesto')),
      '3.7.2.2'=>array('sbpe_r_3722_margen_categoria','Venta neta menos costo histórico del producto y costos de canal asignados proporcionalmente. No incluye costos fijos ni equivale a utilidad.','Contribución por categoría (S/)','categoria','contribucion_ht','money',array('codigo','categoria','venta_neta_ht','costo_producto_ht','costos_canal_asignados_ht','contribucion_ht','contribucion_pct')),
      '3.7.2.3'=>array('sbpe_r_3723_contribucion_canal','Contribución después de producto, comisión y empaque simulados. No mide utilidad neta del negocio.','Contribución por canal (S/)','canal','contribucion_ht','money',array('codigo','canal','transacciones','venta_neta_ht','costo_producto_ht','costo_canal_ht','contribucion_ht','contribucion_pct')),
      '3.7.2.4'=>array('sbpe_r_3724_ticket_promedio','Ticket consolidado = suma de ventas / transacciones; no se promedian los tickets de las sedes. HT excluye IGV; TTC lo incluye.','Ticket neto por semana ISO (S/)','semana_iso','ticket_neto_ht','money',array('codigo','semana_iso','transacciones','venta_neta_ht','ticket_neto_ht','ticket_con_impuesto')),
      '3.7.3.1'=>array('sbpe_r_3731_entregas','Se evalúan pedidos entregados o cuyo plazo ya venció. Un pedido pendiente vencido cuenta como incumplido.','Entregas a tiempo por canal (%)','canal','puntualidad_pct','pct',array('codigo','canal','pedidos','entregados','a_tiempo','evaluables','puntualidad_pct','minutos_entrega')),
      '3.7.3.2'=>array('sbpe_r_3732_capacidad','Pedidos observados / capacidad registrada en las franjas completas del período. No representa productividad de toda la jornada sin observación.','Utilización de capacidad por sede (%)','codigo','utilizacion_pct','pct',array('codigo','inicio','fin','pedidos','capacidad_pedidos','utilizacion_pct')),
      '3.7.4.1'=>array('sbpe_r_3741_recurrencia','Recurrente: cliente con dos o más compras dentro del período. En el total Perú cada cliente se cuenta una sola vez, aunque compre en varias sedes.','Clientes recurrentes por sede (%)','codigo','recurrencia_pct','pct',array('codigo','clientes_identificados','clientes_recurrentes','recurrencia_pct','compras','compras_por_cliente')),
      '3.7.4.3'=>array('sbpe_r_3743_satisfaccion','CSAT: respuestas con nota 4 o 5 / respuestas recibidas. Se muestra el tamaño de muestra; no representa a quienes no contestaron.','CSAT por sede (%)','codigo','csat_pct','pct',array('codigo','respuestas','satisfechos','nota_media','csat_pct')),
      '3.7.4.4'=>array('sbpe_r_3744_reclamos','Cohorte de tickets abiertos en el período, evaluada al corte. El resumen ejecutivo también incluye casos abiertos de períodos anteriores.','Reclamos por causa','causa','reclamos_periodo','n',array('codigo','canal','causa','reclamos_periodo','abiertos_cohorte','cerrados_cohorte','horas_resolucion_media','mayor_antiguedad_abierto_horas')),
      '3.7.5.1'=>array('sbpe_r_3751_dotacion','Carga observada: pedidos / horas-persona registradas. La dotación proviene de una tabla académica; no se inventan empleados de Dolibarr.','Pedidos por hora-persona y sede','codigo','pedidos_por_hora_persona','decimal',array('codigo','inicio','personas_presentes','horas_persona','pedidos','pedidos_por_hora_persona')),
      '3.7.5.2'=>array('sbpe_r_3752_disponibilidad','Disponible / tiempo observado, excluyendo ventanas programadas. Sin observación el indicador queda sin medición; no se supone 100 %.','Disponibilidad ponderada por servicio (%)','servicio','disponibilidad_pct','pct3',array('codigo','servicio','segundos_observados','segundos_disponibles','disponibilidad_pct','minutos_caida')),
      '3.7.6.1'=>array('sbpe_r_3761_resumen_kpi','Consolidado de sedes de esta cohorte. Ticket, puntualidad, CSAT y disponibilidad usan sus numeradores y denominadores; stock corresponde al saldo actual.','Venta neta por sede (S/)','codigo','venta_neta_ht','money',array('codigo','transacciones','venta_neta_ht','contribucion_ht','ticket_neto_ht','puntualidad_pct','sku_sin_stock','reclamos_abiertos','csat_pct','disponibilidad_servicio_horas_pct')),
      '3.7.6.2'=>array('sbpe_r_3762_alertas','Reglas descriptivas de stock, reclamos y disponibilidad menor a 99,95 %. Rol y estado inicial son sugerencias; no son notificaciones enviadas ni un flujo de atención persistente.','Alertas por tipo','tipo','count','n',array('codigo','tipo','referencia','severidad','responsable_rol','estado','valor_observado'))
    );
}
function sb_pe_number($v,$format='n') {
    if ($v===null || $v==='') return 'Sin medición';
    $digits=in_array($format,array('money','decimal','h','pct'),true)?2:($format==='pct3'?3:0);
    return ($format==='money'?'S/ ':'').number_format((float)$v,$digits,',','.').(in_array($format,array('pct','pct3'),true)?' %':($format==='h'?' h':''));
}
function sb_pe_report($db,$id,$ctx) {
    $catalog=sb_pe_catalog(); if(!isset($catalog[$id])) return null;
    $d=$catalog[$id];$rows=sb_pe_rows($db,sb_pe_sql($d[0],$ctx));
    $sum=function($key,$group=null) use($rows) {return array_sum(array_map(function($r)use($key){return (float)($r[$key]??0);},$group===null?$rows:$group));};
    $ratio=function($n,$den,$scale=100){return $den?($scale*$n/$den):null;};
    $groups=array(); foreach($rows as $r) { $key=$r[$d[3]]; if($d[3]==='hora') $key=str_pad((string)$key,2,'0',STR_PAD_LEFT).':00';$groups[$key][]=$r; }
    ksort($groups,SORT_NATURAL); $bars=array();
    foreach($groups as $label=>$group) {
        $value=$sum($d[4],$group);
        switch($id) {
          case '3.7.1.1':$value=count(array_filter($group,function($r){return $r['estado']!=='NORMAL';}));break;
          case '3.7.1.5':$value=$ratio($sum('ordenes_otif',$group),$sum('ordenes_exigibles',$group));break;
          case '3.7.2.4':$value=$ratio($sum('venta_neta_ht',$group),$sum('transacciones',$group),1);break;
          case '3.7.3.1':$value=$ratio($sum('a_tiempo',$group),$sum('evaluables',$group));break;
          case '3.7.3.2':$value=$ratio($sum('pedidos',$group),$sum('capacidad_pedidos',$group));break;
          case '3.7.4.1':$value=$ratio($sum('clientes_recurrentes',$group),$sum('clientes_identificados',$group));break;
          case '3.7.4.3':$value=$ratio($sum('satisfechos',$group),$sum('respuestas',$group));break;
          case '3.7.5.1':$value=$ratio($sum('pedidos',$group),$sum('horas_persona',$group),1);break;
          case '3.7.5.2':$value=$ratio($sum('segundos_disponibles',$group),$sum('segundos_observados',$group));break;
          case '3.7.6.2':$value=count($group);break;
        }
        $bars[]=array((string)$label,$value,sb_pe_number($value,$d[5]));
    }
    $metrics=array();$add=function($label,$v,$fmt='n')use(&$metrics){$metrics[]=array($label,sb_pe_number($v,$fmt));};
    switch($id) {
      case '3.7.1.1': $add('Combinaciones SKU / sede',count($rows)); $add('Sin stock',count(array_filter($rows,function($r){return (float)$r['stock_actual']<=0;})));$add('Bajo mínimo, con stock',count(array_filter($rows,function($r){return $r['estado']==='BAJO_MINIMO';})));usort($rows,function($a,$b){return $a['stock_actual']<=>$b['stock_actual'];});break;
      case '3.7.1.2':foreach(array('LOTE_POR_VENCER'=>'Lotes por vencer: valor referencial','MERMA_REGISTRADA'=>'Merma: costo registrado')as $t=>$l){$add($l,$sum('valor_ht',array_filter($rows,function($r)use($t){return $r['tipo']===$t;})),'money');}break;
      case '3.7.1.3':$add('Incidentes del período',$sum('incidentes_periodo'));$add('Horas registradas',$sum('horas_quiebre_periodo'),'h');$add('Faltantes actuales',$sum('sin_stock_actual'));break;
      case '3.7.1.5':$add('Órdenes exigibles',$sum('ordenes_exigibles'));$add('Órdenes OTIF',$sum('ordenes_otif'));$add('OTIF consolidado',$ratio($sum('ordenes_otif'),$sum('ordenes_exigibles')),'pct');break;
      case '3.7.1.6':$add('Órdenes con pendiente',count(array_unique(array_column($rows,'oc'))));$add('Unidades pendientes',$sum('pendiente'));$add('Líneas con atraso',count(array_filter($rows,function($r){return $r['dias_atraso']>0;})));break;
      case '3.7.2.1':$add('Transacciones',$sum('transacciones'));$add('Venta neta / sin IGV',$sum('venta_neta_ht'),'money');$add('Venta con IGV',$sum('venta_con_impuesto'),'money');break;
      case '3.7.2.2':case '3.7.2.3':$add('Venta neta',$sum('venta_neta_ht'),'money');$add('Contribución',$sum('contribucion_ht'),'money');$add('Contribución / venta neta',$ratio($sum('contribucion_ht'),$sum('venta_neta_ht')),'pct');break;
      case '3.7.2.4':$raw=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$ctx,'SELECT COUNT(*) n,SUM(venta_neta_ht) neto,SUM(venta_con_impuesto) ttc FROM sbpe_v_venta'))[0];$add('Transacciones',$raw['n']);$add('Ticket sin IGV',$ratio($raw['neto'],$raw['n'],1),'money');$add('Ticket con IGV',$ratio($raw['ttc'],$raw['n'],1),'money');break;
      case '3.7.3.1':$add('Evaluables',$sum('evaluables'));$add('A tiempo',$sum('a_tiempo'));$add('Puntualidad consolidada',$ratio($sum('a_tiempo'),$sum('evaluables')),'pct');break;
      case '3.7.3.2':$add('Pedidos observados',$sum('pedidos'));$add('Capacidad registrada',$sum('capacidad_pedidos'));$add('Utilización',$ratio($sum('pedidos'),$sum('capacidad_pedidos')),'pct');break;
      case '3.7.4.1':$r=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$ctx,'SELECT COUNT(*) clientes,SUM(compras>=2) recurrentes,SUM(compras) compras FROM (SELECT cliente_id,COUNT(*) compras FROM sbpe_v_venta WHERE cliente_id IS NOT NULL GROUP BY cliente_id) clientes'))[0];$add('Clientes únicos Perú / selección',$r['clientes']);$add('Clientes recurrentes',$r['recurrentes']);$add('Recurrencia deduplicada',$ratio($r['recurrentes'],$r['clientes']),'pct');break;
      case '3.7.4.3':$add('Respuestas',$sum('respuestas'));$add('Nota media',$ratio($sum('suma_notas'),$sum('respuestas'),1),'decimal');$add('CSAT',$ratio($sum('satisfechos'),$sum('respuestas')),'pct');break;
      case '3.7.4.4':$add('Reclamos del período',$sum('reclamos_periodo'));$add('Abiertos al corte',$sum('abiertos_cohorte'));$add('Cerrados al corte',$sum('cerrados_cohorte'));$r=sb_pe_rows($db,sb_pe_sql('sbpe_v_ticket_periodo',$ctx,'SELECT AVG(horas_resolucion) promedio FROM sbpe_v_ticket_periodo'))[0];$add('Resolución media (cerrados)',$r['promedio'],'h');break;
      case '3.7.5.1':$add('Pedidos observados',$sum('pedidos'));$add('Horas-persona',$sum('horas_persona'),'decimal');$add('Pedidos / hora-persona',$ratio($sum('pedidos'),$sum('horas_persona'),1),'decimal');break;
      case '3.7.5.2':$add('Horas de servicio observadas',$sum('segundos_observados')/3600,'decimal');$add('Minutos de caída',$sum('minutos_caida'),'decimal');$add('Disponibilidad ponderada',$ratio($sum('segundos_disponibles'),$sum('segundos_observados')),'pct3');break;
      case '3.7.6.1':$add('Transacciones',$sum('transacciones'));$add('Venta neta',$sum('venta_neta_ht'),'money');$add('Ticket sin IGV',$ratio($sum('venta_neta_ht'),$sum('transacciones'),1),'money');$add('Puntualidad',$ratio($sum('entregas_a_tiempo'),$sum('entregas_evaluables')),'pct');$add('CSAT',$ratio($sum('satisfechos'),$sum('respuestas')),'pct');$add('Disponibilidad observada',$ratio($sum('segundos_disponibles'),$sum('segundos_observados')),'pct3');break;
      case '3.7.6.2':$add('Alertas derivadas',count($rows));$add('Prioridad alta',count(array_filter($rows,function($r){return $r['severidad']==='ALTA';})));break;
    }
    return array('note'=>$d[1],'chart'=>$d[2],'bars'=>$bars,'source'=>$d[0].' · llx_* + tablas auxiliares sbpe_*','rows'=>$rows,'columns'=>$d[6],'metrics'=>$metrics,'view'=>$d[0]);
}
