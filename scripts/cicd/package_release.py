#!/usr/bin/env python3
"""Package only the Node build and the two versioned Dolibarr modules."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tarfile

MODULES = ('starbuckskpi', 'demomercadopago')


def private_path(path):
    return any(p.startswith('.env') or p in ('worker-key.php', 'worker-auth.json', 'conf.php', 'runtime', 'backups') for p in path.parts)


def package(root, sha, output):
    root = Path(root).resolve()
    output = Path(output).resolve()
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise ValueError('Se requiere el SHA completo del commit.')
    if not (root / '.output/server/index.mjs').is_file():
        raise ValueError('Ejecute npm run build antes de empaquetar.')
    files = {}
    for directory in ['.output'] + ['dolibarr/' + m for m in MODULES]:
        source = root / directory
        if not source.is_dir():
            raise ValueError('Falta ' + directory)
        for path in source.rglob('*'):
            rel = path.relative_to(root)
            if private_path(rel) or path.is_symlink():
                raise ValueError('Archivo privado o enlace no permitido: ' + str(rel))
            if path.is_file():
                files[rel.as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    output.parent.mkdir(parents=True, exist_ok=True)
    runtime = json.loads((root / 'infra/ubuntu/versions.json').read_text())
    manifest = json.dumps({'schema': 1, 'commit': sha, 'runtime': runtime, 'files': files}, sort_keys=True).encode()
    import io
    with tarfile.open(output, 'w:gz') as archive:
        for rel in sorted(files):
            archive.add(root / rel, arcname=rel, recursive=False)
        info = tarfile.TarInfo('release.json')
        info.size = len(manifest)
        info.mode = 0o644
        archive.addfile(info, io.BytesIO(manifest))
    print('Versión preparada: ' + sha + ' (' + str(len(files)) + ' archivos; sin .env ni SQL ejecutado)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sha', required=True)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    package(args.root, args.sha, args.output)
