"""Build a repeatable synthetic October plan (1–23, academic cut-off) from an existing Dolibarr catalog.

No database writes or external services. Monetary totals use decimal rounding.
"""
import argparse, calendar, datetime as dt, json, math, random
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

BATCH='SBOCT2026V1'
LAST_DAY=23  # mismo corte que los datos académicos (sbpe_config.corte = 2026-10-23)
D=Decimal
def cents(v):return int((D(str(v))*100).quantize(D('1'),rounding=ROUND_HALF_UP))
def date(day,hour=12,minute=0):return f'2026-10-{day:02} {hour:02}:{minute:02}:00'
def day_of(value):return int(value[8:10])
def poisson(r,mean):
    limit=math.exp(-mean);n=0;p=1
    while p>limit:n+=1;p*=r.random()
    return n-1
def category(ref):
    if 'PACK-'in ref or 'OFERTA-'in ref:return 'pack'
    if ref.startswith('SB-COLD-')or ref in ['WEB-FRAPPUCCINO','WEB-TE-VERDE']:return 'cold'
    if ref.startswith(('SB-HOT-','BEB-')):return 'hot'
    if ref.startswith('SB-FOOD-')or ref in ['WEB-MUFFIN','WEB-CROISSANT','WEB-SANDWICH']:return 'food'
    return 'merch'
def generate(data,seed=20261023):
    r=random.Random(seed)
    products=[dict(p)for p in data['products']if int(p['tosell'])==1 and p['ref']!='PRUEBA-YAPE-1SOL'and int(p.get('tobatch')or 0)==0]
    for p in products:
        p['id']=int(p['rowid']);p['category']=category(p['ref'])
        factor={'hot':(.28,.38),'cold':(.29,.41),'food':(.42,.57),'pack':(.38,.52),'merch':(.50,.68)}[p['category']]
        p['cost_ht']=str(D(str(p['pmp'])).quantize(D('.01'))) if D(str(p.get('pmp') or 0))>0 else str((D(p['price'])*D(str(r.uniform(*factor)))).quantize(D('.01')))
        p['weight']=r.uniform(.7,1.5)
    pm={p['id']:p for p in products};groups={k:[p for p in products if p['category']==k]for k in ['hot','cold','food','pack','merch']}
    sedes=[dict(s)for s in data['sedes']];warehouses=[int(s['fk_entrepot'])for s in sedes];sede_by_wh={int(s['fk_entrepot']):int(s['id'])for s in sedes}
    suppliers=[int(s['rowid'])for s in data['suppliers']];assert len(suppliers)>=3
    clients=[int(c['rowid'])for c in data['customers']if c.get('import_key') in ['SBPEDEMO261023','SBJAN2026V1','SBFEB2026V1','SBMAR2026V1','SBAPR2026V1','SBMAY2026V1','SBJUN2026V1','SBJUL2026V1','SBAUG2026V1','SBSEP2026V1']];assert clients
    new_clients=[]
    first=['Lucía','Diego','Valeria','Mateo','Camila','Gabriel','Sofía','Daniel','Mariana','Adrián','Paola','Javier','Elena','Bruno','Andrea','Renato','Ana','Luis','Carla','José',
           'Fernanda','Sebastián','Ximena','Rodrigo','Alessandra','Gonzalo','Daniela','Martín','Claudia','Ricardo','Patricia','Hugo','Rosa','Óscar','Milagros','César','Gabriela','Jorge','Natalia','Raúl']
    last=['Torres','Vargas','Rojas','Flores','Mendoza','Castro','Quispe','Salazar','Paredes','Huamán','Soto','Cáceres','Navarro','León','Campos','Medina','Vega','Delgado','Ponce','Silva',
          'Gutiérrez','Ramírez','Chávez','Espinoza','Sánchez','Ríos','Aguilar','Zapata','Valdivia','Cárdenas','Alvarado','Benavides','Palomino','Villanueva','Mamani','Condori','Linares','Becerra','Arce','Montes']
    used=set(data.get('names_in_use',[]))
    def new_client():
        # Clientes nuevos con nombre de persona único y sin sufijo académico (pedido del 31/10/2026).
        n=len(new_clients)+1;key='new:'+str(n)
        while True:
            name=r.choice(first)+' '+r.choice(last)+' '+r.choice(last)
            if name not in used:break
        used.add(name)
        new_clients.append({'key':key,'name':name,'email':'oct-cliente'+str(n)+'@example.invalid'})
        return key
    loyal=['old:'+str(c)for c in clients]+[new_client()for _ in range(60)]
    client_weights=[min(3,max(.35,r.lognormvariate(0,.5)))for _ in loyal]
    def choose_client():return r.choices(loyal,client_weights)[0]if r.random()<.62 else new_client()
    def line(pid,qty=1,purchase=False,discount=0):
        p=pm[pid];unit=D(p['cost_ht']if purchase else p['price']);net=cents(unit*qty*(1-D(discount)/100));tax=cents(D(net)/100*D(str(p['tva_tx']))/100)
        return {'product':pid,'qty':qty,'unit_ht':str(unit),'vat':str(p['tva_tx']),'discount':discount,'net':net,'tax':tax,'gross':net+tax,'cost_ht':p['cost_ht']}
    # Demand changes before records are generated; report rankings remain factual.
    demand_rng=random.Random(seed+971)
    monthly={pid:max(.25,min(3.5,demand_rng.lognormvariate(0,.7))) for pid in pm}
    local={(wh,pid):max(.3,min(3,demand_rng.lognormvariate(0,.6))) for wh in warehouses for pid in pm}
    waves={(week,pid):max(.2,min(3.5,demand_rng.lognormvariate(0,.8))) for week in range(5) for pid in pm}
    campaigns={(week,wh):demand_rng.sample(list(pm),4) for week in range(5) for wh in warehouses}
    def pick(pool,wh,day,hour):
        week=(day-1)//7
        weights=[]
        for p in pool:
            affordable=(20/max(5,float(p['price'])))**.5
            time_factor=1.6 if (p['category']=='food' and hour<11) or (p['category']=='hot' and hour<10) else 1
            boost=3.8 if p['id'] in campaigns[(week,wh)] else 1
            weights.append(monthly[p['id']]*local[(wh,p['id'])]*waves[(week,p['id'])]*affordable*time_factor*boost)
        return r.choices(pool,weights)[0]
    def basket(wh,day,hour,large=False):
        coast=wh in [2,5,6,7]
        main=r.choices(['cold','hot','food','pack','merch'],[18 if coast else 12,51 if coast else 58,23,6,2])[0]
        p=pick(groups[main],wh,day,hour);chosen=Counter({p['id']:r.choices([1,2,3],[.85,.12,.03])[0]})
        if main in ['cold','hot'] and r.random()<(.6 if hour<11 else .38):
            f=pick(groups['food'],wh,day,hour);chosen[f['id']]+=1
        if main in ['cold','hot','food'] and r.random()<.16:
            p2=pick(groups['hot' if r.random()<.7 else 'cold'],wh,day,hour);chosen[p2['id']]+=1
        if large:
            for pid in list(chosen):chosen[pid]*=r.randint(3,7)
        discount=r.choices([0,5,10,15],[.85,.09,.05,.01])[0]
        return [line(pid,qty,discount=discount) for pid,qty in chosen.items()]
    sales=[];orders=[]
    base_means=[34,23,20,21,18,20];weekday=[.86,.92,.98,1.02,1.13,1.28,1.12]
    for day in range(1,LAST_DAY+1):
        for ix,wh in enumerate(warehouses):
            weekday_factor=weekday[dt.date(2026,10,day).weekday()]
            mean=base_means[ix]*weekday_factor*(.7 if day in [7,23] else (1.3 if day in [12,26] else 1))*r.gammavariate(9,1/9)
            for _ in range(max(3,poisson(r,mean))):
                h=r.choices(list(range(7,22)),[4,11,11,7,5,7,8,6,6,9,10,8,6,4,2])[0]
                stamp=date(day,h,r.randrange(60));lines=basket(wh,day,h)
                sales.append({'at':stamp,'warehouse':wh,'sede':sede_by_wh[wh],'customer':choose_client(),'lines':lines,'paid':r.random()<.956,'payment':r.choices([4,6,2],[.32,.62,.06])[0], 'channel':r.choices(['TIENDA','RECOJO','DELIVERY'],[.78,.14,.08])[0]})
    sales.sort(key=lambda s:s['at'])
    for i,s in enumerate(sales,1):s['key']='sale:'+str(i);s['order_key']=s['key']
    # Open orders stay near month end, with a realistic mix of quotes/preparation/partial delivery.
    for i in range(round(len(sales)*.075)):
        day=r.choices([19,20,21,22,23],[1,2,3,5,7])[0];wh=r.choice(warehouses);lines=basket(wh,day,12,large=r.random()<.3)
        partial=r.random()<.18;status=r.choices([0,1,2],[.17,.43,.40])[0]
        row={'key':'open:'+str(i+1),'at':date(day,r.randint(8,19),r.randrange(60)),'warehouse':wh,'sede':sede_by_wh[wh],'customer':choose_client(),'lines':lines,'status':status,'due':(dt.date(2026,10,day)+dt.timedelta(days=r.randint(1,3))).isoformat()+' 12:00:00'}
        if partial:
            row['status']=2;delivered=[]
            for l in lines:
                qty=l['qty']//2
                if qty:delivered.append(line(l['product'],qty,discount=l['discount']))
            if delivered:sales.append({'key':'partial:'+str(i+1),'order_key':row['key'],'at':row['at'],'warehouse':wh,'sede':row['sede'],'customer':row['customer'],'lines':delivered,'paid':False,'payment':2,'channel':'RECOJO','partial':True})
        orders.append(row)
    demand=defaultdict(int)
    for s in sales:
        for l in s['lines']:demand[(day_of(s['at']),s['warehouse'],l['product'])]+=l['qty']
    pos=[];receipts=[];inventories=[];movements=[];onhand=defaultdict(int,{(int(x['fk_entrepot']),int(x['fk_product'])):int(float(x['reel'])) for x in data['stock']});initial=dict(onhand);onorder=defaultdict(int);scheduled=defaultdict(list)
    supplier_group=lambda pid:0 if pm[pid]['category']in ['hot','cold']else(2 if pm[pid]['category']=='merch'else 1)
    def future_qty(wh,pid,a,b):return sum(demand[(d,wh,pid)]for d in range(max(1,a),min(LAST_DAY,b)+1))
    def purchase(day,wh,items,lead,initial=False,urgent=False):
        by_supplier=defaultdict(list)
        for pid,qty in items.items():
            if qty>0:by_supplier[supplier_group(pid)].append(line(pid,qty,purchase=True))
        for group,lines in by_supplier.items():
            index=len(pos)+1;due=day+lead
            actual=due+(0 if initial or urgent else r.choices([0,1,2],[.78,.18,.04])[0])
            partial=not initial and not urgent and r.random()<.19
            po={'key':'po:'+str(index),'at':date(day,5 if initial else(6 if urgent else 16),r.randrange(25)),'warehouse':wh,'sede':sede_by_wh[wh],'supplier':suppliers[group],'lines':lines,'due':(dt.date(2026,10,1)+dt.timedelta(days=due-1)).isoformat()+' 07:00:00','initial':initial,'urgent':urgent}
            pos.append(po)
            for l in lines:
                pid=l['product'];qty=l['qty'];onorder[(wh,pid)]+=qty
                first=max(1,int(qty*r.uniform(.55,.85)))if partial and qty>1 else qty
                scheduled[actual].append((po,pid,first))
                if first<qty:scheduled[actual+r.randint(2,4)].append((po,pid,qty-first))
    def receive(day):
        grouped=defaultdict(list)
        for po,pid,qty in scheduled.pop(day,[]):grouped[po['key']].append((po,pid,qty))
        for values in grouped.values():
            po=values[0][0];wh=po['warehouse'];items=[]
            for _,pid,qty in values:
                onhand[(wh,pid)]+=qty;onorder[(wh,pid)]-=qty;items.append(line(pid,qty,purchase=True))
                movements.append({'at':date(day,6,40),'warehouse':wh,'product':pid,'qty':qty,'origin':'receipt','origin_key':'receipt:'+str(len(receipts)+1)})
            receipts.append({'key':'receipt:'+str(len(receipts)+1),'po_key':po['key'],'at':date(day,6,40),'warehouse':wh,'supplier':po['supplier'],'lines':items})
    for wh in warehouses:
        opening={pid:max(0,future_qty(wh,pid,1,5)+r.randint(3,9)-onhand[(wh,pid)])for pid in pm if future_qty(wh,pid,1,LAST_DAY)>0}
        purchase(1,wh,opening,0,initial=True)
    for day in range(1,LAST_DAY+1):
        receive(day)
        for wh in warehouses:
            shortage={pid:demand[(day,wh,pid)]-onhand[(wh,pid)]+r.randint(2,6)for pid in pm if onhand[(wh,pid)]<demand[(day,wh,pid)]}
            if shortage:purchase(day,wh,shortage,0,urgent=True)
        receive(day)
        for sale in [s for s in sales if day_of(s['at'])==day]:
            for l in sale['lines']:
                wh=sale['warehouse'];pid=l['product'];onhand[(wh,pid)]-=l['qty'];assert onhand[(wh,pid)]>=0
                movements.append({'at':sale['at'],'warehouse':wh,'product':pid,'qty':-l['qty'],'origin':'sale','origin_key':sale['key']})
        if day in [7,14,21,LAST_DAY]:
            for wh in warehouses:
                pool=[pid for pid in pm if future_qty(wh,pid,1,LAST_DAY)>0];selected=pool if day==LAST_DAY else r.sample(pool,min(len(pool),r.randint(15,22)))
                inv={'key':'inv:'+str(len(inventories)+1),'at':date(day,23,20),'warehouse':wh,'lines':[]}
                for pid in selected:
                    before=onhand[(wh,pid)];diff=r.choices([0,-1,-2,1],[.84,.09,.03,.04])[0];diff=max(-before,diff);onhand[(wh,pid)]+=diff
                    inv['lines'].append({'product':pid,'theoretical':before,'counted':before+diff,'difference':diff,'cost_ht':pm[pid]['cost_ht']})
                    if diff:movements.append({'at':inv['at'],'warehouse':wh,'product':pid,'qty':diff,'origin':'inventory','origin_key':inv['key']})
                inventories.append(inv)
        for wh in warehouses:
            needs={}
            for pid in pm:
                if not future_qty(wh,pid,1,LAST_DAY):continue
                available=onhand[(wh,pid)]+onorder[(wh,pid)]
                safety=max(2,math.ceil(future_qty(wh,pid,day+1,day+3)*.75))
                if available-future_qty(wh,pid,day+1,day+3)<safety:
                    qty=max(3,future_qty(wh,pid,day+1,day+8)+safety-available+r.randint(0,5));needs[pid]=qty
            if needs:purchase(day,wh,needs,r.choice([1,1,2]))
    # Incidents refer to the month, with longer resolution times for more severe issues.
    tickets=[]
    topics=[('ISSUE','NORMAL','Demora al registrar un pedido'),('HELP','LOW','Consulta sobre disponibilidad de producto'),('ISSUE','HIGH','Diferencia detectada en conteo de inventario'),('ISSUE','NORMAL','Entrega de proveedor incompleta'),('ISSUE','HIGH','Intermitencia de conexión en caja'),('COM','LOW','Consulta sobre factura de cliente'),('REQUEST','LOW','Solicitud de reposición de insumos')]
    for i in range(round(127*LAST_DAY/30)):
        day=r.randint(1,LAST_DAY);wh=r.choice(warehouses);typ,severity,subject=r.choice(topics);opened=dt.datetime.fromisoformat(date(day,r.randint(8,19),r.randrange(60)));hours=r.choice([.5,1,2,4,8,24,48])*(1.5 if severity=='HIGH'else 1);closed=opened+dt.timedelta(hours=hours)
        done=closed<=dt.datetime(2026,10,LAST_DAY,23,59) and (day<LAST_DAY-2 or r.random()<.65);status=8 if done else r.choice([0,1,2,3,7])
        tickets.append({'key':'ticket:'+str(i+1),'at':opened.isoformat(sep=' '),'closed':closed.isoformat(sep=' ')if done else None,'warehouse':wh,'sede':sede_by_wh[wh],'customer':r.choice(loyal),'type':typ,'severity':severity,'subject':subject,'status':status,'hours':round(hours,2)})
    sales.sort(key=lambda s:s['at']);movements.sort(key=lambda m:m['at'])
    result={'batch':BATCH,'month':'2026-10','seed':seed,'demand_model':'site-week-hour-v2','campaigns':{str(w)+':'+str(wh):pids for (w,wh),pids in campaigns.items()},'note':'DATOS SINTÉTICOS ACADÉMICOS · NO SON OPERACIONES REALES','initial':[{'warehouse':w,'product':p,'qty':q} for (w,p),q in sorted(initial.items())], 'products':products,'customers':new_clients,'sales':sales,'open_orders':orders,'purchases':pos,'receipts':receipts,'inventories':inventories,'movements':movements,'tickets':tickets,'closing':[{'warehouse':w,'product':p,'qty':q}for(w,p),q in sorted(onhand.items())]}
    validate(result);return result
def validate(plan):
    assert plan['month']=='2026-10'
    balances=defaultdict(int,{(x['warehouse'],x['product']):x['qty'] for x in plan['initial']})
    for m in plan['movements']:
        assert m['at'].startswith('2026-10-');balances[(m['warehouse'],m['product'])]+=m['qty'];assert balances[(m['warehouse'],m['product'])]>=0
    assert all(balances[(c['warehouse'],c['product'])]==c['qty']for c in plan['closing'])
    for s in plan['sales']:
        assert s['at'].startswith('2026-10-')and all(l['gross']==l['net']+l['tax']for l in s['lines'])
    assert len({s['at'][:10]for s in plan['sales']})==LAST_DAY
    assert len({s['warehouse']for s in plan['sales']})==6
    assert len({sum(l['gross']for l in s['lines'])for s in plan['sales']})>100
    assert len(plan['inventories'])==24
def summary(plan):
    daily=Counter(s['at'][:10]for s in plan['sales'])
    return {'month':plan['month'],'invoices':len(plan['sales']),'sale_lines':sum(len(s['lines'])for s in plan['sales']),'customer_orders':len(plan['sales'])-sum(bool(s.get('partial'))for s in plan['sales'])+len(plan['open_orders']),'supplier_orders':len(plan['purchases']),'receipts':len(plan['receipts']),'supplier_invoices':len(plan['receipts']),'inventories':len(plan['inventories']),'inventory_lines':sum(len(i['lines'])for i in plan['inventories']),'stock_movements':len(plan['movements']),'tickets':len(plan['tickets']),'new_customers':len(plan['customers']),'net_cents':sum(l['net']for s in plan['sales']for l in s['lines']),'gross_cents':sum(l['gross']for s in plan['sales']for l in s['lines']),'daily_sales_min':min(daily.values()),'daily_sales_max':max(daily.values()),'closing_units':sum(c['qty']for c in plan['closing'])}
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--input',required=True,type=Path);parser.add_argument('--output',required=True,type=Path);parser.add_argument('--seed',type=int,default=20261023);a=parser.parse_args()
    p=generate(json.loads(a.input.read_text(encoding='utf-8')),a.seed);a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(p,ensure_ascii=False,separators=(',',':')),encoding='utf-8');print(json.dumps(summary(p),ensure_ascii=False,indent=2))
