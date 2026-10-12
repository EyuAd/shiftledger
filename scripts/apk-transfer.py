"""Transfer a locally signed APK using unchanged bytes from its CI artifact.

The patch contains public APK bytes only, never a signing key or password.
Both the unsigned base and reconstructed signed file are checked by SHA-256.
"""
import argparse
import base64
import gzip
import hashlib
import json
import re
import struct
import zipfile
from pathlib import Path

MAX_APK_BYTES = 150 * 1024 * 1024
MAX_PATCH_BYTES = 32 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def payload_start(data, entry):
    name_size, extra_size = struct.unpack_from('<HH', data, entry.header_offset + 26)
    return entry.header_offset + 30 + name_size + extra_size


def create_patch(unsigned_path, signed_path, patch_path):
    unsigned = unsigned_path.read_bytes()
    signed = signed_path.read_bytes()
    operations = []
    cursor = 0
    with zipfile.ZipFile(unsigned_path) as original, zipfile.ZipFile(signed_path) as final:
        originals = {entry.filename: entry for entry in original.infolist()}
        for entry in sorted(final.infolist(), key=lambda item: item.header_offset):
            old = originals.get(entry.filename)
            if not old or old.compress_size != entry.compress_size or entry.compress_size == 0:
                continue
            start = payload_start(signed, entry)
            old_start = payload_start(unsigned, old)
            size = entry.compress_size
            if unsigned[old_start:old_start + size] != signed[start:start + size]:
                continue
            if start < cursor:
                raise ValueError('Overlapping ZIP entries')
            if start > cursor:
                operations.append({'data': base64.b64encode(signed[cursor:start]).decode('ascii')})
            operations.append({'offset': old_start, 'size': size})
            cursor = start + size
    operations.append({'data': base64.b64encode(signed[cursor:]).decode('ascii')})
    manifest = {
        'version': 1, 'unsignedSha256': digest(unsigned),
        'signedSha256': digest(signed), 'signedSize': len(signed),
        'operations': operations,
    }
    encoded = json.dumps(manifest, separators=(',', ':')).encode('utf-8')
    if len(encoded) > 8 * 1024 * 1024:
        # Local native builds can change ZIP payloads while retaining most bytes.
        # Use a bounded binary delta when whole-entry copying is insufficient.
        import bsdiff4
        manifest = {
            'version': 2, 'unsignedSha256': digest(unsigned),
            'signedSha256': digest(signed), 'signedSize': len(signed),
            'delta': base64.b64encode(bsdiff4.diff(unsigned, signed)).decode('ascii'),
        }
        encoded = json.dumps(manifest, separators=(',', ':')).encode('utf-8')
        if len(encoded) > MAX_PATCH_BYTES:
            raise ValueError('APK differs too much for a small transfer patch')
    patch_path.write_bytes(gzip.compress(encoded, mtime=0))
    print(f'Created {patch_path.name}: {patch_path.stat().st_size} bytes')
    print(f'Signed APK SHA-256: {manifest["signedSha256"]}')


def apply_patch(artifact_path, patch_path, output_path, expected_sha256):
    if not re.fullmatch(r'[0-9a-f]{64}', expected_sha256):
        raise ValueError('Expected SHA-256 must be 64 lowercase hexadecimal characters')
    with gzip.open(patch_path, 'rb') as source:
        encoded = source.read(MAX_PATCH_BYTES + 1)
    if len(encoded) > MAX_PATCH_BYTES:
        raise ValueError('Patch exceeds size limit')
    manifest = json.loads(encoded)
    if manifest.get('version') not in (1, 2) or manifest.get('signedSha256') != expected_sha256:
        raise ValueError('Patch does not describe the independently verified APK')
    target_size = manifest.get('signedSize')
    if type(target_size) is not int or not 0 < target_size <= MAX_APK_BYTES:
        raise ValueError('Invalid target size')
    with zipfile.ZipFile(artifact_path) as archive:
        matches = [entry for entry in archive.infolist() if Path(entry.filename).name == 'app-release-unsigned.apk']
        if len(matches) != 1 or not 0 < matches[0].file_size <= MAX_APK_BYTES:
            raise ValueError('Artifact must contain one bounded unsigned APK')
        unsigned = archive.read(matches[0])
    if digest(unsigned) != manifest.get('unsignedSha256'):
        raise ValueError('Unsigned artifact does not match the locally signed base')
    if manifest['version'] == 2:
        import bsdiff4
        delta = base64.b64decode(manifest.get('delta', ''), validate=True)
        if len(delta) < 32 or delta[:8] != b'BSDIFF40' or int.from_bytes(delta[24:32], 'little') != target_size:
            raise ValueError('Invalid binary delta output size')
        signed = bsdiff4.patch(unsigned, delta)
        if len(signed) != target_size or digest(signed) != expected_sha256:
            raise ValueError('Reconstructed APK does not match the verified original')
        write_verified(output_path, signed, expected_sha256)
        return
    operations = manifest.get('operations')
    if not isinstance(operations, list) or len(operations) > 10000:
        raise ValueError('Invalid operation count')
    signed = bytearray()
    for operation in operations:
        if set(operation) == {'data'}:
            piece = base64.b64decode(operation['data'], validate=True)
        elif set(operation) == {'offset', 'size'}:
            offset, size = operation['offset'], operation['size']
            if type(offset) is not int or type(size) is not int or offset < 0 or size <= 0 or offset + size > len(unsigned):
                raise ValueError('Invalid copy range')
            piece = unsigned[offset:offset + size]
        else:
            raise ValueError('Invalid patch operation')
        if len(signed) + len(piece) > target_size:
            raise ValueError('Patch exceeds expected output size')
        signed.extend(piece)
    if len(signed) != target_size or digest(signed) != expected_sha256:
        raise ValueError('Reconstructed APK does not match the verified original')
    write_verified(output_path, signed, expected_sha256)


def write_verified(output_path, signed, expected_sha256):
    output_path.write_bytes(signed)
    output_path.with_suffix(output_path.suffix + '.sha256').write_text(
        f'{expected_sha256}  {output_path.name}\n', encoding='ascii')
    print(f'Verified identical signed APK: {output_path.name} ({len(signed)} bytes)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    create = commands.add_parser('create')
    create.add_argument('unsigned', type=Path)
    create.add_argument('signed', type=Path)
    create.add_argument('patch', type=Path)
    apply = commands.add_parser('apply')
    apply.add_argument('artifact', type=Path)
    apply.add_argument('patch', type=Path)
    apply.add_argument('output', type=Path)
    apply.add_argument('--expected-sha256', required=True)
    arguments = parser.parse_args()
    if arguments.command == 'create':
        create_patch(arguments.unsigned, arguments.signed, arguments.patch)
    else:
        apply_patch(arguments.artifact, arguments.patch, arguments.output, arguments.expected_sha256)
