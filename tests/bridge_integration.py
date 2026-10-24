"""Safe local integration check: creates/cancels one draft. Never calls Mercado Pago."""
import json, uuid, urllib.request, urllib.error
from pathlib import Path
root=Path(__file__).resolve().parents[1]
cfg=dict(line.split('=',1) for line in (root/'.env.local').read_text().splitlines() if '=' in line and not line.startswith('#'))
checks=[]
def call(resource, body=None):
 req=urllib.request.Request(cfg['DOLIBARR_BRIDGE_URL']+'?resource='+resource, data=None if body is None else json.dumps(body).encode(),headers={'X-Starbucks-Key':cfg['DOLIBARR_BRIDGE_KEY'],'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(req,timeout=30) as r:return r.status,json.load(r)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
def check(value,label):
 if not value:raise AssertionError(label)
 checks.append(label)
def stock():return {p['ref']:p['stock'] for p in call('catalog')[1]['products']}
before=stock();cap=None
try:
 body={'requestKey':uuid.uuid4().hex,'name':'Verificación técnica web (sin cobrar)','email':'integration-test@example.invalid','items':[{'ref':'BEB-CAPPUCCINO','quantity':1,'price':0.01},{'ref':'PRUEBA-YAPE-1SOL','quantity':1,'price':0.01}],'total':0.01}
 status,q=call('orders',body)
 check(status==201,'Native multi-line draft created')
 cap=q['checkout'];check(q['amountCents']==1840,'ERP prices override client-supplied prices')
 check(q['status']=='pending' and q['canPay'] and q['invoiceRef'] is None,'Draft is not reported as paid')
 check(len(q['items'])==2,'Both products are linked')
 after=stock();check(after['BEB-CAPPUCCINO']==before['BEB-CAPPUCCINO']-1 and after['PRUEBA-YAPE-1SOL']==before['PRUEBA-YAPE-1SOL']-1,'Availability includes reservations')
 _,replay=call('orders',body);check(replay['orderRef']==q['orderRef'] and replay['checkout']==cap,'Request replay creates no duplicate order')
 changed={**body,'items':[{'ref':'PRUEBA-YAPE-1SOL','quantity':3}]};check(call('orders',changed)[0]==422,'Idempotency key cannot change cart')
 too_many={**body,'requestKey':uuid.uuid4().hex,'items':[{'ref':'BEB-CAPPUCCINO','quantity':int(before['BEB-CAPPUCCINO'])}]};check(call('orders',too_many)[0]==422,'Reserved units cannot be sold again')
 check(call('order',{'checkout':'0'*64})[0]==422,'Unknown checkout cannot read orders')
 # Invalid token is rejected locally, before preflight/network/charge.
 _,no_pay=call('pay',{'checkout':cap,'phone':'999999999','mpToken':'bad'})
 check(no_pay['status']=='pending' and no_pay['canPay'] and no_pay['paymentId'] is None,'Invalid authorization cannot approve a purchase')
 check(call('cancel',{'checkout':cap})[0]==200,'Unpaid draft cancellation releases the reservation')
 check(stock()==before,'Physical inventory unchanged after unpaid integration check')
 print(json.dumps({'checks_passed':len(checks),'draft_reference':q['orderRef'],'amount_cents':q['amountCents'],'actual_money_charged':False,'checks':checks},ensure_ascii=False,indent=2))
finally:
 if cap:call('cancel',{'checkout':cap})
