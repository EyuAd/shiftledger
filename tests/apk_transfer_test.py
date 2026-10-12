"""Verify both public transfer formats and refusal of mismatched APK bytes."""
import base64
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

import bsdiff4

spec = importlib.util.spec_from_file_location('transfer', Path(__file__).parents[1] / 'scripts/apk-transfer.py')
transfer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(transfer)


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.base = self.root / 'base.apk'
        with zipfile.ZipFile(self.base, 'w') as archive:
            archive.writestr('assets/bundle', b'unchanged public application bytes' * 100)
        self.target = self.root / 'target.apk'
        self.target.write_bytes(self.base.read_bytes() + b'public-signature-block')
        self.hash = hashlib.sha256(self.target.read_bytes()).hexdigest()
        self.artifact = self.root / 'artifact.zip'
        with zipfile.ZipFile(self.artifact, 'w') as archive:
            archive.write(self.base, 'app-release-unsigned.apk')
        self.patch = self.root / 'patch.gz'
        self.output = self.root / 'result.apk'

    def binary_patch(self, **changes):
        manifest = dict(version=2, unsignedSha256=transfer.digest(self.base.read_bytes()), signedSha256=self.hash,
                        signedSize=self.target.stat().st_size,
                        delta=base64.b64encode(bsdiff4.diff(self.base.read_bytes(), self.target.read_bytes())).decode())
        manifest.update(changes)
        self.patch.write_bytes(gzip.compress(json.dumps(manifest).encode()))

    def apply(self):
        transfer.apply_patch(self.artifact, self.patch, self.output, self.hash)

    def test_zip_copy_roundtrip(self):
        transfer.create_patch(self.base, self.target, self.patch)
        self.apply()
        self.assertEqual(self.output.read_bytes(), self.target.read_bytes())

    def test_binary_roundtrip_and_checksum(self):
        self.binary_patch()
        self.apply()
        self.assertEqual(self.output.read_bytes(), self.target.read_bytes())
        self.assertEqual(self.output.with_suffix('.apk.sha256').read_text(), f'{self.hash}  result.apk\n')

    def test_binary_refuses_wrong_base(self):
        self.binary_patch(unsignedSha256='0' * 64)
        with self.assertRaisesRegex(ValueError, 'Unsigned artifact'):
            self.apply()
        self.assertFalse(self.output.exists())

    def test_binary_refuses_changed_payload(self):
        altered = self.target.read_bytes()[:-1] + b'!'
        self.binary_patch(delta=base64.b64encode(bsdiff4.diff(self.base.read_bytes(), altered)).decode())
        with self.assertRaisesRegex(ValueError, 'verified original'):
            self.apply()
        self.assertFalse(self.output.exists())

    def test_binary_refuses_wrong_output_size(self):
        self.binary_patch(signedSize=self.target.stat().st_size + 1)
        with self.assertRaisesRegex(ValueError, 'output size'):
            self.apply()

    def test_binary_refuses_unverified_expected_hash(self):
        self.binary_patch(signedSha256='0' * 64)
        with self.assertRaisesRegex(ValueError, 'independently verified'):
            self.apply()


if __name__ == '__main__':
    unittest.main()
