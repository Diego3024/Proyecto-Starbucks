#!/usr/bin/env python3
"""Generate the Peru demo migration without credentials; execution uses mariadb stdin.
Source fixed IDs are first loaded in isolated staging tables. Native IDs are remapped.
"""
import re, pathlib, json
ROOT=pathlib.Path(__file__).resolve().parents[2]
SOURCE=ROOT/'dolibarr/starbuckskpi/sql/original_descriptivos_peru.sql'
OUT=ROOT/'runtime/peru-adaptacion';OUT.mkdir(parents=True,exist_ok=True)
s=SOURCE.read_text()
native=sorted(set(re.findall(r'\bllx_\w+',s)))
custom=re.findall(r'CREATE TABLE (sbpe_\w+)',s)
views=dict(re.findall(r'CREATE SQL SECURITY INVOKER VIEW (sbpe_\w+) AS\s*(.*?);',s,re.S))
# The eight cohort SKUs are internal academic products, not web checkout items.
views['sbpe_v_stock']=views['sbpe_v_stock'].replace(' AND p.tosell=1','')
# Historical cutoff must not use a delivery observed only after that cutoff.
views['sbpe_v_venta']=views['sbpe_v_venta'].replace('SELECT v.*,', "SELECT v.fk_facture,v.fk_commande,v.sede_id,v.canal,v.registrada_en,v.prometida_en,CASE WHEN v.entregada_en<cfg.hasta THEN v.entregada_en ELSE NULL END entregada_en,v.comision_ht,v.empaque_ht,v.es_demo,")
ddl=re.findall(r'CREATE TABLE sbpe_.*?;',s,re.S)
data=s[s.index('INSERT INTO sbpe_config'):s.rindex('COMMIT;')]
def stage(x):
    return re.sub(r'(?<!@)\b(?:llx_|sbpe_)\w+',lambda m:'zzpe_'+m[0],x)
preamble="SET NAMES utf8mb4; SET time_zone='-05:00'; SET @sbpe_corte=DATE('2026-10-23');\n"
setup=preamble+'\n'.join('CREATE TABLE zzpe_'+t+' LIKE '+t+';' for t in native)+'\n'+ '\n'.join(stage(x) for x in ddl)+'\n'+ '\n'.join('CREATE SQL SECURITY INVOKER VIEW zzpe_'+k+' AS '+stage(v)+';' for k,v in views.items())
load=preamble+'START TRANSACTION;\n'+stage(data)+'\nCOMMIT;\n'
(OUT/'01_stage_schema.sql').write_text(setup)
(OUT/'02_stage_data.sql').write_text(load)
(OUT/'metadata.json').write_text(json.dumps(dict(native=native,custom=custom,views=views),indent=2,ensure_ascii=False))
(ROOT/'dolibarr/starbuckskpi/lib/peru-views.json').write_text(json.dumps(views,indent=2,ensure_ascii=False)+'\n')
print('Prepared',len(native),'native tables,',len(custom),'support tables and',len(views),'views')
