"""Check the portable module includes all portal assets, licenses and menu update."""
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[2]
source = root / "dolibarr/starbuckskpi"
with ZipFile(root / "artifacts/module_starbuckskpi-equipo.zip") as archive:
    names = archive.namelist()
    for file in (source / "portal").rglob("*"):
        if file.is_file():
            name = "starbuckskpi/" + file.relative_to(source).as_posix()
            assert archive.read(name) == file.read_bytes(), name
    assert "starbuckskpi/lib/portal-datos.php" in names
    assert "starbuckskpi/sql/07_menu_portal.sql" in names
    assert not any(".env" in n or "worker-key" in n for n in names)
print("PASS portable assets, licenses, menu update and excluded credentials")
