"""Rebuild the RoP2 (검은방 2) analysis corpus from the original, read-only APK.

Recreates everything `scripts/stage-rop2-pack.mjs` and the pack-2 tests read
from `.analysis/rop2/` (the original `.analysis/rop2/tools/maps2.py` /
`build_jsons2.py` / `disasm2.py` pipeline was gitignored and lost). Nothing
here is hand-typed game data: every JSON field is decoded from APK bytes, and
the blend tables are produced by EXECUTING the shipped ARM32 builder.

Steps (all outputs gitignored, all regenerable):
  1. VFS extraction      scripts/extract_assets.py on roomofprey2_64bit_v6.apk
                         -> .analysis/rop2/assets/{manifest.json,images/,audio/}
                         -> .analysis/rop2/analysis/records/NNNN-hash.bin
  2. native guest        assets/guest/libroomofprey2.arm32 (+ the VFS copy)
                         -> .analysis/rop2/native/assets/
  3. maps.json           47 `mf/FILE_M_%02d` room cores (the RoP1 room grammar,
                         shared verbatim with scripts/build_rop3_assets.py) +
                         156 `ms/SCR_M_%02d` scene banks. SCR framing:
                         8-byte header [wCond][wFunc][wText][scene][music]
                         [fgi u16LE][b7], then the cond bank and the func bank
                         ([u8 count][u8|u16 lengths][chunks], width 0 only on
                         an empty bank - SCR_M_99's function table), then the
                         text bank [u8 count][u8 lengths][CP949 + NUL inside
                         the declared length]. All 156 banks walk to exact EOF.
                         (Map_eventSceneInfo @0x5de70: byte 3 -> mapState+0x20 +
                         _iMapTitleIdx, sxtb byte 4 -> EventMgr_setPlayBg, byte 5
                         -> Map_setFgi unless 0xFF, byte 6 -> mapState+0x24,
                         byte 7 -> _iMiniMapIdx; `fgi` keeps the u16LE(5)
                         reading the item-save audit pins, b5/b6 are the bytes.)
  4. sprites.json        351 SPR definitions (sno/sao/s) + 109 image-only
                         containers (iao/ic); `ino`/`i` containers stay in the
                         manifest. stage-rop2-pack.mjs attaches payloadHex.
  5. catalogs.json       d/DI_0..7 row framing (Σ u16 rowSize + 2, exact EOF).
  6. linked-text.json    t/T_* [u16 total][u16 count][u16 offsets][NUL CP949]
                         banks (T_MINI -> minigames.json; T_SKT net prompts and
                         the T844 font tail are left out, as in the original).
  7. minigames.json      t/T_MINI popup-card bank.
  8. font.json           HNF table audit (headers, payload lengths, SHA-256)
                         with byte-identity verdicts computed against the RoP1
                         APK's t/RFT* records when roomofprey1_64bit_v6.apk is
                         present.
  9. spec-content/content.json
                         serve-ready catalogs decoded with the native CSV
                         getters' exact (group, row, byteOffset, stringIndex)
                         arguments (ItemData_* @0x56774..0x56bcc, GameData_get*
                         @0x41db8..0x41e40): items, recipes, disassembly,
                         keywords, chars, profiles, endings, room titles, plus
                         the eight UI text banks (Text_loadText t/T_*).
 10. blend-tables.json   DM_SetBlendingTable565 @0x35094 executed under
                         unicorn with DM_Initialize's mode list (0..17), dumped
                         as {mode: [s*32+d]} from BlendingTable32Bit.
 11. native/guest-symbols2.json
                         .symtab functions/objects of the guest ELF.
 12. spec-sprites/{sprites-parsed,parsed-raw}.json
                         independent walk of the 351 SPR definitions (the
                         SP_loadSprite grammar), every record ALSO loaded by
                         the shipped SP_loadSprite @0x72440 under unicorn with
                         its stores compared (header/table/dirCount/cellCount/
                         cell-word blob offsets/collision boxes/[origin,EOF)
                         part-stream copy); + the 109 iao/ic containers.
 13. environment glue    .analysis/rop4/native/libroomofprey{2,3}.arm32 (APK
                         guest entries read by tests/packs23-selectrects) and
                         the .analysis/rop2/routes working area mirrored from
                         the tracked tests/fixtures/rop2-routes chain (what
                         `npm run rop2:regen` keeps in sync).

Served PNG bytes (and therefore the content-addressed image ids pinned by
tests/fixtures/packs23-imageaudit, packs23-rooms, ...) depend on the deflate
implementation. The tracked corpus was produced by CPython 3.14/Windows, whose
zlib module is zlib-ng: `pip install zlib-ng` (python-zlib-ng) and this script
routes extract_assets.py's PNG deflate through it, reproducing all 1305 ids.
Stock zlib 1.3 yields pixel-identical images, but 638 of them get different
deflate bytes (different ids) - the script warns when it has to fall back.

CLI: python3 scripts/build_rop2_assets.py [--apk PATH] [--rop1-apk PATH]
         [--deflate auto|zlib-ng|zlib] [--skip-extract] [--no-blend]
Then: node scripts/stage-rop2-pack.mjs --force
Exit: 0 built / 2 APK missing / 3 --deflate zlib-ng requested but unavailable.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import struct
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import extract_assets  # noqa: E402  (VFS parser + asset export)
from build_rop3_assets import Reader, read_map, read_script  # noqa: E402  (shared maps2.py grammar)

BASE = ROOT / ".analysis" / "rop2"
ASSETS = BASE / "assets"
ANALYSIS = BASE / "analysis"
RECORDS = ANALYSIS / "records"
NATIVE = BASE / "native"
GUEST_ENTRY = "assets/guest/libroomofprey2.arm32"
GUEST = NATIVE / "assets" / "guest" / "libroomofprey2.arm32"
CONTENT = BASE / "spec-content" / "content.json"

SCENE_HEADER_LEN = 8
LINKED_BANKS = ("t/T_CASH", "t/T_GM", "t/T_HELP", "t/T_MAINM", "t/T_S", "t/T_SYS")
CONTENT_TEXT_BANKS = ("t/T_CASH", "t/T_GM", "t/T_HELP", "t/T_MAINM", "t/T_MINI", "t/T_S",
                      "t/T_SKT", "t/T_SYS")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def cp949(raw: bytes, what: str) -> str:
    try:
        return raw.decode("cp949")
    except UnicodeDecodeError as err:
        raise ValueError(f"{what}: CP949 decode failed ({err})") from err


def write_json(path: pathlib.Path, value, indent=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")


# --------------------------------------------------------------------- records
class Corpus:
    def __init__(self):
        self.manifest = json.loads((ASSETS / "manifest.json").read_text(encoding="utf-8"))
        self.by_name = {r["name"]: r for r in self.manifest["records"] if r.get("name")}
        self.apk_sha = self.manifest["source"]["apkSha256"]

    def raw(self, name: str) -> bytes:
        rec = self.by_name[name]
        data = (RECORDS / f"{rec['index']:04d}-{rec['hash']}.bin").read_bytes()
        if len(data) != rec["size"] or sha256(data) != rec["sha256"]:
            raise ValueError(f"{name}: raw dump disagrees with the manifest")
        return data

    def names(self, prefix: str):
        return sorted((n for n in self.by_name if n.startswith(prefix)),
                      key=lambda n: self.by_name[n]["index"])


# ------------------------------------------------------------------ maps.json
def read_scene(data: bytes) -> dict:
    if len(data) < SCENE_HEADER_LEN:
        raise ValueError("short SCR header")
    widths = list(data[0:3])
    header = {"widths": widths, "condWidth": data[0], "funcWidth": data[1], "textWidth": data[2],
              "scene": data[3], "music": data[4], "fgi": struct.unpack_from("<H", data, 5)[0],
              "b5": data[5], "b6": data[6], "b7": data[7]}
    reader = Reader(data, SCENE_HEADER_LEN)
    banks = []
    for width in widths[:2]:
        start = reader.pos
        count = data[start]
        if width not in (1, 2) and not (width == 0 and count == 0):
            raise ValueError(f"bank width {width} with {count} chunks")
        banks.append(read_script(reader, width))
    count = reader.u8()
    if count and widths[2] != 1:
        raise ValueError(f"text bank width {widths[2]} with {count} strings")
    lengths = list(reader.take(count))
    entries = []
    for index, length in enumerate(lengths):
        raw = reader.take(length)
        if not raw.endswith(b"\x00") or b"\x00" in raw[:-1]:
            raise ValueError(f"scene string {index}: NUL must be the last declared byte")
        entries.append({"id": index, "byteLength": length, "text": cp949(raw[:-1], f"string {index}")})
    consumed = reader.pos
    return {"header": header, "conditions": banks[0], "functions": banks[1],
            "strings": {"count": count, "entries": entries},
            "byteLength": len(data), "consumedBytes": consumed, "exactEof": consumed == len(data)}


def build_maps(corpus: Corpus) -> dict:
    maps, scenes = [], []
    for name in corpus.names("mf/FILE_M_"):
        parsed = read_map(corpus.raw(name))
        parsed["path"] = name
        parsed["id"] = int(name.rsplit("_", 1)[-1])
        maps.append(parsed)
    for name in corpus.names("ms/SCR_M_"):
        parsed = read_scene(corpus.raw(name))
        if not parsed["exactEof"]:
            raise ValueError(f"{name}: {parsed['byteLength'] - parsed['consumedBytes']} trailing bytes")
        parsed["path"] = name
        parsed["id"] = int(name.rsplit("_", 1)[-1])
        scenes.append(parsed)
    maps.sort(key=lambda m: m["id"])
    scenes.sort(key=lambda s: s["id"])
    room_ids = {m["id"] for m in maps}
    for s in scenes:
        if s["header"]["scene"] not in room_ids:
            raise ValueError(f"scene {s['id']} links unknown room {s['header']['scene']}")
    return {
        "sourceApk": corpus.manifest["source"]["apkName"],
        "sourceSha256": corpus.apk_sha,
        "format": "roomofprey2-map-audit-v1",
        "mapCount": len(maps), "sceneCount": len(scenes),
        "maps": maps, "scenes": scenes,
        "notes": {
            "split": "RoP2 splits RoP1's monolithic mf record: mf/FILE_M_%02d keeps the RoP1 room "
                     "grammar (47/47 exact EOF), ms/SCR_M_%02d carries the per-scene cond/func/text "
                     "banks (156/156 exact EOF); header.scene (SCR byte 3) selects the room core",
            "scrHeader": "8 bytes [wCond][wFunc][wText][scene][music][b5][b6][b7] "
                         "(Map_eventSceneInfo @0x5de70: byte 3 -> mapState+0x20 + _iMapTitleIdx, "
                         "sxtb byte 4 -> EventMgr_setPlayBg, byte 5 -> Map_setFgi unless 0xFF, "
                         "byte 6 -> mapState+0x24, byte 7 -> _iMiniMapIdx); fgi = u16LE(bytes 5..6)",
            "banks": "[u8 count][u8 or u16 lengths by header width][chunks]; width 0 only on an "
                     "empty bank (SCR_M_99 function table)",
            "strings": "[u8 count][u8 lengths][CP949 + NUL inside the declared length]",
        },
    }


# --------------------------------------------------------------- sprites.json
def build_sprites(corpus: Corpus) -> dict:
    sprites = []
    for name in sorted(corpus.by_name):
        fam = name.split("/", 1)[0]
        if fam in ("sno", "sao", "s") and "/SPR_" in name:
            kind = "definition"
        elif fam in ("iao", "ic") and "/IMG_" in name:
            kind = "image-container"
        else:
            continue
        rec = corpus.by_name[name]
        data = corpus.raw(name)
        entry = {"name": name, "recordIndex": rec["index"], "recordHash": rec["hash"],
                 "byteLength": len(data), "sha256": sha256(data), "kind": kind}
        if kind == "definition":
            entry["headHex"] = data[:32].hex()
        else:
            entry["imageCount"] = len(rec.get("imageIds") or [])
        sprites.append(entry)
    definitions = sum(1 for s in sprites if s["kind"] == "definition")
    containers = sum(1 for s in sprites if s["kind"] == "image-container")
    return {
        "format": "roomofprey2-sprite-audit-v1", "sourceApkSha256": corpus.apk_sha,
        "evidence": {
            "grammar": "SP_loadSprite @0x72440 grammar (src/render/rop2/sprite.js parseSpriteRecord); "
                       "RoP1's os/_SPR_ANI grammar matches none of the RoP2 definitions",
            "families": "sno/SPR_NO_%02d 242 + sao/SPR_AO_%02d 51 + s/SPR_* 58 definitions; "
                        "iao/IMG_AO_%02d 51 + ic/IMG_CU_%02d 58 image-only containers; "
                        "ino/IMG_NO_%02d and i/IMG_* containers are indexed by the manifest",
            "payload": "headHex is a 32-byte preview; scripts/stage-rop2-pack.mjs attaches the full "
                       "definition payloadHex from the raw record dump",
        },
        "spriteCount": len(sprites), "definitions": definitions, "imageContainers": containers,
        "rop1GrammarExact": 0,
        "sprites": sprites,
    }


# -------------------------------------------------------------- catalogs.json
def csv_rows(data: bytes, what: str) -> list[bytes]:
    rows, pos = [], 0
    while pos < len(data):
        if pos + 2 > len(data):
            raise ValueError(f"{what}: truncated row size at {pos}")
        size, = struct.unpack_from("<H", data, pos)
        pos += 2
        if pos + size > len(data):
            raise ValueError(f"{what}: row {len(rows)} overruns the record")
        rows.append(data[pos:pos + size])
        pos += size
    return rows


CATALOG_ROLES = {"0": "chars 10", "1": "profiles 90 (char = id / 10)", "2": "items 137",
                 "3": "recipes 31", "4": "disassembly 19", "5": "endings 30",
                 "6": "keywords 165", "7": "room titles 47"}


def build_catalogs(corpus: Corpus) -> dict:
    groups = {}
    for name in corpus.names("d/DI_"):
        data = corpus.raw(name)
        rows = csv_rows(data, name)
        rec = corpus.by_name[name]
        groups[name[len("d/DI_"):]] = {
            "name": name, "recordIndex": rec["index"], "byteLength": len(data), "sha256": sha256(data),
            "count": len(rows),
            "rows": [{"index": i, "size": len(r), "hex": r.hex()} for i, r in enumerate(rows)],
        }
    return {
        "format": "roomofprey2-catalogs-v1", "sourceApkSha256": corpus.apk_sha,
        "framing": "CSV_getOffset @0x568d8: row start = Σ(u16 rowSize + 2), exact EOF; "
                   "CSV_getByte @0x56a10 (ldrsb) / CSV_getText @0x56938 byte offsets count the "
                   "2-byte size prefix; row bytes preserved verbatim (decoded in content.json)",
        "roles": CATALOG_ROLES,
        "groups": groups,
    }


# ------------------------------------------------------ linked text banks
def linked_bank(data: bytes, what: str) -> dict:
    total, count = struct.unpack_from("<HH", data, 0)
    if total != len(data):
        raise ValueError(f"{what}: total {total} != size {len(data)}")
    offs = [struct.unpack_from("<H", data, 4 + 2 * i)[0] for i in range(count)]
    if offs[0] != 4 + 2 * count:
        raise ValueError(f"{what}: first offset {offs[0]} != table end")
    entries = []
    for i, start in enumerate(offs):
        end = offs[i + 1] if i + 1 < count else total
        if not (start < end <= total) or data[end - 1] != 0 or 0 in data[start:end - 1]:
            raise ValueError(f"{what}[{i}]: bad bounds/NUL")
        entries.append({"id": i, "byteOffset": start, "size": end - start,
                        "text": cp949(data[start:end - 1], f"{what}[{i}]")})
    return {"size": total, "count": count, "offsets": offs, "entries": entries}


def build_linked(corpus: Corpus) -> dict:
    banks = {}
    for name in LINKED_BANKS:
        b = linked_bank(corpus.raw(name), name)
        rec = corpus.by_name[name]
        b.update({"recordIndex": rec["index"], "hash": rec["hash"], "sha256": rec["sha256"]})
        banks[name] = b
    return {
        "format": "roomofprey2-linked-text-v1", "sourceApkSha256": corpus.apk_sha,
        "framing": "[u16 total][u16 count][u16 offsets][NUL CP949], exact EOF",
        "banks": banks,
        "excluded": {"t/T_MINI": "minigame popup cards (minigames.json)",
                     "t/T_SKT": "server save/load + connection prompts (content.json textBanks only)",
                     "t/T844": "HNF composition tail (font.json + font-glyphs)"},
    }


def build_minigames(corpus: Corpus) -> dict:
    name = "t/T_MINI"
    rec = corpus.by_name[name]
    bank = linked_bank(corpus.raw(name), name)
    return {
        "format": "roomofprey2-minigames-v1", "schemaVersion": 1, "sourceApkSha256": corpus.apk_sha,
        "source": {"name": name, "recordIndex": rec["index"], "hash": rec["hash"],
                   "size": rec["size"], "sha256": rec["sha256"], "count": bank["count"]},
        "entries": bank["entries"],
        "note": "MiniGame popup-card strings (instruction/control/success/failure rows); the "
                "runtime reads the same bank through content.json textBanks['t/T_MINI']",
    }


# ------------------------------------------------------------------ font.json
def rop1_vfs(apk: pathlib.Path | None) -> dict[str, bytes] | None:
    if apk is None or not apk.exists():
        return None
    with zipfile.ZipFile(apk) as archive:
        data = archive.read(extract_assets.VFS_ENTRY)
    records = extract_assets.parse_vfs(data)
    names = extract_assets.discover_names(records)
    return {names[r.hash]: r.data for r in records if r.hash in names}


def build_font(corpus: Corpus, rop1: dict[str, bytes] | None) -> dict:
    tables = {}
    for name in ("t/HFE", "t/HFK", "t/HIT", "t/HCT", "t/CTT", "t/T844"):
        data = corpus.raw(name)
        rec = corpus.by_name[name]
        entry = {"recordIndex": rec["index"], "size": len(data), "sha256": sha256(data)}
        if data[:3] == b"HNF":
            head = 9 if data[3] == 0 else 6
            entry["header"] = data[:head].hex(" ")
            entry["payloadLen"] = len(data) - head
            entry["payloadSha256"] = sha256(data[head:])
        tables[name] = entry
    hfe = corpus.raw("t/HFE")[6:]
    hfk = corpus.raw("t/HFK")[9:]
    verdicts = {}
    if rop1 is not None:
        rftc = rop1["t/RFTC"]
        tables["t/HFE"]["identicalToRoP1RFTE"] = hfe == rop1["t/RFTE"]
        tables["t/HFK"]["identicalToRoP1RFTK"] = hfk == rop1["t/RFTK"]
        tables["t/HIT"]["identicalToRoP1RFTT"] = corpus.raw("t/HIT") == rop1["t/RFTT"]
        tables["t/HCT"]["equalsRftcHead"] = corpus.raw("t/HCT") == rftc[:93]
        tables["t/T844"]["equalsRftcTail"] = corpus.raw("t/T844") == rftc[93:]
        verdicts["identity"] = ("computed against roomofprey1_64bit_v6.apk t/RFTE/RFTK/RFTT/RFTC: "
                                "HFE payload == RFTE, HIT == RFTT, HCT == RFTC[0..92], "
                                "T844 == RFTC[93..198]; only HFK differs")
    else:
        verdicts["identity"] = "RoP1 APK absent: identity verdicts not computed"
    verdicts["rowBytes"] = ("t/HFK stores every 16-bit row (right, left); rop2NormalizeHfkRows "
                            "(src/render/rop2/font.js) swaps it back before composition")
    return {"format": "roomofprey2-font-audit-v1", "sourceApkSha256": corpus.apk_sha,
            "tables": tables, "verdicts": verdicts,
            "renderer": {"note": "audit only (no glyph bytes); the served payload table is "
                                 "font-glyphs.json built by scripts/extract_rop2_font.mjs"}}


# --------------------------------------------------------------- content.json
class CsvGroup:
    """Mirror of the native CSV getters over one d/DI_%d record."""

    def __init__(self, data: bytes, what: str):
        self.rows = csv_rows(data, what)
        self.what = what

    def byte(self, row: int, offset: int) -> int:  # CSV_getByte: ldrsb at rowStart + offset
        b = (struct.pack("<H", len(self.rows[row])) + self.rows[row])[offset]
        return b - 256 if b >= 128 else b

    def text(self, row: int, offset: int, index: int) -> str:  # CSV_getText
        full = struct.pack("<H", len(self.rows[row])) + self.rows[row]
        pos = offset
        for _ in range(index):
            pos += full[pos] + 1
        length = full[pos]
        if pos + 1 + length > len(full):
            raise ValueError(f"{self.what} row {row}: string {index} overruns the row")
        return cp949(full[pos + 1:pos + 1 + length], f"{self.what} row {row} str {index}")


def u8_or_none(v: int) -> int:
    # ItemData_getMixedItemIdx/ResultIdx: `and #0xff; cmp #0xff; moveq 0xffff` -> s16
    v &= 0xFF
    return -1 if v == 0xFF else v


def build_content(corpus: Corpus) -> dict:
    g = {i: CsvGroup(corpus.raw(f"d/DI_{i}"), f"d/DI_{i}") for i in range(8)}
    chars = [{"id": i, "name": g[0].text(i, 5, 0), "job": g[0].text(i, 5, 1),
              "age": g[0].byte(i, 2), "sex": g[0].byte(i, 3), "height": g[0].byte(i, 4) & 0xFF}
             for i in range(len(g[0].rows))]
    profiles = [{"id": i, "char": i // 10, "subject": g[1].text(i, 2, 0), "dsc": g[1].text(i, 2, 1)}
                for i in range(len(g[1].rows))]
    items = [{"id": i, "name": g[2].text(i, 6, 0), "dsc": g[2].text(i, 6, 1),
              "mix": [g[2].byte(i, 2 + s) for s in range(3)], "disAsm": g[2].byte(i, 5),
              "iconIdx": i}
             for i in range(len(g[2].rows))]
    recipes = [{"id": i, "in0": u8_or_none(g[3].byte(i, 2)), "in1": u8_or_none(g[3].byte(i, 3)),
                "result0": u8_or_none(g[3].byte(i, 4)), "result1": u8_or_none(g[3].byte(i, 5))}
               for i in range(len(g[3].rows))]
    # ItemPop_setMergedItem @0x57300 offers only the rows the HELD item's mix bytes
    # list; a row neither input lists is menu-dead (recipe 27: 118+114 -> 133).
    by_item = {it["id"]: it for it in items}
    for rec in recipes:
        rec["reachable"] = any(rec["id"] in by_item[i]["mix"]
                               for i in (rec["in0"], rec["in1"]) if i in by_item)
    parents = {}
    for it in items:
        if it["disAsm"] >= 0:
            if it["disAsm"] in parents:
                raise ValueError(f"disasm row {it['disAsm']} claimed by two items")
            parents[it["disAsm"]] = it["id"]
    def disasm_outputs(row: int) -> list[int]:
        # ItemPop_processItemDisAsm @0x57e4c inserts getItemIdxDisAsm(row, k) for
        # k < ItemData_getCountDisAsm(row) = 1 + (slot1 >= 0) + (slot2 >= 0).
        slots = [g[4].byte(row, 2 + s) for s in range(3)]
        count = 1 + (slots[1] >= 0) + (slots[2] >= 0)
        return slots[:count]

    disassembly = [{"id": i, "parentItem": parents.get(i), "outputs": disasm_outputs(i),
                    "slots": [g[4].byte(i, 2 + s) for s in range(3)]}
                   for i in range(len(g[4].rows))]
    endings = [{"id": i, "title": g[5].text(i, 2, 0), "outline": g[5].text(i, 2, 1),
                "dsc": g[5].text(i, 2, 2)} for i in range(len(g[5].rows))]
    keywords = [{"id": i, "subject": g[6].text(i, 5, 0), "dsc": g[6].text(i, 5, 1),
                 "category": g[6].byte(i, 2), "roomIdx": g[6].byte(i, 3), "imgIdx": g[6].byte(i, 4)}
                for i in range(len(g[6].rows))]
    room_titles = [{"id": i, "name": g[7].text(i, 2, 0)} for i in range(len(g[7].rows))]
    text_banks = {}
    for name in CONTENT_TEXT_BANKS:
        b = linked_bank(corpus.raw(name), name)
        text_banks[name] = {"count": b["count"], "entries": [e["text"] for e in b["entries"]]}
    return {
        "format": "roomofprey2-content-v1", "sourceApkSha256": corpus.apk_sha,
        "counts": {"items": len(items), "recipes": len(recipes), "disassembly": len(disassembly),
                   "keywords": len(keywords), "chars": len(chars), "profiles": len(profiles),
                   "endings": len(endings), "roomTitles": len(room_titles),
                   "textBanks": len(text_banks)},
        "provenance": {
            "chars": "d/DI_0: CharGetAge (0,id,2) / CharGetSex (0,id,3) / CharGetHeight (0,id,4)&0xff / "
                     "CharGetName (0,id,5,0) / CharGetJob (0,id,5,1)",
            "profiles": "d/DI_1: getProfileSubect (1,id,2,0) / getProfileDsc (1,id,2,1); "
                        "char = id / 10 (GameData_getCountEnableProfile @0x40354, CharGetProfile)",
            "items": "d/DI_2: getMixIdx (2,id,2+slot) s8 / getDisAsmIdx (2,id,5) s8 / getName (2,id,6,0) / "
                     "getDsc (2,id,6,1); iconIdx = id (ItemData_DrawItemIcon, GBM mode 0x12)",
            "recipes": "d/DI_3: getMixedItemIdx (3,id,2+slot) / getMixedResultIdx (3,id,4+slot), reachable = an input item's mix bytes list the row (ItemPop_setMergedItem @0x57300), "
                       "0xff -> -1",
            "disassembly": "d/DI_4: slots = getItemIdxDisAsm (4,id,2+slot) s8; outputs = slots[:getCountDisAsm] (the ItemPop_processItemDisAsm insert loop); parentItem = the item whose "
                           "disAsm byte names the row",
            "endings": "d/DI_5: getEndTitle (5,id,2,0) / getEndSubject (5,id,2,1) / getEndDsc (5,id,2,2)",
            "keywords": "d/DI_6: getKeywordCategory (6,id,2) / getKeywordRoomIdx (6,id,3) / "
                        "getKeywordImgIdx (6,id,4) / getKeywordSubect (6,id,5,0) / getKeywordDsc (6,id,5,1)",
            "roomTitles": "d/DI_7: getRoomTitle (7,id,2,0)",
            "textBanks": "t/T_* linked banks, entries in id order (Text_getText)",
        },
        "items": items, "recipes": recipes, "disassembly": disassembly, "keywords": keywords,
        "chars": chars, "profiles": profiles, "endings": endings, "roomTitles": room_titles,
        "textBanks": text_banks,
    }


# ---------------------------------------------------------- native artefacts
def elf_symbols(elf_bytes: bytes) -> dict:
    import io
    from elftools.elf.elffile import ELFFile
    elf = ELFFile(io.BytesIO(elf_bytes))
    out = {}
    for sec in elf.iter_sections():
        if sec.header.sh_type != "SHT_SYMTAB":
            continue
        for s in sec.iter_symbols():
            kind = s["st_info"]["type"]
            if s.name and kind in ("STT_FUNC", "STT_OBJECT"):
                out[s.name] = {"addr": s["st_value"], "size": s["st_size"],
                               "type": "func" if kind == "STT_FUNC" else "object"}
    return out


class ArmGuest:
    """Minimal unicorn host for running leaf routines of the shipped guest ELF.

    PT_LOAD segments are mapped at their link addresses (BSS zeroed); a bump
    heap backs MC_knlCalloc; UM_LoadRes serves caller-provided bytes; the only
    PLT import these routines reach is memcpy (resolved through .rel.plt).
    Anything else trips a RuntimeError instead of being guessed.
    """
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self, elf_bytes: bytes):
        import io
        from elftools.elf.elffile import ELFFile
        from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
        from unicorn import arm_const as A
        self.A = A
        elf = ELFFile(io.BytesIO(elf_bytes))
        self.syms = elf_symbols(elf_bytes)
        loads = [s for s in elf.iter_segments() if s["p_type"] == "PT_LOAD"]
        top = max(s["p_vaddr"] + s["p_memsz"] for s in loads)
        self.uc = uc = Uc(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg["p_vaddr"], elf_bytes[seg["p_offset"]:seg["p_offset"] + seg["p_filesz"]])
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x8000000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        plt = elf.get_section_by_name(".plt")
        dynsym = elf.get_section_by_name(".dynsym")
        self.got_names = {r["r_offset"]: dynsym.get_symbol(r["r_info_sym"]).name
                          for r in elf.get_section_by_name(".rel.plt").iter_relocations()}
        self.resource = b""
        self.allocs = []
        self.memcpys = []
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt["sh_addr"], end=plt["sh_addr"] + plt["sh_size"] - 1)
        for name, fn in (("MC_knlCalloc", self._calloc), ("UM_LoadRes", self._load_res),
                         ("UM_FreeID", lambda mu: self._ret(mu))):
            addr = self.syms[name]["addr"]
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, fn=fn: fn(mu), begin=addr, end=addr)

    def alloc(self, n: int) -> int:
        addr = self.brk
        self.brk = (addr + max(n, 1) + 15) & ~15
        if self.brk >= self.HEAP + 0x8000000:
            raise MemoryError("guest heap exhausted")
        self.uc.mem_write(addr, b"\0" * max(n, 1))
        return addr

    def _ret(self, mu, value=None):
        if value is not None:
            mu.reg_write(self.A.UC_ARM_REG_R0, value)
        mu.reg_write(self.A.UC_ARM_REG_PC, mu.reg_read(self.A.UC_ARM_REG_LR))

    def _calloc(self, mu):  # MC_knlCalloc(n) = calloc(n, 1)
        n = mu.reg_read(self.A.UC_ARM_REG_R0)
        addr = self.alloc(n)
        self.allocs.append((addr, n))
        self._ret(mu, addr)

    def _load_res(self, mu):  # UM_LoadRes(name, &size) -> fresh copy of the record
        addr = self.alloc(len(self.resource))
        mu.mem_write(addr, self.resource)
        mu.mem_write(mu.reg_read(self.A.UC_ARM_REG_R1), struct.pack("<I", len(self.resource)))
        self.resource_addr = addr
        self._ret(mu, addr)

    def _plt(self, mu, addr, size, _):
        # add ip, pc, #imm ; add ip, ip, #imm ; ldr pc, [ip, #imm]!
        words = struct.unpack_from("<III", bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        name = self.got_names.get(got)
        if name != "memcpy":
            raise RuntimeError(f"guest reached unexpected import {name} @ {addr:#x}")
        A = self.A
        dst, src, n = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        mu.mem_write(dst, bytes(mu.mem_read(src, n)))
        self.memcpys.append((dst, src, n))
        self._ret(mu)

    def call(self, name: str, *args: int):
        A = self.A
        for reg, value in zip((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, value)
        self.uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(self.syms[name]["addr"], self.RET, count=100_000_000)

    def read(self, addr: int, n: int) -> bytes:
        return bytes(self.uc.mem_read(addr, n))


def build_blend_tables(elf_bytes: bytes) -> dict:
    """Execute DM_SetBlendingTable565 with DM_Initialize's arguments."""
    guest = ArmGuest(elf_bytes)
    # DM_Initialize @0x37f8c copies the 18-byte mode list 0..17 from .rodata and
    # calls DM_SetBlendingTable565(list, 0x12).
    modes = bytes(range(18))
    args = guest.alloc(len(modes))
    guest.uc.mem_write(args, modes)
    guest.call("DM_SetBlendingTable565", args, len(modes))
    table = guest.syms["BlendingTable32Bit"]
    if table["size"] != 18 * 1024:
        raise ValueError(f"BlendingTable32Bit is {table['size']} bytes, expected 18432")
    raw = guest.read(table["addr"], table["size"])
    if guest.read(guest.syms["BlendingTableIndex"]["addr"], len(modes)) != modes:
        raise ValueError("BlendingTableIndex does not hold the DM_Initialize mode list")
    out = {str(m): list(raw[m * 1024:(m + 1) * 1024]) for m in range(18)}
    # Sanity: mode 0 is the copy (value = s at [s*32+d]).
    if any(out["0"][s * 32 + d] != s for s in range(32) for d in range(32)):
        raise ValueError("blend mode 0 is not the source copy - table layout changed")
    return out


# ------------------------------------------------------------ sprite spec
SPRITE_FAMILY_IMAGE = {"sno": "ino", "sao": "iao", "s": "i"}
PART_SKIP = 0x7F


def s8(v: int) -> int:
    return v - 256 if v >= 128 else v


def parse_sprite_spec(data: bytes, name: str) -> tuple[dict, dict]:
    """SP_loadSprite @0x72440 record grammar (independent walk).

    record := flags u8 (bit7 hasCollision, low7 N) | table[N] | G u8
      per action: dirCount s8 (<= 0: empty, nothing follows)
      per dir:    cellCount u8
      per cell:   F s8 partCount | parts | box (hasCollision only)
      part:       b0 == 0x7F -> 4B skip; b0 & 0x80 -> 9B wide; else 4B narrow
                  (SP_drawSprite 0x7221c-0x72224 / 0x7278c-0x72790)
      box:        colX s8; colX != -1 -> colY colW colH s8 (0x72804-0x72868)
    Cell word = 50*dir + cell; blob offset = F position - first F position
    (0x72644-0x72670). Returns (spec entry, raw part dump).
    """
    pos = 0

    def take(n):
        nonlocal pos
        if pos + n > len(data):
            raise ValueError(f"{name}: truncated at {pos}")
        chunk = data[pos:pos + n]
        pos += n
        return chunk

    flags = take(1)[0]
    has_collision = bool(flags & 0x80)
    table = list(take(flags & 0x7F))
    action_count = take(1)[0]
    actions, raw_actions = [], []
    origin = -1
    cell_total = part_total = 0
    for g in range(action_count):
        dir_count = s8(take(1)[0])
        act = {"index": g, "dirCount": dir_count, "empty": dir_count <= 0, "dirs": []}
        raw_dirs = []
        actions.append(act)
        raw_actions.append(raw_dirs)
        for j in range(max(dir_count, 0)):
            cell_count = take(1)[0]
            dr = {"index": j, "cellCount": cell_count, "cells": []}
            raw_cells = []
            act["dirs"].append(dr)
            raw_dirs.append(raw_cells)
            for k in range(cell_count):
                if origin < 0:
                    origin = pos
                start = pos
                f = s8(take(1)[0])
                parts, raw_parts = [], []
                for _ in range(max(f, 0)):
                    b0 = data[pos] if pos < len(data) else None
                    if b0 is None:
                        raise ValueError(f"{name}: part truncated at {pos}")
                    size = 4 if b0 == PART_SKIP else 9 if b0 & 0x80 else 4
                    body = take(size)
                    raw_parts.append({"hex": body.hex()})
                    if b0 == PART_SKIP:
                        parts.append({"skip": True})
                        continue
                    raw_type = (b0 >> 5) & 3
                    part = {"skip": False, "wide": bool(b0 & 0x80), "image": b0 & 0x1F,
                            "child": body[1], "x": s8(body[2]), "y": s8(body[3])}
                    if b0 & 0x80:
                        # wide: DM_DrawEffect path (0x72114-0x721a0) - mode/scale from
                        # the LAST byte, args p4..p7; the draw-type register is dead on
                        # this path, recorded with the grammar-spec convention.
                        part.update({"type": 1 if raw_type == 1 else 2, "rawType": raw_type,
                                     "param": body[4], "effectArgs": body[5:9].hex(),
                                     "mode": {0: 0x10, 1: 8, 2: 4, 3: 4}[body[8] & 3],
                                     "scale": body[8] >> 2})
                    else:
                        part["type"] = raw_type
                    parts.append(part)
                box = None
                raw_box = None
                if has_collision:
                    box_start = pos
                    col_x = s8(take(1)[0])
                    box = {"colX": col_x}
                    if col_x != -1:
                        col_y, col_w, col_h = (s8(b) for b in take(3))
                        box.update({"colY": col_y, "colW": col_w, "colH": col_h})
                    raw_box = data[box_start:pos].hex()
                dr["cells"].append({"index": k, "wordIndex": 50 * j + k, "blobOffset": start - origin,
                                    "partCount": max(f, 0), "parts": parts, "box": box})
                raw_cells.append({"i": k, "F": f, "parts": raw_parts, "box": raw_box})
                cell_total += 1
                part_total += len(parts)
    if pos != len(data):
        raise ValueError(f"{name}: {len(data) - pos} bytes after the last action")
    family = name.split("/", 1)[0]
    entry = {
        "name": name, "family": family,
        "pairedImage": f"{SPRITE_FAMILY_IMAGE[family]}/IMG_{name.split('/SPR_', 1)[1]}",
        "byteLength": len(data), "sha256": sha256(data), "status": "parsed-exact-eof",
        "header": {"flagsByte": flags, "hasCollision": has_collision, "tableLen": len(table),
                   "table": table, "actionCount": action_count},
        "actionCount": action_count, "actions": actions,
        "cellTotal": cell_total, "partTotal": part_total,
    }
    return entry, {"partStreamOrigin": origin, "actions": raw_actions}


def native_sprite_check(guest: ArmGuest, data: bytes, entry: dict, raw: dict):
    """Run the shipped SP_loadSprite on `data` and compare every loader store."""
    from unicorn import UC_HOOK_MEM_WRITE
    guest.resource = data
    guest.allocs.clear()
    guest.memcpys.clear()
    block, images, name = guest.alloc(0x40), guest.alloc(32 * 4), guest.alloc(16)
    writes = []
    hook = guest.uc.hook_add(UC_HOOK_MEM_WRITE,
                             lambda mu, acc, addr, size, value, _: writes.append((addr, size, value)),
                             begin=guest.HEAP, end=guest.HEAP + 0x8000000 - 1)
    try:
        guest.call("SP_loadSprite", name, block, images)
    finally:
        guest.uc.hook_del(hook)
    blk = guest.read(block, 0x40)
    u32 = lambda off: struct.unpack_from("<I", blk, off)[0]  # noqa: E731
    head = entry["header"]
    what = entry["name"]
    if blk[0] != (head["flagsByte"] & 0x80) or u32(4) != head["tableLen"] or blk[0x10] != head["actionCount"]:
        raise ValueError(f"{what}: native header differs")
    if list(guest.read(u32(0xC), head["tableLen"])) != head["table"]:
        raise ValueError(f"{what}: native table differs")
    if [s8(b) for b in guest.read(u32(0x18), head["actionCount"])] != [a["dirCount"] for a in entry["actions"]]:
        raise ValueError(f"{what}: native dirCounts differ")
    region = u32(0x20)
    stores = [(a - region, s, v) for a, s, v in writes if region <= a < region + 0x644 * head["actionCount"]]
    want_counts, want_words = [], []
    for act in entry["actions"]:
        for dr in act["dirs"]:
            want_counts.append((act["index"] * 0x644 + dr["index"], dr["cellCount"]))
            for cell in dr["cells"]:
                want_words.append((act["index"] * 0x644 + 4 + 4 * cell["wordIndex"], cell["blobOffset"]))
    got_counts = [(o, v & 0xFF) for o, s, v in stores if s == 1]
    got_words = [(o, v & 0xFFFFFFFF) for o, s, v in stores if s == 4]
    if got_counts != want_counts:
        raise ValueError(f"{what}: native cellCount stores differ")
    if got_words != want_words:
        raise ValueError(f"{what}: native cell-word (blob offset) stores differ")
    if head["hasCollision"]:
        arrays = [u32(off) for off in (0x28, 0x2C, 0x30, 0x34)]
        got_box = [(arrays.index(arr), (a - arr) // 2, s8(v & 0xFF))
                   for a, s, v in writes if s == 2
                   for arr in arrays if arr <= a < arr + 2 * head["actionCount"]]
        want_box = []
        for act in entry["actions"]:
            for dr in act["dirs"]:
                for cell in dr["cells"]:
                    b = cell["box"]
                    want_box.append((0, act["index"], b["colX"]))
                    # colY/W/H are stored only for cell 0 (0x7281c-0x72828 skips 3B otherwise)
                    if b["colX"] != -1 and cell["index"] == 0:
                        want_box += [(1, act["index"], b["colY"]), (2, act["index"], b["colW"]),
                                     (3, act["index"], b["colH"])]
        if got_box != want_box:
            raise ValueError(f"{what}: native collision-box stores differ")
    origin = raw["partStreamOrigin"]
    blob = guest.memcpys
    if len(blob) != 1 or blob[0][1] != guest.resource_addr + origin or blob[0][2] != len(data) - origin:
        raise ValueError(f"{what}: native part-stream copy is not [origin, EOF)")


def build_sprite_spec(corpus: Corpus, elf_bytes: bytes | None) -> tuple[dict, dict, int]:
    guest = ArmGuest(elf_bytes) if elf_bytes is not None else None
    sprites, raw_dump = [], {}
    native_checked = 0
    for name in sorted(corpus.by_name):
        fam = name.split("/", 1)[0]
        if fam not in SPRITE_FAMILY_IMAGE or "/SPR_" not in name:
            continue
        data = corpus.raw(name)
        entry, raw = parse_sprite_spec(data, name)
        entry["recordIndex"] = corpus.by_name[name]["index"]
        if entry["pairedImage"] not in corpus.by_name:
            raise ValueError(f"{name}: paired image {entry['pairedImage']} missing from the VFS")
        if guest is not None:
            native_sprite_check(guest, data, entry, raw)
            native_checked += 1
        sprites.append(entry)
        raw_dump[name] = raw
    containers = []
    for name in sorted(corpus.by_name):
        fam = name.split("/", 1)[0]
        if fam not in ("iao", "ic") or "/IMG_" not in name:
            continue
        paired = f"sao/SPR_{name.split('/IMG_', 1)[1]}" if fam == "iao" else None
        if paired is not None and paired not in corpus.by_name:
            paired = None
        containers.append({"name": name, "recordIndex": corpus.by_name[name]["index"],
                           "imageCount": len(corpus.by_name[name].get("imageIds") or []),
                           "pairedDefinition": paired})
    by_family = {}
    for s in sprites:
        by_family[s["family"]] = by_family.get(s["family"], 0) + 1
    spec = {
        "format": "roomofprey2-sprites-parsed-v1", "sourceApkSha256": corpus.apk_sha,
        "grammar": parse_sprite_spec.__doc__.strip(),
        "nativeCheck": ("every definition was also loaded by the shipped SP_loadSprite @0x72440 "
                        "(unicorn): header/table/dirCount/cellCount/cell-word/box stores and the "
                        "[origin, EOF) part-stream copy equal this walk") if guest else "not run",
        "summary": {"definitions": len(sprites), "parsedExact": len(sprites), "failing": 0,
                    "byFamily": dict(sorted(by_family.items())),
                    "collisionDefinitions": sum(1 for s in sprites if s["header"]["hasCollision"]),
                    "containers": len(containers), "nativeChecked": native_checked},
        "sprites": sprites, "containers": containers,
    }
    return spec, raw_dump, native_checked


# ------------------------------------------------------------------------ main
def place_packs23_guests(apk2: pathlib.Path, apk3: pathlib.Path):
    """tests/packs23-selectrects.test.js reads both guests from .analysis/rop4/native/
    (the cross-pack comparison area): verbatim APK entries, nothing derived."""
    for apk, entry in ((apk2, GUEST_ENTRY), (apk3, "assets/guest/libroomofprey3.arm32")):
        if not apk.exists():
            continue
        with zipfile.ZipFile(apk) as archive:
            data = archive.read(entry)
        target = ROOT / ".analysis" / "rop4" / "native" / pathlib.Path(entry).name
        if not target.exists() or target.read_bytes() != data:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)


def mirror_routes_working_area():
    """Recreate the .analysis/rop2/routes working area as the mirror of the
    TRACKED route chain (tests/fixtures/rop2-routes), which is exactly what
    `npm run rop2:regen` keeps it in sync with. Scratch outputs (derived.json,
    walk-cache.json) are never copied or overwritten."""
    import shutil
    src = ROOT / "tests" / "fixtures" / "rop2-routes"
    dst = BASE / "routes"
    dst.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.iterdir()):
        if f.is_file() and f.name not in ("derived.json", "walk-cache.json", ".gitignore"):
            shutil.copyfile(f, dst / f.name)


def select_deflate(mode: str) -> str | None:
    """Point extract_assets.py's PNG deflate at zlib-ng (see module docstring)."""
    if mode == "zlib":
        return "zlib"
    try:
        from zlib_ng import zlib_ng
    except ImportError:
        if mode == "zlib-ng":
            return None
        print("build_rop2_assets: WARNING zlib-ng not installed (pip install zlib-ng); served PNG "
              "pixels are identical but deflate bytes/content ids will differ from the tracked "
              "fixtures", file=sys.stderr)
        return "zlib"
    import types
    import zlib
    shim = types.ModuleType("zlib")
    shim.__dict__.update({k: v for k, v in zlib.__dict__.items() if not k.startswith("__")})
    shim.compress = zlib_ng.compress
    extract_assets.zlib = shim
    return "zlib-ng"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--apk", type=pathlib.Path, default=ROOT / "roomofprey2_64bit_v6.apk")
    ap.add_argument("--rop1-apk", type=pathlib.Path, default=ROOT / "roomofprey1_64bit_v6.apk")
    ap.add_argument("--rop3-apk", type=pathlib.Path, default=ROOT / "roomofprey3_64bit_v6.apk")
    ap.add_argument("--skip-extract", action="store_true",
                    help="reuse an existing .analysis/rop2/assets + analysis/records dump")
    ap.add_argument("--no-blend", action="store_true", help="skip the unicorn blend-table run")
    ap.add_argument("--deflate", choices=("auto", "zlib-ng", "zlib"), default="auto",
                    help="PNG deflate implementation (auto: zlib-ng when installed)")
    args = ap.parse_args()

    if not args.skip_extract:
        if not args.apk.exists():
            print(f"build_rop2_assets: APK missing at {args.apk}", file=sys.stderr)
            return 2
        deflate = select_deflate(args.deflate)
        if deflate is None:
            print("build_rop2_assets: --deflate zlib-ng requested but zlib_ng is not importable",
                  file=sys.stderr)
            return 3
        import shutil
        for stale in (ASSETS / "images", ASSETS / "audio", RECORDS):
            shutil.rmtree(stale, ignore_errors=True)  # content-addressed: never keep orphans
        summary = extract_assets.extract(args.apk, ASSETS, ANALYSIS)["summary"]
        print(f"vfs ({deflate} deflate):", json.dumps(summary))
        with zipfile.ZipFile(args.apk) as archive:
            for entry in (GUEST_ENTRY, "assets/data.vfs.mp3"):
                target = NATIVE / entry
                data = archive.read(entry)
                if not target.exists() or target.read_bytes() != data:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)
    if not (ASSETS / "manifest.json").exists() or not RECORDS.exists():
        print("build_rop2_assets: extraction dump missing (run without --skip-extract)", file=sys.stderr)
        return 2

    corpus = Corpus()
    maps = build_maps(corpus)
    write_json(ASSETS / "maps.json", maps, indent=2)
    sprites = build_sprites(corpus)
    write_json(ASSETS / "sprites.json", sprites)
    catalogs = build_catalogs(corpus)
    write_json(ASSETS / "catalogs.json", catalogs)
    linked = build_linked(corpus)
    write_json(ASSETS / "linked-text.json", linked, indent=2)
    write_json(ASSETS / "minigames.json", build_minigames(corpus), indent=2)
    write_json(ASSETS / "font.json", build_font(corpus, rop1_vfs(args.rop1_apk)), indent=2)
    content = build_content(corpus)
    write_json(CONTENT, content)

    elf_bytes = GUEST.read_bytes() if GUEST.exists() else None
    if elf_bytes is not None:
        syms = elf_symbols(elf_bytes)
        write_json(NATIVE / "guest-symbols2.json", {
            "format": "roomofprey2-guest-symbols-v1", "elf": str(GUEST.relative_to(ROOT)),
            "elfSha256": sha256(elf_bytes), "count": len(syms), "symbols": syms})
        if not args.no_blend:
            write_json(BASE / "blend-tables.json", build_blend_tables(elf_bytes))
    spec, raw_dump, native_checked = build_sprite_spec(corpus, elf_bytes)
    write_json(BASE / "spec-sprites" / "sprites-parsed.json", spec)
    write_json(BASE / "spec-sprites" / "parsed-raw.json", raw_dump)
    place_packs23_guests(args.apk, args.rop3_apk)
    mirror_routes_working_area()

    print(json.dumps({
        "maps": maps["mapCount"], "scenes": maps["sceneCount"],
        "scenesExactEof": sum(1 for s in maps["scenes"] if s["exactEof"]),
        "strings": sum(s["strings"]["count"] for s in maps["scenes"]),
        "condChunks": sum(s["conditions"]["count"] for s in maps["scenes"]),
        "funcChunks": sum(s["functions"]["count"] for s in maps["scenes"]),
        "spriteRecords": sprites["spriteCount"], "definitions": sprites["definitions"],
        "imageContainers": sprites["imageContainers"],
        "catalogGroups": len(catalogs["groups"]), "linkedBanks": len(linked["banks"]),
        "content": content["counts"],
        "spriteSpec": {"definitions": spec["summary"]["definitions"], "nativeChecked": native_checked},
        "blendTables": elf_bytes is not None and not args.no_blend,
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
