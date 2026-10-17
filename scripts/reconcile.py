"""Reconcile only web orders. Does not submit charges or process historical cashier email queues."""
import argparse,json,time,urllib.request
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('--auth-file',required=True);args=parser.parse_args()
key=json.loads(Path(args.auth_file).read_text())['key']
while True:
 try:
  req=urllib.request.Request('http://127.0.0.1/dolibarr/custom/demomercadopago/worker.php?scope=web',data=b'',headers={'X-Worker-Key':key})
  with urllib.request.urlopen(req,timeout=90) as r:
   result=json.load(r)
   if not result.get('ok'):print('Conciliación web pendiente.',flush=True)
 except Exception:print('Dolibarr desconectado; se reintentará.',flush=True)
 time.sleep(15)
