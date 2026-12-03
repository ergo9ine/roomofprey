"""Reproducibly recover browser assets from the original, read-only Android APK.

The VFS is a sequence of little-endian (name hash, byte size, payload) records.
No Android code is executed. PNG chunks and Ogg pages are checked before export.
Unknown records are preserved under .analysis, never exposed by the web server.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
import zipfile
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

VFS_ENTRY = "assets/data.vfs.mp3"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
MAX_VFS_BYTES = 128 * 1024 * 1024
MAX_IMAGE_PIXELS = 16 * 1024 * 1024

_U16_LE = struct.Struct("<H")
_U32_LE = struct.Struct("<I")
_U32X2_LE = struct.Struct("<II")
_U32_BE = struct.Struct(">I")
_PNG_IHDR = struct.Struct(">IIBBBBB")
_PACKED_HEADER = struct.Struct("<BBHH")


class FormatError(ValueError):
    """An input format failed a structural or integrity check."""


@dataclass(frozen=True)
class Record:
    index: int
    hash: int
    header_offset: int
    payload_offset: int
    data: bytes


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def name_hash(name: bytes | str) -> int:
    value = 5381
    for byte in name.encode("ascii") if isinstance(name, str) else name:
        value = ((value * 33) + byte) & 0xFFFFFFFF
    return value


def parse_vfs(data: bytes) -> list[Record]:
    """Parse every byte; reject truncated headers and oversized payloads."""
    records = []
    offset = 0
    while offset < len(data):
        if len(data) - offset < 8:
            raise FormatError(f"Truncated VFS record header at {offset}")
        hashed_name, size = _U32X2_LE.unpack_from(data, offset)
        payload_offset = offset + 8
        if size > len(data) - payload_offset:
            raise FormatError(f"VFS record {len(records)} exceeds archive bounds")
        records.append(Record(len(records), hashed_name, offset, payload_offset,
                              data[payload_offset:payload_offset + size]))
        offset = payload_offset + size
    return records


def discover_names(records: list[Record]) -> dict[int, str]:
    """Find an exact count-prefixed name catalog and verify every DJB2 hash."""
    hashes = {record.hash for record in records}
    result: dict[int, str] = {}
    for record in records:
        data = record.data
        if len(data) < 5 or data[-1] != 0:
            continue
        count = _U32_LE.unpack_from(data)[0]
        if not 1 <= count <= len(records):
            continue
        entries = data[4:-1].split(b"\0")
        if len(entries) != count:
            continue
        candidate = {}
        for entry in entries:
            if not entry or any(byte < 32 or byte > 126 for byte in entry):
                break
            hashed_name = name_hash(entry)
            if hashed_name not in hashes or hashed_name in candidate:
                break
            candidate[hashed_name] = entry.decode("ascii")
        else:
            result.update(candidate)
    return result


def parse_png(data: bytes, offset: int = 0) -> tuple[bytes, int, int]:
    """Return exactly one CRC-checked PNG, stopping only at a valid IEND."""
    if offset < 0 or data[offset:offset + 8] != PNG_SIGNATURE:
        raise FormatError("Missing PNG signature")
    start = offset
    offset += 8
    width = height = 0
    saw_idat = False
    first = True
    while offset < len(data):
        if len(data) - offset < 12:
            raise FormatError("Truncated PNG chunk header")
        length = _U32_BE.unpack_from(data, offset)[0]
        kind = data[offset + 4:offset + 8]
        if length > len(data) - offset - 12:
            raise FormatError("PNG chunk exceeds payload bounds")
        end = offset + 8 + length
        payload = data[offset + 8:end]
        expected_crc = _U32_BE.unpack_from(data, end)[0]
        if zlib.crc32(kind + payload) & 0xFFFFFFFF != expected_crc:
            raise FormatError(f"PNG {kind!r} CRC mismatch")
        if first:
            if kind != b"IHDR" or length != 13:
                raise FormatError("PNG must begin with a 13-byte IHDR")
            width, height, depth, color, compression, filtering, interlace = _PNG_IHDR.unpack(
                payload)
            valid_depths = {0: (1, 2, 4, 8, 16), 2: (8, 16), 3: (1, 2, 4, 8),
                            4: (8, 16), 6: (8, 16)}
            if not width or not height or width * height > MAX_IMAGE_PIXELS:
                raise FormatError("PNG dimensions are empty or exceed pixel limit")
            if depth not in valid_depths.get(color, ()) or compression or filtering or interlace > 1:
                raise FormatError("Unsupported PNG IHDR values")
            first = False
        elif kind == b"IHDR":
            raise FormatError("PNG contains a duplicate IHDR")
        if kind == b"IDAT":
            saw_idat = True
        offset = end + 4
        if kind == b"IEND":
            if length or not saw_idat:
                raise FormatError("PNG has invalid IEND or no image data")
            return data[start:offset], width, height
    raise FormatError("PNG is missing IEND")


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    return (_U32_BE.pack(len(payload)) + kind + payload
            + _U32_BE.pack(zlib.crc32(kind + payload) & 0xFFFFFFFF))


def strip_trns(data: bytes) -> tuple[bytes, int]:
    """Remove tRNS chunks, which native decoding discards before RGB conversion.

    Browsers honor tRNS and destroy the underlying colors (black padding in
    title s/RMT+s/RPA, white in p/RMKW and s/06 etc.), so runtime decoding
    must use these bytes. Bounds and IEND placement are validated.
    """
    if data[:8] != PNG_SIGNATURE:
        raise FormatError("Missing PNG signature")
    kept = [data[:8]]
    offset = 8
    stripped = 0
    while offset < len(data):
        if len(data) - offset < 12:
            raise FormatError("Truncated PNG chunk header")
        length = _U32_BE.unpack_from(data, offset)[0]
        kind = data[offset + 4:offset + 8]
        end = offset + 12 + length
        if end > len(data):
            raise FormatError(f"PNG {kind!r} chunk exceeds payload bounds")
        if kind == b"tRNS":
            stripped += 1
        else:
            kept.append(data[offset:end])
        if kind == b"IEND":
            if end != len(data):
                raise FormatError("PNG has trailing bytes after IEND")
            break
        offset = end
    return b"".join(kept), stripped


def rgba_png(width: int, height: int, pixels: bytes) -> bytes:
    if len(pixels) != width * height * 4:
        raise FormatError("RGBA byte count does not match dimensions")
    scanlines = b"".join(b"\0" + pixels[y * width * 4:(y + 1) * width * 4]
                         for y in range(height))
    return (PNG_SIGNATURE + png_chunk(b"IHDR", _PNG_IHDR.pack(width, height, 8, 6, 0, 0, 0))
            + png_chunk(b"IDAT", zlib.compress(scanlines, level=9)) + png_chunk(b"IEND", b""))


def decode_packed_image(data: bytes) -> tuple[bytes, int, int, dict[str, Any]]:
    """Decode the game's RGB565 palette format, enforcing exact row storage.

    Low type nibble is index depth (4 or 8). Four-bit rows use the high
    nibble first and pad odd widths. Native transparency (reviewed against
    the guest packed decoder and565 renderers): the FIRST palette entry
    equal to0xf81f (magenta) is converted to0, and the renderer skips EVERY
    resulting RGB565 zero pixel, independent of the type0x10 flag. Plain
    black (0x0000) entries are therefore also transparent.
    """
    if len(data) < 6:
        raise FormatError("Truncated packed image header")
    kind, count, width, height = _PACKED_HEADER.unpack_from(data)
    if kind not in (0x04, 0x08, 0x14, 0x18):
        raise FormatError("Unknown packed image type")
    depth = kind & 15
    count = count or 256
    if count > 1 << depth:
        raise FormatError("Palette exceeds packed index depth")
    if not width or not height or width * height > MAX_IMAGE_PIXELS:
        raise FormatError("Packed image dimensions exceed pixel limit")
    stride = (width * depth + 7) // 8
    pixel_offset = 6 + count * 2
    if pixel_offset + stride * height != len(data):
        raise FormatError("Packed image length does not match dimensions")
    palette = []
    first_magenta = None
    for index in range(count):
        color = _U16_LE.unpack_from(data, 6 + index * 2)[0]
        if color == 0xF81F and first_magenta is None:
            first_magenta = index
        red, green, blue = (color >> 11) & 31, (color >> 5) & 63, color & 31
        transparent = color == 0x0000 or index == first_magenta
        palette.append(bytes(((red << 3) | (red >> 2), (green << 2) | (green >> 4),
                              (blue << 3) | (blue >> 2), 0 if transparent else 255)))
    pixels = bytearray()
    for y in range(height):
        row = data[pixel_offset + y * stride:pixel_offset + (y + 1) * stride]
        for x in range(width):
            index = row[x] if depth == 8 else (row[x // 2] >> (4 if x % 2 == 0 else 0)) & 15
            if index >= count:
                raise FormatError("Packed image references an absent palette entry")
            pixels.extend(palette[index])
    return rgba_png(width, height, bytes(pixels)), width, height, {
        "type": kind, "paletteCount": count, "indexDepth": depth,
        "rowStride": stride, "firstMagentaIndex": first_magenta,
        "zeroSkipped": True,
    }


def parse_group(data: bytes, count_width: int) -> list[tuple[int, bytes]]:
    """Parse only fully covered length-prefixed groups; offsets are local."""
    if count_width not in (2, 4) or len(data) < count_width:
        raise FormatError("Invalid group count field")
    count = int.from_bytes(data[:count_width], "little")
    if not count or count > (len(data) - count_width) // 4:
        raise FormatError("Invalid group count")
    offset = count_width
    children = []
    for _ in range(count):
        if len(data) - offset < 4:
            raise FormatError("Truncated group length field")
        size = _U32_LE.unpack_from(data, offset)[0]
        offset += 4
        if not size or size > len(data) - offset:
            raise FormatError("Group child exceeds payload bounds")
        children.append((offset, data[offset:offset + size]))
        offset += size
    if offset != len(data):
        raise FormatError("Group has unaccounted trailing bytes")
    return children


def image_candidates(
    data: bytes,
    base_offset: int = 0,
    group_path: tuple[int, ...] = (),
    depth: int = 0,
) -> Iterator[tuple[bytes, int, int, str, int, tuple[int, ...], int, dict[str, Any] | None]]:
    """Yield proven images, preserving group order and byte provenance."""
    if depth > 8:
        raise FormatError("Image group nesting exceeds limit")
    if data[:1] in (b"\x04", b"\x08", b"\x14", b"\x18"):
        try:
            png, width, height, packed = decode_packed_image(data)
        except FormatError:
            pass
        else:
            yield png, width, height, "rgb565-indexed", base_offset, group_path, len(data), packed
            return
    for count_width in (2, 4):
        try:
            children = parse_group(data, count_width)
        except FormatError:
            continue
        for index, (offset, child) in enumerate(children):
            yield from image_candidates(child, base_offset + offset, group_path + (index,), depth + 1)
        return
    cursor = 0
    while True:
        offset = data.find(PNG_SIGNATURE, cursor)
        if offset < 0:
            return
        # A detected PNG signature with corrupt structure is an extraction error,
        # never silently exported as a plausible-looking asset.
        png, width, height = parse_png(data, offset)
        yield png, width, height, "png", base_offset + offset, group_path, len(png), None
        cursor = offset + len(png)


def validate_ogg(data: bytes) -> int:
    """Check complete Ogg page coverage, lacing bounds and page CRCs."""
    offset = pages = 0
    while offset < len(data):
        if len(data) - offset < 27 or data[offset:offset + 4] != b"OggS" or data[offset + 4] != 0:
            raise FormatError("Invalid or truncated Ogg page header")
        segments = data[offset + 26]
        header_end = offset + 27 + segments
        if header_end > len(data):
            raise FormatError("Truncated Ogg lacing table")
        page_end = header_end + sum(data[offset + 27:header_end])
        if page_end > len(data):
            raise FormatError("Ogg page payload exceeds bounds")
        page = bytearray(data[offset:page_end])
        expected = _U32_LE.unpack_from(page, 22)[0]
        page[22:26] = b"\0\0\0\0"
        crc = 0
        for byte in page:
            crc ^= byte << 24
            for _ in range(8):
                crc = ((crc << 1) ^ (0x04C11DB7 if crc & 0x80000000 else 0)) & 0xFFFFFFFF
        if crc != expected:
            raise FormatError("Ogg page CRC mismatch")
        pages += 1
        offset = page_end
    if not pages:
        raise FormatError("Empty Ogg stream")
    return pages


def extract(apk_path: Path, output_dir: Path, analysis_dir: Path) -> dict[str, Any]:
    apk_path = apk_path.resolve()
    with apk_path.open("rb") as stream:
        apk_digest = hashlib.file_digest(stream, "sha256").hexdigest()
    with zipfile.ZipFile(apk_path) as archive:
        info = archive.getinfo(VFS_ENTRY)
        if info.file_size > MAX_VFS_BYTES:
            raise FormatError("VFS exceeds extraction size limit")
        data = archive.read(info)
    records = parse_vfs(data)
    names = discover_names(records)
    image_dir = output_dir / "images"
    audio_dir = output_dir / "audio"
    record_dir = analysis_dir / "records"
    for directory in (image_dir, audio_dir, record_dir):
        directory.mkdir(parents=True, exist_ok=True)
    images: dict[str, dict] = {}
    audio = []
    record_entries = []
    formats: dict[str, int] = {}
    for record in records:
        hashed_name = f"{record.hash:08x}"
        record_name = names.get(record.hash)
        raw_name = f"{record.index:04d}-{hashed_name}.bin"
        (record_dir / raw_name).write_bytes(record.data)
        entry = {"index": record.index, "hash": hashed_name, "name": record_name,
                 "headerOffset": record.header_offset, "payloadOffset": record.payload_offset,
                 "size": len(record.data), "sha256": sha256(record.data),
                 "kind": "data", "imageIds": []}
        if record.data.startswith(b"OggS"):
            pages = validate_ogg(record.data)
            filename = f"{hashed_name}.ogg"
            (audio_dir / filename).write_bytes(record.data)
            audio.append({"id": hashed_name, "src": f"/assets/audio/{filename}",
                          "name": record_name, "recordIndex": record.index,
                          "recordHash": hashed_name, "sha256": sha256(record.data),
                          "size": len(record.data), "pages": pages})
            entry["kind"] = "ogg"
        else:
            for png, width, height, image_format, offset, path, size, packed in image_candidates(record.data):
                digest = sha256(png)
                if digest not in images:
                    filename = f"{digest}.png"
                    (image_dir / filename).write_bytes(png)
                    images[digest] = {"id": digest, "src": f"/assets/images/{filename}",
                                      "width": width, "height": height, "format": image_format,
                                      "sha256": digest, "occurrences": []}
                occurrence = {"recordIndex": record.index, "recordHash": hashed_name,
                              "recordName": record_name, "offset": offset,
                              "vfsOffset": record.payload_offset + offset, "size": size,
                              "groupPath": list(path), "sourceFormat": image_format,
                              "sourceSha256": sha256(record.data[offset:offset + size])}
                if packed:
                    occurrence["packed"] = packed
                images[digest]["occurrences"].append(occurrence)
                entry["imageIds"].append(digest)
                formats[image_format] = formats.get(image_format, 0) + 1
            if entry["imageIds"]:
                entry["kind"] = "images"
        record_entries.append(entry)
    manifest = {
        "schemaVersion": 1,
        "source": {"apkName": apk_path.name, "apkSha256": apk_digest, "vfsEntry": VFS_ENTRY,
                   "vfsSha256": sha256(data), "vfsSize": len(data)},
        "summary": {"recordCount": len(records), "namedRecordCount": len(names),
                    "coveredBytes": sum(8 + len(record.data) for record in records),
                    "imageOccurrences": sum(formats.values()), "uniqueImages": len(images),
                    "imagesBySourceFormat": formats, "audioCount": len(audio)},
        "decoder": {"png": "Original bytes; chunk bounds and CRC validated through IEND. "
                            "Runtime must treat RGB565-quantized magenta (0xF81F) as transparent "
                            "and keep black opaque (native _knlGrpCreateImagePNG/MC_grpInitContext).",
                    "rgb565-indexed": "RGB565 palette; high-nibble-first 4-bit or 8-bit indices; padded rows; "
                                      "first 0xF81F palette entry converts to zero and every RGB565 zero "
                                      "pixel is transparent, independent of type bit 0x10",
                    "ogg": "Original bytes; page bounds and CRC validated"},
        "records": record_entries, "images": list(images.values()), "audio": audio,
    }
    (output_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path, help="Original APK, opened read-only")
    parser.add_argument("--output", type=Path, default=Path("public/assets"))
    parser.add_argument("--analysis", type=Path, default=Path(".analysis"))
    args = parser.parse_args()
    manifest = extract(args.apk, args.output, args.analysis)
    print(json.dumps(manifest["summary"], indent=2))


if __name__ == "__main__":
    main()
