"""Datos auxiliares de las 6 sedes nuevas de Lima, tras cargar SBLIM2026V1.

Usa los de Lima existente (Miraflores, sede 1) como base y los adapta a cada sede:
- sbpe_capacidad_hora: misma grilla horaria; personas y capacidad escaladas por el tamaño de la sede (ventas / Miraflores).
- sbpe_monitoreo: mismos servicios y ventanas; las caídas no programadas se conservan con probabilidad 0,6 y se desplazan
  unos minutos, para que cada sede tenga su propio historial (sin solapes por servicio).
- sbpe_encuesta: 2 % de las ventas de cada sede con la distribución de notas de Miraflores.
- sbpe_sede_producto: mínimo = 2 días de venta promedio de septiembre 2026 en el almacén (al menos 4).
- sbpe_recepcion: recepciones nativas de las OC del lote (misma línea, fecha y cantidad).
- sbpe_quiebre y sbpe_merma: derivados de los movimientos de los almacenes nuevos (como AJ20261031QUIEBRES).
Escribe 09_auxiliares_lima.sql; no modifica stock ni documentos."""
import datetime as dt, json, random, subprocess, sys
from collections import defaultdict
# Uso: python3 03_generar_auxiliares_lima.py <base> <salida.sql>  (con un usuario de MariaDB que pueda leer la base, p. ej. sudo).
DB = sys.argv[1]; OUT = sys.argv[2]
def q(sql):
    out = subprocess.run(['mariadb', DB, '--batch', '--raw', '-N'], input=sql, text=True, capture_output=True, check=True).stdout
    return [l.split('\t') for l in out.splitlines() if l]
r = random.Random(20261114)
assert q("SELECT COUNT(*) FROM sb_academic_load WHERE code='SBLIM2026V1' AND status='complete'")[0][0] == '1', 'Falta la carga SBLIM2026V1'
assert q("SELECT COUNT(*) FROM sbpe_carga WHERE codigo='AJ20261114AUXLIMA'")[0][0] == '0', 'Ya aplicado'
sedes = {int(i): int(w) for i, w in q("SELECT id,fk_entrepot FROM sbpe_sede WHERE codigo LIKE 'DEMO-PE-LIM-%'")}
ventas = {int(s): int(n) for s, n in q("SELECT sede_id,COUNT(*) FROM sbpe_venta WHERE sede_id IN (1," + ','.join(map(str, sedes)) + ") GROUP BY 1")}
peso = {s: ventas[s] / ventas[1] for s in sedes}
sql = [f'-- Auxiliares de las sedes nuevas de Lima ({dt.date.today()}). Base: Miraflores (sede 1).', 'START TRANSACTION;']
lit = lambda v: 'NULL' if v is None else "'" + str(v) + "'"
# Capacidad por hora
cap = q("SELECT inicio,fin,personas_presentes,capacidad_pedidos FROM sbpe_capacidad_hora WHERE sede_id=1 ORDER BY inicio")
for s, w in peso.items():
    rows = []
    for ini, fin, per, capac in cap:
        f = w * r.uniform(.92, 1.08); pp = max(1, round(int(per) * f)) if int(per) else 0
        rows.append(f"({s},'{ini}','{fin}',{pp},{max(0, round(int(capac) * f))})")
    for k in range(0, len(rows), 2000):
        sql.append('INSERT INTO sbpe_capacidad_hora (sede_id,inicio,fin,personas_presentes,capacidad_pedidos) VALUES ' + ','.join(rows[k:k + 2000]) + ';')
# Monitoreo
mon = q("SELECT servicio,inicio,fin,disponible,programado FROM sbpe_monitoreo WHERE sede_id=1 ORDER BY servicio,inicio")
for s in sedes:
    rows = []; ultimo_fin = {}
    for srv, ini, fin, disp, prog in mon:
        a = dt.datetime.fromisoformat(ini); b = dt.datetime.fromisoformat(fin)
        if disp == '0' and prog == '0':
            if r.random() > .6: continue
            d = dt.timedelta(minutes=r.randint(-40, 40)); a, b = a + d, b + d
        if srv in ultimo_fin and a < ultimo_fin[srv]: continue
        ultimo_fin[srv] = b
        rows.append(f"({s},'{srv}','{a:%Y-%m-%d %H:%M:%S}','{b:%Y-%m-%d %H:%M:%S}',{disp},{prog})")
    for k in range(0, len(rows), 2000):
        sql.append('INSERT INTO sbpe_monitoreo (sede_id,servicio,inicio,fin,disponible,programado) VALUES ' + ','.join(rows[k:k + 2000]) + ';')
# Encuestas
notas = [int(n) for (n,) in q("SELECT e.nota FROM sbpe_encuesta e JOIN sbpe_venta v ON v.fk_facture=e.fk_facture WHERE v.sede_id=1")]
assert notas
facturas = q("SELECT v.fk_facture,DATE_FORMAT(v.registrada_en,'%Y-%m-%d %H:%i:%s') FROM sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture WHERE f.import_key='SBLIM2026V1'")
rows = []
for fid, at in facturas:
    if r.random() < .02:
        t = dt.datetime.fromisoformat(at) + dt.timedelta(minutes=r.randint(20, 1440))
        if t > dt.datetime(2026, 10, 23, 23, 59): continue
        rows.append(f"({fid},'{t:%Y-%m-%d %H:%M:%S}',{r.choice(notas)})")
for k in range(0, len(rows), 2000):
    sql.append('INSERT INTO sbpe_encuesta (fk_facture,respondida_en,nota) VALUES ' + ','.join(rows[k:k + 2000]) + ';')
n_enc = len(rows)
# Mínimos por sede
ws = ','.join(map(str, sedes.values()))
sql.append(f"""INSERT IGNORE INTO sbpe_sede_producto (sede_id,fk_product,minimo)
  SELECT s.id,p.rowid,GREATEST(4,CEIL(COALESCE((SELECT -SUM(m.value) FROM llx_stock_mouvement m WHERE m.fk_product=p.rowid AND m.fk_entrepot=s.fk_entrepot AND m.type_mouvement=2
     AND m.datem>='2026-09-01' AND m.datem<'2026-10-01'),0)/30*2))
  FROM llx_product p JOIN sbpe_sede s ON s.fk_entrepot IN ({ws}) WHERE p.entity=1 AND p.tosell=1 AND p.fk_product_type=0 AND p.ref<>'PRUEBA-YAPE-1SOL' AND p.ref NOT LIKE 'DEMO-%';""")
# Recepciones de OC
sql.append("""INSERT INTO sbpe_recepcion (fk_linea_oc,recibida_en,cantidad)
  SELECT r.fk_elementdet,r.datec,r.qty FROM llx_receptiondet_batch r JOIN llx_commande_fournisseurdet d ON d.rowid=r.fk_elementdet
  JOIN llx_commande_fournisseur o ON o.rowid=d.fk_commande WHERE r.element_type='supplier_order' AND r.qty>0 AND o.import_key='SBLIM2026V1'
  AND NOT EXISTS (SELECT 1 FROM sbpe_recepcion x WHERE x.fk_linea_oc=r.fk_elementdet);""")
# Quiebres y merma de los almacenes nuevos
CORTE = dt.datetime(2026, 10, 23, 23, 59, 59)
def horas(a, b):
    t = 0.0; d = a.date()
    while dt.datetime.combine(d, dt.time()) < b:
        o = max(a, dt.datetime.combine(d, dt.time(7))); cl = min(b, dt.datetime.combine(d, dt.time(22)))
        if cl > o: t += (cl - o).total_seconds() / 3600
        d += dt.timedelta(days=1)
    return t
sede_de = {w: s for s, w in sedes.items()}
bal = defaultdict(float); started = set(); cero = {}; quiebres = []
for w, p, at, v in q(f"SELECT fk_entrepot,fk_product,DATE_FORMAT(datem,'%Y-%m-%d %H:%i:%s'),value FROM llx_stock_mouvement WHERE fk_entrepot IN ({ws}) ORDER BY fk_entrepot,fk_product,datem,rowid"):
    k = (int(w), int(p)); at = dt.datetime.fromisoformat(at); v = float(v); antes = bal[k]; bal[k] += v
    if at > CORTE: continue
    if v > 0: started.add(k)
    if k in started and antes > 0 and bal[k] <= 0: cero[k] = at
    elif k in cero and bal[k] > 0:
        a = cero.pop(k)
        if horas(a, at) >= .5: quiebres.append((sede_de[k[0]], k[1], a, at))
for k, a in cero.items():
    if horas(a, CORTE) >= .5: quiebres.append((sede_de[k[0]], k[1], a, None))
for s, p, a, b in quiebres:
    sql.append(f"INSERT INTO sbpe_quiebre (sede_id,fk_product,canal,inicio,fin) VALUES ({s},{p},'TODOS','{a}',{lit(b)});")
alimentos = {int(p) for (p,) in q("SELECT fk_product FROM sbpe_producto_categoria WHERE fk_categorie=8")}
merma = q(f"""SELECT s.id,m.fk_product,DATE_FORMAT(m.datem,'%Y-%m-%d %H:%i:%s'),-m.value,m.price FROM llx_stock_mouvement m JOIN sbpe_sede s ON s.fk_entrepot=m.fk_entrepot
  WHERE m.fk_entrepot IN ({ws}) AND m.origintype='inventory' AND m.value<0 AND m.label='SBLIM2026V1 · Ajuste por conteo' AND m.datem<='2026-10-23 23:59:59'""")
for s, p, at, qty, price in merma:
    motivo = 'Vencimiento (conteo)' if int(p) in alimentos else 'Diferencia de inventario (conteo)'
    sql.append(f"INSERT INTO sbpe_merma (sede_id,fk_product,fecha,cantidad,costo_unitario_ht,motivo) VALUES ({s},{p},'{at}',{qty},{price},'{motivo}');")
res = {'sedes': len(sedes), 'capacidad_horas': len(cap) * len(sedes), 'encuestas': n_enc, 'quiebres': len(quiebres), 'mermas': len(merma),
       'peso_vs_miraflores': {str(s): round(w, 2) for s, w in peso.items()}}
sql.append(f"INSERT INTO sbpe_carga (codigo,descripcion,aplicada_en,resumen) VALUES ('AJ20261114AUXLIMA','Lima: capacidad, monitoreo, encuestas, mínimos, recepciones, quiebres y merma de las sedes nuevas de Lima',NOW(),'{json.dumps(res)}');")
sql.append('COMMIT;')
open(OUT, 'w', encoding='utf-8').write('\n'.join(sql) + '\n')
print(res)
