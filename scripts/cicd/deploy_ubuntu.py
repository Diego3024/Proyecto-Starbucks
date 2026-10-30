#!/usr/bin/env python3
"""Installed by the administrator; never executed from a runner checkout as root."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import pwd
import re
import shutil
import subprocess
import tarfile
import tempfile
import time
import urllib.request

MODULES = ('starbuckskpi', 'demomercadopago')
PRIVATE_FILES = ('lib/worker-key.php',)


def unpack(archive, target, sha):
    """Reject traversal, links, special files, duplicates and unexpected content."""
    seen = set()
    total = 0
    with tarfile.open(archive, 'r:gz') as tar:
        for item in tar:
            rel = PurePosixPath(item.name)
            parts = rel.parts
            allowed = item.name == 'release.json' or (parts and parts[0] == '.output') or (len(parts) >= 2 and parts[0] == 'dolibarr' and parts[1] in MODULES)
            if not allowed or rel.is_absolute() or '..' in parts or '\\' in item.name or item.name in seen or not item.isfile():
                raise ValueError('Entrada de paquete no permitida: ' + item.name)
            if any(p.startswith('.env') or p in ('conf.php', 'worker-key.php', 'worker-auth.json', 'runtime', 'backups') for p in parts):
                raise ValueError('El paquete contiene configuración privada.')
            seen.add(item.name)
            total += item.size
            if len(seen) > 30000 or total > 1024 * 1024 * 1024:
                raise ValueError('Paquete demasiado grande.')
            dest = target.joinpath(*parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(item) as source, dest.open('xb') as out:
                shutil.copyfileobj(source, out)
            dest.chmod(0o644)
    manifest = json.loads((target / 'release.json').read_text())
    if manifest.get('schema') != 1 or manifest.get('commit') != sha:
        raise ValueError('El paquete no corresponde al commit solicitado.')
    if set(manifest.get('runtime', {})) != {'ubuntu', 'node', 'php', 'apache', 'mariadb', 'dolibarr'}:
        raise ValueError('Falta la declaración de versiones del servidor.')
    if set(manifest.get('files', {})) != seen - {'release.json'}:
        raise ValueError('Inventario del paquete inconsistente.')
    for name, digest in manifest['files'].items():
        if hashlib.sha256((target / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Integridad inválida: ' + name)
    required = ['.output/server/index.mjs'] + ['dolibarr/' + m + '/core/modules' for m in MODULES]
    if not all((target / name).exists() for name in required):
        raise ValueError('Faltan componentes de la tienda o de Dolibarr.')
    return manifest


class Operations:
    def __init__(self, config):
        self.config = config

    def command(self, *args, **kwargs):
        return subprocess.run(args, check=True, timeout=180, **kwargs)

    def validate(self, stage):
        expected = json.loads((stage / 'release.json').read_text())['runtime']
        self.validate_runtime(expected)
        # php -l parses files without executing candidate code or loading credentials.
        container = self.config['erp_container']
        temp = subprocess.check_output(['docker', 'exec', container, 'mktemp', '-d', '/tmp/starbucks-lint.XXXXXXXX'], text=True, timeout=30).strip()
        if not re.fullmatch(r'/tmp/starbucks-lint\.[A-Za-z0-9]+', temp):
            raise ValueError('No se pudo preparar la validación PHP.')
        try:
            self.command('docker', 'cp', str(stage / 'dolibarr'), container + ':' + temp + '/modules')
            self.command('docker', 'exec', container, 'sh', '-c',
                         'find "$1" -name "*.php" -print0 | xargs -0 -n1 php -l', 'lint', temp, stdout=subprocess.DEVNULL)
        finally:
            self.command('docker', 'exec', container, 'rm', '-rf', '--', temp)

    def validate_runtime(self, expected):
        def output(*args):
            return subprocess.check_output(args, text=True, timeout=30).strip()
        release = Path('/etc/os-release').read_text()
        ubuntu = re.search(r'^VERSION_ID="([^"]+)"', release, re.M)
        apache = re.search(r'Apache/([0-9.]+)', output('docker', 'exec', self.config['erp_container'], 'apache2', '-v'))
        maria = re.search(r'Distrib ([0-9.]+)-MariaDB', output('docker', 'exec', self.config['db_container'], 'mariadb', '--version'))
        core = output('docker', 'exec', self.config['erp_container'], 'php', '-r', 'require "/var/www/dolibarr/htdocs/version.inc.php"; echo DOL_VERSION;')
        actual = {'ubuntu': ubuntu.group(1) if ubuntu and re.search(r'^ID=ubuntu$', release, re.M) else '',
                  'node': output('/usr/local/bin/node', '--version').lstrip('v'),
                  'php': output('docker', 'exec', self.config['erp_container'], 'php', '-r', 'echo PHP_VERSION;'),
                  'apache': apache.group(1) if apache else '', 'mariadb': maria.group(1) if maria else '', 'dolibarr': core}
        if actual != expected:
            mismatch = [name + ': esperado ' + str(expected.get(name)) + ', actual ' + str(value) for name, value in actual.items() if value != expected.get(name)]
            raise ValueError('Versiones distintas; no se despliega. ' + '; '.join(mismatch))

    def backup(self, folder):
        # Credentials are read inside the database container, never passed to GitHub.
        db = self.config['database']
        if not re.fullmatch(r'[A-Za-z0-9_]+', db):
            raise ValueError('Nombre de base inválido.')
        with (folder / 'database.sql').open('xb') as out:
            self.command('docker', 'exec', self.config['db_container'], 'sh', '-c',
                         'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction --routines "$1"',
                         'backup', db, stdout=out)
        shutil.copy2(Path(self.config['project']) / '.env.local', folder / 'env.local')
        shutil.copy2(Path(self.config['htdocs']) / 'conf/conf.php', folder / 'conf.php')

    def stop(self):
        self.command('systemctl', 'stop', self.config['service'])

    def start(self):
        self.command('systemctl', 'start', self.config['service'])

    def health(self):
        url = self.config['base_url'].rstrip('/')
        for _ in range(20):
            try:
                with urllib.request.urlopen(url + '/', timeout=5) as response:
                    if response.status != 200:
                        raise ValueError('La portada no responde.')
                with urllib.request.urlopen(url + '/api/dolibarr/catalog', timeout=5) as response:
                    catalog = json.load(response)
                if catalog.get('status') == 'connected' and catalog.get('products'):
                    return
            except (OSError, ValueError):
                pass
            time.sleep(2)
        raise RuntimeError('El catálogo no quedó conectado; se recuperará el código anterior.')


def deploy(config, archive, sha, operations=None):
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise ValueError('SHA inválido.')
    project = Path(config['project']).resolve()
    htdocs = Path(config['htdocs']).resolve()
    state = Path(config['state']).resolve()
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not (project / '.env.local').is_file() or not (htdocs / 'conf/conf.php').is_file():
        raise ValueError('No se encontró la configuración local existente.')
    account = pwd.getpwnam(config['app_user'])
    ops = operations or Operations(config)
    with tempfile.TemporaryDirectory(prefix='candidate-', dir=str(state)) as temp:
        work = Path(temp)
        # Freeze the runner-owned input before validation; do not extract as root into its workspace.
        shutil.copyfile(archive, work / 'input.tar.gz')
        stage = work / 'code'
        stage.mkdir()
        unpack(work / 'input.tar.gz', stage, sha)
        ops.validate(stage)
        targets = [(stage / '.output', project / '.output')]
        targets += [(stage / 'dolibarr' / m, htdocs / 'custom' / m) for m in MODULES]
        for candidate, live in targets:
            if not live.is_dir() or live.is_symlink():
                raise ValueError('Destino debe ser un directorio existente: ' + str(live))
            # Existing per-VM worker keys are never shipped in an artifact or replaced.
            for private in PRIVATE_FILES if live.name in MODULES else ():
                old = live / private
                if old.exists():
                    if old.is_symlink():
                        raise ValueError('Clave local no debe ser un enlace.')
                    new = candidate / private
                    new.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(old, new)
                    os.chown(new, old.stat().st_uid, old.stat().st_gid)
            owner = account if live.name == '.output' else pwd.getpwnam('www-data')
            for path in [candidate] + list(candidate.rglob('*')):
                if path.relative_to(candidate).as_posix() not in PRIVATE_FILES:
                    os.chown(path, owner.pw_uid, owner.pw_gid)
                    path.chmod(0o755 if path.is_dir() else 0o644)
        backup = state / ('backup-' + time.strftime('%Y%m%d-%H%M%S') + '-' + sha[:12])
        backup.mkdir(mode=0o700)
        ops.backup(backup)
        swapped = []
        stopped = False
        try:
            ops.stop()
            stopped = True
            for index, (candidate, live) in enumerate(targets):
                previous = backup / ('code-' + str(index))
                shutil.move(str(live), str(previous))
                swapped.append((live, previous))
                shutil.move(str(candidate), str(live))
            ops.start()
            ops.health()
        except BaseException:
            # Restore code only. SQL, payments and stock were never modified by this script.
            if stopped:
                ops.stop()
                for index, (live, previous) in reversed(list(enumerate(swapped))):
                    if live.exists():
                        shutil.move(str(live), str(backup / ('failed-' + str(index))))
                    shutil.move(str(previous), str(live))
                ops.start()
            raise
        (state / 'current.json').write_text(json.dumps({'commit': sha, 'backup': str(backup), 'deployed_at': time.strftime('%Y-%m-%dT%H:%M:%S%z')}) + '\n')
        print('Despliegue verificado: ' + sha + '\nRespaldo privado: ' + str(backup))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('sha')
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error('Use la entrada instalada por el administrador mediante sudo.')
    config = json.loads(Path('/etc/starbucks-deploy.json').read_text())
    archive = args.archive.resolve(strict=True)
    if not archive.is_file() or Path(config['runner_home']).resolve() not in archive.parents:
        parser.error('El paquete debe estar dentro del directorio del runner.')
    with open('/run/lock/starbucks-deploy.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        old_umask = os.umask(0o077)
        try:
            deploy(config, archive, args.sha)
        finally:
            os.umask(old_umask)


if __name__ == '__main__':
    main()
