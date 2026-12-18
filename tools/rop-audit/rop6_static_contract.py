#!/usr/bin/env python3
"""RoP6 (Pack 6, "Gray City 2" / 회색도시 2) static binary contract extractor.

Deterministic ground-truth verifier: parses the staged `gameui` form blobs,
the ARM32 ELFs + symbol tables, sprite/costume/slm/image assets, and the
`OnConstruct` Thumb-2 bind loops directly from the binaries, then mechanically
cross-checks the web port in `src/packs/rop6/`.

Ground truth sources (read-only):
  - `.cache/apk-kb/rop6/binaries/libmyst2.theater.5579f076.arm32` (primary:
    its `cBaseForm*::ID` block covers forms 1..56, incl. PassDecode 42 and
    Theater 43..56)
  - `.cache/apk-kb/rop6/binaries/libmyst2.original.4a6c17d3.arm32`
    (cross-check: ID block covers 1..41; factory kind map must agree)
  - `reference/kb/rop6/symbols.json` (`guest_theater` + `guest` symbols)
  - `public/assets6/blobs/{gameui,sprite,costume,slm}.png/*.bin` staged blobs
    (with `containers/*.png` `ftt\\0` fallback for gameui/sprite), plus
    `public/assets6/image-index.json` (1,940 image sets)

Pack-6 binary deltas vs Pack 5 (all re-derived from theater disassembly):
  * control records carry a new `s32 link` word at rec+0x10 (the element's
    pool name offset; `cflUiElement::Construct` theater @0x242a96-0x242aaa
    stores poolBase+link into [el+0x34] iff link >= 0), shifting every leaf
    tail by +4 vs Pack 5 and moving the container child count to rec+0x14;
  * the element factory (`cflUiContainer::ConstructElement` theater
    @0x248358) is a 19-way `tbb` (kinds 0..18) inserting kind 4
    `cflUiSpriteGroup` and shifting Button..SplitCell by +1 (kinds 11/14
    land on the NULL arm);
  * the registration gate is `link >= 0` (`[el+0x34] != 0`), NOT Pack 5's
    id-word bit0;
  * `SpriteGroup` copies 0x30 bytes from the record (`Construct` theater
    @0x24702c): five (set,data) state slots at rec+0x14..+0x27 (the
    `ChangeState` legs load el+0x50/0x54/0x58/0x5c/0x60), the parent-link
    pool offset at rec+0x28 (`GetLinkedElementName` loads el+0x64) and the
    sound-name pool offset at rec+0x2c -- seven tail words from +0x14,
    which `render/spritestate.js` counts as 7 slots while `ui/forms.js`
    decodes the 5 slots + `parentLinkOffset` at +0x28 + sound name at
    +0x2c (all 7 words mapped);
  * geometry scaling in `cflUiElement::Construct` (theater @0x242a00) is
    `vmla.f32` through the literal triple (hi=1.00001001f @0x3f800054,
    bias=0.5f @0x3f000000, lo=0.99998999f @0x3f7fff58): zoom 1.0 sits in
    the band and stores the raw authored integers; the anchor cascade is
    `fnUiAdjustAreaByAnchor` theater @0x23e0b4 (align byte rec+0x15,
    margin extras s16 rec+0x18/+0x1a, per `DrawPanel::Construct`).

`OnConstruct` extraction is branch-aware: a CFG walk discovers reachable
basic blocks (conditional/unconditional branches, cbz/cbnz, tbb tables,
pop-pc/bx terminators) so literal pools and error legs never truncate the
scan and binds after the first branch are still found. Descent follows
direct `bl` callees of `OnConstruct` whose method is an `Init`/`Handler`
helper of the same class. Bind idiom: element from `[this,#member]` (or a
stack/struct array spilled from member loads, expanded per element),
`movs r1,#eventKind`, handler thunk via the stub GOT, `blx` through
vtable slot 0x94 (`SetEventHandler`); slot 0x5c calls are recorded as
visibility (`Show`) candidates. Member->name joins come from the
name-lookup sequence (PC-relative pool strings stored to `[this,#member]`).

Findings categories: `oob_sprite`, `oob_image`, `oob_costume`, `oob_slm`,
`form_tree_parity`, `hydration_hidden_mismatch`, `wiring_ev1_missing`
(interactive keypress, event 1), `wiring_ev3_painter_hook` (OnDraw, event 3).
Dead/server-fed forms (24, 32, 34, 35, 38, 39) are classified separately
(info) from active forms (1..23, 25..31, 33, 36, 37, 40..56).

CLI:
  --out [path]  indented UTF-8 JSON report (default when valueless:
                `.analysis/rop6/parity/static-contract-report.json`)
  --json        print full JSON report to stdout
  --check       exit 1 iff summary.errorCount > 0
  --canary      inject synthetic schema/OOB/wiring faults in-memory;
                exit 0 iff 100% are detected
"""

from __future__ import annotations

import argparse
import json
import lzma
import re
import struct
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]
for _extra in (
    _ROOT / ".venv-audit" / "Lib" / "site-packages",
    _ROOT / ".analysis" / "rop1" / "unicorn-runtime",
):
    _s = str(_extra)
    if _extra.is_dir() and _s not in sys.path:
        sys.path.insert(0, _s)

try:
    from capstone import CS_ARCH_ARM, CS_MODE_THUMB, Cs
except Exception:  # pragma: no cover - environment guard
    Cs = None  # type: ignore[assignment]
    CS_ARCH_ARM = CS_MODE_THUMB = None  # type: ignore[assignment]

try:
    from elftools.elf.elffile import ELFFile
except Exception:  # pragma: no cover - environment guard
    ELFFile = None  # type: ignore[assignment,misc]

DESIGN_W = 1280
DESIGN_H = 768
ID_HIDDEN = 0x00008000
REG_GATE_LINK_MIN = 0

DEAD_SERVER_FORMS = frozenset((24, 32, 34, 35, 38, 39))
ALL_FORMS = tuple(range(1, 57))
EVENT_NAMES = {1: "OnKeypress", 2: "OnAction", 3: "OnDraw",
               4: "OnSpriteEnd", 6: "OnProcess"}
EVENT_IDS = {v: k for k, v in EVENT_NAMES.items()}

# Binary ground-truth schema constants (theater disassembly; see docstring).
BIN_FORM_HEADER_SIZE = 0x1C
BIN_CONTAINER_KINDS = {9: 0x20, 10: 0x20, 15: 0x20, 18: 0x18}
BIN_KIND_NAMES = {
    0: "Image", 1: "LabelNum", 2: "LabelStr", 3: "Sprite",
    4: "SpriteGroup", 5: "Button", 6: "ImageList", 7: "EditBox",
    8: "Custom", 9: "Panel", 10: "SplitContainer", 12: "DERect",
    13: "DEImage", 15: "DrawPanel", 16: "DockLabelNum",
    17: "DockLabelStr", 18: "SplitCell",
}
# Fallback SpriteGroup shape if disassembly extraction is unavailable:
# five slot bases (el+0x50..+0x60 step 4 -> rec+0x14..+0x24), tail words
# from +0x14 to the sound offset inclusive = 7.
BIN_SG_SLOT_BASES_FALLBACK = (0x14, 0x18, 0x1C, 0x20, 0x24)
BIN_SG_TAIL_WORDS_FALLBACK = 7
BIN_SG_LINK_NAME_OFF = 0x28
BIN_SG_SOUND_NAME_OFF = 0x2C
BIN_SG_TAIL_FROM = 0x14


# ---------------------------------------------------------------------------
# small helpers
# ---------------------------------------------------------------------------


def u16le(buf: bytes, at: int) -> int:
    return buf[at] | (buf[at + 1] << 8)


def s16le(buf: bytes, at: int) -> int:
    v = u16le(buf, at)
    return v - 0x10000 if v >= 0x8000 else v


def u32le(buf: bytes, at: int) -> int:
    return struct.unpack_from("<I", buf, at)[0]


def s32le(buf: bytes, at: int) -> int:
    return struct.unpack_from("<i", buf, at)[0]


def s32(v: int) -> int:
    v &= 0xFFFFFFFF
    return v - 0x100000000 if v >= 0x80000000 else v


def hexva(v) -> str:
    if v is None:
        return None  # type: ignore[return-value]
    return "0x%x" % (v & 0xFFFFFFFF)


def read_bytes(path: Path) -> bytes:
    with path.open("rb") as fh:
        return fh.read()


def read_text(path: Path) -> str:
    with path.open("r", encoding="utf-8", errors="replace") as fh:
        return fh.read()


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def _trunc_half(v: int) -> int:
    return v // 2 if v >= 0 else -((-v) // 2)


def _trunc_quarter(v: int) -> int:
    return v // 4 if v >= 0 else -((-v) // 4)


# ---------------------------------------------------------------------------
# findings collector
# ---------------------------------------------------------------------------

CATEGORIES = (
    "oob_sprite",
    "oob_image",
    "oob_costume",
    "oob_slm",
    "form_tree_parity",
    "hydration_hidden_mismatch",
    "wiring_ev1_missing",
    "wiring_ev3_painter_hook",
)


class Findings:
    def __init__(self) -> None:
        self.items: list[dict] = []
        self._seen: set[tuple] = set()

    def add(self, severity, category, message, *, form_id=None,
            native_symbol=None, native_va=None, js_file=None, js_line=None,
            expected=None, actual=None):
        key = (severity, category, form_id, js_file, js_line, message,
               native_symbol, native_va)
        if key in self._seen:
            return
        self._seen.add(key)
        self.items.append({
            "severity": severity,
            "category": category,
            "formId": form_id,
            "nativeSymbol": native_symbol,
            "nativeVa": hexva(native_va) if isinstance(native_va, int) else native_va,
            "jsFile": js_file,
            "jsLine": js_line,
            "message": message,
            "expected": expected or {},
            "actual": actual or {},
        })

    def counts(self):
        by_cat = {c: 0 for c in CATEGORIES}
        errors = warnings = infos = 0
        for f in self.items:
            by_cat[f["category"]] = by_cat.get(f["category"], 0) + 1
            if f["severity"] == "error":
                errors += 1
            elif f["severity"] == "warning":
                warnings += 1
            elif f["severity"] == "info":
                infos += 1
        return errors, warnings, infos, by_cat


def finding_dict(severity, category, message, **kw):
    """Standalone finding (canary/detector reuse) with the report shape."""
    f = Findings()
    f.add(severity, category, message, **kw)
    return f.items[0] if f.items else None


# ---------------------------------------------------------------------------
# `ftt\0` container decoding (fallback when staged blobs are absent)
# ---------------------------------------------------------------------------


def _lzma1_raw_decode(raw: bytes, out_size: int, dict_size: int) -> bytes:
    filters = [{
        "id": lzma.FILTER_LZMA1,
        "dict_size": dict_size if dict_size >= 4096 else 4096,
        "lc": 0, "lp": 0, "pb": 0,
    }]
    dec = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=filters)
    out = bytearray()
    remaining = raw
    while len(out) < out_size:
        chunk = dec.decompress(remaining, max_length=out_size - len(out))
        out += chunk
        remaining = b""
        if dec.eof:
            break
        if not chunk and dec.needs_input:
            break
    return bytes(out[:out_size])


def _ftt_file_bytes(data: bytes, at: int) -> bytes:
    lo = u32le(data, at + 4)
    out_size = u32le(data, at + 8)
    codec = lo & 0x7F
    payload = at + 12
    if codec == 0:
        return data[payload:payload + out_size]
    if codec == 6:
        comp_size = lo >> 8
        comp = data[payload:payload + comp_size]
        if len(comp) < 13:
            raise ValueError(f"lzma chunk @{at}: only {len(comp)} bytes")
        dict_size = u32le(comp, 1)
        return _lzma1_raw_decode(comp[13:], out_size, dict_size)
    raise ValueError(f"ftt chunk @{at}: unknown codec {codec}")


def _parse_ftt_chunk(data: bytes, at: int, depth: int):
    if depth > 8 or at + 4 > len(data):
        raise ValueError(f"ftt chunk @{at}: out of range")
    typ = data[at]
    count = u16le(data, at + 2)
    if typ == 0:
        table_at = at + 4
        base = table_at + count * 4
        if base > len(data):
            raise ValueError(f"ftt dir @{at}: table past EOF")
        children = []
        for i in range(count):
            off = u32le(data, table_at + i * 4)
            children.append(_parse_ftt_chunk(data, base + off, depth + 1))
        return ("dir", children)
    if typ == 1:
        return ("file", _ftt_file_bytes(data, at))
    raise ValueError(f"ftt chunk @{at}: bad tag type {typ}")


def parse_ftt_container(data: bytes):
    if len(data) < 16:
        raise ValueError("ftt container too short")
    kind, children = _parse_ftt_chunk(data, 12, 0)
    if kind != "dir":
        raise ValueError("ftt root is not a dir chunk")
    return children


# ---------------------------------------------------------------------------
# gameui form parser (binary ground truth, Pack 6 schema; mirrors the
# proven `parseRoP6Form` layout with the +4 link word and SpriteGroup tail)
# ---------------------------------------------------------------------------


class FormParseError(ValueError):
    pass


def _need(buf: bytes, at: int, size: int, what: str):
    if at + size > len(buf):
        raise FormParseError(f"{what} [{at},{at + size}) past {len(buf)}")


def pool_string(info: bytes, pool_off: int, off: int):
    """Pool string at pool_off+off in `0.bin`, or None (binder semantics)."""
    if off < 0 or off == 0xFFFFFFFF:
        return None
    start = pool_off + off
    if start >= len(info):
        return None
    end = info.find(b"\x00", start)
    if end < 0:
        end = len(info)
    if end == start:
        return None
    try:
        return info[start:end].decode("utf-8")
    except UnicodeDecodeError:
        return info[start:end].decode("utf-8", "replace")


def _anchor_axis(parent: int, pos: int, size: int, mode: int, keep: int,
                 margin: int, axis: str):
    """One axis of `fnUiAdjustAreaByAnchor` (theater @0x23e0b4 legs as
    decoded in summary.js `rop6AnchorAdjustPanel`, quarter legs included --
    the JS port refuses seven of them by name; the census here records
    which legs actually fire on shipped panels)."""
    p, s = pos, size
    if mode == 0:
        if keep == 1:
            s = parent - margin - pos
        elif keep == 2:
            if axis == "y":
                s = _trunc_half(parent) - margin - pos
            else:
                # binary x-mode0/keep2 leg: quarter(parent) - margin - pos
                q = (parent + 3) // 4 if parent >= 0 else -((-parent) // 4)
                s = q - margin - pos
    elif mode == 1:
        p = pos + _trunc_half(parent)
        if keep == 1:
            s = _trunc_half(parent) - margin - pos
        elif keep == 2:
            s = _trunc_quarter(parent) - margin - pos
        elif keep == 3:
            p = _trunc_half(parent + 1 - size)
    elif mode == 2:
        if keep == 1:
            p = margin
            s = parent - pos - margin
        elif keep == 0:
            p = parent - (margin + size + pos)
        elif keep == 2:
            p = margin + _trunc_half(parent)
            s = _trunc_half(parent) - pos - margin
    else:
        if keep == 1:
            p = margin
            s = _trunc_half(parent) - pos - margin
        elif keep == 0:
            p = _trunc_half(parent) - (margin + size + pos)
        elif keep == 2:
            p = margin + _trunc_quarter(parent)
            s = _trunc_quarter(parent) - pos - margin
    return p, s, (axis, mode, keep)


def anchor_adjust(parent_w: int, parent_h: int, x: int, y: int, w: int,
                  h: int, align: int, r8: int, r7: int):
    """`rop6AnchorAdjustPanel` full-leg replica. Returns (rect, legs_fired)."""
    nx, nw, legx = _anchor_axis(parent_w, x, w, (align >> 6) & 3,
                                (align >> 4) & 3, r8, "x")
    ny, nh, legy = _anchor_axis(parent_h, y, h, (align >> 2) & 3,
                                align & 3, r7, "y")
    return {"x": nx, "y": ny, "w": nw, "h": nh}, (legx, legy)


# Legs the JS port refuses by name in rop6AnchorAdjustPanel (throw sites):
# X: modes 0/1/2/3 with keep2; Y: modes 1/2/3 with keep2 (Y mode0 keep2 is
# implemented in JS).
JS_REFUSED_ANCHOR_LEGS = frozenset({
    ("x", 0, 2), ("x", 1, 2), ("x", 2, 2), ("x", 3, 2),
    ("y", 1, 2), ("y", 2, 2), ("y", 3, 2),
})


def parse_form_blob(b: bytes, form_index: int, info: bytes,
                    pool_off: int) -> dict:
    form_id = form_index + 1
    if len(b) < BIN_FORM_HEADER_SIZE:
        raise FormParseError(f"form {form_id}: {len(b)} < {BIN_FORM_HEADER_SIZE}")
    count = b[0x14]
    if BIN_FORM_HEADER_SIZE + count * 2 > len(b):
        raise FormParseError(f"form {form_id}: child table past EOF")
    header = {
        "idWord": u32le(b, 0), "id16": u16le(b, 4),
        "x": s16le(b, 8), "y": s16le(b, 10),
        "w": u16le(b, 12), "h": u16le(b, 14), "count": count,
    }
    flat: list[dict] = []

    def parse_control(at: int, depth: int, chain: set,
                      ancestor_hidden: bool) -> dict:
        _need(b, at, 0x14, f"form {form_id} @{at} base+link")
        kind = b[at + 6]
        kind_name = BIN_KIND_NAMES.get(kind)
        if kind_name is None:
            raise FormParseError(
                f"form {form_id} @{at}: unknown control kind {kind}")
        if at in chain:
            raise FormParseError(f"form {form_id} @{at}: containment cycle")
        chain.add(at)
        id_word = u32le(b, at)
        link = s32le(b, at + 0x10)
        own_hidden = bool(id_word & ID_HIDDEN)
        ctl = {
            "offset": at, "kind": kind, "kindName": kind_name,
            "idWord": id_word, "id16": u16le(b, at + 4),
            "flags8": b[at + 7],
            "x": s16le(b, at + 8), "y": s16le(b, at + 10),
            "w": u16le(b, at + 12), "h": u16le(b, at + 14),
            "link": link,
            "name": pool_string(info, pool_off, link) if link >= 0 else None,
            "registered": link >= REG_GATE_LINK_MIN,
            "depth": depth, "children": [], "tail": {},
            "ownHidden": own_hidden,
            "effectiveHidden": bool(ancestor_hidden or own_hidden),
            "ancestorHidden": bool(ancestor_hidden),
            "regIndex": None,
            "spriteSetId": None, "spriteIndex": None,
            "spriteSlots": None,
            "linkName": None, "linkNameOffset": None,
            "soundName": None, "soundNameOffset": None,
            "anchor": None, "margin1": 0, "margin2": 0,
            "rect": None,
        }
        flat.append(ctl)
        eff_hidden = ctl["effectiveHidden"]
        table_off = BIN_CONTAINER_KINDS.get(kind)
        if table_off is not None:
            _need(b, at, table_off, f"form {form_id} @{at} {kind_name} header")
            child_count = b[at + 0x14]
            ctl["tail"] = {"count": child_count}
            ctl["anchor"] = b[at + 0x15]
            if table_off >= 0x18:
                ctl["margin1"] = s16le(b, at + 0x18)
                ctl["margin2"] = s16le(b, at + 0x1A)
            table_at = at + table_off
            _need(b, table_at, child_count * 2,
                  f"form {form_id} @{at} child table")
            for i in range(child_count):
                child_at = u16le(b, table_at + i * 2)
                ctl["children"].append(
                    parse_control(child_at, depth + 1, chain, eff_hidden))
            chain.discard(at)
            return ctl
        # Leaf tails start at +0x14 (after base16 + link word).
        if kind == 3:
            _need(b, at, 0x1C, f"form {form_id} @{at} Sprite tail")
            ctl["spriteSetId"] = s16le(b, at + 0x14)
            ctl["spriteIndex"] = s16le(b, at + 0x16)
            ctl["tail"] = {
                "spriteSetId": ctl["spriteSetId"],
                "spriteIndex": ctl["spriteIndex"],
                "tileStepX": u16le(b, at + 0x18),
                "tileStepY": u16le(b, at + 0x1A),
            }
        elif kind == 4:
            _need(b, at, 0x30, f"form {form_id} @{at} SpriteGroup tail")
            slots = []
            for i in range(5):
                slots.append({
                    "set": s16le(b, at + 0x14 + i * 4),
                    "data": s16le(b, at + 0x16 + i * 4),
                })
            ctl["spriteSlots"] = slots
            ctl["linkNameOffset"] = s32le(b, at + BIN_SG_LINK_NAME_OFF)
            ctl["soundNameOffset"] = s32le(b, at + BIN_SG_SOUND_NAME_OFF)
            ctl["linkName"] = pool_string(
                info, pool_off, ctl["linkNameOffset"])
            ctl["soundName"] = pool_string(
                info, pool_off, ctl["soundNameOffset"])
            ctl["tail"] = {
                "slots": slots,
                "linkNameOffset": ctl["linkNameOffset"],
                "soundNameOffset": ctl["soundNameOffset"],
                # The seven tail words from +0x14 (5 slots + link + sound).
                "tailWords": [u32le(b, at + 0x14 + i * 4) for i in range(7)],
            }
            if slots and slots[0]["set"] >= 0:
                ctl["spriteSetId"] = slots[0]["set"]
                ctl["spriteIndex"] = slots[0]["data"]
        elif kind == 8:
            _need(b, at, 0x18, f"form {form_id} @{at} Custom tail")
            ctl["tail"] = {"customParam": s32le(b, at + 0x14)}
        else:
            ctl["tail"] = {"rawWord": u32le(b, at + 0x14)
                           if at + 0x18 <= len(b) else None}
        chain.discard(at)
        return ctl

    chain: set[int] = set()
    children = []
    for i in range(count):
        at = u16le(b, BIN_FORM_HEADER_SIZE + i * 2)
        children.append(parse_control(at, 0, chain, False))

    reg_order: list[dict] = []

    def visit(c):
        if c["registered"]:
            reg_order.append(c)
        for ch in c["children"]:
            visit(ch)

    for ch in children:
        visit(ch)
    for idx, c in enumerate(reg_order):
        c["regIndex"] = idx
    legs_fired: dict = {}
    _apply_anchored_layout(children, DESIGN_W, DESIGN_H, legs_fired)
    return {
        "formIndex": form_index, "formId": form_id, "header": header,
        "children": children, "regOrder": reg_order, "flat": flat,
        "blobSize": len(b), "anchorLegsFired": legs_fired,
    }


def _apply_anchored_layout(children, surf_w: int, surf_h: int, legs_fired: dict):
    """1280x768 rest layout: kinds 9/15 re-anchor (summary.js parity)."""

    def walk(c, ox, oy, pw, ph):
        x, y, w, h = c["x"], c["y"], c["w"], c["h"]
        if c["kind"] in (9, 15):
            a = (c["anchor"] or 0) & 0xFF
            rel, legs = anchor_adjust(pw, ph, x, y, w, h, a,
                                      c["margin1"], c["margin2"])
            x, y, w, h = rel["x"], rel["y"], rel["w"], rel["h"]
            for leg in legs:
                legs_fired[leg] = legs_fired.get(leg, 0) + 1
        c["rect"] = {"x": ox + x, "y": oy + y, "w": w, "h": h}
        for ch in c["children"]:
            walk(ch, c["rect"]["x"], c["rect"]["y"], w, h)

    for c in children:
        walk(c, 0, 0, surf_w, surf_h)


# ---------------------------------------------------------------------------
# ELF image + symbols
# ---------------------------------------------------------------------------


class ElfImage:
    def __init__(self, path: Path):
        self.sections: list[tuple[int, bytes]] = []
        self.ok = False
        self.path = path
        if ELFFile is None or not path.is_file():
            return
        with path.open("rb") as fh:
            elf = ELFFile(fh)
            for sec in elf.iter_sections():
                addr = sec.header.sh_addr
                if not addr:
                    continue
                if sec.header.sh_type == "SHT_NOBITS":
                    self.sections.append(
                        (addr, b"\x00" * sec.header.sh_size))
                    continue
                try:
                    self.sections.append((addr, sec.data()))
                except Exception:
                    continue
        self.ok = True

    def read(self, va: int, n: int) -> bytes:
        va &= 0xFFFFFFFF
        for addr, data in self.sections:
            if addr <= va < addr + len(data):
                off = va - addr
                return data[off:off + n]
        return b""

    def u32(self, va: int):
        b = self.read(va, 4)
        if len(b) < 4:
            return None
        return struct.unpack("<I", b)[0]

    def cstring(self, va: int, limit: int = 256):
        raw = self.read(va, limit)
        if not raw:
            return None
        end = raw.find(b"\x00")
        if end < 0:
            return None
        try:
            s = raw[:end].decode("utf-8")
        except UnicodeDecodeError:
            return None
        if not s or any(ord(c) < 0x20 for c in s):
            return None
        return s


def demangle_segments(name: str):
    """Length-prefixed segments of an Itanium `_ZN...E` name."""
    if not name.startswith("_ZN"):
        return []
    segs = []
    i = 3
    while i < len(name):
        ch = name[i]
        if ch == "E" or ch == "I":
            break
        if ch.isdigit():
            j = i
            while j < len(name) and name[j].isdigit():
                j += 1
            ln = int(name[i:j])
            seg = name[j:j + ln]
            if len(seg) != ln:
                break
            segs.append(seg)
            i = j + ln
            continue
        break
    return segs


def load_symbols(root: Path, findings: Findings):
    """{binary_key: [(va,size,name)], ...} from reference/kb/rop6/symbols.json."""
    out: dict[str, list] = {"guest": [], "guest_theater": []}
    path = root / "reference" / "kb" / "rop6" / "symbols.json"
    if not path.is_file():
        findings.add("error", "form_tree_parity",
                     "reference/kb/rop6/symbols.json missing")
        return out
    try:
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
    except Exception as exc:
        findings.add("error", "form_tree_parity",
                     f"symbols.json unreadable: {exc}")
        return out
    bins = data.get("binaries", {})
    for key in out:
        rows = bins.get(key, {}).get("symbols", [])
        cleaned = []
        for row in rows:
            try:
                cleaned.append((int(row[0]), int(row[1]), str(row[2])))
            except Exception:
                continue
        out[key] = cleaned
    return out


def id_map_from_elf(elf: ElfImage, symbols: list) -> dict:
    """formId -> (baseClass, idVa) from `cBaseForm*::ID` words."""
    out = {}
    for va, _size, name in symbols:
        segs = demangle_segments(name)
        if len(segs) >= 2 and segs[1] == "ID" and elf.ok:
            val = elf.u32(va)
            if val is not None and 1 <= val <= 200:
                out[val] = (segs[0], va)
    return out


def _make_md():
    if Cs is None:
        return None
    md = Cs(CS_ARCH_ARM, CS_MODE_THUMB)
    md.detail = False
    return md


def _parse_imm(tok: str):
    tok = tok.strip()
    if tok.startswith("#"):
        tok = tok[1:]
    try:
        return int(tok, 0)
    except ValueError:
        return None


def _branch_target(ins):
    """Direct branch/call target VA from a Capstone instruction, or None."""
    ops = ins.op_str.strip()
    if ops.startswith("#"):
        v = _parse_imm(ops)
        return (v & ~1) if v is not None else None
    return None


def _norm_class_name(raw: str) -> str:
    name = raw
    if name.startswith("cflUi"):
        name = name[len("cflUi"):]
    return name


def factory_kind_map(elf: ElfImage, symbols: list, md) -> dict:
    """kind -> className (or None for the NULL arm) from the factory `tbb`.

    Locates `cflUiContainer::ConstructElement`, finds `cmp r3,#max; tbb`,
    reads the byte table at pc+4, and for each kind resolves the first
    direct `bl` ctor call at the target block to its class symbol.
    """
    result: dict[int, object] = {"maxKind": None, "kinds": {},
                                 "symbolVa": None}
    if md is None or not elf.ok:
        return result
    by_va = {}
    for va, _sz, name in symbols:
        by_va.setdefault(va & ~1, name)
    target_row = None
    for va, size, name in symbols:
        if "ConstructElement" in name and "cflUiContainer" in name:
            target_row = (va, size, name)
            break
    if target_row is None:
        return result
    va, size, _name = target_row
    result["symbolVa"] = va & ~1
    code = elf.read(va & ~1, size)
    insns = list(md.disasm(code, va & ~1))
    tbb = None
    max_kind = None
    for idx, ins in enumerate(insns):
        if ins.mnemonic.split(".")[0] == "cmp":
            v = _parse_imm(ins.op_str.split(",")[-1])
            if v is not None and 0x10 <= v <= 0x20:
                max_kind = v
        if ins.mnemonic.split(".")[0] in ("tbb", "tbh"):
            tbb = ins
            break
    if tbb is None:
        return result
    result["maxKind"] = max_kind
    table_base = (tbb.address + 4) & 0xFFFFFFFF
    count = (max_kind + 1) if max_kind is not None else 19
    kinds: dict[int, object] = {}
    for kind in range(count):
        raw = elf.read(table_base + kind, 1)
        if not raw:
            kinds[kind] = None
            continue
        tgt = (table_base + raw[0] * 2) & 0xFFFFFFFF
        # Resolve the ctor bl at the target block: `movs r0,#size;
        # bl cflUiElement::operator new; ...; bl <Class>::C2` -- skip the
        # operator-new bl, take the first C1/C2 ctor bl. The NULL arm
        # (`movs r4,#0; b shared`) resolves to None.
        cls_name = None
        block_code = elf.read(tgt & ~1, 48)
        for ins in md.disasm(block_code, tgt & ~1):
            mn0 = ins.mnemonic.split(".")[0]
            if mn0 == "movs" and ins.op_str.strip().startswith("r4, #0"):
                cls_name = None
                break
            if mn0 in ("bl", "blx"):
                t = _branch_target(ins)
                if t is not None:
                    sym = by_va.get(t & ~1)
                    if sym and ("C2E" in sym or "C1E" in sym):
                        segs = demangle_segments(sym)
                        if segs:
                            cls_name = segs[0]
                            break
                continue
            if mn0 == "b":
                break
            if ins.address > tgt + 40:
                break
        kinds[kind] = cls_name
    result["kinds"] = kinds
    return result


def spritegroup_schema(elf: ElfImage, symbols: list, md) -> dict:
    """SpriteGroup binary shape from Construct/ChangeState/GetLinkedElementName."""
    out = {
        "slotBases": list(BIN_SG_SLOT_BASES_FALLBACK),
        "tailWords": BIN_SG_TAIL_WORDS_FALLBACK,
        "linkNameOff": BIN_SG_LINK_NAME_OFF,
        "soundNameOff": BIN_SG_SOUND_NAME_OFF,
        "constructMemcpy": None,
        "source": "fallback",
    }
    if md is None or not elf.ok:
        return out
    by_name = {}
    for va, size, name in symbols:
        by_name.setdefault(name, (va, size))
    # ChangeState slot bases: ldrsh.w r1,[rThis,#imm] with imm in the
    # el+0x50.. region populated by the 0x30 memcpy (el+0x3c = rec+0).
    cs = by_name.get("_ZN16cflUiSpriteGroup11ChangeStateEi")
    if cs:
        va, size = cs
        bases = set()
        for ins in md.disasm(elf.read(va & ~1, size), va & ~1):
            if "ldrsh" not in ins.mnemonic:
                continue
            m = re.search(r"#(0x[0-9a-fA-F]+|\d+)\]", ins.op_str)
            if m:
                imm = _parse_imm("#" + m.group(1))
                # set halfword of each slot only (data halfword is +2)
                if imm is not None and 0x50 <= imm <= 0x60 and \
                        (imm - 0x50) % 4 == 0:
                    bases.add(imm - 0x3C)
        if bases:
            out["slotBases"] = sorted(bases)
            out["source"] = "disassembly"
    # Construct memcpy size: movs r2,#imm before add r0,this,#0x3c.
    con = by_name.get("_ZN16cflUiSpriteGroup9ConstructEP9cflUiFormP11tag_tUiData")
    if con:
        va, size = con
        insns = list(md.disasm(elf.read(va & ~1, size), va & ~1))
        for i, ins in enumerate(insns):
            if ins.mnemonic.split(".")[0] == "movs" and \
                    ins.op_str.strip().endswith("#0x30"):
                out["constructMemcpy"] = 0x30
                # tail words from rec+0x14 inside the copied 0x30 bytes
                out["tailWords"] = (0x30 - BIN_SG_TAIL_FROM) // 4
                out["source"] = "disassembly"
                break
    # GetLinkedElementName: ldr r2,[r0,#0x64] -> rec+0x28.
    gl = by_name.get("_ZN16cflUiSpriteGroup20GetLinkedElementNameEv")
    if gl:
        va, size = gl
        for ins in md.disasm(elf.read(va & ~1, size), va & ~1):
            m = re.search(r"#(0x[0-9a-fA-F]+|\d+)\]", ins.op_str)
            if m and "ldr" in ins.mnemonic:
                imm = _parse_imm("#" + m.group(1))
                if imm is not None and imm >= 0x3C:
                    out["linkNameOff"] = imm - 0x3C
                break
    return out


def container_table_offsets(elf: ElfImage, symbols: list, md) -> dict:
    """kindClass -> child-table offset from each container Construct."""
    out = {}
    if md is None or not elf.ok:
        return out
    wanted = {
        # DrawPanel first: Panel::Construct delegates to it (fallback below).
        "cflUiDrawPanel": "_ZN14cflUiDrawPanel9ConstructEP9cflUiFormP11tag_tUiData",
        "cflUiSplitContainer": None,
        "cflUiSplitCell": None,
        "cflUiPanel": "_ZN10cflUiPanel9ConstructEP9cflUiFormP11tag_tUiData",
    }
    by_name = {}
    for va, size, name in symbols:
        by_name.setdefault(name, (va, size))
    # Resolve split classes by suffix search through the symbol table.
    for va, size, name in symbols:
        segs = demangle_segments(name)
        if len(segs) >= 2 and segs[1] == "Construct":
            if segs[0] == "cflUiSplitContainer" and \
                    "tag_tUiData" in name:
                wanted["cflUiSplitContainer"] = name
            if segs[0] == "cflUiSplitCell" and "tag_tUiData" in name:
                wanted["cflUiSplitCell"] = name
    for cls, sym in wanted.items():
        if not sym or sym not in by_name:
            continue
        va, size = by_name[sym]
        insns = list(md.disasm(elf.read(va & ~1, size), va & ~1))
        off = None
        for i, ins in enumerate(insns):
            # add.w r2, rRec, #imm  (child table pointer argument)
            if ins.mnemonic.split(".")[0] == "add":
                parts = [p.strip() for p in ins.op_str.split(",")]
                if len(parts) >= 3 and parts[-1].startswith("#"):
                    v = _parse_imm(parts[-1])
                    if v is not None and 0x14 <= v <= 0x24:
                        # the vtbl+0xac InitChildren load may be many
                        # instructions later (SplitContainer interleaves
                        # head stores); search the rest of the function.
                        window = " ".join(
                            j.mnemonic + " " + j.op_str
                            for j in insns[i:])
                        if "#0xac]" in window:
                            off = v
                            break
        if off is None and cls == "cflUiPanel":
            # Panel::Construct tail-delegates to DrawPanel::Construct.
            off = out.get("cflUiDrawPanel")
        if off is not None:
            out[cls] = off
    return out


def drawpanel_head_offsets(elf: ElfImage, symbols: list, md) -> dict:
    out = {"alignOff": None, "marginOffs": [], "symbolVa": None}
    if md is None or not elf.ok:
        return out
    for va, size, name in symbols:
        if name == "_ZN14cflUiDrawPanel9ConstructEP9cflUiFormP11tag_tUiData":
            out["symbolVa"] = va & ~1
            margins = []
            for ins in md.disasm(elf.read(va & ~1, size), va & ~1):
                if "ldrb" in ins.mnemonic and ", #0x15]" in ins.op_str:
                    out["alignOff"] = 0x15
                if "ldrsh" in ins.mnemonic:
                    m = re.search(r"#(0x[0-9a-fA-F]+)\]", ins.op_str)
                    if m:
                        v = _parse_imm("#" + m.group(1))
                        if v in (0x18, 0x1A) and v not in margins:
                            margins.append(v)
            out["marginOffs"] = sorted(margins)
            break
    return out


def element_zoom_literals(elf: ElfImage, symbols: list, md) -> dict:
    """(hiThreshold, bias, loThreshold) literal words from Element::Construct.

    Address order in both ELFs: first `vldr` (hi compare), scaled-path
    `vldr` (vmla bias), low-path `vldr` (lo compare)."""
    out = {"words": [], "floats": [], "symbolVa": None}
    if md is None or not elf.ok:
        return out
    for va, size, name in symbols:
        if name == "_ZN12cflUiElement9ConstructEP9cflUiFormP11tag_tUiData":
            out["symbolVa"] = va & ~1
            words = []
            for ins in md.disasm(elf.read(va & ~1, size), va & ~1):
                if not ins.mnemonic.startswith("vldr"):
                    continue
                # pc-relative literal loads only (`[pc, #disp]`); the
                # `[r3, #0x98]` zoom-field load is not a literal.
                m = re.search(r"\[pc,\s*#(0x[0-9a-fA-F]+)\]", ins.op_str)
                if not m:
                    continue
                disp = _parse_imm("#" + m.group(1)) or 0
                lit_va = (((ins.address + 4) & ~3) + disp) & 0xFFFFFFFF
                w = elf.u32(lit_va)
                if w is not None:
                    words.append(w)
                if len(words) >= 3:
                    break
            out["words"] = words
            out["floats"] = [
                struct.unpack("<f", struct.pack("<I", w))[0] for w in words]
            break
    return out


# ---------------------------------------------------------------------------
# OnConstruct / Init / Handler bind extraction (Capstone Thumb-2, CFG-first)
# ---------------------------------------------------------------------------

_RE_REG = r"(?:r\d+|pc|lr|sp|ip|sb|sl|fp)"
_RE_MOVOP = re.compile(r"^(" + _RE_REG + r")\s*,\s*(.+)$")
_RE_MEM = re.compile(
    r"^(" + _RE_REG + r")\s*,\s*\[\s*(" + _RE_REG + r")"
    r"(?:\s*,\s*(#[-\w]+|" + _RE_REG + r"))?\s*\]\s*(!)?$")
_RE_MEM_SHIFT = re.compile(
    r"^(" + _RE_REG + r")\s*,\s*\[\s*(" + _RE_REG + r")"
    r"(?:\s*,\s*(#[-\w]+|" + _RE_REG + r"))?\s*(?:,\s*(?:lsl|lsr|asr|ror)"
    r"\s+#\d+)?\]\s*(!)?$")
_CALLER_SAVED = ("r0", "r1", "r2", "r3", "r12", "lr", "ip")


def _clobber(regs: dict):
    for r in _CALLER_SAVED:
        regs.pop(r, None)


class BindExtractor:
    """Branch-aware static extractor over one ELF image."""

    def __init__(self, elf: ElfImage, symbols: list):
        self.elf = elf
        self.md = _make_md()
        self.by_va: dict[int, str] = {}
        self.by_name: dict[str, tuple] = {}
        self.vtables: dict[str, int] = {}
        for va, size, name in symbols:
            self.by_va.setdefault(va & ~1, name)
            self.by_name.setdefault(name, (va, size))
            m = re.fullmatch(r"_ZTV(\d+)(.+)", name)
            if m and int(m.group(1)) == len(m.group(2)):
                self.vtables[m.group(2)] = va
        self._cache: dict[int, dict] = {}
        self._veneer_cache: dict[int, object] = {}
        self._thunk_slot_cache: dict[int, object] = {}

    # -- symbol helpers ---------------------------------------------------
    def symbol_at(self, va):
        if not isinstance(va, int):
            return None
        return self.by_va.get(va & ~1)

    def resolve_veneer(self, va):
        """PLT veneer `ldr ip,[pc,#d]; add ip,pc; bx ip` -> GOT target VA."""
        if not isinstance(va, int) or self.md is None:
            return va
        key = va & ~1
        if key in self._veneer_cache:
            return self._veneer_cache[key]
        out = va
        code = self.elf.read(key, 16)
        insns = list(self.md.disasm(code, key))
        if len(insns) >= 3:
            i0, i1, i2 = insns[0], insns[1], insns[2]
            if i0.mnemonic.startswith("ldr") and \
                    i1.mnemonic.startswith("add") and \
                    i2.mnemonic.startswith("bx"):
                m = re.search(r"#(0x[0-9a-fA-F]+)\]", i0.op_str)
                if m and i0.op_str.strip().startswith(
                        i0.op_str.split(",")[0].strip() + ", [pc"):
                    disp = _parse_imm("#" + m.group(1)) or 0
                    lit_va = (((i0.address + 4) & ~3) + disp) & 0xFFFFFFFF
                    got_va = ((i1.address + 4) + 0) & 0xFFFFFFFF
                    # add ip,pc form: ip := pc + lit? veneer shape here is
                    # `ldr ip,[pc,#d]` (GOT slot addr in ip via pc-rel add
                    # on the *next* insn in some builds); handle the common
                    # `add ip,pc` where ip currently holds the GOT offset.
                    val = self.elf.u32(lit_va)
                    if val is not None:
                        cand = self.elf.u32((got_va + s32(val)) & 0xFFFFFFFF)
                        if cand is not None and \
                                0x10000 <= (cand & ~1) < 0x2000000:
                            out = cand & ~1
        self._veneer_cache[key] = out
        return out

    def thunk_slot(self, thunk_va):
        if not isinstance(thunk_va, int) or self.md is None:
            return None
        key = thunk_va & ~1
        if key in self._thunk_slot_cache:
            return self._thunk_slot_cache[key]
        slot = None
        code = self.elf.read(key, 16)
        insns = list(self.md.disasm(code, key))
        for i in range(max(0, len(insns) - 1)):
            if not insns[i].mnemonic.startswith("ldr"):
                continue
            m0 = _RE_MEM_SHIFT.match(insns[i].op_str.strip())
            if not (m0 and m0.group(2) == "r0"):
                continue
            m1 = _RE_MEM_SHIFT.match(insns[i + 1].op_str.strip()) \
                if i + 1 < len(insns) else None
            if m1 and m1.group(1) == m1.group(2) and m1.group(3) and \
                    m1.group(3).startswith("#"):
                slot = _parse_imm(m1.group(3))
                break
        self._thunk_slot_cache[key] = slot
        return slot

    def resolve_handler(self, thunk_va, driver_classes):
        if not isinstance(thunk_va, int):
            return None, None, None
        slot = self.thunk_slot(thunk_va)
        if slot is None:
            return None, thunk_va, self.symbol_at(thunk_va)
        for cls in driver_classes:
            vtv = self.vtables.get(cls)
            if vtv is None:
                continue
            target = self.elf.u32((vtv + 8 + slot) & 0xFFFFFFFF)
            if target:
                return slot, target, self.symbol_at(target)
        return slot, None, self.symbol_at(thunk_va)

    # -- CFG discovery ----------------------------------------------------
    def reachable_insns(self, va: int, size: int):
        """All reachable instructions of a function, address-sorted.

        Never truncates at the first branch/return: conditional targets
        and fallthroughs, unconditional targets, cbz/cbnz and tbb tables
        are all followed; literal pools (unreachable) are excluded because
        fallthrough into them is never enqueued after an unconditional
        branch."""
        if self.md is None or size < 4 or not self.elf.ok:
            return []
        base = va & ~1
        end = base + size
        found: dict[int, object] = {}
        queue = [base]
        seen_starts: set[int] = set()
        while queue:
            start = queue.pop()
            if start in seen_starts or start < base or start >= end:
                continue
            seen_starts.add(start)
            code = self.elf.read(start, end - start)
            if not code:
                continue
            yielded = False
            for ins in self.md.disasm(code, start):
                yielded = True
                found[ins.address] = ins
                mn = ins.mnemonic.split(".")[0]
                ops = ins.op_str.strip()
                targets = None
                if mn == "tbb" or mn == "tbh":
                    table_base = (ins.address + 4) & 0xFFFFFFFF
                    targets = []
                    for k in range(24):
                        raw = self.elf.read(table_base + k, 1)
                        if not raw:
                            break
                        tgt = (table_base + raw[0] * 2) & 0xFFFFFFFF
                        if base <= tgt < end:
                            targets.append(tgt & ~1)
                        else:
                            break
                    for t in targets:
                        queue.append(t)
                    break
                if mn.startswith("b") and mn not in ("bl", "blx", "bic",
                                                     "bkpt"):
                    tgt = _branch_target(ins)
                    is_cond = mn not in ("b",)
                    if tgt is not None:
                        queue.append(tgt & ~1)
                    if is_cond:
                        queue.append(ins.address + ins.size)
                    break
                if mn in ("cbz", "cbnz"):
                    tgt = None
                    m = re.search(r"#(0x[0-9a-fA-F]+|\d+)\s*$", ops)
                    if m:
                        v = _parse_imm("#" + m.group(1))
                        tgt = (v & ~1) if v is not None else None
                    if tgt is not None:
                        queue.append(tgt)
                    queue.append(ins.address + ins.size)
                    break
                if mn == "pop" and re.search(r"\bpc\b", ops):
                    break
                if mn == "bx" and not ops.startswith("#"):
                    break
                if mn in ("mov", "movs") and ops.split(",")[0].strip() == "pc":
                    break
                if mn.startswith("ldr") and \
                        ops.split(",")[0].strip() == "pc":
                    break
            if not yielded:
                queue.append(start + 2)
        return [found[a] for a in sorted(found)]

    # -- one function -----------------------------------------------------
    def extract_function(self, va: int, size: int, name: str) -> dict:
        key = va & ~1
        if key in self._cache:
            return self._cache[key]
        result = {
            "name": name, "va": key, "size": size,
            "bindings": [], "visibility": [], "calls": [],
            "memberNames": {}, "lookups": 0,
        }
        self._cache[key] = result
        if self.md is None or not self.elf.ok or size < 4:
            return result
        insns = self.reachable_insns(va, size)
        regs: dict[str, tuple] = {"r0": ("this",)}
        stack_map: dict[int, tuple] = {}
        struct_map: dict[int, tuple] = {}
        member_names: dict[int, str] = {}
        pending_string = None
        pending_lookup = None

        def get(r):
            return regs.get(r, ("unknown",))

        def set_reg(r, desc):
            if r and r != "sp":
                regs[r] = desc

        def expand(desc):
            """Element descriptor -> list of member offsets (or [None])."""
            if not desc:
                return [None]
            kind = desc[0]
            if kind == "member":
                return [desc[1]]
            if kind == "stackVal":
                src = stack_map.get(desc[1])
                return expand(src) if src else [None]
            if kind == "stackElem":
                off = desc[1]
                lo = off
                while lo - 4 in stack_map:
                    lo -= 4
                out = []
                cur = lo
                while cur in stack_map:
                    src = stack_map[cur]
                    if src and src[0] == "member":
                        out.append(src[1])
                    else:
                        out.append(None)
                    cur += 4
                return out or [None]
            if kind == "thisElem":
                off = desc[1]
                lo = off
                while lo - 4 in struct_map:
                    lo -= 4
                out = []
                cur = lo
                while cur in struct_map:
                    src = struct_map[cur]
                    out.append(src[1] if src and src[0] == "member" else None)
                    cur += 4
                return out or [None]
            if kind == "thisPlus":
                return [None]
            return [None]

        def record_bind(slot, addr, *, visibility=False):
            r1 = get("r1")
            event = r1[1] if r1 and r1[0] == "const" else None
            handler_desc = get("r2")
            handler_va = None
            if handler_desc and handler_desc[0] in (
                    "handler", "gotSlot", "const", "lit", "pcRel"):
                handler_va = handler_desc[1]
                if handler_desc[0] == "gotSlot":
                    v = self.elf.u32(handler_desc[1] & 0xFFFFFFFF) \
                        if isinstance(handler_desc[1], int) else None
                    if v is not None:
                        handler_va = v
            members = expand(get("r0"))
            for member in members:
                row = {
                    "member": member,
                    "name": member_names.get(member) if member is not None
                    else None,
                    "eventKind": event,
                    "handlerVa": handler_va,
                    "slot": slot,
                    "callVa": addr,
                    "sourceSymbol": name,
                    "sourceVa": key,
                }
                if not visibility:
                    result["bindings"].append(row)
                else:
                    row["visible"] = event
                    result["visibility"].append(row)

        def deref_value(desc):
            """GOT/pcRel descriptor -> pointed-to u32, if readable."""
            if desc and desc[0] in ("gotSlot", "pcRel", "ptr") and \
                    isinstance(desc[1], int):
                return self.elf.u32(desc[1] & 0xFFFFFFFF)
            return None

        for ins in insns:
            addr = ins.address
            mn_raw = ins.mnemonic
            mn = mn_raw.split(".")[0]
            ops = ins.op_str.strip()

            # ---- calls first (bind detection) ----
            if mn == "bl" or mn == "blx":
                if mn == "bl" or ops.startswith("#"):
                    tgt = _branch_target(ins) if ops.startswith("#") else None
                    tgt_res = self.resolve_veneer(tgt) if tgt else tgt
                    result["calls"].append(tgt_res)
                    # string-ctor shape: r1 holds a pcRel pool string
                    r1d = get("r1")
                    if r1d and r1d[0] == "pcRel" and \
                            isinstance(r1d[1], int):
                        s = self.elf.cstring(r1d[1] & 0xFFFFFFFF)
                        if s:
                            pending_string = s
                    # map find-or-insert: r0 = this+0x88 (the name map)
                    r0d = get("r0")
                    if pending_string and r0d and r0d[0] == "thisPlus" and \
                            r0d[1] == 0x88:
                        pending_lookup = pending_string
                        result["lookups"] += 1
                    # direct SetEventHandler symbol?
                    sym = self.symbol_at(tgt_res) if tgt_res else None
                    if sym and "SetEventHandler" in sym:
                        record_bind(None, addr)
                    _clobber(regs)
                    continue
                # blx reg
                d = get(ops)
                slot = d[1] if d and d[0] == "slot" else None
                if slot == 0x94:
                    record_bind(slot, addr)
                elif slot == 0x5C:
                    record_bind(slot, addr, visibility=True)
                _clobber(regs)
                continue

            # ---- moves ----
            if mn in ("mov", "movs", "mvn"):
                m = _RE_MOVOP.match(ops)
                if m:
                    dst, src = m.group(1), m.group(2).strip()
                    if src.startswith("#") and mn != "mvn":
                        v = _parse_imm(src)
                        set_reg(dst, ("const", v) if v is not None
                                else ("unknown",))
                    elif re.fullmatch(_RE_REG, src):
                        set_reg(dst, get(src))
                    else:
                        set_reg(dst, ("unknown",))
                continue

            # ---- loads ----
            if mn.startswith("ldr"):
                m = _RE_MEM_SHIFT.match(ops)
                if not m:
                    # ldr rD, [pc, #disp] variants the regex missed
                    set_reg(ops.split(",")[0].strip(), ("unknown",))
                    continue
                dst, rn, third, wb = m.group(1), m.group(2), m.group(3), \
                    m.group(4)
                if rn == "pc" and third is not None and \
                        third.startswith("#"):
                    disp = _parse_imm(third) or 0
                    lit_va = (((addr + 4) & ~3) + disp) & 0xFFFFFFFF
                    val = self.elf.u32(lit_va)
                    set_reg(dst, ("lit", val) if val is not None
                            else ("unknown",))
                    continue
                imm = _parse_imm(third) if (third and
                                            third.startswith("#")) else None
                rm = third if (third and not third.startswith("#")) else None
                rn_desc = get(rn)
                if rn_desc and rn_desc[0] == "this" and rm is None:
                    set_reg(dst, ("member", imm or 0))
                elif rn_desc and rn_desc[0] == "thisPlus" and rm is None:
                    set_reg(dst, ("thisElem", rn_desc[1] + (imm or 0)))
                elif rn_desc and rn_desc[0] == "stack" and rm is None:
                    set_reg(dst, ("stackElem", rn_desc[1] + (imm or 0)))
                    if wb:
                        set_reg(rn, ("stack", rn_desc[1] + (imm or 0)))
                elif rn_desc and rn_desc[0] == "pcRel" and rm is None:
                    slot_va = (rn_desc[1] + (imm or 0)) & 0xFFFFFFFF
                    val = self.elf.u32(slot_va)
                    if val is not None and 0x10000 <= (val & ~1) < 0x2000000:
                        set_reg(dst, ("handler", val))
                    else:
                        set_reg(dst, ("gotSlot", slot_va))
                elif rn_desc and rn_desc[0] == "pcRel" and rm is not None:
                    off_d = get(rm)
                    if off_d and off_d[0] in ("const", "lit") and \
                            isinstance(off_d[1], int):
                        slot_va = (rn_desc[1] + s32(off_d[1])) & 0xFFFFFFFF
                        val = self.elf.u32(slot_va)
                        if val is not None and \
                                0x10000 <= (val & ~1) < 0x2000000:
                            set_reg(dst, ("handler", val))
                        else:
                            set_reg(dst, ("gotSlot", slot_va))
                    else:
                        set_reg(dst, ("unknown",))
                elif rn_desc and rn_desc[0] == "member" and rm is None:
                    if (imm or 0) == 0:
                        set_reg(dst, ("vptr",))
                    else:
                        set_reg(dst, ("slot", imm))
                elif rn_desc and rn_desc[0] in ("stackElem", "thisElem") \
                        and rm is None:
                    # reg holds an element pointer (from a stack/struct
                    # array spill): [reg] is its vtable pointer.
                    if (imm or 0) == 0:
                        set_reg(dst, ("vptr",))
                    else:
                        set_reg(dst, ("unknown",))
                elif rn_desc and rn_desc[0] == "vptr" and rm is None:
                    set_reg(dst, ("slot", imm))
                elif rn == "sp" and rm is None:
                    set_reg(dst, ("stackVal", imm or 0))
                else:
                    set_reg(dst, ("unknown",))
                continue

            # ---- arithmetic (add/sub) ----
            if mn in ("add", "adds", "sub", "subs"):
                parts = [p.strip() for p in ops.split(",")]
                sign = -1 if mn.startswith("sub") else 1
                handled = False
                if len(parts) == 2 and parts[1] == "pc":
                    dst = parts[0]
                    cur = get(dst)
                    if cur and cur[0] in ("const", "lit") and \
                            isinstance(cur[1], int):
                        va = ((addr + 4) + s32(cur[1])) & 0xFFFFFFFF
                        set_reg(dst, ("pcRel", va))
                        handled = True
                elif len(parts) == 3 and parts[1] == "pc" and \
                        parts[2].startswith("#"):
                    dst = parts[0]
                    imm = _parse_imm(parts[2]) or 0
                    set_reg(dst, ("pcRel", ((addr + 4) + imm) & 0xFFFFFFFF))
                    handled = True
                elif len(parts) == 3 and parts[2].startswith("#"):
                    dst, rn = parts[0], parts[1]
                    imm = (_parse_imm(parts[2]) or 0) * sign
                    rn_desc = get(rn)
                    if rn == "sp" and dst != "sp":
                        # `add rDst,sp,#imm`: address of a stack slot/array
                        set_reg(dst, ("stack", imm))
                        handled = True
                    elif rn == "sp":
                        handled = True  # stack adjustment, keep sp special
                    elif rn_desc and rn_desc[0] == "this":
                        set_reg(dst, ("thisPlus", imm))
                        handled = True
                    elif rn_desc and rn_desc[0] == "thisPlus":
                        set_reg(dst, ("thisPlus", rn_desc[1] + imm))
                        handled = True
                    elif rn_desc and rn_desc[0] == "stack":
                        set_reg(dst, ("stack", rn_desc[1] + imm))
                        handled = True
                    elif rn_desc and rn_desc[0] == "pcRel" and \
                            isinstance(rn_desc[1], int):
                        set_reg(dst, ("pcRel", rn_desc[1] + imm))
                        handled = True
                    elif rn_desc and rn_desc[0] in ("const", "lit") and \
                            isinstance(rn_desc[1], int):
                        set_reg(dst, ("const", rn_desc[1] + imm))
                        handled = True
                if not handled and parts:
                    if re.fullmatch(_RE_REG, parts[0]):
                        set_reg(parts[0], ("unknown",))
                continue

            # ---- stores (array spills + member stores) ----
            if mn.startswith("str"):
                m = _RE_MEM_SHIFT.match(ops)
                if m:
                    src, rn, third = m.group(1), m.group(2), m.group(3)
                    imm = _parse_imm(third) if (third and
                                                third.startswith("#")) else 0
                    src_desc = get(src)
                    if rn == "sp":
                        stack_map[imm or 0] = src_desc
                    else:
                        rn_desc = get(rn)
                        if rn_desc and rn_desc[0] == "this":
                            struct_map[imm or 0] = src_desc
                            if pending_lookup:
                                member_names[imm or 0] = pending_lookup
                                pending_lookup = None
                        elif rn_desc and rn_desc[0] == "thisPlus":
                            struct_map[rn_desc[1] + (imm or 0)] = src_desc
                continue

            # ---- ldm (block loads from this+array) ----
            if mn.startswith("ldm"):
                m = re.match(r"^\s*(" + _RE_REG + r")(?:!)?\s*,\s*\{([^}]*)\}",
                             ops)
                if m:
                    base_reg, reglist = m.group(1), m.group(2)
                    regs_in = [r.strip() for r in reglist.split(",")
                               if r.strip()]
                    base_desc = get(base_reg)
                    if base_desc and base_desc[0] == "thisPlus":
                        for i, r in enumerate(regs_in):
                            if r in ("pc", "lr"):
                                set_reg(r, ("unknown",))
                            else:
                                set_reg(r, ("member",
                                            base_desc[1] + i * 4))
                    elif base_desc and base_desc[0] == "stack":
                        for i, r in enumerate(regs_in):
                            set_reg(r, ("stackElem",
                                        base_desc[1] + i * 4))
                    else:
                        for r in regs_in:
                            set_reg(r, ("unknown",))
                continue

            if mn in ("push", "stm", "stmdb", "strdb"):
                continue
            if mn in ("pop", "ldmdb"):
                for r in ("r0", "r1", "r2", "r3", "r12", "lr"):
                    if r in ops:
                        regs.pop(r, None)
                continue
            if mn in ("cmp", "cmn", "tst", "cbz", "cbnz", "nop",
                      "b", "beq", "bne", "bcc", "bcs", "bhi", "blo",
                      "bge", "blt", "bgt", "ble", "bmi", "bpl", "bvs",
                      "bvc", "bal", "vpush", "vpop", "setend", "cps",
                      "cpsie", "cpsid"):
                continue
            if mn.startswith("b") and mn not in ("bl", "blx", "bic",
                                                 "bkpt"):
                continue
            # anything else writing its first register operand: unknown
            m = _RE_MOVOP.match(ops)
            if m and re.fullmatch(_RE_REG, m.group(1)):
                set_reg(m.group(1), ("unknown",))
        result["memberNames"] = member_names
        return result

def onconstruct_rows(symbols: list):
    """[(va,size,name,cls)] for every `*::OnConstruct` symbol."""
    rows = []
    for va, size, name in symbols:
        segs = demangle_segments(name)
        if len(segs) >= 2 and segs[1] == "OnConstruct":
            rows.append((va, size, name, segs[0]))
    return rows


def index_symbols_by_class_method(symbols: list):
    """(cls, method) -> [(va,size,name)] (first segment/second segment)."""
    idx: dict[tuple, list] = {}
    for va, size, name in symbols:
        segs = demangle_segments(name)
        if len(segs) >= 2:
            idx.setdefault((segs[0], segs[1]), []).append((va, size, name))
    return idx


# ---------------------------------------------------------------------------
# staged assets: sprites / images / costume / slm / gameui
# ---------------------------------------------------------------------------


def _sprite_header(blob: bytes) -> dict:
    if len(blob) < 28:
        raise ValueError(f"sprite blob {len(blob)} < 28-byte header")
    return {
        "setNo": u32le(blob, 0),
        "imageSetNo": u32le(blob, 4),
        "frameCount": u16le(blob, 0x12),
        "dataCount": u16le(blob, 0x14),
        "areaCount": u16le(blob, 0x16),
        "linkCount": u32le(blob, 0x18),
    }


def _sprite_walk(blob: bytes, header: dict):
    """Walk links/frames/datas/areas (sprite.js layout) -> (cutCounts, exact)."""
    cur = 28 + header["linkCount"] * 12
    for _ in range(header["frameCount"]):
        if cur + 8 > len(blob):
            raise ValueError("sprite frame walk past EOF")
        parts = u32le(blob, cur)
        cur += 8 + parts * 12
    counts = []
    for _ in range(header["dataCount"]):
        if cur + 8 > len(blob):
            raise ValueError("sprite data walk past EOF")
        cut_count = blob[cur]
        ext = blob[cur + 6] + blob[cur + 7]
        counts.append(cut_count)
        cur += 8 + cut_count * 16 + ext * 8
    cur += header["areaCount"] * 8
    return counts, (cur == len(blob))


class AssetIndex:
    """Staged-blob indexes for sprite/costume/slm/gameui + image sets."""

    def __init__(self, root: Path, findings: Findings):
        self.root = root
        self.sprites: dict[int, dict] = {}
        self.sprite_cuts: dict[int, list] = {}
        self.images: dict[int, int] = {}
        self.costume_count = 0
        self.slms: dict[int, int] = {}  # index -> file index (identity)
        self.slm_ids: list[int] = []
        self.form_info = None
        self.form_blobs: dict[int, bytes] = {}
        self.pool_off = 12
        self._load_sprites(findings)
        self._load_images(findings)
        self._load_costume(findings)
        self._load_slm(findings)
        self._load_gameui(findings)

    def _blob_dir(self, name: str) -> Path:
        return self.root / "public" / "assets6" / "blobs" / name

    def _staged(self, name: str):
        d = self._blob_dir(name)
        out = {}
        if d.is_dir():
            for p in sorted(d.glob("1_*.bin")):
                m = re.fullmatch(r"1_(\d+)\.bin", p.name)
                if m:
                    out[int(m.group(1))] = p
        return out

    def _load_sprites(self, findings: Findings):
        staged = self._staged("sprite.png")
        info_path = self._blob_dir("sprite.png") / "0.bin"
        if staged:
            for set_no, p in sorted(staged.items()):
                try:
                    blob = read_bytes(p)
                    hdr = _sprite_header(blob)
                    cuts, exact = _sprite_walk(blob, hdr)
                except Exception as exc:
                    findings.add(
                        "error", "oob_sprite",
                        f"sprite set {set_no}: unreadable/walk failed: {exc}",
                        actual={"setNo": set_no})
                    continue
                hdr["blobPath"] = p.relative_to(self.root).as_posix()
                if hdr["setNo"] != set_no:
                    findings.add(
                        "error", "oob_sprite",
                        f"sprite set {set_no}: header setNo {hdr['setNo']} "
                        f"!= file index {set_no}",
                        actual={"setNo": set_no, "headerSetNo": hdr["setNo"]})
                if not exact:
                    findings.add(
                        "error", "oob_sprite",
                        f"sprite set {set_no}: walk does not end at EOF",
                        actual={"setNo": set_no, "blobSize": len(blob)})
                self.sprites[set_no] = hdr
                self.sprite_cuts[set_no] = cuts
            if info_path.is_file():
                info = read_bytes(info_path)
                if len(info) >= 4:
                    claimed = u32le(info, 0)
                    if claimed != len(staged):
                        findings.add(
                            "error", "oob_sprite",
                            f"sprite 0.bin claims {claimed} sets, "
                            f"{len(staged)} staged",
                            expected={"spriteSets": claimed},
                            actual={"spriteSets": len(staged)})
            return
        container = self.root / "public" / "assets6" / "containers" / \
            "sprite.png"
        if container.is_file():
            try:
                children = parse_ftt_container(read_bytes(container))
                dir_children = children[1][1]
                for set_no, (_k, blob) in enumerate(dir_children):
                    try:
                        hdr = _sprite_header(blob)
                        cuts, _e = _sprite_walk(blob, hdr)
                    except Exception:
                        continue
                    hdr["blobPath"] = "containers/sprite.png"
                    self.sprites[set_no] = hdr
                    self.sprite_cuts[set_no] = cuts
                return
            except Exception as exc:
                findings.add("error", "oob_sprite",
                             f"sprite.png container unreadable: {exc}")
                return
        findings.add("error", "oob_sprite",
                     "no sprite blobs and no sprite.png container found")

    def _load_images(self, findings: Findings):
        path = self.root / "public" / "assets6" / "image-index.json"
        if not path.is_file():
            findings.add("error", "oob_image",
                         "public/assets6/image-index.json missing")
            return
        try:
            with path.open("r", encoding="utf-8") as fh:
                data = json.load(fh)
        except Exception as exc:
            findings.add("error", "oob_image",
                         f"image-index.json unreadable: {exc}")
            return
        sets = data.get("sets", [])
        claimed = data.get("setCount")
        if claimed is not None and int(claimed) != len(sets):
            findings.add("error", "oob_image",
                         f"image-index setCount {claimed} != {len(sets)} sets",
                         expected={"imageSets": claimed},
                         actual={"imageSets": len(sets)})
        for entry in sets:
            try:
                idx = int(entry["index"])
                self.images[idx] = int(entry["countA"])
            except Exception:
                continue

    def _load_costume(self, findings: Findings):
        staged = self._staged("costume.png")
        info_path = self._blob_dir("costume.png") / "0.bin"
        claimed = None
        if info_path.is_file():
            info = read_bytes(info_path)
            if len(info) >= 4:
                claimed = u32le(info, 0)
        if claimed is not None:
            self.costume_count = claimed
            if claimed != len(staged):
                findings.add(
                    "error", "oob_costume",
                    f"costume 0.bin claims {claimed} defs, "
                    f"{len(staged)} staged",
                    expected={"costumeDefs": claimed},
                    actual={"costumeDefs": len(staged)})
        else:
            self.costume_count = len(staged)
        for idx in range(self.costume_count):
            if idx not in staged:
                findings.add(
                    "error", "oob_costume",
                    f"costume def {idx}: staged blob missing",
                    actual={"costumeIndex": idx})

    def _load_slm(self, findings: Findings):
        staged = self._staged("slm.png")
        info_path = self._blob_dir("slm.png") / "0.bin"
        claimed = None
        ids: list[int] = []
        if info_path.is_file():
            info = read_bytes(info_path)
            if len(info) >= 4:
                claimed = u32le(info, 0)
            need = 4 + claimed * 4 if claimed else 4
            if claimed and len(info) >= need:
                ids = [u32le(info, 4 + i * 4) for i in range(claimed)]
        self.slm_ids = ids
        if claimed is not None:
            if claimed != len(staged):
                findings.add(
                    "error", "oob_slm",
                    f"slm 0.bin claims {claimed} maps, {len(staged)} staged",
                    expected={"slmMaps": claimed},
                    actual={"slmMaps": len(staged)})
            for pos, mid in enumerate(ids):
                self.slms[pos] = pos
                if pos not in staged:
                    findings.add(
                        "error", "oob_slm",
                        f"slm map id {mid} (index {pos}): staged blob missing",
                        actual={"slmIndex": pos, "slmId": mid})
        else:
            findings.add("error", "oob_slm",
                         "slm 0.bin missing or too short for its id table")

    def _load_gameui(self, findings: Findings):
        blob_dir = self._blob_dir("gameui.png")
        if (blob_dir / "0.bin").is_file():
            self.form_info = read_bytes(blob_dir / "0.bin")
            if len(self.form_info) >= 8:
                self.pool_off = u32le(self.form_info, 4)
            for p in sorted(blob_dir.glob("1_*.bin")):
                m = re.fullmatch(r"1_(\d+)\.bin", p.name)
                if m:
                    self.form_blobs[int(m.group(1))] = read_bytes(p)
            return
        container = self.root / "public" / "assets6" / "containers" / \
            "gameui.png"
        if container.is_file():
            try:
                children = parse_ftt_container(read_bytes(container))
                self.form_info = children[0][1]
                if len(self.form_info) >= 8:
                    self.pool_off = u32le(self.form_info, 4)
                for i, (_k, blob) in enumerate(children[1][1]):
                    self.form_blobs[i] = blob
                return
            except Exception as exc:
                findings.add("error", "form_tree_parity",
                             f"gameui.png container unreadable: {exc}")
                return
        findings.add("error", "form_tree_parity",
                     "no gameui blobs and no gameui.png container found")


# ---------------------------------------------------------------------------
# JS text utilities (comment stripping keeps strings + line numbers)
# ---------------------------------------------------------------------------


def strip_js_comments(text: str) -> str:
    out = []
    i = 0
    n = len(text)
    state = None
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if state == "line":
            if ch == "\n":
                state = None
                out.append(ch)
            else:
                out.append(" ")
            i += 1
            continue
        if state == "block":
            if ch == "*" and nxt == "/":
                out.append("  ")
                i += 2
                state = None
                continue
            out.append("\n" if ch == "\n" else " ")
            i += 1
            continue
        if state in ("'", '"', "`"):
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == state:
                state = None
            i += 1
            continue
        if ch == "/" and nxt == "/":
            out.append("  ")
            i += 2
            state = "line"
            continue
        if ch == "/" and nxt == "*":
            out.append("  ")
            i += 2
            state = "block"
            continue
        if ch in ("'", '"', "`"):
            state = ch
            out.append(ch)
            i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def scan_balanced(text: str, start: int) -> int:
    opener = text[start]
    pairs = {"(": ")", "{": "}", "[": "]"}
    closer = pairs[opener]
    depth = 0
    i = start
    state = None
    while i < len(text):
        ch = text[i]
        if state is not None:
            if ch == "\\":
                i += 2
                continue
            if ch == state:
                state = None
            i += 1
            continue
        if ch in ("'", '"', "`"):
            state = ch
        elif ch == opener:
            depth += 1
        elif ch == closer:
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return len(text)


def split_top_args(s: str):
    parts = []
    depth = 0
    state = None
    cur = []
    i = 0
    while i < len(s):
        ch = s[i]
        if state is not None:
            cur.append(ch)
            if ch == "\\" and i + 1 < len(s):
                cur.append(s[i + 1])
                i += 2
                continue
            if ch == state:
                state = None
            i += 1
            continue
        if ch in ("'", '"', "`"):
            state = ch
            cur.append(ch)
        elif ch in "([{":
            depth += 1
            cur.append(ch)
        elif ch in ")]}":
            depth -= 1
            cur.append(ch)
        elif ch == "," and depth == 0:
            parts.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
        i += 1
    tail = "".join(cur).strip()
    if tail:
        parts.append(tail)
    return parts


def parse_js_int(tok: str):
    tok = tok.strip()
    m = re.fullmatch(r"-?\d+", tok)
    if m:
        return int(tok)
    m = re.fullmatch(r"-?0x[0-9a-fA-F]+", tok)
    if m:
        neg = tok.startswith("-")
        v = int(tok[3:] if neg else tok[2:], 16)
        return -v if neg else v
    return None


def _js_const_ints(text: str) -> dict:
    out = {}
    for name, val in re.findall(
            r"(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*"
            r"(-?0x[0-9a-fA-F]+|-?\d+)\s*;", text):
        parsed = parse_js_int(val)
        if parsed is not None:
            out[name] = parsed
    return out


def load_port_js(root: Path, subdirs=("ui", "host", "render", "core")):
    """{rel posix path: comment-stripped text} for src/packs/rop6/** JS."""
    files: dict[str, str] = {}
    base = root / "src" / "packs" / "rop6"
    for sub in subdirs:
        d = base / sub
        if not d.is_dir():
            continue
        for p in sorted(d.rglob("*.js")):
            rel = p.relative_to(root).as_posix()
            files[rel] = strip_js_comments(read_text(p))
    return files


# ---------------------------------------------------------------------------
# JS schema extraction (forms.js / spritestate.js / summary.js)
# ---------------------------------------------------------------------------


def extract_forms_schema(text: str) -> dict:
    schema = {
        "kinds": {}, "containers": {}, "headerSize": None,
        "sgSlots": None, "sgParentLinkOff": None, "sgSoundOff": None,
        "sgTailFrom": None, "gate": None, "zoomBiasWord": None,
        "zoomHiWord": None, "zoomLoWord": None, "registry": {},
    }
    m = re.search(r"ROP6_CONTROL_KINDS\s*=\s*Object\.freeze\(\{(.*?)\}\);",
                  text, re.S)
    if m:
        for kind, name in re.findall(r"(\d+)\s*:\s*'([^']+)'", m.group(1)):
            schema["kinds"][int(kind)] = name
    m = re.search(r"ROP6_CONTAINER_KINDS\s*=\s*Object\.freeze\(\{(.*?)\}\);",
                  text, re.S)
    if m:
        for kind, off in re.findall(
                r"(\d+)\s*:\s*(0x[0-9a-fA-F]+|\d+)", m.group(1)):
            v = parse_js_int(off)
            if v is not None:
                schema["containers"][int(kind)] = v
    m = re.search(r"ROP6_FORM_HEADER_SIZE\s*=\s*(0x[0-9a-fA-F]+|\d+)", text)
    if m:
        schema["headerSize"] = parse_js_int(m.group(1))
    # SpriteGroup leaf decode: loop bound + field offsets in the kind===4
    # arm (window slice: a brace match truncates at the inner slot loop).
    m = re.search(r"if\s*\(kind === 4\)", text)
    arm = text[m.start():m.start() + 1600] if m else ""
    m2 = re.search(r"for\s*\(let i = 0;\s*i < (\d+)", arm)
    if m2:
        schema["sgSlots"] = int(m2.group(1))
    # The s32 read offset, not the ternary guard's `at +` bound.
    m2 = re.search(r"parentLinkOffset:[^}]*?s32\(bytes, at \+ "
                   r"(0x[0-9a-fA-F]+)", arm)
    if m2:
        schema["sgParentLinkOff"] = parse_js_int(m2.group(1))
    m2 = re.search(r"soundNameOffset:[^}]*?s32\(bytes, at \+ "
                   r"(0x[0-9a-fA-F]+)", arm)
    if m2:
        schema["sgSoundOff"] = parse_js_int(m2.group(1))
    m2 = re.search(r"const tailFrom = at \+ (0x[0-9a-fA-F]+)", text)
    if m2:
        schema["sgTailFrom"] = parse_js_int(m2.group(1))
    # Registration gate assignment.
    m = re.search(r"control\.registered\s*=\s*([^\n;]+)", text)
    if m:
        schema["gate"] = m.group(1).strip()
    # Zoom literal words.
    m = re.search(r"ZOOM_BIAS\s*=\s*u32ToF32\((0x[0-9a-fA-F]+)\)", text)
    if m:
        schema["zoomBiasWord"] = int(m.group(1), 16)
    m = re.search(r"ZOOM_HI\s*=\s*u32ToF32\((0x[0-9a-fA-F]+)\)", text)
    if m:
        schema["zoomHiWord"] = int(m.group(1), 16)
    m = re.search(r"ZOOM_LO\s*=\s*u32ToF32\((0x[0-9a-fA-F]+)\)", text)
    if m:
        schema["zoomLoWord"] = int(m.group(1), 16)
    # FORM_REGISTRY rows (one per line in the shipped file).
    for line in text.splitlines():
        m = re.search(
            r"^\s*(\d+):\s*\{\s*base:\s*(null|'([^']+)'),\s*"
            r"idWord:\s*(null|0x[0-9a-fA-F]+),\s*"
            r"driver:\s*(null|'([^']+)')", line)
        if m:
            fid = int(m.group(1))
            verdict_m = re.search(r"verdict:\s*'([^']+)'", line)
            schema["registry"][fid] = {
                "base": m.group(3),
                "idWordVa": int(m.group(4), 16) if m.group(4) != "null"
                else None,
                "driver": m.group(6),
                "verdict": verdict_m.group(1) if verdict_m else None,
            }
    return schema


def extract_spritestate_schema(text: str) -> dict:
    out = {"count": None, "base": None}
    m = re.search(r"ROP6_SPRITE_STATE_COUNT\s*=\s*(\d+)", text)
    if m:
        out["count"] = int(m.group(1))
    m = re.search(r"ROP6_SPRITE_STATE_BASE\s*=\s*(\d+)", text)
    if m:
        out["base"] = int(m.group(1))
    return out


def extract_summary_schema(text: str) -> dict:
    out = {"surface": None, "alignOff": None, "r8Off": None, "r7Off": None,
           "panelKinds": set(), "refusedLegs": set()}
    m = re.search(r"function rop6AdjustFormTree\(form, formBytes, "
                  r"formW = (\d+), formH = (\d+)\)", text)
    if m:
        out["surface"] = (int(m.group(1)), int(m.group(2)))
    m = re.search(r"bytes\[node\.offset \+ (0x[0-9a-fA-F]+)\]", text)
    if m:
        out["alignOff"] = parse_js_int(m.group(1))
    m = re.search(r"getInt16\(node\.offset \+ (0x[0-9a-fA-F]+)", text)
    if m:
        out["r8Off"] = parse_js_int(m.group(1))
    # r7 offset: second getInt16 in rop6AdjustFormTree
    m2 = re.search(r"function rop6AdjustFormTree\(.*?\n\}", text, re.S)
    body = m2.group(0) if m2 else ""
    offs = [parse_js_int(x) for x in
            re.findall(r"getInt16\(node\.offset \+ (0x[0-9a-fA-F]+)", body)]
    if len(offs) >= 2:
        out["r8Off"], out["r7Off"] = offs[0], offs[1]
    if "kindName === 'Panel'" in body or 'kindName === "Panel"' in body:
        out["panelKinds"].add(9)
    if "kindName === 'DrawPanel'" in body or \
            'kindName === "DrawPanel"' in body:
        out["panelKinds"].add(15)
    for km in re.finditer(r"kind === (\d+)", body):
        out["panelKinds"].add(int(km.group(1)))
    # refused legs: throw sites cite xMode/yMode + keep values by comment
    out["refusedLegs"] = set(JS_REFUSED_ANCHOR_LEGS)
    return out


# ---------------------------------------------------------------------------
# JS wiring extraction (structured tables in ui/** + host/**)
# ---------------------------------------------------------------------------

# Table-name -> formId for tables whose form is fixed by the file's own
# census headers (binder.js joins). Unlisted tables resolve via an explicit
# formId field, a same-file `=== CONST) return TABLE` dispatch, or remain
# unassigned (matched globally by member/name, never guessed into a form).
KNOWN_TABLE_FORMS = {
    "ROP6_TALENT_BINDS": 23,
    "ROP6_TALENT_MEMBERS": 23,
    "ROP6_TALENT_ANSWER_CELLS": 23,
    "ROP6_KEYPAD_CELL_JOIN": 11,
    "ROP6_KEYPAD_EXTRA_JOIN": 11,
    "ROP6_COS_ARROW_JOIN": 20,
}


def _obj_fields(obj_text: str) -> dict:
    fields: dict = {}
    m = re.search(r"\bname\s*:\s*'([^']+)'", obj_text)
    if m:
        fields["name"] = m.group(1)
    m = re.search(r"\bpanel\s*:\s*'([^']+)'", obj_text)
    if m:
        fields["panel"] = m.group(1)
    m = re.search(r"\bcell\s*:\s*'([^']+)'", obj_text)
    if m:
        fields["cell"] = m.group(1)
    m = re.search(r"\btwin\s*:\s*'([^']+)'", obj_text)
    if m:
        fields["twin"] = m.group(1)
    for key in ("member", "twinMember", "reg", "regIndex", "id", "ev",
                "event", "formId", "form"):
        m = re.search(r"\b" + key + r"\s*:\s*(-?0x[0-9a-fA-F]+|-?\d+)",
                      obj_text)
        if m:
            fields[key] = parse_js_int(m.group(1))
    m = re.search(r"\bevent\s*:\s*'([^']+)'", obj_text)
    if m:
        fields["eventName"] = m.group(1)
    for key in ("stub", "twinStub", "handler", "bindSite", "code"):
        m = re.search(r"\b" + key + r"\s*:\s*(0x[0-9a-fA-F]+)", obj_text)
        if m:
            fields[key] = int(m.group(1), 16)
    return fields


def _top_level_objects(block: str, block_abs: int):
    """[(abs_offset, obj_text)] for top-level {...} spans in an array block."""
    out = []
    depth = 0
    i = 0
    start = None
    state = None
    while i < len(block):
        ch = block[i]
        if state is not None:
            if ch == "\\":
                i += 2
                continue
            if ch == state:
                state = None
            i += 1
            continue
        if ch in ("'", '"', "`"):
            state = ch
        elif ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0 and start is not None:
                out.append((block_abs + start, block[start:i + 1]))
                start = None
        i += 1
    return out


def _event_id_of(fields: dict, table: str):
    if fields.get("eventName") in EVENT_IDS:
        return EVENT_IDS[fields["eventName"]]
    for key in ("id", "ev", "event"):
        v = fields.get(key)
        if isinstance(v, int) and v in EVENT_NAMES:
            return v
    if table == "ROP6_KEYPAD_CELL_JOIN":
        return 1  # binder header: derived OnConstruct binds id 1 per cell
    return None


def _resolve_table_form(table: str, text: str, consts: dict):
    if table in KNOWN_TABLE_FORMS:
        return KNOWN_TABLE_FORMS[table]
    # same-file dispatch: `=== CONST) return TABLE;`
    for cname, tbl in re.findall(
            r"===\s*([A-Za-z_$][\w$]*)\s*\)\s*return\s+"
            r"([A-Za-z_$][\w$]*)\s*;", text):
        if tbl == table and cname in consts:
            return consts[cname]
    m = re.search(r"FORM(\d+)", table)
    if m:
        return int(m.group(1))
    return None


def extract_js_wiring(js_files: dict):
    """Structured JS bind rows from ui/** + host/**.

    Returns (rows, mg_form_map, member_name_census) where rows are dicts
    {formId|None, member, regIndex, name, event, file, line, table}.
    """
    rows: list[dict] = []
    member_names: dict[tuple, str] = {}  # (formId|None, member) -> name
    mg_map: dict[str, int] = {}

    def add(row):
        key = (row["formId"], row["member"], row["regIndex"], row["name"],
               row["event"], row["table"])
        for old in rows:
            if (old["formId"], old["member"], old["regIndex"], old["name"],
                    old["event"], old["table"]) == key:
                return
        rows.append(row)

    for path, text in sorted(js_files.items()):
        if "/ui/" not in path and "/host/" not in path:
            continue
        # host/minigames.js ROP6_MG_FORM mount map (registry evidence).
        m = re.search(r"ROP6_MG_FORM\s*=\s*\{([^}]*)\}", text)
        if m:
            for key, fid in re.findall(r"(\w+):\s*(\d+)", m.group(1)):
                mg_map[key] = int(fid)
        consts = _js_const_ints(text)
        # wiringRow(reg, ev, 'panel', 'sym', code) calls
        for wm in re.finditer(
                r"wiringRow\(\s*(\d+)\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*"
                r"'([^']+)'\s*,\s*(0x[0-9a-fA-F]+)", text):
            add({
                "formId": None, "member": None,
                "regIndex": int(wm.group(1)), "name": wm.group(4),
                "panel": wm.group(3), "event": int(wm.group(2)),
                "file": path, "line": line_of(text, wm.start()),
                "table": "wiringRow",
            })
        # array-literal bind rows: ['name', 0xmember, 'OnX', id, site, stub]
        for am in re.finditer(
                r"\[\s*'([^']+)'\s*,\s*(0x[0-9a-fA-F]+)\s*,\s*"
                r"'([^']+)'\s*,\s*(\d+)\s*,\s*(0x[0-9a-fA-F]+)\s*,\s*"
                r"(0x[0-9a-fA-F]+)\s*\]", text):
            ev = EVENT_IDS.get(am.group(3), int(am.group(4)))
            add({
                "formId": 23 if "TALENT" in text[max(0, am.start() - 400):
                                                 am.start()] else None,
                "member": int(am.group(2), 16), "regIndex": None,
                "name": am.group(1), "panel": None, "event": ev,
                "file": path, "line": line_of(text, am.start()),
                "table": "arrayRow",
            })
        # named tables: const TABLE = [ ... ];
        for tm in re.finditer(
                r"(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(\[|Object\.freeze\(\[)",
                text):
            table = tm.group(1)
            if not any(k in table for k in
                       ("WIRING", "BINDS", "JOIN", "MEMBERS", "CELLS")):
                continue
            bracket = text.find("[", tm.start())
            if bracket < 0:
                continue
            block_end = scan_balanced(text, bracket)
            block = text[bracket:block_end]
            table_form = _resolve_table_form(table, text, consts)
            for abs_off, obj in _top_level_objects(block, bracket):
                fields = _obj_fields(obj)
                member = fields.get("member", fields.get("twinMember"))
                name = fields.get("name") or fields.get("cell") or \
                    fields.get("twin")
                if table == "ROP6_COS_ARROW_JOIN":
                    # derived sub-object carries the touch bind (id/member)
                    dm = re.search(r"derived:\s*\{([^}]*)\}", obj)
                    derived = _obj_fields(dm.group(1)) if dm else {}
                    if derived.get("id") is not None:
                        add({
                            "formId": table_form,
                            "member": derived.get("member"),
                            "regIndex": derived.get("regIndex",
                                                    derived.get("reg")),
                            "name": fields.get("cell"),
                            "panel": None, "event": derived["id"],
                            "file": path,
                            "line": line_of(text, abs_off),
                            "table": table,
                        })
                        continue
                    # twin sprite bind: OnAction (2) on the twin member
                    add({
                        "formId": table_form, "member": member,
                        "regIndex": None, "name": fields.get("twin"),
                        "panel": None, "event": 2,
                        "file": path, "line": line_of(text, abs_off),
                        "table": table,
                    })
                    continue
                if table == "ROP6_TALENT_MEMBERS":
                    if member is not None and name:
                        member_names[(table_form, member)] = name
                    continue
                ev = _event_id_of(fields, table)
                has_key = member is not None or \
                    fields.get("reg") is not None or \
                    fields.get("regIndex") is not None
                if not has_key:
                    continue
                if ev is None and table != "ROP6_TALENT_MEMBERS":
                    continue
                form_id = fields.get("formId", fields.get("form"))
                add({
                    "formId": form_id if form_id is not None else table_form,
                    "member": member,
                    "regIndex": fields.get("regIndex", fields.get("reg")),
                    "name": name, "panel": fields.get("panel"),
                    "event": ev, "file": path,
                    "line": line_of(text, abs_off), "table": table,
                })
    # binder TALENT_BINDS rows were captured as arrayRow with a 400-char
    # look-back heuristic; pin them to form 23 when the table is present.
    if any("ROP6_TALENT_BINDS" in t for t in js_files.values()):
        for row in rows:
            if row["table"] == "arrayRow" and row["event"] in (1, 3):
                row["formId"] = 23
    return rows, mg_map, member_names


_INT_LIT = r"(-?(?:0x[0-9a-fA-F]+|\d+))"
_SPRITE_CALL_RE = re.compile(
    r"\b(?:spriteEntry|spriteSpec|cutData|drawSprite\w*|paintRoP6Sprite"
    r"|paintRop6Sprite)\s*\(\s*" + _INT_LIT + r"\s*,\s*" + _INT_LIT)
_IMG_CALL_RE = re.compile(
    r"\b(?:imageAt|drawImageNumber|getImageAt)\s*\(\s*" + _INT_LIT +
    r"\s*,\s*" + _INT_LIT)
_LOADIMG_RE = re.compile(r"\bLoadImgSet\s*\(\s*" + _INT_LIT)
_OBJ_SMALL_RE = re.compile(r"\{[^{}]*\}")
_SET_DATA_RE = re.compile(r"\bset\s*:\s*" + _INT_LIT)
_DATA_RE = re.compile(r"\bdata\s*:\s*" + _INT_LIT)
_IMGSET_RE = re.compile(r"\b(?:imgSet|imageSet)\s*:\s*" + _INT_LIT)
_IMGIDX_RE = re.compile(r"\b(?:imgIdx|imageIndex|imgNo)\s*:\s*" + _INT_LIT)
_BLOB_PATH_RE = re.compile(
    r"(sprite|costume|slm|gameui)\.png/1_(\d+)\.bin")


def extract_js_asset_refs(js_files: dict):
    sprite_refs, image_refs, blob_refs = [], [], []
    seen = set()

    def add_sprite(s, d, cut, path, line, via):
        key = ("s", path, line, s, d, cut, via)
        if key in seen:
            return
        seen.add(key)
        sprite_refs.append({"setNo": s, "dataIdx": d, "cutIdx": cut,
                            "imageSetNo": None, "file": path, "line": line,
                            "via": via, "category": "oob_sprite"})

    def add_image(s, i, path, line, via):
        key = ("i", path, line, s, i, via)
        if key in seen:
            return
        seen.add(key)
        image_refs.append({"setNo": s, "imgNo": i, "file": path,
                           "line": line, "via": via,
                           "category": "oob_image"})

    for path, text in sorted(js_files.items()):
        for ln, line in enumerate(text.splitlines(), 1):
            for m in _SPRITE_CALL_RE.finditer(line):
                add_sprite(parse_js_int(m.group(1)),
                           parse_js_int(m.group(2)), None,
                           path, ln, "call")
            for m in _IMG_CALL_RE.finditer(line):
                add_image(parse_js_int(m.group(1)),
                          parse_js_int(m.group(2)), path, ln, "call")
            for m in _LOADIMG_RE.finditer(line):
                add_image(parse_js_int(m.group(1)), 0, path, ln,
                          "LoadImgSet")
            for m in _OBJ_SMALL_RE.finditer(line):
                obj = m.group(0)
                sm = _SET_DATA_RE.search(obj)
                dm = _DATA_RE.search(obj)
                im = _IMGSET_RE.search(obj)
                ii = _IMGIDX_RE.search(obj)
                if sm and dm and not im:
                    sv, dv = parse_js_int(sm.group(1)), \
                        parse_js_int(dm.group(1))
                    # parser sentinels ({set:-1,data:-1} fallback rows in
                    # forms.js itself) and none-slot markers
                    # ({set:0xffff,data:0xffff} in ui-art-host) are not
                    # sprite references.
                    if sv is not None and dv is not None and \
                            ((sv < 0 and dv < 0) or
                             (sv == 0xFFFF and dv == 0xFFFF)):
                        continue
                    add_sprite(sv, dv, None, path, ln, "object")
                elif im and ii:
                    sv, dv = parse_js_int(im.group(1)), \
                        parse_js_int(ii.group(1))
                    if sv is not None and dv is not None and \
                            sv < 0 and dv < 0:
                        continue  # template base rows, not references
                    add_image(sv, dv, path, ln, "object")
        for m in _BLOB_PATH_RE.finditer(text):
            blob_refs.append({
                "asset": m.group(1), "index": int(m.group(2)),
                "file": path, "line": line_of(text, m.start()),
            })
    return sprite_refs, image_refs, blob_refs


def extract_prefix_shown(js_files: dict):
    """Name-prefix forced-shown blocks, e.g. host/minigames.js makes every
    `m_pnlTouch_*` Panel hit-live (`shown.add(el.offset)`) regardless of
    the authored 0x8000 hidden bit. Returns [{prefix, kinds|None, file,
    line}] where kinds is the element-kind restriction in the same block
    when the code states one (Panel/DrawPanel kinds 9/15 there)."""
    out = []
    seen = set()
    for path, text in sorted(js_files.items()):
        for m in re.finditer(r"startsWith\(\s*'([^']+)'\s*\)", text):
            lo = max(0, m.start() - 700)
            hi = min(len(text), m.end() + 700)
            window = text[lo:hi]
            # require an actual shown-set mutation in the same block
            # (`shown.add(...)`), not merely the word "shown" nearby.
            if "shown.add" not in window:
                continue
            kinds = None
            if "kind === 9" in window or "kind === 'Panel'" in window or \
                    'kindName === "Panel"' in window or \
                    "kindName === 'Panel'" in window:
                kinds = {9, 15}
            key = (m.group(1), tuple(sorted(kinds)) if kinds else None,
                   path, line_of(text, m.start()))
            if key in seen:
                continue
            seen.add(key)
            out.append({"prefix": m.group(1), "kinds": kinds,
                        "file": path, "line": line_of(text, m.start())})
    return out


def extract_setvisible_literals(js_files: dict):
    """`setVisible('Name', true)` literals: [{name,file,line}]."""
    out = []
    seen = set()
    for path, text in sorted(js_files.items()):
        for m in re.finditer(
                r"setVisible\(\s*'([^']+)'\s*,\s*true\b", text):
            key = (path, m.group(1), line_of(text, m.start()))
            if key in seen:
                continue
            seen.add(key)
            out.append({"name": m.group(1), "file": path,
                        "line": line_of(text, m.start())})
        for m in re.finditer(
                r'setVisible\(\s*"([^"]+)"\s*,\s*true\b', text):
            key = (path, m.group(1), line_of(text, m.start()))
            if key in seen:
                continue
            seen.add(key)
            out.append({"name": m.group(1), "file": path,
                        "line": line_of(text, m.start())})
    return out


# ---------------------------------------------------------------------------
# pure detectors (shared by the real report and --canary)
# ---------------------------------------------------------------------------


def check_oob_sprite_ref(findings: Findings, sprites: dict, cuts: dict,
                        ref: dict) -> bool:
    set_no, data_idx = ref.get("setNo"), ref.get("dataIdx")
    if not isinstance(set_no, int) or not isinstance(data_idx, int):
        return False
    if set_no < 0:
        findings.add("warning", "oob_sprite",
                     f"sprite set {set_no} is negative via {ref.get('via')}",
                     form_id=ref.get("formId"),
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     actual={"setNo": set_no, "dataIdx": data_idx,
                             "via": ref.get("via")})
        return True
    if set_no not in sprites:
        findings.add("error", "oob_sprite",
                     f"sprite set {set_no} (via {ref.get('via')}) does not "
                     f"exist in sprite.png ({len(sprites)} sets)",
                     form_id=ref.get("formId"),
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     actual={"setNo": set_no, "dataIdx": data_idx,
                             "via": ref.get("via")})
        return True
    if data_idx < 0:
        findings.add("warning", "oob_sprite",
                     f"sprite dataIdx {data_idx} is negative for set "
                     f"{set_no} via {ref.get('via')}",
                     form_id=ref.get("formId"),
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     actual={"setNo": set_no, "dataIdx": data_idx})
        return True
    expected = sprites[set_no]["dataCount"]
    if data_idx >= expected:
        findings.add("error", "oob_sprite",
                     f"sprite dataIdx {data_idx} >= dataCount "
                     f"{expected} for set {set_no} (via {ref.get('via')})",
                     form_id=ref.get("formId"),
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     expected={"dataCount": expected},
                     actual={"setNo": set_no, "dataIdx": data_idx})
        return True
    cut_idx = ref.get("cutIdx")
    if cut_idx is not None:
        counts = cuts.get(set_no)
        if counts is not None and data_idx < len(counts) and \
                cut_idx >= counts[data_idx]:
            findings.add("error", "oob_sprite",
                         f"sprite cutIdx {cut_idx} >= cutCount "
                         f"{counts[data_idx]} for set {set_no} data "
                         f"{data_idx}",
                         js_file=ref.get("file"), js_line=ref.get("line"),
                         expected={"cutCount": counts[data_idx]},
                         actual={"setNo": set_no, "dataIdx": data_idx,
                                 "cutIdx": cut_idx})
            return True
    return False


def check_oob_image_ref(findings: Findings, images: dict, ref: dict) -> bool:
    set_no, img_no = ref.get("setNo"), ref.get("imgNo")
    if not isinstance(set_no, int) or not isinstance(img_no, int):
        return False
    if set_no < 0 or img_no < 0:
        findings.add("warning", "oob_image",
                     f"image reference ({set_no},{img_no}) is negative via "
                     f"{ref.get('via')}",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     actual={"setNo": set_no, "imgNo": img_no})
        return True
    if set_no not in images:
        findings.add("error", "oob_image",
                     f"image set {set_no} (via {ref.get('via')}) missing "
                     f"from image-index.json ({len(images)} sets)",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     expected={"imageSets": len(images)},
                     actual={"setNo": set_no, "imgNo": img_no})
        return True
    if img_no >= images[set_no]:
        findings.add("error", "oob_image",
                     f"image imgNo {img_no} >= countA {images[set_no]} "
                     f"for set {set_no} (via {ref.get('via')})",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     expected={"imageCount": images[set_no]},
                     actual={"setNo": set_no, "imgNo": img_no})
        return True
    return False


def check_oob_costume_ref(findings: Findings, costume_count: int,
                          ref: dict) -> bool:
    idx = ref.get("index")
    if not isinstance(idx, int):
        return False
    if idx < 0 or idx >= costume_count:
        findings.add("error", "oob_costume",
                     f"costume def index {idx} outside staged "
                     f"0..{costume_count - 1} (via {ref.get('via')})",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     expected={"costumeDefs": costume_count},
                     actual={"costumeIndex": idx, "via": ref.get("via")})
        return True
    return False


def check_oob_slm_ref(findings: Findings, slm_ids: list, ref: dict) -> bool:
    pos = ref.get("index")
    mid = ref.get("id")
    id_set = set(slm_ids)
    if isinstance(pos, int) and (pos < 0 or pos >= len(slm_ids)):
        findings.add("error", "oob_slm",
                     f"slm record index {pos} outside staged "
                     f"0..{len(slm_ids) - 1}",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     expected={"slmMaps": len(slm_ids)},
                     actual={"slmIndex": pos})
        return True
    if isinstance(mid, int) and mid not in id_set:
        findings.add("error", "oob_slm",
                     f"slm map id {mid} absent from slm 0.bin index "
                     f"({len(slm_ids)} ids)",
                     js_file=ref.get("file"), js_line=ref.get("line"),
                     actual={"slmId": mid})
        return True
    return False


def check_spritegroup_schema(findings: Findings, js_slots, binary_slots,
                             binary_tail_words, js_parent_link_off=None,
                             js_sound_off=None, js_file=None, js_line=None,
                             affected=0) -> bool:
    """SpriteGroup 7-word tail schema detector.

    `binary_tail_words` counts the tail u32 words from rec+0x14 in the
    0x30-byte Construct memcpy (5 ChangeState (set,data) slots + the
    parent-link word at rec+0x28 + the sound-name word at rec+0x2c = 7);
    `js_slots` is the slot-loop bound in ui/forms.js and
    `js_parent_link_off` / `js_sound_off` are its decoded tail-word
    offsets. No drift iff all three JS decodes match the binary truth
    (5 slots + link at 0x28 + sound at 0x2c), which together proves all
    7 u32 tail words are mapped accurately. A missing/wrong offset
    (e.g. the old mislabeled `groupIndex` field) is drift."""
    if js_slots is None or binary_tail_words is None:
        return False
    slots_ok = binary_slots is not None and js_slots == len(binary_slots)
    link_ok = js_parent_link_off == BIN_SG_LINK_NAME_OFF
    sound_ok = js_sound_off == BIN_SG_SOUND_NAME_OFF
    tail_ok = binary_slots is not None and \
        binary_tail_words == len(binary_slots) + 2
    if slots_ok and link_ok and sound_ok and tail_ok:
        return False
    findings.add(
        "warning", "form_tree_parity",
        f"SpriteGroup tail schema drift: ui/forms.js decodes "
        f"{js_slots} (set,data) slots, parent-link word at "
        f"{js_parent_link_off!r} and sound-name word at "
        f"{js_sound_off!r} while the binary SpriteGroup tail carries "
        f"{binary_tail_words} u32 words from rec+0x14 "
        f"({len(binary_slots) if binary_slots else '?'} ChangeState "
        f"slot bases + parent-link word at rec+0x28 + sound-name word "
        f"at rec+0x2c; render/spritestate.js counts "
        f"{binary_tail_words} slots), {affected} SpriteGroup controls "
        f"shipped",
        js_file=js_file, js_line=js_line,
        expected={"binaryTailWords": binary_tail_words,
                  "binarySlotBases": binary_slots,
                  "parentLinkOff": BIN_SG_LINK_NAME_OFF,
                  "soundNameOff": BIN_SG_SOUND_NAME_OFF},
        actual={"jsFormsSlots": js_slots,
                "jsParentLinkOff": js_parent_link_off,
                "jsSoundOff": js_sound_off,
                "spriteGroupControls": affected})
    return True


def check_kind_map(findings: Findings, js_kinds: dict,
                   binary_kinds: dict, js_file=None) -> bool:
    """JS ROP6_CONTROL_KINDS vs binary factory tbb map. Returns True if drift."""
    drift = False
    for kind in sorted(set(js_kinds) | set(binary_kinds)):
        js_name = js_kinds.get(kind)
        bin_name = binary_kinds.get(kind)
        if bin_name is None:
            continue  # NULL arm kinds (11/14) are absent from JS by design
        if js_name != bin_name:
            findings.add(
                "error", "form_tree_parity",
                f"control kind {kind}: ui/forms.js ROP6_CONTROL_KINDS "
                f"{js_name!r} != binary factory kind {bin_name!r}",
                js_file=js_file,
                expected={"kindName": bin_name},
                actual={"kindName": js_name, "kind": kind})
            drift = True
    return drift


def check_form42_drift(findings: Findings, js_row, theater_base,
                       theater_id_va, host_mg_map, js_file=None) -> bool:
    """Form 42 (MiniGame_PassDecode) registry drift detector."""
    if theater_base is None:
        return False
    js_base = js_row.get("base") if js_row else None
    verdict = js_row.get("verdict") if js_row else None
    mounted = host_mg_map.get("passDecode") == 42 if host_mg_map else False
    if js_base == theater_base and verdict != "never":
        return False
    # Warning (not error): host/minigames.js already mounts form 42, so
    # the game works; the registry row is drift that must stay visible.
    findings.add(
        "warning", "form_tree_parity",
        f"form 42 registry drift: ui/forms.js marks form 42 "
        f"base={js_base!r} verdict={verdict!r} (never) while the theater "
        f"ELF cBaseForm ID word is {theater_base} and "
        f"host/minigames.js mounts passDecode as form 42 "
        f"(mounted={mounted}); the original (guest) ID block tops out "
        f"at 41, so guest-only derivations miss this form",
        form_id=42, native_va=theater_id_va, js_file=js_file,
        expected={"base": theater_base, "formId": 42,
                  "hostMount": 42 if mounted else None},
        actual={"base": js_base, "verdict": verdict,
                "hostMount": host_mg_map.get("passDecode")
                if host_mg_map else None})
    return True


def _js_row_matches_native(row: dict, native: dict) -> bool:
    if row.get("event") != native.get("eventKind"):
        return False
    if row.get("formId") is not None and \
            native.get("formId") is not None and \
            row["formId"] != native["formId"]:
        return False
    if row.get("member") is not None and native.get("member") is not None:
        if row["member"] == native["member"]:
            return True
    rname = row.get("name") or row.get("panel")
    if rname and native.get("name") and rname == native["name"]:
        return True
    if row.get("regIndex") is not None and \
            native.get("regIndex") is not None and \
            row["regIndex"] == native["regIndex"]:
        # member/name both absent or inconclusive on one side: reg match
        # is only trusted when neither side contradicts it.
        if (row.get("member") is None or native.get("member") is None) and \
                (not rname or not native.get("name")):
            return True
    return False


def check_wiring_missing(findings: Findings, native_bindings: list,
                         js_rows: list, form_id: int,
                         is_dead_server: bool) -> dict:
    """Split native ev1/ev3 bindings vs JS rows; add aggregate findings.

    Returns {matchedEv1, missingEv1, matchedEv3, missingEv3} binding rows.
    """
    out = {"matchedEv1": [], "missingEv1": [], "matchedEv3": [],
           "missingEv3": []}
    for ev, matched_key, missing_key, category in (
            (1, "matchedEv1", "missingEv1", "wiring_ev1_missing"),
            (3, "matchedEv3", "missingEv3", "wiring_ev3_painter_hook")):
        natives = [b for b in native_bindings if b.get("eventKind") == ev]
        # dedup natives by (member,name,regIndex)
        seen = set()
        uniq = []
        for b in natives:
            k = (b.get("member"), b.get("name"), b.get("regIndex"))
            if k in seen:
                continue
            seen.add(k)
            uniq.append(b)
        for b in uniq:
            hit = any(_js_row_matches_native(r, b) for r in js_rows)
            (out[matched_key] if hit else out[missing_key]).append(b)
        missing = out[missing_key]
        if missing:
            sev = "info" if is_dead_server else "warning"
            label = ("event 1 keypress" if ev == 1 else
                     "event 3 OnDraw painter hook")
            findings.add(
                sev, category,
                f"form {form_id}: {len(missing)} of {len(uniq)} native "
                f"{label} bindings have no JS wiring row in "
                f"ui/** + host/** tables; missing "
                f"(member/name/reg) {[(b.get('member'), b.get('name'), b.get('regIndex')) for b in missing]}",
                form_id=form_id,
                expected={"nativeEv": ev, "bindings": len(uniq),
                          "matched": len(out[matched_key])},
                actual={"missing": [
                    {"member": b.get("member"), "name": b.get("name"),
                     "regIndex": b.get("regIndex"),
                     "handlerVa": hexva(b.get("handlerVa"))
                     if isinstance(b.get("handlerVa"), int) else None,
                     "sourceSymbol": b.get("sourceSymbol")}
                    for b in missing]})
    return out


def check_hydration_hidden(findings: Findings, form_id: int,
                           forced: list, native_shown_names: set,
                           js_file=None, js_line=None) -> bool:
    """Binary-hidden (0x8000) leaves forced visible without a proven
    native reveal (Show) path in the extracted OnConstruct/Init set."""
    unproven = [e for e in forced
                if e.get("name") not in native_shown_names]
    if not unproven:
        return False
    findings.add(
        "warning", "hydration_hidden_mismatch",
        f"form {form_id}: JS forces {len(unproven)} binary-hidden "
        f"(0x8000) sprite/sprite-group leaves visible via a JS "
        f"forced-visible lane (setVisible literal or prefix-shown set) "
        f"without a proven native reveal path in the extracted "
        f"OnConstruct/Init visibility set: "
        f"{[e.get('name') for e in unproven]}",
        form_id=form_id, js_file=js_file, js_line=js_line,
        expected={"nativeShown": sorted(native_shown_names)},
        actual={"forcedHidden": unproven})
    return True


# ---------------------------------------------------------------------------
# report assembly
# ---------------------------------------------------------------------------


def _parent_map(children):
    parents = {}

    def walk(c, parent):
        parents[id(c)] = parent
        for ch in c["children"]:
            walk(ch, c)

    for ch in children:
        walk(ch, None)
    return parents


def build_report(root: Path) -> dict:
    findings = Findings()

    symbols_by_key = load_symbols(root, findings)
    theater_symbols = symbols_by_key.get("guest_theater", [])
    guest_symbols = symbols_by_key.get("guest", [])

    theater_path = root / ".cache" / "apk-kb" / "rop6" / "binaries" / \
        "libmyst2.theater.5579f076.arm32"
    guest_path = root / ".cache" / "apk-kb" / "rop6" / "binaries" / \
        "libmyst2.original.4a6c17d3.arm32"
    theater_elf = ElfImage(theater_path)
    guest_elf = ElfImage(guest_path)
    if not theater_path.is_file():
        findings.add("error", "form_tree_parity",
                     f"theater ELF not found: {theater_path.name}")
    elif not theater_elf.ok:
        findings.add("error", "form_tree_parity",
                     f"theater ELF unreadable: {theater_path.name}")
    if not guest_path.is_file():
        findings.add("warning", "form_tree_parity",
                     f"original (guest) ELF not found for cross-check: "
                     f"{guest_path.name} (theater coverage still complete)")

    theater_ids = id_map_from_elf(theater_elf, theater_symbols) \
        if theater_elf.ok else {}
    guest_ids = id_map_from_elf(guest_elf, guest_symbols) \
        if guest_elf.ok else {}
    # guest (1..41) must agree with theater on the overlapping forms.
    for fid in sorted(set(theater_ids) & set(guest_ids)):
        if theater_ids[fid][0] != guest_ids[fid][0]:
            findings.add(
                "error", "form_tree_parity",
                f"form {fid}: guest ID class {guest_ids[fid][0]} != "
                f"theater ID class {theater_ids[fid][0]}",
                form_id=fid, native_va=theater_ids[fid][1],
                expected={"className": theater_ids[fid][0]},
                actual={"className": guest_ids[fid][0]})
    union_ids = set(theater_ids) | set(guest_ids)
    missing_union = [f for f in ALL_FORMS if f not in union_ids]
    if missing_union:
        findings.add("error", "form_tree_parity",
                     f"forms {missing_union} have no ID word in either "
                     f"theater or guest ELF",
                     actual={"missingFormIds": missing_union})

    assets = AssetIndex(root, findings)

    # --- form blobs -------------------------------------------------------
    forms: dict[int, dict] = {}
    if assets.form_info is not None and len(assets.form_info) >= 4:
        claimed = u32le(assets.form_info, 0)
        if claimed != len(assets.form_blobs):
            findings.add(
                "error", "form_tree_parity",
                f"gameui info claims {claimed} forms, "
                f"{len(assets.form_blobs)} blobs staged",
                expected={"forms": claimed},
                actual={"forms": len(assets.form_blobs)})
    for idx in sorted(assets.form_blobs):
        blob = assets.form_blobs[idx]
        try:
            forms[idx + 1] = parse_form_blob(
                blob, idx, assets.form_info or b"", assets.pool_off)
        except Exception as exc:
            findings.add(
                "error", "form_tree_parity",
                f"form {idx + 1} binary failed to parse: {exc}",
                form_id=idx + 1,
                expected={"parser": "binary gameui schema (link word +4)"},
                actual={"error": str(exc)})
    for fid in ALL_FORMS:
        if fid not in forms and fid - 1 not in assets.form_blobs:
            findings.add("error", "form_tree_parity",
                         f"form {fid}: no staged binary blob", form_id=fid)

    # anchor legs the JS port refuses by name but shipped panels may fire
    refused_fired_total = 0
    for fid, form in sorted(forms.items()):
        fired = {leg: n for leg, n in form["anchorLegsFired"].items()
                 if leg in JS_REFUSED_ANCHOR_LEGS}
        if fired:
            refused_fired_total += sum(fired.values())
            findings.add(
                "warning", "form_tree_parity",
                f"form {fid}: shipped panels fire {sum(fired.values())} "
                f"anchor legs that ui/summary.js rop6AnchorAdjustPanel "
                f"refuses by name (rop6-anchor-leg-unreached): {fired}",
                form_id=fid,
                actual={"refusedLegsFired": {str(k): v for k, v in
                                             fired.items()}})

    # --- port JS ----------------------------------------------------------
    js_files_all = load_port_js(root)
    js_files_wiring = {p: t for p, t in js_files_all.items()
                       if "/ui/" in p or "/host/" in p}
    forms_text = js_files_all.get("src/packs/rop6/ui/forms.js", "")
    js_schema = extract_forms_schema(forms_text)
    spritestate_text = js_files_all.get(
        "src/packs/rop6/render/spritestate.js", "")
    ss_schema = extract_spritestate_schema(spritestate_text)
    summary_text = js_files_all.get("src/packs/rop6/ui/summary.js", "")
    summary_schema = extract_summary_schema(summary_text)
    forms_js_path = "src/packs/rop6/ui/forms.js"

    # JS ID registry vs theater/guest ID words
    va_to_id: dict[int, tuple] = {}
    for fid, (cls, va) in theater_ids.items():
        va_to_id[va] = (fid, cls, "theater")
    for fid, (cls, va) in guest_ids.items():
        va_to_id.setdefault(va, (fid, cls, "guest"))
    registry = js_schema["registry"]
    if set(registry) != set(ALL_FORMS):
        findings.add(
            "error", "form_tree_parity",
            f"ui/forms.js FORM_REGISTRY ids != 1..56 "
            f"(missing {sorted(set(ALL_FORMS) - set(registry))}, "
            f"extra {sorted(set(registry) - set(ALL_FORMS))})",
            js_file=forms_js_path,
            expected={"ids": list(ALL_FORMS)},
            actual={"ids": sorted(registry)})
    for fid, row in sorted(registry.items()):
        if fid == 42:
            continue  # reported by the dedicated drift detector below
        tcls = theater_ids.get(fid, (None, None))[0]
        if tcls is not None and row["base"] is not None and \
                row["base"] != tcls:
            findings.add(
                "error", "form_tree_parity",
                f"form {fid}: forms.js base {row['base']} != theater "
                f"ELF ID class {tcls}",
                form_id=fid, native_va=theater_ids[fid][1],
                js_file=forms_js_path,
                expected={"className": tcls},
                actual={"className": row["base"]})
        va = row["idWordVa"]
        if va is not None:
            hit = va_to_id.get(va)
            if hit is None:
                findings.add(
                    "warning", "form_tree_parity",
                    f"form {fid}: forms.js idWord VA {hexva(va)} not "
                    f"found in theater or guest ID blocks",
                    form_id=fid, native_va=va, js_file=forms_js_path,
                    actual={"idWordVa": hexva(va)})
            elif hit[0] != fid or (row["base"] is not None and
                                   hit[1] != row["base"]):
                findings.add(
                    "error", "form_tree_parity",
                    f"form {fid}: forms.js idWord VA {hexva(va)} resolves "
                    f"to form {hit[0]} class {hit[1]} ({hit[2]})",
                    form_id=fid, native_va=va, js_file=forms_js_path,
                    expected={"formId": fid, "className": row["base"]},
                    actual={"formId": hit[0], "className": hit[1]})

    # --- JS wiring rows + host mount map (needed for form-42 evidence) ----
    js_wiring_rows, mg_map, js_member_names = extract_js_wiring(js_files_all)
    t42 = theater_ids.get(42)
    form42_drift = check_form42_drift(
        findings, registry.get(42), t42[0] if t42 else None,
        t42[1] if t42 else None, mg_map, js_file=forms_js_path)

    # --- binary schema: factory kinds -------------------------------------
    md = _make_md()
    factory = factory_kind_map(theater_elf, theater_symbols, md)
    bin_kinds: dict[int, object] = {}
    for kind, cls in (factory.get("kinds") or {}).items():
        bin_kinds[kind] = _norm_class_name(cls) if cls else None
    if factory.get("symbolVa") is None:
        findings.add("warning", "form_tree_parity",
                     "element factory ConstructElement not located in "
                     "theater ELF (kind-map check skipped)")
    else:
        check_kind_map(findings, js_schema["kinds"], bin_kinds,
                       js_file=forms_js_path)
        guest_factory = factory_kind_map(guest_elf, guest_symbols, md)
        if guest_factory.get("symbolVa") is not None:
            mism = []
            for kind, cls in (guest_factory.get("kinds") or {}).items():
                gname = _norm_class_name(cls) if cls else None
                if bin_kinds.get(kind) is not None and \
                        gname != bin_kinds.get(kind):
                    mism.append((kind, gname, bin_kinds.get(kind)))
            if mism:
                findings.add(
                    "warning", "form_tree_parity",
                    f"guest factory kind map disagrees with theater on "
                    f"kinds {mism} (guest is the 1..41 cross-check build)",
                    actual={"mismatches": mism})

    # --- binary schema: SpriteGroup ---------------------------------------
    sg = spritegroup_schema(theater_elf, theater_symbols, md)
    sg_controls = sum(1 for f in forms.values() for c in f["flat"]
                      if c["kind"] == 4)
    sg_drift = check_spritegroup_schema(
        findings, js_schema["sgSlots"], binary_slots=sg["slotBases"],
        binary_tail_words=sg["tailWords"],
        js_parent_link_off=js_schema["sgParentLinkOff"],
        js_sound_off=js_schema["sgSoundOff"], js_file=forms_js_path,
        affected=sg_controls)
    if js_schema["sgTailFrom"] is not None and \
            js_schema["sgTailFrom"] != BIN_SG_TAIL_FROM:
        findings.add(
            "error", "form_tree_parity",
            f"SpriteGroup leaf tail start in ui/forms.js is "
            f"+{js_schema['sgTailFrom']:#x}, binary truth is "
            f"+{BIN_SG_TAIL_FROM:#x} (after the +4 link word)",
            js_file=forms_js_path,
            expected={"tailFrom": BIN_SG_TAIL_FROM},
            actual={"tailFrom": js_schema["sgTailFrom"]})

    # --- binary schema: header size / containers / gate / head offsets ----
    if js_schema["headerSize"] is not None and \
            js_schema["headerSize"] != BIN_FORM_HEADER_SIZE:
        findings.add(
            "error", "form_tree_parity",
            f"ui/forms.js ROP6_FORM_HEADER_SIZE "
            f"{js_schema['headerSize']:#x} != binary form header "
            f"{BIN_FORM_HEADER_SIZE:#x} (child table at +0x1c)",
            js_file=forms_js_path,
            expected={"headerSize": BIN_FORM_HEADER_SIZE},
            actual={"headerSize": js_schema["headerSize"]})
    cont_offsets = container_table_offsets(theater_elf, theater_symbols, md)
    cont_by_kind = {}
    for kind, cname in BIN_KIND_NAMES.items():
        if kind in BIN_CONTAINER_KINDS:
            cont_by_kind[kind] = cont_offsets.get("cflUi" + cname)
    for kind, js_off in sorted(js_schema["containers"].items()):
        bin_off = cont_by_kind.get(kind)
        if bin_off is not None and js_off != bin_off:
            findings.add(
                "error", "form_tree_parity",
                f"container kind {kind} ({BIN_KIND_NAMES.get(kind)}): "
                f"ui/forms.js child-table offset {js_off:#x} != binary "
                f"{bin_off:#x}",
                js_file=forms_js_path,
                expected={"tableOffset": bin_off},
                actual={"tableOffset": js_off, "kind": kind})
    gate = js_schema["gate"]
    if gate is None:
        findings.add("warning", "form_tree_parity",
                     "could not extract the registration gate from "
                     "ui/forms.js parseRoP6Form",
                     js_file=forms_js_path)
    elif "link" not in gate:
        findings.add(
            "error", "form_tree_parity",
            f"ui/forms.js registration gate {gate!r} is not the binary "
            f"link gate (link >= 0 via [el+0x34]); Pack-5 id-word bit0 "
            f"must not be used in Pack 6",
            js_file=forms_js_path,
            expected={"gate": "control.link >= 0"},
            actual={"gate": gate})
    elif re.search(r"link\s*>\s*0(?!=)", gate):
        findings.add(
            "error", "form_tree_parity",
            f"ui/forms.js registration gate {gate!r} excludes link == 0; "
            f"binary gate is link >= 0 (cmp #0; blt skip)",
            js_file=forms_js_path,
            expected={"gate": "control.link >= 0"},
            actual={"gate": gate})
    if summary_schema["surface"] is not None and \
            tuple(summary_schema["surface"]) != (DESIGN_W, DESIGN_H):
        findings.add(
            "error", "form_tree_parity",
            f"ui/summary.js rop6AdjustFormTree surface "
            f"{summary_schema['surface']} != binary design surface "
            f"({DESIGN_W}, {DESIGN_H})",
            js_file="src/packs/rop6/ui/summary.js",
            expected={"surface": [DESIGN_W, DESIGN_H]},
            actual={"surface": list(summary_schema["surface"])})
    if summary_schema["panelKinds"] and \
            summary_schema["panelKinds"] != {9, 15}:
        findings.add(
            "error", "form_tree_parity",
            f"ui/summary.js rop6AdjustFormTree anchors kinds "
            f"{sorted(summary_schema['panelKinds'])} != binary "
            f"Panel/DrawPanel kinds [9, 15]",
            js_file="src/packs/rop6/ui/summary.js",
            expected={"panelKinds": [9, 15]},
            actual={"panelKinds": sorted(summary_schema["panelKinds"])})
    head = drawpanel_head_offsets(theater_elf, theater_symbols, md)
    if head["alignOff"] is not None and \
            summary_schema["alignOff"] is not None and \
            summary_schema["alignOff"] != head["alignOff"]:
        findings.add(
            "error", "form_tree_parity",
            f"ui/summary.js anchor align offset "
            f"+{summary_schema['alignOff']:#x} != DrawPanel::Construct "
            f"align load +{head['alignOff']:#x}",
            js_file="src/packs/rop6/ui/summary.js",
            expected={"alignOff": head["alignOff"]},
            actual={"alignOff": summary_schema["alignOff"]})
    if head["marginOffs"] and \
            (summary_schema["r8Off"] is not None or
             summary_schema["r7Off"] is not None):
        if [summary_schema["r8Off"], summary_schema["r7Off"]] != \
                head["marginOffs"]:
            findings.add(
                "error", "form_tree_parity",
                f"ui/summary.js anchor margin offsets "
                f"{summary_schema['r8Off']}/{summary_schema['r7Off']} "
                f"!= DrawPanel::Construct margins {head['marginOffs']}",
                js_file="src/packs/rop6/ui/summary.js",
                expected={"marginOffs": head["marginOffs"]},
                actual={"marginOffs": [summary_schema["r8Off"],
                                       summary_schema["r7Off"]]})

    # --- binary schema: element zoom literals -----------------------------
    zoom = element_zoom_literals(theater_elf, theater_symbols, md)
    zoom_words = zoom["words"]
    zoom_mismatch = []
    if len(zoom_words) >= 3:
        hi_word, bias_word, lo_word = zoom_words[0], zoom_words[1], \
            zoom_words[2]
        if js_schema["zoomBiasWord"] is not None and \
                js_schema["zoomBiasWord"] != bias_word:
            zoom_mismatch.append(
                f"ZOOM_BIAS js={js_schema['zoomBiasWord']:#x} "
                f"binary={bias_word:#x} (0.5f)")
        if js_schema["zoomHiWord"] is not None and \
                js_schema["zoomHiWord"] != hi_word:
            zoom_mismatch.append(
                f"ZOOM_HI js={js_schema['zoomHiWord']:#x} "
                f"binary hi={hi_word:#x}")
        if js_schema["zoomLoWord"] is not None and \
                js_schema["zoomLoWord"] != lo_word:
            zoom_mismatch.append(
                f"ZOOM_LO js={js_schema['zoomLoWord']:#x} "
                f"binary lo={lo_word:#x}")
        if zoom_mismatch:
            findings.add(
                "warning", "form_tree_parity",
                "ui/forms.js scaleUiCoord zoom literals disagree with "
                "theater cflUiElement::Construct vmla literals "
                f"({'; '.join(zoom_mismatch)}); vmla.f32(v*scale+bias) "
                "with the binary bias/thresholds stores zoom-1.0 "
                "coordinates raw (summary.js rop6ZoomScale100 identity)",
                js_file=forms_js_path, native_va=zoom["symbolVa"],
                expected={"hiWord": hexva(hi_word),
                          "biasWord": hexva(bias_word),
                          "loWord": hexva(lo_word)},
                actual={"jsBiasWord": hexva(js_schema["zoomBiasWord"])
                        if js_schema["zoomBiasWord"] is not None else None,
                        "jsHiWord": hexva(js_schema["zoomHiWord"])
                        if js_schema["zoomHiWord"] is not None
                        else None,
                        "jsLoWord": hexva(js_schema["zoomLoWord"])
                        if js_schema["zoomLoWord"] is not None
                        else None})
    else:
        findings.add("warning", "form_tree_parity",
                     "element zoom literals not fully extracted from "
                     "theater Construct (vldr pc-relative pool)")

    # fnUiAdjustAreaByAnchor theater symbol presence
    anchor_row = None
    for va, size, name in theater_symbols:
        if name == "fnUiAdjustAreaByAnchor":
            anchor_row = (va, size)
            break
    if anchor_row is None:
        findings.add("error", "form_tree_parity",
                     "fnUiAdjustAreaByAnchor not found in theater ELF "
                     "symbols (anchor cascade ground truth missing)")
    anchor_va = anchor_row[0] if anchor_row else None

    # --- OnConstruct extraction -------------------------------------------
    extractor = BindExtractor(theater_elf, theater_symbols)
    class_index = index_symbols_by_class_method(theater_symbols)
    oc_rows = onconstruct_rows(theater_symbols)

    def class_functions(cls: str):
        return class_index.get((cls, "OnConstruct"), [])

    def extract_callees(form_classes: list, seed_results: list):
        """Descend into Init/Handler callees of the seed functions (2 levels)."""
        gathered = list(seed_results)
        seen_vas = {r["va"] for r in gathered}
        frontier = list(seed_results)
        for _level in range(2):
            nxt = []
            for res in frontier:
                for tgt in res["calls"]:
                    if not isinstance(tgt, int) or (tgt & ~1) in seen_vas:
                        continue
                    sym = extractor.symbol_at(tgt)
                    if not sym:
                        continue
                    segs = demangle_segments(sym)
                    if len(segs) < 2 or segs[0] not in form_classes:
                        continue
                    if "Init" not in segs[1] and "Handler" not in segs[1]:
                        continue
                    row = extractor.by_name.get(sym)
                    if not row:
                        continue
                    seen_vas.add(tgt & ~1)
                    callee = extractor.extract_function(row[0], row[1], sym)
                    gathered.append(callee)
                    nxt.append(callee)
            frontier = nxt
            if not frontier:
                break
        return gathered

    forms_out: dict[str, dict] = {}
    wiring_detail: dict[str, dict] = {}
    total_bindings = 0
    matched_ev1_total = missing_ev1_total = 0
    matched_ev3_total = missing_ev3_total = 0
    native_shown_by_form: dict[int, set] = {}

    for fid in ALL_FORMS:
        form = forms.get(fid)
        tcls, tva = theater_ids.get(fid, (None, None))
        row_js = registry.get(fid, {})
        classes: list[str] = []
        for cls in (tcls, row_js.get("base"), row_js.get("driver")):
            if cls and cls not in classes:
                classes.append(cls)
        # Driver discovery via the host mount map when the JS registry
        # names no driver (form 42: host/minigames.js mounts passDecode,
        # whose PascalCase key finds MiniGame_PassDecode::OnConstruct in
        # the theater symbol table).
        mg_key = {v: k for k, v in mg_map.items()}.get(fid)
        if mg_key:
            pascal = mg_key[:1].upper() + mg_key[1:]
            for (cls, method) in class_index:
                if method == "OnConstruct" and pascal in cls and \
                        cls not in classes:
                    classes.append(cls)
        seed_results = []
        oc_va = None
        for cls in classes:
            for va, size, name in class_functions(cls):
                if oc_va is None and cls == tcls:
                    oc_va = va
                seed_results.append(extractor.extract_function(va, size, name))
        gathered = extract_callees(classes, seed_results) \
            if seed_results else []
        member_names: dict[int, str] = {}
        for res in gathered:
            for off, nm in res.get("memberNames", {}).items():
                member_names.setdefault(off, nm)
        # JS member-name census as a secondary join (binder tables).
        for (cform, off), nm in js_member_names.items():
            if cform in (None, fid):
                member_names.setdefault(off, nm)
        name_to_reg: dict[str, int] = {}
        if form:
            for c in form["regOrder"]:
                if c["name"]:
                    name_to_reg.setdefault(c["name"], c["regIndex"])
        driver_classes = [c for c in classes if c != tcls]
        merged: dict[tuple, dict] = {}
        visibility_rows: list[dict] = []
        for res in gathered:
            for b in res["bindings"]:
                member = b.get("member")
                name = b.get("name") or \
                    (member_names.get(member) if member is not None else None)
                reg = name_to_reg.get(name) if name else None
                handler_va = b.get("handlerVa")
                slot = b.get("slot")
                hsym = None
                if isinstance(handler_va, int):
                    slot2, _t, hsym = extractor.resolve_handler(
                        handler_va, driver_classes + ([tcls] if tcls else []))
                    if slot is None:
                        slot = slot2
                key = (member, name, b.get("eventKind"), handler_va)
                if key in merged:
                    continue
                merged[key] = {
                    "formId": fid, "member": member, "name": name,
                    "regIndex": reg, "eventKind": b.get("eventKind"),
                    "handlerVa": handler_va,
                    "handlerSymbol": hsym, "slot": slot,
                    "sourceSymbol": b.get("sourceSymbol"),
                    "sourceVa": b.get("sourceVa"),
                }
            for v in res.get("visibility", []):
                member = v.get("member")
                name = v.get("name") or \
                    (member_names.get(member) if member is not None else None)
                visibility_rows.append({
                    "member": member, "name": name, "visible": v.get("visible"),
                    "sourceSymbol": v.get("sourceSymbol"),
                })
        native_bindings = list(merged.values())
        total_bindings += len(native_bindings)
        shown_names = {v["name"] for v in visibility_rows
                       if v.get("visible") == 1 and v.get("name")}
        native_shown_by_form[fid] = shown_names
        is_dead = fid in DEAD_SERVER_FORMS
        wres = check_wiring_missing(findings, native_bindings,
                                    js_wiring_rows, fid, is_dead)
        if not is_dead:
            matched_ev1_total += len(wres["matchedEv1"])
            missing_ev1_total += len(wres["missingEv1"])
            matched_ev3_total += len(wres["matchedEv3"])
            missing_ev3_total += len(wres["missingEv3"])
        wiring_detail[str(fid)] = {
            "verdictClass": "dead/server-fed" if is_dead else "active",
            "nativeBindings": len(native_bindings),
            "nativeEv1": len([b for b in native_bindings
                              if b.get("eventKind") == 1]),
            "nativeEv3": len([b for b in native_bindings
                              if b.get("eventKind") == 3]),
            "matchedEv1": len(wres["matchedEv1"]),
            "missingEv1": [b.get("name") or b.get("member")
                           for b in wres["missingEv1"]],
            "matchedEv3": len(wres["matchedEv3"]),
            "missingEv3": [b.get("name") or b.get("member")
                           for b in wres["missingEv3"]],
            "functions": [r["name"] for r in gathered],
        }
        kind_counts: dict[str, int] = {}
        if form:
            for c in form["flat"]:
                kind_counts[c["kindName"]] = \
                    kind_counts.get(c["kindName"], 0) + 1
        forms_out[str(fid)] = {
            "className": tcls or row_js.get("base"),
            "jsBase": row_js.get("base"),
            "driverClassName": row_js.get("driver"),
            "jsVerdict": row_js.get("verdict"),
            "theaterIdVa": hexva(tva) if tva is not None else None,
            "onConstructVa": hexva(oc_va) if oc_va is not None else None,
            "controlCount": len(form["flat"]) if form else 0,
            "regCount": len(form["regOrder"]) if form else 0,
            "blobSize": form["blobSize"] if form else 0,
            "kindCounts": kind_counts,
            "nativeBindings": native_bindings,
            "visibilityBindings": visibility_rows,
            "memberNames": {hexva(k): v for k, v in
                            sorted(member_names.items())},
        }

    # --- OOB: blob sprite refs ----------------------------------------------
    for fid, form in sorted(forms.items()):
        for c in form["flat"]:
            refs = []
            if c["kind"] == 3 and c["spriteSetId"] is not None:
                refs.append((c["spriteSetId"], c["spriteIndex"]))
            elif c["kind"] == 4 and c["spriteSlots"]:
                refs = [(s["set"], s["data"]) for s in c["spriteSlots"]]
            for set_no, data_idx in refs:
                if set_no is None or data_idx is None:
                    continue
                if set_no < 0 or data_idx < 0:
                    continue  # -1 slot = none state, never selected
                check_oob_sprite_ref(findings, assets.sprites,
                                     assets.sprite_cuts, {
                                         "setNo": set_no,
                                         "dataIdx": data_idx,
                                         "cutIdx": None,
                                         "file": f"public/assets6/blobs/"
                                                 f"gameui.png/1_{fid - 1}.bin",
                                         "line": None,
                                         "via": f"form{fid} blob @{c['offset']}",
                                         "formId": fid})
    # sprite header -> image set existence
    for set_no, hdr in sorted(assets.sprites.items()):
        iset = hdr["imageSetNo"]
        if iset not in assets.images:
            findings.add(
                "error", "oob_image",
                f"sprite set {set_no} header imageSetNo {iset} missing "
                f"from image-index.json ({len(assets.images)} sets)",
                actual={"setNo": set_no, "imageSetNo": iset})

    # --- OOB: JS literal refs -------------------------------------------------
    sprite_refs, image_refs, blob_refs = extract_js_asset_refs(js_files_all)
    for ref in sprite_refs:
        check_oob_sprite_ref(findings, assets.sprites, assets.sprite_cuts,
                             ref)
    for ref in image_refs:
        if ref.get("via") == "LoadImgSet":
            if ref["setNo"] not in assets.images:
                findings.add(
                    "error", "oob_image",
                    f"LoadImgSet({ref['setNo']}) set missing from "
                    f"image-index.json ({len(assets.images)} sets)",
                    js_file=ref["file"], js_line=ref["line"],
                    actual={"setNo": ref["setNo"]})
            continue
        check_oob_image_ref(findings, assets.images, ref)
    for ref in blob_refs:
        asset, idx = ref["asset"], ref["index"]
        if asset == "sprite":
            if idx >= len(assets.sprites):
                findings.add(
                    "error", "oob_sprite",
                    f"literal blob ref sprite.png/1_{idx}.bin outside "
                    f"staged 0..{len(assets.sprites) - 1}",
                    js_file=ref["file"], js_line=ref["line"],
                    actual={"spriteIndex": idx})
        elif asset == "costume":
            check_oob_costume_ref(findings, assets.costume_count, {
                "index": idx, "file": ref["file"], "line": ref["line"],
                "via": "blob-path"})
        elif asset == "slm":
            check_oob_slm_ref(findings, assets.slm_ids, {
                "index": idx, "file": ref["file"], "line": ref["line"]})
        elif asset == "gameui":
            if idx >= len(assets.form_blobs):
                findings.add(
                    "error", "form_tree_parity",
                    f"literal blob ref gameui.png/1_{idx}.bin outside "
                    f"staged forms 0..{len(assets.form_blobs) - 1}",
                    js_file=ref["file"], js_line=ref["line"],
                    actual={"formIndex": idx})
    # costume fetch loop bound in host/assets-prefetch.js
    prefetch = js_files_all.get("src/packs/rop6/host/assets-prefetch.js", "")
    m = re.search(r"length:\s*(\d+)[^\n]*costume\.png/1_", prefetch)
    if m and int(m.group(1)) != assets.costume_count:
        findings.add(
            "error", "oob_costume",
            f"host/assets-prefetch.js costume fetch loop length "
            f"{m.group(1)} != staged costume defs {assets.costume_count}",
            js_file="src/packs/rop6/host/assets-prefetch.js",
            js_line=line_of(prefetch, m.start()),
            expected={"costumeDefs": assets.costume_count},
            actual={"fetchLength": int(m.group(1))})
    # slm count constant in render/field.js
    field_text = js_files_all.get("src/packs/rop6/render/field.js", "")
    slm_const = _js_const_ints(field_text).get("ROP6_SLM_FIELD_COUNT")
    if slm_const is not None and slm_const != len(assets.slm_ids):
        findings.add(
            "error", "oob_slm",
            f"render/field.js ROP6_SLM_FIELD_COUNT {slm_const} != "
            f"staged slm maps {len(assets.slm_ids)}",
            js_file="src/packs/rop6/render/field.js",
            expected={"slmMaps": len(assets.slm_ids)},
            actual={"jsSlmFieldCount": slm_const})

    # --- hydration: binary-hidden leaves forced visible -----------------------
    vis_files = {p: t for p, t in js_files_all.items()
                 if "/ui/" in p or "/host/" in p or "/render/" in p}
    forced_literals = extract_setvisible_literals(vis_files)
    name_to_forms: dict[str, list] = {}
    for fid, form in forms.items():
        for c in form["flat"]:
            if c["name"]:
                name_to_forms.setdefault(c["name"], []).append((fid, c))
    forced_by_form: dict[int, list] = {}
    unknown_names: list[dict] = []
    for lit in forced_literals:
        hits = name_to_forms.get(lit["name"])
        if not hits:
            unknown_names.append(lit)
            continue
        for fid, ctl in hits:
            if ctl["effectiveHidden"]:
                forced_by_form.setdefault(fid, []).append({
                    "name": lit["name"], "file": lit["file"],
                    "line": lit["line"], "offset": ctl["offset"],
                    "kindName": ctl["kindName"],
                })
    # prefix-shown blocks (host hit-live lanes): every matching named
    # control is forced shown regardless of its authored hidden bit.
    for rule in extract_prefix_shown(vis_files):
        # The shown-set lane in host/minigames.js (rop6MgHitNamed) runs
        # only over minigame mounts (ROP6_MG_FORM); scope its prefix to
        # those forms instead of applying it pack-wide.
        scope_ids = set(mg_map.values()) if \
            rule["file"].endswith("host/minigames.js") else None
        for fid, form in forms.items():
            if scope_ids is not None and fid not in scope_ids:
                continue
            for ctl in form["flat"]:
                if not ctl["name"] or not ctl["effectiveHidden"]:
                    continue
                if not ctl["name"].startswith(rule["prefix"]):
                    continue
                if rule["kinds"] is not None and \
                        ctl["kind"] not in rule["kinds"]:
                    continue
                entry = {"name": ctl["name"], "file": rule["file"],
                         "line": rule["line"], "offset": ctl["offset"],
                         "kindName": ctl["kindName"]}
                bucket = forced_by_form.setdefault(fid, [])
                if entry not in bucket:
                    bucket.append(entry)
    for fid, entries in sorted(forced_by_form.items()):
        check_hydration_hidden(
            findings, fid, entries,
            native_shown_by_form.get(fid, set()),
            js_file=entries[0]["file"], js_line=entries[0]["line"])
    if unknown_names:
        findings.add(
            "info", "hydration_hidden_mismatch",
            f"{len(unknown_names)} setVisible literal name(s) match no "
            f"named control in any shipped form blob (runtime-generated "
            f"controls or stale names): "
            f"{sorted({u['name'] for u in unknown_names})[:20]}",
            actual={"unknownNames": unknown_names[:50]})

    errors, warnings, infos, by_cat = findings.counts()
    return {
        "format": "rop6-static-contract-v1",
        "summary": {
            "formsParsed": len(forms),
            "spriteSets": len(assets.sprites),
            "imageSets": len(assets.images),
            "costumeDefs": assets.costume_count,
            "slmMaps": len(assets.slm_ids),
            "onConstructFunctions": len(oc_rows),
            "extractedBindings": total_bindings,
            "matchedEv1": matched_ev1_total,
            "missingEv1Active": missing_ev1_total,
            "matchedEv3": matched_ev3_total,
            "missingEv3Active": missing_ev3_total,
            "wiring_ev1_missing": missing_ev1_total,
            "wiring_ev3_painter_hook": missing_ev3_total,
            "jsWiringRows": len(js_wiring_rows),
            "deadServerForms": sorted(DEAD_SERVER_FORMS),
            "activeForms": [f for f in ALL_FORMS
                            if f not in DEAD_SERVER_FORMS],
            "theaterFormIds": len(theater_ids),
            "guestFormIds": len(guest_ids),
            "form42Drift": bool(form42_drift),
            "spriteGroupDrift": bool(sg_drift),
            "spriteGroupControls": sg_controls,
            "errorCount": errors,
            "warningCount": warnings,
            "infoCount": infos,
            "byCategory": by_cat,
            "oob_sprite": by_cat.get("oob_sprite", 0),
            "oob_image": by_cat.get("oob_image", 0),
            "oob_costume": by_cat.get("oob_costume", 0),
            "oob_slm": by_cat.get("oob_slm", 0),
            "form_tree_parity": by_cat.get("form_tree_parity", 0),
        },
        "binarySchema": {
            "factoryKinds": {str(k): v for k, v in sorted(
                bin_kinds.items())},
            "factoryMaxKind": factory.get("maxKind"),
            "factoryVa": hexva(factory.get("symbolVa")),
            "spriteGroup": {
                "slotBases": sg["slotBases"],
                "tailWords": sg["tailWords"],
                "linkNameOff": sg["linkNameOff"],
                "soundNameOff": sg["soundNameOff"],
                "constructMemcpy": sg["constructMemcpy"],
                "source": sg["source"],
                "controls": sg_controls,
            },
            "containerOffsets": {str(k): v for k, v in
                                 sorted(cont_by_kind.items())},
            "drawPanelHead": head,
            "zoomLiterals": {
                "words": [hexva(w) for w in zoom_words],
                "floats": zoom["floats"],
            },
            "anchorFnVa": hexva(anchor_va) if anchor_va else None,
            "guestIdCount": len(guest_ids),
            "theaterIdCount": len(theater_ids),
        },
        "jsSchema": {
            "kinds": {str(k): v for k, v in sorted(
                js_schema["kinds"].items())},
            "containers": {str(k): v for k, v in sorted(
                js_schema["containers"].items())},
            "headerSize": js_schema["headerSize"],
            "sgSlots": js_schema["sgSlots"],
            "sgParentLinkOff": js_schema["sgParentLinkOff"],
            "sgSoundOff": js_schema["sgSoundOff"],
            "gate": js_schema["gate"],
            "spritestateCount": ss_schema["count"],
            "summarySurface": summary_schema["surface"],
            "refusedAnchorLegsFired": refused_fired_total,
            "mgFormMap": mg_map,
            "form42": registry.get(42),
        },
        "forms": forms_out,
        "wiring": {
            "scope": "native OnConstruct (+Init/Handler callees) event 1 "
                     "and event 3 binds vs structured JS rows in "
                     "ui/** + host/** (binder/style tables); dead/"
                     "server-fed forms 24,32,34,35,38,39 are info-only",
            "forms": wiring_detail,
        },
        "findings": findings.items,
    }


# ---------------------------------------------------------------------------
# --canary: synthetic in-memory fault injection through the real detectors
# ---------------------------------------------------------------------------


def run_canary(root: Path) -> int:
    sprites = {0: {"dataCount": 2}, 1: {"dataCount": 1}}
    cuts = {0: [3, 1], 1: [2]}
    images = {0: 3, 1: 1}
    costume_count = 2
    slm_ids = [10, 11]
    faults = []

    def fault(label, category, fn):
        f = Findings()
        try:
            fn(f)
        except Exception as exc:  # detector crash = not detected
            faults.append((label, category, False, f"raised {exc}"))
            return
        ok = any(x["category"] == category for x in f.items)
        faults.append((label, category, ok,
                       f"findings={[x['category'] for x in f.items]}"))

    fault("oob_sprite_set", "oob_sprite", lambda f: check_oob_sprite_ref(
        f, sprites, cuts, {"setNo": 999, "dataIdx": 0, "via": "canary"}))
    fault("oob_sprite_data", "oob_sprite", lambda f: check_oob_sprite_ref(
        f, sprites, cuts, {"setNo": 0, "dataIdx": 999, "via": "canary"}))
    fault("oob_image_set", "oob_image", lambda f: check_oob_image_ref(
        f, images, {"setNo": 999, "imgNo": 0, "via": "canary"}))
    fault("oob_image_img", "oob_image", lambda f: check_oob_image_ref(
        f, images, {"setNo": 0, "imgNo": 999, "via": "canary"}))
    fault("oob_costume", "oob_costume", lambda f: check_oob_costume_ref(
        f, costume_count, {"index": 999, "via": "canary"}))
    fault("oob_slm_id", "oob_slm", lambda f: check_oob_slm_ref(
        f, slm_ids, {"id": 999}))
    fault("oob_slm_index", "oob_slm", lambda f: check_oob_slm_ref(
        f, slm_ids, {"index": 999}))

    def sg_fault(f):
        check_spritegroup_schema(
            f, js_slots=3,
            binary_slots=[0x14, 0x18, 0x1C, 0x20, 0x24],
            binary_tail_words=7, affected=1,
            js_file="canary/forms.js")
    fault("spritegroup_truncation", "form_tree_parity", sg_fault)

    def kind_fault(f):
        check_kind_map(f, {3: "Sprite"},
                       {3: "Sprite", 4: "SpriteGroup"},
                       js_file="canary/forms.js")
    fault("kind_map_missing_spritegroup", "form_tree_parity", kind_fault)

    def f42_fault(f):
        check_form42_drift(
            f, {"base": None, "verdict": "never"},
            "cBaseFormMiniGame_PasswordDecode", 0x9F3048,
            {"passDecode": 42})
    fault("form42_registry_drift", "form_tree_parity", f42_fault)

    def ev1_fault(f):
        check_wiring_missing(
            f, [{"member": 0xA4, "name": "_pnlCanary", "regIndex": 0,
                 "eventKind": 1, "handlerVa": None,
                 "sourceSymbol": "Canary::OnConstruct", "formId": 1}],
            [], 1, False)
    fault("wiring_ev1_missing", "wiring_ev1_missing", ev1_fault)

    def ev3_fault(f):
        check_wiring_missing(
            f, [{"member": 0xA4, "name": "_pnlCanary", "regIndex": 0,
                 "eventKind": 3, "handlerVa": None,
                 "sourceSymbol": "Canary::OnConstruct", "formId": 1}],
            [], 1, False)
    fault("wiring_ev3_painter_hook", "wiring_ev3_painter_hook", ev3_fault)

    def hyd_fault(f):
        check_hydration_hidden(
            f, 1, [{"name": "_sgCanaryHidden", "file": "canary.js",
                    "line": 1}], set())
    fault("hydration_hidden", "hydration_hidden_mismatch", hyd_fault)

    detected = sum(1 for _l, _c, ok, _d in faults if ok)
    for label, category, ok, detail in faults:
        print(f"canary: fault={label} category={category} "
              f"detected={'yes' if ok else 'NO'} {detail}")
    pct = (100.0 * detected / len(faults)) if faults else 0.0
    print(f"canary: {detected}/{len(faults)} injected faults detected "
          f"({pct:.1f}%)")
    return 0 if faults and detected == len(faults) else 1


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def print_summary(report: dict, out_path) -> None:
    s = report["summary"]
    print("rop6-static-contract-v1")
    print("formsParsed=%d spriteSets=%d imageSets=%d costumeDefs=%d "
          "slmMaps=%d onConstructFunctions=%d extractedBindings=%d" % (
              s["formsParsed"], s["spriteSets"], s["imageSets"],
              s["costumeDefs"], s["slmMaps"],
              s["onConstructFunctions"], s["extractedBindings"]))
    print("errors=%d warnings=%d infos=%d byCategory=%s" % (
        s["errorCount"], s["warningCount"], s["infoCount"],
        json.dumps(s["byCategory"], sort_keys=True)))
    print("form_tree_parity=%d wiring_ev1_missing=%d "
          "wiring_ev3_painter_hook=%d hydration_hidden_mismatch=%d "
          "oob_sprite=%d oob_image=%d oob_costume=%d oob_slm=%d" % (
              s["form_tree_parity"], s["byCategory"].get(
                  "wiring_ev1_missing", 0),
              s["byCategory"].get("wiring_ev3_painter_hook", 0),
              s["byCategory"].get("hydration_hidden_mismatch", 0),
              s["oob_sprite"], s["oob_image"], s["oob_costume"],
              s["oob_slm"]))
    print("wiring: matchedEv1=%d missingEv1Active=%d matchedEv3=%d "
          "missingEv3Active=%d jsWiringRows=%d" % (
              s["matchedEv1"], s["missingEv1Active"], s["matchedEv3"],
              s["missingEv3Active"], s["jsWiringRows"]))
    sg = report["binarySchema"]["spriteGroup"]
    print("spriteGroup: jsFormsSlots=%s binaryTailWords=%s "
          "binarySlotBases=%s spritestateSlots=%s controls=%d drift=%s" % (
              report["jsSchema"]["sgSlots"], sg["tailWords"],
              sg["slotBases"], report["jsSchema"]["spritestateCount"],
              sg["controls"], s["spriteGroupDrift"]))
    print("form42Drift=%s theaterIds=%d guestIds=%d deadServerForms=%s" % (
        s["form42Drift"], s["theaterFormIds"], s["guestFormIds"],
        s["deadServerForms"]))
    shown = 0
    for f in report["findings"]:
        if f["severity"] == "info":
            continue
        loc = f["jsFile"] or ""
        if f["jsLine"]:
            loc = "%s:%s" % (loc, f["jsLine"])
        print("[%s|%s] form=%s %s %s" % (
            f["severity"], f["category"], f["formId"], loc, f["message"]))
        shown += 1
        if shown >= 40:
            print("... (%d more non-info findings suppressed; see JSON)" % (
                sum(1 for x in report["findings"]
                    if x["severity"] != "info") - shown))
            break
    if out_path is not None:
        print("report written to %s" % out_path)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="RoP6 static binary contract extractor / verifier")
    parser.add_argument(
        "--out", nargs="?", const=".analysis/rop6/parity/"
        "static-contract-report.json",
        default=None, metavar="PATH",
        help="write UTF-8 indented JSON report (default path when flag "
             "given without a value)")
    parser.add_argument("--json", action="store_true",
                        help="print full JSON report to stdout")
    parser.add_argument("--check", action="store_true",
                        help="exit 1 iff summary.errorCount > 0")
    parser.add_argument("--canary", action="store_true",
                        help="inject synthetic faults in-memory; exit 0 "
                             "iff 100%% detected")
    args = parser.parse_args(argv)

    if args.canary:
        return run_canary(_ROOT)

    report = build_report(_ROOT)
    out_path = None
    if args.out:
        out_path = Path(args.out)
        if not out_path.is_absolute():
            out_path = Path.cwd() / out_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        with out_path.open("w", encoding="utf-8") as fh:
            fh.write(text)

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print_summary(report, out_path)

    if args.check and report["summary"]["errorCount"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())





