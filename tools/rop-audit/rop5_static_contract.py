#!/usr/bin/env python3
"""RoP5 (Pack 5, "Gray City" / 회색도시 1) static binary contract extractor.

Deterministic ground-truth verifier: parses shipped `ftt\\0` containers (or
their staged decoded blobs), the ARM32 ELF + symbol table, and
`OnConstruct` Thumb-2 wiring directly from the binaries, then mechanically
cross-checks the web port in `src/packs/rop5/`.

Ground truth sources (read-only):
  - `.cache/apk-kb/rop5/binaries/libmyst.original.arm32` (fallback
    `.analysis/rop5/native/assets/guest/libmyst.original.arm32`)
  - `reference/kb/rop5/symbols.json` guest symbols
  - `public/assets5/containers/{gameui,sprite}.png` `ftt\\0` containers,
    or `public/assets5/blobs/{gameui,sprite}.png/*.bin` staged blobs
  - `public/assets5/image-index.json`

The gameui form parser mirrors `src/packs/rop5/ui/forms.js`
(`parseRoP5Form`) byte-for-byte: same leaf/container record sizes, same
`u16` child tables, same pre-order registration order filtered by
id-word bit0. Anchored rects replicate `fnUiAdjustAreaByAnchor`
(`src/packs/rop5/core/coords.js`) on the 960x640 design surface.

`OnConstruct` extraction disassembles each Thumb-2 function with Capstone
and tracks the straight-line register patterns the engine uses:
`ldr r0,[this,#0x84+4*reg]` (registered-element array), `movs r1,#event`,
PC-relative GOT literal loads (base `add rG,pc` + `ldr r2,[rG,r2]`, or
`ldr+add+ldr` thunk dereferences), and `blx` through vtable slot `0x90`
(`SetEventHandler`) / `0x58` (`Show`), plus direct `bl` to the
`SetEventHandler`/`Show` symbols. Thunk -> vtable slot -> driver-vtable
target resolves the handler symbol where a driver vtable is known.

Findings are grouped in the five contract categories:
`oob_sprite`, `oob_image`, `hydration_hidden_mismatch`,
`wiring_mismatch`, `form_tree_parity`.

JS wiring reconciliation (event 1/3) unions the structured handler
tables in `ui/wiring.js` (Forms 44/53/54), `ui/screens.js`
(`wiringRow(...)` tables), `ui/hud.js` (Form 1 touch/handler controls),
`ui/inquiry.js` (Forms 31/34/22), the other `ui/*WIRING` tables
(gameover Form 59, item/info popups Forms 28/29), and interactive
minigame key tables (`core/minigames/*_KEYS`, Form 40 keypad; the other
minigame modules and `render/form-paint.js` carry no reg wiring tables).
Native distinct `(regIndex, eventKind in {1,3})` bindings from the merged
base+driver `OnConstruct` extraction are matched against that union;
active forms (not dead/data-only/server-fed) with missing bindings are
`warning` findings listing every unwired `reg:event` (never `error`, so
`--check` stays green while Step 2 can inspect
`summary.wiredForms` / `matchedBindings` / `unwiredActiveBindings` and
the top-level `wiring` section), dead/data-only/server-fed forms stay
separate `info` findings, and forms with no native event bindings are
structural (no finding).

CLI:
  --out [path]  write indented UTF-8 JSON report (default path when the
                flag is given without a value:
                `.analysis/rop5/parity/static-contract-report.json`)
  --json        print the full JSON report to stdout
  --check       exit 1 iff summary.errorCount > 0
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

DESIGN_W = 960
DESIGN_H = 640
REG_ARRAY_BASE = 0x84  # registered-element array offset in form object
SLOT_SET_EVENT_HANDLER = 0x90
SLOT_SHOW = 0x58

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


def s32(v: int) -> int:
    v &= 0xFFFFFFFF
    return v - 0x100000000 if v >= 0x80000000 else v


def align4(n: int) -> int:
    return (n + 3) & ~3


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


# ---------------------------------------------------------------------------
# findings collector
# ---------------------------------------------------------------------------

CATEGORIES = (
    "oob_sprite",
    "oob_image",
    "hydration_hidden_mismatch",
    "wiring_mismatch",
    "form_tree_parity",
)


class Findings:
    def __init__(self) -> None:
        self.items: list[dict] = []
        self._seen: set[tuple] = set()

    def add(self, severity, category, message, *, form_id=None, native_symbol=None,
            native_va=None, js_file=None, js_line=None, expected=None, actual=None):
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
        errors = warnings = 0
        for f in self.items:
            by_cat[f["category"]] = by_cat.get(f["category"], 0) + 1
            if f["severity"] == "error":
                errors += 1
            elif f["severity"] == "warning":
                warnings += 1
        return errors, warnings, by_cat


# ---------------------------------------------------------------------------
# `ftt\0` container decoding (A-ftt.md): dir/file chunks, LZMA1 raw 0/0/0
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


def _parse_ftt_chunk(data: bytes, at: int, end: int, depth: int):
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
            children.append(_parse_ftt_chunk(data, base + off, end, depth + 1))
        return ("dir", children)
    if typ == 1:
        return ("file", _ftt_file_bytes(data, at))
    raise ValueError(f"ftt chunk @{at}: bad tag type {typ}")


def parse_ftt_container(data: bytes):
    """Root dir children of a `ftt\\0` container (12-byte header skipped)."""
    if len(data) < 16:
        raise ValueError("ftt container too short")
    kind, children = _parse_ftt_chunk(data, 12, len(data), 0)
    if kind != "dir":
        raise ValueError("ftt root is not a dir chunk")
    return children


# ---------------------------------------------------------------------------
# gameui form tree parser (mirrors src/packs/rop5/ui/forms.js)
# ---------------------------------------------------------------------------

CONTROL_KINDS = {
    0: "Image", 1: "LabelNum", 2: "LabelStr", 3: "Sprite", 4: "Button",
    5: "ImageList", 6: "EditBox", 7: "Custom", 8: "Panel",
    9: "SplitContainer", 11: "DERect", 12: "DEImage", 14: "DrawPanel",
    15: "DockLabelNum", 16: "DockLabelStr", 17: "SplitCell",
}
LEAF_SIZE = {0: 0x18, 1: 0x20, 2: 0x1C, 3: 0x18, 4: 0x20, 5: 0x18,
             6: 0x14, 7: 0x14, 11: 0x20, 12: 0x20, 15: 0x24, 16: 0x20}
CONTAINER_HEADER = {8: 0x1C, 9: 0x1C, 14: 0x1C, 17: 0x14}
FORM_HEADER_SIZE = 0x18
ID_REGISTER = 0x00000001
ID_HIDDEN = 0x00008000


class FormParseError(ValueError):
    pass


def _need(buf: bytes, at: int, size: int, what: str):
    if at + size > len(buf):
        raise FormParseError(f"{what} [{at},{at + size}) past {len(buf)}")


def _decode_tail(kind: int, b: bytes, at: int) -> dict:
    if kind in (0, 12):
        _need(b, at, 0x18 if kind == 0 else 0x20, f"kind{kind} tail")
        return {
            "imageSetId": b[at + 0x10],
            "imageIndex": s16le(b, at + 0x12),
        }
    if kind == 3:
        _need(b, at, 0x18, "sprite tail")
        return {
            "spriteSetId": s16le(b, at + 0x10),
            "spriteIndex": s16le(b, at + 0x12),
        }
    if kind == 4:
        _need(b, at, 0x20, "button tail")
        return {
            "buttonMode": b[at + 0x1A],
            "buttonSpriteSetId": s16le(b, at + 0x14),
            "buttonSpriteIndex": s16le(b, at + 0x16),
        }
    if kind == 5:
        _need(b, at, 0x18, "imagelist tail")
        return {"imageSetId": u16le(b, at + 0x14)}
    if kind in (1, 15):
        _need(b, at, 0x20 if kind == 1 else 0x24, "labelnum tail")
        return {"labelNumValue": u32le(b, at + 0x14)}
    if kind == 16:
        _need(b, at, 0x20, "docklabelstr tail")
        return {"textColor565": u16le(b, at + 0x18)}
    return {}


def parse_form_blob(b: bytes, form_index: int) -> dict:
    """Byte-compatible reimplementation of `parseRoP5Form` (forms.js)."""
    form_id = form_index + 1
    if len(b) < FORM_HEADER_SIZE:
        raise FormParseError(f"form {form_id}: {len(b)} < {FORM_HEADER_SIZE}")
    count = b[0x10]
    if FORM_HEADER_SIZE + count * 2 > len(b):
        raise FormParseError(f"form {form_id}: child table past EOF")
    header = {
        "idWord": u32le(b, 0), "id16": u16le(b, 4),
        "x": s16le(b, 8), "y": s16le(b, 10),
        "w": u16le(b, 12), "h": u16le(b, 14), "count": count,
    }
    flat: list[dict] = []

    def parse_control(at: int, depth: int, chain: set, ancestor_hidden: bool) -> dict:
        _need(b, at, 16, f"form {form_id} @{at} base")
        kind = b[at + 6]
        kind_name = CONTROL_KINDS.get(kind)
        if kind_name is None:
            raise FormParseError(f"form {form_id} @{at}: unknown control kind {kind}")
        if at in chain:
            raise FormParseError(f"form {form_id} @{at}: containment cycle")
        chain.add(at)
        id_word = u32le(b, at)
        own_hidden = bool(id_word & ID_HIDDEN)
        ctl = {
            "offset": at, "kind": kind, "kindName": kind_name,
            "idWord": id_word, "id16": u16le(b, at + 4),
            "flags8": b[at + 7],
            "x": s16le(b, at + 8), "y": s16le(b, at + 10),
            "w": u16le(b, at + 12), "h": u16le(b, at + 14),
            "depth": depth, "children": [], "tail": {},
            "ownHidden": own_hidden,
            "effectiveHidden": bool(ancestor_hidden or own_hidden),
            "ancestorHidden": bool(ancestor_hidden),
            "regIndex": None,
            "spriteSetId": None, "spriteIndex": None,
            "imageSetId": None, "imageIndex": None,
            "anchor": None, "margin1": 0, "margin2": 0,
            "repeatMode": (id_word >> 24) & 3,
            "rect": None,
        }
        flat.append(ctl)
        eff_hidden = ctl["effectiveHidden"]
        hdr = CONTAINER_HEADER.get(kind)
        if hdr is not None:
            _need(b, at, hdr, f"form {form_id} @{at} {kind_name} header")
            child_count = b[at + 0x10]
            ctl["tail"] = {"count": child_count}
            if kind in (8, 14, 9):
                # UNKNOWN_HEAD_S8 is the anchor byte for kinds 8/14 (coords.js);
                # keep it for every 0x1c container for layout parity.
                ctl["anchor"] = b[at + 0x11]
            if hdr >= 0x18:
                ctl["margin1"] = s16le(b, at + 0x14)
                ctl["margin2"] = s16le(b, at + 0x16)
            table_at = at + hdr
            _need(b, table_at, child_count * 2, f"form {form_id} @{at} child table")
            for i in range(child_count):
                child_at = u16le(b, table_at + i * 2)
                ctl["children"].append(
                    parse_control(child_at, depth + 1, chain, eff_hidden))
            chain.discard(at)
            return ctl
        size = LEAF_SIZE.get(kind)
        if size is None:
            raise FormParseError(f"form {form_id} @{at}: no leaf size for kind {kind}")
        _need(b, at, size, f"form {form_id} @{at} {kind_name} tail")
        tail = _decode_tail(kind, b, at)
        ctl["tail"] = tail
        if "spriteSetId" in tail:
            ctl["spriteSetId"] = tail["spriteSetId"]
            ctl["spriteIndex"] = tail["spriteIndex"]
        if kind == 4 and tail.get("buttonMode") == 2:
            ctl["spriteSetId"] = tail.get("buttonSpriteSetId")
            ctl["spriteIndex"] = tail.get("buttonSpriteIndex")
        if "imageSetId" in tail:
            ctl["imageSetId"] = tail["imageSetId"]
            ctl["imageIndex"] = tail.get("imageIndex")
        chain.discard(at)
        return ctl

    chain: set[int] = set()
    children = []
    for i in range(count):
        at = u16le(b, FORM_HEADER_SIZE + i * 2)
        children.append(parse_control(at, 0, chain, False))

    reg_order: list[dict] = []

    def visit(c):
        if c["idWord"] & ID_REGISTER:
            reg_order.append(c)
        for ch in c["children"]:
            visit(ch)

    for ch in children:
        visit(ch)
    for idx, c in enumerate(reg_order):
        c["regIndex"] = idx
    _apply_anchored_layout(children, DESIGN_W, DESIGN_H)
    return {
        "formIndex": form_index, "formId": form_id, "header": header,
        "children": children, "regOrder": reg_order, "flat": flat,
        "blobSize": len(b),
    }


def _trunc_half(v: int) -> int:
    return v // 2 if v >= 0 else -((-v) // 2)


def _trunc_quarter(v: int) -> int:
    return v // 4 if v >= 0 else -((-v) // 4)


def _anchor_axis(parent: int, pos: int, size: int, start: int, end: int, m: int):
    p, s = pos, size
    if start == 0:
        if end == 1:
            s = parent - m - pos
        elif end == 2:
            s = _trunc_half(parent) - m - pos
    elif start == 1:
        p = pos + _trunc_half(parent)
        if end == 2:
            s = _trunc_quarter(parent) - m - pos
        elif end == 3:
            p = _trunc_half(parent + 1 - size)
        elif end == 1:
            s = _trunc_half(parent) - m - pos
    elif start == 2:
        if end == 1:
            p = m
            s = parent - pos - m
        elif end == 0:
            p = parent - (m + size + pos)
        elif end == 2:
            p = m + _trunc_half(parent)
            s = _trunc_half(parent) - pos - m
    else:
        if end == 1:
            p = m
            s = _trunc_half(parent) - pos - m
        elif end == 0:
            p = _trunc_half(parent) - (m + size + pos)
        elif end == 2:
            p = m + _trunc_quarter(parent)
            s = _trunc_quarter(parent) - pos - m
    return p, s


def _apply_anchored_layout(children, surf_w: int, surf_h: int):
    """960x640 rest layout: kinds 8/14 re-anchor (coords.js parity)."""

    def walk(c, ox, oy, pw, ph):
        x, y, w, h = c["x"], c["y"], c["w"], c["h"]
        if c["kind"] in (8, 14):
            a = (c["anchor"] or 0) & 0xFF
            x, w = _anchor_axis(pw, x, w, a >> 6, (a >> 4) & 3, c["margin1"])
            y, h = _anchor_axis(ph, y, h, (a >> 2) & 3, a & 3, c["margin2"])
        c["rect"] = {"x": ox + x, "y": oy + y, "w": w, "h": h}
        for ch in c["children"]:
            walk(ch, c["rect"]["x"], c["rect"]["y"], w, h)

    for c in children:
        walk(c, 0, 0, surf_w, surf_h)


# ---------------------------------------------------------------------------
# JS text utilities (comment stripping keeps strings + line numbers)
# ---------------------------------------------------------------------------


def strip_js_comments(text: str) -> str:
    out = []
    i = 0
    n = len(text)
    state = None  # None | "'" | '"' | '`' | 'line' | 'block'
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
        # code state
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
    """End index (exclusive) of the bracketed region starting at `start`."""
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
    """Split on top-level commas, respecting brackets and strings."""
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


def parse_js_string(tok: str):
    tok = tok.strip()
    if len(tok) >= 2 and tok[0] in ("'", '"') and tok[-1] == tok[0]:
        return tok[1:-1]
    return None


def quoted_strings(s: str):
    return re.findall(r"'([^'\\]*)'|\"([^\"\\]*)\"", s)


# ---------------------------------------------------------------------------
# ELF image + symbols
# ---------------------------------------------------------------------------


class ElfImage:
    def __init__(self, path: Path):
        self.sections: list[tuple[int, bytes]] = []
        self.ok = False
        if ELFFile is None or not path.is_file():
            return
        with path.open("rb") as fh:
            elf = ELFFile(fh)
            for sec in elf.iter_sections():
                addr = sec.header.sh_addr
                if not addr:
                    continue
                if sec.header.sh_type == "SHT_NOBITS":
                    self.sections.append((addr, b"\x00" * sec.header.sh_size))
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


def demangle_segments(name: str):
    """Length-prefixed segments of an Itanium `_ZN...E` name."""
    if not name.startswith("_ZN"):
        return []
    segs = []
    i = 3
    while i < len(name):
        ch = name[i]
        if ch == "E":
            break
        if ch == "I":  # template args begin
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


# ---------------------------------------------------------------------------
# OnConstruct static extraction (Capstone, Thumb-2)
# ---------------------------------------------------------------------------

_RE_REG = r"(?:r\d+|pc|lr|sp)"
_RE_MOV = re.compile(r"^(" + _RE_REG + r")\s*,\s*(.+)$")
_RE_LDR_MEM = re.compile(
    r"^(" + _RE_REG + r")\s*,\s*\[\s*(" + _RE_REG + r")"
    r"(?:\s*,\s*(#[-\w]+|" + _RE_REG + r"))?\s*\]$")
_RE_IMM = re.compile(r"^-?(?:0x[0-9a-fA-F]+|\d+)$")


def _parse_imm(tok: str):
    tok = tok.strip()
    if tok.startswith("#"):
        tok = tok[1:]
    try:
        return int(tok, 0)
    except ValueError:
        return None


def _reg_index_of_field(field_off):
    if isinstance(field_off, int) and field_off >= REG_ARRAY_BASE \
            and (field_off - REG_ARRAY_BASE) % 4 == 0:
        return (field_off - REG_ARRAY_BASE) // 4
    return None


class OnConstructExtractor:
    def __init__(self, elf: ElfImage, symbols: list):
        self.elf = elf
        self.by_va: dict[int, str] = {}
        self.vtables: dict[str, int] = {}
        self.set_handler_vas: set[int] = set()
        self.show_vas: set[int] = set()
        self.show_childs_vas: set[int] = set()
        self.oc_rows: list[tuple] = []
        for row in symbols:
            try:
                va, size, name = int(row[0]), int(row[1]), str(row[2])
            except Exception:
                continue
            self.by_va.setdefault(va & ~1, name)
            segs = demangle_segments(name)
            if len(segs) >= 2 and segs[1] == "OnConstruct":
                self.oc_rows.append((va, size, name, segs[0]))
            if name.startswith("_ZTV") and len(name) > 4:
                # _ZTV<len><Class> with nothing after the class segment
                m = re.fullmatch(r"_ZTV(\d+)(.+)", name)
                if m and int(m.group(1)) == len(m.group(2)):
                    self.vtables[m.group(2)] = va
            if "SetEventHandler" in name and "cflUi" in name:
                self.set_handler_vas.add(va & ~1)
            if name in ("_ZN12cflUiElement4ShowEj", "_ZN9cflUiForm4ShowEj"):
                self.show_vas.add(va & ~1)
            if name == "_ZN14cflUiContainer10ShowChildsEj":
                self.show_childs_vas.add(va & ~1)
        self._thunk_slot_cache: dict[int, object] = {}
        self.md = None
        if Cs is not None:
            self.md = Cs(CS_ARCH_ARM, CS_MODE_THUMB)
            self.md.detail = False

    # -- thunk -> vtable slot -------------------------------------------
    def thunk_slot(self, thunk_va):
        if thunk_va is None:
            return None
        key = thunk_va & ~1
        if key in self._thunk_slot_cache:
            return self._thunk_slot_cache[key]
        slot = None
        if self.md is not None:
            # Strict engine thunk shape only (optional push/pop frame):
            #   [push] ldr rD,[r0] ; ldr.w rD,[rD,#slot] ; blx rD [; pop]
            # Anything else is a direct handler pointer, not a vtable thunk.
            code = self.elf.read(key, 16)
            insns = list(self.md.disasm(code, key))
            for i in range(max(0, len(insns) - 2)):
                if insns[i].mnemonic.split(".")[0] != "ldr":
                    continue
                m0 = _RE_LDR_MEM.match(insns[i].op_str.strip())
                if not (m0 and m0.group(2) == "r0"):
                    continue
                if insns[i + 1].mnemonic.split(".")[0] != "ldr":
                    continue
                m1 = _RE_LDR_MEM.match(insns[i + 1].op_str.strip())
                if not (m1 and m1.group(1) == m1.group(2)
                        and m1.group(3) is not None
                        and m1.group(3).startswith("#")):
                    continue
                if insns[i + 2].mnemonic.split(".")[0] in ("blx", "b"):
                    slot = _parse_imm(m1.group(3) or "")
                    break
        self._thunk_slot_cache[key] = slot
        return slot

    def resolve_handler(self, thunk_va, driver_classes):
        """thunk VA -> (slot, target VA, handler symbol) via driver vtable."""
        slot = self.thunk_slot(thunk_va)
        if slot is None or not isinstance(thunk_va, int):
            # Direct handler pointer: name it by the symbol at the target.
            sym = self.by_va.get(thunk_va & ~1) \
                if isinstance(thunk_va, int) else None
            return None, thunk_va, sym
        for cls in driver_classes:
            vtv = self.vtables.get(cls)
            if vtv is None:
                continue
            target = self.elf.u32((vtv + 8 + slot) & 0xFFFFFFFF)
            if target:
                sym = self.by_va.get(target & ~1)
                return slot, target, sym
        return slot, None, self.by_va.get(thunk_va & ~1)

    # -- one OnConstruct function ---------------------------------------
    def extract_function(self, va: int, size: int, name: str):
        bindings: list[dict] = []
        visibility: list[dict] = []
        calls: list[int] = []
        if self.md is None or size < 4 or not self.elf.ok:
            return bindings, visibility, calls
        base = va & ~1
        code = self.elf.read(base, size)
        if len(code) < 4:
            return bindings, visibility, calls
        # reg -> descriptor tuple: ('const',v) ('lit',v) ('this',)
        # ('elem',field) ('gotbase',va) ('thunk',va) ('vptr',) ('slot',n)
        # r0 is the `this` argument on entry (AAPCS first arg).
        regs: dict[str, tuple] = {"r0": ("this",)}

        def get(reg):
            return regs.get(reg, ("unknown",))

        def set_reg(reg, desc):
            regs[reg] = desc

        def handle_call(target_va, slot, addr):
            if isinstance(target_va, int):
                calls.append(target_va & ~1)
            r0, r1, r2 = get("r0"), get("r1"), get("r2")
            field = r0[1] if r0 and r0[0] == "elem" else None
            reg_idx = _reg_index_of_field(field)
            event = r1[1] if r1 and r1[0] == "const" else None
            thunk = None
            if r2 and r2[0] in ("thunk", "const", "lit"):
                thunk = r2[1] & 0xFFFFFFFF if isinstance(r2[1], int) else None
            is_set_handler = (slot == SLOT_SET_EVENT_HANDLER) or \
                (isinstance(target_va, int) and (target_va & ~1) in self.set_handler_vas)
            is_show = (slot == SLOT_SHOW) or \
                (isinstance(target_va, int) and (target_va & ~1) in self.show_vas)
            if is_set_handler:
                bindings.append({
                    "regIndex": reg_idx, "fieldOffset": field,
                    "eventKind": event, "thunkVa": thunk,
                    "callVa": addr, "sourceSymbol": name, "sourceVa": base,
                })
            elif is_show:
                visibility.append({
                    "kind": "show", "regIndex": reg_idx, "fieldOffset": field,
                    "visible": event, "slot": slot, "callVa": addr,
                    "sourceSymbol": name, "sourceVa": base,
                })
            elif isinstance(target_va, int) and \
                    (target_va & ~1) in self.show_childs_vas:
                visibility.append({
                    "kind": "showChilds", "regIndex": reg_idx,
                    "fieldOffset": field, "visible": event,
                    "slot": slot, "callVa": addr,
                    "sourceSymbol": name, "sourceVa": base,
                })
            # caller-saved registers are clobbered by any call
            for r in ("r0", "r1", "r2", "r3", "r12", "lr"):
                regs.pop(r, None)

        for ins in self.md.disasm(code, base):
            addr = ins.address
            mn_raw = ins.mnemonic
            mn = mn_raw.split(".")[0]
            ops = ins.op_str.strip()
            if mn == "pop" and "pc" in ops:
                break
            if mn == "bx" and ops == "lr":
                break
            if mn == "bl":
                tgt = _parse_imm(ops) if ops.startswith("#") else None
                handle_call(tgt, None, addr)
                continue
            if mn == "blx":
                if ops.startswith("#"):
                    handle_call(_parse_imm(ops), None, addr)
                else:
                    d = get(ops)
                    slot = d[1] if d and d[0] == "slot" else None
                    tgt = d[1] if d and d[0] in ("thunk", "const") else None
                    handle_call(tgt, slot, addr)
                continue
            if mn in ("mov", "movs", "mvn"):
                m = _RE_MOV.match(ops)
                if m:
                    dst, src = m.group(1), m.group(2).strip()
                    if src.startswith("#") and mn != "mvn":
                        v = _parse_imm(src)
                        set_reg(dst, ("const", v) if v is not None else ("unknown",))
                    elif re.fullmatch(_RE_REG, src):
                        set_reg(dst, get(src))
                    else:
                        set_reg(dst, ("unknown",))
                    if dst == "pc":
                        break
                continue
            if mn == "ldr":
                m = _RE_LDR_MEM.match(ops)
                if not m:
                    continue
                dst, rn, third = m.group(1), m.group(2), m.group(3)
                if rn == "pc" and third is not None and third.startswith("#"):
                    disp = _parse_imm(third) or 0
                    lit_va = (((addr + 4) & ~3) + disp) & 0xFFFFFFFF
                    val = self.elf.u32(lit_va)
                    set_reg(dst, ("lit", val) if val is not None else ("unknown",))
                    continue
                imm = _parse_imm(third) if (third and third.startswith("#")) else None
                rm = third if (third and not third.startswith("#")) else None
                rn_desc = get(rn)
                if rn_desc and rn_desc[0] == "this" and rm is None:
                    set_reg(dst, ("elem", imm or 0))
                elif rn_desc and rn_desc[0] == "thisPlus" and rm is None:
                    set_reg(dst, ("elem", rn_desc[1] + (imm or 0)))
                elif rn_desc and rn_desc[0] == "gotbase" and rm is not None:
                    off_desc = get(rm)
                    if off_desc and off_desc[0] in ("const", "lit") \
                            and isinstance(off_desc[1], int):
                        slot_va = (rn_desc[1] + s32(off_desc[1])) & 0xFFFFFFFF
                        val = self.elf.u32(slot_va)
                        set_reg(dst, ("thunk", val) if val is not None else ("unknown",))
                    else:
                        set_reg(dst, ("unknown",))
                elif rn_desc and rn_desc[0] == "gotbase" and rm is None:
                    slot_va = (rn_desc[1] + (imm or 0)) & 0xFFFFFFFF
                    val = self.elf.u32(slot_va)
                    # GOT entries reached this way hold thunk addresses;
                    # anything else stays an opaque pointer.
                    if val is not None and 0x100000 <= (val & ~1) < 0x2549A0:
                        set_reg(dst, ("thunk", val))
                    else:
                        set_reg(dst, ("ptr", slot_va))
                elif rn_desc and rn_desc[0] in ("elem", "vptr", "thisPlus") \
                        and rm is None:
                    if (imm or 0) == 0:
                        set_reg(dst, ("vptr",))
                    else:
                        set_reg(dst, ("slot", imm))
                else:
                    set_reg(dst, ("unknown",))
                continue
            if mn in ("add", "adds"):
                parts = [p.strip() for p in ops.split(",")]
                if len(parts) == 2 and parts[1] == "pc" \
                        and re.fullmatch(_RE_REG, parts[0]):
                    dst = parts[0]
                    cur = get(dst)
                    if cur and cur[0] in ("const", "lit") and isinstance(cur[1], int):
                        got = ((addr + 4) + s32(cur[1])) & 0xFFFFFFFF
                        set_reg(dst, ("gotbase", got))
                    else:
                        set_reg(dst, ("unknown",))
                    continue
                if len(parts) == 3 and parts[1] == "pc" and parts[2].startswith("#"):
                    dst = parts[0]
                    imm = _parse_imm(parts[2]) or 0
                    set_reg(dst, ("gotbase", ((addr + 4) + imm) & 0xFFFFFFFF))
                    continue
                if len(parts) == 3 and parts[2].startswith("#") \
                        and re.fullmatch(_RE_REG, parts[0]):
                    dst, rn = parts[0], parts[1]
                    imm = _parse_imm(parts[2]) or 0
                    rn_desc = get(rn)
                    if rn_desc and rn_desc[0] == "this":
                        set_reg(dst, ("thisPlus", imm))
                    elif rn_desc and rn_desc[0] in ("const", "lit") \
                            and isinstance(rn_desc[1], int):
                        set_reg(dst, ("const", rn_desc[1] + imm))
                    else:
                        set_reg(dst, ("unknown",))
                    continue
                if parts and re.fullmatch(_RE_REG, parts[0]):
                    set_reg(parts[0], ("unknown",))
                continue
            if mn in ("sub", "subs", "mul", "and", "ands", "orr", "eor",
                      "lsl", "lsls", "lsr", "asr", "neg", "negs", "bic",
                      "sxtb", "sxth", "uxtb", "uxth", "rev", "clz"):
                m = _RE_MOV.match(ops)
                if m and re.fullmatch(_RE_REG, m.group(1)):
                    set_reg(m.group(1), ("unknown",))
                continue
            if mn in ("push", "stm", "str", "strb", "strh", "cmp", "cmn",
                      "tst", "b", "beq", "bne", "bhi", "blo", "bge", "blt",
                      "bgt", "ble", "bcc", "bcs", "cbz", "cbnz", "nop",
                      "ldm", "vpush", "vpop", "setend", "cps"):
                continue
            # anything else writing its first register operand: unknown
            m = _RE_MOV.match(ops)
            if m and re.fullmatch(_RE_REG, m.group(1)):
                set_reg(m.group(1), ("unknown",))
        return bindings, visibility, calls

    def extract_all(self):
        results = {}
        for va, size, name, _cls in self.oc_rows:
            results[name] = self.extract_function(va, size, name)
        return results


# ---------------------------------------------------------------------------
# sprite sets / image sets / gameui blob loading
# ---------------------------------------------------------------------------


def _sprite_header(blob: bytes, set_no: int) -> dict:
    if len(blob) < 28:
        raise ValueError(f"sprite set {set_no}: {len(blob)} < 28-byte header")
    return {
        "setNo": u32le(blob, 0),
        "imageSetNo": u32le(blob, 4),
        "frameCount": u16le(blob, 0x12),
        "dataCount": u16le(blob, 0x14),
        "areaCount": u16le(blob, 0x16),
        "linkCount": u32le(blob, 0x18),
    }


def _sprite_cut_counts(blob: bytes, header: dict) -> list[int]:
    """Walk links/frames/datas (sprite.js layout) -> cuts per data record."""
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
    return counts


class SpriteIndex:
    def __init__(self, root: Path, findings: Findings):
        self.sets: dict[int, dict] = {}
        self._blob_paths: dict[int, Path] = {}
        self._blob_bytes: dict[int, bytes] = {}
        self._cut_cache: dict[int, list[int]] = {}
        blob_dir = root / "public" / "assets5" / "blobs" / "sprite.png"
        staged = []
        if blob_dir.is_dir():
            for p in sorted(blob_dir.glob("1_*.bin")):
                m = re.fullmatch(r"1_(\d+)\.bin", p.name)
                if m:
                    staged.append((int(m.group(1)), p))
        if staged:
            for set_no, p in staged:
                try:
                    with p.open("rb") as fh:
                        head = fh.read(28)
                    hdr = _sprite_header(head, set_no)
                except Exception as exc:
                    findings.add("error", "oob_sprite",
                                 f"sprite set {set_no}: unreadable header: {exc}",
                                 actual={"setNo": set_no})
                    continue
                hdr["blobPath"] = p.relative_to(root).as_posix()
                self.sets[set_no] = hdr
                self._blob_paths[set_no] = p
            return
        container = root / "public" / "assets5" / "containers" / "sprite.png"
        if container.is_file():
            try:
                children = parse_ftt_container(read_bytes(container))
                # root: [info file, dir of set blobs in set order]
                dir_children = children[1][1]
                for set_no, (_kind, blob) in enumerate(dir_children):
                    try:
                        hdr = _sprite_header(blob, set_no)
                    except Exception:
                        continue
                    hdr["blobPath"] = "containers/sprite.png"
                    self.sets[set_no] = hdr
                    self._blob_bytes[set_no] = blob
            except Exception as exc:
                findings.add("error", "oob_sprite",
                             f"sprite.png container unreadable: {exc}")
        else:
            findings.add("error", "oob_sprite",
                         "no sprite blobs and no sprite.png container found")

    def cut_counts(self, set_no: int):
        if set_no in self._cut_cache:
            return self._cut_cache[set_no]
        counts = None
        try:
            if set_no in self._blob_bytes:
                blob = self._blob_bytes[set_no]
            elif set_no in self._blob_paths:
                blob = read_bytes(self._blob_paths[set_no])
            else:
                blob = None
            if blob is not None:
                counts = _sprite_cut_counts(blob, self.sets[set_no])
        except Exception:
            counts = None
        self._cut_cache[set_no] = counts
        return counts


def load_image_index(root: Path, findings: Findings) -> dict[int, int]:
    path = root / "public" / "assets5" / "image-index.json"
    out: dict[int, int] = {}
    if not path.is_file():
        findings.add("error", "oob_image", "public/assets5/image-index.json missing")
        return out
    try:
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
    except Exception as exc:
        findings.add("error", "oob_image", f"image-index.json unreadable: {exc}")
        return out
    for entry in data.get("sets", []):
        try:
            out[int(entry["index"])] = int(entry["countA"])
        except Exception:
            continue
    return out


def load_gameui(root: Path, findings: Findings):
    """Return (info_bytes|None, [form blobs indexed by formIndex])."""
    blob_dir = root / "public" / "assets5" / "blobs" / "gameui.png"
    if (blob_dir / "0.bin").is_file():
        info = read_bytes(blob_dir / "0.bin")
        blobs: dict[int, bytes] = {}
        for p in blob_dir.glob("1_*.bin"):
            m = re.fullmatch(r"1_(\d+)\.bin", p.name)
            if m:
                blobs[int(m.group(1))] = read_bytes(p)
        ordered = [blobs[i] for i in sorted(blobs)]
        return info, ordered, blobs
    container = root / "public" / "assets5" / "containers" / "gameui.png"
    if container.is_file():
        try:
            children = parse_ftt_container(read_bytes(container))
            info = children[0][1]
            form_blobs = [blob for (_k, blob) in children[1][1]]
            return info, form_blobs, {i: b for i, b in enumerate(form_blobs)}
        except Exception as exc:
            findings.add("error", "form_tree_parity",
                         f"gameui.png container unreadable: {exc}")
    else:
        findings.add("error", "form_tree_parity",
                     "no gameui blobs and no gameui.png container found")
    return None, [], {}


# ---------------------------------------------------------------------------
# port JS loading + form-map / wiring parsing
# ---------------------------------------------------------------------------


def load_port_js(root: Path):
    """{relative posix path: comment-stripped text} for ui/*.js + render/*.js."""
    files: dict[str, str] = {}
    for sub in ("ui", "render"):
        d = root / "src" / "packs" / "rop5" / sub
        if not d.is_dir():
            continue
        for p in sorted(d.glob("*.js")):
            rel = p.relative_to(root).as_posix()
            files[rel] = strip_js_comments(read_text(p))
    return files


def _int_list_after(text: str, marker: str):
    i = text.find(marker)
    if i < 0:
        return []
    j = text.find("[", i)
    if j < 0:
        return []
    end = scan_balanced(text, j)
    return [int(x) for x in re.findall(r"\d+", text[j:end])]


def _key_ints_after(text: str, marker: str):
    i = text.find(marker)
    if i < 0:
        return set()
    end = text.find("});", i)
    block = text[i:end if end > 0 else i + 4000]
    return {int(x) for x in re.findall(r"(?m)^\s*(\d+)\s*:", block)}


def parse_form_map(text: str) -> dict:
    idw = {}
    m = re.search(r"const IDW\s*=\s*Object\.freeze\(\{(.*?)\}\);", text, re.S)
    block = m.group(1) if m else ""
    for fid, cls, addr in re.findall(
            r"(\d+)\s*:\s*\['([^']+)'\s*,\s*(0x[0-9a-fA-F]+)\]", block):
        idw[int(fid)] = {"className": cls, "idWordVa": int(addr, 16)}
    drivers = {}
    for fid, drv in re.findall(
            r"(?m)^\s*(\d+)\s*:\s*\{\s*driver:\s*'([^']+)'", text):
        names = re.findall(r"[A-Za-z_][A-Za-z0-9_]*", drv)
        # driver string may read "cFormItemPopup (+ cGachaInPopup)"
        drivers[int(fid)] = names
    server_ids = set(_int_list_after(text, "SERVER_IDS"))
    dead = _key_ints_after(text, "const DEAD")
    data_only = _key_ints_after(text, "const DATA_ONLY")
    router_reached = set(_int_list_after(text, "ROUTER_REACHED"))
    investigation = set(_int_list_after(text, "INVESTIGATION_BUILT"))
    return {
        "idw": idw, "drivers": drivers, "serverIds": server_ids,
        "dead": dead, "dataOnly": data_only,
        "routerReached": router_reached, "investigation": investigation,
    }


def verdict_of(form_id: int, fm: dict) -> str:
    if form_id in fm["dead"]:
        return "dead"
    if form_id in fm["dataOnly"]:
        return "data-only"
    if form_id in fm["investigation"]:
        return "investigation"
    if form_id in fm["routerReached"]:
        return "router"
    if form_id in (44, 53, 54):
        return "host"
    if form_id == 15 or form_id in (55, 56, 57, 58):
        return "collection"
    if form_id == 59:
        return "menu"
    if form_id in (1, 3, 35, 24):
        return "game-state"
    if form_id in fm["serverIds"]:
        return "server-fed"
    return "vm-engine"


INTRO_WIRING_RE = re.compile(
    r"\[\s*(\d+)\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,"
    r"\s*(0x[0-9a-fA-F]+)\s*,\s*(0x[0-9a-fA-F]+)\s*,\s*(0x[0-9a-fA-F]+)\s*\]")


def parse_wiring(text: str) -> dict:
    intro = []
    m = re.search(r"const INTRO_WIRING_ROWS\s*=\s*\[(.*?)\];", text, re.S)
    block = m.group(1) if m else ""
    for reg, ev, panel, handler, thunk, slot, target in INTRO_WIRING_RE.findall(block):
        intro.append({
            "regIndex": int(reg), "event": int(ev), "panel": panel,
            "handler": handler, "thunk": int(thunk, 16),
            "slot": int(slot, 16), "target": int(target, 16),
        })
    touch_regs = [int(x) for x in re.findall(r"touchReg:\s*(\d+)", text)]
    title_entries = []
    for form_id in (53, 54):
        for reg in touch_regs[:2]:
            title_entries.append({"formId": form_id, "regIndex": reg, "event": 1})
    return {"intro": intro, "title": title_entries, "touchRegs": touch_regs}


# ---------------------------------------------------------------------------
# extended JS wiring extraction: screens / hud / inquiry / popups / minigames
# ---------------------------------------------------------------------------
# Structured tables only (never loose `reg:` mentions in paint/layout code):
#   * `wiringRow(reg, ev, 'panel', 'sym', code)` inside a `*WIRING` array
#     (screens.js ROUTE/OPTION/GAMEMENU/POPUP/SYSTEMMENU/LOADMENU_DEAD);
#   * object rows `{reg, ev|event, panel, code?}` inside a `*WIRING` array
#     (inquiry.js 31/34/22, gameover.js 59, item-info-popup.js 28/29);
#   * hud.js `ROP5_HUD_MENUBUT` + `ROP5_HUD_CONTROLS` touchReg/handler entries
#     (Form 1, event 1; `handler:` is the native handler target VA);
#   * `core/minigames/*_KEYS` rows `{key, code, reg}` (keypad.js Form 40,
#     event 1 -- the only minigame module with a reg table; `render/form-paint.js`
#     likewise carries none, so the generic `*WIRING` scan over render/*.js
#     finds nothing there).
# Table -> form resolution: the file's own dispatch
# (`formId === ROP5_FORM_X) return TABLE;`, screens.js `wiringForScreen`,
# inquiry.js `rop5InvestigationWiringFor`) first, then the unique
# `*FORM*<table-key>*` integer const in the same file (e.g. SMALLPOPUP ->
# ROP5_FORM_SMALLPOPUP). Unresolved tables are reported, never guessed.


def _js_const_ints(text: str) -> dict:
    out = {}
    for name, val in re.findall(
            r"(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*"
            r"(-?0x[0-9a-fA-F]+|-?\d+)\s*;", text):
        parsed = parse_js_int(val)
        if parsed is not None:
            out[name] = parsed
    return out


def _wiring_dispatch(text: str, consts: dict) -> dict:
    dispatch = {}
    for const_name, table in re.findall(
            r"===\s*([A-Za-z_$][\w$]*)\s*\)\s*return\s+"
            r"([A-Za-z_$][\w$]*)\s*;", text):
        if const_name in consts:
            dispatch[table] = consts[const_name]
    return dispatch


def _table_key(table: str) -> str:
    key = table[5:] if table.startswith("ROP5_") else table
    for suf in ("_WIRING_DEAD", "_WIRING", "_DEAD"):
        if key.endswith(suf):
            return key[:-len(suf)]
    return key


def _resolve_wiring_table_form(table: str, consts: dict, dispatch: dict):
    if table in dispatch:
        return dispatch[table]
    exact = "ROP5_FORM_" + _table_key(table)
    if exact in consts:
        return consts[exact]
    key = _table_key(table)
    if key:
        cands = [n for n in consts if key in n and "FORM" in n]
        if len(cands) == 1:
            return consts[cands[0]]
    return None


def _array_block_after_decl(text: str, decl_end: int):
    """Balanced `[...]` right after a declaration, or (None, None).

    Guards against `const X = someCall(...);` declarations whose next `[`
    belongs to an unrelated later statement (`;` comes first -> no block).
    """
    bracket = text.find("[", decl_end)
    if bracket < 0:
        return None, None
    semi = text.find(";", decl_end)
    if 0 <= semi < bracket:
        return None, None
    return text[bracket:scan_balanced(text, bracket)], bracket


def _js_wiring_row(form_id, reg, event, panel, symbol, code, thunk, target,
                   handler_va, path, line, table, name=None):
    return {
        "formId": form_id, "regIndex": reg, "event": event,
        "panel": panel, "symbol": symbol, "code": code, "thunk": thunk,
        "target": target, "handlerVa": handler_va, "name": name,
        "file": path, "line": line, "table": table,
    }


_WIRING_ROW_RE = re.compile(
    r"wiringRow\(\s*(\d+)\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,"
    r"\s*(0x[0-9a-fA-F]+)")
_WIRING_OBJ_RE = re.compile(
    r"\{\s*reg\s*:\s*(\d+)\s*,\s*(?:ev|event)\s*:\s*(\d+)"
    r"(?:\s*,\s*panel\s*:\s*'([^']+)')?"
    r"(?:\s*,\s*code\s*:\s*(0x[0-9a-fA-F]+))?")
_KEY_ROW_RE = re.compile(
    r"\{\s*key\s*:\s*'([^']+)'\s*,\s*code\s*:\s*(-?\d+)\s*,\s*reg\s*:\s*(\d+)")


def parse_extended_js_wiring(root: Path, js_files: dict, wiring: dict):
    """{formId: [js wiring rows]} + unresolved `*WIRING` tables (no form)."""
    by_form: dict[int, list] = {}
    unresolved: list[dict] = []

    def add(row):
        rows = by_form.setdefault(row["formId"], [])
        key = (row["regIndex"], row["event"], row["panel"], row["symbol"],
               row["code"], row["thunk"], row["target"], row["handlerVa"],
               row["table"])
        for old in rows:
            if (old["regIndex"], old["event"], old["panel"], old["symbol"],
                    old["code"], old["thunk"], old["target"],
                    old["handlerVa"], old["table"]) == key:
                return
        rows.append(row)

    # wiring.js (Forms 44/53/54) via the existing strict parser.
    for r in wiring.get("intro", []):
        add(_js_wiring_row(44, r["regIndex"], r["event"], r["panel"],
                           r["handler"], None, r["thunk"], r["target"],
                           None, "src/packs/rop5/ui/wiring.js", None,
                           "INTRO_WIRING_ROWS"))
    for e in wiring.get("title", []):
        add(_js_wiring_row(e["formId"], e["regIndex"], 1, None, None, None,
                           None, None, None,
                           "src/packs/rop5/ui/wiring.js", None,
                           "ROP5_TITLE_SPRITE_GROUPS.touchReg"))

    # Generic *WIRING tables in every loaded ui/*.js + render/*.js file
    # (screens.js, inquiry.js, gameover.js, item-info-popup.js today;
    # form-paint.js and the other modules contribute none).
    for path, text in sorted(js_files.items()):
        consts = _js_const_ints(text)
        dispatch = _wiring_dispatch(text, consts)
        for m in re.finditer(
                r"(?:export\s+)?const\s+([A-Za-z_$][\w$]*WIRING[A-Za-z0-9_$]*)\s*=",
                text):
            table = m.group(1)
            block, block_off = _array_block_after_decl(text, m.end())
            if block is None:
                continue
            parsed = []
            for wm in _WIRING_ROW_RE.finditer(block):
                parsed.append(_js_wiring_row(
                    None, int(wm.group(1)), int(wm.group(2)), wm.group(3),
                    wm.group(4), int(wm.group(5), 16), None, None, None,
                    path, line_of(text, block_off + wm.start()), table))
            for om in _WIRING_OBJ_RE.finditer(block):
                parsed.append(_js_wiring_row(
                    None, int(om.group(1)), int(om.group(2)), om.group(3),
                    None, int(om.group(4), 16) if om.group(4) else None,
                    None, None, None, path,
                    line_of(text, block_off + om.start()), table))
            if not parsed:
                continue
            form_id = _resolve_wiring_table_form(table, consts, dispatch)
            if form_id is None:
                unresolved.append({"file": path, "table": table,
                                   "line": line_of(text, m.start())})
                continue
            for row in parsed:
                row["formId"] = form_id
                add(row)

    # hud.js: Form 1 touch controls (event 1). Scoped to the MENUBUT and
    # CONTROLS entries so art/layout `reg:` values never count as handlers.
    hud_path = "src/packs/rop5/ui/hud.js"
    hud_text = js_files.get(hud_path, "")
    if hud_text:
        hud_form = _js_const_ints(hud_text).get("ROP5_HUD_FORM_ID", 1)
        mm = re.search(r"export\s+const\s+ROP5_HUD_MENUBUT\b", hud_text)
        if mm:
            brace = hud_text.find("{", mm.start())
            if brace >= 0:
                block = hud_text[brace:scan_balanced(hud_text, brace)]
                rm = re.search(r"\breg\s*:\s*(\d+)", block)
                hm = re.search(r"\bhandler\s*:\s*(0x[0-9a-fA-F]+)", block)
                if rm:
                    add(_js_wiring_row(
                        hud_form, int(rm.group(1)), 1, None, None, None,
                        None, None,
                        int(hm.group(1), 16) if hm else None, hud_path,
                        line_of(hud_text, brace + rm.start()),
                        "ROP5_HUD_MENUBUT"))
        cm = re.search(r"export\s+const\s+ROP5_HUD_CONTROLS\b", hud_text)
        if cm:
            brace = hud_text.find("{", cm.start())
            if brace >= 0:
                block = hud_text[brace:scan_balanced(hud_text, brace)]
                for em in re.finditer(
                        r"([A-Za-z_$][\w$]*)\s*:\s*Object\.freeze\(\{", block):
                    ebrace = block.find("{", em.start())
                    entry = block[ebrace:scan_balanced(block, ebrace)]
                    entry_name = em.group(1)
                    table = "ROP5_HUD_CONTROLS." + entry_name
                    handlers = re.findall(
                        r"(?<![A-Za-z])handler\s*:\s*(0x[0-9a-fA-F]+)", entry)
                    touch = re.search(r"\btouchReg\s*:\s*(\d+)", entry)
                    if touch:
                        add(_js_wiring_row(
                            hud_form, int(touch.group(1)), 1, None, None,
                            None, None, None,
                            int(handlers[0], 16) if handlers else None,
                            hud_path,
                            line_of(hud_text, brace + ebrace + touch.start()),
                            table))
                    act_touch = re.search(
                        r"\bactivatedTouchReg\s*:\s*(\d+)", entry)
                    act_handler = re.search(
                        r"\bactivatedHandler\s*:\s*(0x[0-9a-fA-F]+)", entry)
                    if act_touch:
                        add(_js_wiring_row(
                            hud_form, int(act_touch.group(1)), 1, None, None,
                            None, None, None,
                            int(act_handler.group(1), 16)
                            if act_handler else None, hud_path,
                            line_of(hud_text,
                                    brace + ebrace + act_touch.start()),
                            table))
                    if entry_name == "passToggle":
                        # Native ToggleOff (reg 83 = touchReg above) and
                        # ToggleOn (onReg 84) are separate event-1 panels;
                        # the port drives both from the one passToggle entry.
                        on_reg = re.search(r"\bonReg\s*:\s*(\d+)", entry)
                        if on_reg:
                            add(_js_wiring_row(
                                hud_form, int(on_reg.group(1)), 1, None,
                                None, None, None, None, None, hud_path,
                                line_of(hud_text,
                                        brace + ebrace + on_reg.start()),
                                table))

    # core/minigames/*_KEYS tables (keypad.js Form 40 today): keypress
    # (event 1) regs, one per key. Other minigame modules have no reg rows.
    mg_dir = root / "src" / "packs" / "rop5" / "core" / "minigames"
    if mg_dir.is_dir():
        for p in sorted(mg_dir.glob("*.js")):
            mg_text = strip_js_comments(read_text(p))
            fm = re.search(r"\bformId\s*:\s*(\d+)", mg_text)
            if not fm:
                continue
            mg_form = int(fm.group(1))
            rel = p.relative_to(root).as_posix()
            for km in re.finditer(
                    r"(?:export\s+)?const\s+([A-Za-z_$][\w$]*_KEYS)\s*=",
                    mg_text):
                block, block_off = _array_block_after_decl(mg_text, km.end())
                if block is None:
                    continue
                for rowm in _KEY_ROW_RE.finditer(block):
                    add(_js_wiring_row(
                        mg_form, int(rowm.group(3)), 1, None, None, None,
                        None, None, None, rel,
                        line_of(mg_text, block_off + rowm.start()),
                        km.group(1), name=rowm.group(1)))
    return by_form, unresolved


# ---------------------------------------------------------------------------
# literal sprite / image references in port JS
# ---------------------------------------------------------------------------

_SPRITE_CALL_RE = re.compile(
    r"\b(?:spriteEntry|spriteSpec)\s*\(\s*(-?\d+)\s*,\s*(-?\d+)")
_CUTDATA_RE = re.compile(
    r"\b(?:cutData|paintRoP5Sprite|drawSprite)\s*\??\.?\(\s*(-?\d+)\s*,\s*(-?\d+)")
_IMAGE_CALL_RE = re.compile(
    r"(?:[A-Za-z_$][\w$]*\.)?\w*[Ii]mageAt\s*(?:\?\.)?\(\s*(-?\d+)\s*,\s*(-?\d+)")
_IMAGE_CALL3_RE = re.compile(
    r"\b\w*[Ii]mageAt\s*\([^,()]*,\s*(-?\d+)\s*,\s*(-?\d+)")
_IMAGE_CALL4_RE = re.compile(
    r"\bdrawImageAt\s*\([^,()]*,[^,()]*,\s*(-?\d+)\s*,\s*(-?\d+)")
_DRAWNUM_RE = re.compile(
    r"\bdrawImageNumber\s*\(\s*(-?\d+)\s*,\s*(-?\d+)")
_OBJ_RE = re.compile(r"\{[^{}]*\}")
_KEY_RE = re.compile(
    r"\b(setNo|set|dataIdx|data|imgNo|imageIndex|imgIdx|imgSet|cutIdx|rest|pressed)"
    r"\s*:\s*(-?\d+)")
_REQUIRED_SETS_RE = re.compile(
    r"REQUIRED_SETS[^\n=]*=\s*Object\.freeze\(\[([^\]]*)\]\)", re.S)
_IMAGE_PAIRS_RE = re.compile(
    r"const\s+\w*(?:IMAGES|IMAGE)\w*\s*=\s*Object\.freeze\(\[", re.S)


def extract_js_refs(js_files: dict):
    """Literal (set,data)/(set,img) references: list of dicts with file/line."""
    sprite_refs = []  # {setNo,dataIdx,cutIdx,file,line,via}
    image_refs = []   # {setNo,imgNo,file,line,via}
    seen = set()

    def add_sprite(set_no, data_idx, cut_idx, path, line, via):
        key = ("s", path, line, set_no, data_idx, cut_idx, via)
        if key in seen:
            return
        seen.add(key)
        sprite_refs.append({"setNo": set_no, "dataIdx": data_idx,
                            "cutIdx": cut_idx, "file": path, "line": line,
                            "via": via})

    def add_image(set_no, img_no, path, line, via):
        key = ("i", path, line, set_no, img_no, via)
        if key in seen:
            return
        seen.add(key)
        image_refs.append({"setNo": set_no, "imgNo": img_no,
                           "file": path, "line": line, "via": via})

    for path, text in sorted(js_files.items()):
        for ln, line in enumerate(text.splitlines(), 1):
            for m in _SPRITE_CALL_RE.finditer(line):
                add_sprite(int(m.group(1)), int(m.group(2)), None, path, ln, "spriteEntry")
            for m in _CUTDATA_RE.finditer(line):
                add_sprite(int(m.group(1)), int(m.group(2)), None, path, ln, "call")
            for m in _IMAGE_CALL_RE.finditer(line):
                add_image(int(m.group(1)), int(m.group(2)), path, ln, "imageAt")
            for m in _IMAGE_CALL3_RE.finditer(line):
                add_image(int(m.group(1)), int(m.group(2)), path, ln, "imageAt3")
            for m in _IMAGE_CALL4_RE.finditer(line):
                add_image(int(m.group(1)), int(m.group(2)), path, ln, "drawImageAt")
            for m in _DRAWNUM_RE.finditer(line):
                add_image(int(m.group(1)), int(m.group(2)), path, ln, "drawImageNumber")
            for m in _OBJ_RE.finditer(line):
                kv = {}
                for km in _KEY_RE.finditer(m.group(0)):
                    kv.setdefault(km.group(1), int(km.group(2)))
                cut = kv.get("cutIdx")
                if "setNo" in kv and "dataIdx" in kv:
                    add_sprite(kv["setNo"], kv["dataIdx"], cut, path, ln, "object")
                elif "setNo" in kv and ("imgNo" in kv or "imageIndex" in kv):
                    add_image(kv["setNo"], kv.get("imgNo", kv.get("imageIndex")),
                              path, ln, "object")
                elif "imgSet" in kv and "imgIdx" in kv:
                    add_image(kv["imgSet"], kv["imgIdx"], path, ln, "object")
                elif "set" in kv and "data" in kv:
                    add_sprite(kv["set"], kv["data"], cut, path, ln, "object")
                elif "set" in kv and "rest" in kv:
                    add_sprite(kv["set"], kv["rest"], cut, path, ln, "object-rest")
                    if "pressed" in kv:
                        add_sprite(kv["set"], kv["pressed"], cut, path, ln, "object-pressed")
        # warm-up set tables: set numbers only (existence check)
        for m in _REQUIRED_SETS_RE.finditer(text):
            base_line = line_of(text, m.start())
            for tok in re.findall(r"\d+", m.group(1)):
                add_sprite(int(tok), None, None, path, base_line, "requiredSets")
        # named image pair tables, e.g. ROUTE_BITMAP_IMAGES = [[set,img],...]
        for m in _IMAGE_PAIRS_RE.finditer(text):
            open_at = text.find("[", m.start())
            if open_at < 0:
                continue
            end = scan_balanced(text, open_at)
            for pm in re.finditer(r"\[\s*(\d+)\s*,\s*(-?\d+)\s*\]", text[open_at:end]):
                add_image(int(pm.group(1)), int(pm.group(2)), path,
                          line_of(text, open_at + pm.start()), "imagePairs")
    return sprite_refs, image_refs


# ---------------------------------------------------------------------------
# hydration bank parsing (render/*.js ROP5_FORM<N>_HYDRATION definitions)
# ---------------------------------------------------------------------------


def _parse_sprites_arg(arg_text: str, abs_off: int, full_text: str):
    entries = []
    for m in re.finditer(r"\b(spriteEntry|spriteSpec)\s*\(", arg_text):
        open_at = m.end() - 1
        end = scan_balanced(arg_text, open_at)
        call = arg_text[open_at + 1:end - 1]
        args = split_top_args(call)
        if len(args) < 2:
            continue
        set_no = parse_js_int(args[0])
        data_idx = parse_js_int(args[1])
        if set_no is None or data_idx is None:
            continue
        panel = None
        if m.group(1) == "spriteEntry" and len(args) >= 4:
            panel = parse_js_string(args[3])
        if m.group(1) == "spriteSpec" and len(args) >= 6:
            panel = parse_js_string(args[5])
        entries.append({
            "setNo": set_no, "dataIdx": data_idx, "panel": panel,
            "line": line_of(full_text, abs_off + m.start()),
        })
    for m in re.finditer(r"\{[^{}]*\}", arg_text):
        kv = {}
        for km in re.finditer(r"\b(set|setNo|data|dataIdx)\s*:\s*(-?\d+)", m.group(0)):
            kv[km.group(1)] = int(km.group(2))
        set_no = kv.get("set", kv.get("setNo"))
        data_idx = kv.get("data", kv.get("dataIdx"))
        if set_no is None or data_idx is None:
            continue
        pm = re.search(r"\bpanel\s*:\s*'([^']+)'", m.group(0))
        entries.append({
            "setNo": set_no, "dataIdx": data_idx,
            "panel": pm.group(1) if pm else None,
            "line": line_of(full_text, abs_off + m.start()),
        })
    return entries


def _array_block_after(text: str, key: str, start: int, limit: int):
    """(inner_text, inner_abs_offset) of the first [...] after `key:`."""
    m = re.search(re.escape(key) + r"\s*:", text[start:limit])
    if not m:
        return None, None
    j = text.find("[", start + m.end())
    if j < 0 or j >= limit:
        return None, None
    end = scan_balanced(text, j)
    return text[j + 1:end - 1], j + 1


def _bank_from_object_block(form_id, path, text, block_start):
    """Parse panels/sprites/hideSets keyed arrays inside one {...} block."""
    end = scan_balanced(text, block_start)
    block = text[block_start:end]
    panels_inner, _po = _array_block_after(block, "panels", 0, len(block))
    sprites_inner, so = _array_block_after(block, "sprites", 0, len(block))
    hide_inner, _ho = _array_block_after(block, "hideSets", 0, len(block))
    panels = [a or b for a, b in quoted_strings(panels_inner or "")]
    sprites = []
    if sprites_inner is not None:
        sprites = _parse_sprites_arg(sprites_inner, block_start + (so or 0), text)
    hide_sets = [int(x) for x in re.findall(r"-?\d+", hide_inner or "")]
    return {
        "formId": form_id, "file": path,
        "line": line_of(text, block_start),
        "panels": panels, "sprites": sprites, "hideSets": hide_sets,
        "rawText": block,
    }


def _bank_from_hydration_call(form_id, path, text, call_start):
    open_at = text.find("(", call_start)
    if open_at < 0:
        return None
    end = scan_balanced(text, open_at)
    inner = text[open_at + 1:end - 1]
    args = split_top_args(inner)
    panels, sprites, hide_sets = [], [], []
    # locate arg offsets (for line numbers) by progressive search
    search_from = open_at + 1
    arg_offs = []
    for a in args:
        k = text.find(a[:40], search_from, end) if a else search_from
        arg_offs.append(k if k >= 0 else search_from)
        if k >= 0:
            search_from = k + max(1, len(a[:40]))
    if len(args) >= 1:
        panels = [a or b for a, b in quoted_strings(args[0])]
    if len(args) >= 2:
        sprites = _parse_sprites_arg(args[1], arg_offs[1], text)
    if len(args) >= 3:
        hide_sets = [int(x) for x in re.findall(r"-?\d+", args[2])]
    return {
        "formId": form_id, "file": path, "line": line_of(text, call_start),
        "panels": panels, "sprites": sprites, "hideSets": hide_sets,
        "rawText": text[call_start:end],
    }


def parse_hydration_banks(js_files: dict):
    banks = []
    seen_banks = set()
    for path, text in sorted(js_files.items()):
        # SUBFORM_DEFS tables (extra-paint.js): formId -> def block
        subdefs: dict[int, dict] = {}
        dm = re.search(r"const SUBFORM_DEFS\s*=\s*Object\.freeze\(\[", text)
        if dm:
            arr_open = text.find("[", dm.start())
            arr_end = scan_balanced(text, arr_open)
            arr = text[arr_open:arr_end]
            for fm in re.finditer(r"formId\s*:\s*(\d+)", arr):
                fid = int(fm.group(1))
                # def object: nearest '{' before formId within the array
                brace = arr.rfind("{", 0, fm.start())
                if brace < 0:
                    continue
                subdefs[fid] = _bank_from_object_block(
                    fid, path, text, arr_open + brace)
        for m in re.finditer(
                r"\bexport\s+const\s+ROP5_FORM(\d+)(?:_[A-Z]+)?_HYDRATION\s*=\s*", text):
            form_id = int(m.group(1))
            rhs_start = m.end()
            rhs = text[rhs_start:rhs_start + 40]
            bank = None
            if rhs.startswith("hydration("):
                bank = _bank_from_hydration_call(form_id, path, text, rhs_start)
            elif rhs.startswith("hydrationOfSubform("):
                mm = re.search(r"SUBFORM_DEFS\[(\d+)\]", rhs)
                if mm and subdefs:
                    idx = int(mm.group(1))
                    # SUBFORM_DEFS order is definition order; map by formId in def
                    defs_in_order = [subdefs[k] for k in sorted(subdefs)]
                    if 0 <= idx < len(defs_in_order):
                        bank = dict(defs_in_order[idx])
                        bank["formId"] = form_id
                        bank["line"] = line_of(text, m.start())
            elif "makeHydration()" in rhs:
                bank = {"formId": form_id, "file": path,
                        "line": line_of(text, m.start()),
                        "panels": [], "sprites": [], "hideSets": [],
                        "rawText": "makeHydration()"}
            elif rhs.startswith("Object.freeze("):
                brace = text.find("{", rhs_start)
                if brace >= 0:
                    bank = _bank_from_object_block(form_id, path, text, brace)
            if bank is None:
                continue
            key = (bank["file"], bank["line"], form_id, len(bank["sprites"]))
            if key in seen_banks:
                continue
            seen_banks.add(key)
            banks.append(bank)
        # inline banks in the ROP5_FORM_HYDRATION map (form-paint.js 62..64)
        hm = re.search(r"export const ROP5_FORM_HYDRATION\s*=\s*Object\.freeze\(\{", text)
        if hm:
            map_open = text.find("{", hm.start())
            map_end = scan_balanced(text, map_open)
            body = text[map_open:map_end]
            for mm in re.finditer(r"(?m)^\s*(\d+)\s*:\s*Object\.freeze\(\{", body):
                fid = int(mm.group(1))
                brace = map_open + mm.start() + body[mm.start():].find("{")
                bank = _bank_from_object_block(fid, path, text, brace)
                key = (bank["file"], bank["line"], fid, len(bank["sprites"]))
                if key not in seen_banks:
                    seen_banks.add(key)
                    banks.append(bank)
    return banks


# ---------------------------------------------------------------------------
# report assembly + cross-checks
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


def _descendant_regs(ctl):
    out = []
    stack = list(ctl["children"])
    while stack:
        c = stack.pop()
        if c["regIndex"] is not None:
            out.append(c["regIndex"])
        stack.extend(c["children"])
    return out


def build_report(root: Path) -> dict:
    findings = Findings()

    # --- ground truth: symbols + ELF -----------------------------------
    symbols: list = []
    sym_path = root / "reference" / "kb" / "rop5" / "symbols.json"
    if sym_path.is_file():
        try:
            with sym_path.open("r", encoding="utf-8") as fh:
                sym_data = json.load(fh)
            symbols = sym_data.get("binaries", {}).get("guest", {}).get("symbols", [])
        except Exception as exc:
            findings.add("error", "form_tree_parity",
                         f"symbols.json unreadable: {exc}")
    else:
        findings.add("error", "form_tree_parity", "reference/kb/rop5/symbols.json missing")

    elf_path = root / ".cache" / "apk-kb" / "rop5" / "binaries" / "libmyst.original.arm32"
    if not elf_path.is_file():
        alt = root / ".analysis" / "rop5" / "native" / "assets" / "guest" / "libmyst.original.arm32"
        elf_path = alt if alt.is_file() else elf_path
    elf = ElfImage(elf_path)
    if elf_path.is_file() and not elf.ok:
        findings.add("error", "form_tree_parity", f"ELF unreadable: {elf_path.name}")
    elif not elf_path.is_file():
        findings.add("error", "form_tree_parity", "libmyst.original.arm32 not found")

    # ELF cBaseForm*::ID words -> formId ground truth
    elf_class_by_id: dict[int, str] = {}
    elf_id_va_by_class: dict[str, int] = {}
    for row in symbols:
        try:
            va, name = int(row[0]), str(row[2])
        except Exception:
            continue
        segs = demangle_segments(name)
        if len(segs) >= 2 and segs[1] == "ID" and elf.ok:
            val = elf.u32(va)
            if val is not None and 1 <= val <= 200:
                elf_class_by_id[val] = segs[0]
                elf_id_va_by_class[segs[0]] = va

    # --- ground truth: forms / sprites / images -------------------------
    info_bytes, form_blobs, _by_index = load_gameui(root, findings)
    if info_bytes is not None and len(info_bytes) >= 4:
        claimed = u32le(info_bytes, 0)
        if claimed != len(form_blobs):
            findings.add("error", "form_tree_parity",
                         f"gameui info claims {claimed} forms, {len(form_blobs)} blobs staged",
                         expected={"forms": claimed}, actual={"forms": len(form_blobs)})

    forms: dict[int, dict] = {}
    for idx, blob in enumerate(form_blobs):
        form_id = idx + 1
        try:
            forms[form_id] = parse_form_blob(blob, idx)
        except Exception as exc:
            findings.add("error", "form_tree_parity",
                         f"form {form_id} binary failed to parse: {exc}",
                         form_id=form_id,
                         expected={"parser": "parseRoP5Form parity"},
                         actual={"error": str(exc)})

    sprites = SpriteIndex(root, findings)
    image_sets = load_image_index(root, findings)

    # --- port JS ---------------------------------------------------------
    js_files = load_port_js(root)
    form_map_text = js_files.get("src/packs/rop5/ui/form-map.js", "")
    fm = parse_form_map(form_map_text)
    wiring = parse_wiring(js_files.get("src/packs/rop5/ui/wiring.js", ""))

    # form_tree_parity: form-map ids + ELF ID words
    expected_ids = set(range(1, 77))
    actual_ids = set(fm["idw"].keys())
    if actual_ids != expected_ids:
        findings.add("error", "form_tree_parity",
                     f"form-map.js IDW ids != 1..76 (missing {sorted(expected_ids - actual_ids)}, extra {sorted(actual_ids - expected_ids)})",
                     expected={"ids": sorted(expected_ids)},
                     actual={"ids": sorted(actual_ids)},
                     js_file="src/packs/rop5/ui/form-map.js")
    for fid, row in sorted(fm["idw"].items()):
        elf_cls = elf_class_by_id.get(fid)
        if elf_cls is not None and elf_cls != row["className"]:
            findings.add("error", "form_tree_parity",
                         f"form {fid}: form-map base {row['className']} != ELF ID class {elf_cls}",
                         form_id=fid, native_va=elf_id_va_by_class.get(elf_cls),
                         expected={"className": elf_cls},
                         actual={"className": row["className"]},
                         js_file="src/packs/rop5/ui/form-map.js")
        if elf.ok:
            val = elf.u32(row["idWordVa"])
            if val != fid:
                findings.add("error", "form_tree_parity",
                             f"form {fid}: ELF ID word at {hexva(row['idWordVa'])} reads {val}, expected {fid}",
                             form_id=fid, native_va=row["idWordVa"],
                             expected={"id": fid}, actual={"id": val},
                             js_file="src/packs/rop5/ui/form-map.js")
    for fid in range(1, 77):
        if fid not in forms and fid not in fm["idw"]:
            findings.add("error", "form_tree_parity",
                         f"form {fid}: no binary blob and no form-map row", form_id=fid)

    # --- OnConstruct extraction -----------------------------------------
    extractor = OnConstructExtractor(elf, symbols)
    oc_results = extractor.extract_all() if elf.ok else {}
    oc_by_class: dict[str, list] = {}
    total_raw_bindings = 0
    for va, size, name, cls in extractor.oc_rows:
        bnd, vis, calls = oc_results.get(name, ([], [], []))
        total_raw_bindings += len(bnd)
        oc_by_class.setdefault(cls, []).append({
            "va": va, "size": size, "name": name,
            "bindings": bnd, "visibility": vis, "calls": calls,
        })

    def merged_for_form(form_id):
        base_cls = elf_class_by_id.get(form_id) or fm["idw"].get(form_id, {}).get("className")
        drivers = fm["drivers"].get(form_id, [])
        classes = ([base_cls] if base_cls else []) + drivers
        merged, dedup, vis_all = [], set(), []
        base_only = []
        for cls in classes:
            for entry in oc_by_class.get(cls, []):
                vis_all.extend(entry["visibility"])
                for b in entry["bindings"]:
                    if cls == base_cls:
                        base_only.append(b)
                    key = (b["regIndex"], b["eventKind"], b["thunkVa"])
                    if key in dedup:
                        continue
                    dedup.add(key)
                    slot, target, handler = (None, None, None)
                    if isinstance(b["thunkVa"], int):
                        slot, target, handler = extractor.resolve_handler(
                            b["thunkVa"], drivers + ([base_cls] if base_cls else []))
                    eff_reg = b["regIndex"]
                    _f = forms.get(form_id)
                    if eff_reg is not None and _f is not None \
                            and eff_reg >= len(_f["regOrder"]):
                        # Field offset lands past this form's registered
                        # array: a derived-class member element, not a reg.
                        eff_reg = None
                    merged.append({
                        "regIndex": eff_reg,
                        "eventKind": b["eventKind"],
                        "thunkVa": hexva(b["thunkVa"]) if isinstance(b["thunkVa"], int) else None,
                        "thunkVaInt": b["thunkVa"],
                        "slot": slot, "targetVa": target,
                        "handlerSymbol": handler,
                        "sourceSymbol": b["sourceSymbol"],
                        "sourceVa": b["sourceVa"],
                        "fieldOffset": b["fieldOffset"],
                    })
        return base_cls, drivers, merged, base_only, vis_all

    forms_out: dict[str, dict] = {}
    form_meta: dict[int, dict] = {}
    for form_id in range(1, 77):
        form = forms.get(form_id)
        base_cls, drivers, merged, base_only, vis_all = merged_for_form(form_id)
        reg_count = len(form["regOrder"]) if form else 0
        show_childs_regs = {v["regIndex"] for v in vis_all
                            if v["kind"] == "showChilds" and v["regIndex"] is not None}
        shown_closure = set()
        if form:
            by_reg = {c["regIndex"]: c for c in form["flat"] if c["regIndex"] is not None}
            for v in vis_all:
                if v["kind"] == "show" and v["visible"] == 1 and v["regIndex"] is not None:
                    shown_closure.add(v["regIndex"])
            for r in list(show_childs_regs):
                if r in by_reg:
                    shown_closure.add(r)
                    shown_closure.update(_descendant_regs(by_reg[r]))
        hidden_roots = []
        repeat_controls = []
        reg_rects = {}
        negative_rects = 0
        if form:
            for c in form["flat"]:
                if c["regIndex"] is not None and c["rect"] is not None:
                    r = c["rect"]
                    reg_rects[str(c["regIndex"])] = [r["x"], r["y"], r["w"], r["h"]]
                if c["ownHidden"] and not c["ancestorHidden"]:
                    hidden_roots.append({
                        "offset": c["offset"], "regIndex": c["regIndex"],
                        "kindName": c["kindName"], "idWord": c["idWord"],
                    })
                if c["repeatMode"] != 0:
                    repeat_controls.append({
                        "regIndex": c["regIndex"], "offset": c["offset"],
                        "mode": c["repeatMode"],
                    })
                r = c["rect"]
                if r and (r["w"] < 0 or r["h"] < 0):
                    negative_rects += 1
        oc_va = None
        base_entries = oc_by_class.get(base_cls, []) if base_cls else []
        if base_entries:
            oc_va = base_entries[0]["va"]
        forms_out[str(form_id)] = {
            "className": base_cls,
            "driverClassName": drivers[0] if drivers else None,
            "onConstructVa": hexva(oc_va) if oc_va is not None else None,
            "controlCount": len(form["flat"]) if form else 0,
            "regCount": reg_count,
            "blobSize": form["blobSize"] if form else 0,
            "bindings": [
                {k: v for k, v in b.items() if k not in ("thunkVaInt", "targetVa", "fieldOffset")}
                | ({"fieldOffset": b["fieldOffset"]} if b["regIndex"] is None else {})
                for b in merged
            ],
            "visibilityBindings": [
                {"regIndex": v["regIndex"], "fieldOffset": v["fieldOffset"],
                 "visible": v["visible"], "kind": v["kind"]}
                for v in vis_all
            ],
            "shownRegs": sorted(shown_closure),
            "hiddenRoots": hidden_roots,
            "repeatModeControls": repeat_controls,
            "regRects": reg_rects,
            "anchoredNegativeRects": negative_rects,
        }
        form_meta[form_id] = {
            "baseCls": base_cls, "drivers": drivers, "merged": merged,
            "baseOnly": base_only, "vis": vis_all,
            "shownClosure": shown_closure, "showChildsRegs": show_childs_regs,
            "ocVa": oc_va, "verdict": verdict_of(form_id, fm),
            "parents": _parent_map(form["children"]) if form else {},
        }

    # repeat-mode parity: port must interpret (idWord>>>24)&3 somewhere
    repeat_handling = any(
        "repeatModeOf" in txt or ">>> 24" in txt
        for pth, txt in js_files.items() if pth.endswith("form-tree.js"))
    for form_id, meta in form_meta.items():
        entry = forms_out[str(form_id)]
        if entry["repeatModeControls"] and not repeat_handling:
            findings.add("warning", "form_tree_parity",
                         f"form {form_id}: {len(entry['repeatModeControls'])} repeat-mode controls but no repeatMode handling found in form-tree.js",
                         form_id=form_id, native_va=meta["ocVa"],
                         actual={"repeatControls": len(entry["repeatModeControls"])})
        if entry["anchoredNegativeRects"]:
            findings.add("warning", "form_tree_parity",
                         f"form {form_id}: 960x640 anchored layout yields negative w/h for {entry['anchoredNegativeRects']} controls",
                         form_id=form_id, native_va=meta["ocVa"],
                         actual={"negativeRects": entry["anchoredNegativeRects"]})

    # --- wiring_mismatch --------------------------------------------------
    intro_native = {}
    for b in form_meta.get(44, {}).get("baseOnly", []):
        if b["regIndex"] is not None:
            intro_native[b["regIndex"]] = b
    port_intro = {r["regIndex"]: r for r in wiring["intro"]}
    for reg, prow in sorted(port_intro.items()):
        form = forms.get(44)
        if form and reg >= len(form["regOrder"]):
            findings.add("error", "wiring_mismatch",
                         f"form 44: wiring.js reg {reg} ({prow['handler']}) past regOrder ({len(form['regOrder'])})",
                         form_id=44, js_file="src/packs/rop5/ui/wiring.js",
                         expected={"regIndexMax": len(form["regOrder"]) - 1},
                         actual={"regIndex": reg, "handler": prow["handler"]})
            continue
        nrow = intro_native.get(reg)
        if nrow is None:
            findings.add("error", "wiring_mismatch",
                         f"form 44: wiring.js reg {reg} ({prow['handler']}) has no cBaseFormIntro::OnConstruct binding",
                         form_id=44, js_file="src/packs/rop5/ui/wiring.js",
                         actual={"regIndex": reg, "handler": prow["handler"]})
            continue
        if nrow["eventKind"] != prow["event"]:
            findings.add("error", "wiring_mismatch",
                         f"form 44 reg {reg}: wiring.js event {prow['event']} != native event {nrow['eventKind']}",
                         form_id=44, native_symbol=nrow["sourceSymbol"],
                         native_va=nrow["sourceVa"],
                         expected={"eventKind": nrow["eventKind"]},
                         actual={"eventKind": prow["event"]},
                         js_file="src/packs/rop5/ui/wiring.js")
        if isinstance(nrow["thunkVa"], int) and \
                (nrow["thunkVa"] & ~1) != (prow["thunk"] & ~1):
            findings.add("error", "wiring_mismatch",
                         f"form 44 reg {reg}: wiring.js thunk {hexva(prow['thunk'])} != native thunk {hexva(nrow['thunkVa'])}",
                         form_id=44, native_symbol=nrow["sourceSymbol"],
                         native_va=nrow["sourceVa"],
                         expected={"thunkVa": hexva(nrow["thunkVa"])},
                         actual={"thunkVa": hexva(prow["thunk"])},
                         js_file="src/packs/rop5/ui/wiring.js")
    for reg, nrow in sorted(intro_native.items()):
        if reg not in port_intro:
            findings.add("error", "wiring_mismatch",
                         f"form 44 reg {reg}: native OnConstruct binding (event {nrow['eventKind']}, thunk {hexva(nrow['thunkVa'])}) missing from wiring.js",
                         form_id=44, native_symbol=nrow["sourceSymbol"],
                         native_va=nrow["sourceVa"],
                         expected={"regIndex": reg, "eventKind": nrow["eventKind"]},
                         actual={},
                         js_file="src/packs/rop5/ui/wiring.js")

    # title forms 53/54: port touch regs (keypress) vs native merged keypress regs
    port_title = {}
    for e in wiring["title"]:
        port_title.setdefault(e["formId"], set()).add(e["regIndex"])
    for fid in (53, 54):
        meta = form_meta.get(fid, {})
        native_kp = {b["regIndex"] for b in meta.get("merged", [])
                     if b["eventKind"] == 1 and b["regIndex"] is not None}
        port_kp = port_title.get(fid, set())
        form = forms.get(fid)
        for reg in sorted(port_kp):
            if form and reg >= len(form["regOrder"]):
                findings.add("error", "wiring_mismatch",
                             f"form {fid}: title touch reg {reg} past regOrder ({len(form['regOrder'])})",
                             form_id=fid, js_file="src/packs/rop5/ui/wiring.js",
                             actual={"regIndex": reg})
            elif native_kp and reg not in native_kp:
                findings.add("error", "wiring_mismatch",
                             f"form {fid}: title touch reg {reg} has no native keypress binding (native keypress regs {sorted(native_kp)})",
                             form_id=fid, native_va=meta.get("ocVa"),
                             expected={"nativeKeypressRegs": sorted(native_kp)},
                             actual={"regIndex": reg},
                             js_file="src/packs/rop5/ui/wiring.js")
        for reg in sorted(native_kp - port_kp):
            findings.add("warning", "wiring_mismatch",
                         f"form {fid} reg {reg}: native keypress binding not in wiring.js title table (may be handled by the title host)",
                         form_id=fid, native_va=meta.get("ocVa"),
                         expected={"regIndex": reg}, actual={},
                         js_file="src/packs/rop5/ui/wiring.js")

    # all forms: native reg bounds (hard contract break, unchanged)
    for fid in range(1, 77):
        meta = form_meta.get(fid, {})
        form = forms.get(fid)
        reg_count = len(form["regOrder"]) if form else 0
        # base-class bindings index the registered array directly: a base
        # reg past regOrder is a hard contract break. Derived-class
        # bindings past the array are derived member elements (regIndex
        # nulled in the merge), not registered controls.
        for b in meta.get("baseOnly", []):
            if b["regIndex"] is not None and form \
                    and b["regIndex"] >= reg_count:
                findings.add("error", "wiring_mismatch",
                             f"form {fid} reg {b['regIndex']}: native base OnConstruct binding past regOrder ({reg_count})",
                             form_id=fid, native_symbol=b["sourceSymbol"],
                             native_va=b["sourceVa"],
                             expected={"regIndexMax": reg_count - 1},
                             actual={"regIndex": b["regIndex"],
                                     "eventKind": b["eventKind"]})

    # --- extended JS wiring reconciliation (native event 1/3 vs JS union) --
    # Distinct (regIndex, eventKind in {1,3}) keys from the merged native
    # bindings (regIndex not None) are matched against the union of the
    # structured JS tables parsed above, per form. Secondary check per
    # matched row: the JS panel/symbol (or the symbol a JS handler VA
    # resolves to, e.g. hud.js / SYSTEMMENU_WIRING) must appear in the
    # native handler symbol; the JS code/thunk/target VA is recorded in
    # the wiring detail (inquiry.js `code:` values are offset thunks whose
    # panel/symbol still matches exactly, so code alone never flags).
    # Counters are active-scoped: matchedBindings + unwiredActiveBindings
    # == distinct native ev1/3 keys on non-unported forms. Per-form fields
    # (jsMatchedBindings) count that form's own matches including a dead
    # census table (Form 16), which the active counters exclude.
    js_wiring, unresolved_wiring_tables = parse_extended_js_wiring(
        root, js_files, wiring)
    wiring_forms_detail: dict[str, dict] = {}
    wired_active_forms: list[int] = []
    unwired_active_forms: list[int] = []
    unported_forms: list[int] = []
    matched_bindings_total = 0
    unwired_active_bindings = 0
    unported_native_bindings = 0
    structural_forms = 0
    for fid in range(1, 77):
        meta = form_meta.get(fid, {})
        verdict = meta.get("verdict", "vm-engine")
        is_unported = verdict in ("dead", "data-only", "server-fed")
        native_by_key: dict[tuple, list] = {}
        for b in meta.get("merged", []):
            if b.get("eventKind") not in (1, 3) or b.get("regIndex") is None:
                continue
            native_by_key.setdefault(
                (b["regIndex"], b["eventKind"]), []).append(b)
        js_rows = js_wiring.get(fid, [])
        js_by_key: dict[tuple, list] = {}
        for r in js_rows:
            if r["event"] in (1, 3):
                js_by_key.setdefault((r["regIndex"], r["event"]), []).append(r)
        matched_keys = sorted(k for k in native_by_key if k in js_by_key)
        unwired_keys = sorted(k for k in native_by_key if k not in js_by_key)
        js_extra_keys = sorted(k for k in js_by_key if k not in native_by_key)
        if not native_by_key and not js_by_key:
            structural_forms += 1
        matched_detail: list[dict] = []
        symbol_mismatches: list[dict] = []
        for key in matched_keys:
            for jr in js_by_key[key]:
                per_jr: list[dict] = []
                sym_results: list = []
                for nb in native_by_key[key]:
                    handler_symbol = nb.get("handlerSymbol")
                    sym_ok = None
                    cand = jr.get("symbol") or jr.get("panel")
                    # Dead abstract bases resolve every slot to
                    # __cxa_pure_virtual: no symbol to match against
                    # (the JS table is a census decode), so stay unknown.
                    if cand and handler_symbol and \
                            handler_symbol != "__cxa_pure_virtual":
                        sym_ok = cand in handler_symbol or \
                            cand.split("/")[-1] in handler_symbol
                    if jr.get("handlerVa") is not None:
                        resolved = extractor.by_va.get(
                            jr["handlerVa"] & ~1)
                        handler_ok = bool(resolved) and \
                            resolved == handler_symbol
                        sym_ok = True if handler_ok else (
                            sym_ok if sym_ok is not None else handler_ok)
                    js_codes = [jr.get("code"), jr.get("thunk"),
                                jr.get("target"), jr.get("handlerVa")]
                    js_codes = [c for c in js_codes if isinstance(c, int)]
                    native_codes = []
                    if isinstance(nb.get("thunkVaInt"), int):
                        native_codes.append(nb["thunkVaInt"] & ~1)
                    if isinstance(nb.get("targetVa"), int):
                        native_codes.append(nb["targetVa"] & ~1)
                    code_ok = any((c & ~1) in native_codes
                                  for c in js_codes) \
                        if js_codes and native_codes else None
                    detail = {
                        "regIndex": key[0], "eventKind": key[1],
                        "jsPanel": jr.get("panel"),
                        "jsSymbol": jr.get("symbol"),
                        "jsTable": jr.get("table"),
                        "jsFile": jr.get("file"),
                        "jsCode": hexva(jr["code"])
                        if isinstance(jr.get("code"), int) else None,
                        "jsThunk": hexva(jr["thunk"])
                        if isinstance(jr.get("thunk"), int) else None,
                        "jsHandlerVa": hexva(jr["handlerVa"])
                        if isinstance(jr.get("handlerVa"), int) else None,
                        "nativeThunkVa": nb.get("thunkVa"),
                        "nativeHandlerSymbol": handler_symbol,
                        "nativeSourceSymbol": nb.get("sourceSymbol"),
                        "symbolMatches": sym_ok,
                        "codeMatches": code_ok,
                    }
                    per_jr.append(detail)
                    sym_results.append(sym_ok)
                matched_detail.extend(per_jr)
                if sym_results and all(s is False for s in sym_results):
                    symbol_mismatches.append(per_jr[0])
        unwired_detail = []
        for reg, ev in unwired_keys:
            for nb in native_by_key[(reg, ev)]:
                unwired_detail.append({
                    "regIndex": reg, "eventKind": ev,
                    "thunkVa": nb.get("thunkVa"), "slot": nb.get("slot"),
                    "handlerSymbol": nb.get("handlerSymbol"),
                    "sourceSymbol": nb.get("sourceSymbol"),
                })
        js_extra_detail = []
        for reg, ev in js_extra_keys:
            for jr in js_by_key[(reg, ev)]:
                js_extra_detail.append({
                    "regIndex": reg, "eventKind": ev,
                    "panel": jr.get("panel"), "symbol": jr.get("symbol"),
                    "code": hexva(jr["code"])
                    if isinstance(jr.get("code"), int) else None,
                    "thunk": hexva(jr["thunk"])
                    if isinstance(jr.get("thunk"), int) else None,
                    "handlerVa": hexva(jr["handlerVa"])
                    if isinstance(jr.get("handlerVa"), int) else None,
                    "file": jr.get("file"), "line": jr.get("line"),
                    "table": jr.get("table"),
                })
        is_js_wired = bool(js_rows)
        if is_unported:
            unported_native_bindings += len(native_by_key)
            if native_by_key:
                unported_forms.append(fid)
        else:
            matched_bindings_total += len(matched_keys)
            unwired_active_bindings += len(unwired_keys)
            if is_js_wired:
                wired_active_forms.append(fid)
            if unwired_keys:
                unwired_active_forms.append(fid)
        entry = forms_out[str(fid)]
        entry["jsWired"] = is_js_wired
        entry["jsWiringSources"] = sorted({r["file"] for r in js_rows})
        entry["jsMatchedBindings"] = len(matched_keys)
        entry["unwiredBindingCount"] = len(unwired_keys)
        wiring_forms_detail[str(fid)] = {
            "verdict": verdict,
            "unported": is_unported,
            "jsRows": js_rows,
            "nativeEv13Bindings": len(native_by_key),
            "matchedBindings": matched_detail,
            "matchedCount": len(matched_keys),
            "unwiredBindings": unwired_detail,
            "jsExtraBindings": js_extra_detail,
            "symbolMismatches": symbol_mismatches,
        }
        if is_unported:
            if unwired_keys:
                findings.add(
                    "info", "wiring_mismatch",
                    f"form {fid} ({verdict}): {len(native_by_key)} native "
                    f"OnConstruct event 1/3 bindings ({len(matched_keys)} "
                    f"matched in JS tables); form is intentionally "
                    f"unported ({verdict}) -- excluded from "
                    f"unwiredActiveBindings",
                    form_id=fid, native_va=meta.get("ocVa"),
                    expected={"bindings": len(native_by_key),
                              "matched": len(matched_keys)},
                    actual={"unwiredBindings": unwired_detail})
            continue
        if unwired_keys:
            js_sources = sorted({r["file"] for r in js_rows}) or \
                ["no JS wiring table"]
            findings.add(
                "warning", "wiring_mismatch",
                f"form {fid}: {len(unwired_keys)} of "
                f"{len(native_by_key)} native OnConstruct event 1/3 "
                f"bindings have no JS wiring row (matched "
                f"{len(matched_keys)} in {js_sources}); unwired reg:event "
                f"{[f'{r}:{e}' for r, e in unwired_keys]}",
                form_id=fid, native_va=meta.get("ocVa"),
                expected={"bindings": len(native_by_key),
                          "matched": len(matched_keys)},
                actual={"unwiredBindings": unwired_detail,
                        "unwiredRegEvents": [list(k) for k in unwired_keys]})
        # Forms 44/53/54 keep their stricter dedicated checks above; the
        # generic extra-row warning covers every other active form.
        if js_extra_keys and fid not in (44, 53, 54):
            findings.add(
                "warning", "wiring_mismatch",
                f"form {fid}: {len(js_extra_keys)} JS wiring row(s) have "
                f"no native event 1/3 binding "
                f"{[f'{r}:{e}' for r, e in js_extra_keys]}",
                form_id=fid, native_va=meta.get("ocVa"),
                expected={"nativeRegEvents": [list(k) for k in sorted(native_by_key)]},
                actual={"jsExtraBindings": js_extra_detail})
        if symbol_mismatches:
            findings.add(
                "warning", "wiring_mismatch",
                f"form {fid}: {len(symbol_mismatches)} JS wiring row(s) "
                f"whose panel/symbol does not match the native handler "
                f"symbol",
                form_id=fid, native_va=meta.get("ocVa"),
                actual={"mismatches": symbol_mismatches})
    if unresolved_wiring_tables:
        findings.add(
            "info", "wiring_mismatch",
            f"{len(unresolved_wiring_tables)} *WIRING* table(s) could not "
            f"be mapped to a form id (skipped, never guessed): "
            f"{unresolved_wiring_tables}",
            actual={"unresolvedTables": unresolved_wiring_tables})
    wiring_reconciliation = {
        "scope": "distinct (regIndex, eventKind in {1,3}) native keys from "
                 "merged base+driver OnConstruct bindings (regIndex not "
                 "None) vs union of structured JS wiring tables; summary "
                 "counters are active-scoped (dead/data-only/server-fed "
                 "excluded), per-form jsMatchedBindings is not",
        "wiredFormIds": sorted(js_wiring.keys()),
        "wiredActiveFormIds": wired_active_forms,
        "unwiredActiveFormIds": unwired_active_forms,
        "unportedFormIds": unported_forms,
        "unresolvedTables": unresolved_wiring_tables,
        "matchedBindings": matched_bindings_total,
        "unwiredActiveBindings": unwired_active_bindings,
        "forms": wiring_forms_detail,
    }

    # --- oob_sprite / oob_image ------------------------------------------
    sprite_refs, image_refs = extract_js_refs(js_files)
    for ref in sprite_refs:
        set_no, data_idx = ref["setNo"], ref["dataIdx"]
        if set_no < 0:
            findings.add("warning", "oob_sprite",
                         f"sprite set {set_no} is negative (sentinel?) via {ref['via']}",
                         js_file=ref["file"], js_line=ref["line"],
                         actual={"setNo": set_no, "dataIdx": data_idx})
            continue
        if set_no not in sprites.sets:
            findings.add("error", "oob_sprite",
                         f"sprite set {set_no} (via {ref['via']}) does not exist in sprite.png ({len(sprites.sets)} sets)",
                         js_file=ref["file"], js_line=ref["line"],
                         expected={"spriteSets": len(sprites.sets)},
                         actual={"setNo": set_no, "dataIdx": data_idx})
            continue
        if data_idx is None:
            continue
        expected_count = sprites.sets[set_no]["dataCount"]
        if data_idx < 0:
            findings.add("warning", "oob_sprite",
                         f"sprite dataIdx {data_idx} is negative (sentinel?) for set {set_no} via {ref['via']}",
                         js_file=ref["file"], js_line=ref["line"],
                         actual={"setNo": set_no, "dataIdx": data_idx})
        elif data_idx >= expected_count:
            findings.add("error", "oob_sprite",
                         f"sprite dataIdx {data_idx} >= spriteDatas.length {expected_count} for set {set_no} (via {ref['via']})",
                         js_file=ref["file"], js_line=ref["line"],
                         expected={"dataCount": expected_count},
                         actual={"setNo": set_no, "dataIdx": data_idx})
        elif ref.get("cutIdx") is not None:
            cuts = sprites.cut_counts(set_no)
            if cuts is not None and data_idx < len(cuts) \
                    and ref["cutIdx"] >= cuts[data_idx]:
                findings.add("error", "oob_sprite",
                             f"sprite cutIdx {ref['cutIdx']} >= cutCount {cuts[data_idx]} for set {set_no} data {data_idx}",
                             js_file=ref["file"], js_line=ref["line"],
                             expected={"cutCount": cuts[data_idx]},
                             actual={"setNo": set_no, "dataIdx": data_idx,
                                     "cutIdx": ref["cutIdx"]})
    for ref in image_refs:
        set_no, img_no = ref["setNo"], ref["imgNo"]
        if set_no < 0 or img_no < 0:
            findings.add("warning", "oob_image",
                         f"image reference ({set_no},{img_no}) is negative via {ref['via']}",
                         js_file=ref["file"], js_line=ref["line"],
                         actual={"setNo": set_no, "imgNo": img_no})
            continue
        if set_no not in image_sets:
            findings.add("error", "oob_image",
                         f"image set {set_no} (via {ref['via']}) missing from image-index.json ({len(image_sets)} sets)",
                         js_file=ref["file"], js_line=ref["line"],
                         expected={"imageSets": len(image_sets)},
                         actual={"setNo": set_no, "imgNo": img_no})
        elif img_no >= image_sets[set_no]:
            findings.add("error", "oob_image",
                         f"image imgNo {img_no} >= images.length {image_sets[set_no]} for set {set_no} (via {ref['via']})",
                         js_file=ref["file"], js_line=ref["line"],
                         expected={"imageCount": image_sets[set_no]},
                         actual={"setNo": set_no, "imgNo": img_no})

    # --- hydration_hidden_mismatch ---------------------------------------
    banks = parse_hydration_banks(js_files)
    for bank in banks:
        fid = bank["formId"]
        form = forms.get(fid)
        meta = form_meta.get(fid, {})
        if form is None:
            continue
        reg_count = len(form["regOrder"])
        if len(bank["panels"]) > len(form["flat"]):
            findings.add("error", "hydration_hidden_mismatch",
                         f"form {fid}: hydration names {len(bank['panels'])} panels but the binary tree has only {len(form['flat'])} controls",
                         form_id=fid, native_va=meta.get("ocVa"),
                         js_file=bank["file"], js_line=bank["line"],
                         expected={"controlsMax": len(form["flat"])},
                         actual={"panels": len(bank["panels"])})
        for m in re.finditer(r"\b(?:regIndex|reg)\s*:\s*(\d+)", bank["rawText"]):
            reg = int(m.group(1))
            if reg >= reg_count:
                findings.add("error", "hydration_hidden_mismatch",
                             f"form {fid}: hydration regIndex {reg} >= regOrder.length {reg_count}",
                             form_id=fid, native_va=meta.get("ocVa"),
                             js_file=bank["file"], js_line=bank["line"],
                             expected={"regOrderLength": reg_count},
                             actual={"regIndex": reg})
        for hide_set in bank["hideSets"]:
            if hide_set not in sprites.sets:
                findings.add("warning", "hydration_hidden_mismatch",
                             f"form {fid}: hideSets entry {hide_set} does not exist in sprite.png",
                             form_id=fid, native_va=meta.get("ocVa"),
                             js_file=bank["file"], js_line=bank["line"],
                             actual={"hideSet": hide_set})
        parents = meta.get("parents", {})
        shown_direct = {v["regIndex"] for v in meta.get("vis", [])
                        if v["kind"] == "show" and v["visible"] == 1
                        and v["regIndex"] is not None}
        shown_childs = meta.get("showChildsRegs", set())

        def control_shown(ctl):
            cur = ctl
            while cur is not None:
                if cur["regIndex"] is not None and (
                        cur["regIndex"] in shown_direct
                        or cur["regIndex"] in shown_childs):
                    return True
                cur = parents.get(id(cur))
            return False

        hidden_entries = []
        for entry in bank["sprites"]:
            set_no, data_idx = entry["setNo"], entry["dataIdx"]
            matches = [c for c in form["flat"]
                       if c["spriteSetId"] == set_no
                       and c["spriteIndex"] == data_idx
                       and isinstance(set_no, int) and set_no >= 0]
            if not matches:
                findings.add("warning", "hydration_hidden_mismatch",
                             f"form {fid}: hydration sprite {set_no}:{data_idx} matches no native control in the form tree (tree hydration never binds it; direct-paint overlay or stale entry)",
                             form_id=fid, native_va=meta.get("ocVa"),
                             js_file=bank["file"], js_line=entry["line"],
                             expected={"nativeSprite": f"{set_no}:{data_idx}"},
                             actual={"setNo": set_no, "dataIdx": data_idx,
                                     "panel": entry.get("panel")})
                continue
            hidden_regs = [c["regIndex"] for c in matches
                           if c["effectiveHidden"] and not control_shown(c)]
            if hidden_regs:
                hidden_entries.append({
                    "setNo": set_no, "dataIdx": data_idx,
                    "hiddenRegs": hidden_regs, "line": entry["line"],
                })
        if hidden_entries:
            # One aggregate warning per bank: the bank forces binary-hidden
            # leaves visible, which is the port's rest-page mechanism. The
            # static OnConstruct-only extraction cannot prove the runtime
            # reveal (driver StartUp/OnDraw/__ChangeVisible paths), so this
            # is a proof gap, not a proven mismatch: every entry above was
            # still required to bind a native control exactly (no-match
            # entries are flagged individually as warnings).
            findings.add("warning", "hydration_hidden_mismatch",
                         f"form {fid}: hydration bank forces {len(hidden_entries)} binary-hidden (0x8000) sprite leaves visible with no Show(1) proof in extracted OnConstruct visibility (runtime reveal not statically proven)",
                         form_id=fid, native_va=meta.get("ocVa"),
                         js_file=bank["file"], js_line=bank["line"],
                         expected={"shownInOnConstruct": "per-entry"},
                         actual={"hiddenEntries": hidden_entries})

    errors, warnings, by_category = findings.counts()
    return {
        "format": "rop5-static-contract-v1",
        "summary": {
            "formsParsed": len(forms),
            "spriteSets": len(sprites.sets),
            "imageSets": len(image_sets),
            "onConstructFunctions": len(extractor.oc_rows),
            "extractedBindings": total_raw_bindings,
            "wiredForms": len(wired_active_forms),
            "matchedBindings": matched_bindings_total,
            "unwiredActiveBindings": unwired_active_bindings,
            "jsWiredForms": len(js_wiring),
            "jsWiringRows": sum(len(v) for v in js_wiring.values()),
            "unportedBindings": unported_native_bindings,
            "structuralForms": structural_forms,
            "errorCount": errors,
            "warningCount": warnings,
            "byCategory": by_category,
        },
        "forms": forms_out,
        "wiring": wiring_reconciliation,
        "findings": findings.items,
    }


def print_summary(report: dict, out_path) -> None:
    s = report["summary"]
    print("rop5-static-contract-v1")
    print("formsParsed=%d spriteSets=%d imageSets=%d onConstructFunctions=%d "
          "extractedBindings=%d" % (
              s["formsParsed"], s["spriteSets"], s["imageSets"],
              s["onConstructFunctions"], s["extractedBindings"]))
    print("errors=%d warnings=%d byCategory=%s" % (
        s["errorCount"], s["warningCount"],
        json.dumps(s["byCategory"], sort_keys=True)))
    print("wiring: wiredForms=%d matchedBindings=%d "
          "unwiredActiveBindings=%d jsWiredForms=%d jsWiringRows=%d "
          "unportedBindings=%d structuralForms=%d" % (
              s.get("wiredForms", 0), s.get("matchedBindings", 0),
              s.get("unwiredActiveBindings", 0), s.get("jsWiredForms", 0),
              s.get("jsWiringRows", 0), s.get("unportedBindings", 0),
              s.get("structuralForms", 0)))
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
                sum(1 for x in report["findings"] if x["severity"] != "info") - shown))
            break
    if out_path is not None:
        print("report written to %s" % out_path)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="RoP5 static binary contract extractor / verifier")
    parser.add_argument(
        "--out", nargs="?", const=".analysis/rop5/parity/static-contract-report.json",
        default=None, metavar="PATH",
        help="write UTF-8 indented JSON report (default path when flag "
             "given without a value)")
    parser.add_argument("--json", action="store_true",
                        help="print full JSON report to stdout")
    parser.add_argument("--check", action="store_true",
                        help="exit 1 iff summary.errorCount > 0")
    args = parser.parse_args(argv)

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
