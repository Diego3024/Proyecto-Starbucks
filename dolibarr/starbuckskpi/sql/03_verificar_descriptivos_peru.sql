-- Solo lectura. Ejecutar DENTRO de MariaDB, o: sudo mariadb dolibarr < este_archivo.sql
-- Cohorte ficticia Perú; no son ventas reales de Starbucks ni pagos de Mercado Pago.
SELECT codigo,nombre,departamento,ciudad,fk_entrepot FROM sbpe_sede ORDER BY id;
SELECT DATE_FORMAT(datef,'%Y-%m') mes,COUNT(*) facturas,
 ROUND(SUM(total_ht),2) neto_sin_igv,ROUND(SUM(total_ttc),2) total_con_igv
FROM llx_facture WHERE entity=1 AND import_key='SBPEDEMO261023' GROUP BY mes ORDER BY mes;
SELECT COUNT(*) facturas,SUM(paye) marcadas_pagadas,ROUND(SUM(total_ttc),2) total_soles
FROM llx_facture WHERE entity=1 AND import_key='SBPEDEMO261023';
SELECT COUNT(*) ventas_periodo,ROUND(SUM(venta_neta_ht),2) neto,
 ROUND(SUM(venta_con_impuesto),2) total FROM sbpe_v_venta;
SELECT COUNT(*) errores_totales_factura FROM llx_facture f
JOIN (SELECT fk_facture,SUM(total_ht) ht,SUM(total_ttc) ttc FROM llx_facturedet GROUP BY fk_facture) d ON d.fk_facture=f.rowid
WHERE f.import_key='SBPEDEMO261023' AND (ABS(f.total_ht-d.ht)>0.01 OR ABS(f.total_ttc-d.ttc)>0.01);
SELECT COUNT(*) errores_stock FROM llx_product_stock p JOIN sbpe_sede s ON s.fk_entrepot=p.fk_entrepot
LEFT JOIN (SELECT fk_product,fk_entrepot,SUM(value) total FROM llx_stock_mouvement GROUP BY fk_product,fk_entrepot) m
 ON m.fk_product=p.fk_product AND m.fk_entrepot=p.fk_entrepot
WHERE ABS(p.reel-COALESCE(m.total,0))>0.0001;
SELECT COUNT(*) productos_demo_visibles_en_tienda FROM llx_product WHERE import_key='SBPEDEMO261023' AND tosell=1;
SELECT f.rowid,f.ref,c.rowid pedido_id,c.ref pedido,s.codigo,v.canal,f.total_ttc,f.paye
FROM sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture
JOIN llx_commande c ON c.rowid=v.fk_commande JOIN sbpe_sede s ON s.id=v.sede_id ORDER BY f.rowid LIMIT 12;
SELECT * FROM sbpe_n_01_comparativo_sedes;
SELECT * FROM sbpe_n_02_productos ORDER BY codigo,unidades DESC;
-- Recurrencia nacional: deduplicar clientes entre sedes.
SELECT COUNT(*) clientes_unicos,SUM(compras>=2) recurrentes,
 ROUND(100.0*SUM(compras>=2)/NULLIF(COUNT(*),0),2) recurrencia_pct
FROM (SELECT cliente_id,COUNT(*) compras FROM sbpe_v_venta GROUP BY cliente_id) c;
SELECT 'sbpe_r_3711_stock' reporte,COUNT(*) filas FROM sbpe_r_3711_stock;
SELECT 'sbpe_r_3712_vencimiento_merma' reporte,COUNT(*) filas FROM sbpe_r_3712_vencimiento_merma;
SELECT 'sbpe_r_3713_quiebres' reporte,COUNT(*) filas FROM sbpe_r_3713_quiebres;
SELECT 'sbpe_r_3715_proveedores' reporte,COUNT(*) filas FROM sbpe_r_3715_proveedores;
SELECT 'sbpe_r_3716_oc_pendientes' reporte,COUNT(*) filas FROM sbpe_r_3716_oc_pendientes;
SELECT 'sbpe_r_3721_ventas' reporte,COUNT(*) filas FROM sbpe_r_3721_ventas;
SELECT 'sbpe_r_3722_margen_categoria' reporte,COUNT(*) filas FROM sbpe_r_3722_margen_categoria;
SELECT 'sbpe_r_3723_contribucion_canal' reporte,COUNT(*) filas FROM sbpe_r_3723_contribucion_canal;
SELECT 'sbpe_r_3724_ticket_promedio' reporte,COUNT(*) filas FROM sbpe_r_3724_ticket_promedio;
SELECT 'sbpe_r_3731_entregas' reporte,COUNT(*) filas FROM sbpe_r_3731_entregas;
SELECT 'sbpe_r_3732_capacidad' reporte,COUNT(*) filas FROM sbpe_r_3732_capacidad;
SELECT 'sbpe_r_3741_recurrencia' reporte,COUNT(*) filas FROM sbpe_r_3741_recurrencia;
SELECT 'sbpe_r_3743_satisfaccion' reporte,COUNT(*) filas FROM sbpe_r_3743_satisfaccion;
SELECT 'sbpe_r_3744_reclamos' reporte,COUNT(*) filas FROM sbpe_r_3744_reclamos;
SELECT 'sbpe_r_3751_dotacion' reporte,COUNT(*) filas FROM sbpe_r_3751_dotacion;
SELECT 'sbpe_r_3752_disponibilidad' reporte,COUNT(*) filas FROM sbpe_r_3752_disponibilidad;
SELECT 'sbpe_r_3761_resumen_kpi' reporte,COUNT(*) filas FROM sbpe_r_3761_resumen_kpi;
SELECT 'sbpe_r_3762_alertas' reporte,COUNT(*) filas FROM sbpe_r_3762_alertas;
