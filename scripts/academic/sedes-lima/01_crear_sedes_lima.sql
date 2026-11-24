-- Lima pasa de 1 a 7 sedes (14/11/2026).
-- La sede actual conserva toda su historia y pasa a llamarse Miraflores; se crean 6 sedes con almacén propio.
START TRANSACTION;
INSERT INTO sbpe_carga (codigo,descripcion,aplicada_en,resumen) VALUES ('AJ20261114SEDESLIMA','Lima en 7 sedes (Miraflores = sede existente + 6 sedes nuevas con almacén propio)',NOW(),NULL);
UPDATE sbpe_sede SET nombre='Sede simulada Lima Miraflores' WHERE id=1 AND codigo='DEMO-PE-LIM';
UPDATE llx_entrepot SET lieu='Lima - Miraflores', description='Sede ficticia para pruebas · Lima Miraflores' WHERE rowid=2 AND ref='DEMO-PE-LIM';
INSERT INTO llx_entrepot (ref,datec,entity,description,lieu,town,fk_pays,warehouse_usage,statut,import_key,fk_parent) VALUES
 ('DEMO-PE-LIM-SIS',NOW(),1,'Sede ficticia para pruebas · Lima San Isidro','Lima - San Isidro','Lima',181,1,1,'AJ20261114',0),
 ('DEMO-PE-LIM-SUR',NOW(),1,'Sede ficticia para pruebas · Lima Santiago de Surco','Lima - Santiago de Surco','Lima',181,1,1,'AJ20261114',0),
 ('DEMO-PE-LIM-CEN',NOW(),1,'Sede ficticia para pruebas · Lima Centro','Lima - Centro','Lima',181,1,1,'AJ20261114',0),
 ('DEMO-PE-LIM-SMI',NOW(),1,'Sede ficticia para pruebas · Lima San Miguel','Lima - San Miguel','Lima',181,1,1,'AJ20261114',0),
 ('DEMO-PE-LIM-MOL',NOW(),1,'Sede ficticia para pruebas · Lima La Molina','Lima - La Molina','Lima',181,1,1,'AJ20261114',0),
 ('DEMO-PE-LIM-OLI',NOW(),1,'Sede ficticia para pruebas · Lima Los Olivos','Lima - Los Olivos','Lima',181,1,1,'AJ20261114',0);
SET @base=(SELECT MAX(id) FROM sbpe_sede);
INSERT INTO sbpe_sede (id,codigo,nombre,pais,departamento,ciudad,zona,fk_entrepot,entity,es_demo)
 SELECT @base+ROW_NUMBER() OVER (ORDER BY e.rowid), e.ref, CONCAT('Sede simulada Lima ', SUBSTRING(e.lieu,8)), 'PE','Lima','Lima','Costa', e.rowid, 1, 1
 FROM llx_entrepot e WHERE e.import_key='AJ20261114' AND e.ref LIKE 'DEMO-PE-LIM-%';
UPDATE sbpe_carga SET resumen=(SELECT CONCAT('{"sedes_lima":',COUNT(*),'}') FROM sbpe_sede WHERE departamento='Lima') WHERE codigo='AJ20261114SEDESLIMA';
COMMIT;
