#!/usr/bin/env python3
"""One-time installation after review; does not register a runner or deploy code."""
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
    parser.add_argument('--project', type=Path, required=True)
    parser.add_argument('--app-user', required=True)
    parser.add_argument('--base-url', required=True)
    parser.add_argument('--htdocs', type=Path, default=Path('/var/www/dolibarr/htdocs'))
    parser.add_argument('--update', action='store_true', help='Actualizar una instalación de este ayudante después de revisarla')
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error('Ejecute con sudo después de revisar el código.')
    project, htdocs = args.project.resolve(strict=True), args.htdocs.resolve(strict=True)
    account = pwd.getpwnam(args.app_user)
    url = urllib.parse.urlsplit(args.base_url)
    if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.query or url.fragment or url.path not in ('', '/'):
        parser.error('--base-url debe ser el origen de la tienda, sin claves ni rutas.')
    if not (project / '.env.local').is_file() or not (project / '.output/server/index.mjs').is_file() or not (htdocs / 'conf/conf.php').is_file():
        parser.error('Se requiere una instalación ya operativa de la tienda y Dolibarr.')
    config_file = Path('/etc/starbucks-deploy.json')
    if config_file.exists() and not args.update:
        parser.error('Ya existe configuración; revísela y use --update si corresponde.')
    if not shutil.which('docker') or not shutil.which('visudo'):
        parser.error('Se requieren Docker y sudo/visudo existentes.')
    subprocess.run(['systemctl', 'is-active', '--quiet', 'starbucks-web'], check=True)
    for container in ('starbucks-erp', 'starbucks-db'):
        subprocess.run(['docker', 'inspect', container], check=True, stdout=subprocess.DEVNULL)
    # Read just the database name; passwords remain in the local PHP configuration.
    database = subprocess.check_output(['docker', 'exec', 'starbucks-erp', 'php', '-r',
        'require "/var/www/dolibarr/htdocs/conf/conf.php"; echo $dolibarr_main_db_name;'], text=True, timeout=30).strip()
    runner_home = Path('/var/lib/starbucks-ci')
    try:
        runner = pwd.getpwnam('starbucks-ci')
        if Path(runner.pw_dir) != runner_home or runner.pw_uid == 0:
            parser.error('La cuenta starbucks-ci existente no coincide con la cuenta dedicada esperada.')
    except KeyError:
        subprocess.run(['useradd', '--system', '--create-home', '--home-dir', str(runner_home), '--shell', '/bin/bash', 'starbucks-ci'], check=True)
        runner = pwd.getpwnam('starbucks-ci')
    runner_home.chmod(0o700)
    config = {'project': str(project), 'htdocs': str(htdocs), 'app_user': account.pw_name,
              'base_url': args.base_url.rstrip('/'), 'state': '/opt/starbucks/deploy',
              'service': 'starbucks-web', 'erp_container': 'starbucks-erp',
              'db_container': 'starbucks-db', 'database': database, 'runner_home': str(runner_home)}
    config_file.write_text(json.dumps(config, indent=2) + '\n')
    config_file.chmod(0o600)
    lib = Path('/usr/local/lib/starbucks')
    lib.mkdir(parents=True, exist_ok=True)
    lib.chmod(0o755)
    dest = lib / 'deploy_ubuntu.py'
    shutil.copyfile(Path(__file__).with_name('deploy_ubuntu.py'), dest)
    os.chown(dest, 0, 0)
    dest.chmod(0o644)
    wrapper = Path('/usr/local/sbin/starbucks-deploy')
    wrapper.write_text('#!/bin/sh\nexec /usr/bin/python3 /usr/local/lib/starbucks/deploy_ubuntu.py "$@"\n')
    os.chown(wrapper, 0, 0)
    wrapper.chmod(0o755)
    rule = Path('/etc/sudoers.d/starbucks-deploy')
    candidate = Path('/etc/sudoers.d/.starbucks-deploy-candidate')
    candidate.write_text('starbucks-ci ALL=(root) NOPASSWD: /usr/local/sbin/starbucks-deploy *\n')
    candidate.chmod(0o440)
    subprocess.run(['visudo', '-cf', str(candidate)], check=True)
    os.replace(candidate, rule)
    print('Ayudante instalado; no se actualizó la aplicación ni se registró el runner.')
    print('Siguiente paso del administrador: registrar el runner como starbucks-ci, etiqueta starbucks-ubuntu.')


if __name__ == '__main__':
    main()
