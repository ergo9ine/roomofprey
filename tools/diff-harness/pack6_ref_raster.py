#!/usr/bin/env python3
"""Deterministic offline software reference rasterizer for Pack 6.

Renders ``rop6-draw-trace-v1`` draw traces (1280x768) over the real shipped
``public/assets6/`` binary containers (``ftt\\0`` image sets, sprite set
blobs, costume blobs, banner PNGs) and the real FreeType 2 font
(``NanumBarunGothic.ttf``, both font slots) into RGBA PNGs, using only
Pillow, NumPy, freetype-py and the stdlib ``lzma`` module. Includes an
exact pixel/SSIM comparator (``--compare``) and an offline ``--self-test``.

Asset decoding mirrors ``src/platform/primitives/ftt-container.js``;
Pack 6 font slots / palette / tag parsing mirror
``src/packs/rop6/render/text.js``; sprite ``imageSetNo`` resolution mirrors
``src/packs/rop6/render/sprite.js`` (u32le @ +4 of the sprite set blob).
Blend normalization mirrors ``tools/diff-harness/pack6_ui_guest.py``
(``_blend_fields``) and the Pack 5 reference rasterizer.

Usage:
  pack6_ref_raster.py --trace <trace.json> --out-dir <dir>
  pack6_ref_raster.py --compare <pngA> <pngB> [--region x,y,w,h] [--diff-out <diff.png>]
  pack6_ref_raster.py --self-test
"""
from __future__ import annotations

import argparse
import base64
import json
import lzma
import math
import re
import struct
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _ensure_runtime_imports() -> None:
    """Make the repo ``.venv`` site-packages importable when Python is
    launched without activating the venv (``node scripts/run-python.mjs``
    runs a bare Python 3.14). Mirrors ``pack6_ui_oracle.py``."""
    candidates = [ROOT / ".venv" / "Lib" / "site-packages"]
    lib_dir = ROOT / ".venv" / "lib"
    if lib_dir.is_dir():
        candidates.extend(sorted(lib_dir.glob("python*/site-packages")))
    for candidate in candidates:
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


_ensure_runtime_imports()

import freetype  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

# --------------------------------------------------------------------------
# Wire constants (ftt-container.js)
# --------------------------------------------------------------------------

FTT_MAGIC = 0x00747466
FTT_HEADER_SIZE = 12
FTT_CODEC_RAW = 0
FTT_CODEC_LZMA = 6
FTT_CHECKSUM_BIT = 0x80
FTT_CHECKSUM_XOR = 0xCA953DE7
FTT_LZMA_FRAMING_SIZE = 13

FMT_RGB565 = 1
FMT_RGBA = 8
IMGFLAG_TRANSPARENT = 0x800
IMGFLAG_ALPHA_PLANE = 0x4000
ATLASFLAG_FORCE_RGBA = 0x1000
MAGENTA_565 = 0xF81F
NO_ATLAS = 0xFFFFFFFF

# Pack 6 text-tag palette (ROP6_TEXT_PALETTE in src/packs/rop6/render/text.js).
ROP6_TEXT_PALETTE = [
    '#ffffff', '#000000', '#887734', '#daac1e', '#665a5a',
    '#860000', '#a56f28', '#bdbbac', '#295e87', '#818b57',
]

_LUT5 = np.array([round(i * 255 / 31) for i in range(32)], dtype=np.uint8)
_LUT6 = np.array([round(i * 255 / 63) for i in range(64)], dtype=np.uint8)

# Canonical Pack 6 font slots (ROP6_FONT_SLOTS in text.js): slot 0 is
# 38px / height 45 / baseline (ascent) 33 / letter_space 1.0; slot 1 is
# 28px / height 33 / baseline 24 / letter_space 0.0 with a fixed space
# advance of 32/4 = 8.0px. Both slots use NanumBarunGothic.ttf.
ROP6_FONT_SLOTS = [
    {'slot': 0, 'size': 38, 'height': 45, 'baseline': 33, 'letter_space': 1.0},
    {'slot': 1, 'size': 28, 'height': 33, 'baseline': 24, 'letter_space': 0.0,
     'space_advance': 8.0},
]
_FONT_BASELINE = {(0, 38): 33, (1, 28): 24}
_FONT_HEIGHT = {(0, 38): 45, (1, 28): 33}
_FONT_LETTER_SPACE = {0: 1.0, 1: 0.0}
_FONT_DEFAULT_SIZE = {0: 38, 1: 28}

# ScreenRateMenu background set (ROP6_SCREENRATE_BG_SET in
# src/packs/rop6/render/screen-rate-painter.js; SET_07 row 104 "465").
ROP6_SCREENRATE_BG_SET = 465

# MainMenu banner files (ROP6_MAINMENU_BANNER_FILES in
# src/packs/rop6/render/main-menu-painter.js).
ROP6_MAINMENU_BANNER_FILES = {
    0: 'banners/epi_0.png',
    1: 'banners/shop_0.png',
    2: 'banners/movie_0.png',
}

# Proven native (-1, -1) external/string-loaded image resolutions (see
# ReferenceRasterizer.render_image_like): keyed by the exact destination
# rect the Unicorn trace recorded for that form.
_PROVEN_BANNER_RECTS = {
    (20, 228, 453, 224): 'epi_0.png',
    (20, 459, 453, 224): 'shop_0.png',
    (25, 396, 551, 99): 'movie_0.png',
}
_PROVEN_SCREENRATE_BG_RECT = (0, 0, 1280, 768)

# CollectionMenu (form 21) SBar body slice: the native tracer emits the
# scrollbar track body between the set-96 caps (96:0 upper @y131,
# 96:2 lower @y671) as a (-1, -1) image op at (1230, 140, 34, 8) with
# srcRect [0, 1, 34, 8]. Sprite set 96 resolves to image set 108, whose
# img 1 is the 34x10 track-body tile that srcRect slices (rows 1..8).
_PROVEN_COLLECTION_SBAR_BODY_RECT = (1230, 140, 34, 8)
_PROVEN_COLLECTION_SBAR_BODY_SRC = [0, 1, 34, 8]
_COLLECTION_SBAR_BODY_IMAGE_SET = 108
_COLLECTION_SBAR_BODY_IMG = 1


# --------------------------------------------------------------------------
# Small numeric / parsing helpers
# --------------------------------------------------------------------------

def _u16(data: bytes, off: int) -> int:
    if off < 0 or off + 2 > len(data):
        raise ValueError(f'u16 read past EOF at {off} (len {len(data)})')
    return data[off] | (data[off + 1] << 8)


def _u32(data: bytes, off: int) -> int:
    if off < 0 or off + 4 > len(data):
        raise ValueError(f'u32 read past EOF at {off} (len {len(data)})')
    return int.from_bytes(data[off:off + 4], 'little')


def _rint(v: float) -> int:
    """Round half up (JS Math.round semantics for our coordinate domain)."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 0
    if not math.isfinite(f):
        return 0
    return int(math.floor(f + 0.5))


def _as_int(v):
    """Truncating int coercion (diff-harness finiteIntValue); None on miss."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float):
        return int(v) if math.isfinite(v) else None
    if isinstance(v, str):
        s = v.strip()
        if s and re.fullmatch(r'-?\d+(?:\.\d+)?', s):
            return int(float(s))
    return None


def _num_list(v, n: int):
    """First n finite numeric entries of a sequence as floats, else None."""
    if not isinstance(v, (list, tuple)) or len(v) < n:
        return None
    out = []
    for item in v[:n]:
        if isinstance(item, bool):
            return None
        try:
            f = float(item)
        except (TypeError, ValueError):
            return None
        if not math.isfinite(f):
            return None
        out.append(f)
    return out


def _alpha_of(v) -> float:
    """Op alpha -> 0..1. Traces carry 0..255; float fractions <=1 pass through."""
    if v is None:
        return 1.0
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, float) and 0.0 <= v <= 1.0:
        return v
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 1.0
    if not math.isfinite(f):
        return 1.0
    return min(1.0, max(0.0, f / 255.0))


def _parse_color(v):
    """Parse #rrggbb / #aarrggbb / rgb(...) / rgba(...) / int / [r,g,b(,a)].

    Returns an (r, g, b, a) tuple of ints 0..255, or None when unparsable.
    """
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, int):
        u = v & 0xFFFFFFFF
        if u > 0xFFFFFF:
            return ((u >> 16) & 0xFF, (u >> 8) & 0xFF, u & 0xFF, (u >> 24) & 0xFF)
        return ((u >> 16) & 0xFF, (u >> 8) & 0xFF, u & 0xFF, 255)
    if isinstance(v, (list, tuple)):
        if len(v) < 3:
            return None
        rgb = []
        for item in v[:3]:
            try:
                f = float(item)
            except (TypeError, ValueError):
                return None
            rgb.append(_rint(f * 255.0) if 0.0 <= f <= 1.0 and isinstance(item, float) else int(f))
        a = 255
        if len(v) >= 4:
            try:
                fa = float(v[3])
                a = _rint(fa * 255.0) if isinstance(v[3], float) and fa <= 1.0 else int(fa)
            except (TypeError, ValueError):
                return None
        return (min(255, max(0, rgb[0])), min(255, max(0, rgb[1])),
                min(255, max(0, rgb[2])), min(255, max(0, a)))
    if isinstance(v, dict):
        keys = (('r', 'red'), ('g', 'green'), ('b', 'blue'), ('a', 'alpha'))
        vals = []
        for group in keys[:3]:
            hit = next((v[k] for k in group if k in v), None)
            if hit is None:
                return None
            vals.append(int(float(hit)))
        a = 255
        hit = next((v[k] for k in keys[3] if k in v), None)
        if hit is not None:
            a = int(float(hit))
        return (vals[0] & 0xFF, vals[1] & 0xFF, vals[2] & 0xFF, a & 0xFF)
    if not isinstance(v, str):
        return None
    s = v.strip().lower()
    if not s:
        return None
    named = {'white': (255, 255, 255, 255), 'black': (0, 0, 0, 255),
             'transparent': (0, 0, 0, 0), 'red': (255, 0, 0, 255),
             'green': (0, 128, 0, 255), 'blue': (0, 0, 255, 255)}
    if s in named:
        return named[s]
    if s.startswith('#'):
        h = s[1:]
        if not re.fullmatch(r'[0-9a-f]+', h):
            return None
        try:
            if len(h) == 3:
                return tuple(int(c * 2, 16) for c in h) + (255,)
            if len(h) == 4:
                r, g, b, a = (int(c * 2, 16) for c in h)
                return (r, g, b, a)
            if len(h) == 6:
                return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
            if len(h) == 8:  # #aarrggbb (alpha first, per trace contract)
                return (int(h[2:4], 16), int(h[4:6], 16), int(h[6:8], 16), int(h[0:2], 16))
        except ValueError:
            return None
        return None
    m = re.fullmatch(r'rgba?\(([^)]*)\)', s)
    if m:
        parts = [p.strip() for p in m.group(1).split(',')]
        if len(parts) < 3:
            return None
        try:
            rgb = []
            for p in parts[:3]:
                if p.endswith('%'):
                    rgb.append(_rint(float(p[:-1]) * 255.0 / 100.0))
                else:
                    rgb.append(int(float(p)))
            a = 255
            if len(parts) >= 4:
                fa = float(parts[3])
                a = _rint(fa * 255.0) if fa <= 1.0 else int(fa)
            return tuple(min(255, max(0, c)) for c in rgb) + (min(255, max(0, a)),)
        except ValueError:
            return None
    if re.fullmatch(r'-?\d+', s):
        return _parse_color(int(s))
    return None


def _color_rgb(v, default=None):
    c = _parse_color(v)
    if c is None:
        return default
    return (c[0], c[1], c[2])


# --------------------------------------------------------------------------
# Blend normalization (pack6_ui_guest._blend_fields) + blend math
# --------------------------------------------------------------------------

_BLEND_FLAG_BITS = [
    (0x400000, 'hard-light'), (0x20000, 'color-dodge'), (0x1000, 'screen'),
    (0x400, 'lighter'), (0x10, 'multiply'),
]
_BLEND_EXACT_NUMERIC = {
    0: 'source-over', 256: 'source-over', 512: 'source-over',
    640: 'source-over', 768: 'source-over',
    16: 'multiply', 144: 'multiply',
    0x400: 'lighter', 0x1000: 'screen',
    0x20000: 'color-dodge', 0x400000: 'hard-light',
    0x8000: 'overlay',
}
_BLEND_ALIASES = {
    'source-over': 'source-over', 'sourceover': 'source-over',
    'src-over': 'source-over', 'normal': 'source-over', 'none': 'source-over',
    'multiply': 'multiply', 'lighter': 'lighter', 'add': 'lighter',
    'addition': 'lighter', 'additive': 'lighter', 'screen': 'screen',
    'overlay': 'overlay', 'color-dodge': 'color-dodge',
    'color-burn': 'color-burn', 'hard-light': 'hard-light',
    'vivid-light': 'vivid-light', 'soft-light': 'soft-light',
    'darken': 'darken', 'lighten': 'lighten', 'difference': 'difference',
    'saturation': 'saturation', 'exclusion': 'exclusion',
    'linear-light': 'linear-light', 'pin-light': 'pin-light',
    'hue': 'hue', 'color': 'color', 'luminosity': 'luminosity',
}


def normalize_blend(value) -> str:
    if value is None:
        return 'source-over'
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, (int, float)):
        if not math.isfinite(float(value)):
            return str(value)
        iv = int(value)  # trunc toward zero, JS Math.trunc
        if iv in _BLEND_EXACT_NUMERIC:
            return _BLEND_EXACT_NUMERIC[iv]
        u = (iv & ~0x8000) & 0xFFFFFFFF
        for bit, mode in _BLEND_FLAG_BITS:
            if u & bit:
                return mode
        if u == 0:
            return 'source-over'
        return f'numeric:{iv}'
    if isinstance(value, str):
        s = value.strip().lower()
        if s == '':
            return 'source-over'
        if re.fullmatch(r'-?\d+(?:\.\d+)?', s):
            return normalize_blend(float(s))
        key = re.sub(r'\s+', '-', s.replace('_', '-'))
        if key in _BLEND_ALIASES:
            return _BLEND_ALIASES[key]
        squashed = key.replace('-', '')
        if squashed in _BLEND_ALIASES:
            return _BLEND_ALIASES[squashed]
        return key
    if isinstance(value, dict):
        for k in ('mode', 'name', 'blend', 'value', 'globalCompositeOperation'):
            if k in value:
                return normalize_blend(value[k])
        return json.dumps(value, sort_keys=True).lower()
    return str(value).lower()


def _op_blend(op) -> str:
    raw = op.get('blend')
    if raw is None:
        raw = op.get('rawBlend')
    return normalize_blend(raw)


def vivid_light_channel(base: float, blend: float) -> float:
    """Photoshop vivid-light channel (rop6VividLightChannel)."""
    b = min(1.0, max(0.0, float(base)))
    s = min(1.0, max(0.0, float(blend)))
    if s <= 0.5:
        denom = 2.0 * s
        return 0.0 if denom <= 0 else min(1.0, max(0.0, 1.0 - (1.0 - b) / denom))
    inv = 2.0 * (1.0 - s)
    return 1.0 if inv <= 0 else min(1.0, max(0.0, b / inv))


def _vivid_array(cb: np.ndarray, cs: np.ndarray) -> np.ndarray:
    b = np.clip(cb, 0.0, 1.0)
    s = np.clip(cs, 0.0, 1.0)
    denom = 2.0 * s
    safe_low = np.where(denom <= 0.0, 1.0, denom)
    low = np.clip(1.0 - (1.0 - b) / safe_low, 0.0, 1.0)
    low = np.where(denom <= 0.0, 0.0, low)
    inv = 2.0 * (1.0 - s)
    safe_high = np.where(inv <= 0.0, 1.0, inv)
    high = np.clip(b / safe_high, 0.0, 1.0)
    high = np.where(inv <= 0.0, 1.0, high)
    return np.where(s <= 0.5, low, high)


def _blend_rgb(mode: str, cb: np.ndarray, cs: np.ndarray) -> np.ndarray:
    """Separable blend function B(Cb, Cs); 'lighter' handled by caller."""
    if mode == 'multiply':
        return cb * cs
    if mode == 'screen':
        return 1.0 - (1.0 - cb) * (1.0 - cs)
    if mode == 'overlay':
        return np.where(cb <= 0.5, 2.0 * cb * cs, 1.0 - 2.0 * (1.0 - cb) * (1.0 - cs))
    if mode == 'hard-light':
        return np.where(cs <= 0.5, 2.0 * cb * cs, 1.0 - 2.0 * (1.0 - cb) * (1.0 - cs))
    if mode == 'color-dodge':
        denom = np.where(cs >= 1.0, 1.0, 1.0 - cs)
        return np.where(cs >= 1.0, 1.0, np.clip(cb / denom, 0.0, 1.0))
    if mode == 'color-burn':
        denom = np.where(cs <= 0.0, 1.0, cs)
        return np.where(cs <= 0.0, 0.0, np.clip(1.0 - (1.0 - cb) / denom, 0.0, 1.0))
    if mode == 'vivid-light':
        return _vivid_array(cb, cs)
    if mode == 'difference':
        return np.abs(cb - cs)
    if mode == 'darken':
        return np.minimum(cb, cs)
    if mode == 'lighten':
        return np.maximum(cb, cs)
    return cs  # source-over and every unknown mode


def _flip_bits(flip) -> int:
    """flip True/int -> bit0 horizontal, bit1 vertical."""
    if flip is True:
        return 1
    if isinstance(flip, bool):
        return 0
    if isinstance(flip, (int, float)):
        if isinstance(flip, float) and not math.isfinite(flip):
            return 0
        v = int(flip)
        return (1 if v & 1 else 0) | (2 if v & 2 else 0)
    if isinstance(flip, str):
        s = flip.strip().lower()
        if re.fullmatch(r'-?\d+(?:\.\d+)?', s):
            return _flip_bits(int(float(s)))
        if s in ('true', '1', 'h', 'horizontal', 'x'):
            return 1
        if s in ('v', 'vertical', 'y'):
            return 2
        if s in ('both', 'hv', 'xy'):
            return 3
    return 0


def _tint_rgb(tint):
    """ABGR tint -> (tr, tg, tb). Ints are 0xAABBGGRR; strings/lists are RGB."""
    if tint is None or isinstance(tint, bool):
        return None
    if isinstance(tint, int):
        u = tint & 0xFFFFFFFF
        return (u & 0xFF, (u >> 8) & 0xFF, (u >> 16) & 0xFF)
    if isinstance(tint, float) and math.isfinite(tint):
        return _tint_rgb(int(tint))
    if isinstance(tint, str):
        return _color_rgb(tint)
    if isinstance(tint, (list, tuple)):
        return _color_rgb(list(tint))
    if isinstance(tint, dict):
        for k in ('rgb', 'color', 'value'):
            if k in tint:
                return _tint_rgb(tint[k])
        return _color_rgb(tint)
    return None


def _clip_rect(op):
    c = _num_list(op.get('clip'), 4)
    if c is None:
        return None
    return (_rint(c[0]), _rint(c[1]), _rint(c[2]), _rint(c[3]))


def _rect_clipped_empty(canvas, dx: int, dy: int, w: int, h: int, clip) -> bool:
    """True when a validated destination rect intersects neither the clip
    rectangle (if any) nor the canvas. A valid draw clipped entirely away
    is rendered-but-invisible, not a skipped op."""
    ch, cw = canvas.shape[0], canvas.shape[1]
    x0, y0, x1, y1 = dx, dy, dx + w, dy + h
    if clip is not None:
        x0 = max(x0, clip[0])
        y0 = max(y0, clip[1])
        x1 = min(x1, clip[0] + clip[2])
        y1 = min(y1, clip[1] + clip[3])
    x0 = max(x0, 0)
    y0 = max(y0, 0)
    x1 = min(x1, cw)
    y1 = min(y1, ch)
    return x1 <= x0 or y1 <= y0


# --------------------------------------------------------------------------
# ftt container parsing (mirrors ftt-container.js)
# --------------------------------------------------------------------------

def _parse_chunk(data: bytes, at: int, parent_end: int, depth: int) -> dict:
    if depth > 32:
        raise ValueError(f'ftt: chunk nesting deeper than 32 at {at}')
    if at + 4 > parent_end:
        raise ValueError(f'ftt: tag past parent end at {at}')
    typ = data[at]
    b1 = data[at + 1]
    count = _u16(data, at + 2)
    if typ == 0:  # DIR
        table_at = at + 4
        base = table_at + count * 4
        if base > parent_end:
            raise ValueError(f'ftt: dir table overruns parent at {at}')
        offsets = [_u32(data, table_at + i * 4) for i in range(count)]
        children = []
        for i, off in enumerate(offsets):
            cat = base + off
            end = base + offsets[i + 1] if i + 1 < count else parent_end
            if cat < base or cat >= parent_end or end < cat or end > parent_end:
                raise ValueError(f'ftt: dir child span [{cat},{end}) bad at {at}')
            children.append(_parse_chunk(data, cat, end, depth + 1))
        return {'type': 0, 'b1': b1, 'count': count, 'offset': at,
                'children': children, 'file': None}
    if typ == 1:  # FILE
        if at + 12 > parent_end:
            raise ValueError(f'ftt: file header past parent end at {at}')
        lo = _u32(data, at + 4)
        hi = _u32(data, at + 8)
        return {'type': 1, 'b1': b1, 'count': count, 'offset': at, 'children': None,
                'file': {'lo': lo, 'hi': hi, 'codec': lo & 0x7F,
                         'compSize': lo >> 8, 'outSize': hi,
                         'hasChecksum': bool(lo & FTT_CHECKSUM_BIT),
                         'payloadAt': at + 12}}
    raise ValueError(f'ftt: bad tag type 0x{typ:02x} at {at}')


def _parse_container(data: bytes) -> dict:
    if len(data) < FTT_HEADER_SIZE + 4:
        raise ValueError(f'ftt: container only {len(data)} bytes')
    header = {'magic': _u32(data, 0), 'variant': _u32(data, 4),
              'totalSize': _u32(data, 8)}
    root = _parse_chunk(data, FTT_HEADER_SIZE, len(data), 0)
    if root['type'] != 0:
        raise ValueError('ftt: root chunk is not a dir')
    root['header'] = header
    return root


def _fold_checksum(buf: bytes, byte_len: int) -> int:
    n = (byte_len + 3) & ~3
    if n <= 0:
        return FTT_CHECKSUM_XOR
    padded = bytes(buf[:n])
    if len(padded) < n:
        padded += b'\x00' * (n - len(padded))
    words = np.frombuffer(padded, dtype='<u4')
    acc = int(np.bitwise_xor.reduce(words)) if words.size else 0
    return (acc ^ FTT_CHECKSUM_XOR) & 0xFFFFFFFF


def _verify_checksum(data: bytes, f: dict, decoded: bytes) -> None:
    if not f['hasChecksum']:
        return
    if f['codec'] == FTT_CODEC_RAW:
        computed = _fold_checksum(decoded, f['outSize'])
        stored_at = f['payloadAt'] + f['outSize']
    else:
        n4 = (f['compSize'] + 3) & ~3
        computed = _fold_checksum(data[f['payloadAt']:f['payloadAt'] + n4], f['compSize'])
        stored_at = f['payloadAt'] + n4
    stored = _u32(data, stored_at)
    if stored != computed:
        raise ValueError(
            f'ftt: checksum @{stored_at} computed 0x{computed:08x} != stored 0x{stored:08x}')


def _lzma_decompress(stream: bytes, out_size: int, dict_size: int) -> bytes:
    if out_size <= 0:
        return b''
    ds = dict_size if dict_size >= 4096 else 4096
    filt = [{'id': lzma.FILTER_LZMA1, 'dict_size': ds, 'lc': 0, 'lp': 0, 'pb': 0}]
    dec = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=filt)
    out = dec.decompress(stream, out_size)
    while len(out) < out_size and not dec.eof:
        chunk = dec.decompress(b'', out_size - len(out))
        if not chunk:
            break
        out += chunk
    return out


def _decode_entry(data: bytes, entry: dict) -> bytes:
    f = entry['file']
    if f is None:
        raise ValueError('ftt: dir entry has no payload')
    codec = f['codec']
    payload_at = f['payloadAt']
    if codec == FTT_CODEC_RAW:
        need = f['outSize']
        if payload_at + need > len(data):
            raise ValueError('ftt: raw payload overruns container')
        decoded = bytes(data[payload_at:payload_at + need])
        _verify_checksum(data, f, decoded)
        return decoded
    if codec == FTT_CODEC_LZMA:
        comp = f['compSize']
        if comp < FTT_LZMA_FRAMING_SIZE:
            raise ValueError('ftt: lzma compSize smaller than framing')
        if payload_at + comp > len(data):
            raise ValueError('ftt: lzma payload overruns container')
        props = data[payload_at]
        dict_size = _u32(data, payload_at + 1)
        framing_out = _u32(data, payload_at + 5)
        reserved = _u32(data, payload_at + 9)
        if props != 0x00:
            raise ValueError(f'ftt: lzma props 0x{props:02x} (want 0x00)')
        if framing_out != f['outSize']:
            raise ValueError('ftt: lzma framing outSize != header outSize')
        if reserved != 0:
            raise ValueError('ftt: lzma framing reserved nonzero')
        stream = bytes(data[payload_at + FTT_LZMA_FRAMING_SIZE:payload_at + comp])
        try:
            decoded = _lzma_decompress(stream, f['outSize'], dict_size)
        except lzma.LZMAError as exc:
            raise ValueError(f'ftt: lzma decode failed: {exc}') from exc
        if len(decoded) != f['outSize']:
            raise ValueError(
                f'ftt: lzma produced {len(decoded)} bytes, want {f["outSize"]}')
        _verify_checksum(data, f, decoded)
        return decoded
    raise ValueError(f'ftt: unsupported codec {codec}')


def _image_byte_length(img: dict) -> int:
    if img['format'] == FMT_RGBA:
        return img['w'] * img['h'] * 4
    if img['format'] == FMT_RGB565:
        return img['w'] * img['h'] * (3 if (img['flags'] & IMGFLAG_ALPHA_PLANE) else 2)
    raise ValueError(f"ftt: unproven pixel format {img['format']}")


def _decode_image_rgba(img: dict, payload: bytes, atlas_flags) -> np.ndarray:
    w, h, fmt, flags = img['w'], img['h'], img['format'], img['flags']
    if w <= 0 or h <= 0:
        raise ValueError(f'ftt: zero-area image {w}x{h}')
    n = w * h
    if fmt == FMT_RGBA:
        if len(payload) != n * 4:
            raise ValueError('ftt: RGBA slice length mismatch')
        return np.frombuffer(payload, dtype=np.uint8).reshape(h, w, 4).copy()
    if fmt != FMT_RGB565:
        raise ValueError(f'ftt: unproven pixel format {fmt}')
    has_alpha = bool(flags & IMGFLAG_ALPHA_PLANE)
    need = n * 3 if has_alpha else n * 2
    if len(payload) != need:
        raise ValueError('ftt: RGB565 slice length mismatch')
    vals = np.frombuffer(payload[:2 * n], dtype='<u2')
    out = np.empty((n, 4), dtype=np.uint8)
    out[:, 0] = _LUT5[(vals >> 11) & 31]
    out[:, 1] = _LUT6[(vals >> 5) & 63]
    out[:, 2] = _LUT5[vals & 31]
    if has_alpha:
        out[:, 3] = np.frombuffer(payload[2 * n:3 * n], dtype=np.uint8)
    else:
        keyed = bool(flags & IMGFLAG_TRANSPARENT) or (
            atlas_flags is not None and bool(atlas_flags & ATLASFLAG_FORCE_RGBA))
        if keyed:
            out[:, 3] = np.where(vals == MAGENTA_565, 0, 255).astype(np.uint8)
        else:
            out[:, 3] = 255
    return out.reshape(h, w, 4)


def _default_root() -> Path:
    here = Path(__file__).resolve()
    for cand in (here.parents[2], here.parents[1], Path.cwd()):
        if (cand / 'public' / 'assets6' / 'containers' / 'image.png').is_file() \
                and (cand / 'public' / 'assets6' / 'image-index.json').is_file():
            return cand
    return here.parents[2]


class Pack6AssetStore:
    """Lazy dict-cached access to shipped Pack 6 binary image containers."""

    def __init__(self, root=None):
        self.root = Path(root) if root is not None else _default_root()
        self.assets6 = self.root / 'public' / 'assets6'
        self.assets5 = self.assets6  # pack5-shaped alias (assets6 tree)
        self._image_cache: dict = {}
        self._sprite_cache: dict = {}
        self._container_bytes: dict = {}
        self._container_roots: dict = {}
        self._child_cache: dict = {}
        self._blob_cache: dict = {}
        self._placements_cache: dict = {}
        self._banner_cache: dict = {}
        self._costume_cache: dict = {}
        self._index = None  # (mappings dict, sets list)
        self._json_index = None

    # -- container plumbing -------------------------------------------------
    def _container_data(self, filename: str) -> bytes:
        if filename not in self._container_bytes:
            path = self.assets6 / 'containers' / filename
            with path.open('rb') as fh:
                self._container_bytes[filename] = fh.read()
        return self._container_bytes[filename]

    def _container_root(self, filename: str) -> dict:
        if filename not in self._container_roots:
            self._container_roots[filename] = _parse_container(
                self._container_data(filename))
        return self._container_roots[filename]

    @staticmethod
    def _normalize_slash_path(slash_path) -> str:
        if isinstance(slash_path, int) and not isinstance(slash_path, bool):
            return f'/{slash_path}'
        parts = [p for p in str(slash_path).split('/') if p != '']
        idx_parts = []
        for p in parts:
            n = _as_int(p)
            if n is None:
                raise ValueError(f'ftt: bad slash path segment {p!r}')
            idx_parts.append(str(n))
        return '/' + '/'.join(idx_parts) if idx_parts else '/'

    def _find_entry(self, filename: str, slash_path) -> dict:
        norm = self._normalize_slash_path(slash_path)
        if norm == '/':
            raise ValueError(f'ftt: empty slash path for {filename}')
        node = self._container_root(filename)
        for seg in norm.strip('/').split('/'):
            idx = int(seg)
            children = node.get('children') if isinstance(node, dict) else None
            if not children or idx < 0 or idx >= len(children):
                raise ValueError(f'ftt: no child {norm} in {filename}')
            node = children[idx]
        return node

    def decode_container_path(self, filename: str, slash_path) -> bytes:
        """Decode one file entry of a shipped container by slash path
        (e.g. ``/0``, ``/1/12``), including nested directory chunks such as
        ``costume.png`` ``/1/<idx>`` and ``sprite.png`` ``/1/<setNo>``."""
        norm = self._normalize_slash_path(slash_path)
        key = (filename, norm)
        if key in self._child_cache:
            return self._child_cache[key]
        entry = self._find_entry(filename, norm)
        if entry.get('file') is None:
            raise ValueError(f'ftt: child {norm} in {filename} is not a file')
        payload = _decode_entry(self._container_data(filename), entry)
        self._child_cache[key] = payload
        return payload

    def _decode_child(self, filename: str, sub: int) -> bytes:
        return self.decode_container_path(filename, f'/{sub}')

    # -- image.png index (Blob M + Blob I, cross-validated vs JSON) ----------
    def _ensure_index(self):
        if self._index is not None:
            return self._index
        blob_m = self._decode_child('image.png', 0)
        if len(blob_m) < 8:
            raise ValueError('ftt: Blob M too small')
        count = _u32(blob_m, 0)
        flag8 = blob_m[4]
        # Verified against ftt-container.js parseImageMappings: mapCount is
        # the u16 at offset 6 (offset 5 is padding); arrays start at 8.
        map_count = _u16(blob_m, 6)
        array1 = [_u16(blob_m, 8 + i * 2) for i in range(map_count)]
        a2off = 8 + map_count * 2
        array2 = [_u16(blob_m, a2off + i * 2) for i in range(count)]
        mappings = {'count': count, 'flag8': flag8, 'mapCount': map_count,
                    'array1': array1, 'array2': array2}
        blob_i = self._decode_child('image.png', 1)
        sets = []
        cur = 0
        for i in range(count):
            if cur + 16 > len(blob_i):
                raise ValueError(f'ftt: Blob I set {i} header past EOF')
            count_c = _u32(blob_i, cur + 8)
            count_a = _u16(blob_i, cur + 12)
            count_b = _u16(blob_i, cur + 14) & ~0xC000
            idx = _u32(blob_i, cur + 4)
            if idx != i:
                raise ValueError(f'ftt: Blob I set order want {i}, got {idx}')
            cur += 16
            for _ in range(count_b):  # palette records: skip
                c = _u32(blob_i, cur)
                cur += 4 + ((c * 2 + 3) & ~3)
                if cur > len(blob_i):
                    raise ValueError(f'ftt: Blob I set {i} palette overruns')
            images = []
            for _ in range(count_a):
                if cur + 12 > len(blob_i):
                    raise ValueError(f'ftt: Blob I set {i} image record past EOF')
                images.append({
                    'flags': _u32(blob_i, cur),
                    'format': blob_i[cur],  # low byte of the flags word
                    'kind': blob_i[cur + 2],
                    'palSel': blob_i[cur + 3],
                    'w': _u16(blob_i, cur + 4),
                    'h': _u16(blob_i, cur + 6),
                    'aux': _u32(blob_i, cur + 8),
                })
                cur += 12
            atlases = []
            for _ in range(count_c):
                if cur + 12 > len(blob_i):
                    raise ValueError(f'ftt: Blob I set {i} atlas header past EOF')
                a_flags = _u32(blob_i, cur)
                a_w = _u16(blob_i, cur + 4)
                a_h = _u16(blob_i, cur + 6)
                fmt_word = _u16(blob_i, cur + 8)
                sub_count = _u16(blob_i, cur + 10)
                cur += 12
                subs = []
                for _ in range(sub_count):
                    if cur + 8 > len(blob_i):
                        raise ValueError(f'ftt: Blob I set {i} atlas sub past EOF')
                    subs.append({'img': _u32(blob_i, cur),
                                 'x': _u16(blob_i, cur + 4),
                                 'y': _u16(blob_i, cur + 6)})
                    cur += 8
                atlases.append({'flags': a_flags, 'w': a_w, 'h': a_h,
                                'formatWord': fmt_word, 'subs': subs})
            sets.append({'index': i, 'countA': count_a, 'countB': count_b,
                         'countC': count_c, 'images': images, 'atlases': atlases})
        # Cross-validate Blob M/Blob I against the shipped JSON index
        # (kind rop6.imageIndex, setCount == Blob M count, and the per-set
        # (file, sub) mapping across image00.png..image193.png). Note that
        # f'image{g:02d}.png' yields image00.png..image99.png AND
        # image100.png..image193.png (minimum width 2, never truncated).
        json_path = self.assets6 / 'image-index.json'
        with json_path.open('r', encoding='utf-8') as fh:
            doc = json.load(fh)
        if not isinstance(doc, dict) or doc.get('kind') != 'rop6.imageIndex':
            raise ValueError('ftt: image-index.json kind != rop6.imageIndex')
        if _as_int(doc.get('setCount')) != count:
            raise ValueError(
                f"ftt: image-index setCount {doc.get('setCount')} != Blob M count {count}")
        json_array1 = doc.get('array1')
        if isinstance(json_array1, list) and [_as_int(v) for v in json_array1] != array1:
            raise ValueError('ftt: image-index array1 != Blob M array1')
        json_array2 = doc.get('array2')
        if isinstance(json_array2, list) and [_as_int(v) for v in json_array2] != array2:
            raise ValueError('ftt: image-index array2 != Blob M array2')
        json_sets = doc.get('sets')
        if isinstance(json_sets, list):
            if len(json_sets) != count:
                raise ValueError(
                    f'ftt: image-index sets {len(json_sets)} != Blob I sets {count}')
            for pos, entry in enumerate(json_sets):
                if not isinstance(entry, dict):
                    raise ValueError(f'ftt: image-index sets[{pos}] is not an object')
                e_idx = _as_int(entry.get('index', pos))
                if e_idx is None or e_idx < 0 or e_idx >= count:
                    raise ValueError(f'ftt: image-index sets[{pos}] bad index {e_idx}')
                for k in ('countA', 'countB', 'countC'):
                    if k in entry and _as_int(entry.get(k)) != sets[e_idx][k]:
                        raise ValueError(
                            f'ftt: image-index set {e_idx} {k} '
                            f"{entry.get(k)} != Blob I {sets[e_idx][k]}")
                src = entry.get('src')
                if isinstance(src, dict):
                    g = array2[e_idx]
                    base = array1[g] if 0 <= g < len(array1) else None
                    if base is None:
                        raise ValueError(f'ftt: set {e_idx} group {g} outside array1')
                    want_file = f'image{g:02d}.png'
                    want_sub = e_idx - base
                    if src.get('file') != want_file or _as_int(src.get('sub')) != want_sub:
                        raise ValueError(
                            f'ftt: image-index set {e_idx} src {src} != '
                            f'{{file: {want_file}, sub: {want_sub}}} (Blob M)')
        self._json_index = doc
        self._index = (mappings, sets)
        return self._index

    def set_pixel_source(self, set_no: int):
        mappings, _ = self._ensure_index()
        g = mappings['array2'][set_no]
        base = mappings['array1'][g]
        sub = set_no - base
        if sub < 0:
            raise ValueError(f'ftt: set {set_no} has negative sub {sub}')
        return (f'image{g:02d}.png', sub)

    def _placements(self, set_no: int) -> dict:
        """img index -> (offset, byteLength, atlasFlags|None) in the set blob."""
        if set_no in self._placements_cache:
            return self._placements_cache[set_no]
        _, sets = self._ensure_index()
        info = sets[set_no]
        placed: dict = {}
        cur = 0
        for atl in info['atlases']:
            for sub in atl['subs']:
                n = _image_byte_length(info['images'][sub['img']])
                placed[sub['img']] = (cur, n, atl['flags'])
                cur += n
        for a, img in enumerate(info['images']):
            if a in placed:
                continue
            if img['aux'] == NO_ATLAS:
                n = _image_byte_length(img)
                placed[a] = (cur, n, None)
                cur += n
        self._placements_cache[set_no] = placed
        return placed

    def _set_blob(self, set_no: int) -> bytes:
        if set_no not in self._blob_cache:
            filename, sub = self.set_pixel_source(set_no)
            self._blob_cache[set_no] = self._decode_child(filename, sub)
        return self._blob_cache[set_no]

    def _decode_container_image(self, set_no: int, img_no: int):
        """Decode via the binary containers only (no JSON fast path)."""
        mappings, sets = self._ensure_index()
        if set_no < 0 or set_no >= mappings['count'] or img_no < 0:
            return None
        info = sets[set_no]
        if img_no >= len(info['images']):
            return None
        placement = self._placements(set_no).get(img_no)
        if placement is None:
            return None
        off, n, atlas_flags = placement
        blob = self._set_blob(set_no)
        payload = blob[off:off + n]
        if len(payload) != n:
            raise ValueError(f'ftt: set {set_no} img {img_no} slice short')
        return _decode_image_rgba(info['images'][img_no], payload, atlas_flags)

    # -- public image / sprite access ---------------------------------------
    def get_image(self, set_no: int, img_no: int):
        """Straight RGBA (H, W, 4) uint8 for (setNo, imgNo), or None."""
        if set_no is None or img_no is None or set_no < 0 or img_no < 0:
            return None
        key = (set_no, img_no)
        if key in self._image_cache:
            return self._image_cache[key]
        arr = None
        json_path = self.assets6 / 'images' / f'set{set_no:04d}_img{img_no:02d}.json'
        if json_path.is_file():
            with json_path.open('r', encoding='utf-8') as fh:
                doc = json.load(fh)
            w = _as_int(doc.get('w', doc.get('width')))
            h = _as_int(doc.get('h', doc.get('height')))
            b64 = doc.get('rgba') or doc.get('data') or doc.get('pixels')
            if w is None or h is None or not isinstance(b64, str):
                raise ValueError(f'bad fast-path image json for set {set_no} img {img_no}')
            raw = base64.b64decode(b64)
            if w <= 0 or h <= 0 or len(raw) != w * h * 4:
                raise ValueError(f'fast-path payload size mismatch set {set_no} img {img_no}')
            arr = np.frombuffer(raw, dtype=np.uint8).reshape(h, w, 4).copy()
        else:
            arr = self._decode_container_image(set_no, img_no)
        self._image_cache[key] = arr
        return arr

    def sprite_image_set(self, set_no: int):
        """imageSetNo = u32le@+4 of the sprite set blob (cached).

        Reads the flat ``blobs/sprite.png/1_<setNo>.bin`` first; when that
        flat blob is absent, falls back to decoding ``/1/<setNo>`` from
        ``containers/sprite.png``. Layout per ``sprite.js``: ``setNo``
        u32 @ +0, ``imageSetNo`` u32 @ +4."""
        n = _as_int(set_no)
        if n is None or n < 0:
            return None
        if n in self._sprite_cache:
            return self._sprite_cache[n]
        result = None
        path = self.assets6 / 'blobs' / 'sprite.png' / f'1_{n}.bin'
        if path.is_file():
            with path.open('rb') as fh:
                head = fh.read(8)
            if len(head) >= 8:
                result = struct.unpack_from('<I', head, 4)[0]
        else:
            try:
                blob = self.decode_container_path('sprite.png', f'/1/{n}')
            except Exception:
                blob = None
            if blob is not None and len(blob) >= 8:
                result = struct.unpack_from('<I', blob, 4)[0]
        self._sprite_cache[n] = result
        return result

    # -- costume blobs --------------------------------------------------------
    def get_costume_catalog(self) -> bytes:
        """Costume catalog blob: flat ``blobs/costume.png/0.bin``, else the
        ``/0`` entry of ``containers/costume.png``."""
        if 'catalog' in self._costume_cache:
            return self._costume_cache['catalog']
        path = self.assets6 / 'blobs' / 'costume.png' / '0.bin'
        if path.is_file():
            with path.open('rb') as fh:
                data = fh.read()
        else:
            data = self.decode_container_path('costume.png', '/0')
        self._costume_cache['catalog'] = data
        return data

    def get_costume_blob(self, idx: int):
        """Costume blob ``idx``: flat ``blobs/costume.png/1_<idx>.bin``, else
        the nested ``/1/<idx>`` entry of ``containers/costume.png``.
        Returns None when neither lane carries the blob."""
        n = _as_int(idx)
        if n is None or n < 0:
            return None
        key = ('blob', n)
        if key in self._costume_cache:
            return self._costume_cache[key]
        result = None
        path = self.assets6 / 'blobs' / 'costume.png' / f'1_{n}.bin'
        if path.is_file():
            with path.open('rb') as fh:
                result = fh.read()
        else:
            try:
                result = self.decode_container_path('costume.png', f'/1/{n}')
            except Exception:
                result = None
        self._costume_cache[key] = result
        return result

    # -- banner PNGs ----------------------------------------------------------
    def get_banner_image(self, filename: str) -> np.ndarray:
        """Straight RGBA (H, W, 4) uint8 for ``banners/<filename>`` (cached)."""
        name = Path(str(filename)).name
        if name in self._banner_cache:
            return self._banner_cache[name]
        path = self.assets6 / 'banners' / name
        with Image.open(path) as im:
            arr = np.asarray(im.convert('RGBA')).copy()
        self._banner_cache[name] = arr
        return arr


# Pack 5-shaped alias: the canonical store class for this rasterizer.
FttAssetStore = Pack6AssetStore


# --------------------------------------------------------------------------
# Text engine (FreeType glyphs, styled runs, 8-neighbor outline)
# --------------------------------------------------------------------------

def _parse_styled_chars(text: str, base_rgb):
    """Char stream with resolved RGB, Pack 6 tag semantics
    (``parseRoP6TagRuns`` in text.js):

    - ``\\x07<digit>`` pushes tag type 0x07 and sets the palette index
      (0..9); a non-digit after ``\\x07`` still pushes 0x07 (and is consumed
      as the tag operand) without changing the current colour.
    - ``\\x0b`` pops the tag-type stack; the colour resets to the default
      (None) only when the popped type is 0x07. An orphan ``\\x0b`` (empty
      stack), or a pop of a letter-tag type, keeps the current colour.
    - ``\\x0d`` skips itself and the next character.
    - ``\\x08`` is a zero-width skip.
    - ``\\x0c`` pushes the next character's code (or 0) as a tag type and
      skips up to (not consuming) the next ``\\x08`` or ``\\x0b``.
    """
    s = str(text)
    out = []
    stack: list = []
    cur = None  # palette index or None (base)
    i = 0
    while i < len(s):
        ch = s[i]
        if ch == '\x07':
            stack.append(0x07)
            if i + 1 < len(s):
                nxt = s[i + 1]
                if '0' <= nxt <= '9':
                    cur = int(nxt)
                i += 2
            else:
                i += 1
            continue
        if ch == '\x0b':
            if stack and stack.pop() == 0x07:
                cur = None
            i += 1
            continue
        if ch == '\x0d':
            i += 2
            continue
        if ch == '\x08':
            i += 1
            continue
        if ch == '\x0c':
            stack.append(ord(s[i + 1]) if i + 1 < len(s) else 0)
            j = i + 1
            while j < len(s) and s[j] not in ('\x08', '\x0b'):
                j += 1
            i = j
            continue
        rgb = _color_rgb(ROP6_TEXT_PALETTE[cur]) if cur is not None else base_rgb
        out.append((ch, rgb))
        i += 1
    return out


def _split_styled_lines(chars):
    lines = [[]]
    for ch, rgb in chars:
        if ch == '\n':
            lines.append([])
        else:
            lines[-1].append((ch, rgb))
    return lines


def _effective_advance(slot: int, size: int, ch: str, adv: float) -> float:
    """Glyph advance with the Pack 6 slot-1 fixed space advance applied
    (``fixedTab/4 = 32/4 = 8.0`` px at the canonical 28px size, scaled
    proportionally for explicit sizes)."""
    if slot == 1 and ch == ' ':
        return 8.0 * float(size) / 28.0
    return adv


def _native_char_step(slot: int, size: int, ch: str, adv: float,
                      letter_space: float, space_advance: float) -> float:
    """One pen step in px following the native ``flDrawText`` spacing rules.

    Spaces step by the slot space advance and tabs by ``fixedTab`` or four
    spaces with no letter space after either. Every other character steps
    by its glyph advance plus letter space including at line end. Glyph
    advances themselves stay exactly as hinted FreeType reports them.
    """
    if ch == '\t':
        if slot == 1:
            return 32.0 * float(size) / 28.0
        return space_advance * 4.0
    if ch == ' ':
        return space_advance
    return adv + letter_space


class TextEngine:
    def __init__(self, assets6: Path):
        self.assets6 = assets6
        self.assets5 = assets6  # pack5-shaped alias
        self._faces: dict = {}
        self._glyphs: dict = {}

    def face(self, slot: int, size: int):
        key = (slot, size)
        if key not in self._faces:
            # Both Pack 6 slots draw with the shipped NanumBarunGothic face.
            fname = 'NanumBarunGothic.ttf'
            face = freetype.Face(str(self.assets6 / 'fonts' / fname))
            face.set_char_size(size << 6, 0, 72, 0)
            if not face.size.x_ppem:  # defensive: height-0 sizing unsupported
                face.set_char_size(size << 6, size << 6, 72, 72)
            self._faces[key] = face
        return self._faces[key]

    def glyph(self, slot: int, size: int, ch: str):
        """(coverage uint8 2-D, bitmap_left, bitmap_top, advance_px)."""
        key = (slot, size, ch)
        if key in self._glyphs:
            return self._glyphs[key]
        face = self.face(slot, size)
        face.load_char(ord(ch), freetype.FT_LOAD_RENDER)
        bmp = face.glyph.bitmap
        w, rows, pitch = bmp.width, bmp.rows, bmp.pitch
        if w <= 0 or rows <= 0 or pitch == 0:
            cov = np.zeros((0, 0), dtype=np.uint8)
        elif bmp.pixel_mode == freetype.FT_PIXEL_MODE_MONO:
            raw = np.frombuffer(bytes(bmp.buffer), dtype=np.uint8)
            need = rows * abs(pitch)
            mat = raw[:need].reshape(rows, abs(pitch))
            cov = (np.unpackbits(mat, axis=1)[:, :w] * 255).astype(np.uint8)
            if pitch < 0:
                cov = cov[::-1].copy()
        else:  # FT_PIXEL_MODE_GRAY coverage
            raw = np.frombuffer(bytes(bmp.buffer), dtype=np.uint8)
            need = rows * abs(pitch)
            mat = raw[:need].reshape(rows, abs(pitch))[:, :w]
            cov = mat[::-1].copy() if pitch < 0 else mat.copy()
        entry = (cov, int(face.glyph.bitmap_left), int(face.glyph.bitmap_top),
                 float(face.glyph.advance.x) / 64.0)
        self._glyphs[key] = entry
        return entry

    def line_width(self, slot: int, size: int, chars, letter_space: float) -> float:
        """Logical line width with native spacing after each nonspace char."""
        if not chars:
            return 0.0
        space_advance = _effective_advance(
            slot, size, ' ', self.glyph(slot, size, ' ')[3])
        return sum(_native_char_step(slot, size, ch,
                                     self.glyph(slot, size, ch)[3],
                                     letter_space, space_advance)
                   for ch, _ in chars)

    def layout_layer(self, slot, size, lines, line_starts, baselines,
                     letter_space, outline_rgb):
        """Render styled lines into a straight-RGBA uint8 layer.

        line_starts[i] / baselines[i] are canvas-space pen origin and
        alphabetic baseline. Returns (layer, origin_x, origin_y) or None
        when no glyph ink exists. Outline (8-neighbor +-1px halo) is
        stamped first, then fill, both as source-over into the layer.
        """
        stamps = []  # (is_outline, cov, rgb, gx, gy)
        min_x = min_y = None
        max_x = max_y = None
        space_advance = (_effective_advance(
            slot, size, ' ', self.glyph(slot, size, ' ')[3])
            if any(lines) else 0.0)
        for li, chars in enumerate(lines):
            pen = float(line_starts[li])
            baseline_y = _rint(baselines[li])
            acc = 0.0
            for ch, rgb in chars:
                cov, left, top, adv = self.glyph(slot, size, ch)
                gx = _rint(pen + acc) + left
                gy = baseline_y - top
                if cov.size and cov.shape[0] > 0 and cov.shape[1] > 0:
                    stamps.append((False, cov, rgb, gx, gy))
                    pad = 1 if outline_rgb is not None else 0
                    x0, y0 = gx - pad, gy - pad
                    x1, y1 = gx + cov.shape[1] + pad, gy + cov.shape[0] + pad
                    min_x = x0 if min_x is None else min(min_x, x0)
                    min_y = y0 if min_y is None else min(min_y, y0)
                    max_x = x1 if max_x is None else max(max_x, x1)
                    max_y = y1 if max_y is None else max(max_y, y1)
                acc += _native_char_step(slot, size, ch, adv,
                                         letter_space, space_advance)
        if min_x is None:
            return None
        lw, lh = max_x - min_x, max_y - min_y
        if lw <= 0 or lh <= 0:
            return None
        layer = np.zeros((lh, lw, 4), dtype=np.float64)  # straight alpha 0..1

        def stamp(cov, rgb, gx, gy):
            h, w = cov.shape
            lx, ly = gx - min_x, gy - min_y
            sub = layer[ly:ly + h, lx:lx + w]
            if sub.size == 0:
                return
            sa = (cov.astype(np.float64) / 255.0)[..., None]
            ca = sub[..., 3:4]
            ao = sa + ca * (1.0 - sa)
            col = np.array(rgb, dtype=np.float64) / 255.0
            num = col * sa + sub[..., :3] * ca * (1.0 - sa)
            rgb_out = np.divide(num, ao, out=np.zeros_like(num), where=ao > 1e-12)
            sub[..., :3] = rgb_out
            sub[..., 3:4] = ao

        if outline_rgb is not None:
            for _, cov, _rgb, gx, gy in stamps:
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        stamp(cov, outline_rgb, gx + dx, gy + dy)
        for _, cov, rgb, gx, gy in stamps:
            stamp(cov, rgb, gx, gy)
        out = np.floor(np.clip(layer, 0.0, 1.0) * 255.0 + 0.5)
        np.clip(out, 0, 255, out=out)
        return out.astype(np.uint8), int(min_x), int(min_y)


def _baseline_offset(slot: int, size: int) -> int:
    if (slot, size) in _FONT_BASELINE:
        return _FONT_BASELINE[(slot, size)]
    if slot == 0:
        return _rint(size * 33.0 / 38.0)
    return _rint(size * 24.0 / 28.0)


def _font_height(slot: int, size: int) -> int:
    if (slot, size) in _FONT_HEIGHT:
        return _FONT_HEIGHT[(slot, size)]
    if slot == 0:
        return _rint(size * 45.0 / 38.0)
    return _rint(size * 33.0 / 28.0)


def _text_align_bits(v) -> int:
    if isinstance(v, bool):
        return 0
    if isinstance(v, (int, float)):
        return int(v) if math.isfinite(float(v)) else 0
    if isinstance(v, str):
        s = v.strip().lower()
        if re.fullmatch(r'-?\d+(?:\.\d+)?', s):
            return int(float(s))
        if s in ('right', 'end'):
            return 4
        if s in ('center', 'centre', 'middle'):
            return 2
    return 0


def _explicit_px_size(op):
    """Explicit px size from the size fields or the font string, else None."""
    for k in ('fontSize', 'size', 'font_size'):
        n = _as_int(op.get(k))
        if n is not None and n > 0:
            return n
    m = re.search(r'(\d+(?:\.\d+)?)\s*px', str(op.get('font', '')))
    if m:
        return max(1, _rint(float(m.group(1))))
    return None


def _font_slot_of(op) -> int:
    """Resolve the canonical slot with explicit values winning over hints.

    Both slots use NanumBarunGothic so the family name alone cannot tell
    them apart. An explicit numeric or string slot wins first and an
    explicit canonical px size wins over the family fallback next.
    """
    v = None
    for k in ('fontSlot', 'font_slot', 'slot'):
        if op.get(k) is not None:
            v = op.get(k)
            break
    if isinstance(v, bool):
        pass
    elif isinstance(v, (int, float)) and math.isfinite(float(v)) \
            and float(v) in (0.0, 1.0):
        return int(float(v))
    elif isinstance(v, str):
        s = v.strip().lower()
        if s in ('0', 'slot0', 'slot-0', 'slot_0'):
            return 0
        if s in ('1', 'slot1', 'slot-1', 'slot_1'):
            return 1
    px = _explicit_px_size(op)
    if px == _FONT_DEFAULT_SIZE[0]:
        return 0
    if px == _FONT_DEFAULT_SIZE[1]:
        return 1
    if 'nanum' in str(op.get('font', '')).lower():
        return 1
    return 0


def _font_size_of(op, slot: int, box=None) -> int:
    n = _explicit_px_size(op)
    if n is not None:
        return n
    # Canonical Pack 6 slot sizes. Native traces store the font ascent in
    # box[3], so box geometry never hints the size here.
    return _FONT_DEFAULT_SIZE[1 if slot == 1 else 0]


def _centered_anchor(anchor, size) -> float:
    """Native centred anchor with exact fractional fallback.

    Integer anchors and sizes use anchor minus size shifted right by one
    mirroring ``alignRoP6X`` and ``alignRoP6Y``. Fractional inputs keep
    the exact half offset so scaled layouts stay subpixel exact.
    """
    a = float(anchor)
    s = float(size)
    if a.is_integer() and s.is_integer():
        return float(int(a) - (int(s) >> 1))
    return a - s / 2.0


def _styled_run_rgb(color_index, base_rgb):
    if color_index is None:
        return base_rgb
    if isinstance(color_index, bool):
        return base_rgb
    if isinstance(color_index, (int, float)):
        idx = int(color_index)
        if 0 <= idx < len(ROP6_TEXT_PALETTE):
            return _color_rgb(ROP6_TEXT_PALETTE[idx], base_rgb)
        return base_rgb
    if isinstance(color_index, str):
        s = color_index.strip()
        if re.fullmatch(r'-?\d+', s):
            idx = int(s)
            if 0 <= idx < len(ROP6_TEXT_PALETTE):
                return _color_rgb(ROP6_TEXT_PALETTE[idx], base_rgb)
            return base_rgb
        return _color_rgb(s, base_rgb)
    return base_rgb


def _text_lines_of(op, base_rgb):
    """Styled lines (list of [(ch, rgb), ...]) from wrappedLines/styledRuns/text."""
    if isinstance(op.get('styledRuns'), list):
        styled_chars = []
        for entry in op['styledRuns']:
            if isinstance(entry, dict):
                rgb = _styled_run_rgb(entry.get('colorIndex', entry.get('color')), base_rgb)
                txt = entry.get('text', '')
                text = '' if txt is None else str(txt)
            else:
                rgb = base_rgb
                text = '' if entry is None else str(entry)
            for ch in text.replace('\r\n', '\n').replace('\r', '\n'):
                styled_chars.append((ch, rgb))
        wrapped_raw = op.get('wrappedLines')
        if isinstance(wrapped_raw, list) and wrapped_raw:
            wrapped_lines = []
            for entry in wrapped_raw:
                txt = entry.get('text', '') if isinstance(entry, dict) else entry
                text = '' if txt is None else str(txt)
                text = text.replace('\r\n', '\n').replace('\r', '\n')
                wrapped_lines.extend(text.split('\n'))
            if wrapped_lines:
                plain_lines = [
                    ''.join(ch for ch, _ in _parse_styled_chars(line, base_rgb))
                    for line in wrapped_lines
                ]
                non_nl_chars = [(ch, rgb) for ch, rgb in styled_chars if ch != '\n']
                flat_text = ''.join(ch for ch, _ in non_nl_chars)
                wrapped_joined = ''.join(plain_lines)
                exact_start = -1
                if wrapped_joined == '' or flat_text.startswith(wrapped_joined):
                    exact_start = 0
                else:
                    pos = flat_text.rfind(wrapped_joined)
                    if pos >= 0:
                        exact_start = pos
                if exact_start >= 0:
                    lines = []
                    cur = exact_start
                    for plain in plain_lines:
                        lines.append(list(non_nl_chars[cur:cur + len(plain)]))
                        cur += len(plain)
                    return lines
                lines = []
                cur = 0
                for raw_line, plain in zip(wrapped_lines, plain_lines):
                    if plain == '':
                        lines.append([])
                        continue
                    pos = flat_text.find(plain, cur)
                    if pos < 0:
                        # A word wrap may consume the separator space in
                        # flat_text; skip it at the cursor before giving up.
                        probe = cur
                        while probe < len(flat_text) and flat_text[probe] in ' \t':
                            probe += 1
                        if probe > cur:
                            pos = flat_text.find(plain, probe)
                    if pos >= 0:
                        lines.append(list(non_nl_chars[pos:pos + len(plain)]))
                        cur = pos + len(plain)
                    else:
                        lines.append(_parse_styled_chars(raw_line, base_rgb))
                return lines
        return _split_styled_lines(styled_chars)
    if isinstance(op.get('wrappedLines'), list):
        lines = []
        for entry in op['wrappedLines']:
            text = entry.get('text', '') if isinstance(entry, dict) else entry
            chars = _parse_styled_chars('' if text is None else str(text), base_rgb)
            lines.extend(_split_styled_lines(chars))
        return lines
    text = op.get('text')
    return _split_styled_lines(_parse_styled_chars('' if text is None else str(text), base_rgb))


# --------------------------------------------------------------------------
# Compositor
# --------------------------------------------------------------------------

class ReferenceRasterizer:
    def __init__(self, store: Pack6AssetStore):
        self.store = store
        self.text_engine = TextEngine(store.assets6)

    # -- generic region composite -------------------------------------------
    def composite(self, canvas, src, dx, dy, blend, alpha, clip) -> bool:
        if src is None or alpha <= 0:
            return False
        sh, sw = src.shape[0], src.shape[1]
        if sw <= 0 or sh <= 0:
            return False
        ch, cw = canvas.shape[0], canvas.shape[1]
        x0, y0, x1, y1 = dx, dy, dx + sw, dy + sh
        if clip is not None:
            x0 = max(x0, clip[0])
            y0 = max(y0, clip[1])
            x1 = min(x1, clip[0] + clip[2])
            y1 = min(y1, clip[1] + clip[3])
        x0 = max(x0, 0)
        y0 = max(y0, 0)
        x1 = min(x1, cw)
        y1 = min(y1, ch)
        if x1 <= x0 or y1 <= y0:
            return False
        sx0, sy0 = x0 - dx, y0 - dy
        rh, rw = y1 - y0, x1 - x0
        sub_src = src[sy0:sy0 + rh, sx0:sx0 + rw].astype(np.float64) / 255.0
        dst = canvas[y0:y1, x0:x1].astype(np.float64) / 255.0
        cs = sub_src[..., :3]
        cb = dst[..., :3]
        sa = sub_src[..., 3:4] * alpha
        sb = dst[..., 3:4]
        if blend == 'lighter':
            prem = np.minimum(1.0, sa * cs + sb * cb)
            ao = np.minimum(1.0, sa + sb)
            out_rgb = np.divide(prem, ao, out=np.zeros_like(prem), where=ao > 1e-12)
        else:
            b = _blend_rgb(blend, cb, cs)
            ao = sa + sb * (1.0 - sa)
            co = sa * (1.0 - sb) * cs + sa * sb * b + (1.0 - sa) * sb * cb
            out_rgb = np.divide(co, ao, out=np.zeros_like(co), where=ao > 1e-12)
        out = np.empty(dst.shape, dtype=np.float64)
        out[..., :3] = out_rgb
        out[..., 3:4] = ao
        canvas[y0:y1, x0:x1] = np.clip(
            np.floor(np.clip(out, 0.0, 1.0) * 255.0 + 0.5), 0, 255).astype(np.uint8)
        return True

    # -- rect ----------------------------------------------------------------
    def render_rect(self, canvas, op) -> bool:
        box = _num_list(op.get('box'), 4)
        if box is None:
            return False
        x, y = _rint(box[0]), _rint(box[1])
        w, h = _rint(box[2]), _rint(box[3])
        if w < 0 or h < 0:
            return False
        grad = op.get('gradient')
        c_from = c_to = None
        color = None
        if isinstance(grad, dict):
            c_from = _parse_color(
                grad.get('from', grad.get('start', grad.get('c1', grad.get('top')))))
            c_to = _parse_color(
                grad.get('to', grad.get('end', grad.get('c2', grad.get('bottom')))))
            if c_from is None or c_to is None:
                return False
        else:
            color = _parse_color(op.get('color'))
            if color is None:
                return False
        # Validated above (geometry + colour): a zero-area, zero-opacity
        # or fully clipped rect draws nothing but is not a skipped op.
        if w == 0 or h == 0:
            return True
        alpha = _alpha_of(op.get('alpha', 255))
        if alpha <= 0:
            return True
        if _rect_clipped_empty(canvas, x, y, w, h, _clip_rect(op)):
            return True
        if isinstance(grad, dict):
            t = (np.arange(h, dtype=np.float64) / (h - 1.0))[:, None] if h > 1 \
                else np.zeros((h, 1), dtype=np.float64)
            cols = (np.array(c_from, dtype=np.float64)[None, :] * (1.0 - t)
                    + np.array(c_to, dtype=np.float64)[None, :] * t)
            row = np.clip(np.floor(cols + 0.5), 0, 255).astype(np.uint8)  # (h,4)
            src = np.repeat(row[:, None, :], w, axis=1)
        else:
            src = np.empty((h, w, 4), dtype=np.uint8)
            src[..., 0], src[..., 1], src[..., 2], src[..., 3] = color
        return self.composite(canvas, src, x, y, _op_blend(op), alpha, _clip_rect(op))

    # -- image / sprite --------------------------------------------------------
    def _apply_tint_flip(self, arr, op):
        tint = _tint_rgb(op.get('tint'))
        if tint is not None:
            rgb = arr[..., :3].astype(np.float64)
            scale = np.array(tint, dtype=np.float64) / 255.0
            tinted = np.clip(np.floor(rgb * scale + 0.5), 0, 255).astype(np.uint8)
            arr = np.concatenate([tinted, arr[..., 3:4]], axis=2)
        flips = _flip_bits(op.get('flip'))
        if flips & 1:
            arr = arr[:, ::-1]
        if flips & 2:
            arr = arr[::-1, :]
        return arr

    def _prep_image(self, arr, op):
        # Crop srcRect (default full image), ABGR tint, H/V flip, resize.
        if isinstance(op.get('srcRect'), (list, tuple)):
            sr = _num_list(op.get('srcRect'), 4)
        else:
            sr = None
        img_h, img_w = arr.shape[0], arr.shape[1]
        if sr is not None:
            sx, sy = _rint(sr[0]), _rint(sr[1])
            sw, sh = _rint(sr[2]), _rint(sr[3])
            x0, y0 = max(0, sx), max(0, sy)
            x1, y1 = min(img_w, sx + sw), min(img_h, sy + sh)
            if x1 <= x0 or y1 <= y0:
                return None, None, None
            arr = arr[y0:y1, x0:x1]
        arr = self._apply_tint_flip(arr, op)
        cw, ch = arr.shape[1], arr.shape[0]
        w_raw, h_raw = op.get('w'), op.get('h')
        dw = cw if w_raw is None else _as_int(w_raw)
        dh = ch if h_raw is None else _as_int(h_raw)
        if dw is None or dh is None or dw < 0 or dh < 0:
            return None, None, None
        if dw == 0 or dh == 0:
            # Validated asset + crop with a zero-area destination (e.g.
            # a 1x1 sprite scaled to 0x0 by the native zoom): the caller
            # counts it rendered-but-invisible, not skipped.
            return None, dw, dh
        if (dw, dh) != (cw, ch):
            pil = Image.fromarray(np.ascontiguousarray(arr))
            arr = np.asarray(pil.resize((dw, dh), Image.Resampling.BILINEAR)).copy()
        return arr, dw, dh

    def _prep_banner(self, arr, op):
        """Banner paint (ui-art-host.js drawBanner): unstretched
        ``s = min(1, w/iw, h/ih)``, ``dw/dh`` rounded, aligned at (x, y).
        The trace srcRect carries the panel rect, not the banner size, so
        banners never take the stretch/resize lane."""
        iw, ih = int(arr.shape[1]), int(arr.shape[0])
        if iw <= 0 or ih <= 0:
            return None, None, None
        w_raw, h_raw = op.get('w'), op.get('h')
        rect_w = iw if w_raw is None else _as_int(w_raw)
        rect_h = ih if h_raw is None else _as_int(h_raw)
        if rect_w is None or rect_h is None or rect_w < 0 or rect_h < 0:
            return None, None, None
        if rect_w == 0 or rect_h == 0:
            return None, rect_w, rect_h
        s = min(1.0, rect_w / iw, rect_h / ih)
        dw = max(1, _rint(iw * s))
        dh = max(1, _rint(ih * s))
        out = self._apply_tint_flip(arr, op)
        cw, ch = out.shape[1], out.shape[0]
        if (dw, dh) != (cw, ch):
            pil = Image.fromarray(np.ascontiguousarray(out))
            out = np.asarray(pil.resize((dw, dh), Image.Resampling.BILINEAR)).copy()
        return out, dw, dh

    def _resolve_proven_external(self, op):
        """Resolve a proven native (-1, -1) external/string-loaded image op
        to its shipped asset. Returns (array_or_None, is_banner). Any other
        negative-set op stays fail-closed (None, False)."""
        form_id = _as_int(op.get('formId'))
        rect = (_as_int(op.get('x')), _as_int(op.get('y')),
                _as_int(op.get('w')), _as_int(op.get('h')))
        if form_id == 31 and rect == _PROVEN_SCREENRATE_BG_RECT:
            try:
                arr = self.store.get_image(ROP6_SCREENRATE_BG_SET, 0)
            except Exception:
                arr = None
            return arr, False
        if form_id == 25 and rect in _PROVEN_BANNER_RECTS:
            try:
                arr = self.store.get_banner_image(_PROVEN_BANNER_RECTS[rect])
            except Exception:
                arr = None
            return arr, True
        if (form_id == 21 and rect == _PROVEN_COLLECTION_SBAR_BODY_RECT
                and _num_list(op.get('srcRect'), 4) == _PROVEN_COLLECTION_SBAR_BODY_SRC):
            try:
                arr = self.store.get_image(_COLLECTION_SBAR_BODY_IMAGE_SET,
                                           _COLLECTION_SBAR_BODY_IMG)
            except Exception:
                arr = None
            return arr, False
        return None, False

    def render_image_like(self, canvas, op, is_sprite: bool) -> bool:
        set_no = _as_int(op.get('setNo'))
        img_no = _as_int(op.get('imgNo'))
        if set_no is None or img_no is None:
            return False
        is_banner = False
        if set_no < 0 or img_no < 0:
            if is_sprite:
                return False
            arr, is_banner = self._resolve_proven_external(op)
            if arr is None:
                return False
        elif is_sprite:
            image_set = self.store.sprite_image_set(set_no)
            if image_set is None:
                return False
            arr = self.store.get_image(image_set, img_no)
        else:
            arr = self.store.get_image(set_no, img_no)
        if arr is None:
            return False
        src, dw, dh = self._prep_banner(arr, op) if is_banner else self._prep_image(arr, op)
        if src is None:
            # (None, dw, dh) with a zero dimension is a validated
            # zero-area destination; (None, None, None) is malformed.
            return dw is not None and dh is not None and (dw == 0 or dh == 0)
        dx = _rint(float(op.get('x', 0) or 0)) if _as_int(op.get('x')) is not None else 0
        dy = _rint(float(op.get('y', 0) or 0)) if _as_int(op.get('y')) is not None else 0
        # Asset resolved and geometry validated above: alpha == 0 (or a
        # fully clipped destination) is a valid no-op draw, not a skip.
        alpha = _alpha_of(op.get('alpha', 255))
        if alpha <= 0:
            return True
        if _rect_clipped_empty(canvas, dx, dy, dw, dh, _clip_rect(op)):
            return True
        return self.composite(canvas, src, dx, dy, _op_blend(op), alpha, _clip_rect(op))

    # -- number ----------------------------------------------------------------
    def render_number(self, canvas, op) -> bool:
        box = _num_list(op.get('box'), 4)
        if box is None:
            return False
        set_no = _as_int(op.get('setNo'))
        base_img = None
        for k in ('baseImg', 'baseImage', 'baseImgNo', 'baseImageNo', 'imgBase'):
            base_img = _as_int(op.get(k))
            if base_img is not None:
                break
        value = _as_int(op.get('value', op.get('count', op.get('numberValue'))))
        if set_no is None or set_no < 0 or base_img is None or value is None:
            return False
        digits = _as_int(op.get('digits', op.get('digitCount', op.get('numDigits'))))
        leading_zero = bool(op.get('leadingZero', op.get('leadingZeros', False)))
        abs_value = abs(value)
        text = str(abs_value)
        plus_img = None
        explicit_max = _as_int(op.get('maxVal', op.get('maxValue')))
        explicit_plus = _as_int(op.get('plusImgIdx', op.get('plusImgNo', op.get('plusImg'))))
        if explicit_max is not None and abs_value > abs(explicit_max):
            text = str(abs(explicit_max))
            plus_img = explicit_plus if explicit_plus is not None else base_img + 10
        elif explicit_plus is not None and digits is not None and digits > 0 \
                and len(text) > digits:
            text = '9' * digits
            plus_img = explicit_plus
        if leading_zero and digits is not None and len(text) < digits:
            text = text.zfill(digits)
        # Strip form: 10-digit horizontal sheet?
        base_arr = self.store.get_image(set_no, base_img)
        strip_w = strip_h = None
        if base_arr is not None:
            bh, bw = base_arr.shape[0], base_arr.shape[1]
            if bw >= bh * 4 and bw % 10 == 0:
                strip_w, strip_h = bw // 10, bh
        tiles = []
        ok = True
        for ch in text:
            d = ord(ch) - 48
            if strip_w is not None:
                tile = base_arr[:, d * strip_w:(d + 1) * strip_w]
            else:
                tile = self.store.get_image(set_no, base_img + d)
            if tile is None:
                ok = False
                break
            tiles.append(tile)
        if ok and plus_img is not None:
            plus_tile = self.store.get_image(set_no, plus_img)
            if plus_tile is None:
                ok = False
            else:
                tiles.append(plus_tile)
        if not ok or not tiles:
            return False
        # Digit assets resolved: alpha == 0 / fully clipped is a valid
        # no-op draw, not a skipped op.
        alpha = _alpha_of(op.get('alpha', 255))
        if alpha <= 0:
            return True
        total_w = sum(t.shape[1] for t in tiles)
        align_raw = op.get('align', 0)
        if isinstance(align_raw, str) and not re.fullmatch(r'-?\d+(?:\.\d+)?', align_raw.strip()):
            ali = {'right': 4, 'end': 4, 'center': 2, 'centre': 2, 'middle': 2}.get(
                align_raw.strip().lower(), 0)
        else:
            ali = _as_int(align_raw) or 0
        if ali & 4:
            start_x = _rint(box[0] - total_w)
        elif ali & 2:
            start_x = _rint(box[0] - total_w / 2.0)
        else:
            start_x = _rint(box[0])
        y = _rint(box[1])
        blend = _op_blend(op)
        clip = _clip_rect(op)
        if _rect_clipped_empty(canvas, start_x, y, total_w, int(tiles[0].shape[0]), clip):
            return True
        rendered = False
        cur_x = start_x
        for tile in tiles:
            if self.composite(canvas, tile, cur_x, y, blend, alpha, clip):
                rendered = True
            cur_x += tile.shape[1]
        return rendered

    # -- text --------------------------------------------------------------------
    def render_text(self, canvas, op) -> bool:
        box = _num_list(op.get('box'), 4)
        if box is None:
            return False
        slot = _font_slot_of(op)
        size = _font_size_of(op, slot, box)
        base_rgb = _color_rgb(op.get('color'), (255, 255, 255))
        outline_rgb = _color_rgb(op.get('outlineColor'))
        lines = _text_lines_of(op, base_rgb)
        if not any(lines):
            return False
        # Valid box + non-empty text: alpha == 0 draws nothing but is a
        # rendered (validated) op, not a skipped one.
        alpha = _alpha_of(op.get('alpha', 255))
        if alpha <= 0:
            return True
        eng = self.text_engine
        letter_space = float(_FONT_LETTER_SPACE[slot])
        widths = [eng.line_width(slot, size, ln, letter_space) for ln in lines]
        align_bits = _text_align_bits(op.get('align', 0))
        starts = []
        for w in widths:
            if align_bits & 4:
                starts.append(box[0] - w)
            elif align_bits & 2:
                starts.append(_centered_anchor(box[0], w))
            else:
                starts.append(box[0])
        # Line pitch: an explicit positive lineHeight wins; otherwise the
        # canonical slot height. box[3] is NEVER the pitch: Pack 6 traces
        # store the font ascent (28/24) there, which would overlap lines
        # and misalign the block against the clip.
        lh_raw = op.get('lineHeight')
        if isinstance(lh_raw, (int, float)) and not isinstance(lh_raw, bool) and lh_raw > 0:
            pitch = float(lh_raw)
        else:
            pitch = float(_font_height(slot, size))
        n_lines = len(lines)
        if align_bits & 0x20:  # BOTTOM: box[1] is the block bottom
            first_top = box[1] - pitch * n_lines
        elif align_bits & 0x10:  # VCENTRE: box[1] is the block centre
            first_top = _centered_anchor(box[1], pitch * n_lines)
        else:
            first_top = box[1]
        boff = _baseline_offset(slot, size)
        baselines = [first_top + i * pitch + boff for i in range(n_lines)]
        laid = eng.layout_layer(slot, size, lines, starts, baselines,
                                letter_space, outline_rgb)
        if laid is None:
            return False
        layer, ox, oy = laid
        if _rect_clipped_empty(canvas, ox, oy, int(layer.shape[1]), int(layer.shape[0]),
                               _clip_rect(op)):
            return True
        return self.composite(canvas, layer, ox, oy, _op_blend(op), alpha,
                              _clip_rect(op))

    # -- dispatch ------------------------------------------------------------------
    def render_op(self, canvas, op) -> bool:
        kind = op.get('kind')
        if kind == 'rect':
            return self.render_rect(canvas, op)
        if kind == 'image':
            return self.render_image_like(canvas, op, False)
        if kind == 'sprite':
            return self.render_image_like(canvas, op, True)
        if kind == 'number':
            return self.render_number(canvas, op)
        if kind == 'text':
            return self.render_text(canvas, op)
        return False

    def render_frame(self, frame, viewport):
        w, h = int(viewport[0]), int(viewport[1])
        canvas = np.zeros((h, w, 4), dtype=np.uint8)
        canvas[..., 3] = 255
        rendered = skipped = 0
        for op in frame.get('ops') or []:
            if not isinstance(op, dict):
                skipped += 1
                continue
            try:
                ok = self.render_op(canvas, op)
            except Exception:
                ok = False
            if ok:
                rendered += 1
            else:
                skipped += 1
        return canvas, rendered, skipped


# Pack 6-shaped alias for the rasterizer class.
Pack6ReferenceRasterizer = ReferenceRasterizer


# --------------------------------------------------------------------------
# Comparator (pure numpy): RMSE / MAE / 8x8-windowed luminance SSIM
# --------------------------------------------------------------------------

def _parse_region(region, width: int, height: int):
    if region is None:
        return (0, 0, width, height)
    if isinstance(region, str):
        parts = [p.strip() for p in region.split(',')]
        vals = [_as_int(p) for p in parts]
        if len(vals) != 4 or any(v is None for v in vals):
            raise ValueError(f'bad --region {region!r} (want x,y,w,h)')
        x, y, w, h = vals
    else:
        vals = [_as_int(v) for v in list(region)[:4]]
        if len(vals) != 4 or any(v is None for v in vals):
            raise ValueError(f'bad region {region!r} (want x,y,w,h)')
        x, y, w, h = vals
    if w <= 0 or h <= 0:
        raise ValueError('region w/h must be positive')
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(width, x + w), min(height, y + h)
    if x1 <= x0 or y1 <= y0:
        raise ValueError('region lies outside the image')
    return (x0, y0, x1 - x0, y1 - y0)


def _ssim_luminance(ya: np.ndarray, yb: np.ndarray) -> float:
    """Mean 8x8-window SSIM over luminance; global SSIM for small regions."""
    c1 = (0.01 * 255.0) ** 2
    c2 = (0.03 * 255.0) ** 2

    def window_ssim(a, b):
        ma, mb = float(a.mean()), float(b.mean())
        va = float(((a - ma) ** 2).mean())
        vb = float(((b - mb) ** 2).mean())
        cov = float(((a - ma) * (b - mb)).mean())
        return ((2.0 * ma * mb + c1) * (2.0 * cov + c2)) / (
            (ma * ma + mb * mb + c1) * (va + vb + c2))

    rh, rw = ya.shape
    scores = []
    ty = 0
    while ty + 8 <= rh:
        tx = 0
        while tx + 8 <= rw:
            scores.append(window_ssim(ya[ty:ty + 8, tx:tx + 8],
                                      yb[ty:ty + 8, tx:tx + 8]))
            tx += 8
        ty += 8
    if scores:
        return float(sum(scores) / len(scores))
    return float(window_ssim(ya, yb))


def compare_images(path_a, path_b, region=None, diff_out=None) -> dict:
    with Image.open(path_a) as im:
        a_full = np.asarray(im.convert('RGBA'))
    with Image.open(path_b) as im:
        b_full = np.asarray(im.convert('RGBA'))
    if a_full.shape != b_full.shape:
        raise ValueError(f'image size mismatch: {a_full.shape} vs {b_full.shape}')
    height, width = int(a_full.shape[0]), int(a_full.shape[1])
    rx, ry, rw, rh = _parse_region(region, width, height)
    a = a_full[ry:ry + rh, rx:rx + rw].astype(np.float64)
    b = b_full[ry:ry + rh, rx:rx + rw].astype(np.float64)
    diff = np.abs(a - b)
    rmse = float(np.sqrt(np.mean(diff * diff))) if diff.size else 0.0
    mae = float(np.mean(diff)) if diff.size else 0.0
    max_delta = int(diff.max()) if diff.size else 0
    max_chan = diff.max(axis=2) if diff.size else np.zeros((rh, rw))
    mismatch = max_chan > 4
    total = int(mismatch.size)
    bad = int(np.count_nonzero(mismatch))
    mismatch_pct = (100.0 * bad / total) if total else 0.0
    if bad:
        rows = np.any(mismatch, axis=1)
        cols = np.any(mismatch, axis=0)
        r0 = int(np.argmax(rows))
        r1 = int(len(rows) - np.argmax(rows[::-1]))
        c0 = int(np.argmax(cols))
        c1 = int(len(cols) - np.argmax(cols[::-1]))
        bbox = [rx + c0, ry + r0, c1 - c0, r1 - r0]
    else:
        bbox = None
    ya = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    yb = 0.299 * b[..., 0] + 0.587 * b[..., 1] + 0.114 * b[..., 2]
    ssim = _ssim_luminance(ya, yb)
    if diff_out is not None:
        d = np.abs(a_full[..., :3].astype(np.int16) - b_full[..., :3].astype(np.int16)) * 4
        img = np.clip(d, 0, 255).astype(np.uint8)
        rgba = np.dstack([img, np.full((height, width), 255, dtype=np.uint8)])
        Image.fromarray(rgba).save(diff_out)
    return {
        'width': width,
        'height': height,
        'region': [rx, ry, rw, rh],
        'rmse': rmse,
        'mae': mae,
        'ssim': ssim,
        'maxChannelDelta': max_delta,
        'mismatchPct': mismatch_pct,
        'diffBbox': bbox,
    }


# --------------------------------------------------------------------------
# Trace rendering CLI
# --------------------------------------------------------------------------

def _viewport_of(trace, frame=None):
    for src in (frame or {}, trace or {}):
        vp = src.get('viewport') if isinstance(src, dict) else None
        nums = _num_list(vp, 2)
        if nums is not None and nums[0] > 0 and nums[1] > 0:
            return (_rint(nums[0]), _rint(nums[1]))
    return (1280, 768)


def _tick_label(tick):
    if isinstance(tick, float) and tick.is_integer():
        return int(tick)
    return tick


def render_trace_file(trace_path, out_dir, store: Pack6AssetStore | None = None):
    with open(trace_path, 'r', encoding='utf-8') as fh:
        trace = json.load(fh)
    store = store if store is not None else Pack6AssetStore()
    raster = ReferenceRasterizer(store)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    manifest = []
    frames = trace.get('frames') if isinstance(trace, dict) else None
    for idx, frame in enumerate(frames or []):
        if not isinstance(frame, dict):
            frame = {}
        tick = _tick_label(frame.get('tick', idx))
        vw, vh = _viewport_of(trace, frame)
        canvas, rendered, skipped = raster.render_frame(frame, (vw, vh))
        name = f'frame_{idx:02d}_tick_{tick}.png'
        Image.fromarray(canvas).save(out / name)
        non_black = int(np.count_nonzero(np.any(canvas[..., :3] > 0, axis=2)))
        manifest.append({
            'frame': idx,
            'tick': tick,
            'path': name,
            'width': vw,
            'height': vh,
            'nonBlackPixels': non_black,
            'opsRendered': rendered,
            'opsSkipped': skipped,
        })
    with (out / 'manifest.json').open('w', encoding='utf-8') as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    # Compact stdout summary (prompt contract): top-level viewport is
    # the first frame's; ok = every frame rendered with no skipped ops.
    # Each frame entry also carries the Pack 5 manifest aliases
    # (frame/width/height) alongside the specified keys.
    first = manifest[0] if manifest else None
    vw0, vh0 = _viewport_of(trace)
    summary_frames = [{
        'index': entry['frame'],
        'frame': entry['frame'],
        'tick': entry['tick'],
        'path': entry['path'],
        'width': entry['width'],
        'height': entry['height'],
        'nonBlackPixels': entry['nonBlackPixels'],
        'opsRendered': entry['opsRendered'],
        'opsSkipped': entry['opsSkipped'],
    } for entry in manifest]
    return {
        'ok': bool(manifest) and all(e['opsSkipped'] == 0 for e in manifest),
        'width': first['width'] if first else vw0,
        'height': first['height'] if first else vh0,
        'frames': summary_frames,
    }


# --------------------------------------------------------------------------
# Self-test (8 checks; real shipped assets only)
# --------------------------------------------------------------------------

def _self_check_containers(store: Pack6AssetStore) -> str:
    mappings, sets = store._ensure_index()
    assert mappings['count'] == 1940, f"Blob M count {mappings['count']} != 1940"
    assert len(sets) == 1940, f'Blob I sets {len(sets)} != 1940'
    doc = store._json_index
    assert doc is not None and doc.get('kind') == 'rop6.imageIndex', 'image-index kind'
    assert _as_int(doc.get('setCount')) == 1940, 'image-index setCount != 1940'
    assert len(doc.get('sets') or []) == 1940, 'image-index sets != 1940'
    # (file, sub) mapping across image00.png..image193.png, incl. image100+.
    src1000 = store.set_pixel_source(1000)
    assert src1000 == ('image100.png', 0), f'set 1000 source {src1000}'
    src1939 = store.set_pixel_source(1939)
    assert src1939 == ('image193.png', 9), f'set 1939 source {src1939}'
    src465 = store.set_pixel_source(465)
    assert src465 == ('image46.png', 5), f'set 465 source {src465}'
    files = {store.set_pixel_source(i)[0] for i in range(len(sets))}
    assert len(files) == 194, f'distinct pixel files {len(files)} != 194'
    for fn in files:
        assert (store.assets6 / 'containers' / fn).is_file(), f'missing container {fn}'
    # Nested costume container decode (/0 catalog + /1/0 blob).
    cat = store.decode_container_path('costume.png', '/0')
    assert len(cat) > 0, 'costume /0 catalog empty'
    blob0 = store.decode_container_path('costume.png', '/1/0')
    assert len(blob0) > 0, 'costume /1/0 blob empty'
    assert store.get_costume_catalog() == cat, 'costume catalog lane mismatch'
    assert store.get_costume_blob(0) == blob0, 'costume blob 0 lane mismatch'
    cand8: list = []
    cand1: list = []
    for s_idx, info in enumerate(sets):
        if len(cand8) >= 24 and len(cand1) >= 24:
            break
        placements = store._placements(s_idx)
        for ii, img in enumerate(info['images']):
            if img['format'] == FMT_RGBA and len(cand8) < 24:
                cand8.append((s_idx, ii))
            elif img['format'] == FMT_RGB565 and len(cand1) < 24:
                pl = placements.get(ii)
                atlas_flags = pl[2] if pl else None
                keyed = bool(img['flags'] & IMGFLAG_TRANSPARENT) or (
                    atlas_flags is not None and bool(atlas_flags & ATLASFLAG_FORCE_RGBA))
                if (img['flags'] & IMGFLAG_ALPHA_PLANE) or keyed:
                    cand1.append((s_idx, ii))

    def probe(cands, want_fmt):
        for s_idx, ii in cands:
            try:
                arr = store._decode_container_image(s_idx, ii)
            except Exception:
                continue
            if arr is None:
                continue
            desc = sets[s_idx]['images'][ii]
            if desc['format'] != want_fmt:
                continue
            if arr.shape == (desc['h'], desc['w'], 4) and bool(np.any(arr > 0)):
                return s_idx, ii, desc, arr
        return None

    f1 = probe(cand1, FMT_RGB565)
    f8 = probe(cand8, FMT_RGBA)
    assert f1 is not None, 'no decodable shipped format=1 (RGB565 alpha/magenta) image found'
    assert f8 is not None, 'no decodable shipped format=8 (RGBA8888) image found'
    s1, i1, d1, a1 = f1
    s8, i8, d8, a8 = f8
    return (f'sets=1940 files=194 costume0={len(cat)}B costume1_0={len(blob0)}B; '
            f'fmt1 set={s1} img={i1} {d1["w"]}x{d1["h"]} flags=0x{d1["flags"]:04x} '
            f'shape={a1.shape}; fmt8 set={s8} img={i8} {d8["w"]}x{d8["h"]} '
            f'flags=0x{d8["flags"]:04x} shape={a8.shape}')


def _self_check_sprite(store: Pack6AssetStore) -> str:
    cands = [232, 247, 394, 391, 79]
    blob_dir = store.assets6 / 'blobs' / 'sprite.png'
    if blob_dir.is_dir():
        names = sorted(p.name for p in blob_dir.glob('1_*.bin'))
        for name in names:
            m = re.fullmatch(r'1_(\d+)\.bin', name)
            if m:
                cands.append(int(m.group(1)))
    seen = set()
    for set_no in cands:
        if set_no in seen:
            continue
        seen.add(set_no)
        image_set = store.sprite_image_set(set_no)
        if image_set is None:
            continue
        try:
            arr = store.get_image(image_set, 0)
        except Exception:
            continue
        if arr is not None and arr.ndim == 3 and arr.shape[2] == 4 \
                and arr.shape[0] > 0 and arr.shape[1] > 0 and bool(np.any(arr > 0)):
            return f'sprite set={set_no} imageSetNo={image_set} img0 shape={arr.shape}'
    raise AssertionError('no shipped sprite set resolved+decoded img 0')


def _self_check_text(raster: ReferenceRasterizer) -> str:
    eng = raster.text_engine
    text = '회색\x072도시\x0b'
    chars = [(ch, rgb) for ch, rgb in _parse_styled_chars(text, (255, 255, 255))
             if ch != '\n']
    laid = eng.layout_layer(0, 38, [chars], [0.0], [60], 1.0, (0, 0, 0))
    assert laid is not None, 'text layer layout produced no ink'
    layer, _ox, _oy = laid
    canvas = np.zeros((100, 300, 4), dtype=np.uint8)
    canvas[..., 3] = 255
    raster.composite(canvas, layer, 10, 10, 'source-over', 1.0, None)

    def count_exact(arr, rgb, need_alpha):
        m = (arr[..., 0] == rgb[0]) & (arr[..., 1] == rgb[1]) & (arr[..., 2] == rgb[2])
        if need_alpha:
            m &= arr[..., 3] == 255
        return int(np.count_nonzero(m))

    palette2 = (136, 119, 52)  # ROP6_TEXT_PALETTE[2] == '#887734'
    white_layer = count_exact(layer, (255, 255, 255), True)
    palette_layer = count_exact(layer, palette2, True)
    black_layer = count_exact(layer, (0, 0, 0), True)
    white_canvas = count_exact(canvas, (255, 255, 255), False)
    palette_canvas = count_exact(canvas, palette2, False)
    assert white_layer > 0 and white_canvas > 0, 'white glyph pixels missing'
    assert palette_layer > 0 and palette_canvas > 0, \
        'palette2 (#887734) glyph pixels missing'
    assert black_layer > 0, 'black outline pixels missing'
    # Alpha honoring: a validated alpha==0 text op renders (returns True)
    # but paints nothing.
    c0 = np.zeros((100, 300, 4), dtype=np.uint8)
    c0[..., 3] = 255
    before = c0.copy()
    op0 = {'kind': 'text', 'box': [10, 10, 300, 45], 'text': text,
           'color': '#ffffff', 'outlineColor': '#000000', 'fontSlot': 0,
           'alpha': 0, 'clip': [10, 10, 300, 45]}
    assert raster.render_text(c0, op0) is True, 'alpha-0 text op not validated-rendered'
    assert bool(np.array_equal(c0, before)), 'alpha-0 text op modified the canvas'
    # Clip honoring: no ink lands outside the clip rect.
    c1 = np.zeros((100, 300, 4), dtype=np.uint8)
    c1[..., 3] = 255
    clip = [10, 10, 40, 30]
    op1 = {**op0, 'alpha': 255, 'clip': clip}
    assert raster.render_text(c1, op1), 'clipped text op produced no ink'
    outside = c1.copy()
    cx, cy, cw2, ch2 = clip
    outside[cy:cy + ch2, cx:cx + cw2] = 0
    outside[..., 3] = 0
    assert not bool(np.any(outside[..., :3] > 0)), 'text ink escaped the clip rect'
    # Explicit slots win over the shared Nanum family name and an explicit
    # canonical px size wins over the family fallback when no slot is given.
    nanum_font = 'NanumBarunGothic'
    assert _font_slot_of({'fontSlot': 0, 'font': nanum_font}) == 0, \
        'explicit slot 0 lost to the Nanum family'
    assert _font_slot_of({'fontSlot': 1, 'font': nanum_font}) == 1, \
        'explicit slot 1 not honored'
    assert _font_slot_of({'fontSlot': '0', 'font': nanum_font}) == 0, \
        'string slot 0 not honored'
    assert _font_slot_of({'fontSlot': 'slot1', 'font': nanum_font}) == 1, \
        'string slot1 not honored'
    assert _font_slot_of({'font': nanum_font, 'fontSize': 38}) == 0, \
        'canonical 38px size lost to the Nanum family'
    assert _font_slot_of({'font': '38px ' + nanum_font}) == 0, \
        'font string 38px lost to the Nanum family'
    assert _font_slot_of({'font': nanum_font, 'fontSize': 28}) == 1, \
        'canonical 28px size not resolved to slot 1'

    def styled(s):
        return [(c, (255, 255, 255)) for c in s]

    # Slot 0 letter space follows each nonspace char including the last
    # char and never follows a space or a tab.
    adv_a0 = eng.glyph(0, 38, 'A')[3]
    adv_space0 = eng.glyph(0, 38, ' ')[3]
    assert math.isclose(eng.line_width(0, 38, styled('A'), 1.0),
                        adv_a0 + 1.0), 'trailing nonspace letter space missing'
    assert math.isclose(eng.line_width(0, 38, styled('AA'), 1.0),
                        2.0 * (adv_a0 + 1.0)), 'nonspace letter space mismatch'
    assert math.isclose(eng.line_width(0, 38, styled('A '), 1.0),
                        adv_a0 + 1.0 + adv_space0), 'letter space added after trailing space'
    assert math.isclose(eng.line_width(0, 38, styled(' A'), 1.0),
                        adv_space0 + adv_a0 + 1.0), 'letter space added after leading space'
    assert math.isclose(eng.line_width(0, 38, styled('A\tA'), 1.0),
                        adv_a0 + 1.0 + adv_space0 * 4.0 + adv_a0 + 1.0), \
        'tab step mismatch in slot 0'
    assert math.isclose(eng.line_width(0, 38, styled('A\t'), 1.0),
                        adv_a0 + 1.0 + adv_space0 * 4.0), \
        'letter space added after trailing tab'
    # Slot 1 uses the fixed 8px space and the fixed 32px tab at 28px.
    adv_a1 = eng.glyph(1, 28, 'A')[3]
    assert math.isclose(eng.line_width(1, 28, styled('A A'), 0.0),
                        adv_a1 + 8.0 + adv_a1), 'slot 1 fixed space mismatch'
    assert math.isclose(eng.line_width(1, 28, styled('\t'), 0.0), 32.0), \
        'slot 1 fixed tab mismatch'
    # layout_layer applies the same pen steps between glyphs as line_width.
    hangul = '가'
    laid_aa = eng.layout_layer(0, 38, [styled(hangul * 2)], [0.0], [60], 1.0, None)
    laid_asa = eng.layout_layer(0, 38, [styled(hangul + ' ' + hangul)],
                                [0.0], [60], 1.0, None)
    laid_ata = eng.layout_layer(0, 38, [styled(hangul + '\t' + hangul)],
                                [0.0], [60], 1.0, None)
    assert laid_aa is not None and laid_asa is not None and laid_ata is not None, \
        'spacing layout produced no ink'
    width_aa = int(laid_aa[0].shape[1])
    assert abs((int(laid_asa[0].shape[1]) - width_aa) - adv_space0) <= 1.0, \
        'layout_layer space step mismatch'
    assert abs((int(laid_ata[0].shape[1]) - width_aa) - adv_space0 * 4.0) <= 1.0, \
        'layout_layer tab step mismatch'
    # Integer centering shifts by size >> 1 while fractional inputs keep
    # the exact half offset.
    assert _centered_anchor(100.0, 41.0) == 80.0, 'integer centering mismatch'
    assert _centered_anchor(100.0, 40.0) == 80.0, 'even integer centering mismatch'
    assert math.isclose(_centered_anchor(100.0, 41.5), 79.25), \
        'fractional size centering mismatch'
    assert math.isclose(_centered_anchor(100.5, 41.0), 80.0), \
        'fractional anchor centering mismatch'
    return (f'white={white_layer} palette2={palette_layer} blackOutline={black_layer} '
            f'canvasWhite={white_canvas} canvasPalette2={palette_canvas} '
            f'alpha0NoPaint=True clipHonored=True explicitSlots=True '
            f'nativeSpacing=True integerCenter=True')


def _self_check_vivid() -> str:
    cases = [((0.5, 0.25), 0.0), ((0.2, 0.75), 0.4), ((0.0, 0.0), 0.0), ((1.0, 1.0), 1.0)]
    for (b, s), want in cases:
        got = vivid_light_channel(b, s)
        assert got == want or math.isclose(got, want, rel_tol=0.0, abs_tol=1e-12), \
            f'vivid({b},{s})={got} want {want}'
    return 'vivid(0.5,0.25)=0.0 vivid(0.2,0.75)=0.4 vivid(0,0)=0.0 vivid(1,1)=1.0'


def _self_check_compare() -> str:
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        xs = np.arange(64, dtype=np.int32)[None, :]
        ys = np.arange(48, dtype=np.int32)[:, None]
        base = np.zeros((48, 64, 4), dtype=np.uint8)
        base[..., 0] = ((xs * 8) % 256).astype(np.uint8)
        base[..., 1] = ((ys * 8) % 256).astype(np.uint8)
        base[..., 2] = (((xs + ys) * 4) % 256).astype(np.uint8)
        base[..., 3] = 255
        pa, pb = td / 'a.png', td / 'b.png'
        Image.fromarray(base).save(pa)
        Image.fromarray(base).save(pb)
        same = compare_images(pa, pb)
        assert same['ssim'] == 1.0, f"identical ssim {same['ssim']} != 1.0"
        assert same['rmse'] == 0.0, f"identical rmse {same['rmse']} != 0.0"
        assert same['mismatchPct'] == 0.0, f"identical mismatchPct {same['mismatchPct']} != 0.0"
        assert same['diffBbox'] is None, f"identical bbox {same['diffBbox']} != None"

        def canary(name, mutated, want_bbox):
            pc = td / f'{name}.png'
            Image.fromarray(mutated).save(pc)
            got = compare_images(pa, pc)
            assert got['mismatchPct'] > 0.0, f'{name} not detected (mismatchPct)'
            assert got['ssim'] < 1.0, f"{name} not detected (ssim {got['ssim']})"
            assert got['diffBbox'] == want_bbox, \
                f"{name} bbox {got['diffBbox']} != {want_bbox}"
            return got

        patched = base.copy()
        patched[10:20, 15:25] = (255, 0, 128, 255)
        d_patch = canary('patch', patched, [15, 10, 10, 10])
        shifted = base.copy()
        shifted[:, 1:] = base[:, :-1]
        d_shift = canary('shift', shifted, [1, 0, 63, 48])
        alphaed = base.copy()
        alphaed[30:38, 40:50] = (255, 255, 255, 0)
        d_alpha = canary('alpha', alphaed, [40, 30, 10, 8])
        return (f"identical ssim=1.0 rmse=0.0; "
                f"patch mismatchPct={d_patch['mismatchPct']:.4f} "
                f"ssim={d_patch['ssim']:.6f} bbox={d_patch['diffBbox']}; "
                f"shift mismatchPct={d_shift['mismatchPct']:.4f} "
                f"ssim={d_shift['ssim']:.6f} bbox={d_shift['diffBbox']}; "
                f"alpha mismatchPct={d_alpha['mismatchPct']:.4f} "
                f"ssim={d_alpha['ssim']:.6f} bbox={d_alpha['diffBbox']}")


def _self_check_wrapped_styled(raster: ReferenceRasterizer) -> str:
    palette6 = (165, 111, 40)  # ROP6_TEXT_PALETTE[6] == '#a56f28'
    white = (255, 255, 255)
    styled_runs = [
        {'text': 'HELLO ', 'colorIndex': 0},
        {'text': 'ORANGE', 'colorIndex': 6},
        {'text': ' WORLD', 'colorIndex': 0},
    ]
    # Palette-6 run spans the wrap: 'ORA' on line 1, 'NGE' on line 2.
    op = {
        'kind': 'text',
        'box': [10, 10, 420, 90],
        'color': '#ffffff',
        'fontSize': 38,
        'lineHeight': 40,
        'styledRuns': styled_runs,
        'wrappedLines': [{'text': 'HELLO ORA'}, {'text': 'NGE WORLD'}],
    }
    lines = _text_lines_of(op, white)
    assert len(lines) == 2, f'wrapped+styled lines {len(lines)} != 2'
    assert ''.join(ch for ch, _ in lines[0]) == 'HELLO ORA', \
        f"line0 {''.join(ch for ch, _ in lines[0])!r}"
    assert ''.join(ch for ch, _ in lines[1]) == 'NGE WORLD', \
        f"line1 {''.join(ch for ch, _ in lines[1])!r}"
    palette_chars = ''.join(ch for ln in lines for ch, rgb in ln if rgb == palette6)
    assert palette_chars == 'ORANGE', f'palette6 chars {palette_chars!r} != ORANGE'
    assert all(rgb == palette6 for _, rgb in lines[0][6:9]), 'line0 palette6 RGB mismatch'
    assert all(rgb == palette6 for _, rgb in lines[1][0:3]), 'line1 palette6 RGB mismatch'
    assert all(rgb == white for _, rgb in lines[0][:6]), 'line0 white RGB mismatch'
    assert all(rgb == white for _, rgb in lines[1][3:]), 'line1 white RGB mismatch'

    # Empty wrappedLines falls back to the styled text as a single line.
    empty_lines = _text_lines_of({**op, 'wrappedLines': []}, white)
    assert len(empty_lines) == 1, f'empty wrapped lines {len(empty_lines)} != 1'
    assert ''.join(ch for ch, _ in empty_lines[0]) == 'HELLO ORANGE WORLD'

    # Render the 2-line wrapped text: distinct rows + exact palette pixels.
    canvas = np.zeros((220, 500, 4), dtype=np.uint8)
    canvas[..., 3] = 255
    assert raster.render_text(canvas, op), 'render_text produced no ink'
    orange_mask = ((canvas[..., 0] == palette6[0]) & (canvas[..., 1] == palette6[1])
                   & (canvas[..., 2] == palette6[2]))
    orange_count = int(np.count_nonzero(orange_mask))
    assert orange_count > 0, 'exact palette6 pixels missing on canvas'
    orange_rows = np.flatnonzero(np.any(orange_mask, axis=1))
    assert orange_rows.size > 0, 'no palette6 rows on canvas'
    row_span = int(orange_rows[-1] - orange_rows[0])
    assert row_span >= 10, f'palette6 rows not vertically distinct (span {row_span})'
    mid_row = int((int(orange_rows[0]) + int(orange_rows[-1])) // 2)
    assert bool(np.any(orange_mask[:mid_row + 1])), 'no palette6 pixels in upper line band'
    assert bool(np.any(orange_mask[mid_row + 1:])), 'no palette6 pixels in lower line band'

    # Suffix-page case: wrappedLines starts partway into styledRuns,
    # inside the palette-6 run, and must keep the exact palette RGB.
    suffix_op = {
        **op,
        'wrappedLines': ['ANGE ', 'WORLD'],
    }
    suffix_lines = _text_lines_of(suffix_op, white)
    assert len(suffix_lines) == 2, f'suffix lines {len(suffix_lines)} != 2'
    assert ''.join(ch for ch, _ in suffix_lines[0]) == 'ANGE '
    assert ''.join(ch for ch, _ in suffix_lines[1]) == 'WORLD'
    suffix_orange = ''.join(ch for ln in suffix_lines for ch, rgb in ln if rgb == palette6)
    assert suffix_orange == 'ANGE', f'suffix palette6 chars {suffix_orange!r} != ANGE'
    assert all(rgb == palette6 for _, rgb in suffix_lines[0][:4]), 'suffix palette6 RGB mismatch'

    suffix_canvas = np.zeros((220, 500, 4), dtype=np.uint8)
    suffix_canvas[..., 3] = 255
    assert raster.render_text(suffix_canvas, suffix_op), 'suffix render produced no ink'
    suffix_mask = ((suffix_canvas[..., 0] == palette6[0])
                   & (suffix_canvas[..., 1] == palette6[1])
                   & (suffix_canvas[..., 2] == palette6[2]))
    suffix_count = int(np.count_nonzero(suffix_mask))
    assert suffix_count > 0, 'suffix exact palette6 pixels missing on canvas'
    return (f'lines=2 palette6Pixels={orange_count} palette6RowSpan={row_span} '
            f'suffixPalette6={suffix_orange!r} suffixPixels={suffix_count}')


def _self_check_goldens(store: Pack6AssetStore) -> str:
    names = ['title_idle', 'mainmenu_rest', 'options_default',
             'screenrate_default', 'collection_main']
    parts = []
    with tempfile.TemporaryDirectory() as td:
        for name in names:
            path = store.root / 'tests' / 'fixtures' / 'rop6-parity-ui' / f'{name}.json'
            assert path.is_file(), f'missing golden {name} at {path}'
            summary = render_trace_file(path, Path(td) / name, store)
            assert summary.get('ok'), f'{name}: summary not ok: {summary}'
            assert len(summary.get('frames') or []) >= 1, f'{name}: empty summary'
            f0 = summary['frames'][0]
            assert f0['opsSkipped'] == 0, \
                f"{name}: opsSkipped={f0['opsSkipped']} != 0"
            assert f0['opsRendered'] > 0, f"{name}: opsRendered={f0['opsRendered']} == 0"
            assert summary['width'] == 1280 and summary['height'] == 768, \
                f"{name}: viewport {summary['width']}x{summary['height']} != 1280x768"
            assert f0['nonBlackPixels'] > 0, f'{name}: nonBlackPixels == 0'
            png = Path(td) / name / f0['path']
            same = compare_images(png, png)
            assert same['ssim'] == 1.0 and same['rmse'] == 0.0, \
                f"{name}: self SSIM {same['ssim']} != 1.0"
            with Image.open(png) as im:
                patched_arr = np.asarray(im.convert('RGBA')).copy()
            patched_arr[100:140, 200:260] = (255, 0, 128, 255)
            mutated = Path(td) / f'{name}_mutated.png'
            Image.fromarray(patched_arr).save(mutated)
            diff = compare_images(png, mutated)
            assert diff['ssim'] < 1.0 and diff['mismatchPct'] > 0.0, \
                f"{name}: mutated SSIM {diff['ssim']} not < 1.0"
            parts.append(
                f"{name}: opsRendered={f0['opsRendered']} opsSkipped={f0['opsSkipped']} "
                f"nonBlackPixels={f0['nonBlackPixels']} {summary['width']}x{summary['height']} "
                f"selfSsim=1.0 mutatedSsim={diff['ssim']:.6f}")
        # Fail-closed check: unmapped (-1, -1) image op MUST increment opsSkipped.
        raster = ReferenceRasterizer(store)
        bad_frame = {'ops': [{'kind': 'image', 'formId': 999, 'setNo': -1, 'imgNo': -1,
                              'x': 0, 'y': 0, 'w': 10, 'h': 10, 'alpha': 255}]}
        _c, bad_ren, bad_skip = raster.render_frame(bad_frame, (32, 32))
        assert bad_ren == 0 and bad_skip == 1, \
            f'unmapped (-1,-1) was not fail-closed: rendered={bad_ren} skipped={bad_skip}'
    return '; '.join(parts)


def _self_check_number(raster: ReferenceRasterizer, store: Pack6AssetStore) -> str:
    # Pack 6 CashPointViewer digit tiles (ui-art-host drawImageNumber):
    # image set 112, baseImg 2 -> ten digit glyphs (imgs 2..11).
    tiles = [store.get_image(112, 2 + d) for d in range(10)]
    assert all(t is not None for t in tiles), 'set112 digit tiles 2..11 missing'
    base_op = {
        'kind': 'number', 'box': [20, 15, 200, 24], 'setNo': 112,
        'baseImg': 2, 'digits': 2, 'align': 0, 'leadingZero': False,
        'alpha': 255,
    }

    def render_value(value):
        c = np.zeros((80, 260, 4), dtype=np.uint8)
        c[..., 3] = 255
        assert raster.render_number(c, {**base_op, 'value': value}), \
            f'render_number({value}) produced no ink'
        return c

    canvas42 = render_value(42)
    canvas43 = render_value(43)
    ink42 = int(np.count_nonzero(np.any(canvas42[..., :3] > 0, axis=2)))
    assert ink42 > 0, 'number 42 produced no ink'
    assert not np.array_equal(canvas42, canvas43), \
        'number value change (42 -> 43) did not change ink'
    return f'set=112 baseImg=2 value=42 nonBlack={ink42} tiles=10 shapes={tiles[0].shape}'


def run_self_test() -> int:
    store = Pack6AssetStore()
    raster = ReferenceRasterizer(store)
    checks = [
        ('check1 container decode fmt1+fmt8 + image-index/costume',
         lambda: _self_check_containers(store)),
        ('check2 sprite imageSetNo resolve',
         lambda: _self_check_sprite(store)),
        ('check3 text runs + palette/outline/alpha/clip',
         lambda: _self_check_text(raster)),
        ('check4 vivid-light math', _self_check_vivid),
        ('check5 compare identical/patch/shift/alpha', _self_check_compare),
        ('check6 wrappedLines + styledRuns preserve wrap & color',
         lambda: _self_check_wrapped_styled(raster)),
        ('check7 golden traces render (5 Pack 6 fixtures)',
         lambda: _self_check_goldens(store)),
        ('check8 number digit tiles (set112/base2)',
         lambda: _self_check_number(raster, store)),
    ]
    passed = 0
    for name, fn in checks:
        try:
            detail = fn()
        except Exception as exc:  # noqa: BLE001 - reported, exit code carries failure
            print(f'{name}: FAIL ({exc})')
            continue
        passed += 1
        print(f'{name}: PASS ({detail})')
    if passed == len(checks):
        print(f'self-test: PASS ({passed}/{len(checks)})')
        return 0
    print(f'self-test: FAIL ({passed}/{len(checks)})')
    return 1


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description='Pack 6 deterministic reference rasterizer + comparator')
    parser.add_argument('--trace', metavar='TRACE_JSON')
    parser.add_argument('--out-dir', metavar='DIR')
    parser.add_argument('--compare', nargs=2, metavar=('PNG_A', 'PNG_B'))
    parser.add_argument('--region', metavar='X,Y,W,H')
    parser.add_argument('--diff-out', metavar='DIFF_PNG')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_test()
    if args.compare is not None:
        try:
            result = compare_images(args.compare[0], args.compare[1],
                                    region=args.region, diff_out=args.diff_out)
        except Exception as exc:  # noqa: BLE001 - CLI boundary
            print(f'error: {exc}', file=sys.stderr)
            return 2
        print(json.dumps(result))
        return 0
    if args.trace is not None:
        if not args.out_dir:
            parser.error('--trace requires --out-dir')
        try:
            manifest = render_trace_file(args.trace, args.out_dir)
        except Exception as exc:  # noqa: BLE001 - CLI boundary
            print(f'error: {exc}', file=sys.stderr)
            return 2
        print(json.dumps(manifest))
        return 0
    parser.error('one of --self-test, --compare, or --trace/--out-dir is required')
    return 2


if __name__ == '__main__':
    raise SystemExit(main())
