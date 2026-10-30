import importlib.util
import io
import json
import os
from pathlib import Path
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

    def reload(self):
        self.events.append('reload')

    def health(self):
        self.events.append('health')
        if self.fail_health:
            self.fail_health = False
            raise RuntimeError('reports unavailable')


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.chown = patch.object(deployer.os, 'chown')
        self.chown.start()
        self.addCleanup(self.chown.stop)
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.source = self.base / 'source'
        for name in ('dolibarr/starbuckskpi/reportes.php', 'dolibarr/starbuckskpi/core/modules/modStarbucksDashboards.class.php', '.output/server/index.mjs', 'dolibarr/demomercadopago/storefront.php'):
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

    def test_round_trip_contains_only_reports(self):
        self.make_package()
        target = self.target()
        manifest = deployer.unpack(self.archive, target, SHA)
        self.assertEqual(len(manifest['files']), 2)
        self.assertFalse((target / '.env.local').exists())
        self.assertFalse((target / '.output').exists())
        self.assertFalse((target / 'dolibarr/demomercadopago').exists())

    def test_refuses_private_file_in_module(self):
        (self.source / 'dolibarr/starbuckskpi/conf.php').write_text('private')
        with self.assertRaises(ValueError):
            self.make_package()

    def test_refuses_symlinks_in_module(self):
        (self.source / 'dolibarr/starbuckskpi/link').symlink_to(self.source / '.env.local')
        with self.assertRaises(ValueError):
            self.make_package()

    def test_refuses_wrong_commit(self):
        self.make_package()
        with self.assertRaises(ValueError):
            deployer.unpack(self.archive, self.target(), 'b' * 40)

    def test_refuses_runtime_version_mismatch(self):
        expected = json.loads((ROOT / 'infra/ubuntu/versions.json').read_text())
        def output(args, **kwargs):
            if 'apache2' in args:
                return 'Server version: Apache/' + expected['apache']
            if 'mariadb' in args:
                return 'mariadb Ver 15.1 Distrib ' + expected['mariadb'] + '-MariaDB'
            if 'echo PHP_VERSION;' in args:
                return '8.2.0'
            return expected['dolibarr']
        with patch.object(deployer.subprocess, 'check_output', side_effect=output), patch.object(Path, 'read_text', return_value='ID=ubuntu\nVERSION_ID="20.04"\n'):
            with self.assertRaisesRegex(ValueError, 'php: esperado'):
                deployer.Operations({'erp_container': 'erp', 'db_container': 'db'}).validate_runtime(expected)

    def test_refuses_traversal_links_and_storefront_content(self):
        for name, kind in (('../outside', tarfile.REGTYPE), ('dolibarr/starbuckskpi/link', tarfile.SYMTYPE), ('.output/server/index.mjs', tarfile.REGTYPE), ('dolibarr/demomercadopago/storefront.php', tarfile.REGTYPE)):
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
                if item.name.endswith('reportes.php'):
                    data = b'tampered'
                    item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
        with self.assertRaises(ValueError):
            deployer.unpack(self.archive, self.target(), SHA)

    def live_config(self):
        htdocs = self.base / 'htdocs'
        for p in (htdocs / 'custom/starbuckskpi', htdocs / 'custom/demomercadopago', htdocs / 'conf', self.base / 'storefront/.output'):
            p.mkdir(parents=True)
            (p / 'original').write_text('keep')
        (htdocs / 'conf/conf.php').write_text('private DB config')
        (self.base / 'storefront/.env.local').write_text('private storefront env')
        return {'htdocs': str(htdocs), 'state': str(self.base / 'state')}

    def assert_storefront_unchanged(self, config):
        self.assertEqual((self.base / 'storefront/.output/original').read_text(), 'keep')
        self.assertEqual((self.base / 'storefront/.env.local').read_text(), 'private storefront env')
        self.assertEqual((Path(config['htdocs']) / 'custom/demomercadopago/original').read_text(), 'keep')
        self.assertEqual((Path(config['htdocs']) / 'conf/conf.php').read_text(), 'private DB config')

    def test_success_updates_only_reporting_module(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations()
        deployer.deploy(config, self.archive, SHA, ops)
        self.assertEqual(ops.events, ['validate', 'backup', 'reload', 'health'])
        self.assertEqual(json.loads((Path(config['state']) / 'current.json').read_text())['commit'], SHA)
        self.assert_storefront_unchanged(config)

    def test_failed_health_restores_original_report_module(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations(fail_health=True)
        with self.assertRaises(RuntimeError):
            deployer.deploy(config, self.archive, SHA, ops)
        self.assertEqual((Path(config['htdocs']) / 'custom/starbuckskpi/original').read_text(), 'keep')
        self.assertFalse((Path(config['state']) / 'current.json').exists())
        self.assertEqual(ops.events[-2:], ['reload', 'health'])
        self.assert_storefront_unchanged(config)

    def test_failed_backup_does_not_change_report_code(self):
        self.make_package()
        config = self.live_config()
        ops = FakeOperations(fail_backup=True)
        with self.assertRaises(RuntimeError):
            deployer.deploy(config, self.archive, SHA, ops)
        self.assertEqual(ops.events, ['validate', 'backup'])
        self.assertEqual((Path(config['htdocs']) / 'custom/starbuckskpi/original').read_text(), 'keep')
        self.assert_storefront_unchanged(config)


if __name__ == '__main__':
    unittest.main()
