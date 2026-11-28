<?php
/**
 * Datos del dashboard de reportes (reportes.php). Consultas de SOLO LECTURA.
 * Reutiliza sb_pe_sql() (lib/peru.php): las vistas sbpe_* se expanden como CTE con el rango pedido,
 * sin modificar sbpe_config. El navegador filtra por fechas, sede y canal (js/sb-calculos.js).
 * Fuentes web: «sim» = sbpe_web_* (académica, EXT2526); «real» = llx_demomercadopago_sale + llx_demomp_web_cart
 * (operación de la tienda; no se leen nombres, correos ni claves).
 */
require_once __DIR__.'/peru.php';

const SB_REP_TEXTO = array('fecha','inicio','fin','apertura','cierre','prometida_en','creada_en','recibida_en','mes','vence','canal','causa','servicio',
    'codigo','sede','ref','producto','categoria','lote','oc','proveedor','estado','departamento','ciudad','personas','capacidad','creado_en','aprobado_en',
    'sincronizado_en','cerrado_en','comprobante','comprobante_en','correo_estado','correo_enviado_en','intentado_en','resultado','detalle','tipo',
    'abierta_en','cerrada_en','fuente','entorno','local_code','registrado_en','origen','nombre','label');

function sb_rep_queries($from, $to, $entity = 1)
{
    $ctx = array('from'=>$from, 'to'=>$to, 'end'=>date('Y-m-d', strtotime($to.' +1 day')), 'cutoff'=>$to.' 23:59:59', 'branch'=>0, 'entity'=>(int) $entity);
    $e = (int) $entity; $fin = $ctx['end'].' 00:00:00'; $lote = "'SBPEDEMO261023'";
    // Cohorte + meses académicos certificados del equipo (SBACA2025V1, SBJAN2026V1…SBOCT2026V1; sb_academic_load); en una base sin esos lotes no cambia nada.
    $deLote = function ($col) use ($lote) { return "($col=$lote OR $col REGEXP '^SB[A-Z]{3}202[56]V1$')"; };
    $sede = "JOIN sbpe_sede s ON s.id=%s AND s.entity=$e AND s.pais='PE' AND s.es_demo=1";
    $q = array();
    // Una fila por factura de la cohorte (incluye la extensión EXT2526 y el canal WEB). Minutos relativos al fin del rango.
    $q['facturas'] = sb_pe_sql('sbpe_v_contribucion', $ctx, "SELECT fk_facture, DATE_FORMAT(registrada_en,'%Y-%m-%d') fecha, HOUR(registrada_en) hora, sede_id, canal, cliente_id,
        ROUND(venta_neta_ht,2) venta_neta_ht, ROUND(venta_con_impuesto,2) venta_con_impuesto, ROUND(costo_producto_ht,2) costo_producto_ht,
        ROUND(comision_ht+empaque_ht,2) costo_canal_ht, ROUND(contribucion_ht,2) contribucion_ht,
        TIMESTAMPDIFF(MINUTE,registrada_en,prometida_en) min_prometida, TIMESTAMPDIFF(MINUTE,registrada_en,entregada_en) min_entregada,
        TIMESTAMPDIFF(MINUTE,registrada_en,'$fin') min_hasta_fin FROM sbpe_v_contribucion ORDER BY registrada_en, fk_facture");
    $q['lineas'] = sb_pe_sql('sbpe_v_linea', $ctx, "SELECT DATE_FORMAT(registrada_en,'%Y-%m-%d') fecha, sede_id, canal, fk_product, SUM(cantidad) cantidad,
        ROUND(SUM(venta_neta_ht),2) venta_neta_ht, ROUND(SUM(costo_producto_ht),2) costo_producto_ht,
        ROUND(SUM((comision_ht+empaque_ht)*venta_neta_ht/NULLIF(factura_neta_ht,0)),4) costos_canal_asignados_ht
        FROM sbpe_v_linea GROUP BY 1,2,3,4 ORDER BY 1,2,3,4");
    $q['sedes'] = "SELECT id sede_id, codigo, nombre sede, departamento, ciudad, fk_entrepot FROM sbpe_sede WHERE entity=$e AND pais='PE' AND es_demo=1 ORDER BY id";
    $q['productos'] = "SELECT p.rowid fk_product, p.ref, p.label producto, COALESCE(c.rowid,0) categoria_id, COALESCE(c.label,'Sin categoría de cohorte') categoria, IF(pc.fk_product IS NULL,0,1) es_cohorte
        FROM llx_product p LEFT JOIN sbpe_producto_categoria pc ON pc.fk_product=p.rowid LEFT JOIN llx_categorie c ON c.rowid=pc.fk_categorie
        WHERE p.entity=$e AND p.fk_product_type=0 ORDER BY p.ref";
    $q['stock'] = sb_pe_sql('sbpe_v_stock', $ctx, 'SELECT sede_id, fk_product, minimo, stock_actual FROM sbpe_v_stock ORDER BY sede_id, fk_product');
    $q['quiebres'] = "SELECT q.sede_id, q.fk_product, DATE_FORMAT(q.inicio,'%Y-%m-%d %H:%i') inicio, DATE_FORMAT(q.fin,'%Y-%m-%d %H:%i') fin FROM sbpe_quiebre q ".sprintf($sede, 'q.sede_id');
    $q['mermas'] = "SELECT m.sede_id, m.fk_product, DATE_FORMAT(m.fecha,'%Y-%m-%d') fecha, m.cantidad, ROUND(m.cantidad*m.costo_unitario_ht,2) valor_ht FROM sbpe_merma m ".sprintf($sede, 'm.sede_id');
    $q['lotes'] = "SELECT ls.sede_id, l.fk_product, l.batch lote, DATE_FORMAT(l.eatby,'%Y-%m-%d') vence, ls.cantidad, ROUND(ls.cantidad*ls.costo_unitario_ht,2) valor_ht
        FROM sbpe_lote_stock ls JOIN llx_product_lot l ON l.rowid=ls.fk_lote ".sprintf($sede, 'ls.sede_id')." WHERE ls.cantidad>0 AND l.entity=s.entity";
    $q['oc_lineas'] = "SELECT d.rowid linea_id, o.ref oc, o.fk_soc proveedor_id, p.nom proveedor, m.sede_id, m.estado, DATE_FORMAT(o.date_livraison,'%Y-%m-%d %H:%i') prometida_en,
        DATE_FORMAT(o.date_creation,'%Y-%m-%d %H:%i') creada_en, d.fk_product, d.qty solicitada
        FROM llx_commande_fournisseurdet d JOIN llx_commande_fournisseur o ON o.rowid=d.fk_commande JOIN sbpe_oc_sede m ON m.fk_commande=o.rowid
        ".sprintf($sede, 'm.sede_id')." JOIN llx_societe p ON p.rowid=o.fk_soc WHERE o.entity=s.entity AND ".$deLote('o.import_key');
    $q['recepciones'] = "SELECT r.fk_linea_oc linea_id, DATE_FORMAT(r.recibida_en,'%Y-%m-%d %H:%i') recibida_en, r.cantidad FROM sbpe_recepcion r";
    // Capacidad comprimida: una fila por sede y día, con las franjas horarias consecutivas desde h0.
    $q['capacidad'] = "SELECT c.sede_id, DATE_FORMAT(c.inicio,'%Y-%m-%d') fecha, MIN(HOUR(c.inicio)) h0,
        GROUP_CONCAT(c.personas_presentes ORDER BY c.inicio) personas, GROUP_CONCAT(c.capacidad_pedidos ORDER BY c.inicio) capacidad
        FROM sbpe_capacidad_hora c ".sprintf($sede, 'c.sede_id')." GROUP BY c.sede_id, DATE(c.inicio) ORDER BY 2,1";
    $q['tickets'] = "SELECT m.sede_id, m.canal, t.category_code causa, DATE_FORMAT(t.datec,'%Y-%m-%d %H:%i') apertura, DATE_FORMAT(t.date_close,'%Y-%m-%d %H:%i') cierre
        FROM llx_ticket t JOIN sbpe_ticket_sede m ON m.fk_ticket=t.rowid ".sprintf($sede, 'm.sede_id')." WHERE t.entity=s.entity AND ".$deLote('t.import_key');
    $q['encuestas'] = "SELECT v.sede_id, v.canal, DATE_FORMAT(e.respondida_en,'%Y-%m-%d') fecha, e.nota
        FROM sbpe_encuesta e JOIN sbpe_venta v ON v.fk_facture=e.fk_facture JOIN llx_facture f ON f.rowid=v.fk_facture ".sprintf($sede, 'v.sede_id')."
        WHERE v.es_demo=1 AND ".$deLote('f.import_key');
    $q['monitoreo'] = "SELECT m.sede_id, m.servicio, DATE_FORMAT(m.inicio,'%Y-%m-%d %H:%i') inicio, DATE_FORMAT(m.fin,'%Y-%m-%d %H:%i') fin, m.disponible
        FROM sbpe_monitoreo m ".sprintf($sede, 'm.sede_id')." WHERE m.programado=0 ORDER BY m.inicio, m.id";
    // Pareto y ABC: alcance del módulo (todas las facturas válidas y productos físicos de la entidad). sede_id=0: sin sede simulada.
    $q['pareto_mes'] = "SELECT DATE_FORMAT(f.datef,'%Y-%m') mes, d.fk_product,
        COALESCE(v.sede_id,(SELECT s.id FROM sbpe_sede s WHERE s.entity=$e AND s.fk_entrepot=d.fk_warehouse LIMIT 1),0) sede_id,
        SUM(d.qty) unidades, ROUND(SUM(d.total_ht),2) venta_neta_ht, ROUND(SUM(d.qty*COALESCE(d.buy_price_ht,0)),2) costo,
        SUM(CASE WHEN d.qty>0 AND COALESCE(d.buy_price_ht,0)<=0 THEN 1 ELSE 0 END) lineas_sin_costo
        FROM llx_facturedet d JOIN llx_facture f ON f.rowid=d.fk_facture JOIN llx_product p ON p.rowid=d.fk_product LEFT JOIN sbpe_venta v ON v.fk_facture=f.rowid
        WHERE f.entity=$e AND f.type=0 AND f.fk_statut IN (1,2) AND p.fk_product_type=0 GROUP BY 1,2,3";
    $q['stock_entidad'] = "SELECT ps.fk_product, COALESCE((SELECT s.id FROM sbpe_sede s WHERE s.entity=$e AND s.fk_entrepot=ps.fk_entrepot LIMIT 1),0) sede_id, SUM(ps.reel) stock
        FROM llx_product_stock ps JOIN llx_entrepot e ON e.rowid=ps.fk_entrepot WHERE e.entity=$e GROUP BY 1,2";
    // ---- Integración web (reportes 21, 22 y 23) ----
    $q['web_pedidos'] = "SELECT 'sim' fuente, w.id, w.ref, w.sede_id, w.local_code, w.cliente_id, DATE_FORMAT(w.creado_en,'%Y-%m-%d %H:%i:%s') creado_en, w.unidades, w.monto_ttc, w.estado, w.intentos,
        DATE_FORMAT(w.aprobado_en,'%Y-%m-%d %H:%i:%s') aprobado_en, DATE_FORMAT(w.sincronizado_en,'%Y-%m-%d %H:%i:%s') sincronizado_en, DATE_FORMAT(w.cerrado_en,'%Y-%m-%d %H:%i:%s') cerrado_en,
        w.fk_facture, w.stock_descontado, IF(w.comprobante IS NULL,NULL,'sí') comprobante, DATE_FORMAT(w.comprobante_en,'%Y-%m-%d %H:%i:%s') comprobante_en,
        w.correo_estado, w.correo_intentos, DATE_FORMAT(w.correo_enviado_en,'%Y-%m-%d %H:%i:%s') correo_enviado_en, 'simulación' entorno
        FROM sbpe_web_pedido w WHERE w.entity=$e AND w.es_demo=1
        UNION ALL
        SELECT 'real', s.rowid, CONVERT(CONCAT('MP-',s.rowid) USING utf8mb4) COLLATE utf8mb4_unicode_ci, COALESCE(l.sede_id,0), CONVERT(w.local_code USING utf8mb4) COLLATE utf8mb4_unicode_ci, s.fk_soc, DATE_FORMAT(s.datec,'%Y-%m-%d %H:%i:%s'), ROUND(s.qty), ROUND(s.amount_cents/100,2),
        CONVERT(CASE WHEN s.status IN ('paid','sync_failed','cancelled','rejected') THEN s.status ELSE 'pending' END USING utf8mb4) COLLATE utf8mb4_unicode_ci, IF(s.attempt_key IS NULL,0,1),
        DATE_FORMAT(s.date_paid,'%Y-%m-%d %H:%i:%s'), IF(s.fk_facture IS NULL,NULL,DATE_FORMAT(s.date_paid,'%Y-%m-%d %H:%i:%s')),
        IF(s.status IN ('cancelled','rejected'),DATE_FORMAT(s.datec,'%Y-%m-%d %H:%i:%s'),NULL),
        s.fk_facture, IF(s.stock_after IS NULL,0,1), IF(s.receipt_file IS NULL,NULL,'sí'), IF(s.receipt_file IS NULL,NULL,DATE_FORMAT(s.date_paid,'%Y-%m-%d %H:%i:%s')),
        CONVERT(CASE WHEN s.status<>'paid' THEN 'not_required' WHEN s.mail_status='sending' THEN 'pending' ELSE s.mail_status END USING utf8mb4) COLLATE utf8mb4_unicode_ci, s.mail_attempts,
        DATE_FORMAT(s.mail_sent_at,'%Y-%m-%d %H:%i:%s'), CONVERT(s.environment USING utf8mb4) COLLATE utf8mb4_unicode_ci
        FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid AND w.entity=s.entity
        LEFT JOIN llx_demomp_local l ON l.entity=s.entity AND l.code=CONVERT(w.local_code USING utf8mb4) COLLATE utf8mb4_unicode_ci WHERE s.entity=$e";
    $q['web_intentos'] = "SELECT i.fk_pedido, DATE_FORMAT(i.intentado_en,'%Y-%m-%d %H:%i:%s') intentado_en, i.resultado FROM sbpe_web_intento i ORDER BY i.intentado_en";
    $q['web_incidencias'] = "SELECT 'sim' fuente, i.fk_pedido, i.sede_id, i.tipo, DATE_FORMAT(i.abierta_en,'%Y-%m-%d %H:%i:%s') abierta_en, DATE_FORMAT(i.cerrada_en,'%Y-%m-%d %H:%i:%s') cerrada_en, i.detalle
        FROM sbpe_web_incidencia i WHERE i.es_demo=1
        UNION ALL SELECT 'real', s.rowid, 0, 'SYNC_FALLIDA', DATE_FORMAT(COALESCE(s.date_paid,s.datec),'%Y-%m-%d %H:%i:%s'), NULL, 'Pago aprobado sin sincronizar (estado actual)'
        FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid WHERE s.entity=$e AND s.status='sync_failed'
        UNION ALL SELECT 'real', s.rowid, 0, 'CORREO_FALLIDO', DATE_FORMAT(COALESCE(s.date_paid,s.datec),'%Y-%m-%d %H:%i:%s'), NULL, 'Correo del comprobante no enviado (estado actual)'
        FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid WHERE s.entity=$e AND s.status='paid' AND s.mail_status='failed'
        UNION ALL SELECT 'real', s.rowid, 0, 'COMPROBANTE_FALTANTE', DATE_FORMAT(COALESCE(s.date_paid,s.datec),'%Y-%m-%d %H:%i:%s'), NULL, 'Pago sin comprobante registrado (estado actual)'
        FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid WHERE s.entity=$e AND s.status='paid' AND s.receipt_file IS NULL
        UNION ALL SELECT 'real', NULL, 0, 'WEBHOOK_REINTENTO', DATE_FORMAT(h.datec,'%Y-%m-%d %H:%i:%s'), IF(h.status='done',DATE_FORMAT(h.datec,'%Y-%m-%d %H:%i:%s'),NULL), 'Aviso de pago con error o en cola'
        FROM llx_demomp_webhook_inbox h WHERE h.entity=$e AND (h.status<>'done' OR h.error_message IS NOT NULL)";
    // ---- Clientes potenciales (reporte 24) y locales de atención ----
    $q['locales'] = "SELECT code, label, departamento, COALESCE(sede_id,0) sede_id, active FROM llx_demomp_local WHERE entity=$e ORDER BY position, label";
    // Solo terceros académicos (cohorte y meses certificados): nunca nombres de compradores reales.
    $q['clientes'] = "SELECT rowid cliente_id, code_client codigo, nom nombre, client tipo FROM llx_societe WHERE entity=$e AND ".$deLote('import_key')." AND client IN (1,2,3)";
    $q['web_registros'] = "SELECT 'sim' fuente, r.cliente_id, DATE_FORMAT(r.registrado_en,'%Y-%m-%d %H:%i:%s') registrado_en, r.origen, r.local_code, r.acepta_promos
        FROM sbpe_web_registro r WHERE r.es_demo=1
        UNION ALL
        SELECT 'real', s.fk_soc, DATE_FORMAT(MIN(s.datec),'%Y-%m-%d %H:%i:%s'), CONVERT('Tienda web' USING utf8mb4) COLLATE utf8mb4_unicode_ci,
        CONVERT(MAX(w.local_code) USING utf8mb4) COLLATE utf8mb4_unicode_ci, 0
        FROM llx_demomercadopago_sale s JOIN llx_demomp_web_cart w ON w.sale_id=s.rowid AND w.entity=s.entity WHERE s.entity=$e GROUP BY s.fk_soc";
    return $q;
}

/** Rango disponible: desde la primera venta de la cohorte hasta el corte de sbpe_config. */
function sb_rep_rango($db, $entity = 1)
{
    $r = sb_pe_rows($db, "SELECT DATE_FORMAT(MIN(v.registrada_en),'%Y-%m-%d') desde, DATE_FORMAT((SELECT corte FROM sbpe_config WHERE id=1),'%Y-%m-%d') hasta
        FROM sbpe_venta v JOIN sbpe_sede s ON s.id=v.sede_id WHERE s.entity=".(int) $entity." AND v.es_demo=1");
    if (!$r || !$r[0]['desde']) throw new RuntimeException('La cohorte Perú no está instalada.');
    return $r[0];
}

function sb_rep_tabla($rows)
{
    if (!$rows) return array('cols'=>array(), 'rows'=>array());
    $cols = array_keys($rows[0]); $out = array();
    foreach ($rows as $r) {
        $o = array();
        foreach ($cols as $c) {
            $v = $r[$c];
            if ($v === null) $o[] = null;
            elseif (!in_array($c, SB_REP_TEXTO, true) && is_numeric($v)) $o[] = (strpos((string) $v, '.') === false) ? (int) $v : round((float) $v, 4);
            else $o[] = (string) $v;
        }
        $out[] = $o;
    }
    return array('cols'=>$cols, 'rows'=>$out);
}

/** Construye/actualiza el archivo JSON (y .gz) en caché y devuelve su ruta + metadatos sin decodificar 16 MB en cada petición. */
function sb_rep_dataset_cached($db, $entity = 1, $refrescar = false)
{
    $huella = sb_pe_rows($db, "SELECT CONCAT_WS('-',(SELECT MAX(rowid) FROM llx_facture),(SELECT COUNT(*) FROM sbpe_venta),(SELECT COALESCE(MAX(id),0) FROM sbpe_web_pedido),
        (SELECT COALESCE(MAX(rowid),0) FROM llx_demomercadopago_sale),(SELECT COALESCE(SUM(reel),0) FROM llx_product_stock),(SELECT COUNT(*) FROM llx_ticket),
        (SELECT COUNT(*) FROM sbpe_web_registro),(SELECT COALESCE(MAX(tms),0) FROM llx_demomp_local)) h")[0]['h'];
    $dir = (defined('DOL_DATA_ROOT') ? DOL_DATA_ROOT : sys_get_temp_dir()).'/starbuckskpi';
    $file = $dir.'/reportes-datos-'.(int) $entity.'.json';
    $gzFile = $file.'.gz';
    $metaFile = $dir.'/reportes-datos-'.(int) $entity.'.meta.json';
    if (!$refrescar && is_readable($file) && is_readable($metaFile)) {
        $meta = json_decode((string) file_get_contents($metaFile), true);
        if (is_array($meta) && ($meta['huella'] ?? '') === $huella && time() - (int) ($meta['generado_ts'] ?? 0) < 3600) {
            return array('file' => $file, 'gzFile' => is_readable($gzFile) ? $gzFile : null, 'meta' => $meta);
        }
    }
    $rango = sb_rep_rango($db, $entity);
    $data = array();
    foreach (sb_rep_queries($rango['desde'], $rango['hasta'], $entity) as $name => $sql) {
        $data[$name] = sb_rep_tabla(sb_pe_rows($db, $sql));
    }
    $meta = array('lote'=>'SBPEDEMO261023', 'desde'=>$rango['desde'], 'hasta'=>$rango['hasta'], 'corte'=>$rango['hasta'].' 23:59:59', 'stock_date'=>$rango['hasta'],
        'moneda'=>'PEN', 'generado'=>date('c'), 'generado_ts'=>time(), 'huella'=>$huella,
        'aviso'=>'Datos sintéticos académicos; no son operaciones reales de Starbucks Perú.');
    $data['meta'] = $meta;
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    unset($data);
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    if (is_dir($dir)) {
        @file_put_contents($file, $json, LOCK_EX);
        if (function_exists('gzencode')) {
            @file_put_contents($gzFile, gzencode($json, 3), LOCK_EX);
        }
        @file_put_contents($metaFile, json_encode($meta, JSON_UNESCAPED_UNICODE), LOCK_EX);
    }
    return array('file' => $file, 'gzFile' => is_readable($gzFile) ? $gzFile : null, 'meta' => $meta, 'json' => $json);
}

/** Construye el conjunto completo. Con caché en el directorio de datos del módulo (1 hora o al cambiar la base). */
function sb_rep_dataset($db, $entity = 1, $refrescar = false)
{
    $info = sb_rep_dataset_cached($db, $entity, $refrescar);
    $raw = isset($info['json']) ? $info['json'] : (string) file_get_contents($info['file']);
    return json_decode($raw, true);
}
