"""Build the RoP3 (검은방 3) served-pack JSONs into .analysis/rop3/assets.

Mirror of the RoP2 corpus tooling (.analysis/rop2/tools/maps2.py +
build_jsons2.py) re-pointed at the RoP3 extraction dump
(`.analysis/rop3/assets/manifest.json` + `.analysis/rop3/analysis/records/`)
instead of re-reading the APK. The APK itself stays a read-only input; the
VFS record grammar and the name-catalog discovery already ran unchanged
through scripts/extract_assets.py (1411 records, exact byte coverage).

Room grammar: `mf/FILE_M_%02d` is BYTE-FOR-BYTE the RoP1/RoP2 one
(50/50 exact-EOF, .analysis/rop3/PORT_PLAN.md §2) — `read_map` below is the
verbatim maps2.py parser, not a re-derivation.
SCR framing differs: 7-byte header [wCond][wFunc][d2][room][music][b5][b6]
then banks [cond][func][text] with the NUL inside the declared length
(all 221 banks exact-EOF; Interpreter_initialize @0x69094 reads cond at +7,
Map_eventSceneInfo maps SCR[3]=room, SCR[4]=music).

Outputs (all under .analysis/rop3/assets/):
  maps.json      50 mf room cores + 221 ms script banks (chunk hex + CP949)
  sprites.json   sprite/object record audit (SPR definitions carry payloadHex)
  catalogs.json  d/DI_00..10 row-framing audit (Σ u16 + 2, exact EOF)
  linked-text.json  t/T_* banks under the RoP1/RoP2 [u16 total][u16 count]
                    [u16 offsets][NUL CP949] framing (banks that parse exact)
  font.json      HNF table audit (headers + SHA-256 + RoP2 byte-identity)

CLI: python scripts/build_rop3_assets.py
Exit: 0 built / 2 extraction dump missing.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import struct
import sys
from typing import Any

_U16_LE = struct.Struct("<H")
_U16X2_LE = struct.Struct("<HH")

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / ".analysis" / "rop3" / "assets"
RECORDS = ROOT / ".analysis" / "rop3" / "analysis" / "records"
CONTENT = ROOT / ".analysis" / "rop3" / "spec-content" / "content.json"
ROP2_SRC = ROOT / ".analysis" / "rop2" / "assets"
ROP2_RECORDS = ROOT / ".analysis" / "rop2" / "analysis" / "records"


class Reader:
    def __init__(self, data: bytes, pos: int = 0) -> None:
        self.data, self.pos = data, pos

    def take(self, n: int) -> bytes:
        if self.pos + n > len(self.data):
            raise ValueError(f"short read {n}@{self.pos}")
        v = self.data[self.pos:self.pos + n]
        self.pos += n
        return v

    def u8(self) -> int:
        return self.take(1)[0]

    def u16(self) -> int:
        return _U16_LE.unpack(self.take(2))[0]

    def text8(self) -> bytes:
        return self.take(self.u8())


def read_script(reader: Reader, width: int) -> dict[str, Any]:
    start = reader.pos
    count = reader.u8()
    lengths = [(reader.u16() if width > 1 else reader.u8()) for _ in range(count)]
    if sum(lengths) > 32767:
        raise ValueError("bank exceeds int16 cumulative limit")
    chunks = []
    position = 0
    for index, length in enumerate(lengths):
        data = reader.take(length)
        chunks.append({"id": index, "position": position, "length": length, "hex": data.hex()})
        position += length
    return {"offset": start, "lengthWidth": width, "count": count,
            "length": position, "chunks": chunks}


def read_objects(reader: Reader, size: int) -> list[dict[str, Any]]:
    objects: list[dict[str, Any]] = []
    for _ in range(reader.u8()):
        start = reader.pos
        index, x, y = reader.u8(), reader.u16(), reader.u16()
        item: dict[str, Any] = {"offset": start, "resourceIndex": index, "x": x, "y": y}
        if size == 6:
            item["eventId"] = reader.u8() & 127
        objects.append(item)
    return objects


def read_map(data: bytes) -> dict[str, Any]:
    # VERBATIM RoP2 maps2.py room grammar (byte-for-byte proven on RoP3).
    reader = Reader(data)
    result: dict[str, Any] = {"musicId": reader.u8(), "imageId": reader.u8(),
                              "floor": reader.text8().decode("cp949"), "name": reader.text8().decode("cp949")}
    result["imageResources"] = list(reader.take(reader.u8()))
    result["objects"] = {key: read_objects(reader, 5) for key in ("default", "top", "bottom")}
    result["doors"] = read_objects(reader, 6)
    result["spriteResources"] = list(reader.take(reader.u8()))
    sprites = []
    for _ in range(reader.u8()):
        start = reader.pos
        resource_id, raw_x, y = reader.u8(), reader.u16(), reader.u16()
        event_id = reader.u8() if raw_x & 0x8000 else None
        sprites.append({"offset": start, "resourceId": resource_id,
                        "x": raw_x & 0x7FFF, "y": y, "eventId": event_id})
    result["sprites"] = sprites
    result["byteLength"] = len(data)
    result["consumedBytes"] = reader.pos
    if reader.pos != len(data):
        raise ValueError(f"{len(data) - reader.pos} unparsed map bytes at {reader.pos}")
    return result


def read_scene(data: bytes) -> dict[str, Any]:
    # RoP3 SCR framing: [wCond][wFunc][d2][room][music][b5][b6] then
    # cond bank, func bank, text bank (NUL stored INSIDE the declared length).
    off = 7
    banks = []
    for idx in range(2):
        width = data[idx]
        r = Reader(data, off)
        banks.append(read_script(r, width))
        off = r.pos
    r = Reader(data, off)
    count = r.u8()
    lengths = list(r.take(count))
    strings = []
    for index, length in enumerate(lengths):
        raw = r.take(length)
        if not raw.endswith(b"\x00"):
            raise ValueError(f"scene string {index} missing inline NUL")
        strings.append({"id": index, "byteLength": length,
                        "text": raw[:-1].decode("cp949")})
    consumed = r.pos
    return {"header": {"widths": list(data[0:3]), "condWidth": data[0], "funcWidth": data[1],
                       "d2": data[2], "room": data[3], "music": data[4], "b5": data[5], "b6": data[6]},
            "conditions": banks[0], "functions": banks[1],
            "strings": {"count": count, "entries": strings},
            "byteLength": len(data), "consumedBytes": consumed,
            "exactEof": consumed == len(data)}


def bank(d: bytes) -> dict[str, Any]:
    total, count = _U16X2_LE.unpack_from(d, 0)
    offs = [_U16_LE.unpack_from(d, 4 + i * 2)[0] for i in range(count)]
    entries = []
    for i in range(count):
        start = offs[i]
        end = offs[i + 1] if i + 1 < count else total
        assert start < end <= total and d[end - 1] == 0, (i,)
        entries.append({"id": i, "byteOffset": start, "size": end - start,
                        "text": d[start:end - 1].decode("cp949")})
    assert total == len(d) and offs[0] == 4 + count * 2
    return {"size": total, "count": count, "entries": entries}


def main() -> int:
    if not (SRC / "manifest.json").exists() or not RECORDS.exists():
        print("build_rop3_assets: extraction dump missing "
              "(run scripts/extract_assets.py on roomofprey3_64bit_v6.apk first)", file=sys.stderr)
        return 2
    man = json.loads((SRC / "manifest.json").read_text(encoding="utf-8"))
    apk_sha = man["source"]["apkSha256"]
    by_name = {r["name"]: r for r in man["records"] if r.get("name")}

    def raw(name: str, rec: dict[str, Any] | None = None) -> bytes:
        r = rec or by_name[name]
        f = next(RECORDS.glob(f"{r['index']:04d}-*.bin"))
        return f.read_bytes()

    maps, scenes = [], []
    for name in (n for n in by_name if n.startswith("mf/")):
        parsed = read_map(raw(name))
        parsed["path"] = name
        parsed["id"] = int(name.rsplit("_", 1)[-1])
        maps.append(parsed)
    for name in (n for n in by_name if n.startswith("ms/")):
        parsed = read_scene(raw(name))
        parsed["path"] = name
        parsed["id"] = int(name.rsplit("_", 1)[-1])
        scenes.append(parsed)
    maps.sort(key=lambda x: x["id"])
    scenes.sort(key=lambda x: x["id"])
    out = {
        "sourceApk": man["source"]["apkName"],
        "sourceSha256": apk_sha,
        "format": "roomofprey3-map-audit-v1",
        "mapCount": len(maps), "sceneCount": len(scenes),
        "maps": maps, "scenes": scenes,
        "notes": {
            "split": "RoP3 keeps RoP2's mf room-core / ms per-scene script bank split; "
                     "the mf grammar is byte-for-byte the RoP1/RoP2 one (50/50 exact-EOF)",
            "scrHeader": "RoP3 SCR header is 7 bytes [wCond][wFunc][d2][room][music][b5][b6] "
                         "(RoP2 used 8); music moved into the SCR header (Map_eventSceneInfo: "
                         "SCR[3]=room, SCR[4]=music), Interpreter_initialize @0x69094 reads cond at +7",
            "strings": "text strings store the NUL terminator inside the declared length",
            "d2": "header byte 2 roles are an open P1 item (.analysis/rop3/PORT_PLAN.md §6); "
                  "decoded verbatim, never interpreted",
        },
    }
    (SRC / "maps.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # ---- sprites audit (third-generation grammar: classification + payload only)
    sprites = []
    for name in sorted(by_name):
        pref = name.split("/", 1)[0]
        if pref not in ("s", "sno", "sao", "po", "iao", "ic", "ino"):
            continue
        r = by_name[name]
        d = raw(name, r)
        if "/SPR_" in name:
            kind = "definition"
        elif "/IMG_" in name:
            kind = "image-container"
        else:
            kind = "manager-record"
        entry = {"name": name, "recordIndex": r["index"], "recordHash": r["hash"],
                 "byteLength": len(d), "sha256": hashlib.sha256(d).hexdigest(), "kind": kind}
        if kind == "definition":
            entry["headHex"] = d[:32].hex()
            entry["payloadHex"] = d.hex()
        sprites.append(entry)
    sprites_json = {
        "format": "roomofprey3-sprite-audit-v1", "sourceApkSha256": apk_sha,
        "evidence": {
            "grammar": "THIRD generation: RoP1's SS_LoadSpriteData grammar parses 0/342 "
                       "sno definitions; SP_loadSprite is present in libroomofprey3.arm32 but "
                       "byte-differs from RoP2 (.analysis/rop3/PORT_PLAN.md §4.7). No grammar "
                       "is claimed here — records are classified by name only and definition "
                       "payloads are provided verbatim for the RoP3 sprite decoder job.",
            "families": "sno/SPR_NO_%02d 342 + sao/SPR_AO_%02d 31 + po/SPR_PO_%02d 8 "
                        "definitions; s/SPR_* 67; iao/IMG_AO + ic/IMG_CU containers; "
                        "NEW po/MGR_+po/PAR_ popup family; ino/MGR_NO_%02d object managers",
        },
        "spriteCount": len(sprites),
        "imageContainers": sum(1 for s in sprites if s["kind"] == "image-container"),
        "managerRecords": sum(1 for s in sprites if s["kind"] == "manager-record"),
        "definitions": sum(1 for s in sprites if s["kind"] == "definition"),
        "rop1GrammarExact": 0,
        "sprites": sprites,
    }
    (SRC / "sprites.json").write_text(json.dumps(sprites_json, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---- catalogs d/DI_%02d (zero-padded, 11 groups, RoP2 row framing)
    groups = {}
    for name in sorted(n for n in by_name if n.startswith("d/DI_")):
        d = raw(name)
        r = by_name[name]
        rows, pos = [], 0
        while pos < len(d):
            size, = _U16_LE.unpack_from(d, pos)
            pos += 2
            assert pos + size <= len(d), name
            rows.append({"index": len(rows), "size": size, "hex": d[pos:pos + size].hex()})
            pos += size
        assert pos == len(d), name
        groups[name[len("d/DI_"):]] = {
            "name": name, "recordIndex": r["index"], "byteLength": len(d),
            "sha256": hashlib.sha256(d).hexdigest(), "count": len(rows), "rows": rows,
        }
    (SRC / "catalogs.json").write_text(json.dumps({
        "format": "roomofprey3-catalogs-v1", "sourceApkSha256": apk_sha,
        "framing": "row start = Σ(u16 rowSize + 2), exact EOF (RoP1/RoP2 family); "
                   "row BYTES preserved verbatim (column semantics belong to the "
                   "content/roP3 catalog consumer)",
        "roles": {"00": "chars 12", "01": "profiles 100", "02": "items 174",
                  "03": "recipes 77", "04": "disAsm 142", "05": "endings 30",
                  "06": "keywords 210 (NEW getChar column)", "07": "goals 93 (NEW)",
                  "08": "room titles 45 (moved from 7)", "09": "missions 20 (NEW)",
                  "10": "timeline 118 (NEW)"},
        "groups": groups,
    }, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---- linked text banks (same framing as RoP1/RoP2 t/T_* family)
    # t/T_NET (Text bank 8, NetMenu_init @0x82574) stages like every other
    # exact-EOF bank: the NetMenu error/timeout/denied screens read it.
    banks = {}
    for name in sorted(n for n in by_name if n.startswith("t/T_")):
        try:
            b = bank(raw(name))
        except (AssertionError, ValueError):
            continue  # not this framing (e.g. T10115-style tables) — leave out
        r = by_name[name]
        b.update({"recordIndex": r["index"], "hash": r["hash"], "sha256": r["sha256"]})
        banks[name] = b
    (SRC / "linked-text.json").write_text(json.dumps({
        "format": "roomofprey3-linked-text-v1", "sourceApkSha256": apk_sha,
        "framing": "[u16 total][u16 count][u16 offsets][NUL CP949], exact EOF "
                   "(RoP1/RoP2 t/T_* family); only banks that parse exact-EOF are included",
        "banks": banks,
        "excluded": {"t/CTT+t/T10115": "font tables (see font.json + font-glyphs)"},
    }, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---- font audit (identity verdicts computed against the RoP2 dump)
    def rop2_raw(name: str) -> bytes | None:
        f = ROP2_SRC / "manifest.json"
        if not f.exists():
            return None
        m2 = json.loads(f.read_text(encoding="utf-8"))
        rec = next((x for x in m2["records"] if x.get("name") == name), None)
        if not rec:
            return None
        hit = list(ROP2_RECORDS.glob(f"{rec['index']:04d}-*.bin"))
        return hit[0].read_bytes() if hit else None

    tables = {}
    for name in ("t/HFE", "t/HFK", "t/HIT", "t/HCT", "t/CTT", "t/T10115"):
        d = raw(name)
        r = by_name[name]
        e = {"recordIndex": r["index"], "size": len(d), "sha256": hashlib.sha256(d).hexdigest()}
        if d[:3] == b"HNF":
            e["header"] = d[:9].hex(" ") if d[3] == 0 else d[:6].hex(" ")
            e["payloadLen"] = len(d) - (9 if d[3] == 0 else 6)
        o = rop2_raw(name)
        if o is not None:
            e["identicalToRoP2"] = o == d
        tables[name] = e
    t844 = rop2_raw("t/T844")
    if t844 is not None:
        tables["t/T10115"]["t844Replaces"] = {"size": len(t844), "prefixIdentical": t844 == raw("t/T10115")[:len(t844)]}
    (SRC / "font.json").write_text(json.dumps({
        "format": "roomofprey3-font-audit-v1", "sourceApkSha256": apk_sha,
        "tables": tables,
        "verdicts": {
            "composition": "RoP3 keeps the HNF containers; t/HIT and t/HCT are byte-identical "
                           "to RoP2 (same CP949->Johab index + composition head), but t/HFK "
                           "grew 7929->12813 (10x20 initial + 11x22 vowel + 5x28 final = 582 "
                           "component cells) and the composition TAIL moved from t/T844(106) to "
                           "t/T10115(148) as three tables [initialIdx 44][vowelIdx 60]"
                           "[finalIdx 44] (HF_Initialize @0x63a5c). Native fetch: "
                           "HF_DrawTextAnchorH2 @0x67d78 (see scripts/extract_rop3_font.mjs).",
            "glyphContent": "EVERY Korean component cell is redrawn vs RoP2: 0/2350 syllables "
                            "match the RoP1/RoP2 served bitmaps bit-for-bit (measured); the "
                            "HIT/HCT identity means the CODE MAPPING is shared, not the pixels.",
            "rowBytes": "raw t/HFK rows keep RoP2's (right,left) byte order per 16-bit row "
                        "(HF_DrawTextAnchorH2 @0x68848 byte0->x+8..15, @0x68880 byte1->x+0..7); "
                        "rop2NormalizeHfkRows swaps them back to the RFTK MSB-first convention.",
        },
        "renderer": {"note": "RoP3 text subsystem = HF_* (same family, renumbered); the served "
                             "glyph payload table is font-glyphs.json (public/assets3/), built by "
                             "scripts/extract_rop3_font.mjs; this JSON stays the audit."},
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps({
        "maps": len(maps), "scenes": len(scenes),
        "scenesExactEof": sum(1 for s in scenes if s["exactEof"]),
        "strings": sum(s["strings"]["count"] for s in scenes),
        "condChunks": sum(s["conditions"]["count"] for s in scenes),
        "funcChunks": sum(s["functions"]["count"] for s in scenes),
        "doors": sum(len(m["doors"]) for m in maps),
        "sprites": sum(len(m["sprites"]) for m in maps),
        "spriteRecords": sprites_json["spriteCount"],
        "catalogGroups": len(groups),
        "linkedBanks": len(banks),
        "contentPresent": CONTENT.exists(),
        "output": str(SRC),
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
