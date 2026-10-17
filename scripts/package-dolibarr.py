import argparse
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
parser=argparse.ArgumentParser();parser.add_argument('--worker-key-file',type=Path);args=parser.parse_args()
root=Path(__file__).resolve().parents[1];src=root/'dolibarr/demomercadopago';out=root/'artifacts/module_demomercadopago-1.4.0.zip';out.parent.mkdir(exist_ok=True)
with ZipFile(out,'w',ZIP_DEFLATED) as z:
 for p in src.rglob('*'):
  if p.is_file() and p.name!='worker-key.php' and 'tests' not in p.parts and not p.name.endswith('.sh'):z.write(p,Path('demomercadopago')/p.relative_to(src))
 if args.worker_key_file:
  z.write(args.worker_key_file, 'demomercadopago/lib/worker-key.php')
print(out)
