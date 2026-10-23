<?php
/** Queries for the local Dolibarr instance. No illustrative series are returned. */

function sb_rows($db, $sql)
{
    $result = $db->query($sql);
    if (!$result) return null;
    $rows = array();
    while ($row = $db->fetch_object($result)) $rows[] = $row;
    return $rows;
}

function sb_metric($db, $sql, $label, $suffix = '', $decimals = 0)
{
    $rows = sb_rows($db, $sql);
    if ($rows === null || !$rows) return null;
    $value = (float) $rows[0]->value;
    return array(array($label, $value, number_format($value, $decimals, ',', ' ').$suffix));
}

function sb_series($db, $sql, $suffix = '', $decimals = 0)
{
    $rows = sb_rows($db, $sql);
    if ($rows === null || !$rows) return null;
    $bars = array();
    foreach ($rows as $row) {
        $value = (float) $row->value;
        $bars[] = array((string) $row->label, $value, number_format($value, $decimals, ',', ' ').$suffix);
    }
    return $bars;
}

function sb_live_report($db, $id, $entity)
{
    $p = MAIN_DB_PREFIX;
    $e = (int) $entity;
    $result = array('bars' => null, 'chart' => 'Sin medición disponible',
        'note' => 'Dolibarr no registra aún los datos necesarios para calcular este indicador.',
        'source' => 'Sin datos suficientes');
    switch ($id) {
        case '3.7.1.1':
            $result['chart'] = 'Existencias físicas más bajas (unidades)';
            $result['bars'] = sb_series($db, 'SELECT p.ref AS label, COALESCE(SUM(ps.reel),0) AS value FROM '.$p.'product p LEFT JOIN '.$p.'product_stock ps ON ps.fk_product=p.rowid WHERE p.entity='.$e.' AND p.fk_product_type=0 AND p.tosell=1 GROUP BY p.rowid,p.ref ORDER BY value ASC LIMIT 5', ' u');
            $result['note'] = 'Stock físico total por producto activo, sumado entre almacenes. No representa días de cobertura.';
            $result['source'] = 'Productos y existencias de Dolibarr';
            break;
        case '3.7.1.2':
            $result['chart'] = 'Lotes con vencimiento en los próximos 3 días';
            $result['bars'] = sb_series($db, 'SELECT p.ref AS label, COUNT(*) AS value FROM '.$p.'product_lot l JOIN '.$p.'product p ON p.rowid=l.fk_product WHERE l.entity='.$e.' AND l.eatby BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 3 DAY) GROUP BY p.rowid,p.ref ORDER BY value DESC LIMIT 5', ' lotes');
            $result['note'] = 'Requiere productos gestionados por lote y fechas de vencimiento registradas.';
            $result['source'] = 'Lotes registrados en Dolibarr';
            break;
        case '3.7.1.3':
            $result['chart'] = 'Productos activos sin existencias';
            $result['bars'] = sb_metric($db, 'SELECT COUNT(*) AS value FROM (SELECT p.rowid FROM '.$p.'product p LEFT JOIN '.$p.'product_stock ps ON ps.fk_product=p.rowid WHERE p.entity='.$e.' AND p.fk_product_type=0 AND p.tosell=1 GROUP BY p.rowid HAVING COALESCE(SUM(ps.reel),0)<=0) x', 'Sin stock', ' productos');
            $result['note'] = 'Productos físicos en venta cuyo stock total es cero o menor. No equivale a ventas perdidas.';
            $result['source'] = 'Productos y existencias de Dolibarr';
            break;
        case '3.7.1.4':
            $result['note'] = 'Una predicción exige historial suficiente y un modelo validado; no se inventa un pronóstico.';
            break;
        case '3.7.1.5':
            $result['note'] = 'Para medir puntualidad y entregas completas se necesitan fechas prometidas y recepciones vinculadas a cada proveedor.';
            break;
        case '3.7.1.6':
            $result['chart'] = 'Órdenes de compra por estado';
            $result['bars'] = sb_series($db, 'SELECT CONCAT("Estado ",fk_statut) AS label, COUNT(*) AS value FROM '.$p.'commande_fournisseur WHERE entity='.$e.' GROUP BY fk_statut ORDER BY fk_statut LIMIT 8', ' órdenes');
            $result['note'] = 'Conteo por estado nativo de Dolibarr. Si no hay órdenes, no se muestra una cifra inventada.';
            $result['source'] = 'Órdenes de compra de Dolibarr';
            break;
        case '3.7.2.1':
            $result['chart'] = 'Importes registrados en los últimos 7 días';
            $result['bars'] = sb_series($db, 'SELECT "Facturas validadas" AS label, COALESCE(SUM(total_ttc),0) AS value FROM '.$p.'facture WHERE entity='.$e.' AND fk_statut>0 AND type=0 AND datef>=DATE_SUB(CURDATE(), INTERVAL 6 DAY) UNION ALL SELECT "Caja demo pagada", COALESCE(SUM(amount_cents),0)/100 FROM '.$p.'democulqi_sale WHERE entity='.$e.' AND status="paid" AND date_paid>=DATE_SUB(NOW(), INTERVAL 6 DAY)', ' S/', 2);
            $result['note'] = 'Facturas y pagos de prueba se muestran por separado. Las facturas no prueban cobro; Caja demo no genera factura nativa.';
            $result['source'] = 'Facturas Dolibarr y pagos de Caja demo';
            break;
        case '3.7.2.2':
            $result['note'] = 'El margen exige costos de compra fiables y categorías asignadas a cada producto facturado.';
            break;
        case '3.7.2.3':
            $result['note'] = 'Faltan costos y atribución de canal para calcular rentabilidad por tienda, retiro o delivery.';
            break;
        case '3.7.2.4':
            $result['chart'] = 'Importe promedio por documento';
            $rows = sb_rows($db, 'SELECT "Facturas validadas" AS label,COUNT(*) AS n,AVG(total_ttc) AS value FROM '.$p.'facture WHERE entity='.$e.' AND fk_statut>0 AND type=0 UNION ALL SELECT "Caja demo pagada",COUNT(*),AVG(amount_cents)/100 FROM '.$p.'democulqi_sale WHERE entity='.$e.' AND status="paid"');
            if ($rows) foreach ($rows as $row) if ((int) $row->n > 0) $result['bars'][] = array($row->label, (float) $row->value, 'S/ '.number_format((float) $row->value, 2, ',', ' '));
            $result['note'] = 'Promedios separados por fuente para no mezclar facturas con pedidos de prueba.';
            $result['source'] = 'Facturas Dolibarr y pagos de Caja demo';
            break;
        case '3.7.3.1':
            $result['note'] = 'No se dispone de hora prometida y hora real de entrega por canal para cada pedido.';
            break;
        case '3.7.3.2':
            $result['note'] = 'Dolibarr no tiene configurada la capacidad por hora de la tienda para comparar con pedidos.';
            break;
        case '3.7.4.1':
            $result['chart'] = 'Clientes según número de facturas validadas';
            $result['bars'] = sb_series($db, 'SELECT IF(n>=2,"Dos o más facturas","Una factura") AS label, COUNT(*) AS value FROM (SELECT fk_soc,COUNT(*) n FROM '.$p.'facture WHERE entity='.$e.' AND fk_statut>0 AND type=0 GROUP BY fk_soc) x GROUP BY IF(n>=2,2,1) ORDER BY label', ' clientes');
            $result['note'] = 'Repetición observada entre clientes identificados en facturas de esta instancia; no es una cohorte temporal.';
            $result['source'] = 'Clientes de facturas Dolibarr';
            break;
        case '3.7.4.2':
            $result['note'] = 'Se necesita historial de compras identificadas y una regla de inactividad antes de clasificar riesgo de abandono.';
            break;
        case '3.7.4.3':
            $result['note'] = 'No hay encuestas con escala, canal y fecha registradas en Dolibarr.';
            break;
        case '3.7.4.4':
            $result['chart'] = 'Tickets por estado';
            $result['bars'] = sb_series($db, 'SELECT CONCAT("Estado ",fk_statut) AS label, COUNT(*) AS value FROM '.$p.'ticket WHERE entity='.$e.' GROUP BY fk_statut ORDER BY fk_statut LIMIT 8', ' tickets');
            $result['note'] = 'Conteo de tickets por estado nativo; los motivos y tiempos de resolución requieren datos adicionales.';
            $result['source'] = 'Tickets de Dolibarr';
            break;
        case '3.7.5.1':
            $result['note'] = 'Los usuarios de Dolibarr no equivalen a la dotación por turno; falta horario y capacidad operativa.';
            break;
        case '3.7.5.2':
            $result['note'] = 'No hay monitor de disponibilidad ni registro de caídas para calcular porcentajes de uptime.';
            break;
        case '3.7.6.1':
            $result['chart'] = 'Registros operativos de esta instancia';
            $result['bars'] = sb_series($db, 'SELECT "Pedidos validados" AS label,COUNT(*) AS value FROM '.$p.'commande WHERE entity='.$e.' AND fk_statut>0 UNION ALL SELECT "Facturas validadas",COUNT(*) FROM '.$p.'facture WHERE entity='.$e.' AND fk_statut>0 AND type=0 UNION ALL SELECT "Pagos demo",COUNT(*) FROM '.$p.'democulqi_sale WHERE entity='.$e.' AND status="paid"', ' registros');
            $result['note'] = 'Cada barra cuenta un tipo de registro; no deben sumarse, pues pueden representar la misma operación.';
            $result['source'] = 'Pedidos, facturas y Caja demo de Dolibarr';
            break;
        case '3.7.6.2':
            $result['chart'] = 'Señales operativas observables';
            $stock = sb_metric($db, 'SELECT COUNT(*) AS value FROM (SELECT p.rowid FROM '.$p.'product p LEFT JOIN '.$p.'product_stock ps ON ps.fk_product=p.rowid WHERE p.entity='.$e.' AND p.fk_product_type=0 AND p.tosell=1 GROUP BY p.rowid HAVING COALESCE(SUM(ps.reel),0)<=0) x', 'Productos sin stock', '');
            $tickets = sb_metric($db, 'SELECT COUNT(*) AS value FROM '.$p.'ticket WHERE entity='.$e.' AND date_close IS NULL', 'Tickets sin cerrar', '');
            if ($stock !== null && $tickets !== null) $result['bars'] = array_merge($stock, $tickets);
            $result['note'] = 'Conteos para revisar; el nivel de gravedad y responsable no se asignan automáticamente.';
            $result['source'] = 'Stock y tickets de Dolibarr';
            break;
        case '3.7.6.3':
            $result['note'] = 'Un escenario es hipotético por definición. Se mostrará solo cuando se registren los supuestos y costos usados.';
            break;
    }
    return $result;
}
