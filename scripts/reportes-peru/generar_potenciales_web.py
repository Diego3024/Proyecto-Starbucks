#!/usr/bin/env python3
"""Genera la carga académica EXT2526P: clientes potenciales de la tienda web y local de atención.

Datos SINTÉTICOS. Requiere EXT2526 aplicada, sql/04_estructura_web_simulada.sql y dolibarr/demomercadopago/sql/locales_web.sql.
- Asigna un local (departamento, llx_demomp_local) a los pedidos web simulados ya existentes, según su cliente y la sede que atiende ese departamento.
- Registra en sbpe_web_registro a los clientes web existentes (fecha, origen, local, promociones).
- Crea prospectos web ficticios como «Prospecto» nativo de Dolibarr (llx_societe.client=2), en los 25 departamentos según su población,
  con su registro y, para parte de ellos, pedidos web que no llegaron a pagarse (abandonados, cancelados o con Yape rechazado).
No toca llx_demomercadopago_sale ni llx_demomp_web_cart (operación real) ni crea facturas, stock o cobros.
Escribe runtime/extension-2025-2026/06_potenciales_web.sql y 06_revertir_potenciales_web.sql.
"""
import datetime as dt, json, os, random, shlex, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'runtime' / 'extension-2025-2026'
LOTE, CODIGO = 'SBPEDEMO261023', 'EXT2526P'
R = random.Random(20261030)
D = dt.date
WEB_START, CUT = D(2025, 9, 1), D(2026, 10, 23)
CUT_END = dt.datetime(2026, 10, 23, 23, 59, 59)
PRECIOS = {55: 12, 56: 13, 57: 10, 58: 8, 59: 9, 60: 6, 61: 45, 62: 15}
# Población aproximada por departamento (millones, censo 2017) como peso de los prospectos; la web pesa algo más en Lima.
POBLACION = {'PE-LIM': 10.5, 'PE-PIU': 1.9, 'PE-LAL': 1.9, 'PE-ARE': 1.4, 'PE-CAJ': 1.4, 'PE-JUN': 1.3, 'PE-CUS': 1.2, 'PE-LAM': 1.2, 'PE-PUN': 1.2,
             'PE-ANC': 1.1, 'PE-CAL': 1.0, 'PE-LOR': .9, 'PE-ICA': .85, 'PE-SAM': .8, 'PE-HUC': .7, 'PE-AYA': .6, 'PE-UCA': .5, 'PE-APU': .4,
             'PE-AMA': .4, 'PE-HUV': .35, 'PE-TAC': .33, 'PE-PAS': .25, 'PE-TUM': .22, 'PE-MOQ': .17, 'PE-MDD': .14}
PROPIO = {1: 'PE-LIM', 2: 'PE-ARE', 3: 'PE-CUS', 4: 'PE-LAL', 5: 'PE-LAM', 6: 'PE-PIU'}   # departamento de cada sede
ORIGEN_COMPRA = {'Google': .26, 'Referido': .18, 'QR en tienda': .16, 'Instagram': .2, 'Facebook': .1, 'TikTok': .1}
ORIGEN_PROSPECTO = {'Instagram': .3, 'TikTok': .24, 'Facebook': .16, 'Google': .14, 'Referido': .06, 'QR en tienda': .1}


def q(sql):
    cmd = shlex.split(os.environ['SB_SQL_CMD']) if os.environ.get('SB_SQL_CMD') else [sys.executable, str(REPO / 'runtime' / 'db_task.py')]
    out = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True).stdout.strip().split('\n')
    return [dict(zip(out[0].split('\t'), l.split('\t'))) for l in out[1:]] if out and out[0] else []


def pick(w): k = list(w); return R.choices(k, [w[x] for x in k])[0]


def lit(x):
    if x is None: return 'NULL'
    if isinstance(x, (int,)): return str(x)
    if isinstance(x, float): return repr(round(x, 2))
    if isinstance(x, dt.datetime): return "'" + x.strftime('%Y-%m-%d %H:%M:%S') + "'"
    return "'" + str(x).replace("'", "''") + "'"


mx = {k: int(v) for k, v in q("""SELECT (SELECT MAX(rowid) FROM llx_societe) s,(SELECT COALESCE(MAX(id),0) FROM sbpe_web_pedido) p,
  (SELECT COUNT(*) FROM sbpe_carga WHERE codigo='EXT2526P') ya,(SELECT COUNT(*) FROM sbpe_carga WHERE codigo='EXT2526') base,
  (SELECT COUNT(*) FROM sbpe_web_registro) reg,(SELECT COUNT(*) FROM llx_demomp_local) locales""")[0].items()}
if mx['ya'] or mx['reg']: sys.exit('EXT2526P ya aplicada.')
if not mx['base'] or mx['locales'] < 25: sys.exit('Faltan EXT2526 o la tabla de locales.')
sede_de = {r['code']: int(r['sede_id']) for r in q("SELECT code, sede_id FROM llx_demomp_local WHERE entity=1")}
por_sede = {s: {c: POBLACION[c] for c, ss in sede_de.items() if ss == s} for s in set(sede_de.values())}
pedidos = q("SELECT id, sede_id, cliente_id, DATE_FORMAT(creado_en,'%Y-%m-%d %H:%i:%s') creado_en FROM sbpe_web_pedido WHERE es_demo=1 ORDER BY id")
web_cli = {r['rowid'] for r in q("SELECT rowid FROM llx_societe WHERE import_key='SBPEDEMO261023' AND code_client LIKE 'DEMO-W%'")}

# 1) local y registro de los clientes web existentes
clientes = {}
for p in pedidos:
    c = clientes.setdefault(p['cliente_id'], dict(sede=int(p['sede_id']), primero=p['creado_en']))
    c['primero'] = min(c['primero'], p['creado_en'])
regs, updates = [], {}
for cid, c in sorted(clientes.items(), key=lambda x: int(x[0])):
    if cid in web_cli:
        local = pick(por_sede[c['sede']]) if R.random() < .7 else PROPIO[c['sede']]
        origen, antes = pick(ORIGEN_COMPRA), R.uniform(0, 12)
    else:  # cliente de tienda que también compra por la web
        local, origen, antes = PROPIO[c['sede']], ('QR en tienda' if R.random() < .6 else pick(ORIGEN_COMPRA)), R.uniform(0, 3)
    primero = dt.datetime.strptime(c['primero'], '%Y-%m-%d %H:%M:%S')
    regs.append((int(cid), max(dt.datetime(2025, 8, 20, 9), primero - dt.timedelta(days=antes, minutes=R.randint(5, 600))), origen, local, 1 if R.random() < .7 else 0))
    updates.setdefault(local, []).append(cid)

# 2) prospectos: registrados que todavía no compran (algunos con pedidos sin pagar)
prospectos, nuevos, intentos = [], [], []
sid, pid = mx['s'], mx['p']
dias = (CUT - WEB_START).days
for i in range(1, 221):
    sid += 1
    local = pick(POBLACION)
    reg = dt.datetime.combine(WEB_START + dt.timedelta(days=int(dias * R.random() ** .7)), dt.time(R.randint(8, 22), R.randint(0, 59)))
    prospectos.append((sid, f'Prospecto web ficticio {i:03d}', f'DEMO-P{i:03d}'))
    regs.append((sid, reg, pick(ORIGEN_PROSPECTO), local, 1 if R.random() < .55 else 0))
    if R.random() < .5:
        t = reg
        for _ in range(R.choices([1, 2, 3], [.7, .25, .05])[0]):
            t = t + dt.timedelta(days=R.expovariate(1 / 6), minutes=R.randint(10, 600))
            if t > CUT_END - dt.timedelta(hours=1): break
            pid += 1
            lineas = [(pp, R.choice([1, 1, 2])) for pp in R.sample(list(PRECIOS), R.choice([1, 2, 2, 3]))]
            monto = round(sum(PRECIOS[pp] * (.95 if t.year == 2025 else 1) * n for pp, n in lineas) * 1.18, 2)
            r = R.random(); fin = t; n_int = 0
            if r < .4:
                estado = 'expired'; fin = t + dt.timedelta(minutes=30)
                if R.random() < .5: n_int = 1; intentos.append((pid, t + dt.timedelta(minutes=R.randint(2, 9)), 'expired', 'Checkout abandonado'))
            elif r < .7:
                estado = 'cancelled'; fin = t + dt.timedelta(minutes=R.randint(2, 25))
            else:
                estado = 'rejected'
                for _ in range(R.choice([1, 2, 3])):
                    fin = fin + dt.timedelta(minutes=R.randint(1, 5)); n_int += 1
                    intentos.append((pid, fin, 'rejected', R.choice(['Fondos insuficientes', 'Código Yape inválido', 'Rechazado por el emisor'])))
            nuevos.append((pid, f'WEB-SIM-{pid:06d}', 1, sede_de[local], local, sid, t, sum(n for _, n in lineas), monto, estado, n_int, None, None, fin, None, None, 0, None, None, 'not_required', 0, None, 1))

sql = ['-- EXT2526P · clientes potenciales y local de atención. Generado por scripts/reportes-peru/generar_potenciales_web.py',
       'SET NAMES utf8mb4;',
       f"SELECT IF((SELECT MAX(rowid) FROM llx_societe)={mx['s']} AND (SELECT COALESCE(MAX(id),0) FROM sbpe_web_pedido)={mx['p']} AND (SELECT COUNT(*) FROM sbpe_web_registro)=0 "
       f"AND (SELECT COUNT(*) FROM sbpe_carga WHERE codigo='{CODIGO}')=0,'verificacion_previa_ok',(SELECT 1 UNION SELECT 2)) AS verificacion;",
       'START TRANSACTION;']
for local, ids in sorted(updates.items()):
    sql.append(f"UPDATE sbpe_web_pedido SET local_code='{local}' WHERE es_demo=1 AND cliente_id IN ({','.join(ids)});")
sql.append('INSERT INTO llx_societe (rowid,nom,entity,client,code_client,import_key,fournisseur) VALUES\n' + ',\n'.join(f"({a},{lit(b)},1,2,{lit(c)},'{LOTE}',0)" for a, b, c in prospectos) + ';')
sql.append('INSERT INTO sbpe_web_registro (cliente_id,registrado_en,origen,local_code,acepta_promos,es_demo) VALUES\n' + ',\n'.join('(' + ','.join(lit(x) for x in r) + ',1)' for r in regs) + ';')
cols = 'id,ref,entity,sede_id,local_code,cliente_id,creado_en,unidades,monto_ttc,estado,intentos,aprobado_en,sincronizado_en,cerrado_en,fk_commande,fk_facture,stock_descontado,comprobante,comprobante_en,correo_estado,correo_intentos,correo_enviado_en,es_demo'
sql.append(f'INSERT INTO sbpe_web_pedido ({cols}) VALUES\n' + ',\n'.join('(' + ','.join(lit(x) for x in r) + ')' for r in nuevos) + ';')
if intentos: sql.append('INSERT INTO sbpe_web_intento (fk_pedido,intentado_en,resultado,detalle) VALUES\n' + ',\n'.join('(' + ','.join(lit(x) for x in r) + ')' for r in intentos) + ';')
resumen = dict(registros=len(regs), clientes_web_registrados=len(clientes), prospectos=len(prospectos), pedidos_sin_pago=len(nuevos), intentos=len(intentos),
               locales_usados=len({r[3] for r in regs}))
sql += [f"INSERT INTO sbpe_carga (codigo,descripcion,aplicada_en,resumen) VALUES ('{CODIGO}','Clientes potenciales web (prospectos y registros) y local de atención',NOW(),{lit(json.dumps(resumen, ensure_ascii=False))});", 'COMMIT;']
OUT.mkdir(parents=True, exist_ok=True)
(OUT / '06_potenciales_web.sql').write_text('\n'.join(sql) + '\n', encoding='utf-8')
(OUT / '06_revertir_potenciales_web.sql').write_text('\n'.join([
    '-- Revierte EXT2526P.', 'START TRANSACTION;',
    f"DELETE i FROM sbpe_web_intento i WHERE i.fk_pedido > {mx['p']};", f"DELETE FROM sbpe_web_pedido WHERE id > {mx['p']};",
    "UPDATE sbpe_web_pedido SET local_code=NULL WHERE es_demo=1;", 'DELETE FROM sbpe_web_registro WHERE es_demo=1;',
    f"DELETE FROM llx_societe WHERE rowid > {mx['s']} AND import_key='{LOTE}' AND client=2 AND code_client LIKE 'DEMO-P%';",
    f"DELETE FROM sbpe_carga WHERE codigo='{CODIGO}';", 'COMMIT;']) + '\n', encoding='utf-8')
print(json.dumps(resumen, ensure_ascii=False))
