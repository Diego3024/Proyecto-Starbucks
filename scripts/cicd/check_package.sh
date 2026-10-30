#!/usr/bin/env bash
set -euo pipefail
grep 'VERSION_ID="20.04"' /etc/os-release
python3 -m unittest discover -s tests/cicd -v
python3 scripts/cicd/package_release.py --sha "${RELEASE_SHA:?Falta RELEASE_SHA}" --output artifacts/dolibarr-reportes.tar.gz
