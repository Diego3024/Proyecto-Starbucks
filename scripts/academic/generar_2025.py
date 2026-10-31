"""Plan anual 2025 de los 50 productos comerciales (lote SBACA2025V1), sin escrituras.

Encadena 12 meses con generar_2025_mes.py: el stock de cierre de un mes es el inicial del siguiente y los clientes
nuevos de meses anteriores vuelven a comprar. Las sedes parten en cero el 01/01/2025 y el sobrante del 31/12/2025 se
devuelve al proveedor (cambio de surtido), de modo que enero 2026 sigue empezando en cero como en la carga del equipo.
El volumen sigue el ritmo mensual de la cohorte 2025 (≈ 68 % de septiembre 2026)."""
import argparse, json
from collections import defaultdict
from pathlib import Path
import generar_2025_mes as G

COHORTE_2025=[468,421,424,450,466,447,564,506,486,565,583,684]
MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
def build(data,seed=20251231):
    data=dict(data);sedes={int(s['fk_entrepot'])for s in data['sedes']}
    stock=[];extra=[];used=list(data.get('names_in_use',[]));months=[]
    mean=sum(COHORTE_2025)/12
    for m in range(1,13):
        G.configure(m,round(.68*COHORTE_2025[m-1]/mean,3),MES[m-1]+'25-cliente')
        ctx=dict(data,stock=stock,extra_loyal=list(extra),names_in_use=used)
        plan=G.generate(ctx,seed+m)
        tag=f'{m:02}'
        def rk(k):return 'new:'+tag+':'+k[4:] if k.startswith('new:') and k[4:].isdigit() else k
        for c in plan['customers']:c['key']=rk(c['key']);used.append(c['name'])
        for kind in ('sales','open_orders','tickets'):
            for x in plan[kind]:x['customer']=rk(x['customer'])
        extra+= [c['key'] for c in plan['customers']]
        stock=[{'fk_entrepot':c['warehouse'],'fk_product':c['product'],'reel':c['qty']} for c in plan['closing'] if c['warehouse'] in sedes]
        for k in ('campaigns',):plan.pop(k,None)
        months.append(plan)
    returns=[{'at':'2025-12-31 23:30:00','warehouse':s['fk_entrepot'],'product':s['fk_product'],'qty':-int(s['reel'])} for s in stock if int(s['reel'])>0]
    plan={'batch':G.BATCH,'year':2025,'seed':seed,'note':'DATOS SINTÉTICOS ACADÉMICOS · NO SON OPERACIONES REALES','months':months,'returns':returns}
    validate(plan);return plan
def validate(plan):
    bal=defaultdict(int)
    for p in plan['months']:
        for x in p['initial']:assert bal[(x['warehouse'],x['product'])]==x['qty'],'inicial no encadena'
        for mv in p['movements']:bal[(mv['warehouse'],mv['product'])]+=mv['qty']
    for r in plan['returns']:bal[(r['warehouse'],r['product'])]+=r['qty']
    assert all(v==0 for v in bal.values()),'2025 no cierra en cero'
    keys=[c['key'] for p in plan['months'] for c in p['customers']];assert len(keys)==len(set(keys))
    names=[c['name'] for p in plan['months'] for c in p['customers']];assert len(names)==len(set(names))
def summary(plan):
    ms=plan['months']
    return {'invoices':sum(len(p['sales'])for p in ms),'net_cents':sum(l['net']for p in ms for s in p['sales']for l in s['lines']),
      'new_customers':sum(len(p['customers'])for p in ms),'movements':sum(len(p['movements'])for p in ms)+len(plan['returns']),
      'returned_units':-sum(r['qty']for r in plan['returns']),'by_month':{p['month']:len(p['sales'])for p in ms}}
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--input',required=True,type=Path);a.add_argument('--output',required=True,type=Path);a=a.parse_args()
    p=build(json.loads(a.input.read_text(encoding='utf-8')));a.output.write_text(json.dumps(p,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(summary(p),ensure_ascii=False,indent=1))
