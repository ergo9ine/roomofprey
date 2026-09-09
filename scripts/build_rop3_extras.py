"""Rebuild the RoP3 (검은방 3) derived corpus files that build_rop3_assets.py
does not produce (their original generators were gitignored and lost).

Inputs (read-only): the extraction dump `.analysis/rop3/assets/manifest.json`
+ `.analysis/rop3/analysis/records/NNNN-hash.bin` (scripts/extract_assets.py on
roomofprey3_64bit_v6.apk) and the shipped guest `.analysis/rop3/native/
guest3.arm32` (= APK `assets/guest/libroomofprey3.arm32`; extracted from the
APK when missing). Nothing here is hand-typed game data.

Outputs:
  .analysis/rop3/spec-content/content.json   ("roomofprey3-content-v1")
      every field is the return value of the SHIPPED getter, executed under
      unicorn against the d/DI_00..10 records bound into `_iIDItemData`
      (ItemData_loadItemData @0x6a95c stores UM_LoadRes pointers there;
      CSV_getOffset @0x6a47c / CSV_getByte @0x6a6b8 / CSV_getText @0x6a4dc).
      An independent Python walk of the same rows must agree with every
      native value or the build fails. Text banks: the t/T_* linked banks.
  .analysis/rop3/spec-sprites/sprites-parsed.json ("roomofprey3-sprites-parsed-v1")
      independent walk of the 448 SPR definitions (third-generation grammar:
      u16 LE boxes with the 0x7FFF sentinel), each ALSO loaded by the shipped
      SP_loadSprite @0x8b3d8 under unicorn with its stores compared (header,
      table, dirCount, cellCount, cell words, k==0 collision u16 stores,
      part-stream copy).
  .analysis/rop3/spec-sprites/parsed-raw.json  raw part/box hex per cell.
  public/assets3/content.json  (with --stage; same bytes as the spec file,
      what `node scripts/stage-rop3-pack.mjs` copies).

CLI: python3 scripts/build_rop3_extras.py [--stage] [--no-native]
Exit: 0 built / 2 extraction dump missing / 1 a native cross-check failed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import shutil
import struct
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_rop3_assets import bank as linked_bank  # noqa: E402  (t/T_* framing)
from build_rop2_assets import ArmGuest  # noqa: E402  (unicorn leaf-routine host)

BASE = ROOT / ".analysis" / "rop3"
ASSETS = BASE / "assets"
RECORDS = BASE / "analysis" / "records"
GUEST = BASE / "native" / "guest3.arm32"
APK = ROOT / "roomofprey3_64bit_v6.apk"
GUEST_ENTRY = "assets/guest/libroomofprey3.arm32"
CONTENT = BASE / "spec-content" / "content.json"
SPRITES_PARSED = BASE / "spec-sprites" / "sprites-parsed.json"
PARSED_RAW = BASE / "spec-sprites" / "parsed-raw.json"
SERVED_CONTENT = ROOT / "public" / "assets3" / "content.json"
SERVED_PARTICLES = ROOT / "public" / "assets3" / "particles.json"

GROUP_COUNT = 11
COL_BOX_SENTINEL = 0x7FFF
PART_SKIP = 0x7F
ACTION_STRIDE = 0x644          # SP_loadSprite @0x8b480: calloc(G * 0x644)
CELL_WORDS = 4                 # [u8 cellCount x4][u32 word x200][u16 W x200][u16 H x200]
EXTENT_W, EXTENT_H = 4 + 0x190 * 2, 4 + 0x258 * 2


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def s8(v: int) -> int:
    v &= 0xFF
    return v - 256 if v >= 128 else v


def s16(v: int) -> int:
    v &= 0xFFFF
    return v - 0x10000 if v >= 0x8000 else v


def write_json(path: pathlib.Path, value, indent=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")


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


# ----------------------------------------------------------------- guest
def guest_bytes() -> bytes:
    if not GUEST.exists():
        with zipfile.ZipFile(APK) as archive:
            data = archive.read(GUEST_ENTRY)
        GUEST.parent.mkdir(parents=True, exist_ok=True)
        GUEST.write_bytes(data)
    return GUEST.read_bytes()


class Guest3(ArmGuest):
    def r0(self) -> int:
        return self.uc.reg_read(self.A.UC_ARM_REG_R0)

    def ret(self, name: str, *args: int) -> int:
        self.call(name, *[a & 0xFFFFFFFF for a in args])
        return self.r0()


# ---------------------------------------------------------- content.json
def csv_rows(data: bytes, what: str) -> list[bytes]:
    rows, pos = [], 0
    while pos < len(data):
        size, = struct.unpack_from("<H", data, pos)
        pos += 2
        if pos + size > len(data):
            raise ValueError(f"{what}: row {len(rows)} overruns the record")
        rows.append(data[pos:pos + size])
        pos += size
    return rows


class PyCsv:
    """Independent mirror of CSV_getByte / CSV_getText (offsets count the u16 prefix)."""

    def __init__(self, data: bytes, what: str):
        self.rows = csv_rows(data, what)
        self.what = what

    def full(self, row):
        return struct.pack("<H", len(self.rows[row])) + self.rows[row]

    def byte(self, row, col):
        return s8(self.full(row)[col])

    def text(self, row, col, skip):
        full = self.full(row)
        pos = col
        for _ in range(skip):
            pos += full[pos] + 1
        n = full[pos]
        if pos + 1 + n > len(full):
            raise ValueError(f"{self.what} row {row}: string overruns the row")
        return full[pos + 1:pos + 1 + n].decode("cp949")


class NativeCsv:
    """The shipped getters with `_iIDItemData[g]` bound to the d/DI_%02d blobs."""

    def __init__(self, guest: Guest3, blobs: list[bytes]):
        self.g = guest
        table = guest.syms["_iIDItemData"]
        if table["size"] != 4 * GROUP_COUNT:
            raise ValueError(f"_iIDItemData is {table['size']} bytes, expected {4 * GROUP_COUNT}")
        for i, blob in enumerate(blobs):
            addr = guest.alloc(len(blob))
            guest.uc.mem_write(addr, blob)
            guest.uc.mem_write(table["addr"] + 4 * i, struct.pack("<I", addr))

    def s16(self, name, *args):
        return s16(self.g.ret(name, *args))

    def s8(self, name, *args):
        return s8(self.g.ret(name, *args))

    def text(self, name, *args):
        ptr = self.g.ret(name, *args)
        n = self.g.read(ptr, 1)[0]
        return self.g.read(ptr + 1, n).decode("cp949")


def build_content(corpus: Corpus, guest: Guest3 | None) -> dict:
    names = [f"d/DI_{i:02d}" for i in range(GROUP_COUNT)]
    blobs = [corpus.raw(n) for n in names]
    py = [PyCsv(b, n) for b, n in zip(blobs, names)]
    nat = NativeCsv(guest, blobs) if guest is not None else None
    checked = 0

    def agree(native_fn, py_value, what):
        nonlocal checked
        if nat is None:
            return py_value
        value = native_fn()
        if value != py_value:
            raise ValueError(f"{what}: native {value!r} != independent walk {py_value!r}")
        checked += 1
        return value

    def B(getter, g, row, col, *extra, cast="s8"):  # byte getter
        conv = (lambda: nat.s8(getter, row, *extra)) if cast == "s8" else (lambda: nat.s16(getter, row, *extra))
        return agree(conv, py[g].byte(row, col), f"{getter}({row}{', ' if extra else ''}{extra or ''})")

    def T(getter, g, row, col, skip):
        return agree(lambda: nat.text(getter, row), py[g].text(row, col, skip), f"{getter}({row})")

    n = [len(p.rows) for p in py]
    chars = [{"id": i, "name": T("ItemData_getCharName", 0, i, 5, 0),
              "job": T("ItemData_getCharJob", 0, i, 5, 1),
              "talent": T("ItemData_getCharTalent", 0, i, 5, 2),
              "age": B("ItemData_getCharAge", 0, i, 2),
              "sex": B("ItemData_getCharSex", 0, i, 3),
              "height": B("ItemData_getCharHeight", 0, i, 4) & 0xFF}
             for i in range(n[0])]
    profiles = [{"id": i, "char": i // 10,
                 "subject": T("ItemData_getProfileSubect", 1, i, 2, 0),
                 "dsc": T("ItemData_getProfileDsc", 1, i, 2, 1)} for i in range(n[1])]
    items = []
    for i in range(n[2]):
        mix = [agree(lambda s=s: s16(nat.g.ret("ItemData_getMixIdx", i, s)), py[2].byte(i, 2 + s),
                     f"ItemData_getMixIdx({i},{s})") for s in range(4)]
        items.append({"id": i, "name": T("ItemData_getName", 2, i, 7, 0),
                      "dsc": T("ItemData_getDsc", 2, i, 7, 1), "mix": mix,
                      "disAsm": agree(lambda: s16(nat.g.ret("ItemData_getDisAsmIdx", i)), py[2].byte(i, 6),
                                      f"ItemData_getDisAsmIdx({i})")})

    def u8id(v):  # ItemData_getMixed*Idx: and #0xff; cmp #0xff; moveq 0xffff -> s16
        v &= 0xFF
        return -1 if v == 0xFF else v

    recipes = []
    for i in range(n[3]):
        row = {"id": i}
        for key, getter, slot, col in (("in0", "ItemData_getMixedItemIdx", 0, 2),
                                       ("in1", "ItemData_getMixedItemIdx", 1, 3),
                                       ("result0", "ItemData_getMixedResultIdx", 0, 4),
                                       ("result1", "ItemData_getMixedResultIdx", 1, 5)):
            row[key] = agree(lambda g=getter, s=slot: nat.s16(g, i, s), u8id(py[3].byte(i, col)),
                             f"{getter}({i},{slot})")
        recipes.append(row)
    by_item = {it["id"]: it for it in items}
    for rec in recipes:
        rec["reachable"] = any(rec["id"] in by_item[x]["mix"] for x in (rec["in0"], rec["in1"]) if x in by_item)

    parents: dict[int, list[int]] = {}
    for it in items:
        if it["disAsm"] >= 0:
            parents.setdefault(it["disAsm"], []).append(it["id"])
    disassembly = []
    for i in range(n[4]):
        slots = [agree(lambda s=s: s8(nat.g.ret("ItemData_getItemIdxDisAsm", i, s)), py[4].byte(i, 2 + s),
                       f"ItemData_getItemIdxDisAsm({i},{s})") for s in range(3)]
        count = 1 + (slots[1] >= 0) + (slots[2] >= 0)
        count = agree(lambda: s8(nat.g.ret("ItemData_getCountDisAsm", i)), count, f"ItemData_getCountDisAsm({i})")
        padding = slots == [0, 0, 0]
        if padding:
            # all-zero rows 16..141: no item's disAsm byte names them, so the
            # Item_processItemDisAsm @0x69dd4 insert loop can never run on them.
            if i in parents:
                raise ValueError(f"disasm row {i} is all-zero but item(s) {parents[i]} name it")
            outputs = []
        else:
            outputs = [v & 0xFF for v in slots[:count]]
            if slots[0] == -1 or (slots[1] < 0 <= slots[2]):
                raise ValueError(f"disasm row {i}: slot layout {slots} breaks the insert-loop model")
        disassembly.append({"id": i, "parentItems": parents.get(i, []),
                            "parentItem": (parents.get(i) or [None])[0],
                            "slots": slots, "count": count, "padding": padding, "outputs": outputs})
    endings = [{"id": i, "section": B("ItemData_getEndSection", 5, i, 2),
                "title": T("ItemData_getEndTitle", 5, i, 3, 0),
                "summary": T("ItemData_getEndSummary", 5, i, 3, 1),
                "dsc": T("ItemData_getEndDsc", 5, i, 3, 2),
                "hint": T("ItemData_getEndHint", 5, i, 3, 3)} for i in range(n[5])]
    keywords = []
    for i in range(n[6]):
        img = B("ItemData_getKeywordImgIdx", 6, i, 5)
        keywords.append({"id": i, "subject": T("ItemData_getKeywordSubect", 6, i, 6, 0),
                         "dsc": T("ItemData_getKeywordDsc", 6, i, 6, 1),
                         "category": B("ItemData_getKeywordCategory", 6, i, 2),
                         "getChar": B("ItemData_getKeywordGetChar", 6, i, 3),
                         "roomIdx": B("ItemData_getKeywordRoomIdx", 6, i, 4),
                         "imgIdx": None if img < 0 else img})
    goals = [{"id": i, "title": T("ItemData_getGoalTitle", 7, i, 2, 0),
              "dsc": T("ItemData_getGoalDsc", 7, i, 2, 1)} for i in range(n[7])]
    room_titles = [{"id": i, "name": T("ItemData_getRoomTitle", 8, i, 2, 0)} for i in range(n[8])]
    missions = [{"id": i, "title": T("ItemData_getMissionTitle", 9, i, 2, 0),
                 "dsc": T("ItemData_getMissionDsc", 9, i, 2, 1)} for i in range(n[9])]
    timeline = [{"id": i, "dsc": T("ItemData_getTimeLineDsc", 10, i, 2, 0)} for i in range(n[10])]

    text_banks = {}
    # t/T_NET (Text bank 8, NetMenu_init @0x82574) stages: NetMenu screens read it.
    for name in sorted(x for x in corpus.by_name if x.startswith("t/T_")):
        try:
            b = linked_bank(corpus.raw(name))
        except (AssertionError, ValueError, UnicodeDecodeError):
            continue  # not the linked framing (font tail tables)
        text_banks[name] = {"count": b["count"], "entries": [e["text"] for e in b["entries"]]}

    return {
        "format": "roomofprey3-content-v1", "sourceApkSha256": corpus.apk_sha,
        "counts": {"items": len(items), "recipes": len(recipes), "disassembly": len(disassembly),
                   "keywords": len(keywords), "chars": len(chars), "profiles": len(profiles),
                   "endings": len(endings), "goals": len(goals), "roomTitles": len(room_titles),
                   "missions": len(missions), "timeline": len(timeline), "textBanks": len(text_banks)},
        "nativeCheck": (f"{checked} values returned by the shipped ItemData_* getters (unicorn, "
                        "_iIDItemData bound to d/DI_00..10) equal the independent row walk")
        if nat is not None else "not run",
        "provenance": {
            "chars": "d/DI_00: getCharAge/Sex/Height (col 2/3/4; height &0xff) / getCharName/Job/Talent (col 5 skip 0/1/2)",
            "profiles": "d/DI_01: getProfileSubect/Dsc (col 2 skip 0/1); char = id / 10",
            "items": "d/DI_02: getMixIdx (col 2+slot, FOUR slots) / getDisAsmIdx (col 6) / getName/getDsc (col 7 skip 0/1)",
            "recipes": "d/DI_03: getMixedItemIdx (cols 2/3) / getMixedResultIdx (cols 4/5), 0xff -> -1; "
                       "reachable = an input item's mix bytes list the row",
            "disassembly": "d/DI_04: slots = getItemIdxDisAsm (col 2+slot) s8; count = getCountDisAsm @0x6a830; "
                           "outputs = slots[:count] as u8 (Item_processItemDisAsm @0x69dd4 insert loop; slot 0 may hold an "
                           "id >= 128, read back negative by the s8 getter); "
                           "all-zero padding rows (named by no item) -> []",
            "endings": "d/DI_05: getEndSection (col 2, NEW) / getEndTitle/Summary/Dsc/Hint (col 3 skip 0..3)",
            "keywords": "d/DI_06: getKeywordCategory/GetChar/RoomIdx/ImgIdx (cols 2/3/4/5; imgIdx null when <0) / "
                        "getKeywordSubect/Dsc (col 6 skip 0/1)",
            "goals": "d/DI_07: getGoalTitle/Dsc (col 2 skip 0/1)",
            "roomTitles": "d/DI_08: getRoomTitle (col 2) - mini-map index space 0..44",
            "missions": "d/DI_09: getMissionTitle/Dsc (col 2 skip 0/1)",
            "timeline": "d/DI_10: getTimeLineDsc (col 2)",
            "textBanks": "t/T_* linked banks ([u16 total][u16 count][u16 offs][NUL CP949]), id order; incl. t/T_NET (Text bank 8)",
        },
        "items": items, "recipes": recipes, "disassembly": disassembly, "keywords": keywords,
        "chars": chars, "profiles": profiles, "endings": endings, "roomTitles": room_titles,
        "goals": goals, "missions": missions, "timeline": timeline, "textBanks": text_banks,
    }


# ------------------------------------------------------ sprites-parsed.json
def image_of_definition(name: str) -> str | None:
    """sno->ino/MGR_, sao->iao/MGR_, po->po/MGR_, s->i/MGR_ (+ the _400 / GM_P_T / EC call-site names)."""
    fam, _, stem = name.partition("/")
    if fam not in ("sno", "sao", "po", "s") or not stem.startswith("SPR_"):
        return None
    if fam == "sno":
        return f"ino/MGR_{stem[4:]}"
    if fam == "sao":
        return f"iao/MGR_{stem[4:]}"
    if fam == "po":
        return f"po/{stem.replace('SPR_', 'MGR_', 1)}"
    if stem.endswith("_400"):
        return f"i/MGR_{stem[4:-4]}"
    if stem == "SPR_GM_P_T":
        return "i/MGR_GM_P"
    if stem.startswith("SPR_EC"):
        return "i/IMG_EC"
    return f"i/MGR_{stem[4:]}"


def parse_sprite3(data: bytes, name: str) -> tuple[dict, dict]:
    """SP_loadSprite @0x8b3d8 record grammar (third generation, independent walk).

    record := flags u8 (bit7 hasCollision, low7 N) | table[N] | G u8
      per action: dirCount s8 (<= 0: empty, nothing follows)
      per dir:    cellCount u8 (0: nothing follows)
      per cell:   F s8 partCount | parts | box (hasCollision only)
      part:       b0 == 0x7F -> 4B skip; b0 & 0x80 -> 9B wide; else 4B narrow
      box:        colX u16 LE; colX == 0x7FFF -> no body, else colY colW colH u16 LE
                  (UM_ByteToInt16 @0x8f5dc; values read back s16)
    Cell word = 50*dir + cell; blobOffset = F position - first F position.
    """
    pos = 0

    def take(k):
        nonlocal pos
        if pos + k > len(data):
            raise ValueError(f"{name}: truncated at {pos}")
        chunk = data[pos:pos + k]
        pos += k
        return chunk

    flags = take(1)[0]
    has_collision = bool(flags & 0x80)
    table = list(take(flags & 0x7F))
    action_count = take(1)[0]
    actions, raw_actions = [], []
    origin = -1
    cell_total = part_total = 0
    max_child = -1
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
                    if pos >= len(data):
                        raise ValueError(f"{name}: part truncated at {pos}")
                    b0 = data[pos]
                    body = take(4 if b0 == PART_SKIP or not b0 & 0x80 else 9)
                    raw_parts.append(body.hex())
                    if b0 == PART_SKIP:
                        parts.append({"skip": True})
                        continue
                    part = {"type": (b0 >> 5) & 3, "child": body[1], "x": s8(body[2]), "y": s8(body[3])}
                    if b0 & 0x80:
                        part.update({"wide": True, "param": body[4], "effectArgs": body[5:9].hex()})
                    max_child = max(max_child, body[1])
                    parts.append(part)
                box = raw_box = None
                if has_collision:
                    bstart = pos
                    cx, = struct.unpack("<H", take(2))
                    box = {"colX": s16(cx)}
                    if cx != COL_BOX_SENTINEL:
                        cy, cw, ch = struct.unpack("<HHH", take(6))
                        box.update({"colY": s16(cy), "colW": s16(cw), "colH": s16(ch)})
                    raw_box = data[bstart:pos].hex()
                dr["cells"].append({"index": k, "wordIndex": 50 * j + k, "blobOffset": start - origin,
                                    "partCount": max(f, 0), "parts": parts, "box": box})
                raw_cells.append({"i": k, "F": f, "start": start, "parts": raw_parts, "box": raw_box})
                cell_total += 1
                part_total += len(parts)
    if pos != len(data):
        raise ValueError(f"{name}: {len(data) - pos} bytes after the last action")
    entry = {
        "name": name, "family": name.split("/", 1)[0], "pairedImage": image_of_definition(name),
        "byteLength": len(data), "sha256": sha256(data), "status": "parsed-exact-eof",
        "header": {"flagsByte": flags, "hasCollision": has_collision, "tableLen": len(table),
                   "table": table, "actionCount": action_count},
        "actionCount": action_count, "cellTotal": cell_total, "partTotal": part_total,
        "maxChild": max_child, "actions": actions,
    }
    return entry, {"partStreamOrigin": origin, "actions": raw_actions}


def native_sprite_check(guest: Guest3, data: bytes, entry: dict, raw: dict, scratch: tuple[int, int]):
    """Run the shipped SP_loadSprite on `data` and compare every loader store."""
    from unicorn import UC_HOOK_MEM_WRITE
    images, _child_table = scratch
    guest.resource = data
    guest.allocs.clear()
    guest.memcpys.clear()
    block, name = guest.alloc(0x40), guest.alloc(16)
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
    head, what = entry["header"], entry["name"]
    G = head["actionCount"]
    if blk[0] != (head["flagsByte"] & 0x80) or u32(4) != head["tableLen"] or blk[0x10] != G:
        raise ValueError(f"{what}: native header differs")
    if list(guest.read(u32(0xC), head["tableLen"])) != head["table"]:
        raise ValueError(f"{what}: native table differs")
    if [s8(b) for b in guest.read(u32(0x18), G)] != [a["dirCount"] for a in entry["actions"]]:
        raise ValueError(f"{what}: native dirCounts differ")
    region = u32(0x20)
    stores = [(a - region, s, v) for a, s, v in writes if region <= a < region + ACTION_STRIDE * G]
    # native blob origin: the action-0/dir-0/cell-0 F byte (`asrs` on g|j|k @0x8b5e8,
    # `streq r4,[sp,#0x40]` @0x8b610); 0 when that cell does not exist.
    a0 = entry["actions"][0] if G else None
    native_origin = 0
    if a0 and not a0["empty"] and a0["dirs"][0]["cellCount"] > 0:
        native_origin = raw["actions"][0][0][0]["start"]
    want_counts, want_words = [], []
    for act, raw_dirs in zip(entry["actions"], raw["actions"]):
        for dr, raw_cells in zip(act["dirs"], raw_dirs):
            want_counts.append((act["index"] * ACTION_STRIDE + dr["index"], dr["cellCount"]))
            for cell, rc in zip(dr["cells"], raw_cells):
                want_words.append((act["index"] * ACTION_STRIDE + CELL_WORDS + 4 * cell["wordIndex"],
                                   (rc["start"] - native_origin) & 0xFFFFFFFF))
    got_counts = [(o, v & 0xFF) for o, s, v in stores if s == 1]
    got_words = [(o, v & 0xFFFFFFFF) for o, s, v in stores if s == 4]
    if got_counts != want_counts:
        raise ValueError(f"{what}: native cellCount stores differ")
    if got_words != want_words:
        raise ValueError(f"{what}: native cell-word stores differ")
    extents = [o for o, s, v in stores if s == 2]
    if any((o % ACTION_STRIDE) < EXTENT_W for o in extents):
        raise ValueError(f"{what}: u16 store outside the per-cell extent tables")
    if head["hasCollision"]:
        arrays = [u32(off) for off in (0x28, 0x2C, 0x30, 0x34)]
        got_box = [(arrays.index(arr), (a - arr) // 2, s16(v))
                   for a, s, v in writes if s == 2
                   for arr in arrays if arr <= a < arr + 2 * G]
        want_box = []
        for act in entry["actions"]:
            for dr in act["dirs"]:
                if not dr["cells"]:
                    continue
                b = dr["cells"][0]["box"]  # only k == 0 writes (@0x8b904-0x8b918, 0x8b92c-0x8b934)
                want_box.append((0, act["index"], b["colX"]))
                if b["colX"] != COL_BOX_SENTINEL:
                    want_box += [(1, act["index"], b["colY"]), (2, act["index"], b["colW"]),
                                 (3, act["index"], b["colH"])]
        if got_box != want_box:
            raise ValueError(f"{what}: native collision-box stores differ")
    blob = guest.memcpys
    if (len(blob) != 1 or blob[0][1] != guest.resource_addr + native_origin
            or blob[0][2] != len(data) - native_origin):
        raise ValueError(f"{what}: native part-stream copy is not [origin, EOF)")


def build_sprite_spec(corpus: Corpus, guest: Guest3 | None) -> tuple[dict, dict]:
    scratch = None
    if guest is not None:
        child_table = guest.alloc(256 * 0x18)          # zero dims: extents are not compared
        images = guest.alloc(32 * 4)
        guest.uc.mem_write(images, struct.pack("<32I", *([child_table] * 32)))
        scratch = (images, child_table)
    sprites, raw_dump, pair_issues = [], {}, []
    native_checked = 0
    for name in sorted(corpus.by_name):
        fam = name.split("/", 1)[0]
        if fam not in ("sno", "sao", "po", "s") or "/SPR_" not in name:
            continue
        rec = corpus.by_name[name]
        data = corpus.raw(name)
        entry, raw = parse_sprite3(data, name)
        entry["recordIndex"] = rec["index"]
        entry["recordHash"] = rec["hash"]
        cont = corpus.by_name.get(entry["pairedImage"])
        entry["containerChildren"] = len(cont.get("imageIds") or []) if cont else None
        if cont is None:
            pair_issues.append({"name": name, "pairedImage": entry["pairedImage"], "issue": "missing-container"})
        elif entry["maxChild"] >= entry["containerChildren"]:
            pair_issues.append({"name": name, "pairedImage": entry["pairedImage"], "issue": "child-overflow",
                                "maxChild": entry["maxChild"], "children": entry["containerChildren"]})
        if guest is not None:
            native_sprite_check(guest, data, entry, raw, scratch)
            native_checked += 1
        sprites.append(entry)
        raw_dump[name] = raw
    paired = {}
    for s in sprites:
        paired.setdefault(s["pairedImage"], []).append(s["name"])
    containers = []
    for cname in sorted(paired):
        rec = corpus.by_name.get(cname)
        if rec is None:
            continue
        data = corpus.raw(cname)
        containers.append({"name": cname, "recordIndex": rec["index"],
                           "imageCount": len(rec.get("imageIds") or []),
                           "headerChildCount": struct.unpack_from("<I", data, 0)[0] if len(data) >= 4 else None,
                           "pairedDefinitions": paired[cname]})
    by_family = {}
    for s in sprites:
        by_family[s["family"]] = by_family.get(s["family"], 0) + 1
    spec = {
        "format": "roomofprey3-sprites-parsed-v1", "sourceApkSha256": corpus.apk_sha,
        "grammar": parse_sprite3.__doc__.strip(),
        "nativeCheck": ("every definition was also loaded by the shipped SP_loadSprite @0x8b3d8 "
                        "(unicorn): header/table/dirCount/cellCount/cell-word/k==0 box stores and the "
                        "part-stream copy equal this walk (native cell words are relative to the "
                        "action-0/dir-0/cell-0 F byte, or the record start when that cell is absent; "
                        "blobOffset here is relative to the first F byte)") if guest else "not run",
        "summary": {"definitions": len(sprites), "parsedExact": len(sprites), "failing": 0,
                    "byFamily": dict(sorted(by_family.items())),
                    "collisionDefinitions": sum(1 for s in sprites if s["header"]["hasCollision"]),
                    "containers": len(containers), "nativeChecked": native_checked,
                    "pairIssues": pair_issues},
        "sprites": sprites, "containers": containers,
    }
    return spec, raw_dump


# ------------------------------------------------------------------ main
def build_particles(corpus: Corpus) -> dict:
    """The particle-set records ParticleOpen @0x86080 parses, as verbatim payload hex
    for src/game/rop3/particle3.js: the cursor's "p/P_CUR" (Cursor_loadRes @0x374c8)
    and the sixteen cond-18 map-par configs "po/PAR_PO_%02d" (Objects_makeParObj
    @0x840c8: sprintf @0x8413c, UM_LoadRes @0x84148)."""
    out = {}
    for name in sorted(n for n in corpus.by_name if n.startswith("p/") or n.startswith("po/PAR_PO_")):
        out[name] = corpus.raw(name).hex()
    return {"format": "roomofprey3-particles-v1", "apkSha256": corpus.apk_sha, "records": out}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--stage", action="store_true", help="also write public/assets3/content.json")
    ap.add_argument("--no-native", action="store_true", help="skip the unicorn cross-checks")
    args = ap.parse_args()
    if not (ASSETS / "manifest.json").exists() or not RECORDS.exists():
        print("build_rop3_extras: extraction dump missing (run extract_assets.py on the RoP3 APK)",
              file=sys.stderr)
        return 2
    corpus = Corpus()
    elf = None if args.no_native else guest_bytes()
    try:
        content = build_content(corpus, Guest3(elf) if elf else None)
        spec, raw_dump = build_sprite_spec(corpus, Guest3(elf) if elf else None)
    except ValueError as err:
        print(f"build_rop3_extras: {err}", file=sys.stderr)
        return 1
    write_json(CONTENT, content)
    write_json(SPRITES_PARSED, spec)
    write_json(PARSED_RAW, raw_dump)
    if args.stage:
        SERVED_CONTENT.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(CONTENT, SERVED_CONTENT)
        write_json(SERVED_PARTICLES, build_particles(corpus))
    print(json.dumps({"content": content["counts"], "contentCheck": content["nativeCheck"],
                      "sprites": {k: v for k, v in spec["summary"].items() if k != "pairIssues"},
                      "pairIssues": len(spec["summary"]["pairIssues"]),
                      "staged": args.stage}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
