"""Reject desktop packages containing retired maintainer identities or home paths."""
import sys
import zipfile


MARKERS = ('gaozih', 'Gzh0821', 'LingMo', 'lmyy', '/Users/', '\\Users\\')
PATTERNS = tuple(value.encode(encoding) for value in MARKERS
                 for encoding in ('utf-8', 'utf-16le'))
OVERLAP = max(map(len, PATTERNS)) - 1


def validate_package(path):
    binaries = 0
    with zipfile.ZipFile(path) as archive:
        for member in archive.infolist():
            if member.is_dir() or member.filename.startswith('__MACOSX/'):
                continue
            if not (member.filename.endswith('.exe') or '/Contents/MacOS/' in member.filename):
                continue
            binaries += 1
            tail = b''
            with archive.open(member) as stream:
                while chunk := stream.read(1024 * 1024):
                    data = tail + chunk
                    if any(pattern in data for pattern in PATTERNS):
                        raise ValueError(f'{member.filename}: personal identity or build home path found')
                    tail = data[-OVERLAP:]
    if not binaries:
        raise ValueError('No desktop executable found in the release package')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('Usage: validate-release-privacy.py PACKAGE.zip [...]')
    for filename in sys.argv[1:]:
        validate_package(filename)
        print(f'Privacy check passed: {filename}')
