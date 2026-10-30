#!/usr/bin/env bash
set -euo pipefail
python3 - <<'PY'
import json, pathlib, subprocess
v = json.loads(pathlib.Path('infra/ubuntu/versions.json').read_text())
release = pathlib.Path('/etc/os-release').read_text()
assert 'ID=ubuntu' in release and 'VERSION_ID="' + v['ubuntu'] + '"' in release, 'Ubuntu distinto al de la VM'
assert subprocess.check_output(['node', '--version'], text=True).strip() == 'v' + v['node'], 'Node distinto al de la VM'
assert pathlib.Path('.nvmrc').read_text().strip() == v['node'], '.nvmrc no coincide con versions.json'
print('Compilación con Ubuntu ' + v['ubuntu'] + ' y Node ' + v['node'])
PY
npm ci
npm run typecheck
python3 -m unittest discover -s tests/cicd -v
npm run build
python3 scripts/cicd/package_release.py --sha "${RELEASE_SHA:?Falta RELEASE_SHA}" --output artifacts/ubuntu-release.tar.gz
