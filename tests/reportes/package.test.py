"""Check the portable module includes all portal assets, licenses and menu update."""
from pathlib import Path
from zipfile import ZipFile
import json, hashlib

root = Path(__file__).resolve().parents[2]
source = root / "dolibarr/starbuckskpi"
with ZipFile(root / "artifacts/module_starbuckskpi-equipo.zip") as archive:
    names = archive.namelist()
    for file in list((source / "portal").rglob("*"))+list((source / "img").rglob("*")):
        if file.is_file():
            name = "starbuckskpi/" + file.relative_to(source).as_posix()
            assert archive.read(name) == file.read_bytes(), name
    assert "starbuckskpi/lib/portal-datos.php" in names
    assert "starbuckskpi/sql/07_menu_portal.sql" in names
    assert not any(".env" in n or "worker-key" in n for n in names)
manifest=json.loads((source/'img/productos.json').read_text(encoding='utf-8'))['products']
catalog=json.loads((root/'dolibarr/demomercadopago/web-products.json').read_text(encoding='utf-8'))
expected={p['ref'] for p in catalog}|{'DEMO-CAP','DEMO-LAT','DEMO-AME','DEMO-CRO','DEMO-BRO','DEMO-GAL','DEMO-VAS','DEMO-PIN'}
assert {p['ref'] for p in manifest}==expected
assert len(manifest)==len(expected)
for item in manifest:
    assert hashlib.sha256((source/'img/products'/item['file']).read_bytes()).hexdigest()==item['sha256']
print("PASS portable assets, licenses, menu update and excluded credentials")
print('PASS all',len(expected),'catalog references have a verified product photo')
