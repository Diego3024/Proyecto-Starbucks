-- Puntualidad realista en las sedes nuevas de Lima: ~6 % de pedidos entregados después de lo prometido.
START TRANSACTION;
INSERT INTO sbpe_carga (codigo,descripcion,aplicada_en,resumen) VALUES ('AJ20261114PUNTLIMA','Lima: tiempos de entrega variables en las sedes nuevas de Lima (~6 % tarde)',NOW(),NULL);
UPDATE sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture
SET v.entregada_en = DATE_ADD(v.registrada_en, INTERVAL (CASE
    WHEN RAND(v.fk_facture) < 0.06 THEN TIMESTAMPDIFF(MINUTE,v.registrada_en,v.prometida_en) + 2 + FLOOR(RAND(v.fk_facture+7)*14)
    ELSE GREATEST(1, TIMESTAMPDIFF(MINUTE,v.registrada_en,v.prometida_en) - FLOOR(RAND(v.fk_facture+13)*(TIMESTAMPDIFF(MINUTE,v.registrada_en,v.prometida_en))))
  END) MINUTE)
WHERE f.import_key='SBLIM2026V1';
UPDATE sbpe_carga SET resumen=(SELECT CONCAT('{"tarde_pct":',ROUND(100*AVG(v.entregada_en>v.prometida_en),1),'}') FROM sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture WHERE f.import_key='SBLIM2026V1') WHERE codigo='AJ20261114PUNTLIMA';
COMMIT;
