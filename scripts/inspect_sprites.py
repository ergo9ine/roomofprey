"""Audit sprite-definition records without executing native code.

Exact grammars reviewed against the guest ARM sprite loader/renderer
(Codex native read-only audit; see .analysis/opencode/review-notes.md):

- Header (SS_LoadSpriteData 0x5d7b8): u8 headerCount N; skip N raw bytes;
  then N times u8 a, u8 b followed by skipping a+b metadata bytes;
  then u8 sequenceCount. Each sequence: u8 frameCount (0 allowed).
- Plain direction (normal/alpha renderer, SS_DrawSpriteFrame 0x5d24c):
  each frame holds exactly 4 direction blocks; each direction is u8
  partCount followed by partCount 4-byte parts
  {flags:u8, image:u8, x:i8, y:i8}. Raw flags are ignored by the native
  renderer. Directions are 1-based at runtime (caller passes 1..4),
  sequences and frames 0-based; out-of-range frames reset to 0.
- Collision direction (SS_LoadSpriteDataColl 0x5d604): each direction
  holds optional collisionA then collisionB (one byte when the sentinel
  0x7f appears, else four bytes {x:i8, y:i8, widthMinus1:u8,
  heightMinus1:u8}), then u8 partCount and 4-byte parts as above.

Format selection is by exact-consumption parsing, never by name prefix:
s/_SPR_M_1_06 is collision despite its s/ prefix. Records that consume
to exact EOF under either grammar are reported; anything else keeps its
exact failing offset for further native analysis.

Image containers (s/RMT, o/_IMG_ANI_*, ...) hold PNG groups decoded by
scripts/extract_assets.py and are skipped here when they yield any image
candidate. Title pairing from TitleFrame_Initialize 0x5e23c: sprite
s/RCT with image group s/RMT (7 children); background s/RPA.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_assets as assets


APK_DEFAULT = Path(__file__).resolve().parents[1] / "roomofprey1_64bit_v6.apk"
COLLISION_SENTINEL = 0x7F

# Candidate definition records; image containers are filtered by content.
SPRITE_PREFIXES = ("s/", "os/", "c/_SPR_", "s/_SPR_")

# Native load pairs recovered from disassembly.
IMAGE_PAIR = {
    "s/RCT": "s/RMT",
}

FORMAT_VERSION = "roomofprey-sprite-audit-v2"


class SpriteError(ValueError):
    """A sprite record failed exact structural validation."""


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def s8(value: int) -> int:
    return value - 256 if value >= 128 else value


class Cursor:
    """Bounds-checked forward cursor reporting exact failing offsets."""

    def __init__(self, data: bytes) -> None:
        self.data = data
        self.pos = 0

    def need(self, size: int, what: str) -> None:
        if size < 0 or self.pos + size > len(self.data):
            raise SpriteError(f"{what}: need {size} bytes at {self.pos}, have {len(self.data)}")

    def u8(self, what: str) -> int:
        self.need(1, what)
        value = self.data[self.pos]
        self.pos += 1
        return value

    def skip(self, size: int, what: str) -> None:
        self.need(size, what)
        self.pos += size

    def take(self, size: int, what: str) -> bytes:
        self.need(size, what)
        chunk = self.data[self.pos:self.pos + size]
        self.pos += size
        return chunk


def parse_header(cursor: Cursor) -> dict[str, Any]:
    """Parse the shared SS_LoadSpriteData header; return preamble metadata."""
    count = s8(cursor.u8("header count"))
    if count < 0:
        raise SpriteError(f"negative header count {count}")
    raw_start = cursor.pos
    cursor.skip(count, "header raw bytes")
    raw_skipped = cursor.data[raw_start:cursor.pos].hex()
    preamble = []
    for i in range(count):
        pair_offset = cursor.pos
        a = cursor.u8(f"preamble pair {i} a")
        b = cursor.u8(f"preamble pair {i} b")
        cursor.skip(a + b, f"preamble pair {i} metadata")
        preamble.append({"index": i, "offset": pair_offset, "a": a, "b": b})
    seq_count = s8(cursor.u8("sequence count"))
    if seq_count < 0:
        raise SpriteError(f"negative sequence count {seq_count}")
    return {"headerCount": count, "rawSkipped": raw_skipped,
            "preamble": preamble, "sequenceCount": seq_count,
            "sequenceStart": cursor.pos}


def parse_parts(cursor: Cursor, what: str) -> list[dict[str, Any]]:
    count = cursor.u8(f"{what} part count")
    parts = []
    for i in range(count):
        raw = cursor.take(4, f"{what} part {i}")
        parts.append({"index": i, "flags": raw[0], "image": raw[1],
                      "x": s8(raw[2]), "y": s8(raw[3]), "hex": raw.hex()})
    return parts


def parse_collision_box(cursor: Cursor, what: str) -> dict[str, Any]:
    offset = cursor.pos
    first = cursor.u8(f"{what} collision byte")
    if first == COLLISION_SENTINEL:
        return {"offset": offset, "present": False, "hex": f"{first:02x}"}
    rest = cursor.take(3, f"{what} collision body")
    raw = bytes((first,)) + rest
    return {"offset": offset, "present": True, "hex": raw.hex(),
            "x": s8(raw[0]), "y": s8(raw[1]),
            "width": raw[2] + 1, "height": raw[3] + 1}


def parse_plain_direction(cursor: Cursor, what: str) -> dict[str, Any]:
    offset = cursor.pos
    parts = parse_parts(cursor, what)
    return {"offset": offset, "parts": parts}


def parse_collision_direction(cursor: Cursor, what: str) -> dict[str, Any]:
    offset = cursor.pos
    box_a = parse_collision_box(cursor, f"{what} A")
    box_b = parse_collision_box(cursor, f"{what} B")
    parts = parse_parts(cursor, what)
    return {"offset": offset, "collisionA": box_a,
            "collisionB": box_b, "parts": parts}


def parse_body(cursor: Cursor, seq_count: int, seq_start: int, collision: bool) -> list[dict[str, Any]]:
    sequences = []
    for s in range(seq_count):
        seq_offset = cursor.pos - seq_start
        frame_count = cursor.u8(f"sequence {s} frame count")
        frames = []
        for f in range(frame_count):
            directions = []
            for d in range(4):
                what = f"seq {s} frame {f} dir {d + 1}"
                if collision:
                    directions.append(parse_collision_direction(cursor, what))
                else:
                    directions.append(parse_plain_direction(cursor, what))
            frames.append({"index": f, "directions": directions})
        sequences.append({"index": s, "offset": seq_offset,
                          "frameCount": frame_count, "frames": frames})
    return sequences


def parse_sprite(data: bytes, collision: bool) -> dict[str, Any]:
    cursor = Cursor(data)
    header = parse_header(cursor)
    sequences = parse_body(cursor, header["sequenceCount"],
                           header["sequenceStart"], collision)
    header["sequences"] = sequences
    header["variant"] = "collision" if collision else "plain"
    header["endOffset"] = cursor.pos
    return header


def audit_sprite(name: str, payload: bytes, index: int, record_hash: str) -> dict[str, Any]:
    entry: dict[str, Any] = {
        "name": name,
        "recordIndex": index,
        "recordHash": record_hash,
        "byteLength": len(payload),
        "sha256": sha256(payload),
        "imageGroup": IMAGE_PAIR.get(name),
    }
    errors = {}
    for collision in (False, True):
        try:
            parsed = parse_sprite(payload, collision)
        except SpriteError as error:
            errors["collision" if collision else "plain"] = str(error)
            continue
        if parsed["endOffset"] != len(payload):
            errors["collision" if collision else "plain"] = (
                f"trailing {len(payload) - parsed['endOffset']} bytes at {parsed['endOffset']}")
            continue
        entry["status"] = "parsed-exact-eof"
        entry["variant"] = parsed["variant"]
        entry["parsed"] = parsed
        return entry
    entry["status"] = "needs-further-analysis"
    entry["parseErrors"] = errors
    return entry


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path, nargs="?",
                        default=Path(APK_DEFAULT),
                        help="Original APK, opened read-only")
    parser.add_argument("--output", type=Path,
                        default=Path("public/assets/sprites.json"))
    args = parser.parse_args()
    with zipfile.ZipFile(args.apk) as archive:
        vfs_data = archive.read(assets.VFS_ENTRY)
    with args.apk.open("rb") as stream:
        apk_digest = hashlib.file_digest(stream, "sha256").hexdigest()
    records = assets.parse_vfs(vfs_data)
    names = assets.discover_names(records)
    sprites = []
    for record in records:
        name = names.get(record.hash)
        if not name or not name.startswith(SPRITE_PREFIXES):
            continue
        if any(True for _ in assets.image_candidates(record.data)):
            continue
        sprites.append(audit_sprite(name, record.data, record.index,
                                    f"{record.hash:08x}"))
    sprites.sort(key=lambda item: item["name"])
    result = {
        "format": FORMAT_VERSION,
        "sourceApkSha256": apk_digest,
        "evidence": {
            "loader": "SS_LoadSpriteData 0x5d7b8 header; SS_DrawSpriteFrame 0x5d24c plain directions",
            "collision": "SS_LoadSpriteDataColl 0x5d604 (0x7f sentinel boxes, box width=byte2+1 height=byte3+1)",
            "pairing": "TitleFrame_Initialize 0x5e23c pairs s/RCT with s/RMT; background s/RPA",
            "anchor": "GM_CalcAnchor 0x3faa4 / DM_CalcAnchor 0x31df8",
        },
        "spriteCount": len(sprites),
        "plainCount": sum(1 for s in sprites if s.get("variant") == "plain"),
        "collisionCount": sum(1 for s in sprites if s.get("variant") == "collision"),
        "parsedExact": sum(1 for s in sprites if s["status"] == "parsed-exact-eof"),
        "sprites": sprites,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n",
                           encoding="utf-8")
    print(json.dumps({"sprites": result["spriteCount"],
                      "plain": result["plainCount"],
                      "collision": result["collisionCount"],
                      "parsedExact": result["parsedExact"],
                      "output": str(args.output)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
