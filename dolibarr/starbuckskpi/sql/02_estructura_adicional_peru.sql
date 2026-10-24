-- Estructura adicional. Requiere tablas nativas Dolibarr 24 con prefijo llx_.
-- No ejecutar sobre esta laptop: ya está instalada. No contiene datos ni secretos.
CREATE TABLE sbpe_config (id INT PRIMARY KEY, desde DATETIME NOT NULL, hasta DATETIME NOT NULL, corte DATETIME NOT NULL, moneda CHAR(3) NOT NULL, lote VARCHAR(14) NOT NULL, CHECK (id=1), CHECK (hasta>desde)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_sede (id INT PRIMARY KEY, codigo VARCHAR(32) UNIQUE NOT NULL, nombre VARCHAR(100) NOT NULL, pais CHAR(2) NOT NULL, departamento VARCHAR(80) NOT NULL, ciudad VARCHAR(80) NOT NULL, zona VARCHAR(40) NOT NULL, fk_entrepot INT NOT NULL UNIQUE, entity INT NOT NULL, es_demo TINYINT NOT NULL, FOREIGN KEY(fk_entrepot) REFERENCES llx_entrepot(rowid)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_producto_categoria (fk_product INT PRIMARY KEY, fk_categorie INT NOT NULL, FOREIGN KEY(fk_product) REFERENCES llx_product(rowid), FOREIGN KEY(fk_categorie) REFERENCES llx_categorie(rowid)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_sede_producto (sede_id INT NOT NULL, fk_product INT NOT NULL, minimo DECIMAL(16,4) NOT NULL, PRIMARY KEY(sede_id,fk_product), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), FOREIGN KEY(fk_product) REFERENCES llx_product(rowid)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_venta (fk_facture INT PRIMARY KEY, fk_commande INT UNIQUE NOT NULL, sede_id INT NOT NULL, canal VARCHAR(20) NOT NULL, registrada_en DATETIME NOT NULL, prometida_en DATETIME NOT NULL, entregada_en DATETIME, comision_ht DECIMAL(16,2) NOT NULL, empaque_ht DECIMAL(16,2) NOT NULL, es_demo TINYINT NOT NULL, FOREIGN KEY(fk_facture) REFERENCES llx_facture(rowid), FOREIGN KEY(fk_commande) REFERENCES llx_commande(rowid), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), CHECK(entregada_en IS NULL OR entregada_en>=registrada_en)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_oc_sede (fk_commande INT PRIMARY KEY, sede_id INT NOT NULL, estado VARCHAR(20) NOT NULL, FOREIGN KEY(fk_commande) REFERENCES llx_commande_fournisseur(rowid), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_recepcion (id INT AUTO_INCREMENT PRIMARY KEY, fk_linea_oc INT NOT NULL, recibida_en DATETIME NOT NULL, cantidad DECIMAL(16,4) NOT NULL, FOREIGN KEY(fk_linea_oc) REFERENCES llx_commande_fournisseurdet(rowid), CHECK(cantidad>0)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_lote_stock (fk_lote INT NOT NULL, sede_id INT NOT NULL, cantidad DECIMAL(16,4) NOT NULL, costo_unitario_ht DECIMAL(16,4) NOT NULL, PRIMARY KEY(fk_lote,sede_id), FOREIGN KEY(fk_lote) REFERENCES llx_product_lot(rowid), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), CHECK(cantidad>=0)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_merma (id INT AUTO_INCREMENT PRIMARY KEY, sede_id INT NOT NULL, fk_product INT NOT NULL, fecha DATETIME NOT NULL, cantidad DECIMAL(16,4) NOT NULL, costo_unitario_ht DECIMAL(16,4) NOT NULL, motivo VARCHAR(100) NOT NULL, FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), FOREIGN KEY(fk_product) REFERENCES llx_product(rowid), CHECK(cantidad>0)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_quiebre (id INT AUTO_INCREMENT PRIMARY KEY, sede_id INT NOT NULL, fk_product INT NOT NULL, canal VARCHAR(20) NOT NULL, inicio DATETIME NOT NULL, fin DATETIME, FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), FOREIGN KEY(fk_product) REFERENCES llx_product(rowid), CHECK(fin IS NULL OR fin>inicio)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_ticket_sede (fk_ticket INT PRIMARY KEY, sede_id INT NOT NULL, canal VARCHAR(20) NOT NULL, FOREIGN KEY(fk_ticket) REFERENCES llx_ticket(rowid), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_encuesta (id INT AUTO_INCREMENT PRIMARY KEY, fk_facture INT UNIQUE NOT NULL, respondida_en DATETIME NOT NULL, nota INT NOT NULL, FOREIGN KEY(fk_facture) REFERENCES llx_facture(rowid), CHECK(nota BETWEEN 1 AND 5)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_capacidad_hora (sede_id INT NOT NULL, inicio DATETIME NOT NULL, fin DATETIME NOT NULL, personas_presentes INT NOT NULL, capacidad_pedidos INT NOT NULL, PRIMARY KEY(sede_id,inicio), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), CHECK(fin>inicio), CHECK(personas_presentes>=0), CHECK(capacidad_pedidos>=0)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE sbpe_monitoreo (id INT AUTO_INCREMENT PRIMARY KEY, sede_id INT NOT NULL, servicio VARCHAR(24) NOT NULL, inicio DATETIME NOT NULL, fin DATETIME NOT NULL, disponible TINYINT NOT NULL, programado TINYINT NOT NULL, UNIQUE(sede_id,servicio,inicio), FOREIGN KEY(sede_id) REFERENCES sbpe_sede(id), CHECK(fin>inicio), CHECK(disponible IN (0,1)), CHECK(programado IN (0,1))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_venta AS SELECT v.fk_facture,v.fk_commande,v.sede_id,v.canal,v.registrada_en,v.prometida_en,CASE WHEN v.entregada_en<cfg.hasta THEN v.entregada_en ELSE NULL END entregada_en,v.comision_ht,v.empaque_ht,v.es_demo, s.codigo, s.nombre sede, s.pais, s.departamento, s.ciudad, s.zona,
 f.fk_soc cliente_id, f.total_ht venta_neta_ht, f.total_ttc venta_con_impuesto
FROM sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture
JOIN sbpe_sede s ON s.id=v.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND v.es_demo=1
 AND f.entity=s.entity AND f.import_key=cfg.lote AND f.type=0 AND f.fk_statut>0
 AND v.registrada_en>=cfg.desde AND v.registrada_en<cfg.hasta;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_linea AS SELECT v.fk_facture, v.sede_id, v.codigo, v.sede, v.pais, v.departamento, v.ciudad,
 v.canal, v.registrada_en, v.venta_neta_ht factura_neta_ht, v.comision_ht, v.empaque_ht,
 d.rowid linea_id, d.fk_product, p.ref, p.label producto, d.qty cantidad,
 d.total_ht venta_neta_ht, d.total_ttc venta_con_impuesto,
 d.qty*d.buy_price_ht costo_producto_ht, c.rowid categoria_id, c.label categoria
FROM sbpe_v_venta v JOIN llx_facturedet d ON d.fk_facture=v.fk_facture
JOIN llx_product p ON p.rowid=d.fk_product
JOIN sbpe_producto_categoria pc ON pc.fk_product=p.rowid
JOIN llx_categorie c ON c.rowid=pc.fk_categorie;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_costo_venta AS SELECT fk_facture, SUM(costo_producto_ht) costo_producto_ht
FROM sbpe_v_linea GROUP BY fk_facture;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_contribucion AS SELECT v.*, c.costo_producto_ht,
 v.venta_neta_ht-c.costo_producto_ht-v.comision_ht-v.empaque_ht contribucion_ht
FROM sbpe_v_venta v JOIN sbpe_v_costo_venta c ON c.fk_facture=v.fk_facture;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_stock AS SELECT s.id sede_id, s.codigo, s.nombre sede, s.pais, s.departamento, s.ciudad,
 p.rowid fk_product, p.ref, p.label producto, sp.minimo,
 COALESCE(ps.reel,0) stock_actual
FROM sbpe_sede_producto sp JOIN sbpe_sede s ON s.id=sp.sede_id
JOIN llx_product p ON p.rowid=sp.fk_product
LEFT JOIN llx_product_stock ps ON ps.fk_product=p.rowid AND ps.fk_entrepot=s.fk_entrepot
WHERE s.pais='PE' AND s.es_demo=1 AND p.entity=s.entity AND p.fk_product_type=0;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_salida_periodo AS SELECT sede_id, fk_product, SUM(cantidad) unidades_vendidas
FROM sbpe_v_linea GROUP BY sede_id,fk_product;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_quiebres_periodo AS SELECT q.sede_id,q.fk_product, COUNT(*) incidentes,
 SUM(TIMESTAMPDIFF(SECOND,GREATEST(q.inicio,cfg.desde),LEAST(COALESCE(q.fin,cfg.hasta),cfg.hasta)))/3600.0 horas_quiebre
FROM sbpe_quiebre q CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND q.inicio<cfg.hasta AND COALESCE(q.fin,cfg.hasta)>cfg.desde
GROUP BY q.sede_id,q.fk_product;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_linea_oc AS SELECT d.rowid linea_id,o.rowid oc_id,o.ref oc,o.fk_soc proveedor_id,
 m.sede_id,m.estado,o.date_livraison prometida_en,d.fk_product,d.qty solicitada,
 COALESCE(SUM(r.cantidad),0) recibida,
 COALESCE(SUM(CASE WHEN r.recibida_en<=o.date_livraison THEN r.cantidad ELSE 0 END),0) recibida_a_tiempo
FROM llx_commande_fournisseurdet d JOIN llx_commande_fournisseur o ON o.rowid=d.fk_commande
JOIN sbpe_oc_sede m ON m.fk_commande=o.rowid JOIN sbpe_sede s ON s.id=m.sede_id
CROSS JOIN sbpe_config cfg
LEFT JOIN sbpe_recepcion r ON r.fk_linea_oc=d.rowid AND r.recibida_en<cfg.hasta
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND o.entity=s.entity
 AND o.import_key=cfg.lote AND o.date_creation<cfg.hasta AND m.estado<>'CANCELADA'
GROUP BY d.rowid,o.rowid,o.ref,o.fk_soc,m.sede_id,m.estado,o.date_livraison,d.fk_product,d.qty;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_orden_oc AS SELECT oc_id,oc,proveedor_id,sede_id,estado,prometida_en,
 SUM(solicitada) unidades_solicitadas,SUM(recibida) unidades_recibidas,
 SUM(GREATEST(solicitada-recibida,0)) unidades_pendientes,
 CASE WHEN SUM(GREATEST(solicitada-recibida_a_tiempo,0))=0 THEN 1 ELSE 0 END otif
FROM sbpe_v_linea_oc
GROUP BY oc_id,oc,proveedor_id,sede_id,estado,prometida_en;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_pedidos_hora AS SELECT sede_id,DATE_FORMAT(registrada_en,'%Y-%m-%d %H:00:00') hora,COUNT(*) pedidos
FROM sbpe_v_venta GROUP BY sede_id,DATE_FORMAT(registrada_en,'%Y-%m-%d %H:00:00');
CREATE SQL SECURITY INVOKER VIEW sbpe_v_capacidad AS SELECT c.sede_id,c.inicio,c.fin,c.personas_presentes,c.capacidad_pedidos,
 TIMESTAMPDIFF(SECOND,c.inicio,c.fin)/3600.0*c.personas_presentes horas_persona,
 COALESCE(p.pedidos,0) pedidos
FROM sbpe_capacidad_hora c JOIN sbpe_sede s ON s.id=c.sede_id
CROSS JOIN sbpe_config cfg
LEFT JOIN sbpe_v_pedidos_hora p ON p.sede_id=c.sede_id AND p.hora=DATE_FORMAT(c.inicio,'%Y-%m-%d %H:00:00')
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND c.inicio>=cfg.desde AND c.fin<=cfg.hasta;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_cliente_periodo AS SELECT sede_id,cliente_id,COUNT(*) compras,SUM(venta_neta_ht) gasto_neto_ht,
 MIN(registrada_en) primera_compra,MAX(registrada_en) ultima_compra
FROM sbpe_v_venta WHERE cliente_id IS NOT NULL GROUP BY sede_id,cliente_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_ticket_periodo AS SELECT m.sede_id,m.canal,t.rowid ticket_id,t.category_code causa,t.datec apertura,
 CASE WHEN t.date_close<cfg.hasta THEN t.date_close ELSE NULL END cierre,
 CASE WHEN t.date_close<cfg.hasta THEN TIMESTAMPDIFF(SECOND,t.datec,t.date_close)/3600.0 ELSE NULL END horas_resolucion,
 CASE WHEN t.date_close IS NULL OR t.date_close>=cfg.hasta THEN TIMESTAMPDIFF(SECOND,t.datec,cfg.corte)/3600.0 ELSE NULL END horas_abierto
FROM llx_ticket t JOIN sbpe_ticket_sede m ON m.fk_ticket=t.rowid
JOIN sbpe_sede s ON s.id=m.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND t.entity=s.entity
 AND t.import_key=cfg.lote AND t.datec>=cfg.desde AND t.datec<cfg.hasta;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_reclamos_abiertos AS SELECT m.sede_id,COUNT(*) abiertos
FROM llx_ticket t JOIN sbpe_ticket_sede m ON m.fk_ticket=t.rowid
JOIN sbpe_sede s ON s.id=m.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND t.import_key=cfg.lote AND t.entity=s.entity
 AND t.datec<cfg.hasta AND (t.date_close IS NULL OR t.date_close>=cfg.hasta)
GROUP BY m.sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_disponibilidad AS SELECT m.sede_id,m.servicio,
 SUM(TIMESTAMPDIFF(SECOND,GREATEST(m.inicio,cfg.desde),LEAST(m.fin,cfg.hasta))) segundos_observados,
 SUM(CASE WHEN m.disponible=1 THEN TIMESTAMPDIFF(SECOND,GREATEST(m.inicio,cfg.desde),LEAST(m.fin,cfg.hasta)) ELSE 0 END) segundos_disponibles
FROM sbpe_monitoreo m JOIN sbpe_sede s ON s.id=m.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND m.programado=0 AND m.inicio<cfg.hasta AND m.fin>cfg.desde
GROUP BY m.sede_id,m.servicio;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3711_stock AS SELECT st.*,COALESCE(s.unidades_vendidas,0) unidades_vendidas_periodo,
 CASE WHEN st.stock_actual<=0 THEN 'SIN_STOCK' WHEN st.stock_actual<=st.minimo THEN 'BAJO_MINIMO' ELSE 'NORMAL' END estado,
 ROUND(st.stock_actual*TIMESTAMPDIFF(DAY,cfg.desde,cfg.hasta)/NULLIF(s.unidades_vendidas,0),2) dias_cobertura_historica
FROM sbpe_v_stock st CROSS JOIN sbpe_config cfg
LEFT JOIN sbpe_v_salida_periodo s ON s.sede_id=st.sede_id AND s.fk_product=st.fk_product
WHERE cfg.id=1;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3712_vencimiento_merma AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,p.ref,p.label producto,
 'LOTE_POR_VENCER' tipo,l.batch lote,CAST(l.eatby AS DATETIME) fecha,
 ls.cantidad,ROUND(ls.cantidad*ls.costo_unitario_ht,2) valor_ht
FROM sbpe_lote_stock ls JOIN llx_product_lot l ON l.rowid=ls.fk_lote
JOIN llx_product p ON p.rowid=l.fk_product JOIN sbpe_sede s ON s.id=ls.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND ls.cantidad>0 AND l.entity=s.entity
 AND l.eatby>=DATE(cfg.corte) AND l.eatby<=TIMESTAMPADD(DAY,3,DATE(cfg.corte))
UNION ALL
SELECT s.codigo,s.nombre,s.departamento,s.ciudad,p.ref,p.label,
 'MERMA_REGISTRADA',NULL,m.fecha,m.cantidad,ROUND(m.cantidad*m.costo_unitario_ht,2)
FROM sbpe_merma m JOIN llx_product p ON p.rowid=m.fk_product
JOIN sbpe_sede s ON s.id=m.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND m.fecha>=cfg.desde AND m.fecha<cfg.hasta;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3713_quiebres AS SELECT st.*,COALESCE(q.incidentes,0) incidentes_periodo,ROUND(COALESCE(q.horas_quiebre,0),2) horas_quiebre_periodo,
 CASE WHEN st.stock_actual<=0 THEN 1 ELSE 0 END sin_stock_actual
FROM sbpe_v_stock st LEFT JOIN sbpe_v_quiebres_periodo q ON q.sede_id=st.sede_id AND q.fk_product=st.fk_product
WHERE st.stock_actual<=0 OR COALESCE(q.incidentes,0)>0;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3715_proveedores AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,o.proveedor_id,p.nom proveedor,
 COUNT(*) ordenes_exigibles,SUM(o.otif) ordenes_otif,
 ROUND(100.0*SUM(o.otif)/NULLIF(COUNT(*),0),2) otif_pct,
 SUM(o.unidades_solicitadas) unidades_solicitadas,SUM(o.unidades_recibidas) unidades_recibidas
FROM sbpe_v_orden_oc o JOIN sbpe_sede s ON s.id=o.sede_id
JOIN llx_societe p ON p.rowid=o.proveedor_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND o.prometida_en>=cfg.desde AND o.prometida_en<cfg.hasta
GROUP BY s.codigo,s.nombre,s.departamento,s.ciudad,o.proveedor_id,p.nom;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3716_oc_pendientes AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,o.oc,o.proveedor_id,p.nom proveedor,
 pr.ref,pr.label producto,o.prometida_en,o.estado,o.solicitada,o.recibida,
 GREATEST(o.solicitada-o.recibida,0) pendiente,
 GREATEST(TIMESTAMPDIFF(DAY,o.prometida_en,cfg.corte),0) dias_atraso
FROM sbpe_v_linea_oc o JOIN sbpe_sede s ON s.id=o.sede_id
JOIN llx_societe p ON p.rowid=o.proveedor_id JOIN llx_product pr ON pr.rowid=o.fk_product
CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND o.solicitada>o.recibida;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3721_ventas AS SELECT codigo,sede,departamento,ciudad,DATE(registrada_en) fecha,HOUR(registrada_en) hora,canal,
 COUNT(*) transacciones,ROUND(SUM(venta_neta_ht),2) venta_neta_ht,
 ROUND(SUM(venta_con_impuesto),2) venta_con_impuesto
FROM sbpe_v_venta GROUP BY codigo,sede,departamento,ciudad,DATE(registrada_en),HOUR(registrada_en),canal;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3722_margen_categoria AS SELECT codigo,sede,departamento,ciudad,categoria_id,categoria,
 ROUND(SUM(venta_neta_ht),2) venta_neta_ht,ROUND(SUM(costo_producto_ht),2) costo_producto_ht,
 ROUND(SUM((comision_ht+empaque_ht)*venta_neta_ht/NULLIF(factura_neta_ht,0)),2) costos_canal_asignados_ht,
 ROUND(SUM(venta_neta_ht-costo_producto_ht-(comision_ht+empaque_ht)*venta_neta_ht/NULLIF(factura_neta_ht,0)),2) contribucion_ht,
 ROUND(100.0*SUM(venta_neta_ht-costo_producto_ht-(comision_ht+empaque_ht)*venta_neta_ht/NULLIF(factura_neta_ht,0))/NULLIF(SUM(venta_neta_ht),0),2) contribucion_pct
FROM sbpe_v_linea GROUP BY codigo,sede,departamento,ciudad,categoria_id,categoria;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3723_contribucion_canal AS SELECT codigo,sede,departamento,ciudad,canal,COUNT(*) transacciones,
 ROUND(SUM(venta_neta_ht),2) venta_neta_ht,ROUND(SUM(costo_producto_ht),2) costo_producto_ht,
 ROUND(SUM(comision_ht+empaque_ht),2) costo_canal_ht,
 ROUND(SUM(contribucion_ht),2) contribucion_ht,
 ROUND(100.0*SUM(contribucion_ht)/NULLIF(SUM(venta_neta_ht),0),2) contribucion_pct
FROM sbpe_v_contribucion GROUP BY codigo,sede,departamento,ciudad,canal;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3724_ticket_promedio AS SELECT codigo,sede,departamento,ciudad,DATE_FORMAT(registrada_en,'%x-%v') semana_iso,
 COUNT(*) transacciones,ROUND(SUM(venta_neta_ht),2) venta_neta_ht,
 ROUND(SUM(venta_neta_ht)/NULLIF(COUNT(*),0),2) ticket_neto_ht,
 ROUND(SUM(venta_con_impuesto)/NULLIF(COUNT(*),0),2) ticket_con_impuesto
FROM sbpe_v_venta GROUP BY codigo,sede,departamento,ciudad,DATE_FORMAT(registrada_en,'%x-%v');
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3731_entregas AS SELECT codigo,sede,departamento,ciudad,canal,COUNT(*) pedidos,
 SUM(CASE WHEN entregada_en IS NOT NULL THEN 1 ELSE 0 END) entregados,
 SUM(CASE WHEN entregada_en<=prometida_en THEN 1 ELSE 0 END) a_tiempo,
 SUM(CASE WHEN entregada_en IS NOT NULL OR prometida_en<=cfg.corte THEN 1 ELSE 0 END) evaluables,
 ROUND(100.0*SUM(CASE WHEN entregada_en<=prometida_en THEN 1 ELSE 0 END)/NULLIF(SUM(CASE WHEN entregada_en IS NOT NULL OR prometida_en<=cfg.corte THEN 1 ELSE 0 END),0),2) puntualidad_pct,
 ROUND(AVG(CASE WHEN entregada_en IS NOT NULL THEN TIMESTAMPDIFF(SECOND,registrada_en,entregada_en)/60.0 ELSE NULL END),2) minutos_entrega
FROM sbpe_v_venta CROSS JOIN sbpe_config cfg WHERE cfg.id=1
GROUP BY codigo,sede,departamento,ciudad,canal;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3732_capacidad AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,c.inicio,c.fin,c.pedidos,c.capacidad_pedidos,
 ROUND(100.0*c.pedidos/NULLIF(c.capacidad_pedidos,0),2) utilizacion_pct
FROM sbpe_v_capacidad c JOIN sbpe_sede s ON s.id=c.sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3741_recurrencia AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,COUNT(*) clientes_identificados,
 SUM(CASE WHEN c.compras>=2 THEN 1 ELSE 0 END) clientes_recurrentes,
 ROUND(100.0*SUM(CASE WHEN c.compras>=2 THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),2) recurrencia_pct,
 SUM(c.compras) compras,ROUND(1.0*SUM(c.compras)/NULLIF(COUNT(*),0),2) compras_por_cliente
FROM sbpe_v_cliente_periodo c JOIN sbpe_sede s ON s.id=c.sede_id
GROUP BY s.codigo,s.nombre,s.departamento,s.ciudad;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3743_satisfaccion AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,COUNT(*) respuestas,
 SUM(CASE WHEN e.nota>=4 THEN 1 ELSE 0 END) satisfechos,SUM(e.nota) suma_notas,
 ROUND(AVG(e.nota),2) nota_media,
 ROUND(100.0*SUM(CASE WHEN e.nota>=4 THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),2) csat_pct
FROM sbpe_encuesta e JOIN sbpe_venta v ON v.fk_facture=e.fk_facture
JOIN llx_facture f ON f.rowid=v.fk_facture JOIN sbpe_sede s ON s.id=v.sede_id CROSS JOIN sbpe_config cfg
WHERE cfg.id=1 AND s.pais='PE' AND s.es_demo=1 AND v.es_demo=1 AND f.import_key=cfg.lote
 AND e.respondida_en>=cfg.desde AND e.respondida_en<cfg.hasta
GROUP BY s.codigo,s.nombre,s.departamento,s.ciudad;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3744_reclamos AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,t.canal,t.causa,COUNT(*) reclamos_periodo,
 SUM(CASE WHEN t.cierre IS NULL THEN 1 ELSE 0 END) abiertos_cohorte,
 SUM(CASE WHEN t.cierre IS NOT NULL THEN 1 ELSE 0 END) cerrados_cohorte,
 ROUND(AVG(t.horas_resolucion),2) horas_resolucion_media,
 ROUND(MAX(t.horas_abierto),2) mayor_antiguedad_abierto_horas
FROM sbpe_v_ticket_periodo t JOIN sbpe_sede s ON s.id=t.sede_id
GROUP BY s.codigo,s.nombre,s.departamento,s.ciudad,t.canal,t.causa;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3751_dotacion AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,c.inicio,c.fin,c.personas_presentes,
 c.horas_persona,c.pedidos,
 ROUND(c.pedidos/NULLIF(c.horas_persona,0),2) pedidos_por_hora_persona
FROM sbpe_v_capacidad c JOIN sbpe_sede s ON s.id=c.sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3752_disponibilidad AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,d.servicio,
 d.segundos_observados,d.segundos_disponibles,
 ROUND(100.0*d.segundos_disponibles/NULLIF(d.segundos_observados,0),3) disponibilidad_pct,
 ROUND((d.segundos_observados-d.segundos_disponibles)/60.0,2) minutos_caida
FROM sbpe_v_disponibilidad d JOIN sbpe_sede s ON s.id=d.sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_kpi_ventas AS SELECT sede_id,COUNT(*) transacciones,SUM(venta_neta_ht) venta_neta_ht,SUM(contribucion_ht) contribucion_ht,
 SUM(CASE WHEN entregada_en<=prometida_en THEN 1 ELSE 0 END) entregas_a_tiempo,
 SUM(CASE WHEN entregada_en IS NOT NULL OR prometida_en<=cfg.corte THEN 1 ELSE 0 END) entregas_evaluables
FROM sbpe_v_contribucion CROSS JOIN sbpe_config cfg WHERE cfg.id=1 GROUP BY sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_kpi_stock AS SELECT sede_id,SUM(CASE WHEN stock_actual<=0 THEN 1 ELSE 0 END) sku_sin_stock
FROM sbpe_v_stock GROUP BY sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_v_kpi_ti AS SELECT sede_id,SUM(segundos_observados) segundos_observados,SUM(segundos_disponibles) segundos_disponibles
FROM sbpe_v_disponibilidad GROUP BY sede_id;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3761_resumen_kpi AS SELECT s.codigo,s.nombre sede,s.departamento,s.ciudad,
 COALESCE(v.transacciones,0) transacciones,ROUND(COALESCE(v.venta_neta_ht,0),2) venta_neta_ht,
 ROUND(COALESCE(v.contribucion_ht,0),2) contribucion_ht,
 ROUND(v.venta_neta_ht/NULLIF(v.transacciones,0),2) ticket_neto_ht,
 COALESCE(v.entregas_a_tiempo,0) entregas_a_tiempo,COALESCE(v.entregas_evaluables,0) entregas_evaluables,
 ROUND(100.0*v.entregas_a_tiempo/NULLIF(v.entregas_evaluables,0),2) puntualidad_pct,
 COALESCE(st.sku_sin_stock,0) sku_sin_stock,COALESCE(r.abiertos,0) reclamos_abiertos,
 cs.respuestas,cs.satisfechos,cs.csat_pct,ti.segundos_observados,ti.segundos_disponibles,
 ROUND(100.0*ti.segundos_disponibles/NULLIF(ti.segundos_observados,0),3) disponibilidad_servicio_horas_pct
FROM sbpe_sede s LEFT JOIN sbpe_v_kpi_ventas v ON v.sede_id=s.id
LEFT JOIN sbpe_v_kpi_stock st ON st.sede_id=s.id LEFT JOIN sbpe_v_reclamos_abiertos r ON r.sede_id=s.id
LEFT JOIN sbpe_r_3743_satisfaccion cs ON cs.codigo=s.codigo LEFT JOIN sbpe_v_kpi_ti ti ON ti.sede_id=s.id
WHERE s.pais='PE' AND s.es_demo=1;
CREATE SQL SECURITY INVOKER VIEW sbpe_r_3762_alertas AS SELECT codigo,sede,departamento,ciudad,'STOCK' tipo,ref referencia,'ALTA' severidad,
 'Responsable de inventario' responsable_rol,'PENDIENTE_REVISION' estado,
 stock_actual valor_observado
FROM sbpe_v_stock WHERE stock_actual<=0
UNION ALL
SELECT s.codigo,s.nombre,s.departamento,s.ciudad,'RECLAMOS','ABIERTOS','MEDIA',
 'Responsable de atención','PENDIENTE_REVISION',r.abiertos
FROM sbpe_v_reclamos_abiertos r JOIN sbpe_sede s ON s.id=r.sede_id WHERE r.abiertos>0
UNION ALL
SELECT codigo,sede,departamento,ciudad,'TI',servicio,'ALTA',
 'Responsable de sistemas','PENDIENTE_REVISION',disponibilidad_pct
FROM sbpe_r_3752_disponibilidad WHERE disponibilidad_pct<99.95;
CREATE SQL SECURITY INVOKER VIEW sbpe_n_01_comparativo_sedes AS SELECT k.*,ROUND(100.0*k.contribucion_ht/NULLIF(k.venta_neta_ht,0),2) contribucion_pct
FROM sbpe_r_3761_resumen_kpi k;
CREATE SQL SECURITY INVOKER VIEW sbpe_n_02_productos AS SELECT departamento,ciudad,codigo,sede,ref,producto,SUM(cantidad) unidades,
 ROUND(SUM(venta_neta_ht),2) venta_neta_ht
FROM sbpe_v_linea GROUP BY departamento,ciudad,codigo,sede,ref,producto;
