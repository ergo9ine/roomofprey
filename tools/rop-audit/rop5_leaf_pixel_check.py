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

Stdlib only: no PIL, no numpy. Every file/process handle is a `with`
resource (see `scripts/check_py_resources.py`).

Usage:
  python rop5_leaf_pixel_check.py [--out <report.json>] [--check]
  node scripts/run-python.mjs tools/rop-audit/rop5_leaf_pixel_check.py \
      --out .analysis/rop5/parity/leaf-pixel-report.json --check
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

    return { card1: { draws: card1Draws, region: card1Region, full: card1Full, pngDataUrl: card1PngDataUrl },
             card2a: { draws: draws2a, plan: plan2a.draw, region: card2aRegion },
             card2b: { draws: draws2b, region: card2bRegion },
             card3: { fontsEnsure, fontChecks, faces, samples },
             card4: modes };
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


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 5 leaf pixel calibrator (rop5_leaf_pixel_check)")
    parser.add_argument("--out", default=None, help="write JSON report to this path (default: stdout)")
    parser.add_argument("--check", action="store_true", help="exit 0 iff all leaf checks pass")
    args = parser.parse_args(argv)

    src = load_source_image()
    pattern = pattern_rgba(16)
    sw, sh = src["w"], src["h"]
    # Clipped sub-rect for card 2a must fit inside the source image.
    sub_w, sub_h = min(40, sw), min(20, sh)
    cfg = {
        "srcRGBA": _b64(src["rgba"]), "srcW": sw, "srcH": sh,
        "card1": {"x": 8, "y": 8},
        "card2a": {"sx": 10, "sy": 5, "sw": sub_w, "sh": sub_h, "dx": 100, "dy": 80, "bg": "#203040"},
        "card2b": {"dx": 300, "dy": 80, "bg": "#102030"},
        "patternRGBA": _b64(pattern), "patternW": 16, "patternH": 16,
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
        report["cards"] = [card1, card2, card3, card4]
        # Card 3 with a missing font face must fail even if ink was drawn.
        fonts_ok = all(f["exists"] and f["bytes"] > 0 for f in report["assets"]["fonts"].values())
        report["ok"] = bool(fonts_ok and card1["ok"] and card2["ok"] and card3["ok"] and card4["ok"]
                            and not report["pageErrors"])

    text = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        out_path = Path(args.out)
        if out_path.parent and str(out_path.parent) not in ("", "."):
            out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("w", encoding="utf-8") as fh:
            fh.write(text + "\n")
        cards = report.get("cards", [])
        passed = sum(1 for c in cards if c.get("ok"))
        print(f"rop5_leaf_pixel_check: {'PASS' if report['ok'] else 'FAIL'} "
              f"({passed}/{len(cards)} cards ok; report: {out_path})")
    else:
        print(text)
    if args.check:
        return 0 if report["ok"] else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
