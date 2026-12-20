#!/usr/bin/env python3
"""Pack 5 leaf-pixel calibrator: verify the rendering primitives below the
draw-list abstraction against actual extracted Pack 5 assets, in headless
Chromium, with pure-Python stdlib reference compositors.

Primitives under test (genuine ES modules, loaded over an ephemeral
localhost HTTP server into a 960x640 Canvas 2D):
  - `src/platform/primitives/cfl-draw.js`    (`paintCflBlit`, `describeCflBlit`, `describeCflTile`)
  - `src/packs/rop5/render/sprite.js`        (`paintRoP5Frame`)
  - `src/packs/rop5/render/typography.js`    (`paintRop5TextBlock`, `ensureRop5FontsLoaded`)

Cards:
  1. Decoded RGBA sprite identity blit (`paintRoP5Frame`) — pixel-exact
     (maxChannelDelta == 0) vs the extracted asset bytes, plus a pure-Python
     PNG-reader cross-check of the canvas PNG export.
  2. Clipped sub-rect + alpha 50% + horizontal flip (`paintCflBlit`,
     source-over) and additive blend (`paintRoP5Frame` fx.blend='lighter',
     which is the leaf painter that honors blend modes) vs pure-Python
     reference compositors (maxChannelDelta <= 2).
  3. `NanumGothic.ttf` + `yba.ttf` loading via `ensureRop5FontsLoaded`
     (FontFace `loaded` status + `document.fonts.check`, i.e. no silent
     fallback to a system font) and `paintRop5TextBlock` fill/outline spot
     colors `#f2fa18`, `#99b113`, `#ffffff` on `#000000` outline.
  4. 960x640-canvas UI panel repeat modes 0..3 (probe operationalization,
     since `cfl-draw.js` exposes tiling primitives rather than a native
     repeatMode enum): 0=stretch-to-fill, 1=tile-repeat, 2=tile-repeat with
     8px overlap step (`describeCflTile` overlap), 3=mirror-tile.
  5. Photoshop/Canvas2D blends through `paintRoP5Frame` (`multiply`,
     `screen`, `overlay`, `difference`, `color-dodge`, `hard-light`,
     `color-burn`, `vivid-light`) plus `saturation` through the scene
     gray overlay (`paintRoP5Scene`), each vs exact per-channel Python
     reference math (maxChannelDelta <= 2). `vivid-light` is checked
     against true Photoshop vivid-light even though `sprite.js` currently
     falls back to `hard-light`: a genuine mismatch is reported, never
     weakened into a pass.
  6. `ScreenFx` layers through `planRoP5Scene`+`paintRoP5Scene`:
     `Flashback` in (3x `overlay` + `source-over`) / hold (`source-over`
     only) and `Negative` (`difference`) at val 128 and 255.
  7. Real destination `ctx.clip()` around `paintCflBlit` planned with
     `plan.clip`: pixels inside the clip match the blit, pixels outside
     remain the exact `#203040` background; a disjoint clip plans skipped.
  8. Real wrapped multi-line Korean TTF text with `\\x07` color tags and
     `\\x0b` pop through `paintRop5TextBlock` (plus `text.js`
     layout/paint): multi-line row separation, bounding height and
     distinct tag-color pixel counts.

`--canary` runs adversarial fault injection against the same evaluation
predicates (wrong blend, missing screenfx pass, dropped destination clip,
single-line collapse / missing tag color, bad identity coord, bad
repeatMode, missing fill color) and exits 0 iff 100% of the injected
faults are detected (the mutated evaluation fails). `--check` exits 0 iff
ALL active cards pass cleanly.

Stdlib only: no PIL, no numpy. Every file/process handle is a `with`
resource (see `scripts/check_py_resources.py`).

Usage:
  python rop5_leaf_pixel_check.py [--out <report.json>] [--check]
  python rop5_leaf_pixel_check.py --canary
  node scripts/run-python.mjs tools/rop-audit/rop5_leaf_pixel_check.py \
      --out .analysis/rop5/parity/leaf-pixel-report.json --check
"""
from __future__ import annotations

import argparse
import base64
import binascii
import copy
import json
import struct
import subprocess
import sys
import traceback
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VIEW_W = 960
VIEW_H = 640
PROBE_TIMEOUT_S = 240

# ---------------------------------------------------------------------------
# Pure-Python PNG reader (struct + zlib; RGBA/RGB/indexed/gray, 1/2/4/8/16-bit,
# all five filters, Adam7 interlace).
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

    # Sample grid: rows of raw (unscaled) sample tuples.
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
        else:  # 1/2/4-bit, single channel (gray or indexed)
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
            else:  # 6 RGBA
                rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3] = to8(s[0]), to8(s[1]), to8(s[2]), to8(s[3])
    info = {
        "colorType": color_type,
        "bitDepth": bit_depth,
        "interlace": interlace,
        "width": width,
        "height": height,
    }
    return width, height, bytes(rgba), info


# ---------------------------------------------------------------------------
# Reference compositors + pixel metrics (pure Python)
# ---------------------------------------------------------------------------

def _src_pixel(src: bytes, sw: int, sx: int, sy: int, flip_x: bool, flip_y: bool,
               blit_sx: int, blit_sw: int, blit_sy: int, blit_sh: int, lx: int, ly: int) -> int:
    px = blit_sx + (blit_sw - 1 - lx if flip_x else lx)
    py = blit_sy + (blit_sh - 1 - ly if flip_y else ly)
    return ((py * sw) + px) * 4


def blit_region(expected: bytearray, ew: int, _eh: int, src: bytes, sw: int,
                blit_sx: int, blit_sy: int, blit_sw: int, blit_sh: int,
                dx: int, dy: int, dw: int, dh: int, flip_x: bool, flip_y: bool,
                global_alpha: float, mode: str) -> None:
    """Composite one source sub-rect (1:1 destination) into a region buffer."""
    for ly in range(min(blit_sh, dh)):
        for lx in range(min(blit_sw, dw)):
            so = _src_pixel(src, sw, 0, 0, flip_x, flip_y, blit_sx, blit_sw, blit_sy, blit_sh, lx, ly)
            do = ((dy + ly) * ew + (dx + lx)) * 4
            sa = (src[so + 3] / 255.0) * global_alpha
            if mode == "lighter":
                for c in range(3):
                    expected[do + c] = min(255, round(expected[do + c] + src[so + c] * sa))
                expected[do + 3] = min(255, expected[do + 3] + round(255 * sa))
            else:  # source-over onto an opaque destination stays opaque
                for c in range(3):
                    expected[do + c] = round(src[so + c] * sa + expected[do + c] * (1.0 - sa))
                expected[do + 3] = 255


def fill_region(w: int, h: int, rgb: tuple[int, int, int]) -> bytearray:
    buf = bytearray(w * h * 4)
    for i in range(w * h):
        buf[i * 4:i * 4 + 4] = bytes((rgb[0], rgb[1], rgb[2], 255))
    return buf


def blend_channel(mode: str, dst: int, src: int) -> float:
    """W3C/Photoshop separable blend of one channel (0..255 -> 0..255 float)."""
    b = dst / 255.0
    s = src / 255.0
    if mode == "multiply":
        r = b * s
    elif mode == "screen":
        r = 1.0 - (1.0 - b) * (1.0 - s)
    elif mode == "overlay":
        r = 2.0 * b * s if b <= 0.5 else 1.0 - 2.0 * (1.0 - b) * (1.0 - s)
    elif mode == "difference":
        r = abs(b - s)
    elif mode == "color-dodge":
        r = 1.0 if s >= 1.0 else min(1.0, b / (1.0 - s))
    elif mode == "color-burn":
        r = 0.0 if s <= 0.0 else max(0.0, 1.0 - (1.0 - b) / s)
    elif mode == "hard-light":
        r = 2.0 * b * s if s <= 0.5 else 1.0 - 2.0 * (1.0 - b) * (1.0 - s)
    elif mode == "vivid-light":
        # True Photoshop vivid-light (sprite.js rop5VividLightChannel):
        # s<=0.5 color-burn with 2s, else color-dodge with 2(s-0.5).
        if s <= 0.5:
            denom = 2.0 * s
            r = 0.0 if denom <= 0.0 else max(0.0, min(1.0, 1.0 - (1.0 - b) / denom))
        else:
            denom = 2.0 * (1.0 - s)
            r = 1.0 if denom <= 0.0 else max(0.0, min(1.0, b / denom))
    elif mode == "source-over":
        r = s
    else:
        raise ValueError(f"unknown blend mode {mode!r}")
    return r * 255.0


def composite_pixel(mode: str, dst_rgb, src_rgba, global_alpha: float = 1.0):
    """Composite one source pixel over an opaque destination (W3C formula)."""
    sa = (src_rgba[3] / 255.0) * global_alpha
    out = []
    for c in range(3):
        if mode == "lighter":
            v = dst_rgb[c] + src_rgba[c] * sa
            out.append(int(min(255, round(v))))
        elif mode == "saturation":
            # Non-separable saturation with a grey source (scene gray
            # overlay, src #808080): Sat(src)=0, so the result is a grey
            # at the destination luminance (W3C Lum weights).
            lum = 0.3 * dst_rgb[0] + 0.59 * dst_rgb[1] + 0.11 * dst_rgb[2]
            blended = lum
            out.append(int(round(dst_rgb[c] * (1.0 - sa) + blended * sa)))
        else:
            blended = blend_channel(mode, dst_rgb[c], src_rgba[c])
            out.append(int(round(dst_rgb[c] * (1.0 - sa) + blended * sa)))
    return (out[0], out[1], out[2], 255)


def blend_tiles(dst_rgba: bytes, src_rgba: bytes, mode: str) -> bytes:
    """Per-pixel blend of two same-size opaque RGBA tiles (alpha=1)."""
    out = bytearray(len(src_rgba))
    for i in range(0, len(src_rgba), 4):
        px = composite_pixel(mode, dst_rgba[i:i + 3], src_rgba[i:i + 4])
        out[i:i + 4] = bytes(px)
    return bytes(out)


def apply_passes(bg_rgb, passes) -> tuple[int, int, int]:
    """Apply (mode, val255) full-screen white passes over a solid bg pixel."""
    dst = [float(bg_rgb[0]), float(bg_rgb[1]), float(bg_rgb[2])]
    for mode, val in passes:
        a = val / 255.0
        for c in range(3):
            blended = blend_channel(mode, int(round(dst[c])), 255)
            dst[c] = dst[c] * (1.0 - a) + blended * a
    return tuple(int(round(v)) for v in dst)


def probe_rgba(w: int, h: int, seed: int) -> bytes:
    """Deterministic opaque probe tile with varied channels and extremes."""
    out = bytearray(w * h * 4)
    state = seed & 0x7FFFFFFF or 1
    specials = [(0, 0, 0), (255, 255, 255), (255, 0, 0), (0, 255, 0),
                (0, 0, 255), (128, 128, 128), (32, 48, 64), (200, 30, 90)]
    for i in range(w * h):
        o = i * 4
        if i % 13 == 0:
            r, g, b = specials[(i // 13) % len(specials)]
        else:
            vals = []
            for _ in range(3):
                state = (state * 1103515245 + 12345) & 0x7FFFFFFF
                vals.append((state >> 8) & 0xFF)
            r, g, b = vals
        out[o:o + 4] = bytes((r, g, b, 255))
    return bytes(out)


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
                first.append({
                    "index": p,
                    "actual": list(actual[o:o + 4]), "expected": list(expected[o:o + 4]),
                    "delta": d,
                })
    return {"maxChannelDelta": max_delta, "differentPixels": differing,
            "pixelsCompared": n, "lengthMatch": len(actual) == len(expected), "first": first}


# ---------------------------------------------------------------------------
# Asset loading (genuine extracted Pack 5 assets)
# ---------------------------------------------------------------------------

def load_source_image() -> dict:
    """First fully-opaque extracted RGBA image (for the exact identity card)."""
    images_dir = ROOT / "public" / "assets5" / "images"
    fallback = None
    for path in sorted(images_dir.glob("*.json")):
        with path.open("r", encoding="utf-8") as fh:
            doc = json.load(fh)
        w, h = int(doc["w"]), int(doc["h"])
        rgba = base64.b64decode(doc["rgba"])
        if len(rgba) != w * h * 4:
            continue
        entry = {"path": path.relative_to(ROOT).as_posix(), "w": w, "h": h, "rgba": rgba}
        if fallback is None:
            fallback = entry
        if w >= 16 and h >= 16 and all(rgba[i] == 255 for i in range(3, len(rgba), 4)):
            entry["fullyOpaque"] = True
            return entry
    if fallback is None:
        raise FileNotFoundError(f"no usable extracted image under {images_dir}")
    fallback["fullyOpaque"] = False
    return fallback


def pattern_rgba(size: int = 16) -> bytes:
    """Opaque four-quadrant panel pattern (deterministic stretch/tile probe)."""
    quadrants = [(242, 250, 24), (24, 250, 242), (153, 177, 19), (255, 255, 255)]
    out = bytearray(size * size * 4)
    half = size // 2
    for y in range(size):
        for x in range(size):
            q = quadrants[(1 if x >= half else 0) + (2 if y >= half else 0)]
            o = (y * size + x) * 4
            out[o:o + 4] = bytes((q[0], q[1], q[2], 255))
    return bytes(out)


def font_assets() -> dict:
    fonts = {}
    for name in ("NanumGothic.ttf", "yba.ttf"):
        path = ROOT / "public" / "assets5" / "fonts" / name
        fonts[name] = {"path": path.relative_to(ROOT).as_posix(),
                       "exists": path.is_file(), "bytes": path.stat().st_size if path.is_file() else 0}
    return fonts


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
const pageErrors = [];

const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };
const HTML = '<!doctype html><html><head><meta charset="utf-8"><title>rop5 leaf probe</title></head><body><canvas id="c" width="960" height="640"></canvas></body></html>';
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(HTML); return; }
    let root = null;
    let rel = decodeURIComponent(url.pathname);
    if (rel.startsWith('/src/')) { root = join(ROOT, 'src'); rel = rel.slice('/src/'.length); }
    else if (rel.startsWith('/assets5/')) { root = join(ROOT, 'public', 'assets5'); rel = rel.slice('/assets5/'.length); }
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
  const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  const result = await page.evaluate(async (cfg) => {
    const b64 = (bytes) => { let s = ''; const u8 = new Uint8Array(bytes); for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
    const unb64 = (s) => { const bin = atob(s); const u8 = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; };
    const region = (ctx, x, y, w, h) => b64(ctx.getImageData(x, y, w, h).data);
    const mDraw = await import('/src/platform/primitives/cfl-draw.js');
    const mSprite = await import('/src/packs/rop5/render/sprite.js');
    const mTypo = await import('/src/packs/rop5/render/typography.js');
    const mScene = await import('/src/packs/rop5/render/scene.js');
    const mText = await import('/src/packs/rop5/render/text.js');
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const makeCanvas = (rgbaB64, w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').putImageData(new ImageData(unb64(rgbaB64), w, h), 0, 0);
      return c;
    };
    const srcCanvas = makeCanvas(cfg.srcRGBA, cfg.srcW, cfg.srcH);
    const assets = { image: (i) => (i === 0 ? srcCanvas : null) };
    const clear = () => ctx.clearRect(0, 0, 960, 640);

    // Card 1: identity blit via paintRoP5Frame.
    clear();
    const card1Draws = mSprite.paintRoP5Frame(ctx, { parts: [{ image: 0, x: cfg.card1.x, y: cfg.card1.y, imgW: cfg.srcW, imgH: cfg.srcH, flip: 0, fx: mSprite.freshRoP5Fx() }] }, assets);
    const card1Region = region(ctx, cfg.card1.x, cfg.card1.y, cfg.srcW, cfg.srcH);
    const card1Full = region(ctx, 0, 0, 960, 640);
    const card1PngDataUrl = canvas.toDataURL('image/png');

    // Card 2a: clipped sub-rect + alpha 50 + flipX via paintCflBlit (source-over).
    clear(); ctx.fillStyle = cfg.card2a.bg; ctx.fillRect(0, 0, 960, 640);
    const plan2a = mDraw.describeCflBlit({ imgW: cfg.srcW, imgH: cfg.srcH, sx: cfg.card2a.sx, sy: cfg.card2a.sy, sw: cfg.card2a.sw, sh: cfg.card2a.sh, dx: cfg.card2a.dx, dy: cfg.card2a.dy, align: 0, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 50 }, flip: 1, clip: null });
    const draws2a = mDraw.paintCflBlit(ctx, plan2a, srcCanvas);
    const card2aRegion = region(ctx, cfg.card2a.dx, cfg.card2a.dy, cfg.card2a.sw, cfg.card2a.sh);

    // Card 2b: additive flip via paintRoP5Frame (fx.blend 'lighter').
    clear(); ctx.fillStyle = cfg.card2b.bg; ctx.fillRect(0, 0, 960, 640);
    const fx2b = { ...mSprite.freshRoP5Fx(), blend: 'lighter' };
    const draws2b = mSprite.paintRoP5Frame(ctx, { parts: [{ image: 0, x: cfg.card2b.dx, y: cfg.card2b.dy, imgW: cfg.srcW, imgH: cfg.srcH, flip: 1, fx: fx2b }] }, assets);
    const card2bRegion = region(ctx, cfg.card2b.dx, cfg.card2b.dy, cfg.srcW, cfg.srcH);

    // Card 3: fonts + text blocks.
    const fontsEnsure = await mTypo.ensureRop5FontsLoaded('/assets5', document, window);
    const fontChecks = {
      nanum20: document.fonts.check('20px "RoP5NanumGothic"', '회색도시'),
      yba38: document.fonts.check('38px "RoP5Yba"', '회색도시'),
      yba28: document.fonts.check('28px "RoP5Yba"', '회색도시'),
    };
    const faces = [...document.fonts].map((f) => ({ family: f.family, status: f.status, weight: f.weight }));
    clear(); ctx.fillStyle = '#202020'; ctx.fillRect(0, 0, 960, 640);
    const samples = [];
    const sampleDefs = [
      { name: 'nanum_f2fa18', text: '회색도시 AaBbCc 0123', font: mTypo.ROP5_FONT_SLOTS.slot1, fill: '#f2fa18', box: [20, 20, 600, 30] },
      { name: 'yba_99b113', text: '회색도시', font: mTypo.ROP5_FONT_SLOTS.slot0.big, fill: '#99b113', box: [20, 80, 600, 50] },
      { name: 'nanum_ffffff', text: '회색도시 White 456', font: mTypo.ROP5_FONT_SLOTS.slot1, fill: '#ffffff', box: [20, 160, 600, 30] },
    ];
    for (const s of sampleDefs) {
      const lines = mTypo.paintRop5TextBlock(ctx, { text: s.text, x: s.box[0], y: s.box[1], w: s.box[2], h: s.box[3], font: s.font, fill: s.fill, outline: '#000000', strokeWidth: 2 });
      samples.push({ name: s.name, fill: s.fill, lines, box: s.box, region: region(ctx, s.box[0], s.box[1], s.box[2], s.box[3]) });
    }

    // Card 4: repeat modes on the synthetic panel pattern.
    const patCanvas = makeCanvas(cfg.patternRGBA, cfg.patternW, cfg.patternH);
    const fx100 = { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 };
    const paintPlan = (req) => mDraw.paintCflBlit(ctx, mDraw.describeCflBlit(req), patCanvas);
    const modes = {};
    // Mode 0: stretch-to-fill (4x via fx scale flags 0x100).
    clear();
    paintPlan({ imgW: cfg.patternW, imgH: cfg.patternH, sx: 0, sy: 0, sw: cfg.patternW, sh: cfg.patternH, dx: 16, dy: 320, align: 0, fx: { flags: 0x100, scaleX: 400, scaleY: 400, alpha: 100 }, flip: 0, clip: null });
    modes.m0 = { box: [16, 320, 64, 64], region: region(ctx, 16, 320, 64, 64) };
    // Mode 1: tile-repeat, no overlap.
    clear();
    for (const t of mDraw.describeCflTile({ x: 120, y: 320, w: 50, h: 40 }, cfg.patternW, cfg.patternH, null)) {
      paintPlan({ imgW: cfg.patternW, imgH: cfg.patternH, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip: 0, clip: null });
    }
    modes.m1 = { box: [120, 320, 50, 40], region: region(ctx, 120, 320, 50, 40) };
    // Mode 2: tile-repeat with 8px overlap step.
    clear();
    for (const t of mDraw.describeCflTile({ x: 220, y: 320, w: 50, h: 40 }, cfg.patternW, cfg.patternH, { x: 8, y: 8 })) {
      paintPlan({ imgW: cfg.patternW, imgH: cfg.patternH, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip: 0, clip: null });
    }
    modes.m2 = { box: [220, 320, 50, 40], region: region(ctx, 220, 320, 50, 40) };
    // Mode 3: mirror-tile (alternating flip per tile parity; box is a whole multiple of the tile).
    clear();
    const m3box = { x: 320, y: 320, w: 64, h: 48 };
    for (const t of mDraw.describeCflTile(m3box, cfg.patternW, cfg.patternH, null)) {
      const col = Math.round((t.dx - m3box.x) / cfg.patternW);
      const row = Math.round((t.dy - m3box.y) / cfg.patternH);
      const flip = (col % 2 ? 1 : 0) | (row % 2 ? 2 : 0);
      paintPlan({ imgW: cfg.patternW, imgH: cfg.patternH, sx: t.sx, sy: t.sy, sw: t.sw, sh: t.sh, dx: t.dx, dy: t.dy, align: 0, fx: fx100, flip, clip: null });
    }
    modes.m3 = { box: [m3box.x, m3box.y, m3box.w, m3box.h], region: region(ctx, m3box.x, m3box.y, m3box.w, m3box.h) };

    // Card 5: Photoshop/Canvas2D blends via paintRoP5Frame (+ scene saturation).
    const src5Canvas = makeCanvas(cfg.card5.srcRGBA, cfg.card5.w, cfg.card5.h);
    const dst5Canvas = makeCanvas(cfg.card5.dstRGBA, cfg.card5.w, cfg.card5.h);
    const assets5 = { image: (i) => (i === 0 ? src5Canvas : null) };
    const card5 = {};
    for (const tile of cfg.card5.tiles) {
      clear();
      ctx.drawImage(dst5Canvas, tile.x, tile.y);
      const fx = { ...mSprite.freshRoP5Fx(), blend: tile.mode, alpha: 100 };
      const draws = mSprite.paintRoP5Frame(ctx, { parts: [{ image: 0, x: tile.x, y: tile.y, imgW: cfg.card5.w, imgH: cfg.card5.h, flip: 0, fx }] }, assets5);
      card5[tile.mode] = { box: [tile.x, tile.y, cfg.card5.w, cfg.card5.h], draws, region: region(ctx, tile.x, tile.y, cfg.card5.w, cfg.card5.h) };
    }
    // saturation: scene gray overlay (#808080 through 'saturation').
    clear();
    ctx.drawImage(dst5Canvas, cfg.card5.satTile.x, cfg.card5.satTile.y);
    const satPlan = mScene.planRoP5Scene({ viewW: 960, viewH: 640, screenfx: { gray: { alpha: 100 } } });
    const satDraws = mScene.paintRoP5Scene(ctx, satPlan, assets);
    card5.saturation = { box: [cfg.card5.satTile.x, cfg.card5.satTile.y, cfg.card5.w, cfg.card5.h], draws: satDraws, planOps: satPlan.ops.map((o) => ({ kind: o.kind, mode: o.mode ?? null, stage: o.stage })), region: region(ctx, cfg.card5.satTile.x, cfg.card5.satTile.y, cfg.card5.w, cfg.card5.h) };

    // Card 6: ScreenFx Flashback/Negative through planRoP5Scene+paintRoP5Scene.
    const card6 = {};
    for (const scase of cfg.card6) {
      clear(); ctx.fillStyle = scase.bg; ctx.fillRect(0, 0, 960, 640);
      const plan = mScene.planRoP5Scene({ viewW: 960, viewH: 640, screenfx: scase.screenfx });
      const draws = mScene.paintRoP5Scene(ctx, plan, assets);
      card6[scase.id] = { draws, planOps: plan.ops.map((o) => ({ kind: o.kind, mode: o.mode ?? null, stage: o.stage })), region: region(ctx, scase.tile[0], scase.tile[1], scase.tile[2], scase.tile[3]) };
    }

    // Card 7: real destination ctx.clip() around paintCflBlit with plan.clip.
    const c7 = cfg.card7;
    const mkClipState = (rect) => {
      let st = mDraw.freshCflClipState('stack');
      st = mDraw.pushCflClip(st, rect);
      return st;
    };
    const plan7 = mDraw.describeCflBlit({ imgW: cfg.srcW, imgH: cfg.srcH, sx: c7.sx, sy: c7.sy, sw: c7.sw, sh: c7.sh, dx: c7.dx, dy: c7.dy, align: 0, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 }, flip: 0, clip: mkClipState(c7.clipRect) });
    clear(); ctx.fillStyle = c7.bg; ctx.fillRect(0, 0, 960, 640);
    ctx.save(); ctx.beginPath(); ctx.rect(c7.clipRect.x, c7.clipRect.y, c7.clipRect.w, c7.clipRect.h); ctx.clip();
    const draws7 = mDraw.paintCflBlit(ctx, plan7, srcCanvas);
    ctx.restore();
    const region7 = region(ctx, c7.region[0], c7.region[1], c7.region[2], c7.region[3]);
    const plan7d = mDraw.describeCflBlit({ imgW: cfg.srcW, imgH: cfg.srcH, sx: c7.sx, sy: c7.sy, sw: c7.sw, sh: c7.sh, dx: c7.dx, dy: c7.dy, align: 0, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 }, flip: 0, clip: mkClipState(c7.disjointClipRect) });
    clear(); ctx.fillStyle = c7.bg; ctx.fillRect(0, 0, 960, 640);
    ctx.save(); ctx.beginPath(); ctx.rect(c7.disjointClipRect.x, c7.disjointClipRect.y, c7.disjointClipRect.w, c7.disjointClipRect.h); ctx.clip();
    const draws7d = mDraw.paintCflBlit(ctx, plan7d, srcCanvas);
    ctx.restore();
    const region7d = region(ctx, c7.region[0], c7.region[1], c7.region[2], c7.region[3]);
    const card7 = { clipped: { draws: draws7, plan: plan7.draw, skipped: plan7.skipped, region: region7 }, disjoint: { draws: draws7d, plan: plan7d.draw, skipped: plan7d.skipped, region: region7d } };

    // Card 8: multi-line wrapped Korean text with tags (typography + text.js).
    const c8 = cfg.card8;
    clear(); ctx.fillStyle = c8.bg; ctx.fillRect(0, 0, 960, 640);
    const lines8 = mTypo.paintRop5TextBlock(ctx, { text: c8.text, x: c8.box[0], y: c8.box[1], w: c8.box[2], h: c8.box[3], font: mTypo.ROP5_FONT_SLOTS.slot1, fill: '#ffffff', outline: '#000000', strokeWidth: 2, wrap: true, align: 'left', valign: 'top' });
    const region8 = region(ctx, c8.box[0], c8.box[1], c8.box[2], c8.box[3]);
    clear(); ctx.fillStyle = c8.bg; ctx.fillRect(0, 0, 960, 640);
    const bytes8 = new TextEncoder().encode(c8.textModuleText);
    const dec8 = new TextDecoder();
    const measure8 = (b, s, l) => { ctx.font = '20px "RoP5NanumGothic", sans-serif'; return ctx.measureText(dec8.decode(b.subarray(s, s + l))).width; };
    const layout8 = mText.layoutRoP5Text(bytes8, c8.textBox[0], c8.textBox[1], 0, { height: 23, lineHeight: 0, letterSpace: 0 }, measure8, c8.textBox[2], 10);
    const painted8 = mText.paintRoP5Text(ctx, layout8, { family: 'RoP5NanumGothic', size: 20, fill: '#ffffff', stroke: '#000000', alpha: 100 });
    const region8t = region(ctx, c8.textBox[0], c8.textBox[1], c8.textBox[2], c8.textBox[3]);
    const card8 = { lines: lines8, region: region8, textModule: { layoutLines: layout8.lines.length, totalH: layout8.totalH, painted: painted8, region: region8t } };

    return { card1: { draws: card1Draws, region: card1Region, full: card1Full, pngDataUrl: card1PngDataUrl },
             card2a: { draws: draws2a, plan: plan2a.draw, region: card2aRegion },
             card2b: { draws: draws2b, region: card2bRegion },
             card3: { fontsEnsure, fontChecks, faces, samples },
             card4: modes, card5, card6, card7, card8 };
  }, cfg);
  process.stdout.write('ROP5_LEAF_RESULT ' + JSON.stringify({ ...result, pageErrors }) + '\n');
} catch (err) {
  process.stderr.write('ROP5_LEAF_PROBE_ERROR ' + String(err && err.stack || err) + '\n');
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
    marker = "ROP5_LEAF_RESULT "
    for line in proc.stdout.splitlines():
        if line.startswith(marker):
            return json.loads(line[len(marker):])
    tail = (proc.stderr or "").strip().splitlines()[-5:]
    raise RuntimeError(f"probe produced no result (exit {proc.returncode}): {' | '.join(tail)}")


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _unb64(s: str) -> bytes:
    return base64.b64decode(s)


def _hex_rgb(css: str) -> tuple[int, int, int]:
    h = css.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


# ---------------------------------------------------------------------------
# Card evaluation
# ---------------------------------------------------------------------------

def eval_card1(probe: dict, src: dict) -> dict:
    region = _unb64(probe["card1"]["region"])
    full_metrics = pixel_metrics(region, src["rgba"])
    png_metrics = None
    png_info = None
    png_ok = False
    try:
        data_url = probe["card1"]["pngDataUrl"]
        payload = data_url.split(",", 1)[1] if "," in data_url else data_url
        pw, ph, png_rgba, png_info = decode_png(_unb64(payload))
        raw_full = _unb64(probe["card1"]["full"])
        png_metrics = pixel_metrics(png_rgba, raw_full)
        png_ok = pw == VIEW_W and ph == VIEW_H and png_metrics["maxChannelDelta"] == 0 and png_metrics["lengthMatch"]
    except Exception as exc:  # noqa: BLE001 - reported, not fatal to other cards
        png_metrics = {"error": str(exc)}
    ok = full_metrics["maxChannelDelta"] == 0 and full_metrics["lengthMatch"] and bool(png_ok)
    return {
        "id": "card1_identity_blit",
        "ok": ok,
        "painter": "src/packs/rop5/render/sprite.js:paintRoP5Frame",
        "draws": probe["card1"].get("draws"),
        "source": {"path": src["path"], "w": src["w"], "h": src["h"], "fullyOpaque": src.get("fullyOpaque", False)},
        "maxChannelDelta": full_metrics["maxChannelDelta"],
        "differentPixels": full_metrics["differentPixels"],
        "pixelsCompared": full_metrics["pixelsCompared"],
        "pngReaderCrosscheck": {"ok": bool(png_ok), "info": png_info, "metrics": png_metrics},
    }


def eval_card2(probe: dict, src: dict, cfg: dict) -> dict:
    rgba = src["rgba"]
    sw, sh = src["w"], src["h"]
    # 2a: source-over, alpha 50%, flipX, clipped sub-rect on opaque bg.
    a = cfg["card2a"]
    expected_a = fill_region(a["sw"], a["sh"], _hex_rgb(a["bg"]))
    blit_region(expected_a, a["sw"], a["sh"], rgba, sw, a["sx"], a["sy"], a["sw"], a["sh"],
                0, 0, a["sw"], a["sh"], True, False, 0.5, "source-over")
    region_a = _unb64(probe["card2a"]["region"])
    metrics_a = pixel_metrics(region_a, bytes(expected_a))
    # 2b: additive, flipX, whole image, alpha 100%.
    b = cfg["card2b"]
    expected_b = fill_region(sw, sh, _hex_rgb(b["bg"]))
    blit_region(expected_b, sw, sh, rgba, sw, 0, 0, sw, sh, 0, 0, sw, sh, True, False, 1.0, "lighter")
    region_b = _unb64(probe["card2b"]["region"])
    metrics_b = pixel_metrics(region_b, bytes(expected_b))
    ok = (metrics_a["maxChannelDelta"] <= 2 and metrics_b["maxChannelDelta"] <= 2
          and metrics_a["lengthMatch"] and metrics_b["lengthMatch"])
    return {
        "id": "card2_clipped_flip_alpha_additive_blend",
        "ok": ok,
        "maxChannelDelta": max(metrics_a["maxChannelDelta"], metrics_b["maxChannelDelta"]),
        "sourceOver": {"painter": "src/platform/primitives/cfl-draw.js:paintCflBlit",
                       "params": {"subRect": [a["sx"], a["sy"], a["sw"], a["sh"]], "flipX": True, "alphaPercent": 50, "bg": a["bg"]},
                       "draws": probe["card2a"].get("draws"), "metrics": metrics_a},
        "additive": {"painter": "src/packs/rop5/render/sprite.js:paintRoP5Frame (fx.blend='lighter'; paintCflBlit pins source-over)",
                     "params": {"flipX": True, "alphaPercent": 100, "bg": b["bg"]},
                     "draws": probe["card2b"].get("draws"), "metrics": metrics_b},
    }


def eval_card3(probe: dict) -> dict:
    card3 = probe["card3"]
    faces_loaded = {}
    for face in card3.get("faces", []):
        fam = str(face.get("family", "")).strip('"').lower()
        if "nanumgothic" in fam:
            faces_loaded["RoP5NanumGothic"] = face.get("status") == "loaded"
        if "yba" in fam:
            faces_loaded["RoP5Yba"] = face.get("status") == "loaded"
    samples = []
    all_ok = bool(card3.get("fontsEnsure", {}).get("ok")) and all(card3.get("fontChecks", {}).values()) \
        and faces_loaded.get("RoP5NanumGothic") is True and faces_loaded.get("RoP5Yba") is True
    bg = (0x20, 0x20, 0x20)
    for sample in card3.get("samples", []):
        region = _unb64(sample["region"])
        fill = _hex_rgb(sample["fill"])
        ink = fill_exact = outline_exact = 0
        for i in range(len(region) // 4):
            px = tuple(region[i * 4:i * 4 + 3])
            alpha = region[i * 4 + 3]
            if tuple(px) != bg or alpha != 255:
                ink += 1
            if px == fill and alpha == 255:
                fill_exact += 1
            if px == (0, 0, 0) and alpha == 255:
                outline_exact += 1
        sample_ok = ink > 0 and fill_exact >= 10 and outline_exact >= 5
        all_ok = all_ok and sample_ok
        samples.append({
            "name": sample["name"], "fill": sample["fill"], "outline": "#000000",
            "lines": sample.get("lines"), "box": sample.get("box"),
            "inkPixels": ink, "fillExactPixels": fill_exact, "outlineExactPixels": outline_exact,
            "ok": sample_ok,
        })
    return {
        "id": "card3_font_loading_and_text_color",
        "ok": all_ok,
        "fontsEnsureOk": bool(card3.get("fontsEnsure", {}).get("ok")),
        "documentFontsCheck": card3.get("fontChecks", {}),
        "fontFaceLoaded": faces_loaded,
        "samples": samples,
    }


def _tile_layout(box, img_w, img_h, overlap):
    """Reimplement `describeCflTile` (step = img - overlap, clipped row-major)."""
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


def eval_card4(probe: dict, pattern: bytes, psize: int) -> dict:
    modes = []
    card4 = probe["card4"]
    semantics = {
        "m0": "repeatMode 0: stretch-to-fill (single blit scaled 4x)",
        "m1": "repeatMode 1: tile-repeat (step = tile size, describeCflTile overlap=null)",
        "m2": "repeatMode 2: tile-repeat with 8px overlap step (describeCflTile overlap={8,8})",
        "m3": "repeatMode 3: mirror-tile (alternating flipX/flipY per tile parity)",
    }
    # Mode 0: stretch. Quadrants are solid, so dest pixels whose source texel
    # is not adjacent to a seam (and >=6px from seams/edges, beyond the
    # bilinear footprint at 4x) must equal their quadrant color.
    m0 = card4["m0"]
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
            if min(x, y, bw - 1 - x, bh - 1 - y,
                   abs(x - bw // 2), abs(y - bh // 2)) < 6:
                continue
            expected_px = pattern[(sy * psize + sx) * 4:(sy * psize + sx) * 4 + 4]
            actual_px = region0[(y * bw + x) * 4:(y * bw + x) * 4 + 4]
            checked += 1
            if actual_px != expected_px:
                mismatches += 1
    modes.append({"repeatMode": 0, "semantics": semantics["m0"], "box": m0["box"],
                  "ok": mismatches == 0 and checked > 0,
                  "samplesChecked": checked, "samplesMismatched": mismatches, "maxChannelDelta": 0 if mismatches == 0 else None})

    # Modes 1-3: exact reference composition at 1:1.
    for key, mode_no, overlap, mirror in (("m1", 1, None, False), ("m2", 2, (8, 8), False), ("m3", 3, None, True)):
        entry = card4[key]
        box = entry["box"]
        bw2, bh2 = box[2], box[3]
        expected = bytearray(bw2 * bh2 * 4)  # transparent canvas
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
                        # Mode 3 uses whole tiles only (box is a multiple of the
                        # tile size), so mirroring stays inside the tile rect.
                        src_lx = tile["sw"] - 1 - lx if flip_x else lx
                        src_ly = tile["sh"] - 1 - ly if flip_y else ly
                        so = ((tile["sy"] + src_ly) * psize + (tile["sx"] + src_lx)) * 4
                    else:
                        so = ((tile["sy"] + ly) * psize + (tile["sx"] + lx)) * 4
                    do = ((tile["dy"] - box[1] + ly) * bw2 + (tile["dx"] - box[0] + lx)) * 4
                    expected[do:do + 4] = pattern[so:so + 4]
        region = _unb64(entry["region"])
        metrics = pixel_metrics(region, bytes(expected))
        modes.append({"repeatMode": mode_no, "semantics": semantics[key], "box": box,
                      "ok": metrics["maxChannelDelta"] == 0 and metrics["lengthMatch"],
                      "maxChannelDelta": metrics["maxChannelDelta"],
                      "differentPixels": metrics["differentPixels"],
                      "pixelsCompared": metrics["pixelsCompared"]})
    return {"id": "card4_panel_repeat_modes", "ok": all(m["ok"] for m in modes), "modes": modes}


def eval_card5(probe: dict, cfg: dict) -> dict:
    card5 = probe.get("card5", {})
    dst = _unb64(cfg["card5"]["dstRGBA"])
    src = _unb64(cfg["card5"]["srcRGBA"])
    modes = []
    for mode in cfg["card5"]["modes"] + ["saturation"]:
        entry = card5.get(mode)
        if entry is None:
            modes.append({"blend": mode, "ok": False, "error": "missing probe tile"})
            continue
        accent = "saturation" if mode == "saturation" else mode
        expected = blend_tiles(dst, src, accent)
        region = _unb64(entry["region"])
        metrics = pixel_metrics(region, expected)
        rec = {
            "blend": mode,
            "painter": ("src/packs/rop5/render/scene.js:paintRoP5Scene (gray overlay, saturation)"
                        if mode == "saturation" else
                        "src/packs/rop5/render/sprite.js:paintRoP5Frame (ROP5_PS_BLEND_COMPOSITE)"),
            "ok": metrics["maxChannelDelta"] <= 2 and metrics["lengthMatch"],
            "maxChannelDelta": metrics["maxChannelDelta"],
            "differentPixels": metrics["differentPixels"],
            "pixelsCompared": metrics["pixelsCompared"],
            "first": metrics.get("first"),
        }
        if mode == "vivid-light" and not rec["ok"]:
            # Diagnostic only: is the mismatch exactly the hard-light fallback?
            hard_metrics = pixel_metrics(region, blend_tiles(dst, src, "hard-light"))
            rec["vividLightFallback"] = "hard-light"
            rec["maxChannelDeltaVsHardLightFallback"] = hard_metrics["maxChannelDelta"]
            rec["differentPixelsVsHardLightFallback"] = hard_metrics["differentPixels"]
            rec["note"] = ("current sprite.js maps vivid-light -> hard-light (Canvas2D has no "
                           "native vivid-light); reported as a genuine vivid-light failure")
        if mode == "saturation":
            rec["planOps"] = entry.get("planOps")
        modes.append(rec)
    return {"id": "card5_photoshop_blends", "ok": bool(modes) and all(m.get("ok") for m in modes), "modes": modes}


def eval_card6(probe: dict, cfg: dict) -> dict:
    card6 = probe.get("card6", {})
    cases = []
    for scase in cfg["card6"]:
        entry = card6.get(scase["id"])
        if entry is None:
            cases.append({"id": scase["id"], "ok": False, "error": "missing probe case"})
            continue
        bg = _hex_rgb(scase["bg"])
        px = apply_passes(bg, [tuple(p) for p in scase["passes"]])
        w, h = scase["tile"][2], scase["tile"][3]
        expected = bytes(fill_region(w, h, px))
        region = _unb64(entry["region"])
        metrics = pixel_metrics(region, expected)
        cases.append({
            "id": scase["id"],
            "painter": "src/packs/rop5/render/scene.js:planRoP5Scene+paintRoP5Scene (screenfx-overlay)",
            "passes": [list(p) for p in scase["passes"]],
            "expectedPixel": list(px),
            "bg": scase["bg"],
            "planOps": entry.get("planOps"),
            "draws": entry.get("draws"),
            "ok": metrics["maxChannelDelta"] <= 2 and metrics["lengthMatch"],
            "maxChannelDelta": metrics["maxChannelDelta"],
            "differentPixels": metrics["differentPixels"],
            "pixelsCompared": metrics["pixelsCompared"],
            "first": metrics.get("first"),
        })
    return {"id": "card6_screenfx_layers", "ok": bool(cases) and all(c.get("ok") for c in cases), "cases": cases}


def _expected_card7_region(cfg: dict, src: dict, clip_rect, clipped: bool) -> bytes:
    c = cfg["card7"]
    rw, rh = c["region"][2], c["region"][3]
    bg = _hex_rgb(c["bg"])
    expected = fill_region(rw, rh, bg)
    rgba = src["rgba"]
    sw = src["w"]
    for ry in range(rh):
        for rx in range(rw):
            ax, ay = c["dx"] + rx, c["dy"] + ry
            if clipped:
                if not (clip_rect["x"] <= ax < clip_rect["x"] + clip_rect["w"]
                        and clip_rect["y"] <= ay < clip_rect["y"] + clip_rect["h"]):
                    continue
            lx, ly = rx, ry
            if not (0 <= lx < c["sw"] and 0 <= ly < c["sh"]):
                continue
            so = ((c["sy"] + ly) * sw + (c["sx"] + lx)) * 4
            do = (ry * rw + rx) * 4
            sa = rgba[so + 3] / 255.0
            for ch in range(3):
                expected[do + ch] = round(rgba[so + ch] * sa + expected[do + ch] * (1.0 - sa))
            expected[do + 3] = 255
    return bytes(expected)


def eval_card7(probe: dict, src: dict, cfg: dict) -> dict:
    c7 = probe.get("card7", {})
    c = cfg["card7"]
    subcases = []
    clip_entry = c7.get("clipped", {})
    if clip_entry:
        expected = _expected_card7_region(cfg, src, c["clipRect"], True)
        metrics = pixel_metrics(_unb64(clip_entry.get("region", "")), expected)
        subcases.append({
            "id": "destination_clip_inside_outside",
            "painter": "src/platform/primitives/cfl-draw.js:paintCflBlit (plan.clip) under ctx.clip()",
            "clipRect": c["clipRect"], "bg": c["bg"],
            "plan": clip_entry.get("plan"), "skipped": clip_entry.get("skipped"),
            "draws": clip_entry.get("draws"),
            "ok": metrics["maxChannelDelta"] <= 2 and metrics["lengthMatch"],
            "maxChannelDelta": metrics["maxChannelDelta"],
            "differentPixels": metrics["differentPixels"],
            "pixelsCompared": metrics["pixelsCompared"],
            "first": metrics.get("first"),
        })
    dis_entry = c7.get("disjoint")
    if dis_entry is not None:
        # Disjoint clip: plan test skips the blit entirely -> all background.
        metrics_d = pixel_metrics(_unb64(dis_entry.get("region", "")),
                                  bytes(fill_region(c["region"][2], c["region"][3], _hex_rgb(c["bg"]))))
        subcases.append({
            "id": "destination_clip_disjoint_skips",
            "painter": "src/platform/primitives/cfl-draw.js:describeCflBlit clipTest",
            "clipRect": c["disjointClipRect"], "bg": c["bg"],
            "plan": dis_entry.get("plan"), "skipped": dis_entry.get("skipped"),
            "draws": dis_entry.get("draws"),
            "ok": metrics_d["maxChannelDelta"] == 0 and dis_entry.get("skipped") == "clip"
                  and not dis_entry.get("draws"),
            "maxChannelDelta": metrics_d["maxChannelDelta"],
            "differentPixels": metrics_d["differentPixels"],
            "pixelsCompared": metrics_d["pixelsCompared"],
        })
    return {"id": "card7_destination_clip", "ok": bool(subcases) and all(s.get("ok") for s in subcases), "subcases": subcases}


def _ink_bands(region: bytes, w: int, h: int, bg) -> dict:
    rows = []
    for y in range(h):
        ink = 0
        for x in range(w):
            o = (y * w + x) * 4
            if tuple(region[o:o + 3]) != bg or region[o + 3] != 255:
                ink += 1
        rows.append(ink)
    bands = []
    y = 0
    while y < h:
        if rows[y] > 0:
            start = y
            while y < h and rows[y] > 0:
                y += 1
            bands.append([start, y - 1])
        else:
            y += 1
    ink_rows = [i for i, n in enumerate(rows) if n > 0]
    return {
        "bands": bands,
        "bandCount": len(bands),
        "firstInkRow": ink_rows[0] if ink_rows else None,
        "lastInkRow": ink_rows[-1] if ink_rows else None,
        "boundingHeight": (ink_rows[-1] - ink_rows[0] + 1) if ink_rows else 0,
        "blankRowsBetweenBands": [bands[i + 1][0] - bands[i][1] - 1 for i in range(len(bands) - 1)],
    }


def _card8_region_metrics(region: bytes, w: int, h: int, bg, tag_colors) -> dict:
    bands = _ink_bands(region, w, h, bg)
    counts = {}
    for name, hexcol in tag_colors.items():
        rgb = _hex_rgb(hexcol)
        n = 0
        for i in range(len(region) // 4):
            if tuple(region[i * 4:i * 4 + 3]) == rgb and region[i * 4 + 3] == 255:
                n += 1
        counts[name] = n
    return {"bands": bands, "tagColorExactPixels": counts}


def eval_card8(probe: dict, cfg: dict) -> dict:
    card8 = probe.get("card8", {})
    c = cfg["card8"]
    bg = _hex_rgb(c["bg"])
    pitch = 23  # NanumGothic slot1 height, no lineHeight gap
    region = _unb64(card8.get("region", ""))
    w, h = c["box"][2], c["box"][3]
    m = _card8_region_metrics(region, w, h, bg, c["tagColors"]) if len(region) == w * h * 4 else \
        {"bands": {"bandCount": 0, "boundingHeight": 0}, "tagColorExactPixels": {}}
    lines = card8.get("lines")
    orange = m["tagColorExactPixels"].get("orange_f5a11d", 0)
    blue = m["tagColorExactPixels"].get("blue_0f6edf", 0)
    white = m["tagColorExactPixels"].get("white_ffffff", 0)
    main_ok = (isinstance(lines, int) and lines >= 3
               and m["bands"]["bandCount"] >= 3
               and m["bands"]["boundingHeight"] >= 2 * pitch
               and orange >= 10 and blue >= 10 and white >= 10)
    tm = card8.get("textModule", {})
    t_region = _unb64(tm.get("region", ""))
    tw, th = c["textBox"][2], c["textBox"][3]
    tm_bands = _ink_bands(t_region, tw, th, bg) if len(t_region) == tw * th * 4 else \
        {"bandCount": 0, "boundingHeight": 0}
    tm_ok = (tm.get("layoutLines", 0) >= 2 and tm_bands["bandCount"] >= 2
             and tm_bands["boundingHeight"] >= pitch)
    return {
        "id": "card8_multiline_ttf_and_tags",
        "ok": bool(main_ok and tm_ok),
        "painter": "src/packs/rop5/render/typography.js:paintRop5TextBlock + render/text.js:layoutRoP5Text/paintRoP5Text",
        "lines": lines,
        "box": c["box"],
        "inkBands": m["bands"],
        "tagColors": c["tagColors"],
        "tagColorExactPixels": m["tagColorExactPixels"],
        "mainOk": main_ok,
        "textModule": {"layoutLines": tm.get("layoutLines"), "totalH": tm.get("totalH"),
                       "painted": tm.get("painted"), "inkBands": tm_bands, "ok": tm_ok},
    }


# ---------------------------------------------------------------------------
# Canary fault injection (--canary)
# ---------------------------------------------------------------------------

def _mut_region_b64(region_b64: str, fn) -> str:
    raw = bytearray(_unb64(region_b64))
    fn(raw)
    return _b64(bytes(raw))


def run_canaries(probe: dict, cfg: dict, src: dict, pattern: bytes, baseline_cards: list) -> list:
    by_id = {c.get("id"): c for c in baseline_cards}
    canaries = []

    def record(cid, card_id, fault, detected, detail):
        canaries.append({"id": cid, "cardId": card_id, "fault": fault,
                         "detected": bool(detected), "detail": detail})

    # Card 1: bad identity coord (blit landed 8px right of the expected
    # origin: transparent canvas on the left, image shifted right).
    try:
        mut = copy.deepcopy(probe)
        orig = _unb64(probe["card1"]["region"])
        iw, ih = src["w"], src["h"]
        shifted = bytearray(iw * ih * 4)  # transparent cleared canvas
        for yy in range(ih):
            for xx in range(iw - 8):
                so = (yy * iw + xx) * 4
                do = (yy * iw + xx + 8) * 4
                shifted[do:do + 4] = orig[so:so + 4]
        mut["card1"]["region"] = _b64(bytes(shifted))
        res = eval_card1(mut, src)
        record("canary_card1_bad_identity_coord", "card1_identity_blit",
               "identity region rolled by one pixel (bad coord)",
               not res["ok"] and by_id.get("card1_identity_blit", {}).get("ok") is True,
               {"mutatedMaxChannelDelta": res["maxChannelDelta"], "mutatedOk": res["ok"]})
    except Exception as exc:  # noqa: BLE001
        record("canary_card1_bad_identity_coord", "card1_identity_blit", "identity roll", False, {"error": str(exc)})

    # Card 2: wrong blend for the source-over subcase.
    try:
        a = cfg["card2a"]
        wrong = fill_region(a["sw"], a["sh"], _hex_rgb(a["bg"]))
        for ly in range(a["sh"]):
            for lx in range(a["sw"]):
                so = ((a["sy"] + ly) * src["w"] + (a["sx"] + (a["sw"] - 1 - lx))) * 4
                # flipX like card2a, but screen blend instead of source-over
                do = (ly * a["sw"] + lx) * 4
                px = composite_pixel("screen", tuple(wrong[do:do + 3]), src["rgba"][so:so + 4], 0.5)
                wrong[do:do + 4] = bytes(px)
        mut = copy.deepcopy(probe)
        mut["card2a"]["region"] = _b64(bytes(wrong))
        res = eval_card2(mut, src, cfg)
        record("canary_card2_wrong_blend", "card2_clipped_flip_alpha_additive_blend",
               "card2a recomposited with screen instead of source-over",
               not res["ok"] and by_id.get("card2_clipped_flip_alpha_additive_blend", {}).get("ok") is True,
               {"mutatedOk": res["ok"], "mutatedMaxChannelDelta": res["maxChannelDelta"]})
    except Exception as exc:  # noqa: BLE001
        record("canary_card2_wrong_blend", "card2_clipped_flip_alpha_additive_blend", "wrong blend", False, {"error": str(exc)})

    # Card 3: fill color erased from the first text sample.
    try:
        mut = copy.deepcopy(probe)
        fill = (0xF2, 0xFA, 0x18)

        def erase(raw):
            for i in range(0, len(raw) - 3, 4):
                if tuple(raw[i:i + 3]) == fill:
                    raw[i:i + 4] = bytes((0x20, 0x20, 0x20, 255))
        mut["card3"]["samples"][0]["region"] = _mut_region_b64(mut["card3"]["samples"][0]["region"], erase)
        res = eval_card3(mut)
        record("canary_card3_missing_fill_color", "card3_font_loading_and_text_color",
               "exact fill colour #f2fa18 erased from sample 0",
               not res["ok"] and by_id.get("card3_font_loading_and_text_color", {}).get("ok") is True,
               {"mutatedOk": res["ok"]})
    except Exception as exc:  # noqa: BLE001
        record("canary_card3_missing_fill_color", "card3_font_loading_and_text_color", "fill erase", False, {"error": str(exc)})

    # Card 4: repeatMode tiles swapped (mode1 region replaced by mode2).
    try:
        mut = copy.deepcopy(probe)
        mut["card4"]["m1"]["region"], mut["card4"]["m2"]["region"] = \
            mut["card4"]["m2"]["region"], mut["card4"]["m1"]["region"]
        res = eval_card4(mut, pattern, 16)
        record("canary_card4_bad_repeatmode", "card4_panel_repeat_modes",
               "repeatMode 1 and 2 regions swapped (bad repeatMode)",
               not res["ok"] and by_id.get("card4_panel_repeat_modes", {}).get("ok") is True,
               {"mutatedModeOk": [m.get("ok") for m in res.get("modes", [])]})
    except Exception as exc:  # noqa: BLE001
        record("canary_card4_bad_repeatmode", "card4_panel_repeat_modes", "repeat swap", False, {"error": str(exc)})

    # Card 5: wrong blend for the multiply tile (screen-composited actual).
    try:
        mut = copy.deepcopy(probe)
        dst = _unb64(cfg["card5"]["dstRGBA"])
        src5 = _unb64(cfg["card5"]["srcRGBA"])
        mut["card5"]["multiply"]["region"] = _b64(blend_tiles(dst, src5, "screen"))
        res = eval_card5(mut, cfg)
        mul_ok = next((m.get("ok") for m in res["modes"] if m["blend"] == "multiply"), None)
        base_mul_ok = next((m.get("ok") for m in by_id.get("card5_photoshop_blends", {}).get("modes", []) if m.get("blend") == "multiply"), None)
        record("canary_card5_wrong_blend", "card5_photoshop_blends",
               "multiply tile replaced with screen-blended reference",
               mul_ok is False and base_mul_ok is True,
               {"mutatedMultiplyOk": mul_ok, "baselineMultiplyOk": base_mul_ok})
    except Exception as exc:  # noqa: BLE001
        record("canary_card5_wrong_blend", "card5_photoshop_blends", "wrong blend", False, {"error": str(exc)})

    # Card 6: missing screenfx pass (flashback_in tile left at background).
    try:
        mut = copy.deepcopy(probe)
        tile = next(c for c in cfg["card6"] if c["id"] == "flashback_in")
        bg_bytes = bytes(fill_region(tile["tile"][2], tile["tile"][3], _hex_rgb(tile["bg"])))
        mut["card6"]["flashback_in"]["region"] = _b64(bg_bytes)
        res = eval_card6(mut, cfg)
        mut_case_ok = next((c.get("ok") for c in res["cases"] if c["id"] == "flashback_in"), None)
        base_case_ok = next((c.get("ok") for c in by_id.get("card6_screenfx_layers", {}).get("cases", []) if c.get("id") == "flashback_in"), None)
        record("canary_card6_missing_screenfx", "card6_screenfx_layers",
               "flashback_in tile left at plain background (passes dropped)",
               mut_case_ok is False and base_case_ok is True,
               {"mutatedOk": mut_case_ok, "baselineOk": base_case_ok})
    except Exception as exc:  # noqa: BLE001
        record("canary_card6_missing_screenfx", "card6_screenfx_layers", "missing pass", False, {"error": str(exc)})

    # Card 7: dropped destination clip (unclipped blit reference as actual).
    try:
        mut = copy.deepcopy(probe)
        unclipped = _expected_card7_region(cfg, src, cfg["card7"]["clipRect"], False)
        mut["card7"]["clipped"]["region"] = _b64(unclipped)
        res = eval_card7(mut, src, cfg)
        mut_ok = next((s.get("ok") for s in res["subcases"] if s["id"] == "destination_clip_inside_outside"), None)
        base_ok = next((s.get("ok") for s in by_id.get("card7_destination_clip", {}).get("subcases", []) if s.get("id") == "destination_clip_inside_outside"), None)
        record("canary_card7_dropped_clip", "card7_destination_clip",
               "clipped tile replaced with unclipped blit (ctx.clip dropped)",
               mut_ok is False and base_ok is True,
               {"mutatedOk": mut_ok, "baselineOk": base_ok})
    except Exception as exc:  # noqa: BLE001
        record("canary_card7_dropped_clip", "card7_destination_clip", "dropped clip", False, {"error": str(exc)})

    # Card 8a: single-line collapse (rows below the first ink band erased).
    try:
        mut = copy.deepcopy(probe)
        c8 = cfg["card8"]
        w, h = c8["box"][2], c8["box"][3]
        bg = _hex_rgb(c8["bg"])
        orig = bytearray(_unb64(probe["card8"]["region"]))
        bands = _ink_bands(bytes(orig), w, h, bg)
        first_end = bands["bands"][0][1] if bands["bands"] else 0

        def collapse(raw):
            for y in range(first_end + 2, h):
                for x in range(w):
                    o = (y * w + x) * 4
                    raw[o:o + 4] = bytes((bg[0], bg[1], bg[2], 255))
        mut["card8"]["region"] = _mut_region_b64(probe["card8"]["region"], collapse)
        # A collapsed painter would also report a single line; detection
        # must come from both the pixel bands and the line count.
        mut2 = copy.deepcopy(mut)
        mut2["card8"]["lines"] = 1
        res2 = eval_card8(mut2, cfg)
        base_ok = by_id.get("card8_multiline_ttf_and_tags", {}).get("ok")
        record("canary_card8_single_line_collapse", "card8_multiline_ttf_and_tags",
               "all ink below the first line band erased (single-line collapse)",
               (res2["ok"] is False) and (base_ok is True),
               {"mutatedOk": res2["ok"], "mutatedBands": res2["inkBands"], "baselineOk": base_ok})
    except Exception as exc:  # noqa: BLE001
        record("canary_card8_single_line_collapse", "card8_multiline_ttf_and_tags", "collapse", False, {"error": str(exc), "traceback": traceback.format_exc()})

    # Card 8b: missing tag color (orange tag pixels recoloured to white).
    try:
        mut = copy.deepcopy(probe)
        orange = _hex_rgb(cfg["card8"]["tagColors"]["orange_f5a11d"])

        def recolor(raw):
            for i in range(0, len(raw) - 3, 4):
                if tuple(raw[i:i + 3]) == orange:
                    raw[i:i + 4] = bytes((255, 255, 255, 255))
        mut["card8"]["region"] = _mut_region_b64(mut["card8"]["region"], recolor)
        res = eval_card8(mut, cfg)
        base_ok = by_id.get("card8_multiline_ttf_and_tags", {}).get("ok")
        record("canary_card8_missing_tag_color", "card8_multiline_ttf_and_tags",
               "orange tag colour #f5a11d recoloured to white",
               res["ok"] is False and base_ok is True,
               {"mutatedOk": res["ok"], "mutatedTagCounts": res["tagColorExactPixels"], "baselineOk": base_ok})
    except Exception as exc:  # noqa: BLE001
        record("canary_card8_missing_tag_color", "card8_multiline_ttf_and_tags", "tag colour", False, {"error": str(exc)})

    return canaries


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 5 leaf pixel calibrator (rop5_leaf_pixel_check)")
    parser.add_argument("--out", default=None, help="write JSON report to this path (default: stdout)")
    parser.add_argument("--check", action="store_true", help="exit 0 iff all leaf checks pass")
    parser.add_argument("--canary", action="store_true",
                        help="exit 0 iff all injected faults are detected by the card predicates")
    args = parser.parse_args(argv)

    src = load_source_image()
    pattern = pattern_rgba(16)
    sw, sh = src["w"], src["h"]
    # Clipped sub-rect for card 2a must fit inside the source image.
    sub_w, sub_h = min(40, sw), min(20, sh)
    blend_modes = ["multiply", "screen", "overlay", "difference",
                   "color-dodge", "hard-light", "color-burn", "vivid-light"]
    tiles5 = []
    for idx, mode in enumerate(blend_modes):
        tiles5.append({"mode": mode, "x": 16 + (idx % 4) * 48, "y": 16 + (idx // 4) * 40})
    card8_text = (
        "회색도시 이야기 시작 "
        "\x076주황색 강조 표시 문장입니다 계속 이어집니다"
        "\x0b 기본 흰색 문장으로 돌아갑니다 "
        "\x072파란색 강조 문장도 계속 이어집니다"
        "\x0b 마지막 흰색 문장입니다"
    )
    cfg = {
        "srcRGBA": _b64(src["rgba"]), "srcW": sw, "srcH": sh,
        "card1": {"x": 8, "y": 8},
        "card2a": {"sx": 10, "sy": 5, "sw": sub_w, "sh": sub_h, "dx": 100, "dy": 80, "bg": "#203040"},
        "card2b": {"dx": 300, "dy": 80, "bg": "#102030"},
        "patternRGBA": _b64(pattern), "patternW": 16, "patternH": 16,
        "card5": {
            "w": 24, "h": 16,
            "srcRGBA": _b64(probe_rgba(24, 16, 0x1234ABCD & 0x7FFFFFFF)),
            "dstRGBA": _b64(probe_rgba(24, 16, 0x0BADF00D & 0x7FFFFFFF)),
            "modes": blend_modes,
            "tiles": tiles5,
            "satTile": {"x": 400, "y": 16},
        },
        "card6": [
            {"id": "flashback_in", "bg": "#203040", "tile": [64, 64, 48, 48],
             "screenfx": {"flashback": {"state": "in", "tick": 128, "total": 255}},
             "passes": [["overlay", 128], ["overlay", 128], ["overlay", 128], ["source-over", 128]]},
            {"id": "flashback_hold", "bg": "#203040", "tile": [64, 64, 48, 48],
             "screenfx": {"flashback": {"state": "hold"}},
             "passes": [["source-over", 255]]},
            {"id": "negative_in", "bg": "#203040", "tile": [64, 64, 48, 48],
             "screenfx": {"negative": {"state": "in", "tick": 128, "total": 255}},
             "passes": [["difference", 128]]},
            {"id": "negative_hold", "bg": "#203040", "tile": [64, 64, 48, 48],
             "screenfx": {"negative": {"state": "hold"}},
             "passes": [["difference", 255]]},
        ],
        "card7": {
            "bg": "#203040",
            "sx": 0, "sy": 0, "sw": min(60, sw), "sh": min(50, sh),
            "dx": 100, "dy": 80,
            "clipRect": {"x": 110, "y": 90, "w": 36, "h": 28},
            "disjointClipRect": {"x": 500, "y": 400, "w": 20, "h": 20},
            "region": [100, 80, min(60, sw), min(50, sh)],
        },
        "card8": {
            "bg": "#202020",
            "box": [40, 430, 220, 200],
            "text": card8_text,
            "tagColors": {"orange_f5a11d": "#f5a11d", "blue_0f6edf": "#0f6edf", "white_ffffff": "#ffffff"},
            "textBox": [400, 430, 220, 200],
            "textModuleText": "첫째 줄 회색도시 이야기입니다\n둘째 줄 긴 문장을 이어서 출력합니다\n셋째 줄 마지막 문장입니다",
        },
    }

    report: dict = {
        "format": "rop5-leaf-pixel-check-v1",
        "viewport": [VIEW_W, VIEW_H],
        "assets": {
            "sourceImage": {"path": src["path"], "w": sw, "h": sh, "fullyOpaque": src.get("fullyOpaque", False)},
            "fonts": font_assets(),
            "panelPattern": "synthetic 16x16 opaque four-quadrant probe pattern",
        },
        "cards": [],
        "pageErrors": [],
        "ok": False,
    }
    if args.canary:
        report["format"] = "rop5-leaf-pixel-check-canary-v1"
        report["canaries"] = []
        report["canaryOk"] = False

    probe = None
    try:
        probe = run_probe(cfg)
    except Exception as exc:  # noqa: BLE001 - surfaced in the report
        report["probeError"] = str(exc)
    if probe is not None:
        report["pageErrors"] = probe.get("pageErrors", [])
        card1 = eval_card1(probe, src)
        card2 = eval_card2(probe, src, cfg)
        card3 = eval_card3(probe)
        card4 = eval_card4(probe, pattern, 16)
        card5 = eval_card5(probe, cfg)
        card6 = eval_card6(probe, cfg)
        card7 = eval_card7(probe, src, cfg)
        card8 = eval_card8(probe, cfg)
        report["cards"] = [card1, card2, card3, card4, card5, card6, card7, card8]
        # Card 3 with a missing font face must fail even if ink was drawn.
        fonts_ok = all(f["exists"] and f["bytes"] > 0 for f in report["assets"]["fonts"].values())
        report["ok"] = bool(fonts_ok and all(c["ok"] for c in report["cards"])
                            and not report["pageErrors"])
        if args.canary:
            canaries = run_canaries(probe, cfg, src, pattern, report["cards"])
            report["canaries"] = canaries
            detected = sum(1 for c in canaries if c.get("detected"))
            report["canaryOk"] = bool(canaries) and detected == len(canaries)
            report["canarySummary"] = {"total": len(canaries), "detected": detected}

    text = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        out_path = Path(args.out)
        if out_path.parent and str(out_path.parent) not in ("", "."):
            out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("w", encoding="utf-8") as fh:
            fh.write(text + "\n")
        cards = report.get("cards", [])
        passed = sum(1 for c in cards if c.get("ok"))
        label = report.get("ok")
        if args.canary:
            label = report.get("canaryOk")
        print(f"rop5_leaf_pixel_check: {'PASS' if label else 'FAIL'} "
              f"({passed}/{len(cards)} cards ok; report: {out_path})")
    else:
        print(text)
    if args.canary:
        return 0 if report.get("canaryOk") else 1
    if args.check:
        return 0 if report["ok"] else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
