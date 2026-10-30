#!/usr/bin/env python3
"""Install a reviewed Dolibarr-only deployer; no runner registration or deployment."""
import argparse
import json
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import urllib.parse


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--erp-url', required=True)
    parser.add_argument('--htdocs', type=Path, default=Path('/var/www/dolibarr/htdocs'))
    parser.add_argument('--update', action='store_true')
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error('Ejecute con sudo después de revisar el código.')
    htdocs = args.htdocs.resolve(strict=True)
    url = urllib.parse.urlsplit(args.erp_url)
    if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.query or url.fragment:
        parser.error('--erp-url debe apuntar a Dolibarr, sin claves ni parámetros.')
    if not (htdocs / 'conf/conf.php').is_file() or not (htdocs / 'custom/starbuckskpi/reportes.php').is_file():
        parser.error('Se requiere una instalación operativa de reportes Dolibarr.')
    config_file = Path('/etc/dolibarr-deploy.json')
    if config_file.exists() and not args.update:
        parser.error('Ya existe configuración; revísela antes de usar --update.')
    if not shutil.which('docker') or not shutil.which('visudo'):
        parser.error('Se requieren Docker y sudo/visudo existentes.')
    for container in ('starbucks-erp', 'starbucks-db'):
        subprocess.run(['docker', 'inspect', container], check=True, stdout=subprocess.DEVNULL)
    database = subprocess.check_output(['docker', 'exec', 'starbucks-erp', 'php', '-r',
        'require "/var/www/dolibarr/htdocs/conf/conf.php"; echo $dolibarr_main_db_name;'], text=True, timeout=30).strip()
    runner_home = Path('/var/lib/dolibarr-ci')
    try:
        runner = pwd.getpwnam('dolibarr-ci')
        if Path(runner.pw_dir) != runner_home or runner.pw_uid == 0:
            parser.error('La cuenta dolibarr-ci no coincide con la cuenta dedicada esperada.')
    except KeyError:
        subprocess.run(['useradd', '--system', '--create-home', '--home-dir', str(runner_home), '--shell', '/bin/bash', 'dolibarr-ci'], check=True)
    runner_home.chmod(0o700)
    config = {'htdocs': str(htdocs), 'erp_url': args.erp_url.rstrip('/'), 'state': '/opt/dolibarr-cicd',
              'erp_container': 'starbucks-erp', 'db_container': 'starbucks-db',
              'database': database, 'runner_home': str(runner_home)}
    config_file.write_text(json.dumps(config, indent=2) + '\n')
    config_file.chmod(0o600)
    lib = Path('/usr/local/lib/dolibarr-cicd')
    lib.mkdir(parents=True, exist_ok=True)
    lib.chmod(0o755)
    dest = lib / 'deploy_ubuntu.py'
    shutil.copyfile(Path(__file__).with_name('deploy_ubuntu.py'), dest)
    os.chown(dest, 0, 0)
    dest.chmod(0o644)
    wrapper = Path('/usr/local/sbin/dolibarr-deploy')
    wrapper.write_text('#!/bin/sh\nexec /usr/bin/python3 /usr/local/lib/dolibarr-cicd/deploy_ubuntu.py "$@"\n')
    os.chown(wrapper, 0, 0)
    wrapper.chmod(0o755)
    candidate = Path('/etc/sudoers.d/.dolibarr-deploy-candidate')
    candidate.write_text('dolibarr-ci ALL=(root) NOPASSWD: /usr/local/sbin/dolibarr-deploy *\n')
    candidate.chmod(0o440)
    subprocess.run(['visudo', '-cf', str(candidate)], check=True)
    os.replace(candidate, '/etc/sudoers.d/dolibarr-deploy')
    print('Ayudante Dolibarr instalado; aplicación sin cambios y runner aún sin registrar.')


if __name__ == '__main__':
    main()
