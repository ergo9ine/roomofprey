"""Read game maps and bytecode containers from the APK without executing native code.

Layouts are recovered from Script_Init, loadResource, loadObject, loadEvtObj,
and EventMgr_setEvent in the guest ARM library. Uninterpreted opcodes remain raw.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
import zipfile
from pathlib import Path
from typing import Any

_U16_LE = struct.Struct('<H')
_U32_LE = struct.Struct('<I')
_U32X2_LE = struct.Struct('<II')


def djb2(name: bytes) -> int:
    value = 5381
    for byte in name:
        value = (value * 33 + byte) & 0xFFFFFFFF
    return value


class Reader:
    def __init__(self, data: bytes) -> None:
        self.data = data
        self.pos = 0

    def take(self, length: int) -> bytes:
        if length < 0 or self.pos + length > len(self.data):
            raise ValueError(f"Read {length} at {self.pos} exceeds {len(self.data)}")
        result = self.data[self.pos:self.pos + length]
        self.pos += length
        return result

    def u8(self) -> int:
        return self.take(1)[0]

    def u16(self) -> int:
        return _U16_LE.unpack(self.take(2))[0]

    def text8(self) -> str:
        return self.take(self.u8()).decode('cp949')


def read_script(reader: Reader, width: int) -> dict[str, Any]:
    start = reader.pos
    count = reader.u8()
    lengths = [(reader.u16() if width == 2 else reader.u8()) for _ in range(count)]
    if sum(lengths) > 32767:
        raise ValueError('Native Script stores signed int16 cumulative positions')
    data_start = reader.pos
    chunks = []
    position = 0
    for index, length in enumerate(lengths):
        data = reader.take(length)
        chunks.append({'id': index, 'position': position, 'length': length,
                       'hex': data.hex()})
        position += length
    return {'offset': start, 'dataOffset': data_start, 'lengthWidth': width,
            'count': count, 'length': position, 'chunks': chunks}


def read_objects(reader: Reader, size: int) -> list[dict[str, Any]]:
    objects: list[dict[str, Any]] = []
    for _ in range(reader.u8()):
        start = reader.pos
        index, x, y = reader.u8(), reader.u16(), reader.u16()
        item: dict[str, Any] = {'offset': start, 'resourceIndex': index, 'x': x, 'y': y}
        if size == 6:
            item['eventId'] = reader.u8() & 127
        objects.append(item)
    return objects


def read_map(data: bytes) -> dict[str, Any]:
    reader = Reader(data)
    result: dict[str, Any] = {'musicId': reader.u8(), 'imageId': reader.u8(),
                              'floor': reader.text8(), 'name': reader.text8()}
    result['imageResources'] = list(reader.take(reader.u8()))
    result['objects'] = {key: read_objects(reader, 5)
                         for key in ('default', 'top', 'bottom')}
    result['doors'] = read_objects(reader, 6)
    result['spriteResources'] = list(reader.take(reader.u8()))
    sprites = []
    for _ in range(reader.u8()):
        start = reader.pos
        resource_id, raw_x, y = reader.u8(), reader.u16(), reader.u16()
        event_id = reader.u8() if raw_x & 0x8000 else None
        sprites.append({'offset': start, 'resourceId': resource_id,
                        'x': raw_x & 0x7FFF, 'y': y, 'eventId': event_id})
    result['sprites'] = sprites
    result['conditions'] = read_script(reader, 1)
    result['functions'] = read_script(reader, 2)
    text_start = reader.pos
    count = reader.u8()
    lengths = list(reader.take(count))
    strings = []
    for index, length in enumerate(lengths):
        start = reader.pos
        raw = reader.take(length)
        terminator = reader.u8()
        if terminator != 0:
            raise ValueError(f'Expected NUL text terminator at {reader.pos - 1}')
        strings.append({'id': index, 'offset': start, 'byteLength': length,
                        'text': raw.decode('cp949')})
    result['strings'] = {'offset': text_start, 'count': count, 'entries': strings}
    result['byteLength'] = len(data)
    result['consumedBytes'] = reader.pos
    if reader.pos != len(data):
        raise ValueError(f'{len(data)-reader.pos} unparsed map bytes at {reader.pos}')
    return result


def read_apk(apk: Path) -> dict[str, Any]:
    with zipfile.ZipFile(apk) as archive:
        data = archive.read('assets/data.vfs.mp3')
    records = {}
    reader = Reader(data)
    while reader.pos < len(data):
        file_hash, length = _U32X2_LE.unpack(reader.take(8))
        records[file_hash] = reader.take(length)
    catalog = records[0xBC909D54]
    count, = _U32_LE.unpack_from(catalog)
    names = catalog[4:].split(b'\0')
    if names.pop() != b'' or len(names) != count:
        raise ValueError('Invalid filename catalog')
    maps = []
    for name in names:
        if name.startswith(b'mf/'):
            parsed = read_map(records[djb2(name)])
            parsed['path'] = name.decode('ascii')
            parsed['id'] = int(name.rsplit(b'_', 1)[-1])
            maps.append(parsed)
    maps.sort(key=lambda item: item['id'])
    return {'sourceApk': apk.name, 'sourceSha256': hashlib.sha256(apk.read_bytes()).hexdigest(),
            'format': 'roomofprey-map-audit-v1', 'mapCount': len(maps), 'maps': maps}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('--output', type=Path, default=Path('.analysis/script-audit/maps.json'))
    args = parser.parse_args()
    result = read_apk(args.apk)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'maps': result['mapCount'],
                      'strings': sum(m['strings']['count'] for m in result['maps']),
                      'conditionChunks': sum(m['conditions']['count'] for m in result['maps']),
                      'functionChunks': sum(m['functions']['count'] for m in result['maps']),
                      'output': str(args.output)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
