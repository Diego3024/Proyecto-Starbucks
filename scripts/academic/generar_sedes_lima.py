"""Plan de las seis sedes nuevas de Lima (lote SBLIM2026V1), de enero 2025 al 23/10/2026, sin escrituras.

Cada sede nueva tiene su propio almacén, que parte en cero el 01/01/2025; el stock de cierre de un mes es el inicial del
siguiente y queda como saldo actual al terminar. El ritmo mensual sigue a la sede Lima existente (ahora Miraflores):
scale = ventas del mes en Miraflores / ventas de septiembre 2026 en Miraflores. Clientes nuevos con nombre de persona."""
import argparse, json
from collections import defaultdict
from pathlib import Path
import generar_sedes_lima_mes as G

MESES=[(2025,m) for m in range(1,13)]+[(2026,m) for m in range(1,11)]
ABR=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
# Promedio diario de comprobantes por sede en el nivel de septiembre 2026 (Miraflores ≈ 34): San Isidro, Surco, Centro, San Miguel, La Molina, Los Olivos.
BASE={'SIS':20,'SUR':22,'CEN':18,'SMI':15,'MOL':14,'OLI':16}
def build(data,seed=20261114):
    sedes=[dict(s) for s in data['sedes']];orden=[s['codigo'].rsplit('-',1)[1] for s in sedes]
    base=[BASE[c] for c in orden];coast=[int(s['fk_entrepot']) for s in sedes]
    ritmo={k:float(v) for k,v in data['ritmo_miraflores'].items()};ref=ritmo['2026-09']
    stock=[];extra=[];used=list(data.get('names_in_use',[]));months=[]
    for k,(y,m) in enumerate(MESES):
        ym=f'{y}-{m:02}';scale=round(ritmo[ym]/ref,3)
        G.configure(y,m,scale,f'lim-{ABR[m-1]}{str(y)[2:]}-cliente',base,coast,23 if ym=='2026-10' else None)
        plan=G.generate(dict(data,stock=stock,extra_loyal=list(extra),names_in_use=used),seed+k)
        tag=ym.replace('-','')
        rk=lambda key:'new:'+tag+':'+key[4:] if key.startswith('new:') and key[4:].isdigit() else key
        for c in plan['customers']:c['key']=rk(c['key']);used.append(c['name'])
        for kind in ('sales','open_orders','tickets'):
            for x in plan[kind]:x['customer']=rk(x['customer'])
        extra+=[c['key'] for c in plan['customers']]
        stock=[{'fk_entrepot':c['warehouse'],'fk_product':c['product'],'reel':c['qty']} for c in plan['closing']]
        plan.pop('campaigns',None);months.append(plan)
    plan={'batch':G.BATCH,'months':months,'warehouses':coast,'note':'DATOS SINTÉTICOS ACADÉMICOS · NO SON OPERACIONES REALES'}
    validate(plan);return plan
def validate(plan):
    bal=defaultdict(int)
    for p in plan['months']:
        for x in p['initial']:assert bal[(x['warehouse'],x['product'])]==x['qty'],'inicial no encadena'
        for mv in p['movements']:
            bal[(mv['warehouse'],mv['product'])]+=mv['qty'];assert bal[(mv['warehouse'],mv['product'])]>=0
    last={(c['warehouse'],c['product']):c['qty'] for c in plan['months'][-1]['closing']}
    assert all(bal[k]==v for k,v in last.items()) and all(last.get(k,0)==v for k,v in bal.items())
    keys=[c['key'] for p in plan['months'] for c in p['customers']];assert len(keys)==len(set(keys))
    names=[c['name'] for p in plan['months'] for c in p['customers']];assert len(names)==len(set(names))
    assert all(set(mv['warehouse'] for mv in p['movements'])<=set(plan['warehouses']) for p in plan['months'])
def summary(plan):
    ms=plan['months'];ws=plan['warehouses']
    por=defaultdict(int)
    for p in ms:
        for s in p['sales']:por[s['warehouse']]+=1
    return {'invoices':sum(len(p['sales'])for p in ms),'net_cents':sum(l['net']for p in ms for s in p['sales']for l in s['lines']),
      'new_customers':sum(len(p['customers'])for p in ms),'movements':sum(len(p['movements'])for p in ms),
      'closing_units':sum(c['qty'] for c in ms[-1]['closing']),'por_almacen':{str(w):por[w] for w in ws},'by_month':{p['month']:len(p['sales'])for p in ms}}
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--input',required=True,type=Path);a.add_argument('--output',required=True,type=Path);a=a.parse_args()
    p=build(json.loads(a.input.read_text(encoding='utf-8')));a.output.write_text(json.dumps(p,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(summary(p),ensure_ascii=False,indent=1))
