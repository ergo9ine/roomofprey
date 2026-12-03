"""Shared Python asset-build primitives for Pack 2 / Pack 3 corpus builders."""
from __future__ import annotations

import hashlib
import json
import pathlib
import struct
from typing import Any

_U16_LE = struct.Struct("<H")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def s8(v: int) -> int:
    v &= 0xFF
    return v - 256 if v >= 128 else v


def s16(v: int) -> int:
    v &= 0xFFFF
    return v - 0x10000 if v >= 0x8000 else v


def decode_cp949(raw: bytes, what: str) -> str:
    try:
        return raw.decode("cp949")
    except UnicodeDecodeError as err:
        raise ValueError(f"{what}: CP949 decode failed ({err})") from err


def write_json(path: pathlib.Path, value: Any, indent: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")


def iter_csv_rows(data: bytes, what: str) -> list[bytes]:
    rows: list[bytes] = []
    pos = 0
    while pos < len(data):
        if pos + 2 > len(data):
            raise ValueError(f"{what}: truncated row size at {pos}")
        size, = _U16_LE.unpack_from(data, pos)
        pos += 2
        if pos + size > len(data):
            raise ValueError(f"{what}: row {len(rows)} overruns the record")
        rows.append(data[pos:pos + size])
        pos += size
    return rows


class CsvTable:
    """Mirror of the native CSV getters (`CSV_getByte` / `CSV_getText`) over one `d/DI_*` blob."""

    def __init__(self, data: bytes, what: str) -> None:
        self.rows: list[bytes] = iter_csv_rows(data, what)
        self.what: str = what

    def full(self, row: int) -> bytes:
        return _U16_LE.pack(len(self.rows[row])) + self.rows[row]

    def byte(self, row: int, offset: int) -> int:
        return s8(self.full(row)[offset])

    def text(self, row: int, offset: int, skip: int) -> str:
        full = self.full(row)
        pos = offset
        for _ in range(skip):
            pos += full[pos] + 1
        length = full[pos]
        if pos + 1 + length > len(full):
            raise ValueError(f"{self.what} row {row}: string {skip} overruns the row")
        return decode_cp949(full[pos + 1:pos + 1 + length], f"{self.what} row {row} str {skip}")


class Corpus:
    """Verified manifest + raw record reader for `.analysis/rop{2,3}/` extraction dumps."""

    def __init__(self, assets_dir: pathlib.Path, records_dir: pathlib.Path) -> None:
        self.assets_dir: pathlib.Path = assets_dir
        self.records_dir: pathlib.Path = records_dir
        self.manifest: dict[str, Any] = json.loads((assets_dir / "manifest.json").read_text(encoding="utf-8"))
        self.by_name: dict[str, dict[str, Any]] = {r["name"]: r for r in self.manifest["records"] if r.get("name")}
        self.apk_sha: str = self.manifest["source"]["apkSha256"]

    def raw(self, name: str) -> bytes:
        rec = self.by_name[name]
        data = (self.records_dir / f"{rec['index']:04d}-{rec['hash']}.bin").read_bytes()
        if len(data) != rec["size"] or sha256_bytes(data) != rec["sha256"]:
            raise ValueError(f"{name}: raw dump disagrees with the manifest")
        return data

    def names(self, prefix: str) -> list[str]:
        return sorted(
            (n for n in self.by_name if n.startswith(prefix)),
            key=lambda n: self.by_name[n]["index"],
        )
