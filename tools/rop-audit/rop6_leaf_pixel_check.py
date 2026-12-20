#!/usr/bin/env python3
"""Pack 6 leaf-pixel calibrator: verify the rendering primitives below the
draw-list abstraction against actual extracted Pack 6 assets, in headless
Chromium at 1280x768, with pure-Python reference compositors.

Mirrors the design of `rop5_leaf_pixel_check.py`: genuine ES modules are
loaded over an ephemeral localhost HTTP server into a 1280x768 Canvas 2D,
decoded assets come from the real loader (`createRop6AssetLoader` over the
LZMA FTT containers under `public/assets6/containers/`), sprite/costume
blobs are the real `public/assets6/blobs/{sprite,costume}.png/1_*.bin`
records parsed by the real Pack 6 parsers, and every pixel expectation is
computed independently in Python (stdlib only, no PIL/numpy).

Cards:
  1. Identity blit: a fully-opaque 32x32 sub-rect of a real decoded image
     (image set 172, img 1) through `paintCflBlit` must be pixel-exact
     (maxChannelDelta == 0); a whole-image identity through
     `paintRoP6FramePlanned` is reported alongside (premultiply tolerance).
  2. Destination clip (`ctx.clip()` + `plan.clip` single clip state),
     flipX/flipY and 50% alpha through `paintCflBlit`; ALL 11 native link
     blend selectors 0..10 (tbh @0x24cbd4 in `fillFx @0x24cb88`) through
     the real `applyRoP6LinkFx` + `paintRoP6Frame`; `part.link` compositing
     (set 11 frame 1 part 6 -> link 1) and `frame.linkIdx` compositing
     (set 1005 frame 0 -> link 1) through `describeRoP6Frame` +
     `paintRoP6Frame`.
  3. Real `NanumBarunGothic.ttf` (2.33 MB CFF/OTTO) loaded as
     `RoP6NanumGothic` (FontFace + `document.fonts.check` at 38px slot 0
     and 28px slot 1), face metrics from `parseRoP6FaceMetrics`, then
     multi-line wrapped Korean text with inline \\x07 tag colour switches
     via `layoutRoP6DeviceText` + `paintRoP6DeviceText`: exact palette
     fill colours (`ROP6_TEXT_PALETTE`), +1px shadow ink, per-line ink
     bands.
  4. `planRoP6ImageFont` + `paintRoP6ImageFontPlanned` against the real
     set-112 digit glyphs for right (0x14), centre (0x12) and left
     (0x10) alignment: planned x/y must equal the independent Python
     placement exactly, and pixels must composite source-over.
  5. Real costume catalogue (`parseRoP6CostumeCatalog` over
     `blobs/costume.png/0.bin` + `1_0..27.bin`), multi-layer costume
     composite for uid 0 costume 0 through the real portrait path
     (`roP6PortraitPlan` + `paintRoP6Portrait`, which applies per-part
     link fx), verified against a Python layer-order composite of the
     real decoded matched-set images (172/img1 + 173/img43).
  6. Panel repeat modes 0..3 (stretch, tile, overlap tile, mirror tile)
     through the real tiling path (`describeCflTile` + `describeCflBlit`
     + `paintCflBlit` in `src/platform/primitives/cfl-draw.js`, the
     primitive Pack 6 panels tile through; there is no native
     `repeatMode` enum in `src/packs/rop6/**`).

Native selector reference (blend cases, `fillFx @0x24cb88`, tbh @0x24cbd4;
case addresses/setters re-derived from the THEATER binary):
  0 multiply (mode 0x10), 1 lighter/additive (0x400), 2 screen (0x1000),
  3 color-dodge (0x20000), 4 hard-light (0x400000) -- the +0x5c
  AddParamBlending family, same names the Pack 5 sibling pins in
  `ROP5_BLEND_MODES`; 5 color-burn, 6 overlay, 7 vivid-light -- the +0x60
  AddParamPhotoshopBlend family (`ROP5_PS_BLEND_MODES`); selector 7 is
  true W3C/Photoshop vivid-light (color-burn(cb, 2*cs) for cs <= 0.5,
  color-dodge(cb, 2*(cs - 0.5)) otherwise), NOT the project hard-light
  composite pin. 8 gray (+0x70
  AddParamGray, amount = gray strength). 9 (+0x74 setter called with the
  tint word built from link rgb bytes and the amount) is operationalised
  as tint-multiply mixed by amount%. 10 (+0x78 setter with the stack
  struct {u16 tag=2, u8 amount}) is operationalised as invert-by-amount%.
  Cases 9/10 have no proven GL lowering in the repo audits (rop5 refuses
  them as unproven/unshipped); the operationalisation is documented here
  and the current code drops both entirely, so the mismatch is honest
  either way. Shipped sprite data only carries selectors 0,1,2,6 with
  bit4 set (census over all `blobs/sprite.png/1_*.bin`).

The reference math is NEVER weakened to match current output: if
`src/packs/rop6/` drops selectors 3,4,5,7,8,9,10 or ignores
`part.link`/`frame.linkIdx`, `--check` surfaces those exact mismatches.

Usage:
  node scripts/run-python.mjs tools/rop-audit/rop6_leaf_pixel_check.py --check
  node scripts/run-python.mjs tools/rop-audit/rop6_leaf_pixel_check.py --canary
"""
from __future__ import annotations

import argparse
import base64
import binascii
import json
import struct
import subprocess
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VIEW_W = 1280
VIEW_H = 768
PROBE_TIMEOUT_S = 300

# ---------------------------------------------------------------------------
# Pure-Python PNG reader (struct + zlib; copied design from rop5 checker).
# ---------------------------------------------------------------------------

_PNG_SIG = b"\x89PNG\r\n\x1a\n"
_CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
_ADAM7 = ((0, 0, 8, 8), (4, 0, 8, 8), (0, 4, 4, 8), (2, 0, 4, 4), (0, 2, 2, 4), (1, 0, 2, 2), (0, 1, 1, 2))


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def decode_png(data: bytes) -> tuple[int, int, bytes, dict]:
    """Decode a PNG to 8-bit RGBA bytes. Returns (width, height, rgba, info)."""
    if len(data) < 8 or data[:8] != _PNG_SIG:
        raise ValueError("not a PNG (bad signature)")
    pos = 8
    ihdr = None
    plte: bytes = b""
    trns: bytes = b""
    idat = bytearray()
    while pos + 8 <= len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        end = pos + 8 + length
        if end + 4 > len(data):
            raise ValueError(f"truncated chunk {ctype!r}")
        payload = data[pos + 8:end]
        (crc_stored,) = struct.unpack(">I", data[end:end + 4])
        if binascii.crc32(ctype + payload) & 0xFFFFFFFF != crc_stored:
            raise ValueError(f"CRC mismatch in chunk {ctype.decode('ascii', 'replace')}")
        if ctype == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", payload)
        elif ctype == b"PLTE":
            plte = payload
        elif ctype == b"tRNS":
            trns = payload
        elif ctype == b"IDAT":
            idat.extend(payload)
        elif ctype == b"IEND":
            break
        pos = end + 4
    if ihdr is None:
        raise ValueError("missing IHDR")
    width, height, bit_depth, color_type, compression, filtering, interlace = ihdr
    if compression != 0 or filtering != 0:
        raise ValueError(f"unsupported compression/filter method {compression}/{filtering}")
    if color_type not in _CHANNELS:
        raise ValueError(f"unsupported color type {color_type}")
    channels = _CHANNELS[color_type]
    if color_type == 3 and not plte:
        raise ValueError("indexed PNG without PLTE")
    raw = zlib.decompress(bytes(idat))
    bpp = max(1, (channels * bit_depth + 7) // 8)
    grid: list[list[tuple[int, ...]]] = [[(0,) * channels for _ in range(width)] for _ in range(height)]

    def unpack_row(row_bytes: bytes, count: int) -> list[tuple[int, ...]]:
        out: list[tuple[int, ...]] = []
        if bit_depth == 16:
            vals = struct.unpack(f">{len(row_bytes) // 2}H", row_bytes)
            for i in range(count):
                out.append(tuple(vals[i * channels:(i + 1) * channels]))
        elif bit_depth == 8:
            for i in range(count):
                out.append(tuple(row_bytes[i * channels:(i + 1) * channels]))
        else:
            per_byte = 8 // bit_depth
            mask = (1 << bit_depth) - 1
            for px in range(count):
                byte = row_bytes[px // per_byte]
                shift = 8 - bit_depth * (px % per_byte + 1)
                out.append(((byte >> shift) & mask,))
        return out

    def decode_pass(x0, y0, dx, dy, offset):
        pw = max(0, (width - x0 + dx - 1) // dx) if width > x0 else 0
        ph = max(0, (height - y0 + dy - 1) // dy) if height > y0 else 0
        if pw == 0 or ph == 0:
            return offset
        row_len = (pw * channels * bit_depth + 7) // 8
        prev = bytearray(row_len)
        for r in range(ph):
            if offset >= len(raw):
                raise ValueError("truncated IDAT stream")
            ftype = raw[offset]
            offset += 1
            line = bytearray(raw[offset:offset + row_len])
            if len(line) < row_len:
                raise ValueError("truncated IDAT stream")
            offset += row_len
            for i in range(row_len):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                if ftype == 0:
                    predictor = 0
                elif ftype == 1:
                    predictor = a
                elif ftype == 2:
                    predictor = b
                elif ftype == 3:
                    predictor = (a + b) // 2
                elif ftype == 4:
                    predictor = _paeth(a, b, c)
                else:
                    raise ValueError(f"unknown PNG filter {ftype}")
                line[i] = (line[i] + predictor) & 0xFF
            samples = unpack_row(bytes(line), pw)
            y = y0 + r * dy
            for cidx, sample in enumerate(samples):
                grid[y][x0 + cidx * dx] = sample
            prev = line
        return offset

    if interlace == 1:
        offset = 0
        for (x0, y0, dx, dy) in _ADAM7:
            offset = decode_pass(x0, y0, dx, dy, offset)
    elif interlace == 0:
        decode_pass(0, 0, 1, 1, 0)
    else:
        raise ValueError(f"unsupported interlace {interlace}")

    def to8(v: int) -> int:
        if bit_depth == 16:
            return v >> 8
        if bit_depth == 8:
            return v
        return (v * 255) // ((1 << bit_depth) - 1)

    trns_gray = struct.unpack(">H", trns[:2])[0] if color_type == 0 and len(trns) >= 2 else None
    trns_rgb = struct.unpack(">HHH", trns[:6]) if color_type == 2 and len(trns) >= 6 else None
    rgba = bytearray(width * height * 4)
    for y in range(height):
        for x in range(width):
            s = grid[y][x]
            o = (y * width + x) * 4
            if color_type == 3:
                idx = s[0]
                rgba[o] = plte[idx * 3]
                rgba[o + 1] = plte[idx * 3 + 1]
                rgba[o + 2] = plte[idx * 3 + 2]
                rgba[o + 3] = trns[idx] if idx < len(trns) else 255
            elif color_type == 0:
                g = to8(s[0])
                rgba[o] = rgba[o + 1] = rgba[o + 2] = g
                rgba[o + 3] = 0 if (trns_gray is not None and s[0] == trns_gray) else 255
            elif color_type == 2:
                rgba[o], rgba[o + 1], rgba[o + 2] = to8(s[0]), to8(s[1]), to8(s[2])
                rgba[o + 3] = 0 if (trns_rgb is not None and tuple(s) == trns_rgb) else 255
            elif color_type == 4:
                g = to8(s[0])
                rgba[o] = rgba[o + 1] = rgba[o + 2] = g
                rgba[o + 3] = to8(s[1])
            else:
                rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3] = to8(s[0]), to8(s[1]), to8(s[2]), to8(s[3])
    info = {"colorType": color_type, "bitDepth": bit_depth, "interlace": interlace,
            "width": width, "height": height}
    return width, height, bytes(rgba), info


# ---------------------------------------------------------------------------
# Reference compositors + pixel metrics (pure Python, independent math)
# ---------------------------------------------------------------------------

def _round255(v: float) -> int:
    return max(0, min(255, int(v + 0.5)))


def blend_channel(mode: str, cb: float, cs: float) -> float:
    """W3C/Photoshop blend function B(cb, cs) for one channel, inputs 0..1."""
    if mode == "multiply":
        return cb * cs
    if mode == "screen":
        return 1.0 - (1.0 - cb) * (1.0 - cs)
    if mode == "color-dodge":
        return 1.0 if cs >= 1.0 else min(1.0, cb / (1.0 - cs))
    if mode == "color-burn":
        return 0.0 if cs <= 0.0 else max(0.0, 1.0 - (1.0 - cb) / cs)
    if mode == "hard-light":
        return 2.0 * cb * cs if cs <= 0.5 else 1.0 - 2.0 * (1.0 - cb) * (1.0 - cs)
    if mode == "overlay":
        return 2.0 * cb * cs if cb <= 0.5 else 1.0 - 2.0 * (1.0 - cb) * (1.0 - cs)
    if mode == "vivid-light":
        # True Photoshop vivid-light: cs <= 0.5 uses color-burn(cb, 2*cs),
        # cs > 0.5 uses color-dodge(cb, 2*(cs - 0.5)).
        if cs <= 0.5:
            denom = 2.0 * cs
            return 0.0 if denom <= 0.0 else max(0.0, min(1.0, 1.0 - (1.0 - cb) / denom))
        denom = 2.0 * (1.0 - cs)
        return 1.0 if denom <= 0.0 else max(0.0, min(1.0, cb / denom))
    if mode == "difference":
        return abs(cb - cs)
    raise ValueError(f"unknown blend mode {mode}")


def composite_pixel(dst: tuple[int, int, int, int], src: tuple[int, int, int, int],
                    mode: str | None, alpha_mult: float) -> tuple[int, int, int, int]:
    """Composite src over dst. mode None/'source-over' = Porter-Duff over;
    'lighter' = additive; otherwise W3C blend + source-over composite."""
    sa = (src[3] / 255.0) * alpha_mult
    sb = dst[3] / 255.0
    if mode == "lighter":
        ao = min(1.0, sa + sb)
        if ao <= 0.0:
            return (0, 0, 0, 0)
        out = []
        for c in range(3):
            pre = src[c] * sa + dst[c] * sb
            out.append(_round255(min(255.0, pre) / ao))
        return (out[0], out[1], out[2], _round255(ao * 255.0))
    ao = sa + sb * (1.0 - sa)
    if ao <= 0.0:
        return (0, 0, 0, 0)
    out = []
    for c in range(3):
        cs = src[c] / 255.0
        cbv = dst[c] / 255.0
        if mode is None or mode == "source-over":
            co = (cs * sa + cbv * sb * (1.0 - sa)) / ao
        else:
            b = blend_channel(mode, cbv, cs)
            co = (cs * sa * (1.0 - sb) + b * sa * sb + cbv * sb * (1.0 - sa)) / ao
        out.append(_round255(co * 255.0))
    return (out[0], out[1], out[2], _round255(ao * 255.0))


def transform_source(mode: str, px: tuple[int, int, int, int], amount: int,
                     rgb: tuple[int, int, int]) -> tuple[int, int, int, int]:
    """Source pixel transform for selectors 8 (gray), 9 (tint), 10 (invert)."""
    a = max(0.0, min(1.0, amount / 100.0))
    r, g, b, al = px
    if mode == "gray":
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        return (_round255(r * (1.0 - a) + lum * a), _round255(g * (1.0 - a) + lum * a),
                _round255(b * (1.0 - a) + lum * a), al)
    if mode == "tint":
        return (_round255(r * (1.0 - a) + r * rgb[0] / 255.0 * a),
                _round255(g * (1.0 - a) + g * rgb[1] / 255.0 * a),
                _round255(b * (1.0 - a) + b * rgb[2] / 255.0 * a), al)
    if mode == "invert":
        return (_round255(r * (1.0 - a) + (255 - r) * a),
                _round255(g * (1.0 - a) + (255 - g) * a),
                _round255(b * (1.0 - a) + (255 - b) * a), al)
    raise ValueError(f"unknown source transform {mode}")


def pixel_metrics(actual: bytes, expected: bytes) -> dict:
    n = min(len(actual), len(expected)) // 4
    max_delta = 0
    differing = 0
    first: list[dict] = []
    for p in range(n):
        o = p * 4
        d = max(abs(actual[o + c] - expected[o + c]) for c in range(4))
        if d:
            differing += 1
            if d > max_delta:
                max_delta = d
            if len(first) < 4:
                first.append({"index": p, "actual": list(actual[o:o + 4]),
                              "expected": list(expected[o:o + 4]), "delta": d})
    return {"maxChannelDelta": max_delta, "differentPixels": differing,
            "pixelsCompared": n, "lengthMatch": len(actual) == len(expected), "first": first}


def fill_region(w: int, h: int, rgba: tuple[int, int, int, int]) -> bytearray:
    buf = bytearray(w * h * 4)
    px = bytes(rgba)
    for i in range(w * h):
        buf[i * 4:i * 4 + 4] = px
    return buf


def blit_into(buf: bytearray, bw: int, bh: int, ox: int, oy: int,
              src: bytes, sw: int, sh: int, dx: int, dy: int,
              flip_x: bool, flip_y: bool, mode: str | None, alpha_mult: float,
              clip: tuple[int, int, int, int] | None = None,
              amount: int = 100, rgb: tuple[int, int, int] = (0, 0, 0)) -> None:
    """Composite src (1:1) into buf at region offset (ox,oy)+dest(dx,dy).

    buf coordinates are region-local; dest (dx,dy) is in canvas coords.
    clip, when given, is a canvas-coord (x,y,w,h) destination clip.
    """
    for ly in range(sh):
        for lx in range(sw):
            cx = dx + lx
            cy = dy + ly
            if clip is not None:
                qx, qy, qw, qh = clip
                if not (qx <= cx < qx + qw and qy <= cy < qy + qh):
                    continue
            rx = cx - ox
            ry = cy - oy
            if not (0 <= rx < bw and 0 <= ry < bh):
                continue
            px_x = sw - 1 - lx if flip_x else lx
            px_y = sh - 1 - ly if flip_y else ly
            so = (px_y * sw + px_x) * 4
            spx = (src[so], src[so + 1], src[so + 2], src[so + 3])
            if mode in ("gray", "tint", "invert"):
                spx = transform_source(mode, spx, amount, rgb)
                eff_mode = None
            else:
                eff_mode = mode
            do = (ry * bw + rx) * 4
            dpx = (buf[do], buf[do + 1], buf[do + 2], buf[do + 3])
            out = composite_pixel(dpx, spx, eff_mode, alpha_mult)
            buf[do:do + 4] = bytes(out)


def subrect_rgba(src: bytes, sw: int, sx: int, sy: int, w: int, h: int) -> bytes:
    out = bytearray(w * h * 4)
    for y in range(h):
        so = ((sy + y) * sw + sx) * 4
        out[y * w * 4:(y + 1) * w * 4] = src[so:so + w * 4]
    return bytes(out)


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _unb64(s: str) -> bytes:
    return base64.b64decode(s)


def _hex_rgb(css: str) -> tuple[int, int, int]:
    h = css.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


# Selector reference table: selector -> (mode, kind)
# kind: 'blend' (W3C blend, alpha_mult=amount/100), 'gray'/'tint'/'invert'
# (source transform by amount%, then source-over at full alpha).
SELECTOR_REFERENCE = {
    0: ("multiply", "blend"),
    1: ("lighter", "blend"),
    2: ("screen", "blend"),
    3: ("color-dodge", "blend"),
    4: ("hard-light", "blend"),
    5: ("color-burn", "blend"),
    6: ("overlay", "blend"),
    7: ("vivid-light", "blend"),  # true W3C/Photoshop vivid-light (see header)
    8: ("gray", "gray"),
    9: ("tint", "tint"),
    10: ("invert", "invert"),
}
SELECTOR_TOLERANCE = {8: 4, 9: 4, 10: 4}


def pattern_rgba(size: int = 16) -> bytes:
    quadrants = [(242, 250, 24, 255), (24, 250, 242, 255), (153, 177, 19, 255), (255, 255, 255, 255)]
    out = bytearray(size * size * 4)
    half = size // 2
    for y in range(size):
        for x in range(size):
            q = quadrants[(1 if x >= half else 0) + (2 if y >= half else 0)]
            o = (y * size + x) * 4
            out[o:o + 4] = bytes(q)
    return bytes(out)


def blend_fixtures(size: int = 16) -> tuple[bytes, bytes]:
    """Deterministic source (varied alpha) + opaque destination gradients."""
    src = bytearray(size * size * 4)
    dst = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            o = (y * size + x) * 4
            src[o:o + 4] = bytes(((x * 37 + y * 11) % 256, (x * 17 + y * 53) % 256,
                                  (x * 91 + y * 29) % 256, 128 + ((x + y) % 4) * 32))
            dst[o:o + 4] = bytes(((200 - x * 9) % 256, (60 + y * 13) % 256,
                                  (80 + x * 5 + y * 7) % 256, 255))
    return bytes(src), bytes(dst)


def solid_variant_rgba(seed: int, size: int = 16) -> bytes:
    out = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            o = (y * size + x) * 4
            out[o:o + 4] = bytes(((seed * 61 + x * 13 + y * 3) % 256,
                                  (seed * 37 + x * 5 + y * 19) % 256,
                                  (seed * 91 + x * 23 + y * 7) % 256,
                                  200 if (x + y + seed) % 3 else 255))
    return bytes(out)


# ---------------------------------------------------------------------------
# Chromium probe (tiny Node + playwright-core script, modules served locally)
# ---------------------------------------------------------------------------

PROBE_JS = r"""
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const ROOT = process.cwd();
const cfgChunks = [];
for await (const chunk of process.stdin) cfgChunks.push(chunk);
const cfg = JSON.parse(Buffer.concat(cfgChunks).toString('utf-8'));
const CANARY = cfg.canary === true;
const pageErrors = [];

const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.bin': 'application/octet-stream' };
const HTML = '<!doctype html><html><head><meta charset="utf-8"><title>rop6 leaf probe</title></head><body><canvas id="c" width="1280" height="768"></canvas></body></html>';
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(HTML); return; }
    let root = null;
    let rel = decodeURIComponent(url.pathname);
    if (rel.startsWith('/src/')) { root = join(ROOT, 'src'); rel = rel.slice('/src/'.length); }
    else if (rel.startsWith('/assets6/')) { root = join(ROOT, 'public', 'assets6'); rel = rel.slice('/assets6/'.length); }
    else if (rel.startsWith('/public/')) { root = join(ROOT, 'public'); rel = rel.slice('/public/'.length); }
    if (!root) { res.writeHead(404); res.end('not found'); return; }
    const file = resolve(root, '.' + sep + rel);
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end('forbidden'); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

let browser = null;
try {
  browser = await chromium.launch({ headless: true, args: ['--force-color-profile=srgb'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 768 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  const result = await page.evaluate(async (cfg) => {
    const CANARY = cfg.canary === true;
    const b64 = (bytes) => { let s = ''; const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
    const unb64 = (s) => { const bin = atob(s); const u8 = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; };
    const region = (x, y, w, h) => b64(ctx.getImageData(x, y, w, h).data);

    const mDraw = await import('/src/platform/primitives/cfl-draw.js');
    const mSprite = await import('/src/packs/rop6/render/sprite.js');
    const mFrame = await import('/src/packs/rop6/render/frame.js');
    const mText = await import('/src/packs/rop6/render/text.js');
    const mTextPaint = await import('/src/packs/rop6/render/text-painter.js');
    const mCostume = await import('/src/packs/rop6/render/costume.js');
    const mPaint = await import('/src/packs/rop6/render/paint.js');
    const mAssets = await import('/src/packs/rop6/resources/assets.js');

    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const makeCanvas = (rgbaB64, w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').putImageData(new ImageData(unb64(rgbaB64), w, h), 0, 0);
      return c;
    };
    const canvasOfRaw = (raw) => {
      const w = raw.w ?? raw.width; const h = raw.h ?? raw.height;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const rgba = raw.rgba instanceof Uint8Array ? raw.rgba : new Uint8ClampedArray(raw.rgba);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), w, h), 0, 0);
      return c;
    };
    // Host drawable glue (mirrors rop6PaintCtxOf in host/assets-prefetch.js):
    // painters hand us {width,height,rgba} records; convert to canvases.
    const pctx = new Proxy(ctx, {
      get(t, k) {
        if (k === 'drawImage') return (src, ...rest) => {
          let d = src;
          if (src && typeof src === 'object' && typeof src.getContext !== 'function' && src.rgba) d = canvasOfRaw(src);
          if (d) t.drawImage(d, ...rest);
        };
        const v = t[k];
        return typeof v === 'function' ? v.bind(t) : v;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
    const clear = (fill) => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, 1280, 768); if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, 1280, 768); } ctx.restore(); };

    const fetchBytes = async (rel) => { const r = await fetch('/assets6/' + rel); if (!r.ok) throw new Error(rel + ' HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer()); };
    const fetchJson = async (rel) => { const r = await fetch('/assets6/' + rel); if (!r.ok) throw new Error(rel + ' HTTP ' + r.status); return r.json(); };
    const loader = mAssets.createRop6AssetLoader({ fetchBytes, fetchJson });
    const imgCache = new Map();
    const loadImg = async (set, img) => {
      const k = set + '/' + img;
      if (!imgCache.has(k)) {
        const raw = await loader.loadImage(set, img);
        imgCache.set(k, { w: raw.w, h: raw.h, rgba: raw.rgba, canvas: canvasOfRaw(raw) });
      }
      return imgCache.get(k);
    };
    const fetchBin = async (rel) => { const r = await fetch('/assets6/' + rel); if (!r.ok) throw new Error(rel + ' HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer()); };

    // Decode the real images every card needs.
    const img172_1 = await loadImg(172, 1);
    const img173_43 = await loadImg(173, 43);
    const glyphImgs = [];
    for (let im = 2; im <= 13; im += 1) { const g = await loadImg(112, im); glyphImgs.push({ img: im, w: g.w, h: g.h, rgba: b64(g.rgba) }); }
    const glyphOf = (img) => imgCache.get('112/' + img);

    // Find a fully-opaque 32x32 sub-rect in set172/img1 (decoded bytes).
    let opaqueAt = null;
    outer: for (let y = 0; y + 32 <= img172_1.h; y += 2) {
      for (let x = 0; x + 32 <= img172_1.w; x += 2) {
        let okk = true;
        for (let yy = y; yy < y + 32 && okk; yy++) for (let xx = x; xx < x + 32; xx++) { if (img172_1.rgba[(yy * img172_1.w + xx) * 4 + 3] !== 255) { okk = false; break; } }
        if (okk) { opaqueAt = { x, y }; break outer; }
      }
    }

    // ---- Card 1a: identity blit of the opaque sub-rect via paintCflBlit.
    clear();
    const c1x = CANARY ? 11 : 8;
    const plan1 = mDraw.describeCflBlit({ imgW: img172_1.w, imgH: img172_1.h, sx: opaqueAt.x, sy: opaqueAt.y, sw: 32, sh: 32, dx: c1x, dy: 8, align: 0, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 }, flip: 0, clip: null });
    const draws1 = mDraw.paintCflBlit(ctx, plan1, img172_1.canvas);
    const card1Region = region(8, 8, 32, 32);
    const card1Png = canvas.toDataURL('image/png');

    // ---- Card 1b: whole-image identity via paintRoP6FramePlanned.
    clear();
    const plan1b = { set: 172, frame: { parts: [{ image: 1, imgW: img172_1.w, imgH: img172_1.h, x: 8, y: 8, flip: 0, fx: mSprite.freshRoP6Fx() }] } };
    const draws1b = mFrame.paintRoP6FramePlanned(pctx, plan1b, { image: (set, img) => { const g = imgCache.get(set + '/' + img); return g ? { w: g.w, h: g.h, rgba: g.rgba } : null; } });
    const card1bRegion = region(8, 8, 64, 64);

    // ---- Card 2a: clip + flipX/flipY + alpha 50 via paintCflBlit.
    clear('#203040');
    const clipBox = { x: 110, y: 80, w: 20, h: 64 };
    let clipState = mDraw.freshCflClipState('single');
    clipState = mDraw.pushCflClip(clipState, { x: 100, y: 72, w: 60, h: 40 });
    const plan2a = mDraw.describeCflBlit({ imgW: img172_1.w, imgH: img172_1.h, sx: opaqueAt.x, sy: opaqueAt.y, sw: 40, sh: 20, dx: CANARY ? 103 : 100, dy: 80, align: 0, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 50 }, flip: 3, clip: clipState });
    ctx.save();
    if (!CANARY) { ctx.beginPath(); ctx.rect(clipBox.x, clipBox.y, clipBox.w, clipBox.h); ctx.clip(); }
    const draws2a = mDraw.paintCflBlit(ctx, plan2a, img172_1.canvas);
    ctx.restore();
    const card2aRegion = region(96, 72, 56, 36);

    // ---- Card 2b: all 11 link blend selectors via applyRoP6LinkFx + paintRoP6Frame.
    const blendSrc = makeCanvas(cfg.blendSrcRGBA, 16, 16);
    const blendDst = makeCanvas(cfg.blendDstRGBA, 16, 16);
    const blends = [];
    for (let sel = 0; sel <= 10; sel += 1) {
      clear();
      const bx = 20 + (sel % 6) * 40;
      const by = 160 + Math.floor(sel / 6) * 40;
      ctx.drawImage(blendDst, bx, by);
      const fx = mSprite.freshRoP6Fx();
      if (!CANARY) mSprite.applyRoP6LinkFx(fx, { flags: 0x10, amount: 70, scaleX: 100, scaleY: 100, rot: 0, selector: sel, rgb: [180, 90, 40] });
      const part = { image: 0, imgW: 16, imgH: 16, x: bx, y: by, originX: bx, originY: by, flip: 0, fx };
      const draws = mSprite.paintRoP6Frame(pctx, { parts: [part] }, { image: () => blendSrc });
      blends.push({ selector: sel, x: bx, y: by, draws, fxBlend: fx.blend, fxAlpha: fx.alpha, fxBlendAlpha: fx.blendAlpha, notes: fx.notes.slice(), region: region(bx, by, 16, 16) });
    }

    // ---- Card 2c: part.link (set 11 frame 1, exactly one linked part:
    // part 6 -> link 1, flags 0x19, amount 2, selector 1, no scale/rot)
    // via describeRoP6Frame + paintRoP6Frame. pt chosen so the linked
    // part lands at (400,200); no other part intersects that 16x16.
    const set11 = mSprite.parseRoP6SpriteSet(await fetchBin('blobs/sprite.png/1_11.bin'), 11);
    const variantCanvases = cfg.variantRGBAs.map((v, i) => makeCanvas(v, 16, 16));
    clear();
    ctx.drawImage(blendDst, 400, 200);
    const images11 = new Map();
    for (const p of set11.frames[1].parts) if (!images11.has(p.image)) images11.set(p.image, { w: 16, h: 16 });
    const plan2c = mSprite.describeRoP6Frame(set11, 1, { pt: { x: 82, y: 167 }, fx: mSprite.freshRoP6Fx(), images: images11 });
    const draws2c = mSprite.paintRoP6Frame(pctx, { parts: plan2c.parts }, { image: (i) => variantCanvases[i % variantCanvases.length] });
    const linkedPart = plan2c.parts.find((p) => p.link > 0);
    const linkedLink = linkedPart ? set11.links[linkedPart.link] : null;
    const card2c = { frameLink: plan2c.frameLink, parts: plan2c.parts.map((p) => ({ image: p.image, x: p.x, y: p.y, flip: p.flip, link: p.link, fxBlend: p.fx.blend, fxAlpha: p.fx.alpha, fxBlendAlpha: p.fx.blendAlpha })), linkedLink: linkedLink ? { flags: linkedLink.flags, amount: linkedLink.amount, selector: linkedLink.selector } : null, draws: draws2c, region: region(400, 200, 16, 16), regionOrigin: [400, 200] };

    // ---- Card 2d: frame.linkIdx (set 1005 frame 0) via describeRoP6Frame.
    const set1005 = mSprite.parseRoP6SpriteSet(await fetchBin('blobs/sprite.png/1_1005.bin'), 1005);
    clear();
    ctx.drawImage(blendDst, 500, 200);
    const images1005 = new Map();
    for (const p of set1005.frames[0].parts) if (!images1005.has(p.image)) images1005.set(p.image, { w: 16, h: 16 });
    const plan2d = mSprite.describeRoP6Frame(set1005, 0, { pt: { x: 500, y: 200 }, fx: mSprite.freshRoP6Fx(), images: images1005 });
    const draws2d = mSprite.paintRoP6Frame(pctx, { parts: plan2d.parts }, { image: (i) => variantCanvases[i % variantCanvases.length] });
    const fl = set1005.links[set1005.frames[0].linkIdx];
    const card2d = { frameLinkIdx: set1005.frames[0].linkIdx, frameLink: plan2d.frameLink, link: fl ? { flags: fl.flags, amount: fl.amount, selector: fl.selector } : null, parts: plan2d.parts.map((p) => ({ image: p.image, x: p.x, y: p.y, flip: p.flip, link: p.link })), draws: draws2d, region: region(500, 200, 48, 32) };

    // ---- Card 3: font load + device text with tag colours.
    const fontBuf = await (await fetch('/assets6/fonts/NanumBarunGothic.ttf')).arrayBuffer();
    let faceStatus = 'skipped-canary';
    let faceLoaded = false;
    if (!CANARY) {
      const face = new FontFace('RoP6NanumGothic', fontBuf);
      document.fonts.add(face);
      await face.load();
      faceStatus = face.status;
      faceLoaded = face.status === 'loaded';
    }
    const fontChecks = {
      slot0_38px: document.fonts.check('38px "RoP6NanumGothic"', '한국어'),
      slot1_28px: document.fonts.check('28px "RoP6NanumGothic"', '한국어'),
    };
    let metricsInfo = null;
    let metrics = null;
    if (!CANARY) {
      try {
        metrics = mText.parseRoP6FaceMetrics(new Uint8Array(fontBuf));
        metricsInfo = { upem: metrics.upem, asc: metrics.asc, desc: metrics.desc, hasHangul: metrics.has(0xD55C), hasCity: metrics.has(0xC131) };
      } catch (e) { metricsInfo = { error: String(e && e.message || e) }; }
    }
    const measurer = mTextPaint.createRoP6TxtMeasurer(ctx);
    if (metrics) measurer.setFace(metrics);
    const tagDigitA = CANARY ? '9' : '2';
    const text0 = '\u0007' + tagDigitA + '한국어 회색도시 이야기' + '\u000b' + '\u00073' + ' 다크나이트 속으로 들어간다 ' + '\u000b' + '\u00077' + '마지막 줄입니다';
    const bytes0 = new TextEncoder().encode(text0);
    const layout0 = mText.layoutRoP6DeviceText(bytes0, { slot: 0, maxWidth: 300, advance: measurer.advance(0), space: measurer.space(0) });
    clear('#202020');
    const paint0 = mText.paintRoP6DeviceText(ctx, layout0, { slot: 0, x: 40, y: 40, align: 0, fill: 0xffffffff, alpha: 100, sx: 1, sy: 1, shadow: 0xff000000 });
    const region0 = region(32, 32, 340, 230);
    const text1 = '\u00078' + '작은 글씨 카드' + '\u000b' + ' 기본 흰색 문장';
    const bytes1 = new TextEncoder().encode(text1);
    const layout1 = mText.layoutRoP6DeviceText(bytes1, { slot: 1, maxWidth: 300, advance: measurer.advance(1), space: measurer.space(1) });
    const paint1 = mText.paintRoP6DeviceText(ctx, layout1, { slot: 1, x: 40, y: 400, align: 0, fill: 0xffffffff, alpha: 100, sx: 1, sy: 1, shadow: 0xff000000 });
    const region1 = region(32, 392, 340, 120);
    const card3 = {
      faceStatus, faceLoaded, fontChecks, metricsInfo,
      slot0: { lines: layout0.lines.length, totalLines: layout0.totalLines, glyphs: paint0.glyphs, colors: layout0.lines.flatMap((ln) => ln.glyphs.map((g) => g.color)), region: region0, origin: [32, 32], placeY: 40, pitch: 45 },
      slot1: { lines: layout1.lines.length, glyphs: paint1.glyphs, region: region1, origin: [32, 392], placeY: 400, pitch: 33 },
      palette: mText.ROP6_TEXT_PALETTE,
    };

    // ---- Card 4: ImageFont alignments on real set-112 glyphs.
    const glyphSize = (img) => { const g = glyphOf(img); return g ? { w: g.w, h: g.h } : { w: 0, h: 0 }; };
    const card4 = {};
    const alignDefs = [
      { name: 'right', flags: CANARY ? 0x10 : 0x14, box: { x: 100, y: 100, w: 200, h: 48 } },
      { name: 'center', flags: 0x12, box: { x: 100, y: 200, w: 200, h: 48 } },
      { name: 'left', flags: 0x10, box: { x: 100, y: 300, w: 200, h: 48 } },
    ];
    clear('#202020');
    for (const def of alignDefs) {
      const cfgImg = { ...mFrame.ROP6_IMAGEFONT_POPUP, alignFlags: def.flags };
      const plan = mFrame.planRoP6ImageFont('1203-+', def.box, cfgImg, { glyphSize });
      const draws = mFrame.paintRoP6ImageFontPlanned(pctx, plan, { set: 112, image: (set, img) => { const g = glyphOf(img); return g ? { w: g.w, h: g.h, rgba: g.rgba } : null; } });
      card4[def.name] = { box: def.box, flags: def.flags, width: plan.width, height: plan.height, draws, glyphs: plan.glyphs.map((g) => ({ ch: g.ch, image: g.image, x: g.x, y: g.y, w: g.w, h: g.h })), region: region(def.box.x - 4, def.box.y - 4, def.box.w + 8, def.box.h + 8), origin: [def.box.x - 4, def.box.y - 4] };
    }

    // ---- Card 5: costume multi-layer composite (uid 0, costume 0).
    const cosInfo = await fetchBin('blobs/costume.png/0.bin');
    const cosRecords = [];
    for (let i = 0; i < 28; i += 1) cosRecords.push(await fetchBin('blobs/costume.png/1_' + i + '.bin'));
    const catalog = mCostume.parseRoP6CostumeCatalog({ info: cosInfo, records: cosRecords });
    const model = catalog.modelForUid(0);
    const spriteCache = new Map();
    const spriteSetOf = async (set) => {
      if (!spriteCache.has(set)) {
        const bytes = await fetchBin('blobs/sprite.png/1_' + set + '.bin');
        spriteCache.set(set, mSprite.parseRoP6SpriteSet(bytes, set));
      }
      return spriteCache.get(set);
    };
    const sprites = new Map();
    for (const layer of model.layers) sprites.set(layer.baseSet, await spriteSetOf(layer.baseSet));
    const costumeOf = (partLink) => ({ costume: model.parts[partLink].costumes[0], costumeIdx: 0 });
    const matchedSetOf = (li, ci) => mCostume.roP6CostumeLayerSet(catalog, model, model.layers[li].partLink, ci, li);
    const portraitPlan = mPaint.roP6PortraitPlan({ catalog, sprites, model, origin: { x: 620, y: 750, placed: true }, motion: 0, flag: 2, cutIdx: 0, costumeOf, matchedSetOf });
    clear('#101820');
    const paintPlan5 = CANARY ? { ...portraitPlan, layers: [...portraitPlan.layers].reverse() } : portraitPlan;
    const res5 = mPaint.paintRoP6Portrait(pctx, paintPlan5, { image: (set, img) => { const g = imgCache.get(set + '/' + img); return g ? { w: g.w, h: g.h, rgba: g.rgba } : null; } });
    let bx0 = 1280, by0 = 768, bx1 = 0, by1 = 0;
    const serLayers = portraitPlan.layers.map((layer) => ({
      layer: layer.layer, set: layer.set, flip: layer.flip,
      parts: layer.parts.map((p) => {
        const sz = imgCache.get(layer.set + '/' + p.image);
        const w = sz ? sz.w : 0; const h = sz ? sz.h : 0;
        bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x + w); by1 = Math.max(by1, p.y + h);
        return { image: p.image, x: p.x, y: p.y, flip: p.flip, w, h, fxBlend: p.fx && p.fx.blend, fxAlpha: p.fx && p.fx.alpha, fxBlendAlpha: p.fx && p.fx.blendAlpha };
      }),
    }));
    bx0 = Math.max(0, bx0); by0 = Math.max(0, by0); bx1 = Math.min(1280, bx1); by1 = Math.min(768, by1);
    const card5 = { layers: serLayers, skipped: portraitPlan.skipped, res: res5, bbox: [bx0, by0, bx1 - bx0, by1 - by0], region: region(bx0, by0, bx1 - bx0, by1 - by0) };

    // ---- Card 6: repeat modes 0..3 through describeCflTile/paintCflBlit.
    const patCanvas = makeCanvas(cfg.patternRGBA, 16, 16);
    const fx100 = { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 };
    const paintPlan6 = (req) => mDraw.paintCflBlit(ctx, mDraw.describeCflBlit(req), patCanvas);
    const modes = {};
    clear();
    paintPlan6({ imgW: 16, imgH: 16, sx: 0, sy: 0, sw: 16, sh: 16, dx: 16, dy: 16, align: 0, fx: { flags: 0x100, scaleX: 400, scaleY: 400, alpha: 100 }, flip: 0, clip: null });
    modes.m0 = { box: [16, 16, 64, 64], region: region(16, 16, 64, 64) };
    clear();
    for (const t of mDraw.describeCflTile({ x: 120, y: 16, w: 50, h: 40 }, 16, 16, null)) {
      paintPlan6({ imgW: 16, imgH: 16, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip: 0, clip: null });
    }
    modes.m1 = { box: [120, 16, 50, 40], region: region(120, 16, 50, 40) };
    clear();
    for (const t of mDraw.describeCflTile({ x: 220, y: 16, w: 50, h: 40 }, 16, 16, { x: 8, y: 8 })) {
      paintPlan6({ imgW: 16, imgH: 16, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip: 0, clip: null });
    }
    modes.m2 = { box: [220, 16, 50, 40], region: region(220, 16, 50, 40) };
    clear();
    const m3box = { x: 320, y: 16, w: 64, h: 48 };
    for (const t of mDraw.describeCflTile(m3box, 16, 16, null)) {
      const col = Math.round((t.dx - m3box.x) / 16);
      const row = Math.round((t.dy - m3box.y) / 16);
      const flip = CANARY ? 0 : ((col % 2 ? 1 : 0) | (row % 2 ? 2 : 0));
      paintPlan6({ imgW: 16, imgH: 16, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip, clip: null });
    }
    modes.m3 = { box: [m3box.x, m3box.y, m3box.w, m3box.h], region: region(m3box.x, m3box.y, m3box.w, m3box.h) };

    return {
      card1: { draws: draws1, opaqueAt, region: card1Region, pngDataUrl: card1Png, at: [c1x, 8] },
      card1b: { draws: draws1b, region: card1bRegion },
      card2a: { draws: draws2a, plan: plan2a.draw, region: card2aRegion, regionOrigin: [96, 72], clipBox },
      blends,
      card2c, card2d,
      card3,
      card4,
      card5,
      card6: modes,
      decoded: {
        img172_1: { w: img172_1.w, h: img172_1.h, rgba: b64(img172_1.rgba) },
        img173_43: { w: img173_43.w, h: img173_43.h, rgba: b64(img173_43.rgba) },
        glyphs: glyphImgs,
      },
    };
  }, cfg);
  process.stdout.write('ROP6_LEAF_RESULT ' + JSON.stringify({ ...result, pageErrors }) + '\n');
} catch (err) {
  process.stderr.write('ROP6_LEAF_PROBE_ERROR ' + String(err && err.stack || err) + '\n');
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await new Promise((ok) => server.close(ok)).catch(() => {});
}
"""


def run_probe(config: dict) -> dict:
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", PROBE_JS],
        cwd=str(ROOT),
        input=json.dumps(config),
        capture_output=True,
        text=True,
        timeout=PROBE_TIMEOUT_S,
        check=False,
    )
    marker = "ROP6_LEAF_RESULT "
    for line in proc.stdout.splitlines():
        if line.startswith(marker):
            return json.loads(line[len(marker):])
    tail = (proc.stderr or "").strip().splitlines()[-5:]
    raise RuntimeError(f"probe produced no result (exit {proc.returncode}): {' | '.join(tail)}")


def make_cfg(canary: bool) -> dict:
    src, dst = blend_fixtures(16)
    return {
        "canary": canary,
        "blendSrcRGBA": _b64(src),
        "blendDstRGBA": _b64(dst),
        "variantRGBAs": [_b64(solid_variant_rgba(i + 1)) for i in range(4)],
        "patternRGBA": _b64(pattern_rgba(16)),
    }


# ---------------------------------------------------------------------------
# Card evaluation
# ---------------------------------------------------------------------------

def eval_card1(probe: dict, cfg: dict) -> dict:
    dec = probe["decoded"]["img172_1"]
    rgba = _unb64(dec["rgba"])
    at = probe["card1"]["opaqueAt"]
    expected = subrect_rgba(rgba, dec["w"], at["x"], at["y"], 32, 32)
    region = _unb64(probe["card1"]["region"])
    metrics = pixel_metrics(region, expected)
    # PNG cross-check of the canvas export (full frame).
    png_ok = False
    png_info = None
    png_metrics = None
    try:
        data_url = probe["card1"]["pngDataUrl"]
        payload = data_url.split(",", 1)[1] if "," in data_url else data_url
        pw, ph, png_rgba, png_info = decode_png(_unb64(payload))
        png_metrics = {"bytes": len(png_rgba)}
        png_ok = pw == VIEW_W and ph == VIEW_H
    except Exception as exc:  # noqa: BLE001
        png_metrics = {"error": str(exc)}
    # 1b: whole-image identity through paintRoP6FramePlanned (top-left 64x64).
    exp_b = subrect_rgba(rgba, dec["w"], 0, 0, 64, 64)
    region_b = _unb64(probe["card1b"]["region"])
    exp_buf = fill_region(64, 64, (0, 0, 0, 0))
    blit_into(exp_buf, 64, 64, 0, 0, rgba, dec["w"], dec["h"], 0, 0, False, False, None, 1.0)
    # blit_into painted the whole image clipped to the 64x64 buffer.
    metrics_b = pixel_metrics(region_b, bytes(exp_buf))
    ok = metrics["maxChannelDelta"] == 0 and metrics["lengthMatch"] and bool(png_ok) \
        and metrics_b["maxChannelDelta"] <= 4
    return {
        "id": "card1_identity_blit",
        "ok": ok,
        "painter": "src/platform/primitives/cfl-draw.js:paintCflBlit + src/packs/rop6/render/frame.js:paintRoP6FramePlanned",
        "source": {"set": 172, "img": 1, "w": dec["w"], "h": dec["h"], "opaqueSubrect": [at["x"], at["y"], 32, 32]},
        "subrectBlit": {"draws": probe["card1"].get("draws"), "metrics": metrics},
        "framePlannedIdentity": {"draws": probe["card1b"].get("draws"), "metrics": metrics_b,
                                 "note": "whole decoded image onto transparent canvas; premultiply round-trip tolerance 4"},
        "pngReaderCrosscheck": {"ok": bool(png_ok), "info": png_info, "metrics": png_metrics},
    }


def eval_card2(probe: dict, cfg: dict) -> dict:
    dec = probe["decoded"]["img172_1"]
    rgba = _unb64(dec["rgba"])
    at = probe["card1"]["opaqueAt"]
    # 2a: clip + flip both + alpha 50 over opaque bg #203040.
    sw, sh = 40, 20
    sub = subrect_rgba(rgba, dec["w"], at["x"], at["y"], sw, sh)
    ox, oy = probe["card2a"]["regionOrigin"]
    rw, rh = 56, 36
    expected = fill_region(rw, rh, (0x20, 0x30, 0x40, 255))
    clip = probe["card2a"]["clipBox"]
    clip_t = (clip["x"], clip["y"], clip["w"], clip["h"])
    blit_into(expected, rw, rh, ox, oy, sub, sw, sh, 100, 80, True, True, None, 0.5, clip=clip_t)
    region_a = _unb64(probe["card2a"]["region"])
    metrics_a = pixel_metrics(region_a, bytes(expected))
    clip_ok = metrics_a["maxChannelDelta"] <= 2 and metrics_a["lengthMatch"]

    # 2b: selectors 0..10.
    src_b, dst_b = blend_fixtures(16)
    amount = 70
    tint = (180, 90, 40)
    sel_results = []
    for entry in probe["blends"]:
        sel = entry["selector"]
        mode, kind = SELECTOR_REFERENCE[sel]
        expected_b = bytearray(dst_b)
        if kind == "blend":
            blit_into(expected_b, 16, 16, 0, 0, src_b, 16, 16, 0, 0, False, False, mode, amount / 100.0)
        else:
            blit_into(expected_b, 16, 16, 0, 0, src_b, 16, 16, 0, 0, False, False, mode, 1.0,
                      amount=amount, rgb=tint)
        region_b = _unb64(entry["region"])
        metrics_b = pixel_metrics(region_b, bytes(expected_b))
        tol = SELECTOR_TOLERANCE.get(sel, 2)
        sel_ok = metrics_b["maxChannelDelta"] <= tol and metrics_b["lengthMatch"]
        sel_results.append({
            "selector": sel, "referenceMode": mode, "kind": kind,
            "appliedBlend": entry.get("fxBlend"), "appliedBlendAlpha": entry.get("fxBlendAlpha"),
            "appliedAlpha": entry.get("fxAlpha"), "notes": entry.get("notes"),
            "ok": sel_ok, "maxChannelDelta": metrics_b["maxChannelDelta"],
            "differentPixels": metrics_b["differentPixels"],
        })
    blends_ok = all(s["ok"] for s in sel_results)

    # 2c: part.link -- set11 frame1 has exactly one linked part (link 1:
    # flags 0x19, amount 2, selector 1 lighter, no scale/rot leg). Every
    # part composites in order; the linked part must carry its link fx
    # (lighter, blendAlpha = amount). Other parts are plain source-over
    # and none intersect the captured 16x16 (verified by construction:
    # their planned rects are returned and blit_into clips to the region).
    variants = [solid_variant_rgba(i + 1) for i in range(4)]
    expected_c = bytearray(blend_fixtures(16)[1])
    c2c = probe["card2c"]
    cox, coy = c2c.get("regionOrigin", [400, 200])
    linked = c2c.get("linkedLink") or {}
    for part in c2c["parts"]:
        img_rgba = variants[part["image"] % len(variants)]
        if part["link"] > 0 and linked.get("selector") == 1:
            blit_into(expected_c, 16, 16, cox, coy, img_rgba, 16, 16, part["x"], part["y"],
                      (part["flip"] & 1) != 0, (part["flip"] & 2) != 0,
                      "lighter", linked["amount"] / 100.0)
        else:
            blit_into(expected_c, 16, 16, cox, coy, img_rgba, 16, 16, part["x"], part["y"],
                      (part["flip"] & 1) != 0, (part["flip"] & 2) != 0, None, 1.0)
    metrics_c = pixel_metrics(_unb64(c2c["region"]), bytes(expected_c))
    partlink_ok = metrics_c["maxChannelDelta"] <= 2 and metrics_c["lengthMatch"]

    # 2d: frame.linkIdx -- set1005 frame0 linkIdx 1 (flags 0x51, amount
    # 100, selector 2 screen) must apply to every part.
    expected_d = fill_region(48, 32, (0, 0, 0, 0))
    # background: blend dst 16x16 at (500,200) only -> region-local (0,0)
    bg16 = blend_fixtures(16)[1]
    for yy in range(16):
        expected_d[yy * 48 * 4: yy * 48 * 4 + 64] = bg16[yy * 64:(yy + 1) * 64]
    c2d = probe["card2d"]
    link_d = c2d.get("link") or {}
    for part in c2d["parts"]:
        img_rgba = variants[part["image"] % len(variants)]
        dx = part["x"] - 500
        dy = part["y"] - 200
        blit_into(expected_d, 48, 32, 0, 0, img_rgba, 16, 16, dx, dy,
                  (part["flip"] & 1) != 0, (part["flip"] & 2) != 0,
                  "screen", (link_d.get("amount", 100) / 100.0)
                  if link_d.get("selector") == 2 else 1.0)
    metrics_d = pixel_metrics(_unb64(c2d["region"]), bytes(expected_d))
    framelink_ok = metrics_d["maxChannelDelta"] <= 2 and metrics_d["lengthMatch"]

    ok = clip_ok and blends_ok and partlink_ok and framelink_ok
    return {
        "id": "card2_clip_flip_alpha_and_link_blends",
        "ok": ok,
        "clipFlipAlpha": {"painter": "src/platform/primitives/cfl-draw.js:paintCflBlit (ctx.clip + plan.clip single)",
                          "params": {"flipX": True, "flipY": True, "alphaPercent": 50, "clip": clip_t},
                          "metrics": metrics_a, "subOk": clip_ok},
        "linkBlendSelectors": sel_results,
        "partLink": {"set": 11, "frame": 1, "link": c2c.get("linkedLink"), "parts": c2c["parts"],
                     "metrics": metrics_c, "subOk": partlink_ok,
                     "note": "part.link must be composited by the sprite/frame lane (describeRoP6Frame returns it data-only; paint.js portrait lane applies it)"},
        "frameLinkIdx": {"set": 1005, "frame": 0, "linkIdx": c2d.get("frameLinkIdx"), "link": c2d.get("link"),
                         "metrics": metrics_d, "subOk": framelink_ok,
                         "note": "frame.linkIdx (bit0-enabled link) must apply to every part fx"},
        "_subChecks": {"clip": clip_ok, "blend0": sel_results[0]["ok"] if sel_results else False,
                       "blends": blends_ok, "partLink": partlink_ok, "frameLink": framelink_ok},
    }


def eval_card3(probe: dict) -> dict:
    card3 = probe["card3"]
    bg = (0x20, 0x20, 0x20, 255)
    font_ok = card3.get("faceLoaded") is True \
        and card3.get("fontChecks", {}).get("slot0_38px") is True \
        and card3.get("fontChecks", {}).get("slot1_28px") is True
    metrics = card3.get("metricsInfo") or {}
    metrics_ok = metrics.get("upem", 0) > 0 and metrics.get("hasHangul") is True
    palette = card3.get("palette") or []
    colors_used = sorted({c for c in card3["slot0"].get("colors", []) if c is not None})
    slot_results = []
    for slot_key in ("slot0", "slot1"):
        slot = card3[slot_key]
        region = _unb64(slot["region"])
        ox, oy = slot["origin"]
        rw = len(region) // 4 // (slot["region"] and (340 if slot_key == "slot0" else 340)) if region else 0
        width = 340
        height = len(region) // (4 * width) if width else 0
        exact_counts: dict[str, int] = {}
        ink = 0
        shadow_exact = 0
        for i in range(len(region) // 4):
            px = tuple(region[i * 4:i * 4 + 4])
            if px != bg:
                ink += 1
            if px == (0, 0, 0, 255):
                shadow_exact += 1
            for col in palette:
                if px[:3] == _hex_rgb(col) and px[3] == 255:
                    exact_counts[col] = exact_counts.get(col, 0) + 1
        # Per-line ink bands (slot0 only detailed).
        bands = []
        if slot_key == "slot0":
            pitch = slot["pitch"]
            base_y = slot["placeY"] - oy
            for li in range(min(4, slot["lines"])):
                y0 = base_y + li * pitch
                band_ink = 0
                for yy in range(y0, min(y0 + pitch, height)):
                    row = region[yy * width * 4:(yy + 1) * width * 4]
                    for i in range(len(row) // 4):
                        if tuple(row[i * 4:i * 4 + 4]) != bg:
                            band_ink += 1
                bands.append(band_ink)
        used_exact = {palette[c]: exact_counts.get(palette[c], 0) for c in colors_used if 0 <= c < len(palette)}
        slot_ok = ink > 200 and shadow_exact >= 5
        if slot_key == "slot0":
            slot_ok = slot_ok and slot["lines"] >= 2 and len(bands) >= 2 and bands[0] > 20 and bands[1] > 20 \
                and all(v >= 10 for v in used_exact.values()) and len(used_exact) >= 2
        slot_results.append({
            "slot": slot_key, "lines": slot["lines"], "glyphs": slot["glyphs"],
            "inkPixels": ink, "shadowExactPixels": shadow_exact,
            "paletteExactPixels": used_exact, "lineBandInk": bands, "ok": slot_ok,
            "regionOrigin": slot["origin"],
        })
    ok = font_ok and metrics_ok and all(s["ok"] for s in slot_results)
    return {
        "id": "card3_cff_font_and_tag_palette",
        "ok": ok,
        "fontFace": {"family": "RoP6NanumGothic", "status": card3.get("faceStatus"), "loaded": card3.get("faceLoaded")},
        "documentFontsCheck": card3.get("fontChecks"),
        "faceMetrics": metrics,
        "palette": palette,
        "tagColorsUsed": colors_used,
        "slots": slot_results,
    }


def eval_card4(probe: dict) -> dict:
    glyphs_dec = {g["img"]: g for g in probe["decoded"]["glyphs"]}
    results = []
    canonical_flags = {"right": 0x14, "center": 0x12, "left": 0x10}
    for name in ("right", "center", "left"):
        entry = probe["card4"][name]
        box = entry["box"]
        # Independent placement (tracking 0, scale 100, height 24). The
        # expected flags are canonical per alignment name, never read from
        # the probe entry (a mutated alignFlags must not move the goalposts).
        width = sum(glyphs_dec[g["image"]]["w"] for g in entry["glyphs"])
        flags = canonical_flags[name]
        if flags & 2:
            x0 = box["x"] + int((box["w"] - width) / 2) if (box["w"] - width) >= 0 else box["x"] - int((width - box["w"]) / 2)
            # JS Math.trunc((w-width)/2) truncates toward zero.
            import math as _m
            x0 = box["x"] + _m.trunc((box["w"] - width) / 2)
        elif flags & 4:
            x0 = box["x"] + box["w"] - width
        else:
            x0 = box["x"]
        y0 = box["y"] + ((box["h"] - 24) // 2 if flags & 16 else 0)
        exp_positions = []
        x = x0
        for g in entry["glyphs"]:
            exp_positions.append((g["image"], x, y0))
            x += glyphs_dec[g["image"]]["w"]
        plan_exact = all(g["x"] == ex and g["y"] == ey for g, (_, ex, ey) in zip(entry["glyphs"], exp_positions)) \
            and entry["width"] == width
        ox, oy = entry["origin"]
        rw, rh = box["w"] + 8, box["h"] + 8
        expected = fill_region(rw, rh, (0x20, 0x20, 0x20, 255))
        for img_idx, ex, ey in exp_positions:
            g = glyphs_dec[img_idx]
            rgba = _unb64(g["rgba"])
            blit_into(expected, rw, rh, ox, oy, rgba, g["w"], g["h"], ex, ey, False, False, None, 1.0)
        metrics = pixel_metrics(_unb64(entry["region"]), bytes(expected))
        ok = plan_exact and metrics["maxChannelDelta"] <= 2 and metrics["lengthMatch"]
        results.append({
            "align": name, "flags": flags, "probeFlags": entry.get("flags"), "box": box,
            "expectedWidth": width, "expectedX0": x0, "expectedY0": y0,
            "planGlyphs": entry["glyphs"], "planExact": plan_exact,
            "draws": entry["draws"], "metrics": metrics, "ok": ok,
        })
    return {
        "id": "card4_imagefont_alignment",
        "ok": all(r["ok"] for r in results),
        "painter": "src/packs/rop6/render/frame.js:planRoP6ImageFont + paintRoP6ImageFontPlanned (real set-112 glyphs)",
        "alignments": results,
    }


def eval_card5(probe: dict) -> dict:
    card5 = probe["card5"]
    bbox = card5["bbox"]
    bx, by, bw, bh = bbox
    expected = fill_region(bw, bh, (0x10, 0x18, 0x20, 255))
    imgs = {
        (172, 1): probe["decoded"]["img172_1"],
        (173, 43): probe["decoded"]["img173_43"],
    }
    for layer in card5["layers"]:
        for part in layer["parts"]:
            dec = imgs.get((layer["set"], part["image"]))
            if dec is None:
                continue
            rgba = _unb64(dec["rgba"])
            mode = part.get("fxBlend") if part.get("fxBlend") not in (None, "source-over") else None
            alpha_mult = 1.0
            if mode is not None:
                alpha_mult = (part.get("fxBlendAlpha") or 100) / 100.0
            elif part.get("fxAlpha") is not None:
                alpha_mult = part["fxAlpha"] / 100.0
            blit_into(expected, bw, bh, bx, by, rgba, dec["w"], dec["h"], part["x"], part["y"],
                      (part["flip"] & 1) != 0, (part["flip"] & 2) != 0, mode, alpha_mult)
    metrics = pixel_metrics(_unb64(card5["region"]), bytes(expected))
    ink = sum(1 for i in range(len(expected) // 4) if tuple(expected[i * 4:i * 4 + 4]) != (0x10, 0x18, 0x20, 255))
    ok = metrics["maxChannelDelta"] <= 3 and metrics["lengthMatch"] and ink > 1000 and len(card5["layers"]) >= 2
    return {
        "id": "card5_costume_multilayer",
        "ok": ok,
        "painter": "src/packs/rop6/render/paint.js:roP6PortraitPlan + paintRoP6Portrait over src/packs/rop6/render/costume.js:parseRoP6CostumeCatalog",
        "modelUid": 0, "costumeIdx": 0, "layers": card5["layers"], "skipped": card5.get("skipped"),
        "bbox": bbox, "referenceInkPixels": ink, "metrics": metrics,
    }


def _tile_layout(box, img_w, img_h, overlap):
    ox, oy = (overlap or (0, 0))
    step_x, step_y = img_w - ox, img_h - oy
    tiles = []
    if step_x <= 0 or step_y <= 0:
        return tiles
    bx, by, bw, bh = box
    ty = by
    while ty < by + bh:
        tx = bx
        while tx < bx + bw:
            ix = max(tx, bx)
            iy = max(ty, by)
            ix1 = min(tx + img_w, bx + bw)
            iy1 = min(ty + img_h, by + bh)
            if ix1 > ix and iy1 > iy:
                tiles.append({"dx": ix, "dy": iy, "sx": ix - tx, "sy": iy - ty,
                              "sw": ix1 - ix, "sh": iy1 - iy, "tile_x": tx, "tile_y": ty})
            tx += step_x
        ty += step_y
    return tiles


def eval_card6(probe: dict, pattern: bytes, psize: int = 16) -> dict:
    modes = []
    card6 = probe["card6"]
    semantics = {
        "m0": "repeatMode 0: stretch-to-fill (single blit scaled 4x via fx flags 0x100)",
        "m1": "repeatMode 1: tile-repeat (describeCflTile overlap=null)",
        "m2": "repeatMode 2: tile-repeat with 8px overlap step (describeCflTile overlap={8,8})",
        "m3": "repeatMode 3: mirror-tile (alternating flipX/flipY per tile parity)",
    }
    m0 = card6["m0"]
    bw, bh = m0["box"][2], m0["box"][3]
    region0 = _unb64(m0["region"])
    scale = bw // psize
    checked = mismatches = 0
    half = psize // 2
    for y in range(bh):
        for x in range(bw):
            sx, sy = x // scale, y // scale
            if sx in (half - 1, half) or sy in (half - 1, half):
                continue
            if min(x, y, bw - 1 - x, bh - 1 - y, abs(x - bw // 2), abs(y - bh // 2)) < 6:
                continue
            expected_px = pattern[(sy * psize + sx) * 4:(sy * psize + sx) * 4 + 4]
            actual_px = region0[(y * bw + x) * 4:(y * bw + x) * 4 + 4]
            checked += 1
            if actual_px != expected_px:
                mismatches += 1
    modes.append({"repeatMode": 0, "semantics": semantics["m0"], "box": m0["box"],
                  "ok": mismatches == 0 and checked > 0,
                  "samplesChecked": checked, "samplesMismatched": mismatches})
    for key, mode_no, overlap, mirror in (("m1", 1, None, False), ("m2", 2, (8, 8), False), ("m3", 3, None, True)):
        entry = card6[key]
        box = entry["box"]
        bw2, bh2 = box[2], box[3]
        expected = bytearray(bw2 * bh2 * 4)
        for tile in _tile_layout(box, psize, psize, overlap):
            flip_x = flip_y = False
            if mirror:
                col = round((tile["tile_x"] - box[0]) / psize)
                row = round((tile["tile_y"] - box[1]) / psize)
                flip_x = col % 2 == 1
                flip_y = row % 2 == 1
            for ly in range(tile["sh"]):
                for lx in range(tile["sw"]):
                    if mirror:
                        src_lx = tile["sw"] - 1 - lx if flip_x else lx
                        src_ly = tile["sh"] - 1 - ly if flip_y else ly
                        so = ((tile["sy"] + src_ly) * psize + (tile["sx"] + src_lx)) * 4
                    else:
                        so = ((tile["sy"] + ly) * psize + (tile["sx"] + lx)) * 4
                    do = ((tile["dy"] - box[1] + ly) * bw2 + (tile["dx"] - box[0] + lx)) * 4
                    expected[do:do + 4] = pattern[so:so + 4]
        metrics = pixel_metrics(_unb64(entry["region"]), bytes(expected))
        modes.append({"repeatMode": mode_no, "semantics": semantics[key], "box": box,
                      "ok": metrics["maxChannelDelta"] == 0 and metrics["lengthMatch"],
                      "maxChannelDelta": metrics["maxChannelDelta"],
                      "differentPixels": metrics["differentPixels"],
                      "pixelsCompared": metrics["pixelsCompared"]})
    return {"id": "card6_panel_repeat_modes",
            "ok": all(m["ok"] for m in modes),
            "painter": "src/platform/primitives/cfl-draw.js:describeCflTile + describeCflBlit + paintCflBlit (Pack 6 panel tiling path)",
            "modes": modes}


def evaluate(probe: dict, cfg: dict) -> dict:
    pattern = pattern_rgba(16)
    return {
        "cards": [
            eval_card1(probe, cfg),
            eval_card2(probe, cfg),
            eval_card3(probe),
            eval_card4(probe),
            eval_card5(probe),
            eval_card6(probe, pattern),
        ],
        "pageErrors": probe.get("pageErrors", []),
    }


def font_asset_info() -> dict:
    path = ROOT / "public" / "assets6" / "fonts" / "NanumBarunGothic.ttf"
    return {"path": path.relative_to(ROOT).as_posix(), "exists": path.is_file(),
            "bytes": path.stat().st_size if path.is_file() else 0}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 6 leaf pixel calibrator (rop6_leaf_pixel_check)")
    parser.add_argument("--out", default=None, help="write JSON report to this path (default: stdout)")
    parser.add_argument("--json", action="store_true", help="print JSON report to stdout")
    parser.add_argument("--check", action="store_true", help="exit 0 iff all 6 cards pass with 0 pageErrors")
    parser.add_argument("--canary", action="store_true", help="inject adversarial mutations; exit 0 iff 100%% detected")
    args = parser.parse_args(argv)

    report: dict = {
        "format": "rop6-leaf-pixel-check-v1",
        "viewport": [VIEW_W, VIEW_H],
        "assets": {"fonts": {"NanumBarunGothic.ttf": font_asset_info()},
                   "panelPattern": "synthetic 16x16 opaque four-quadrant probe pattern"},
        "cards": [],
        "pageErrors": [],
        "ok": False,
    }

    if args.canary:
        cfg = make_cfg(canary=True)
        try:
            probe = run_probe(cfg)
            ev = evaluate(probe, cfg)
            report["pageErrors"] = ev["pageErrors"]
            cards = ev["cards"]
            by_id = {c["id"]: c for c in cards}
            detected = {}
            detected["card1_identity_blit"] = not by_id["card1_identity_blit"]["ok"]
            c2subs = by_id["card2_clip_flip_alpha_and_link_blends"].get("_subChecks", {})
            detected["card2_clip_flip_alpha_and_link_blends"] = (not c2subs.get("clip")) and (not c2subs.get("blend0"))
            detected["card3_cff_font_and_tag_palette"] = not by_id["card3_cff_font_and_tag_palette"]["ok"]
            detected["card4_imagefont_alignment"] = not by_id["card4_imagefont_alignment"]["ok"]
            detected["card5_costume_multilayer"] = not by_id["card5_costume_multilayer"]["ok"]
            detected["card6_panel_repeat_modes"] = not by_id["card6_panel_repeat_modes"]["ok"]
            _vb_src, _vb_dst = blend_fixtures(16)
            _vivid_buf = bytearray(_vb_dst)
            blit_into(_vivid_buf, 16, 16, 0, 0, _vb_src, 16, 16, 0, 0, False, False, "vivid-light", 0.7)
            _hard_buf = bytearray(_vb_dst)
            blit_into(_hard_buf, 16, 16, 0, 0, _vb_src, 16, 16, 0, 0, False, False, "hard-light", 0.7)
            _vivid_hard_delta = pixel_metrics(bytes(_vivid_buf), bytes(_hard_buf))["maxChannelDelta"]
            detected["card2_vivid_light_rejects_hard_light"] = _vivid_hard_delta > 2
            report["canary"] = {
                "injected": [
                    "card1: identity blit offset +3px",
                    "card2: destination clip dropped + link fx not applied (selector 0 must fail)",
                    "card3: font face not loaded + wrong tag digit (2->9)",
                    "card4: right alignment forced to left flags",
                    "card5: costume layers painted in reverse order",
                    "card6: mirror-tile painted without flips",
                    "card2: selector 7 faked as hard-light must diverge from true vivid-light (maxChannelDelta > 2)",
                ],
                "detected": detected,
                "detectedCount": sum(1 for v in detected.values() if v),
                "total": len(detected),
            }
            report["cards"] = cards
            report["ok"] = all(detected.values()) and not ev["pageErrors"]
        except Exception as exc:  # noqa: BLE001
            report["probeError"] = str(exc)
            report["canary"] = {"detected": {}, "detectedCount": 0, "total": 7}
    else:
        cfg = make_cfg(canary=False)
        try:
            probe = run_probe(cfg)
            ev = evaluate(probe, cfg)
            report["pageErrors"] = ev["pageErrors"]
            report["cards"] = ev["cards"]
            fonts_ok = all(f["exists"] and f["bytes"] > 0 for f in report["assets"]["fonts"].values())
            report["ok"] = bool(fonts_ok and all(c["ok"] for c in ev["cards"]) and not ev["pageErrors"])
        except Exception as exc:  # noqa: BLE001
            report["probeError"] = str(exc)

    # Strip internal sub-check helper from printed cards.
    for card in report.get("cards", []):
        card.pop("_subChecks", None)

    text = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out and not args.json:
        out_path = Path(args.out)
        if out_path.parent and str(out_path.parent) not in ("", "."):
            out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("w", encoding="utf-8") as fh:
            fh.write(text + "\n")
        cards = report.get("cards", [])
        passed = sum(1 for c in cards if c.get("ok"))
        if args.canary:
            det = report.get("canary", {})
            print(f"rop6_leaf_pixel_check --canary: {'PASS' if report['ok'] else 'FAIL'} "
                  f"({det.get('detectedCount', 0)}/{det.get('total', 7)} faults detected; report: {out_path})")
        else:
            print(f"rop6_leaf_pixel_check: {'PASS' if report['ok'] else 'FAIL'} "
                  f"({passed}/{len(cards)} cards ok; report: {out_path})")
    else:
        print(text)
        if args.canary:
            det = report.get("canary", {})
            print(f"rop6_leaf_pixel_check --canary: {'PASS' if report['ok'] else 'FAIL'} "
                  f"({det.get('detectedCount', 0)}/{det.get('total', 7)} faults detected)", file=sys.stderr)
    if args.check:
        return 0 if report["ok"] else 1
    if args.canary:
        return 0 if report["ok"] else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
