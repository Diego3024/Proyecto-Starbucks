"""Create a portable ZIP of the reporting module (no database or secrets)."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[2]
source = root / 'dolibarr/starbuckskpi'
output = root / 'artifacts/module_starbuckskpi-equipo.zip'
output.parent.mkdir(exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for path in sorted(source.rglob('*')):
        if path.is_file() and (path.suffix in {'.php', '.css', '.json', '.md', '.js', '.png', '.jpg', '.webp'} or 'LICENSE' in path.name or path.name in ('07_menu_portal.sql', '08_menu_anticipar.sql')):
            archive.write(path, Path('starbuckskpi') / path.relative_to(source))
print(output)
