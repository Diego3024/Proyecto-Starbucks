#!/usr/bin/env python3
"""Genera la extensión académica 2025–2026 de la cohorte Perú (código de carga EXT2526).

Datos SINTÉTICOS para los reportes; no son operaciones de Starbucks Perú. No crea cobros ni pagos:
las facturas quedan sin pago (paye=0), como en la cohorte, y el canal web vive en tablas sbpe_web_*.

- Ventas de tienda/recojo/delivery del 01/01/2025 al 25/06/2026 (antes de la cohorte existente),
  con tendencia, estacionalidad, feriados, día de semana, horas, clientes que abandonan y precios 2025.
- Inventario simulado por sede: compras semanales a 3 proveedores con distinta confiabilidad (OTIF),
  quiebres cuando el stock llega a cero, mermas, y ajustes finales para NO cambiar llx_product_stock.
- Canal WEB (01/09/2025 → 23/10/2026): pedidos, intentos de pago, sincronización, comprobantes, correos
  e incidencias; los pagados sincronizados generan su pedido/factura/movimiento nativo (canal WEB).
- Capacidad, monitoreo, reclamos y compras auxiliares hasta el 23/09/2026 (la cohorte cubre desde el 24/09),
  para no alterar los registros auxiliares del período predeterminado.

Usa la marca de lote de la cohorte (import_key SBPEDEMO261023) para que las vistas sbpe_* y los reportes
la incluyan, pero con referencias propias DEMOX-*, inventorycode SBPEDEMO261023-EXT y un registro en sbpe_carga.
Lee los IDs máximos actuales (solo lectura) y escribe en runtime/extension-2025-2026/:
  05_extension_2025_2026.sql (con verificación previa y transacción) y 05_revertir_extension.sql.
Orden en una instalación con la cohorte ya cargada: respaldo → sql/04_estructura_web_simulada.sql → este script →
  mariadb dolibarr < runtime/extension-2025-2026/05_extension_2025_2026.sql (se detiene si ya existe o si la base cambió).
"""
import datetime as dt, json, math, os, random, shlex, subprocess, sys
from collections import defaultdict
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'runtime' / 'extension-2025-2026'
LOTE, CODIGO, INV, MOD = 'SBPEDEMO261023', 'EXT2526', 'SBPEDEMO261023-EXT', 'zzpe_sbpe_demo_ext'
NOTA = 'SIMULACIÓN ACADÉMICA SIN COBRO'
R = random.Random(20261029)
D = dt.date
START, EXT_END = D(2025, 1, 1), D(2026, 6, 25)          # ventas de tienda nuevas (antes de la cohorte)
WEB_START, CUT = D(2025, 9, 1), D(2026, 10, 23)          # canal web y corte de la cohorte
AUX_END = D(2026, 9, 23)                                  # auxiliares nuevos hasta aquí (la cohorte cubre 24/09–23/10)
CUT_END = dt.datetime(2026, 10, 23, 23, 59, 59)
IGV = 0.18

# producto: (precio 2026, costo 2026, categoría, peso base)
PROD = {55: (12, 4.0, 'B', .17), 56: (13, 4.5, 'B', .15), 57: (10, 3.0, 'B', .16), 58: (8, 3.0, 'A', .13),
        59: (9, 3.5, 'A', .11), 60: (6, 2.0, 'A', .12), 61: (45, 22.0, 'M', .06), 62: (15, 5.0, 'M', .10)}
PROVEEDOR = {'B': 1071, 'A': 1072, 'M': 1073}              # Proveedor ficticio 1, 2, 3
CONFIABLE = {1071: .72, 1072: .86, 1073: .60}             # probabilidad de entrega completa y a tiempo
SEDES = {1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7}               # sede -> almacén
CODIGO_SEDE = {1: 'DEMO-PE-LIM', 2: 'DEMO-PE-ARE', 3: 'DEMO-PE-CUS', 4: 'DEMO-PE-TRU', 5: 'DEMO-PE-CHI', 6: 'DEMO-PE-PIU'}
TAMANO = {1: 1.12, 2: .98, 3: 1.04, 4: .95, 5: .97, 6: .94}
TEMPORADA = {1: 1.05, 2: 1.0, 3: .9, 4: .92, 5: .97, 6: 1.0, 7: 1.13, 8: 1.03, 9: .97, 10: 1.0, 11: 1.04, 12: 1.22}
SEMANA = [.88, .92, .95, 1.0, 1.1, 1.18, 1.05]
FERIADO = {(1, 1): .5, (7, 28): 1.3, (7, 29): 1.3, (12, 24): 1.4, (12, 25): .6, (12, 31): .8}
HORAS = {7: 3, 8: 9, 9: 8, 10: 6, 11: 5, 12: 7, 13: 9, 14: 7, 15: 6, 16: 7, 17: 9, 18: 9, 19: 7, 20: 5, 21: 3}
HORAS_WEB = {8: 3, 9: 4, 10: 4, 11: 5, 12: 7, 13: 7, 14: 5, 15: 5, 16: 6, 17: 7, 18: 9, 19: 9, 20: 8, 21: 6, 22: 3}
CAUSAS = ['DEMORA', 'PRODUCTO', 'ATENCION']


def q(sql):  # solo lectura. En otra VM: SB_SQL_CMD="mariadb -u USUARIO -p dolibarr --batch --raw" python3 ...
    cmd = shlex.split(os.environ['SB_SQL_CMD']) if os.environ.get('SB_SQL_CMD') else [sys.executable, str(REPO / 'runtime' / 'db_task.py')]
    out = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True).stdout
    lines = out.strip().split('\n')
    return [dict(zip(lines[0].split('\t'), l.split('\t'))) for l in lines[1:]] if lines and lines[0] else []


def pick(weights):
    keys = list(weights); return R.choices(keys, [weights[k] for k in keys])[0]


def frac(d, a, b): return max(0.0, min(1.0, (d - a).days / max(1, (b - a).days)))


def precio(p, d):  # precios 2025 ≈ 5 % menores; costos ≈ 4 % menores
    base, costo = PROD[p][0], PROD[p][1]
    return (round(base * .95, 1), round(costo * .96, 2)) if d.year == 2025 else (float(base), costo)


def at(d, h, m=0, s=0): return dt.datetime(d.year, d.month, d.day, h, m, s)


def days(a, b):
    d = a
    while d <= b:
        yield d; d += dt.timedelta(days=1)


def canasta(d, sede, web=False):
    # Canasta equivalente a la de la cohorte (≈ 2 productos × 1,5 unidades, mezcla casi uniforme; ticket ≈ S/ 44 en 2026)
    # para que no aparezca un salto artificial al empalmar con ella el 26/06/2026.
    w = {p: .125 + (PROD[p][3] - .125) * .35 for p in PROD}
    for p in (61, 62):
        w[p] *= 1.7 if d.month == 12 else (1.25 if d.month == 7 else 1.0)
        if sede == 3 and d.month in (6, 7, 8): w[p] *= 1.3
    n = R.choices([1, 2, 3], [.2, .6, .2])[0]
    prods = []
    while len(prods) < n:
        p = pick(w)
        if p not in prods: prods.append(p)
    lines = []
    for p in prods:
        qty = R.choices([1, 2, 3], [.55, .4, .05])[0]
        pv, co = precio(p, d)
        promo = (.15 if web else .08) * (1.6 if d.month in (3, 4) else 1)
        rem = 10 if R.random() < promo else 0
        ht = round(qty * pv * (1 - rem / 100), 2)
        lines.append(dict(p=p, qty=qty, pu=pv, rem=rem, ht=ht, tva=round(ht * IGV, 2), costo=co))
    return lines


# ---------------------------------------------------------------- estado actual (solo lectura)
mx = q("""SELECT (SELECT MAX(rowid) FROM llx_facture) f,(SELECT MAX(rowid) FROM llx_commande) c,(SELECT MAX(rowid) FROM llx_societe) s,
 (SELECT MAX(rowid) FROM llx_ticket) t,(SELECT MAX(rowid) FROM llx_commande_fournisseur) oc,(SELECT MAX(rowid) FROM llx_commande_fournisseurdet) ocd,
 (SELECT COALESCE(MAX(id),0) FROM sbpe_quiebre) qb,(SELECT COALESCE(MAX(id),0) FROM sbpe_merma) mm,(SELECT COALESCE(MAX(id),0) FROM sbpe_monitoreo) mon,
 (SELECT COALESCE(MAX(id),0) FROM sbpe_encuesta) enc,(SELECT COALESCE(MAX(id),0) FROM sbpe_recepcion) rec,
 (SELECT COUNT(*) FROM llx_facture WHERE ref LIKE 'DEMOX-%') demox""")[0]
mx = {k: int(v) for k, v in mx.items()}
if mx['demox']: sys.exit('Ya existen documentos DEMOX-*: la extensión parece aplicada.')
pref = {int(r['cliente_id']): int(r['sede_id']) for r in q(
    "SELECT cliente_id,sede_id FROM (SELECT f.fk_soc cliente_id,v.sede_id,ROW_NUMBER() OVER (PARTITION BY f.fk_soc ORDER BY COUNT(*) DESC,v.sede_id) n "
    "FROM sbpe_venta v JOIN llx_facture f ON f.rowid=v.fk_facture GROUP BY f.fk_soc,v.sede_id) x WHERE n=1")}

# ---------------------------------------------------------------- clientes
ids = iter(range(mx['s'] + 1, mx['s'] + 1000))
originales = sorted(pref)
ocasionales, web_cli, societes = [], [], []
for i in range(60):   # clientes de tienda que dejan de comprar antes de la cohorte
    a = START + dt.timedelta(days=R.randint(0, 420)); b = min(EXT_END - dt.timedelta(days=R.randint(10, 60)), a + dt.timedelta(days=R.randint(90, 300)))
    cid = next(ids); ocasionales.append(dict(id=cid, desde=a, hasta=b, sede=R.choice(list(SEDES))))
    societes.append((cid, f'Cliente ficticio {121 + i:03d}', f'DEMO-C{121 + i:03d}'))
for i in range(150):  # clientes registrados en la tienda web; 25 % abandona antes del corte
    a = WEB_START + dt.timedelta(days=R.randint(0, (D(2026, 9, 30) - WEB_START).days))
    b = CUT if R.random() > .25 else min(CUT - dt.timedelta(days=R.randint(35, 120)), a + dt.timedelta(days=R.randint(45, 260)))
    if b <= a: b = CUT
    cid = next(ids); web_cli.append(dict(id=cid, desde=a, hasta=b, sede=pick(TAMANO)))
    societes.append((cid, f'Cliente web ficticio {i + 1:03d}', f'DEMO-W{i + 1:03d}'))

# ---------------------------------------------------------------- ventas de tienda (2025-01-01 → 2026-06-25)
ventas = []  # cada una: dict con registrada, sede, canal, cliente, lineas, prometida, entregada, web(pedido|None)
for d in days(START, EXT_END):
    tr = .80 + .20 * frac(d, START, EXT_END)
    for s in SEDES:
        lam = 3.0 * TAMANO[s] * tr * TEMPORADA[d.month] * SEMANA[d.weekday()] * FERIADO.get((d.month, d.day), 1)
        if s == 3 and d.month in (6, 7, 8): lam *= 1.15
        n = sum(1 for _ in range(60) if R.random() < lam / 60)
        act = [c for c in ocasionales if c['desde'] <= d <= c['hasta']]
        for _ in range(n):
            h = pick(HORAS); t = at(d, h, R.randint(0, 59))
            if act and R.random() < .18: cli = R.choice([c for c in act if c['sede'] == s] or act)['id']
            else:
                same = [c for c in originales if pref[c] == s]
                cli = R.choice(same if (same and R.random() < .8) else originales)
            canal = pick({'TIENDA': .5, 'RECOJO': .22, 'DELIVERY': .28})
            p_ok = .84 - .26 * frac(d, START, EXT_END) - (.05 if h in (8, 13, 18) else 0) - (.04 if canal == 'DELIVERY' else 0) \
                - (.03 if s == 1 else 0) - (.06 if d.month == 12 else (.04 if d.month == 7 else 0))
            ok = R.random() < p_ok
            ventas.append(dict(t=t, sede=s, canal=canal, cli=cli, lineas=canasta(d, s), prom=t + dt.timedelta(minutes=10),
                               ent=t + dt.timedelta(minutes=R.randint(6, 10) if ok else R.randint(11, 18)), web=None))

# ---------------------------------------------------------------- pedidos web (2025-09-01 → 2026-10-23)
pedidos = []
def eventos(c, media):
    t = at(c['desde'], 8) + dt.timedelta(days=R.expovariate(1 / media))
    while t.date() <= c['hasta']:
        yield t.date(); t += dt.timedelta(days=max(1.0, R.gammavariate(3, media / 3)))
for c in web_cli:
    for d in eventos(c, 24): pedidos.append((d, c['id'], c['sede']))
for cid in originales:
    for d in eventos(dict(desde=WEB_START, hasta=CUT), 120): pedidos.append((d, cid, pref[cid]))
pedidos.sort()
web, intentos, incid = [], [], []
for i, (d, cli, s) in enumerate(pedidos, 1):
    h = pick(HORAS_WEB); creado = at(d, h, R.randint(0, 59), R.randint(0, 59))
    lineas = canasta(d, s, web=True); ttc = round(sum(l['ht'] + l['tva'] for l in lineas), 2)
    p = dict(id=i, ref=f'WEB-SIM-{i:06d}', sede=s, cli=cli, creado=creado, unidades=sum(l['qty'] for l in lineas), ttc=ttc, lineas=lineas,
             estado=None, intentos=0, aprobado=None, sinc=None, cerrado=None, comp=None, comp_en=None, correo='pending', correo_int=0, correo_en=None, venta=None)
    r = R.random(); t = creado
    if r < .08:   # cancelado por el cliente antes de pagar
        p['estado'], p['cerrado'] = 'cancelled', creado + dt.timedelta(minutes=R.randint(2, 25))
    elif r < .12:  # reserva expirada (30 min)
        if R.random() < .5:
            t += dt.timedelta(minutes=R.randint(2, 10)); intentos.append((i, t, 'expired', 'Checkout abandonado')); p['intentos'] = 1
        p['estado'], p['cerrado'] = 'expired', creado + dt.timedelta(minutes=30)
    elif r < .17:  # todos los intentos rechazados
        for _ in range(R.choice([1, 1, 2, 3])):
            t += dt.timedelta(minutes=R.randint(1, 5)); intentos.append((i, t, 'rejected', R.choice(['Fondos insuficientes', 'Código Yape inválido', 'Rechazado por el emisor']))); p['intentos'] += 1
        p['estado'], p['cerrado'] = 'rejected', t
    else:          # pagado
        while R.random() < .12 and p['intentos'] < 2:
            t += dt.timedelta(minutes=R.randint(1, 4)); intentos.append((i, t, 'rejected', R.choice(['Código Yape inválido', 'Fondos insuficientes']))); p['intentos'] += 1
        t += dt.timedelta(minutes=R.randint(1, 4), seconds=R.randint(0, 59)); intentos.append((i, t, 'approved', None)); p['intentos'] += 1
        p['aprobado'] = t
        reciente = d >= D(2026, 10, 15)  # semana de inestabilidad al final: deja casos abiertos al corte
        falla = .12 if (d.year, d.month) == (2026, 2) else (.10 if reciente else .025)
        if R.random() < falla:  # pago aprobado, pero la sincronización local falló y se reintentó después
            sinc = t + dt.timedelta(hours=min(240, R.lognormvariate(3.2 if reciente else 1.2, 1.1)))
            incid.append(dict(ped=i, sede=s, tipo='SYNC_FALLIDA', ab=t + dt.timedelta(minutes=1), ce=sinc, det='Pago aprobado; falló la creación de pedido/factura en Dolibarr'))
        else:
            sinc = t + dt.timedelta(seconds=R.randint(3, 40))
        p['sinc'] = sinc
        if R.random() < .04:
            ce = t + dt.timedelta(minutes=R.randint(5, 300))
            incid.append(dict(ped=i, sede=s, tipo='WEBHOOK_REINTENTO', ab=t + dt.timedelta(seconds=10), ce=ce, det='Aviso de pago reprocesado tras un error temporal'))
    if creado > CUT_END - dt.timedelta(hours=3) and R.random() < .5:  # pedidos recién creados, aún sin pagar al corte
        intentos[:] = [x for x in intentos if x[0] != i]
        p.update(estado='pending', intentos=0, aprobado=None, sinc=None, cerrado=None)
        incid[:] = [x for x in incid if x['ped'] != i]
    # reconstrucción al corte: lo que ocurre después del corte no se registra
    if p['aprobado'] and p['aprobado'] > CUT_END: p.update(estado='pending', aprobado=None, sinc=None)
    if p['cerrado'] and p['cerrado'] > CUT_END: p.update(estado='pending', cerrado=None)
    if p['estado'] is None:
        p['estado'] = 'pending' if not p['aprobado'] else ('paid' if p['sinc'] <= CUT_END else 'sync_failed')
        if p['estado'] == 'sync_failed': p['sinc'] = None
    intentos[:] = [x for x in intentos if x[1] <= CUT_END]
    if p['estado'] == 'paid':
        sinc = p['sinc']; p['comp'] = f'SIM-{p["ref"]}.pdf'
        if R.random() < (.08 if d >= D(2026, 10, 15) else .03):
            ce = sinc + dt.timedelta(hours=R.uniform(2, 48) if d < D(2026, 10, 15) else R.uniform(24, 240))
            incid.append(dict(ped=i, sede=s, tipo='COMPROBANTE_FALTANTE', ab=sinc + dt.timedelta(minutes=1), ce=ce, det='No se generó el PDF del comprobante interno'))
            p['comp_en'] = ce if ce <= CUT_END else None
            if p['comp_en'] is None: p['comp'] = None
        else:
            p['comp_en'] = sinc + dt.timedelta(seconds=5)
        if p['comp_en']:
            smtp = D(2026, 3, 10) <= d <= D(2026, 3, 24)
            if R.random() < (.45 if smtp else (.12 if d >= D(2026, 10, 15) else .04)):
                ab = p['comp_en'] + dt.timedelta(seconds=30); p['correo'], p['correo_int'] = 'failed', 1
                det = 'El servidor SMTP rechazó la autenticación' if smtp else 'Buzón del destinatario no disponible'
                if R.random() < .95:
                    env = ab + dt.timedelta(hours=R.uniform(24, 300) if smtp else (R.uniform(12, 200) if d >= D(2026, 10, 15) else R.uniform(1, 72)))
                    if env <= CUT_END: p.update(correo='sent', correo_int=R.randint(2, 4), correo_en=env)
                    incid.append(dict(ped=i, sede=s, tipo='CORREO_FALLIDO', ab=ab, ce=env, det=det))
                else:
                    incid.append(dict(ped=i, sede=s, tipo='CORREO_FALLIDO', ab=ab, ce=ab + dt.timedelta(days=R.uniform(2, 5)), det=det + '; comprobante entregado en tienda'))
            else:
                p.update(correo='sent', correo_int=1, correo_en=p['comp_en'] + dt.timedelta(seconds=R.randint(5, 90)))
        ok = R.random() < .78
        ent = max(p['aprobado'] + dt.timedelta(minutes=R.randint(12, 20) if ok else R.randint(21, 35)), sinc + dt.timedelta(minutes=8))
        p['venta'] = dict(t=p['aprobado'], sede=s, canal='WEB', cli=cli, lineas=lineas, prom=p['aprobado'] + dt.timedelta(minutes=20), ent=ent, web=p, sinc=sinc)
        ventas.append(p['venta'])
    web.append(p)
for x in incid:
    if x['ce'] and x['ce'] > CUT_END: x['ce'] = None
incid = [x for x in incid if x['ab'] <= CUT_END]

# ---------------------------------------------------------------- inventario, compras, mermas y quiebres
ventas.sort(key=lambda v: v.get('sinc') or v['t'])
stock = {(s, p): 30 for s in SEDES for p in PROD}       # saldo inicial histórico al 31/12/2024
movs, ocs, quiebres, mermas = [], [], [], []
for (s, p), qn in stock.items(): movs.append((at(D(2024, 12, 31), 7), p, SEDES[s], qn, precio(p, START)[1], 0, 'Saldo inicial simulado (histórico 2025)', None, None))
abierto = {}; llegadas = defaultdict(list); en_camino = defaultdict(int)
oc_id, ocd_id = mx['oc'], mx['ocd']


def ingresar(s, p, qn, t, oc, linea):
    stock[(s, p)] += qn; en_camino[(s, p)] -= qn
    movs.append((t, p, SEDES[s], qn, precio(p, t.date())[1], 0, 'Recepción simulada', oc, 'order_supplier'))
    if (s, p) in abierto and stock[(s, p)] > 0: quiebres.append((s, p, abierto.pop((s, p)), t))


def comprar(d, s, cat, objetivo, cohorte):
    global oc_id, ocd_id
    lin = []
    for p in [p for p in PROD if PROD[p][2] == cat]:
        pos = stock[(s, p)] + en_camino[(s, p)] if not cohorte else 0
        need = objetivo(p) - pos
        if need > 0: lin.append((p, int(math.ceil(need / 6) * 6)))
    if not lin: return
    oc_id += 1; prov = PROVEEDOR[cat]; creado = at(d, 10); prom = creado + dt.timedelta(days=5)
    o = dict(id=oc_id, ref=f'DEMOX-OC{oc_id - mx["oc"]:05d}', prov=prov, sede=s, creado=creado, prom=prom, lineas=[])
    for p, qn in lin:
        ocd_id += 1; co = precio(p, d)[1]; o['lineas'].append(dict(id=ocd_id, p=p, qty=qn, pu=co, rec=[]))
        if not cohorte: en_camino[(s, p)] += qn
        if R.random() < CONFIABLE[prov]: partes = [(qn, at(prom.date(), 8))]
        elif R.random() < .5: partes = [(qn, at(prom.date() + dt.timedelta(days=R.randint(1, 4)), 8))]
        else:
            a = int(qn * R.choice([.5, .67, .8])); partes = [(a, at(prom.date(), 8)), (qn - a, at(prom.date() + dt.timedelta(days=R.randint(2, 5)), 8))]
        for qq, t in partes:
            o['lineas'][-1]['rec'].append((qq, t))
            llegadas[t.date()].append((s, p, qq, t, oc_id))
    ocs.append(o)


vi = 0
for d in days(START, CUT):
    hist = d <= EXT_END
    for s, p, qq, t, oc in llegadas.pop(d, []):
        if hist: ingresar(s, p, qq, t, oc, None)
        else: movs.append((t, p, SEDES[s], qq, precio(p, d)[1], 0, 'Recepción simulada', oc, 'order_supplier'))
    if d.weekday() == 0 and (hist or d <= D(2026, 9, 16)):
        for s in SEDES:
            for cat in 'BAM':
                if hist: comprar(d, s, cat, lambda p: 24 if PROD[p][2] != 'M' else (18 if d.month not in (11, 12) else 30), False)
                elif R.random() < .7: comprar(d, s, cat, lambda p: R.choice([6, 12, 12, 18]), True)
    if d.weekday() == 3 and d <= AUX_END:  # mermas de alimentos (jueves)
        for s in SEDES:
            for p in (58, 59, 60):
                if R.random() < .35:
                    qn = R.randint(1, 3) if not hist else min(R.randint(1, 3), stock[(s, p)])
                    if qn <= 0: continue
                    t = at(d, 11); co = precio(p, d)[1]
                    mermas.append((s, p, t, qn, co, R.choice(['Deterioro simulado', 'Vencimiento simulado'])))
                    movs.append((t, p, SEDES[s], -qn, co, 2, 'Merma simulada', None, None))
                    if hist:
                        stock[(s, p)] -= qn
                        if stock[(s, p)] == 0: abierto.setdefault((s, p), t)
    # ventas del día (tienda históricas + web): en el período histórico solo se vende lo disponible
    while vi < len(ventas) and (ventas[vi].get('sinc') or ventas[vi]['t']).date() == d:
        v = ventas[vi]; vi += 1; tm = v.get('sinc') or v['t']
        if hist and v['web'] is None:
            keep = []
            for l in v['lineas']:
                k = (v['sede'], l['p'])
                if stock[k] >= l['qty']: keep.append(l)
                elif stock[k] > 0: l = dict(l, qty=stock[k]); l['ht'] = round(l['qty'] * l['pu'] * (1 - l['rem'] / 100), 2); l['tva'] = round(l['ht'] * IGV, 2); keep.append(l)
            v['lineas'] = keep
            if not keep: v['perdida'] = True; continue
        for l in v['lineas']:
            k = (v['sede'], l['p'])
            movs.append((tm, l['p'], SEDES[v['sede']], -l['qty'], l['costo'], 2, 'Venta simulada', v, 'commande'))
            if hist:
                stock[k] -= l['qty']
                if stock[k] == 0: abierto.setdefault(k, tm)
    if d == EXT_END:  # cierre del tramo histórico: deja el saldo en cero antes del saldo inicial de la cohorte
        for (s, p), qn in stock.items():
            if qn: movs.append((at(d, 23, 59), p, SEDES[s], -qn, precio(p, d)[1], 2, 'Ajuste de cierre histórico 2025-2026 (traspaso al saldo inicial de la cohorte)', None, None))
        for k, t in list(abierto.items()): quiebres.append((k[0], k[1], t, at(d, 23, 59))); abierto.pop(k)
ventas = [v for v in ventas if not v.get('perdida')]
# tramo de la cohorte: un ajuste neto por producto y almacén deja llx_product_stock exactamente igual
neto = defaultdict(float)
for m in movs:
    if m[0] > at(EXT_END, 23, 59, 59): neto[(m[2], m[1])] += m[3]
for (w, p), qn in neto.items():
    if abs(qn) > 1e-9: movs.append((at(CUT, 23, 59), p, w, -qn, precio(p, CUT)[1], 2 if qn > 0 else 0, 'Ajuste de conciliación de la carga simulada 2025-2026', None, None))

# ---------------------------------------------------------------- documentos nativos
ventas.sort(key=lambda v: v['t'])
fid, cid_ = mx['f'], mx['c']
for n, v in enumerate(ventas, 1):
    fid += 1; cid_ += 1; v['fid'], v['cid'], v['n'] = fid, cid_, n
    v['ht'] = round(sum(l['ht'] for l in v['lineas']), 2); v['tva'] = round(sum(l['tva'] for l in v['lineas']), 2)
    c = {'TIENDA': .02, 'RECOJO': .02, 'DELIVERY': .12, 'WEB': .045}[v['canal']]
    v['com'] = round(v['ht'] * c, 2); v['emp'] = 0.0 if v['canal'] == 'TIENDA' else .6
    if v['web']: v['web']['fid'], v['web']['cid'] = fid, cid_

# encuestas y reclamos
encuestas, tickets = [], []
tk = mx['t']
for v in ventas:
    tarde = v['ent'] > v['prom']
    if R.random() < .14:
        resp = v['ent'] + dt.timedelta(minutes=R.randint(10, 180))
        if resp <= CUT_END:
            nota = R.choices([5, 4, 3, 2, 1], [.2, .33, .25, .15, .07] if tarde else [.5, .38, .08, .03, .01])[0]
            encuestas.append((v['fid'], resp, nota))
    if v['t'].date() <= AUX_END:
        prob = (.06 if tarde else .012) + (.25 if v['web'] and v['web']['intentos'] > 1 else 0)
        if R.random() < prob:
            ab = v['ent'] + dt.timedelta(hours=R.uniform(1, 24))
            if ab.date() > AUX_END: continue
            tk += 1
            ce = ab + dt.timedelta(hours=min(200, R.lognormvariate(2.0, .8)))
            causa = 'DEMORA' if tarde and R.random() < .7 else ('PAGO_WEB' if v['web'] and R.random() < .5 else R.choice(CAUSAS))
            tickets.append(dict(id=tk, ref=f'DEMOX-T{tk - mx["t"]:05d}', soc=v['cli'], ab=ab, ce=ce if ce <= CUT_END else None, causa=causa, sede=v['sede'], canal=v['canal']))

# capacidad y monitoreo hasta el 23/09/2026
capacidad, monitoreo = [], []
for d in days(START, AUX_END):
    for s in SEDES:
        for h in range(8, 22):
            per = R.choice([2, 3]) if d.weekday() < 5 else R.choice([3, 4])
            if h in (8, 13, 18): per = min(4, per + 1)
            capacidad.append((s, at(d, h), at(d, h + 1), per, 6 * per))
        for sv in ('CONEXION', 'PAGOS', 'PEDIDOS'):
            pc = .03
            if sv == 'PAGOS' and s in (1, 2) and (d.year, d.month) == (2025, 11): pc = .25
            if sv == 'CONEXION' and s == 3 and (d.year, d.month) == (2026, 3): pc = .3
            a, b = at(d, 0), at(d + dt.timedelta(days=1), 0)
            if R.random() < pc:
                i0 = at(d, R.randint(8, 21), R.randint(0, 59)); i1 = i0 + dt.timedelta(minutes=R.randint(15, 45) if R.random() < .9 else R.randint(60, 180))
                monitoreo += [(s, sv, a, i0, 1), (s, sv, i0, i1, 0), (s, sv, i1, b, 1)]
            else:
                monitoreo.append((s, sv, a, b, 1))


# ---------------------------------------------------------------- SQL
def lit(x):
    if x is None: return 'NULL'
    if isinstance(x, bool): return str(int(x))
    if isinstance(x, (int,)): return str(x)
    if isinstance(x, float): return repr(round(x, 4))
    if isinstance(x, dt.datetime): return "'" + x.strftime('%Y-%m-%d %H:%M:%S') + "'"
    if isinstance(x, dt.date): return "'" + x.isoformat() + "'"
    return "'" + str(x).replace('\\', '\\\\').replace("'", "''") + "'"


sql = []
def ins(table, cols, rows):
    rows = list(rows)
    for i in range(0, len(rows), 400):
        sql.append(f"INSERT INTO {table} ({','.join(cols)}) VALUES\n" + ',\n'.join('(' + ','.join(lit(x) for x in r) + ')' for r in rows[i:i + 400]) + ';')

fact = lambda v: f"DEMOX-F{v['n']:06d}"
ins('llx_societe', ['rowid', 'nom', 'entity', 'client', 'code_client', 'import_key', 'fournisseur'], [(i, n, 1, 1, c, LOTE, 0) for i, n, c in societes])
ins('llx_commande', ['rowid', 'ref', 'entity', 'fk_soc', 'date_creation', 'date_commande', 'date_valid', 'fk_statut', 'total_ht', 'total_tva', 'total_ttc', 'fk_warehouse', 'import_key', 'module_source'],
    [(v['cid'], f"DEMOX-O{v['n']:06d}", 1, v['cli'], v['t'], v['t'].date(), v['t'], 3, v['ht'], v['tva'], round(v['ht'] + v['tva'], 2), SEDES[v['sede']], LOTE, MOD) for v in ventas])
ins('llx_commandedet', ['fk_commande', 'fk_product', 'qty', 'subprice', 'tva_tx', 'remise_percent', 'total_ht', 'total_tva', 'total_ttc', 'buy_price_ht', 'import_key', 'rang', 'product_type'],
    [(v['cid'], l['p'], l['qty'], l['pu'], 18.0, l['rem'], l['ht'], l['tva'], round(l['ht'] + l['tva'], 2), l['costo'], LOTE, i, 0) for v in ventas for i, l in enumerate(v['lineas'], 1)])
ins('llx_facture', ['rowid', 'ref', 'entity', 'type', 'fk_soc', 'datec', 'datef', 'date_valid', 'fk_statut', 'paye', 'total_ht', 'total_tva', 'total_ttc', 'multicurrency_code', 'module_source', 'pos_source', 'import_key', 'note_public'],
    [(v['fid'], fact(v), 1, 0, v['cli'], v.get('sinc') or v['t'], (v.get('sinc') or v['t']).date(), (v.get('sinc') or v['t']).date(), 1, 0, v['ht'], v['tva'], round(v['ht'] + v['tva'], 2), 'PEN', MOD,
      ('WEB-' if v['web'] else '') + CODIGO_SEDE[v['sede']], LOTE, NOTA) for v in ventas])
ins('llx_facturedet', ['fk_facture', 'fk_warehouse', 'fk_product', 'qty', 'subprice', 'tva_tx', 'remise_percent', 'total_ht', 'total_tva', 'total_ttc', 'buy_price_ht', 'import_key', 'rang', 'product_type'],
    [(v['fid'], SEDES[v['sede']], l['p'], l['qty'], l['pu'], 18.0, l['rem'], l['ht'], l['tva'], round(l['ht'] + l['tva'], 2), l['costo'], LOTE, i, 0) for v in ventas for i, l in enumerate(v['lineas'], 1)])
ins('llx_element_element', ['fk_source', 'sourcetype', 'fk_target', 'targettype'], [(v['cid'], 'commande', v['fid'], 'facture') for v in ventas])
ins('sbpe_venta', ['fk_facture', 'fk_commande', 'sede_id', 'canal', 'registrada_en', 'prometida_en', 'entregada_en', 'comision_ht', 'empaque_ht', 'es_demo'],
    [(v['fid'], v['cid'], v['sede'], v['canal'], v['t'], v['prom'], v['ent'], v['com'], v['emp'], 1) for v in ventas])
ins('llx_commande_fournisseur', ['rowid', 'ref', 'entity', 'fk_soc', 'source', 'fk_statut', 'date_commande', 'date_creation', 'date_livraison', 'total_ht', 'total_tva', 'total_ttc', 'import_key'],
    [(o['id'], o['ref'], 1, o['prov'], 0, 5, o['creado'].date(), o['creado'], o['prom'], round(sum(l['qty'] * l['pu'] for l in o['lineas']), 2),
      round(sum(l['qty'] * l['pu'] for l in o['lineas']) * IGV, 2), round(sum(l['qty'] * l['pu'] for l in o['lineas']) * (1 + IGV), 2), LOTE) for o in ocs])
ins('llx_commande_fournisseurdet', ['rowid', 'fk_commande', 'fk_product', 'qty', 'subprice', 'total_ht', 'total_tva', 'total_ttc', 'tva_tx', 'import_key', 'product_type'],
    [(l['id'], o['id'], l['p'], l['qty'], l['pu'], round(l['qty'] * l['pu'], 2), round(l['qty'] * l['pu'] * IGV, 2), round(l['qty'] * l['pu'] * (1 + IGV), 2), 18.0, LOTE, 0) for o in ocs for l in o['lineas']])
ins('sbpe_oc_sede', ['fk_commande', 'sede_id', 'estado'], [(o['id'], o['sede'], 'COMPLETA') for o in ocs])
ins('sbpe_recepcion', ['fk_linea_oc', 'recibida_en', 'cantidad'], [(l['id'], t, qq) for o in ocs for l in o['lineas'] for qq, t in l['rec']])
ins('llx_stock_mouvement', ['datem', 'fk_product', 'fk_entrepot', 'value', 'price', 'type_mouvement', 'label', 'inventorycode', 'fk_origin', 'origintype'],
    [(t, p, w, qn, pr, tp, lb, INV, (o['cid'] if isinstance(o, dict) else o), ot) for t, p, w, qn, pr, tp, lb, o, ot in sorted(movs, key=lambda m: m[0])])
ins('sbpe_merma', ['sede_id', 'fk_product', 'fecha', 'cantidad', 'costo_unitario_ht', 'motivo'], mermas)
ins('sbpe_quiebre', ['sede_id', 'fk_product', 'canal', 'inicio', 'fin'], [(s, p, 'TODOS', a, b) for s, p, a, b in quiebres])
ins('llx_ticket', ['rowid', 'entity', 'ref', 'track_id', 'fk_soc', 'subject', 'datec', 'date_close', 'fk_statut', 'type_code', 'category_code', 'import_key'],
    [(t['id'], 1, t['ref'], f"SBPEX-{t['id'] - mx['t']:05d}", t['soc'], 'Reclamo académico', t['ab'], t['ce'], 8 if t['ce'] else 0, 'COMPLAINT', t['causa'], LOTE) for t in tickets])
ins('sbpe_ticket_sede', ['fk_ticket', 'sede_id', 'canal'], [(t['id'], t['sede'], t['canal']) for t in tickets])
ins('sbpe_encuesta', ['fk_facture', 'respondida_en', 'nota'], encuestas)
ins('sbpe_capacidad_hora', ['sede_id', 'inicio', 'fin', 'personas_presentes', 'capacidad_pedidos'], capacidad)
ins('sbpe_monitoreo', ['sede_id', 'servicio', 'inicio', 'fin', 'disponible', 'programado'], [m + (0,) for m in monitoreo])
ins('sbpe_web_pedido', ['id', 'ref', 'entity', 'sede_id', 'cliente_id', 'creado_en', 'unidades', 'monto_ttc', 'estado', 'intentos', 'aprobado_en', 'sincronizado_en', 'cerrado_en',
                        'fk_commande', 'fk_facture', 'stock_descontado', 'comprobante', 'comprobante_en', 'correo_estado', 'correo_intentos', 'correo_enviado_en', 'es_demo'],
    [(p['id'], p['ref'], 1, p['sede'], p['cli'], p['creado'], p['unidades'], p['ttc'], p['estado'], p['intentos'], p['aprobado'], p['sinc'], p['cerrado'],
      p.get('cid'), p.get('fid'), 1 if p.get('fid') else 0, p['comp'], p['comp_en'], p['correo'] if p['estado'] == 'paid' else 'not_required', p['correo_int'], p['correo_en'], 1) for p in web])
ins('sbpe_web_intento', ['fk_pedido', 'intentado_en', 'resultado', 'detalle'], intentos)
ins('sbpe_web_incidencia', ['fk_pedido', 'sede_id', 'tipo', 'abierta_en', 'cerrada_en', 'detalle', 'es_demo'], [(x['ped'], x['sede'], x['tipo'], x['ab'], x['ce'], x['det'], 1) for x in incid])

resumen = dict(ventas=len(ventas), ventas_web=sum(1 for v in ventas if v['web']), lineas=sum(len(v['lineas']) for v in ventas), clientes_nuevos=len(societes),
               pedidos_web=len(web), estados_web={e: sum(1 for p in web if p['estado'] == e) for e in sorted({p['estado'] for p in web})},
               incidencias=len(incid), incidencias_abiertas=sum(1 for x in incid if not x['ce']), ordenes_compra=len(ocs), recepciones=sum(len(l['rec']) for o in ocs for l in o['lineas']),
               quiebres=len(quiebres), mermas=len(mermas), reclamos=len(tickets), encuestas=len(encuestas), capacidad=len(capacidad), monitoreo=len(monitoreo), movimientos=len(movs),
               ventas_por_mes={})
for v in ventas: k = v['t'].strftime('%Y-%m'); resumen['ventas_por_mes'][k] = resumen['ventas_por_mes'].get(k, 0) + 1

guard = (f"(SELECT MAX(rowid) FROM llx_facture)={mx['f']} AND (SELECT MAX(rowid) FROM llx_commande)={mx['c']} AND (SELECT MAX(rowid) FROM llx_societe)={mx['s']} "
         f"AND (SELECT MAX(rowid) FROM llx_ticket)={mx['t']} AND (SELECT MAX(rowid) FROM llx_commande_fournisseur)={mx['oc']} AND (SELECT MAX(rowid) FROM llx_commande_fournisseurdet)={mx['ocd']} "
         f"AND (SELECT COUNT(*) FROM sbpe_carga WHERE codigo='{CODIGO}')=0 AND (SELECT COUNT(*) FROM sbpe_web_pedido)=0")
head = ['-- Extensión académica 2025–2026 (EXT2526). Generado por scripts/reportes-peru/generar_extension_2025_2026.py',
        '-- Datos sintéticos, sin cobros. Requiere 04_estructura_web_simulada.sql. Se detiene si la base cambió desde la generación.',
        "SET NAMES utf8mb4;", "SET time_zone='-05:00';",
        f"SELECT IF({guard},'verificacion_previa_ok',(SELECT 1 UNION SELECT 2)) AS verificacion;",
        'START TRANSACTION;']
tail = [f"INSERT INTO sbpe_carga (codigo,descripcion,aplicada_en,resumen) VALUES ('{CODIGO}','Extensión académica 2025–2026: ventas históricas, canal web simulado y auxiliares',NOW(),{lit(json.dumps(resumen, ensure_ascii=False))});",
        'COMMIT;']
OUT.mkdir(parents=True, exist_ok=True)
(OUT / '05_extension_2025_2026.sql').write_text('\n'.join(head + sql + tail) + '\n', encoding='utf-8')
f0, f1, c0, c1, s0, s1 = mx['f'] + 1, fid, mx['c'] + 1, cid_, mx['s'] + 1, mx['s'] + len(societes)
rb = ['-- Revierte EXIT2526 sin tocar la cohorte original ni la operación. Ejecutar solo si se desea deshacer la extensión.'.replace('EXIT', 'EXT'),
      'START TRANSACTION;',
      'DELETE FROM sbpe_web_incidencia; DELETE FROM sbpe_web_intento; DELETE FROM sbpe_web_pedido;',
      f'DELETE FROM sbpe_encuesta WHERE fk_facture BETWEEN {f0} AND {f1};',
      f'DELETE FROM sbpe_venta WHERE fk_facture BETWEEN {f0} AND {f1};',
      f"DELETE FROM llx_stock_mouvement WHERE inventorycode='{INV}';",
      f"DELETE FROM llx_element_element WHERE sourcetype='commande' AND targettype='facture' AND fk_source BETWEEN {c0} AND {c1};",
      f"DELETE FROM llx_facturedet WHERE fk_facture BETWEEN {f0} AND {f1} AND import_key='{LOTE}';",
      f"DELETE FROM llx_facture WHERE rowid BETWEEN {f0} AND {f1} AND ref LIKE 'DEMOX-%';",
      f"DELETE FROM llx_commandedet WHERE fk_commande BETWEEN {c0} AND {c1} AND import_key='{LOTE}';",
      f"DELETE FROM llx_commande WHERE rowid BETWEEN {c0} AND {c1} AND ref LIKE 'DEMOX-%';",
      f"DELETE FROM sbpe_ticket_sede WHERE fk_ticket > {mx['t']}; DELETE FROM llx_ticket WHERE rowid > {mx['t']} AND ref LIKE 'DEMOX-%';",
      f"DELETE FROM sbpe_recepcion WHERE id > {mx['rec']}; DELETE FROM sbpe_oc_sede WHERE fk_commande > {mx['oc']};",
      f"DELETE FROM llx_commande_fournisseurdet WHERE fk_commande > {mx['oc']}; DELETE FROM llx_commande_fournisseur WHERE rowid > {mx['oc']} AND ref LIKE 'DEMOX-%';",
      f"DELETE FROM sbpe_quiebre WHERE id > {mx['qb']}; DELETE FROM sbpe_merma WHERE id > {mx['mm']}; DELETE FROM sbpe_monitoreo WHERE id > {mx['mon']};",
      "DELETE FROM sbpe_capacidad_hora WHERE inicio < '2026-09-24 00:00:00';",
      f"DELETE FROM llx_societe WHERE rowid BETWEEN {s0} AND {s1} AND import_key='{LOTE}' AND (code_client LIKE 'DEMO-C%' OR code_client LIKE 'DEMO-W%');",
      f"DELETE FROM sbpe_carga WHERE codigo='{CODIGO}';", 'COMMIT;']
(OUT / '05_revertir_extension.sql').write_text('\n'.join(rb) + '\n', encoding='utf-8')
(OUT / 'resumen.json').write_text(json.dumps(dict(resumen, ids=mx), ensure_ascii=False, indent=1), encoding='utf-8')
print(json.dumps({k: v for k, v in resumen.items() if k != 'ventas_por_mes'}, ensure_ascii=False))
print('ventas por mes:', ' '.join(f'{k[2:]}:{v}' for k, v in sorted(resumen['ventas_por_mes'].items())))
