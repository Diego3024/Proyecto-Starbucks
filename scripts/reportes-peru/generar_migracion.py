#!/usr/bin/env python3
"""Build a single MariaDB script. Requires an existing Dolibarr 24 schema and backup.
It refuses repeated loads; it never updates or deletes existing business records.
"""
import re,json,pathlib
from adaptar import ROOT,OUT,SOURCE,native,custom,views,ddl,preamble
s=SOURCE.read_text()
# Every ID reference to an original native object is shifted by that table's own maximum.
refs={
'llx_categorie_product':{'fk_categorie':'llx_categorie','fk_product':'llx_product'},
'llx_commande_fournisseur':{'fk_soc':'llx_societe'},
'llx_commande_fournisseurdet':{'fk_commande':'llx_commande_fournisseur','fk_product':'llx_product'},
'llx_commande':{'fk_soc':'llx_societe','fk_warehouse':'llx_entrepot'},
'llx_commandedet':{'fk_commande':'llx_commande','fk_product':'llx_product'},
'llx_facture':{'fk_soc':'llx_societe'},
'llx_facturedet':{'fk_facture':'llx_facture','fk_product':'llx_product','fk_warehouse':'llx_entrepot'},
'llx_product_stock':{'fk_product':'llx_product','fk_entrepot':'llx_entrepot'},
'llx_product_lot':{'fk_product':'llx_product'},
'llx_product_batch':{'fk_product_stock':'llx_product_stock'},
'llx_stock_mouvement':{'fk_product':'llx_product','fk_entrepot':'llx_entrepot'},
'llx_ticket':{'fk_soc':'llx_societe'},
'sbpe_sede':{'fk_entrepot':'llx_entrepot'},
'sbpe_producto_categoria':{'fk_product':'llx_product','fk_categorie':'llx_categorie'},
'sbpe_sede_producto':{'fk_product':'llx_product'},
'sbpe_venta':{'fk_facture':'llx_facture','fk_commande':'llx_commande'},
'sbpe_oc_sede':{'fk_commande':'llx_commande_fournisseur'},
'sbpe_recepcion':{'fk_linea_oc':'llx_commande_fournisseurdet'},
'sbpe_lote_stock':{'fk_lote':'llx_product_lot'},
'sbpe_merma':{'fk_product':'llx_product'},'sbpe_quiebre':{'fk_product':'llx_product'},
'sbpe_ticket_sede':{'fk_ticket':'llx_ticket'},'sbpe_encuesta':{'fk_facture':'llx_facture'}}
columns={}
for t,c in re.findall(r'INSERT INTO ((?:llx_|sbpe_)\w+)\s*\((`[^)]+)\) VALUES',s):
    cols=re.findall(r'`([^`]+)`',c)
    if t in columns: assert columns[t]==cols,t
    columns[t]=cols
# Config is the only positional INSERT.
columns['sbpe_config']=['id','desde','hasta','corte','moneda','lote']
def offset(t): return '@off_'+t[4:]
def mapped(t,col):
    x='s.`'+col+'`'
    if col=='rowid':return x+'+'+offset(t)
    if col in refs.get(t,{}):return 'CASE WHEN '+x+'>0 THEN '+x+'+'+offset(refs[t][col])+' ELSE '+x+' END'
    if t=='llx_element_element' and col in ('fk_source','fk_target'):
        return x+'+'+offset('llx_commande' if col=='fk_source' else 'llx_facture')
    if t=='llx_stock_mouvement' and col=='fk_origin':
        return "CASE WHEN s.origintype='commande' THEN "+x+'+'+offset('llx_commande')+" WHEN s.origintype='order_supplier' THEN "+x+'+'+offset('llx_commande_fournisseur')+' ELSE '+x+' END'
    if t=='llx_product' and col=='tosell':return '0' # segregated cohort; real web catalog unaffected
    if t=='llx_categorie' and col=='label':return "CONCAT('DEMO Perú · ',"+x+')'
    return x
ordered=list(dict.fromkeys(re.findall(r'INSERT INTO ((?:llx_|sbpe_)\w+)',s)))
# Native parents must be inserted before custom FK children. Source parent order is already valid.
ordered=[t for t in ordered if t.startswith('llx_')]+[t for t in ordered if t.startswith('sbpe_')]
checks="""IF EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='sbpe_config') THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='La cohorte Perú ya existe; carga detenida para evitar duplicados'; END IF;
IF EXISTS(SELECT 1 FROM llx_facture WHERE import_key='SBPEDEMO261023') THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Existe una carga parcial previa; revisar antes de continuar'; END IF;
"""
statements=[]
for t in native:
    if 'rowid' in columns[t]: statements.append('SELECT COALESCE(MAX(rowid),0) INTO '+offset(t)+' FROM '+t+';')
for t in ordered:
    cols=columns[t]; statements.append('INSERT INTO '+t+' ('+','.join('`'+c+'`' for c in cols)+') SELECT '+','.join(mapped(t,c) for c in cols)+' FROM zzpe_'+t+' s;')
# Correct native movement conventions absent in the incoming fixture. Changes restricted to new cohort.
statements += ["UPDATE llx_stock_mouvement SET type_mouvement=CASE WHEN value<0 THEN 2 ELSE 0 END, fk_user_author=1 WHERE inventorycode='SBPEDEMO261023';",
"UPDATE llx_entrepot SET statut=1,fk_pays=(SELECT rowid FROM llx_c_country WHERE code='PE' LIMIT 1) WHERE import_key='SBPEDEMO261023';",
"UPDATE llx_societe SET fk_pays=(SELECT rowid FROM llx_c_country WHERE code='PE' LIMIT 1) WHERE import_key='SBPEDEMO261023';"]
# Inventorycode in source can differ; update by isolated new warehouses instead.
statements[-3]="UPDATE llx_stock_mouvement m JOIN sbpe_sede sd ON sd.fk_entrepot=m.fk_entrepot SET m.type_mouvement=CASE WHEN m.value<0 THEN 2 ELSE 0 END,m.fk_user_author=1;"
validation="""IF (SELECT COUNT(*) FROM sbpe_venta)<>2160 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cantidad de ventas inesperada'; END IF;
IF EXISTS(SELECT 1 FROM llx_product_stock p JOIN sbpe_sede sd ON sd.fk_entrepot=p.fk_entrepot LEFT JOIN (SELECT fk_product,fk_entrepot,SUM(value) total FROM llx_stock_mouvement GROUP BY fk_product,fk_entrepot) m ON m.fk_product=p.fk_product AND m.fk_entrepot=p.fk_entrepot WHERE ABS(p.reel-COALESCE(m.total,0))>0.0001) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Saldo de stock no coincide con movimientos'; END IF;
"""
final=preamble+'DELIMITER //\nCREATE PROCEDURE sbpe_aplicar_20261024()\nBEGIN\nDECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;\n'+checks+'\n'+'\n'.join(ddl)+'\n'+'\n'.join('CREATE SQL SECURITY INVOKER VIEW '+k+' AS '+v+';' for k,v in views.items())+'\nSTART TRANSACTION;\n'+'\n'.join(statements)+'\n'+validation+'COMMIT;\nEND//\nDELIMITER ;\nCALL sbpe_aplicar_20261024();\nDROP PROCEDURE sbpe_aplicar_20261024;\n'
(OUT/'03_apply.sql').write_text(final)
# Standalone script checks BEFORE creating any staging table, preventing duplicate reloads.
preflight='DELIMITER //\nCREATE PROCEDURE sbpe_preflight_20261024() BEGIN\n'+checks+'END//\nDELIMITER ;\nCALL sbpe_preflight_20261024();\nDROP PROCEDURE sbpe_preflight_20261024;\n'
cleanup='\n'.join('DROP VIEW zzpe_'+v+';' for v in reversed(views))+'\n'+'\n'.join('DROP TABLE zzpe_'+t+';' for t in reversed(custom))+'\n'+'\n'.join('DROP TABLE zzpe_'+t+';' for t in reversed(native))+'\n'
(OUT/'04_cleanup.sql').write_text(cleanup)
full='-- Adaptación para una base operativa Dolibarr 24. Respaldar antes. No usar --force.\n-- No envía correos, no invoca Mercado Pago y no registra cobros. Fecha de corte 2026-10-23.\n'+preflight+(OUT/'01_stage_schema.sql').read_text()+'\n'+(OUT/'02_stage_data.sql').read_text()+'\n'+final+'\n'+cleanup+'\nSELECT COUNT(*) ventas_demo FROM sbpe_venta;\n'
(ROOT/'dolibarr/starbuckskpi/sql/01_cargar_descriptivos_peru_adaptado.sql').write_text(full)
print('Migration generated; original preserved. Native IDs dynamically remapped.')
