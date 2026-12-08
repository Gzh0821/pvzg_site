import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('privacy', Path(__file__).with_name('validate-release-privacy.py'))
privacy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(privacy)


class ReleasePrivacyTest(unittest.TestCase):
    def package(self, name, data):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        output = Path(directory.name) / 'release.zip'
        with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(name, data)
        return output

    def test_accepts_neutral_windows_and_macos_metadata(self):
        for name in ('pvzge.exe', 'pvzge.app/Contents/MacOS/pvzge'):
            privacy.validate_package(self.package(name, b'MZ\0nest\0/cargo/registry/source.rs'))

    def test_rejects_plain_and_utf16_identity_across_chunk_boundary(self):
        for encoding in ('utf-8', 'utf-16le'):
            marker = 'LingMo'.encode(encoding)
            data = b'\0' * (1024 * 1024 - 2) + marker
            with self.assertRaises(ValueError):
                privacy.validate_package(self.package('pvzge.exe', data))

    def test_rejects_home_paths_and_retired_native_author(self):
        for value in ('/Users/builder/.cargo/source.rs', 'C:\\Users\\builder\\project', 'lmyy'):
            with self.assertRaises(ValueError):
                privacy.validate_package(self.package('pvzge.app/Contents/MacOS/pvzge', value.encode()))

    def test_rejects_package_without_executable(self):
        with self.assertRaises(ValueError):
            privacy.validate_package(self.package('README.md', b'download'))


if __name__ == '__main__':
    unittest.main()
