import importlib.util
import io
import json
import os
from pathlib import Path
import pwd
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SHA = 'a' * 40


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts/cicd' / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


pack = load('package_release')
deployer = load('deploy_ubuntu')


class FakeOperations:
    def __init__(self, fail_health=False, fail_backup=False):
        self.events = []
        self.fail_health = fail_health
        self.fail_backup = fail_backup

    def validate(self, stage):
        self.events.append('validate')

    def backup(self, folder):
        self.events.append('backup')
        if self.fail_backup:
            raise RuntimeError('backup failed')
        (folder / 'database.sql').write_text('backup only')

    def stop(self):
        self.events.append('stop')

    def start(self):
        self.events.append('start')

    def health(self):
        self.events.append('health')
        if self.fail_health:
            raise RuntimeError('catalog disconnected')


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        # Exercise deployment file transitions without requiring root on a CI runner.
        self.chown = patch.object(deployer.os, 'chown')
        self.chown.start()
        self.addCleanup(self.chown.stop)
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.source = self.base / 'source'
        for name in ('.output/server/index.mjs', 'dolibarr/starbuckskpi/core/modules/modTest.php', 'dolibarr/demomercadopago/core/modules/modTest.php'):
            p = self.source / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('candidate')
        (self.source / '.env.local').write_text('DO_NOT_PACKAGE=secret')
        versions = self.source / 'infra/ubuntu/versions.json'
        versions.parent.mkdir(parents=True)
        versions.write_text((ROOT / 'infra/ubuntu/versions.json').read_text())
        self.archive = self.base / 'release.tar.gz'

    def tearDown(self):
        self.temp.cleanup()

    def make_package(self):
        pack.package(self.source, SHA, self.archive)

    def target(self):
        target = self.base / 'unpacked'
        target.mkdir()
        return target

    def test_round_trip_excludes_environment(self):
        self.make_package()
        target = self.target()
        manifest = deployer.unpack(self.archive, target, SHA)
        self.assertEqual(len(manifest['files']), 3)
        self.assertFalse((target / '.env.local').exists())

    def test_refuses_private_worker_key(self):
        p = self.source / 'dolibarr/demomercadopago/lib/worker-key.php'
        p.parent.mkdir()
        p.write_text('private')
        with self.assertRaises(ValueError):
            self.make_package()

    def test_refuses_symlinks_in_build(self):
        (self.source / '.output/server/link').symlink_to(self.source / '.env.local')
        with self.assertRaises(ValueError):
            self.make_package()

    def test_refuses_wrong_commit(self):
        self.make_package()
        with self.assertRaises(ValueError):
            deployer.unpack(self.archive, self.target(), 'b' * 40)

    def test_refuses_runtime_version_mismatch(self):
        expected = json.loads((ROOT / 'infra/ubuntu/versions.json').read_text())
        config = {'erp_container': 'erp', 'db_container': 'db'}
        def output(args, **kwargs):
            if 'apache2' in args:
                return 'Server version: Apache/' + expected['apache']
            if 'mariadb' in args:
                return 'mariadb Ver 15.1 Distrib ' + expected['mariadb'] + '-MariaDB'
            if args[0] == '/usr/local/bin/node':
                return 'v' + expected['node']
            if 'echo PHP_VERSION;' in args:
                return '8.2.0'
            return expected['dolibarr']
        with patch.object(deployer.subprocess, 'check_output', side_effect=output), patch.object(Path, 'read_text', return_value='ID=ubuntu\nVERSION_ID="20.04"\n'):
            with self.assertRaisesRegex(ValueError, 'php: esperado'):
                deployer.Operations(config).validate_runtime(expected)

    def test_refuses_traversal_and_tar_links(self):
        for name, kind in (('../outside', tarfile.REGTYPE), ('.output/link', tarfile.SYMTYPE)):
            with self.subTest(name=name):
                with tarfile.open(self.archive, 'w:gz') as tar:
                    item = tarfile.TarInfo(name)
                    item.type = kind
                    item.linkname = '/etc/passwd' if kind == tarfile.SYMTYPE else ''
                    item.size = 0
                    tar.addfile(item, io.BytesIO(b''))
                with tempfile.TemporaryDirectory(dir=self.base) as temp:
                    with self.assertRaises(ValueError):
                        deployer.unpack(self.archive, Path(temp), SHA)
                self.assertFalse((self.base / 'outside').exists())

    def test_refuses_changed_content(self):
        self.make_package()
        with tarfile.open(self.archive) as tar:
            entries = [(item, tar.extractfile(item).read()) for item in tar]
        with tarfile.open(self.archive, 'w:gz') as tar:
            for item, data in entries:
                if item.name.endswith('index.mjs'):
                    data = b'tampered'
                    item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
        with self.assertRaises(ValueError):
            deployer.unpack(self.archive, self.target(), SHA)

    def live_config(self):
        project = self.base / 'live'
        htdocs = self.base / 'htdocs'
        for p in (project / '.output', htdocs / 'custom/starbuckskpi', htdocs / 'custom/demomercadopago', htdocs / 'conf'):
            p.mkdir(parents=True)
            (p / 'original').write_text('keep')
        (project / '.env.local').write_text('private env')
        (htdocs / 'conf/conf.php').write_text('private DB config')
        key = htdocs / 'custom/demomercadopago/lib/worker-key.php'
        key.parent.mkdir()
        key.write_text('private worker')
        return {'project': str(project), 'htdocs': str(htdocs), 'state': str(self.base / 'state'), 'app_user': pwd.getpwuid(os.getuid()).pw_name}

    def test_success_keeps_secrets_and_records_version(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations()
        deployer.deploy(config, self.archive, SHA, ops)
        self.assertEqual(ops.events, ['validate', 'backup', 'stop', 'start', 'health'])
        self.assertEqual(json.loads((Path(config['state']) / 'current.json').read_text())['commit'], SHA)
        self.assertEqual((Path(config['project']) / '.env.local').read_text(), 'private env')
        self.assertEqual((Path(config['htdocs']) / 'conf/conf.php').read_text(), 'private DB config')
        self.assertEqual((Path(config['htdocs']) / 'custom/demomercadopago/lib/worker-key.php').read_text(), 'private worker')

    def test_failed_health_restores_all_code(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations(fail_health=True)
        with self.assertRaises(RuntimeError):
            deployer.deploy(config, self.archive, SHA, ops)
        for path in (Path(config['project']) / '.output', Path(config['htdocs']) / 'custom/starbuckskpi', Path(config['htdocs']) / 'custom/demomercadopago'):
            self.assertEqual((path / 'original').read_text(), 'keep')
        self.assertFalse((Path(config['state']) / 'current.json').exists())
        self.assertEqual(ops.events[-2:], ['stop', 'start'])

    def test_failed_backup_does_not_stop_or_change_live_code(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations(fail_backup=True)
        with self.assertRaises(RuntimeError):
            deployer.deploy(config, self.archive, SHA, ops)
        self.assertEqual(ops.events, ['validate', 'backup'])
        self.assertEqual((Path(config['project']) / '.output/original').read_text(), 'keep')


if __name__ == '__main__':
    unittest.main()
