#!/usr/bin/env python3
"""Generate deterministic MariaDB SQL for the academic Dolibarr 24 pilot.

Only writes a SQL file; does not connect, charge, email or execute anything.
"""
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parents[1]
COUNTS = [12, 18, 24, 15, 28, 36, 22, 31, 25, 29]
BATCH = 'SBDEMO261022'


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


def main():
    products = json.loads((ROOT / 'dolibarr/demomercadopago/web-products.json').read_text())
    commercial = [p for p in products if p['ref'] != 'PRUEBA-YAPE-1SOL']
    rng = random.Random(261022)
    sales, lines = [], []
    seq = 0
    for month, count in enumerate(COUNTS, 1):
        for index in range(count):
            seq += 1
            day = 1 + (index * (21 if month == 10 else 28)) // count
            date = f'2026-{month:02}-{day:02} {8 + rng.randrange(13):02}:{rng.randrange(60):02}:00'
            sales.append((seq, date, 1 + rng.randrange(30)))
            # More cold beverages in summer; illustrative, not observed demand.
            preferred = [p for p in commercial if p['ref'].startswith('SB-COLD-' if month <= 3 else 'SB-HOT-')]
            pool = preferred * 2 + commercial
            chosen = {}
            for _ in range(rng.randint(1, 3)):
                item = rng.choice(pool)
                chosen[item['ref']] = min(3, chosen.get(item['ref'], 0) + rng.randint(1, 2))
            for rank, (ref, qty) in enumerate(chosen.items(), 1):
                lines.append((seq, rank, ref, qty, rng.choice([0, 0, 0, 5, 10])))

    sql = """-- DATOS SINTETICOS ACADEMICOS, NO COBROS REALES. Dolibarr 24 / MariaDB 10.11.
-- Generado por scripts/generate-academic-sales.py. Semilla determinista 261022.
-- 240 compras de enero a octubre de 2026, 30 clientes ficticios, 51 productos.
-- Hacer backup antes. Ejecutar en la base Dolibarr con prefijo llx_ y entidad 1.
-- En mariadb: SOURCE /ruta/absoluta/seed-academic-sales.sql;
-- Reejecutable: un lote completo se omite; un lote parcial ABORTA.
-- No modifica las tablas de Mercado Pago ni banco, no genera PDF ni envios.
SET NAMES utf8mb4;
SET @sb_dry_run = COALESCE(@sb_dry_run, 0);
DROP PROCEDURE IF EXISTS sb_seed_academic_261022;
DELIMITER //
CREATE PROCEDURE sb_seed_academic_261022()
BEGIN
    DECLARE v_seq INT;
    DECLARE v_date DATETIME;
    DECLARE v_customer_number INT;
    DECLARE v_customer INT;
    DECLARE v_order INT;
    DECLARE v_invoice INT;
    DECLARE v_payment INT;
    DECLARE v_actor INT;
    DECLARE v_warehouse INT;
    DECLARE v_cash INT;
    DECLARE v_country INT;
    DECLARE v_done INT DEFAULT 0;
    DECLARE v_count INT;
    DECLARE v_locked INT DEFAULT 0;
    DECLARE v_ht DECIMAL(24,8);
    DECLARE v_tax DECIMAL(24,8);
    DECLARE v_total DECIMAL(24,8);
    DECLARE v_cursor CURSOR FOR SELECT seq, sale_date, customer_number FROM tmp_sb_sales ORDER BY seq;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        IF v_locked = 1 THEN DO RELEASE_LOCK('demomp_inventory_1'); END IF;
        RESIGNAL;
    END;

    SELECT GET_LOCK('demomp_inventory_1', 10) INTO v_locked;
    IF COALESCE(v_locked,0) <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Caja ocupada, reintente mas tarde'; END IF;
    START TRANSACTION;
    IF DATABASE() IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Seleccione la base de Dolibarr antes de SOURCE'; END IF;
    IF COALESCE((SELECT value FROM llx_const WHERE name='MAIN_MONNAIE' AND entity=1 LIMIT 1),'') <> 'PEN' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Esta carga requiere entidad 1 y moneda PEN';
    END IF;
    SET v_actor=(SELECT MIN(rowid) FROM llx_user WHERE admin=1 AND statut=1);
    SET v_warehouse=(SELECT CAST(value AS UNSIGNED) FROM llx_const WHERE name='DEMOMP_WEB_WAREHOUSE_ID' AND entity=1 LIMIT 1);
    SET v_cash=(SELECT id FROM llx_c_paiement WHERE code='LIQ' LIMIT 1);
    SET v_country=(SELECT rowid FROM llx_c_country WHERE code='PE' LIMIT 1);
    IF v_actor IS NULL OR v_warehouse IS NULL OR v_cash IS NULL OR
       NOT EXISTS(SELECT 1 FROM llx_entrepot WHERE rowid=v_warehouse AND entity=1 AND statut=1) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Falta operador, almacen de tienda o modo efectivo';
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmp_sb_products;
    CREATE TEMPORARY TABLE tmp_sb_products(ref VARCHAR(128) PRIMARY KEY, target_stock INT NOT NULL);
    INSERT INTO tmp_sb_products VALUES
"""
    sql += ',\n'.join(f"({quote(p['ref'])},{40 if p['ref']=='PRUEBA-YAPE-1SOL' else 40 + (i % 6) * 10})" for i,p in enumerate(products)) + ';\n'
    sql += """
    IF (SELECT COUNT(*) FROM tmp_sb_products t JOIN llx_product p ON p.ref=t.ref AND p.entity=1 AND p.tosell=1 AND p.fk_product_type=0 AND COALESCE(p.tobatch,0)=0) <> 51 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Importe primero las 51 referencias del catalogo sin lotes';
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmp_sb_sales;
    CREATE TEMPORARY TABLE tmp_sb_sales(seq INT PRIMARY KEY, sale_date DATETIME, customer_number INT);
    INSERT INTO tmp_sb_sales VALUES
"""
    sql += ',\n'.join(f'({seq},{quote(date)},{customer})' for seq,date,customer in sales) + ';\n'
    sql += """
    DROP TEMPORARY TABLE IF EXISTS tmp_sb_lines;
    CREATE TEMPORARY TABLE tmp_sb_lines(seq INT, rang INT, ref VARCHAR(128), qty INT, discount_pct INT, PRIMARY KEY(seq,rang));
    INSERT INTO tmp_sb_lines VALUES
"""
    sql += ',\n'.join(f'({seq},{rank},{quote(ref)},{qty},{discount})' for seq,rank,ref,qty,discount in lines) + ';\n'
    sql += """
    SELECT COUNT(*) INTO v_count FROM llx_facture WHERE entity=1 AND import_key='SBDEMO261022';
    IF v_count NOT IN (0,240) OR
       (SELECT COUNT(*) FROM llx_commande WHERE entity=1 AND import_key='SBDEMO261022') <> v_count OR
       (SELECT COUNT(*) FROM llx_paiement WHERE entity=1 AND ref_ext LIKE 'SBDEMO261022:%') <> v_count OR
       (v_count=0 AND EXISTS(SELECT 1 FROM llx_stock_mouvement WHERE inventorycode='SBDEMO261022')) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Lote parcial detectado: no se modifico nada. Revise el backup';
    END IF;
    IF v_count=0 THEN
        -- Test item keeps its historical reference; existing orders keep original totals.
        INSERT INTO llx_product_price(entity,fk_product,date_price,price_level,price,price_ttc,price_base_type,tva_tx,fk_user_author,price_label,import_key)
        SELECT 1,rowid,NOW(),1,2,2,'TTC',0,v_actor,'Prueba academica Yape S/ 2.00','SBDEMO261022'
        FROM llx_product WHERE entity=1 AND ref='PRUEBA-YAPE-1SOL';
        UPDATE llx_product SET label='Producto de prueba Yape - S/ 2.00',price=2,price_ttc=2,price_base_type='TTC',tva_tx=0
        WHERE entity=1 AND ref='PRUEBA-YAPE-1SOL';
        UPDATE llx_const SET value='200' WHERE entity=1 AND name='DEMOMP_WEB_MIN_CENTS';

        SET v_customer_number=1;
        WHILE v_customer_number<=30 DO
            IF EXISTS(SELECT 1 FROM llx_societe WHERE entity=1 AND code_client=CONCAT('SB-SIM-',LPAD(v_customer_number,3,'0')) AND COALESCE(import_key,'')<>'SBDEMO261022') THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Codigo de cliente simulado ya utilizado por otro registro';
            END IF;
            INSERT INTO llx_societe(nom,entity,status,code_client,ref_ext,client,fournisseur,email,town,fk_pays,fk_currency,datec,fk_user_creat,note_private,note_public,import_key)
            SELECT CONCAT('Cliente simulado Starbucks ',LPAD(v_customer_number,3,'0')),1,1,CONCAT('SB-SIM-',LPAD(v_customer_number,3,'0')),CONCAT('SBDEMO261022:C',v_customer_number),1,0,
                   CONCAT('cliente',v_customer_number,'@example.invalid'),ELT(1+MOD(v_customer_number,5),'San Miguel','Miraflores','San Isidro','Surco','Lima'),v_country,'PEN','2026-01-01',v_actor,
                   'DATOS SINTETICOS ACADEMICOS. Identidad ficticia; no contactar.','Cliente ficticio para analitica descriptiva.','SBDEMO261022'
            WHERE NOT EXISTS(SELECT 1 FROM llx_societe WHERE entity=1 AND code_client=CONCAT('SB-SIM-',LPAD(v_customer_number,3,'0')));
            SET v_customer_number=v_customer_number+1;
        END WHILE;

        -- Record an opening supply: enough for historical consumption plus current target.
        DROP TEMPORARY TABLE IF EXISTS tmp_sb_supply;
        CREATE TEMPORARY TABLE tmp_sb_supply AS
        SELECT p.rowid AS product_id, COALESCE(SUM(l.qty),0)+GREATEST(t.target_stock-COALESCE(ps.reel,0),0) AS supply
        FROM tmp_sb_products t JOIN llx_product p ON p.ref=t.ref AND p.entity=1
        LEFT JOIN llx_product_stock ps ON ps.fk_product=p.rowid AND ps.fk_entrepot=v_warehouse
        LEFT JOIN tmp_sb_lines l ON l.ref=t.ref
        GROUP BY p.rowid,t.target_stock,ps.reel;
        INSERT INTO llx_stock_mouvement(datem,fk_product,fk_entrepot,value,price,type_mouvement,fk_user_author,label,inventorycode)
        SELECT '2026-01-01 00:00:00',product_id,v_warehouse,supply,0,0,v_actor,'SIMULADO: abastecimiento academico e inventario disponible','SBDEMO261022'
        FROM tmp_sb_supply WHERE supply>0;
        INSERT INTO llx_product_stock(fk_product,fk_entrepot,reel,import_key)
        SELECT s.product_id,v_warehouse,0,'SBDEMO261022' FROM tmp_sb_supply s
        WHERE NOT EXISTS(SELECT 1 FROM llx_product_stock ps WHERE ps.fk_product=s.product_id AND ps.fk_entrepot=v_warehouse);
        UPDATE llx_product_stock ps JOIN tmp_sb_supply s ON s.product_id=ps.fk_product
        SET ps.reel=ps.reel+s.supply WHERE ps.fk_entrepot=v_warehouse;

        OPEN v_cursor;
        sale_loop: LOOP
            FETCH v_cursor INTO v_seq,v_date,v_customer_number;
            IF v_done=1 THEN LEAVE sale_loop; END IF;
            SET v_customer=(SELECT rowid FROM llx_societe WHERE entity=1 AND code_client=CONCAT('SB-SIM-',LPAD(v_customer_number,3,'0')) LIMIT 1);
            INSERT INTO llx_commande(ref,entity,ref_ext,ref_client,fk_soc,date_creation,date_valid,date_cloture,date_commande,fk_user_author,fk_user_valid,fk_user_cloture,fk_statut,facture,fk_currency,fk_mode_reglement,fk_warehouse,module_source,note_private,note_public,import_key,multicurrency_code,multicurrency_tx)
            VALUES(CONCAT('SIM-P-2026-',LPAD(v_seq,4,'0')),1,CONCAT('SBDEMO261022:',v_seq),'SIMULACION ACADEMICA',v_customer,v_date,v_date,v_date,DATE(v_date),v_actor,v_actor,v_actor,3,1,'PEN',v_cash,v_warehouse,'starbucks_academic','SIMULADO. No es un pago Mercado Pago ni una venta real.','DATOS SINTETICOS ACADEMICOS. Sin validez tributaria.','SBDEMO261022','PEN',1);
            SET v_order=LAST_INSERT_ID();
            INSERT INTO llx_commandedet(fk_commande,fk_product,label,description,tva_tx,qty,remise_percent,subprice,subprice_ttc,total_ht,total_tva,total_ttc,product_type,rang,import_key,multicurrency_code,multicurrency_subprice,multicurrency_subprice_ttc,multicurrency_total_ht,multicurrency_total_tva,multicurrency_total_ttc)
            SELECT v_order,p.rowid,p.label,CONCAT('SIMULADO: ',p.label),p.tva_tx,l.qty,l.discount_pct,p.price,ROUND(p.price*(1+p.tva_tx/100),2),
                   ROUND(p.price*l.qty*(1-l.discount_pct/100),2),ROUND(p.price*l.qty*(1-l.discount_pct/100)*p.tva_tx/100,2),
                   ROUND(p.price*l.qty*(1-l.discount_pct/100),2)+ROUND(p.price*l.qty*(1-l.discount_pct/100)*p.tva_tx/100,2),0,l.rang,'SBDEMO261022','PEN',p.price,ROUND(p.price*(1+p.tva_tx/100),2),
                   ROUND(p.price*l.qty*(1-l.discount_pct/100),2),ROUND(p.price*l.qty*(1-l.discount_pct/100)*p.tva_tx/100,2),
                   ROUND(p.price*l.qty*(1-l.discount_pct/100),2)+ROUND(p.price*l.qty*(1-l.discount_pct/100)*p.tva_tx/100,2)
            FROM tmp_sb_lines l JOIN llx_product p ON p.ref=l.ref AND p.entity=1 WHERE l.seq=v_seq;
            SELECT SUM(total_ht),SUM(total_tva),SUM(total_ttc) INTO v_ht,v_tax,v_total FROM llx_commandedet WHERE fk_commande=v_order;
            UPDATE llx_commande SET total_ht=v_ht,total_tva=v_tax,total_ttc=v_total,multicurrency_total_ht=v_ht,multicurrency_total_tva=v_tax,multicurrency_total_ttc=v_total WHERE rowid=v_order;
            INSERT INTO llx_facture(ref,entity,ref_ext,ref_client,type,fk_soc,datec,datef,date_valid,date_closing,paye,total_ht,total_tva,total_ttc,fk_statut,fk_user_author,fk_user_valid,fk_user_closing,module_source,fk_currency,fk_mode_reglement,date_lim_reglement,note_private,note_public,import_key,multicurrency_code,multicurrency_tx,multicurrency_total_ht,multicurrency_total_tva,multicurrency_total_ttc)
            VALUES(CONCAT('SIM-F-2026-',LPAD(v_seq,4,'0')),1,CONCAT('SBDEMO261022:',v_seq),'SIMULACION ACADEMICA',0,v_customer,v_date,DATE(v_date),DATE(v_date),v_date,1,v_ht,v_tax,v_total,2,v_actor,v_actor,v_actor,'starbucks_academic','PEN',v_cash,DATE(v_date),
                   'SIMULADO. Pago registrado solo para analitica; no se recibio dinero. Sin abono bancario.','DATOS SINTETICOS ACADEMICOS. Sin validez tributaria.','SBDEMO261022','PEN',1,v_ht,v_tax,v_total);
            SET v_invoice=LAST_INSERT_ID();
            INSERT INTO llx_facturedet(fk_facture,fk_product,label,description,tva_tx,qty,remise_percent,subprice,subprice_ttc,total_ht,total_tva,total_ttc,product_type,rang,import_key,fk_user_author,multicurrency_code,multicurrency_subprice,multicurrency_subprice_ttc,multicurrency_total_ht,multicurrency_total_tva,multicurrency_total_ttc)
            SELECT v_invoice,fk_product,label,description,tva_tx,qty,remise_percent,subprice,subprice_ttc,total_ht,total_tva,total_ttc,product_type,rang,import_key,v_actor,multicurrency_code,multicurrency_subprice,multicurrency_subprice_ttc,multicurrency_total_ht,multicurrency_total_tva,multicurrency_total_ttc
            FROM llx_commandedet WHERE fk_commande=v_order;
            INSERT INTO llx_element_element(fk_source,sourcetype,fk_target,targettype) VALUES(v_order,'commande',v_invoice,'facture');
            INSERT INTO llx_paiement(ref,ref_ext,entity,datec,datep,amount,multicurrency_amount,fk_paiement,num_paiement,note,fk_bank,fk_user_creat)
            VALUES(CONCAT('SIM-COBRO-2026-',LPAD(v_seq,4,'0')),CONCAT('SBDEMO261022:',v_seq),1,v_date,v_date,v_total,v_total,v_cash,CONCAT('SIM-',v_seq),'SIMULADO: efectivo academico, sin dinero real ni Mercado Pago.',0,v_actor);
            SET v_payment=LAST_INSERT_ID();
            INSERT INTO llx_paiement_facture(fk_paiement,fk_facture,amount,multicurrency_code,multicurrency_tx,multicurrency_amount) VALUES(v_payment,v_invoice,v_total,'PEN',1,v_total);
            INSERT INTO llx_stock_mouvement(datem,fk_product,fk_entrepot,value,price,type_mouvement,fk_user_author,label,inventorycode,fk_origin,origintype)
            SELECT v_date,fk_product,v_warehouse,-qty,0,2,v_actor,CONCAT('SIMULADO: venta SIM-F-2026-',LPAD(v_seq,4,'0')),'SBDEMO261022',v_invoice,'facture'
            FROM llx_facturedet WHERE fk_facture=v_invoice;
        END LOOP;
        CLOSE v_cursor;
        UPDATE llx_product_stock ps JOIN (
            SELECT p.rowid product_id,SUM(l.qty) used_qty FROM tmp_sb_lines l JOIN llx_product p ON p.ref=l.ref AND p.entity=1 GROUP BY p.rowid
        ) used_stock ON used_stock.product_id=ps.fk_product
        SET ps.reel=ps.reel-used_stock.used_qty WHERE ps.fk_entrepot=v_warehouse;
        UPDATE llx_product p JOIN tmp_sb_supply s ON s.product_id=p.rowid
        SET p.stock=(SELECT COALESCE(SUM(ps.reel),0) FROM llx_product_stock ps WHERE ps.fk_product=p.rowid);
    END IF;

    -- Internal consistency gate; any mismatch rolls back the complete batch.
    IF (SELECT COUNT(*) FROM llx_facture WHERE entity=1 AND import_key='SBDEMO261022')<>240 OR
       (SELECT COUNT(*) FROM llx_societe WHERE entity=1 AND import_key='SBDEMO261022')<>30 OR
       EXISTS(SELECT 1 FROM llx_facture f LEFT JOIN (SELECT fk_facture,SUM(amount) amount FROM llx_paiement_facture GROUP BY fk_facture) pf ON pf.fk_facture=f.rowid WHERE f.entity=1 AND f.import_key='SBDEMO261022' AND ABS(f.total_ttc-COALESCE(pf.amount,0))>0.001) OR
       EXISTS(SELECT 1 FROM llx_facture f JOIN (SELECT fk_facture,SUM(total_ttc) total FROM llx_facturedet GROUP BY fk_facture) d ON d.fk_facture=f.rowid WHERE f.entity=1 AND f.import_key='SBDEMO261022' AND ABS(f.total_ttc-d.total)>0.001) OR
       (v_count=0 AND EXISTS(SELECT 1 FROM tmp_sb_products t JOIN llx_product p ON p.ref=t.ref AND p.entity=1 LEFT JOIN llx_product_stock ps ON ps.fk_product=p.rowid AND ps.fk_entrepot=v_warehouse WHERE COALESCE(ps.reel,0)<=0)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fallo de consistencia de facturas, pagos o inventario';
    END IF;
    SELECT DATE_FORMAT(datef,'%Y-%m') mes,COUNT(*) compras_simuladas,ROUND(SUM(total_ttc),2) importe_simulado_PEN
    FROM llx_facture WHERE entity=1 AND import_key='SBDEMO261022' GROUP BY mes ORDER BY mes;
    SELECT IF(v_count=240,'LOTE YA EXISTENTE: no se duplicaron datos',IF(@sb_dry_run=1,'VALIDACION: cambios revertidos','LOTE APLICADO')) resultado;
    IF @sb_dry_run=1 THEN ROLLBACK; ELSE COMMIT; END IF;
    DO RELEASE_LOCK('demomp_inventory_1');
    SET v_locked=0;
END//
DELIMITER ;
CALL sb_seed_academic_261022();
DROP PROCEDURE sb_seed_academic_261022;
"""
    dest = ROOT / 'dolibarr/seed-academic-sales.sql'
    dest.write_text(sql)
    print(f'{dest}: {len(sales)} compras, {len(lines)} lineas, 30 clientes; meses={COUNTS}')


if __name__ == '__main__':
    main()
