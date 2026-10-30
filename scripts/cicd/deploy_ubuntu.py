#!/usr/bin/env python3
"""Update only custom/starbuckskpi in an existing Dolibarr installation."""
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

RUNTIME_KEYS = {'ubuntu', 'php', 'apache', 'mariadb', 'dolibarr'}


def unpack(archive, target, sha):
    seen = set()
    total = 0
    with tarfile.open(archive, 'r:gz') as tar:
        for item in tar:
            path = PurePosixPath(item.name)
            allowed = item.name == 'release.json' or path.parts[:2] == ('dolibarr', 'starbuckskpi')
            if not allowed or path.is_absolute() or '..' in path.parts or '\\' in item.name or item.name in seen or not item.isfile():
                raise ValueError('Entrada de paquete no permitida: ' + item.name)
            if any(p.startswith('.env') or p in ('conf.php', 'worker-key.php', 'worker-auth.json', 'runtime', 'backups') for p in path.parts):
                raise ValueError('El paquete contiene configuración privada.')
            seen.add(item.name)
            total += item.size
            if len(seen) > 10000 or total > 256 * 1024 * 1024:
                raise ValueError('Paquete demasiado grande.')
            dest = target.joinpath(*path.parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(item) as source, dest.open('xb') as out:
                shutil.copyfileobj(source, out)
            dest.chmod(0o644)
    manifest = json.loads((target / 'release.json').read_text())
    if manifest.get('schema') != 1 or manifest.get('commit') != sha:
        raise ValueError('El paquete no corresponde al commit solicitado.')
    if set(manifest.get('runtime', {})) != RUNTIME_KEYS:
        raise ValueError('Falta la declaración de versiones de Dolibarr.')
    if set(manifest.get('files', {})) != seen - {'release.json'}:
        raise ValueError('Inventario del paquete inconsistente.')
    for name, digest in manifest['files'].items():
        if hashlib.sha256((target / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Integridad inválida: ' + name)
    for name in ('reportes.php', 'core/modules/modStarbucksDashboards.class.php'):
        if not (target / 'dolibarr/starbuckskpi' / name).is_file():
            raise ValueError('Falta un componente de reportes: ' + name)
    return manifest


class Operations:
    def __init__(self, config):
        self.config = config

    def command(self, *args, **kwargs):
        return subprocess.run(args, check=True, timeout=180, **kwargs)

    def validate_runtime(self, expected):
        def output(*args):
            return subprocess.check_output(args, text=True, timeout=30).strip()
        erp, db = self.config['erp_container'], self.config['db_container']
        release = Path('/etc/os-release').read_text()
        ubuntu = re.search(r'^VERSION_ID="([^"]+)"', release, re.M)
        apache = re.search(r'Apache/([0-9.]+)', output('docker', 'exec', erp, 'apache2', '-v'))
        maria = re.search(r'Distrib ([0-9.]+)-MariaDB', output('docker', 'exec', db, 'mariadb', '--version'))
        actual = {
            'ubuntu': ubuntu.group(1) if ubuntu and re.search(r'^ID=ubuntu$', release, re.M) else '',
            'php': output('docker', 'exec', erp, 'php', '-r', 'echo PHP_VERSION;'),
            'apache': apache.group(1) if apache else '',
            'mariadb': maria.group(1) if maria else '',
            'dolibarr': output('docker', 'exec', erp, 'php', '-r', 'require "/var/www/dolibarr/htdocs/version.inc.php"; echo DOL_VERSION;'),
        }
        if actual != expected:
            mismatch = [k + ': esperado ' + str(expected.get(k)) + ', actual ' + str(v) for k, v in actual.items() if v != expected.get(k)]
            raise ValueError('Versiones distintas; no se despliega. ' + '; '.join(mismatch))

    def validate(self, stage):
        self.validate_runtime(json.loads((stage / 'release.json').read_text())['runtime'])
        erp = self.config['erp_container']
        temp = subprocess.check_output(['docker', 'exec', erp, 'mktemp', '-d', '/tmp/dolibarr-lint.XXXXXXXX'], text=True, timeout=30).strip()
        if not re.fullmatch(r'/tmp/dolibarr-lint\.[A-Za-z0-9]+', temp):
            raise ValueError('No se pudo preparar la validación PHP.')
        try:
            self.command('docker', 'cp', str(stage / 'dolibarr/starbuckskpi'), erp + ':' + temp + '/module')
            # Parse only; do not execute candidate PHP or installer SQL.
            self.command('docker', 'exec', erp, 'sh', '-c', 'find "$1" -name "*.php" -print0 | xargs -0 -n1 php -l', 'lint', temp, stdout=subprocess.DEVNULL)
        finally:
            self.command('docker', 'exec', erp, 'rm', '-rf', '--', temp)

    def backup(self, folder):
        database = self.config['database']
        if not re.fullmatch(r'[A-Za-z0-9_]+', database):
            raise ValueError('Nombre de base inválido.')
        with (folder / 'database.sql').open('xb') as out:
            self.command('docker', 'exec', self.config['db_container'], 'sh', '-c',
                         'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction --routines "$1"',
                         'backup', database, stdout=out)
        shutil.copy2(Path(self.config['htdocs']) / 'conf/conf.php', folder / 'conf.php')

    def reload(self):
        self.command('docker', 'exec', self.config['erp_container'], 'apache2ctl', 'graceful')

    def health(self):
        # Rebuild the real read-only report dataset as the web user; no login secret leaves the VM.
        php = '''define('NOLOGIN',1); define('NOSESSION',1); define('NOCSRFCHECK',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1'; $_SERVER['HTTP_HOST']='localhost';
require '/var/www/dolibarr/htdocs/main.inc.php';
require '/var/www/dolibarr/htdocs/custom/starbuckskpi/lib/reportes-datos.php';
$data=sb_rep_dataset($db,(int)$conf->entity,true);
foreach (['facturas','sedes','stock','web_pedidos'] as $key) {
 if (!isset($data[$key]['rows'])) throw new RuntimeException('Faltan datos: '.$key);
}
if (count($data['sedes']['rows'])<1) throw new RuntimeException('Sin sedes académicas');
echo "Dataset de reportes verificado\\n";'''
        self.command('docker', 'exec', '--user', 'www-data', self.config['erp_container'], 'php', '-r', php)
        with urllib.request.urlopen(self.config['erp_url'].rstrip('/') + '/', timeout=15) as response:
            if response.status != 200:
                raise RuntimeError('Dolibarr no responde.')


def deploy(config, archive, sha, operations=None):
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise ValueError('SHA inválido.')
    htdocs = Path(config['htdocs']).resolve()
    live = htdocs / 'custom/starbuckskpi'
    state = Path(config['state']).resolve()
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not (htdocs / 'conf/conf.php').is_file() or not live.is_dir() or live.is_symlink():
        raise ValueError('Se requiere el módulo de reportes y la configuración existentes.')
    ops = operations or Operations(config)
    with tempfile.TemporaryDirectory(prefix='candidate-', dir=str(state)) as temp:
        work = Path(temp)
        shutil.copyfile(archive, work / 'input.tar.gz')
        stage = work / 'code'
        stage.mkdir()
        unpack(work / 'input.tar.gz', stage, sha)
        ops.validate(stage)
        candidate = stage / 'dolibarr/starbuckskpi'
        web_user = pwd.getpwnam('www-data')
        for path in [candidate] + list(candidate.rglob('*')):
            os.chown(path, web_user.pw_uid, web_user.pw_gid)
            path.chmod(0o755 if path.is_dir() else 0o644)
        backup = state / ('backup-' + time.strftime('%Y%m%d-%H%M%S') + '-' + sha[:12])
        backup.mkdir(mode=0o700)
        ops.backup(backup)
        previous = backup / 'starbuckskpi'
        swapped = False
        try:
            shutil.move(str(live), str(previous))
            swapped = True
            shutil.move(str(candidate), str(live))
            ops.reload()
            ops.health()
        except BaseException:
            if swapped:
                if live.exists():
                    shutil.move(str(live), str(backup / 'failed-module'))
                shutil.move(str(previous), str(live))
                ops.reload()
                # Refresh the original dataset/cache after recovering its code.
                ops.health()
            raise
        (state / 'current.json').write_text(json.dumps({'commit': sha, 'backup': str(backup), 'deployed_at': time.strftime('%Y-%m-%dT%H:%M:%S%z')}) + '\n')
        print('Reportes Dolibarr actualizados: ' + sha + '\nRespaldo privado: ' + str(backup))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('sha')
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error('Use la entrada instalada por el administrador mediante sudo.')
    config = json.loads(Path('/etc/dolibarr-deploy.json').read_text())
    archive = args.archive.resolve(strict=True)
    if not archive.is_file() or Path(config['runner_home']).resolve() not in archive.parents:
        parser.error('El paquete debe estar dentro del directorio del runner.')
    with open('/run/lock/dolibarr-deploy.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        old_umask = os.umask(0o077)
        try:
            deploy(config, archive, args.sha)
        finally:
            os.umask(old_umask)


if __name__ == '__main__':
    main()
