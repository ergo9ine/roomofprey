// Exhaustive pure-Node 0-diff parity: every leaf of src/packs/rop4/presentation/render/rop4-draw.js
// vs its legacy Pack-4 counterpart over real staged public/assets4/ data where available.
// Pixel buffers are ALWAYS compared with a plain index loop (never assert.deepEqual on
// TypedArrays); every parity test also asserts non-zero painted pixels (no vacuous pass).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  paintRop4GfxOps565, blitRgbaKeyedTo565, blitImage565Keyed,
  paintRop4DialogueStep565, paintRop4Plate565,
  paintRop4NativeText565, paintRop4NativeMetricsRun565, paintRop4NativeMetricsLines565,
  paintRop4TimerHud565, paintRop4GameOverFrame565,
  paintRop4QuickSave565, paintRop4EndingQuicksave565,
  paintRop4DebugGeometry565, applyRgbaOverlay565,
} from '../../../src/packs/rop4/presentation/render/rop4-draw.js';
import { Rop4Fb565 } from '../../../src/packs/rop4/presentation/render/rop4-fb565.js';
import { createOpPainter } from '../../../src/packs/rop4/presentation/render/op-painter.js';
import { paintDialogueStep, paintPlate, dialogueSteps } from '../../../src/packs/rop4/presentation/render/dialogue-painter.js';
import {
  setNativeMxFont, paintNativeText, paintNativeMetricsRun, paintNativeMetricsLines,
} from '../../../src/packs/rop4/presentation/render/native-font.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from '../../../src/packs/rop4/presentation/render/timer-hud.js';
import { paintRoP4GameOverFrame, resolveRoP4GameOverFrame } from '../../../src/packs/rop4/presentation/render/game-over.js';
import { expandStagedChild } from '../../../src/packs/rop4/presentation/render/images.js';
import { createMxFont, createCp949Encoder, paintOps565 } from '../../../src/packs/rop4/presentation/render/mx-text.js';
import { prepareImage, Fb565 as UiFb565 } from '../../../src/packs/rop4/presentation/render/ui565.js';
import { drawSDKString } from '../../../src/packs/rop4/presentation/render/e-font.js';
import { pack565v4 } from '../../../src/packs/rop4/presentation/render/prim565.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/presentation/render/sprite-def.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const A4 = path.join(ROOT, 'public', 'assets4');
const W = 400;
const H = 240;

/* ------------------------------ shared helpers ------------------------------ */

function fmtVal(v) {
  return v > 0xff ? `0x${v.toString(16).padStart(4, '0')}` : String(v);
}

/** Plain-loopTypedArray equality: length, then first mismatching index + values. */
function assertBufferEqual(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length ${actual.length} != ${expected.length}`);
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: first mismatch at index ${i}: actual ${fmtVal(actual[i])} != expected ${fmtVal(expected[i])}`);
    }
  }
}

function countDiffFrom(words, initial) {
  let n = 0;
  for (let i = 0; i < words.length; i += 1) if (words[i] !== initial[i]) n += 1;
  return n;
}

function assertPainted(words, initial, label) {
  const n = countDiffFrom(words, initial);
  assert.ok(n > 0, `${label}: vacuous test — 0 pixels differ from the initial frame`);
  return n;
}

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/** RGB565 words -> RGBA8 by bit replication (the op-painter / staged expansion). */
function expand565(words, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, p = 0; i < words.length; i += 1, p += 4) {
    const v = words[i];
    out[p] = UP5[(v >> 11) & 31];
    out[p + 1] = UP6[(v >> 5) & 63];
    out[p + 2] = UP5[v & 31];
    out[p + 3] = 255;
  }
  return out;
}

function expandWord(word) {
  return [UP5[(word >> 11) & 31], UP6[(word >> 5) & 63], UP5[word & 31]];
}

/** RGBA8 -> RGB565 words by truncation (the paintOver input quantization). */
function quantizeRgbaTo565(rgba, w, h) {
  const out = new Uint16Array(w * h);
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    out[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
  }
  return out;
}

function plainFb(fill = 0, w = W, h = H) {
  const px = new Uint16Array(w * h).fill(fill);
  return { w, h, px };
}

function filledRgba(w, h, [r, g, b]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return data;
}

/* Staged data (real public/assets4 files) + the baked MX font. */
const font = createMxFont(JSON.parse(fs.readFileSync(path.join(A4, 'font-mx.json'), 'utf8')));
const encodeCp949 = createCp949Encoder(font);
setNativeMxFont(font);

const containerCache = new Map();
function loadContainer(name) {
  if (!containerCache.has(name)) {
    for (const dir of ['images', 'rest/images']) {
      const f = path.join(A4, dir, `${name}.json`);
      if (fs.existsSync(f)) { containerCache.set(name, JSON.parse(fs.readFileSync(f, 'utf8'))); break; }
    }
    if (!containerCache.has(name)) throw new Error(`staged container ${name} missing`);
  }
  return containerCache.get(name);
}
function stagedChild(name, index) {
  const child = loadContainer(name).children[index];
  assert.ok(child, `${name} has child ${index}`);
  return child;
}
function stagedRaster(name, index) {
  const child = stagedChild(name, index);
  return { w: child.w, h: child.h, rgba: expandStagedChild(child) };
}
/** One `childData` source shared by op-painter assets and the rop4-draw imageOf. */
function childDataOf(rec, child) {
  return loadContainer(rec).children[child === null || child === undefined ? 0 : child];
}
const painterAssets = { childData: childDataOf };
function makeImageOf(extra = {}) {
  const cache = new Map();
  return (rec, child) => {
    const c = child === null || child === undefined ? 0 : child;
    const k = `${rec}:${c}`;
    if (!cache.has(k)) cache.set(k, prepareImage(extra[rec] ?? childDataOf(rec, c)));
    return cache.get(k);
  };
}
function bytesToHex(bytes) {
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex;
}
function utf16leHex(str) {
  let hex = '';
  for (let i = 0; i < str.length; i += 1) {
    const u = str.charCodeAt(i);
    hex += (u & 0xff).toString(16).padStart(2, '0') + (u >> 8).toString(16).padStart(2, '0');
  }
  return hex;
}

/** Mock Canvas2D (fillStyle + fillRect only, like paintOpsCtx consumers) over RGBA8. */
function makeMockCtx(w, h, initRgb) {
  const data = filledRgba(w, h, initRgb);
  const ctx = {
    canvas: { width: w, height: h },
    width: w,
    height: h,
    data,
    fillStyle: '#000000',
    globalAlpha: 1,
    fillRect(x, y, fw, fh) {
      let r = 0; let g = 0; let b = 0;
      const s = String(this.fillStyle);
      let m = /^#([0-9a-f]{6})$/i.exec(s);
      if (m) { const v = Number.parseInt(m[1], 16); r = (v >> 16) & 0xff; g = (v >> 8) & 0xff; b = v & 0xff; } else if ((m = /^#([0-9a-f]{3})$/i.exec(s))) {
        r = Number.parseInt(m[1][0] + m[1][0], 16); g = Number.parseInt(m[1][1] + m[1][1], 16); b = Number.parseInt(m[1][2] + m[1][2], 16);
      } else if ((m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(s))) {
        r = Number(m[1]); g = Number(m[2]); b = Number(m[3]);
      } else {
        throw new Error(`mock ctx: unparsable fillStyle ${s}`);
      }
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.trunc(x) + Math.trunc(fw));
      const y1 = Math.min(h, Math.trunc(y) + Math.trunc(fh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const o = (yy * w + xx) * 4;
          data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
        }
      }
    },
    measureText() { return { width: 7 }; },
  };
  return ctx;
}

function assertExpandedEquals(ropWords, legacyRgba, label) {
  assertBufferEqual(expand565(ropWords, W, H), legacyRgba, label);
}

function assertPlainDeepEqual(actual, expected, label) {
  assert.deepEqual(actual === null ? null : { ...actual }, expected === null ? null : { ...expected }, label);
}

/* ============================ 1. paintRop4GfxOps565 vs op-painter ============================ */

/** paintOps path: same starting words into op-painter.fb and a plain 565 target. */
function runGfxParity(ops, label, { bgWord = 0x8410, imageOf = null } = {}) {
  const painter = createOpPainter({ assets: painterAssets, font });
  painter.fb.data.fill(bgWord);
  const initial = painter.fb.data.slice();
  painter.paintOps(ops);
  const fb = plainFb(bgWord);
  const receipt = paintRop4GfxOps565(fb, ops, { font, imageOf: imageOf ?? makeImageOf() });
  assertBufferEqual(fb.px, painter.fb.data, `${label}: rop4-draw words vs op-painter.paintOps`);
  assertPainted(fb.px, initial, label);
  return receipt;
}

test('gfx fill/fillA/fillBlend: 0-diff vs op-painter.paintOps (+ receipt counts)', () => {
  const ops = [
    { op: 'fill', x: 10, y: 10, w: 60, h: 30, rgb: 0x123456 },
    { op: 'fillA', x: 30, y: 20, w: 60, h: 30, argb: 0x80ff0000 },
    { op: 'fillBlend', x: 50, y: 30, w: 60, h: 30, mode: 0, argb: 0xc000ff00 },
    { op: 'fillBlend', x: 70, y: 40, w: 60, h: 30, mode: 3, argb: 0xff0000ff },
    { op: 'fillA', x: 0, y: 100, w: 120, h: 20, argb: 0xffcbc4ba },
  ];
  const receipt = runGfxParity(ops, 'fills');
  assert.deepEqual(receipt, { opsExecuted: 5, regionOps: 0, fillOps: 5, textOps: 0 }, 'fill receipt');
});

test('gfx region/region2: 0-diff over real staged df1499_0 child 8 (incl. alpha+blend region)', () => {
  const ops = [
    { op: 'region', rec: 'df1499_0', child: 8, sx: 10, sy: 10, w: 40, h: 30, t: 0, x: 20, y: 20, anchor: 9, alpha: 0xff, mode: 0 },
    { op: 'region2', rec: 'df1499_0', child: 8, sx: 0, sy: 0, w: 30, h: 20, t: 1, x: 120, y: 60, anchor: 9, alpha: 0xff, mode: 0, pctW: 150, pctH: 60 },
    { op: 'region', rec: 'df1499_0', child: 0, sx: 0, sy: 0, w: 40, h: 20, t: 2, x: 200, y: 100, anchor: 18, alpha: 0x80, mode: 1 },
    { op: 'region2', rec: 'df1499_0', child: 0, sx: 5, sy: 2, w: 24, h: 12, t: 3, x: 300, y: 150, anchor: 9, alpha: 0xc0, mode: 3, pctW: 50, pctH: 200 },
  ];
  const receipt = runGfxParity(ops, 'region/region2');
  assert.equal(receipt.regionOps, 4, 'four region ops executed');
  assert.equal(receipt.opsExecuted, 4, 'receipt opsExecuted');
});

test('gfx paint() wrapper: cleared-screen RGBA expansion is 0-diff', () => {
  const ops = [
    { op: 'fill', x: 0, y: 0, w: W, h: H, rgb: 0x202040 },
    { op: 'region', rec: 'df1499_0', child: 8, sx: 0, sy: 0, w: 60, h: 40, t: 0, x: 40, y: 40, anchor: 9, alpha: 0xff, mode: 0 },
    { op: 'fillA', x: 100, y: 100, w: 50, h: 20, argb: 0x7f00ffff },
  ];
  const painter = createOpPainter({ assets: painterAssets, font });
  const rgbaLegacy = new Uint8ClampedArray(W * H * 4);
  painter.paint(rgbaLegacy, ops);
  const fb = plainFb(0);
  paintRop4GfxOps565(fb, ops, { font, imageOf: makeImageOf() });
  assertBufferEqual(expand565(fb.px, W, H), rgbaLegacy, 'paint() RGBA expansion');
  assertBufferEqual(fb.px, painter.fb.data, 'paint() words');
});

test('gfx paintOver() wrapper: ops composited over a room frame are 0-diff', () => {
  const ops = [
    { op: 'region', rec: 'df1499_0', child: 8, sx: 20, sy: 20, w: 50, h: 30, t: 0, x: 60, y: 60, anchor: 9, alpha: 0x90, mode: 1 },
    { op: 'fillA', x: 150, y: 80, w: 70, h: 25, argb: 0x60ff8000 },
    { op: 'fillBlend', x: 220, y: 120, w: 70, h: 25, mode: 0, argb: 0xb00080ff },
  ];
  const bgRgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const o = (y * W + x) * 4;
      bgRgba[o] = (x * 3 + y * 5) & 0xff;
      bgRgba[o + 1] = (x * 7 + y * 2) & 0xff;
      bgRgba[o + 2] = (x + y * 11) & 0xff;
      bgRgba[o + 3] = 255;
    }
  }
  const painter = createOpPainter({ assets: painterAssets, font });
  const rgbaLegacy = bgRgba.slice();
  painter.paintOver(rgbaLegacy, ops);
  const bgWords = quantizeRgbaTo565(bgRgba, W, H);
  const fb = plainFb(0);
  fb.px.set(bgWords);
  paintRop4GfxOps565(fb, ops, { font, imageOf: makeImageOf() });
  assertBufferEqual(fb.px, painter.fb.data, 'paintOver words');
  assertBufferEqual(expand565(fb.px, W, H), rgbaLegacy, 'paintOver RGBA expansion');
  assertPainted(fb.px, bgWords, 'paintOver');
});

function syntheticChild8(w, h) {
  const palette = new Array(256).fill(0);
  palette[0] = 0xf81f; // the magenta key: transparent
  palette[1] = 0x0000; // opaque black is kept
  for (let i = 2; i < 256; i += 1) palette[i] = ((i * 37) & 0xf800) | (((i * 11) & 0x7e0)) | (i & 0x1f);
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      px[y * w + x] = (x + y) % 7 === 0 ? 0 : 1 + ((x * 3 + y * 5) % 200);
    }
  }
  return {
    index: 0, w, h, bpp: 8, flag: 0, paletteCount: 256, palette,
    transparentIndex: 0, stride: w, headerBytes: 0, byteLength: px.length,
    pixelsB64: Buffer.from(px).toString('base64'),
  };
}

test('gfx rot/rot2: 0-diff over a synthetic 8bpp child (prepareImage) + real staged sprite', () => {
  const synth = syntheticChild8(16, 10);
  const assets = { childData: (rec, child) => (rec === 'df9000_0' ? synth : childDataOf(rec, child)) };
  const ops = [
    { op: 'rot', rec: 'df9000_0', child: 0, sx: 0, sy: 0, w: 16, h: 10, t: 0, x: 30, y: 30, anchor: 9, alpha: 0xff, mode: 0 },
    { op: 'rot', rec: 'df9000_0', child: 0, sx: 0, sy: 0, w: 16, h: 10, t: 1, x: 90, y: 30, anchor: 18, alpha: 0xff, mode: 0 },
    { op: 'rot2', rec: 'df9000_0', child: 0, sx: 0, sy: 0, w: 16, h: 10, t: 2, x: 150, y: 30, anchor: 9, alpha: 0xff, mode: 0, pctW: 150, pctH: 50 },
    { op: 'rot2', rec: 'df9000_0', child: 0, sx: 0, sy: 0, w: 16, h: 10, t: 3, x: 220, y: 30, anchor: 9, alpha: 0xa0, mode: 1, pctW: 60, pctH: 140 },
    { op: 'rot', rec: 'df1499_0', child: 8, sx: 10, sy: 10, w: 30, h: 18, t: 1, x: 120, y: 120, anchor: 9, alpha: 0xff, mode: 0 },
    { op: 'rot2', rec: 'df1499_0', child: 8, sx: 0, sy: 0, w: 24, h: 14, t: 0, x: 200, y: 140, anchor: 18, alpha: 0xff, mode: 0, pctW: 130, pctH: 70 },
  ];
  const painter = createOpPainter({ assets, font });
  painter.fb.data.fill(0x8410);
  const initial = painter.fb.data.slice();
  painter.paintOps(ops);
  const fb = plainFb(0x8410);
  const receipt = paintRop4GfxOps565(fb, ops, { font, imageOf: makeImageOf({ df9000_0: synth }) });
  assertBufferEqual(fb.px, painter.fb.data, 'rot/rot2 words');
  assertPainted(fb.px, initial, 'rot/rot2');
  assert.equal(receipt.regionOps, 6, 'rot/rot2 count as region ops');
});

test('gfx raw CP949 text: 0-diff vs op-painter (normal + bold + outline arms)', () => {
  const bytes = encodeCp949('검은방 이야기 ABC 123');
  const hex = bytesToHex(bytes);
  const ops = [
    { op: 'text', enc: 1, hex, x: 20, y: 20, w: 320, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 0, 0] },
    { op: 'text', enc: 1, hex, x: 20, y: 60, w: 320, args: [0, 0, bytes.length, 1, 0xffff00, 0x000000, 0, 1, 0] },
    { op: 'text', enc: 1, hex, x: 20, y: 100, w: 320, args: [0, 0, bytes.length, 2, 0x00ff00, 0x404040, 1, 0, 0] },
  ];
  const receipt = runGfxParity(ops, 'raw CP949 text', { bgWord: 0x0000 });
  assert.equal(receipt.textOps, 3, 'three text ops executed');
});

test('gfx enc:0 wide16 text: 0-diff vs op-painter with real font-mx.json', () => {
  const str = '지금까지 모은 키워드 파일을 봅니다.';
  const ops = [
    { op: 'text', enc: 0, hex: utf16leHex(str), x: 30, y: 80, w: 300, args: [0, 0, str.length, 0, 0xffffff, 0x222222, 0, 0, 0] },
  ];
  const receipt = runGfxParity(ops, 'wide16 text', { bgWord: 0x0841 });
  assert.equal(receipt.textOps, 1, 'wide16 text op executed');
});

test('gfx ops: marks the Rop4Fb565 dirty exactly once per non-empty call', () => {
  let dirty = 0;
  const fb = new Rop4Fb565(W, H, { onMutate: () => { dirty += 1; } });
  paintRop4GfxOps565(fb, [], { font });
  assert.equal(dirty, 0, 'empty op list does not dirty');
  paintRop4GfxOps565(fb, [{ op: 'fill', x: 0, y: 0, w: 10, h: 10, rgb: 0xffffff }], { font });
  assert.equal(dirty, 1, 'non-empty op list dirties once');
});

/* ============================ 2. pauseCount vs eventpresenter.js ============================ */

const HEX_NIBBLE_T = new Int8Array(128).fill(-1);
for (let i = 0; i < 10; i += 1) HEX_NIBBLE_T[48 + i] = i;
for (let i = 0; i < 6; i += 1) { HEX_NIBBLE_T[65 + i] = 10 + i; HEX_NIBBLE_T[97 + i] = 10 + i; }
function hexToBytesT(hex) {
  const n = hex.length >> 1;
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i += 1, p += 2) {
    out[i] = ((HEX_NIBBLE_T[hex.charCodeAt(p)] << 4) | HEX_NIBBLE_T[hex.charCodeAt(p + 1)]) & 0xff;
  }
  return out;
}

/** Verbatim replica of eventpresenter.js text arm (lines 275-280) over a UiFb565. */
function paintLikeEventPresenter(words, op, pauseCount) {
  const fb = new UiFb565(W, H, words);
  const bytes = hexToBytesT(op.hex);
  const [start, , end, mode, fcolor, bcolor, sb, fp, b3] = op.args;
  const activePause = (op.alpha === undefined && sb === 0 && b3 === 1) ? pauseCount : 0;
  const d = drawSDKString(bytes, { x: op.x, y: op.y, width: op.w, start, end, mode, fcolor, bcolor, sb, fp, b3, pauseCount: activePause, mx: { mode: 0, fore: fcolor, bold: bcolor } });
  paintOps565(fb.data, fb.width, fb.height, font, bytes, d.ops, null, op.alpha ?? 0xff);
  return d;
}

function pauseCase(op, pauseCount, label) {
  const bg = 0x0841;
  const legacyWords = new Uint16Array(W * H).fill(bg);
  paintLikeEventPresenter(legacyWords, op, pauseCount);
  const fb = plainFb(bg);
  paintRop4GfxOps565(fb, [op], { font, pauseCount });
  assertBufferEqual(fb.px, legacyWords, `${label}: rop4-draw vs eventpresenter replica`);
  assertPainted(fb.px, new Uint16Array(W * H).fill(bg), label);
  return fb.px;
}

test('pauseCount: alpha-undefined sb0 b3=1 stops at the pause char (matches eventpresenter)', () => {
  const bytes = encodeCp949('가나`다라`마바사아자차');
  const hex = bytesToHex(bytes);
  const op = { op: 'text', enc: 1, hex, x: 20, y: 30, w: 340, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 0, 1] };
  const stopped = pauseCase(op, 1, 'pauseCount=1 stops at 2nd pause');
  const stoppedAtFirst = pauseCase(op, 0, 'pauseCount=0 stops at 1st pause');
  // Full text (pause arm off via b3=0) paints strictly more than either stopped paint.
  const fullOp = { ...op, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 0, 0] };
  const full = pauseCase(fullOp, 1, 'b3=0 paints the full string');
  const bgArr = new Uint16Array(W * H).fill(0x0841);
  assert.ok(countDiffFrom(stopped, bgArr) < countDiffFrom(full, bgArr), 'stopped paint has fewer pixels than full paint');
  assert.ok(countDiffFrom(stoppedAtFirst, bgArr) < countDiffFrom(stopped, bgArr), 'pause 0 stops earlier than pause 1');
  assert.ok(countDiffFrom(stopped, full) > 0, 'stopped and full paints actually differ');
});

test('pauseCount: defined op.alpha ignores pauseCount and blends text alpha', () => {
  const bytes = encodeCp949('가나`다라`마바사아자차');
  const hex = bytesToHex(bytes);
  const base = { op: 'text', enc: 1, hex, x: 20, y: 30, w: 340, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 0, 1] };
  const blended = pauseCase({ ...base, alpha: 0x80 }, 1, 'alpha=0x80 blends');
  const blendedFar = pauseCase({ ...base, alpha: 0x80 }, 7, 'alpha=0x80 with env pauseCount=7');
  // The alpha arm forces draw pauseCount 0 (eventpresenter.js:278): the env
  // pauseCount cannot move the stop, and 0 stops at the FIRST pause char.
  assertBufferEqual(blendedFar, blended, 'env pauseCount ignored when op.alpha is defined');
  const stoppedAtSecond = pauseCase(base, 1, 'opaque reference stops at 2nd pause');
  const opaqueAtFirst = pauseCase(base, 0, 'opaque reference stops at 1st pause');
  const bgArr = new Uint16Array(W * H).fill(0x0841);
  assert.ok(countDiffFrom(blended, bgArr) < countDiffFrom(stoppedAtSecond, bgArr),
    'alpha arm stops at the 1st pause even with env pauseCount=1');
  assert.ok(countDiffFrom(blended, opaqueAtFirst) > 0,
    'alpha-blended glyph pixels differ from the opaque paint at the same stop');
});

test('pauseCount: sb=1 (outline) or b3=0 disarms the pause even without alpha', () => {
  const bytes = encodeCp949('가나`다라`마바사아자차');
  const hex = bytesToHex(bytes);
  const outline = pauseCase(
    { op: 'text', enc: 1, hex, x: 20, y: 30, w: 340, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 1, 0, 1] },
    1, 'sb=1 ignores pauseCount',
  );
  const boldB3Off = pauseCase(
    { op: 'text', enc: 1, hex, x: 20, y: 80, w: 340, args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 1, 0] },
    1, 'b3=0 ignores pauseCount',
  );
  const bgArr = new Uint16Array(W * H).fill(0x0841);
  assert.ok(countDiffFrom(outline, bgArr) > 0, 'outline arm painted');
  assert.ok(countDiffFrom(boldB3Off, bgArr) > 0, 'b3=0 arm painted');
});

/* ============================ 3. keyed blits ============================ */

test('blitRgbaKeyedTo565: alpha-0 (magenta) skipped, opaque black kept, exact painted count', () => {
  // 6x4 raster: row0 = magenta/a0, magenta/a255, black/a255, black/a0, red/a255, white/a0.
  const rgba = new Uint8ClampedArray(6 * 4 * 4);
  const put = (x, y, r, g, b, a) => { const o = (y * 6 + x) * 4; rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a; };
  put(0, 0, 255, 0, 255, 0);
  put(1, 0, 255, 0, 255, 255);
  put(2, 0, 0, 0, 0, 255);
  put(3, 0, 0, 0, 0, 0);
  put(4, 0, 255, 0, 0, 255);
  put(5, 0, 255, 255, 255, 0);
  for (let x = 0; x < 6; x += 1) put(x, 1, 10, 20, 30, 128); // any non-zero alpha paints
  for (let x = 0; x < 6; x += 1) put(x, 2, 0, 0, 0, 0); // all skipped
  for (let x = 0; x < 6; x += 1) put(x, 3, 200, 100, 50, 255);
  const fb = plainFb(0xffff, 16, 12);
  const painted = blitRgbaKeyedTo565(fb, { w: 6, h: 4, rgba }, 2, 3);
  assert.equal(painted, 3 + 6 + 6, 'painted counts only alpha!=0 pixels');
  const at = (x, y) => fb.px[y * fb.w + x];
  assert.equal(at(2, 3), 0xffff, 'magenta RGB with alpha 0 skipped (sentinel kept)');
  assert.equal(at(3, 3), 0xf81f, 'magenta RGB with alpha 255 paints word 0xF81F');
  assert.equal(at(4, 3), 0x0000, 'opaque black kept opaque');
  assert.equal(at(5, 3), 0xffff, 'black RGB with alpha 0 skipped');
  assert.equal(at(6, 3), pack565v4(255, 0, 0), 'red painted');
  assert.equal(at(7, 3), 0xffff, 'white with alpha 0 skipped');
  assert.equal(at(2, 4), pack565v4(10, 20, 30), 'alpha 128 still paints the packed word');
  assert.equal(at(2, 5), 0xffff, 'fully transparent row untouched');
  assert.equal(at(2, 6), pack565v4(200, 100, 50), 'opaque row painted');
});

test('blitRgbaKeyedTo565 clipping: negative origin, right/bottom overflow, fully off-screen', () => {
  const rgba = new Uint8ClampedArray(4 * 3 * 4).fill(255); // all opaque white
  // Negative: only dst x in [0,2), y in [0,2) of the 4x3 raster land -> 2*2 = 4.
  const neg = plainFb(0x0000, 8, 6);
  assert.equal(blitRgbaKeyedTo565(neg, { w: 4, h: 3, rgba }, -2, -1), 4, 'negative clip painted count');
  assert.equal(neg.px[0], 0xffff, 'clipped blit still lands at the origin corner');
  assert.equal(neg.px[2], 0x0000, 'past the clipped raster width stays sentinel');
  // Overflow right/bottom: dst x in [6,8) (2 cols), y in [4,6) (2 rows) -> 4.
  const over = plainFb(0x0000, 8, 6);
  assert.equal(blitRgbaKeyedTo565(over, { w: 4, h: 3, rgba }, 6, 4), 4, 'overflow clip painted count');
  assert.equal(over.px[5 * 8 + 7], 0xffff, 'bottom-right corner painted');
  // Fully off-screen in every direction paints 0 and changes nothing.
  for (const [x, y] of [[-50, 0], [0, -50], [100, 0], [0, 100]]) {
    const off = plainFb(0x1234, 8, 6);
    const before = off.px.slice();
    assert.equal(blitRgbaKeyedTo565(off, { w: 4, h: 3, rgba }, x, y), 0, `off-screen (${x},${y}) paints 0`);
    assertBufferEqual(off.px, before, `off-screen (${x},${y}) leaves the frame untouched`);
  }
});

test('blitImage565Keyed: opaque flags gate the blit (0xF81F/0x0000 kept only when opaque), exact counts + clipping', () => {
  const img = {
    w: 4, h: 2,
    words: new Uint16Array([0xf81f, 0xf81f, 0x0000, 0x0000, 0xffff, 0x1234, 0x0000, 0xabcd]),
    opaque: new Uint8Array([0, 1, 1, 0, 1, 1, 1, 0]),
  };
  const fb = plainFb(0x5555, 10, 8);
  const painted = blitImage565Keyed(fb, img, 1, 1);
  assert.equal(painted, 5, 'painted counts only opaque pixels');
  const at = (x, y) => fb.px[y * fb.w + x];
  assert.equal(at(1, 1), 0x5555, '0xF81F with opaque 0 skipped');
  assert.equal(at(2, 1), 0xf81f, '0xF81F with opaque 1 kept');
  assert.equal(at(3, 1), 0x0000, '0x0000 with opaque 1 kept opaque');
  assert.equal(at(4, 1), 0x5555, '0x0000 with opaque 0 skipped');
  assert.equal(at(1, 2), 0xffff, 'second row first opaque pixel painted');
  assert.equal(at(4, 2), 0x5555, 'second row last transparent pixel skipped');
  // Clipping parity with the RGBA blit: negative origin keeps only the landed corner.
  const neg = plainFb(0x5555, 10, 8);
  assert.equal(blitImage565Keyed(neg, img, -2, -1), 1, 'negative clip: src(2,1) opaque lands, src(3,1) transparent');
  assert.equal(neg.px[0], 0x0000, 'src(2,1) opaque black lands at the origin');
  assert.equal(neg.px[1], 0x5555, 'src(3,1) transparent keeps the sentinel');
  const off = plainFb(0x5555, 10, 8);
  assert.equal(blitImage565Keyed(off, img, 50, 50), 0, 'fully off-screen paints 0');
});

test('keyed blits agree on a real staged child (prepareImage vs expandStagedChild)', () => {
  for (const [name, idx] of [['df1499_0', 0], ['df1499_0', 8], ['df2119_0', 0]]) {
    const child = stagedChild(name, idx);
    const prepared = prepareImage(child);
    const raster = { w: child.w, h: child.h, rgba: expandStagedChild(child) };
    for (const [x, y] of [[10, 10], [-20, -5]]) {
      const a = plainFb(0x8410);
      const b = plainFb(0x8410);
      const pa = blitImage565Keyed(a, prepared, x, y);
      const pb = blitRgbaKeyedTo565(b, raster, x, y);
      assert.equal(pa, pb, `${name}#${idx} @(${x},${y}) painted counts agree`);
      assert.ok(pa > 0, `${name}#${idx} @(${x},${y}) painted > 0`);
      assertBufferEqual(a.px, b.px, `${name}#${idx} @(${x},${y}) words agree`);
    }
  }
});

/* ============================ 4. dialogue step / plate vs dialoguepaint ============================ */

const DIALOGUE_SENTINEL = 0xf800; // expanded (255,0,0): bar + glyphs stay observable

function dialogueParity(bytes, step, opts, label) {
  const ctx = makeMockCtx(W, H, expandWord(DIALOGUE_SENTINEL));
  const legacy = paintDialogueStep(ctx, font, bytes, step, opts);
  const fb = plainFb(DIALOGUE_SENTINEL);
  const rop = paintRop4DialogueStep565(fb, font, bytes, step, opts);
  assertExpandedEquals(fb.px, ctx.data, `${label}: pixels`);
  assertPlainDeepEqual(rop.bar, legacy.bar, `${label}: bar`);
  assertPlainDeepEqual(rop.placement, legacy.placement, `${label}: placement`);
  assert.equal(rop.ops.length, legacy.ops.length, `${label}: ops.length`);
  assert.equal(rop.glyphs, legacy.glyphs, `${label}: glyphs`);
  assert.deepEqual(rop.ops, legacy.ops, `${label}: ops deep-equal`);
  assert.deepEqual(rop.events, legacy.events, `${label}: events`);
  assert.equal(rop.paused ?? null, legacy.paused ?? null, `${label}: paused`);
  assert.ok(rop.ops.length > 0 && rop.glyphs > 0, `${label}: non-vacuous glyphs`);
  assertPainted(fb.px, new Uint16Array(W * H).fill(DIALOGUE_SENTINEL), label);
  return { legacy, rop };
}

test('dialogue step: bar op 0x3f with Korean text — pixels + bar/placement/glyphs/ops receipts', () => {
  const bytes = encodeCp949('검은방`의 비밀`을 밝혀라. 당신은 이 방에서 탈출할 수 있을까?');
  const { steps } = dialogueSteps(bytes, { op: 0x3f, mode: 0 });
  assert.ok(steps.length >= 2, `dialogueSteps yielded ${steps.length} tap steps`);
  const first = dialogueParity(bytes, steps[0], { op: 0x3f, mode: 0 }, 'bar step pauseCount=0');
  assert.ok(first.legacy.bar && first.legacy.bar.w > 0 && first.legacy.bar.h > 0, 'bar op raises a filled bar');
  assert.ok(first.legacy.placement, 'placement present');
  const pausedStep = steps.find((s) => s.pauseCount > 0);
  assert.ok(pausedStep, 'a pauseCount>0 tap step exists');
  dialogueParity(bytes, pausedStep, { op: 0x3f, mode: 0 }, `bar step pauseCount=${pausedStep.pauseCount}`);
  const secondPage = steps[steps.length - 1];
  if (secondPage.page > 0) dialogueParity(bytes, secondPage, { op: 0x3f, mode: 0 }, 'bar step last page');
});

test('dialogue step: non-bar op raises no bar on either painter', () => {
  const bytes = encodeCp949('그 순간 방문이 열리고 누군가 들어왔다.');
  const { steps } = dialogueSteps(bytes, { op: 0x40, mode: 0 });
  const { legacy, rop } = dialogueParity(bytes, steps[0], { op: 0x40, mode: 0 }, 'non-bar step');
  assert.equal(legacy.bar, null, 'legacy bar null for op 0x40');
  assert.equal(rop.bar, null, 'rop4 bar null for op 0x40');
});

test('dialogue plate (op77): pixels + receipts + start/end + box state fields', () => {
  const bytes = encodeCp949('자막 플레이트의 한국어 문장입니다. 두 번째 문장도 포함합니다.');
  const ctx = makeMockCtx(W, H, expandWord(DIALOGUE_SENTINEL));
  const legacy = paintPlate(ctx, font, bytes, {});
  assert.ok(legacy, 'legacy plate raised a box');
  const fb = plainFb(DIALOGUE_SENTINEL);
  const rop = paintRop4Plate565(fb, font, bytes, {});
  assert.ok(rop, 'rop4 plate raised a box');
  assertExpandedEquals(fb.px, ctx.data, 'plate pixels');
  assertPlainDeepEqual(rop.bar, legacy.bar, 'plate bar');
  assertPlainDeepEqual(rop.placement, legacy.placement, 'plate placement');
  assert.equal(rop.glyphs, legacy.glyphs, 'plate glyphs');
  assert.equal(rop.ops.length, legacy.ops.length, 'plate ops.length');
  assert.ok(rop.ops.length > 0 && rop.glyphs > 0, 'plate non-vacuous');
  assert.equal(rop.start, legacy.start, 'plate start');
  assert.equal(rop.end, legacy.end, 'plate end');
  for (const k of ['id', 'start', 'plen', 'cur', 'page', 'pauseCount']) {
    assert.equal(rop.st[k], legacy.st[k], `plate st.${k}`);
  }
  assertPainted(fb.px, new Uint16Array(W * H).fill(DIALOGUE_SENTINEL), 'plate');
});

/* ============================ 5. native text vs nativefont ============================ */

const NATIVE_SENTINEL = 0x0841;

function nativeTextParity(text, opts, label) {
  const ctx = makeMockCtx(W, H, expandWord(NATIVE_SENTINEL));
  const legacy = paintNativeText(ctx, text, opts);
  const fb = plainFb(NATIVE_SENTINEL);
  const rop = paintRop4NativeText565(fb, text, { ...opts, font });
  assertExpandedEquals(fb.px, ctx.data, `${label}: pixels`);
  assert.equal(rop.glyphs, legacy.glyphs, `${label}: glyphs (painted pixels)`);
  assert.deepEqual(rop.ops, legacy.ops, `${label}: ops`);
  assert.deepEqual(rop.events, legacy.events, `${label}: events`);
  assert.ok(rop.glyphs > 0 && rop.ops.length > 0, `${label}: non-vacuous`);
  assertPainted(fb.px, new Uint16Array(W * H).fill(NATIVE_SENTINEL), label);
  return { legacy, rop };
}

test('native text: 0-diff vs paintNativeText (default, centre, outline, bold arms)', () => {
  const text = '검은방 ABC 123';
  nativeTextParity(text, { x: 30, y: 40 }, 'native default');
  nativeTextParity(text, { x: 200, y: 80, width: 200, align: 1 }, 'native centre');
  nativeTextParity(text, { x: 30, y: 120, color: 0xffff00, outColor: 0x404040, outline: true }, 'native outline');
  nativeTextParity(text, { x: 30, y: 160, color: 0x00ff00, bold: true }, 'native bold');
});

function nativeRunParity(runs, opts, label) {
  const ctx = makeMockCtx(W, H, expandWord(NATIVE_SENTINEL));
  const legacy = paintNativeMetricsRun(ctx, runs, opts);
  const fb = plainFb(NATIVE_SENTINEL);
  const rop = paintRop4NativeMetricsRun565(fb, runs, { ...opts, font });
  assertExpandedEquals(fb.px, ctx.data, `${label}: pixels`);
  assert.deepEqual({ ...rop }, { ...legacy }, `${label}: receipt {glyphs,cells,widthPx}`);
  assert.ok(rop.glyphs > 0 && rop.cells > 0 && rop.widthPx > 0, `${label}: non-vacuous receipt`);
  assertPainted(fb.px, new Uint16Array(W * H).fill(NATIVE_SENTINEL), label);
  return { legacy, rop };
}

test('native metrics run: string run (baseline + top) and coloured runs — pixels + receipts', () => {
  nativeRunParity('검은방 이야기', { x: 20, y: 50 }, 'run string baseline');
  nativeRunParity('검은방 이야기', { x: 20, y: 90, top: true }, 'run string top');
  nativeRunParity(
    [{ text: '검은방 ', color: 0xffffff }, { text: '이야기 ABC', color: 0xff0000 }],
    { x: 20, y: 140 },
    'run coloured segments',
  );
});

test('native metrics lines: default pitch and custom pitch — pixels + receipts', () => {
  const lines = ['첫째 줄입니다', '둘째 줄 ABC 123', [{ text: '셋째 줄', color: 0x00ff00 }]];
  for (const [opts, label] of [
    [{ x: 20, y: 40 }, 'lines default pitch'],
    [{ x: 20, y: 120, pitch: 11 }, 'lines pitch 11'],
  ]) {
    const ctx = makeMockCtx(W, H, expandWord(NATIVE_SENTINEL));
    const legacy = paintNativeMetricsLines(ctx, lines, opts);
    const fb = plainFb(NATIVE_SENTINEL);
    const rop = paintRop4NativeMetricsLines565(fb, lines, { ...opts, font });
    assertExpandedEquals(fb.px, ctx.data, `${label}: pixels`);
    assert.equal(rop.lines, legacy.lines, `${label}: lines`);
    assert.equal(rop.glyphs, legacy.glyphs, `${label}: glyphs`);
    assert.equal(rop.cells, legacy.cells, `${label}: cells`);
    assert.equal(rop.pitch, legacy.pitch, `${label}: pitch`);
    assert.deepEqual(rop.receipts.map((r) => ({ ...r })), legacy.receipts.map((r) => ({ ...r })), `${label}: per-line receipts`);
    assert.ok(rop.glyphs > 0, `${label}: non-vacuous`);
    assertPainted(fb.px, new Uint16Array(W * H).fill(NATIVE_SENTINEL), label);
  }
});

/* ============================ 6. timer HUD vs timerhud ============================ */

test('timer HUD: visible plan over real df2119_0/df2120_0 — 0-diff pixels + exact receipts', () => {
  const frame = stagedRaster('df2119_0', 0);
  const strip = stagedRaster('df2120_0', 0);
  assert.equal(strip.w, 108, 'digit strip is 108px (12 x 9px cells)');
  const sentinel = 0x1234;
  for (const remainingMs of [12345, 65000]) {
    const plan = buildRoP4TimerHud({ w: W, h: H, remainingMs, show: 1, run: 1, stripW: strip.w, stripH: strip.h });
    assert.equal(plan.visible, true, `plan visible @${remainingMs}ms`);
    const legacyTarget = { width: W, height: H, data: filledRgba(W, H, expandWord(sentinel)) };
    const legacy = paintRoP4TimerHud(legacyTarget, plan, { frame, strip });
    const fb = plainFb(sentinel);
    const rop = paintRop4TimerHud565(fb, plan, { frame, strip });
    assert.equal(rop.painted, legacy.painted, `@${remainingMs}ms painted`);
    assert.ok(rop.painted > 0, `@${remainingMs}ms painted > 0`);
    assertPlainDeepEqual(rop.sprite, legacy.sprite, `@${remainingMs}ms sprite`);
    assertPlainDeepEqual(rop.drawnBox, legacy.drawnBox, `@${remainingMs}ms drawnBox`);
    assert.deepEqual(
      rop.glyphs.map((g) => ({ ...g })),
      legacy.glyphs.map((g) => ({ ...g })),
      `@${remainingMs}ms glyph receipts (wrote per column)`,
    );
    assert.equal(rop.glyphs.length, 8, `@${remainingMs}ms eight glyphs`);
    assert.ok(rop.glyphs.every((g) => g.wrote > 0), `@${remainingMs}ms every glyph wrote`);
    assertExpandedEquals(fb.px, legacyTarget.data, `@${remainingMs}ms pixels`);
    assertPainted(fb.px, new Uint16Array(W * H).fill(sentinel), `timer @${remainingMs}ms`);
  }
});

test('timer HUD: hidden plan paints nothing on either painter', () => {
  const frame = stagedRaster('df2119_0', 0);
  const strip = stagedRaster('df2120_0', 0);
  const sentinel = 0x1234;
  const plan = buildRoP4TimerHud({ w: W, h: H, remainingMs: 5000, show: 0, run: 1 });
  assert.equal(plan.visible, false, 'plan hidden');
  const legacyTarget = { width: W, height: H, data: filledRgba(W, H, expandWord(sentinel)) };
  const legacy = paintRoP4TimerHud(legacyTarget, plan, { frame, strip });
  const fb = plainFb(sentinel);
  const rop = paintRop4TimerHud565(fb, plan, { frame, strip });
  assert.equal(legacy.painted, 0, 'legacy hidden painted 0');
  assert.equal(rop.painted, 0, 'rop4 hidden painted 0');
  assert.equal(rop.sprite, null, 'rop4 hidden sprite null');
  assert.equal(rop.glyphs.length, 0, 'rop4 hidden glyphs empty');
  assert.equal(rop.reason, legacy.reason, 'hidden reason agree');
  assertBufferEqual(fb.px, new Uint16Array(W * H).fill(sentinel), 'hidden rop4 frame untouched');
  assertBufferEqual(legacyTarget.data, filledRgba(W, H, expandWord(sentinel)), 'hidden legacy frame untouched');
});

/* ============================ 7. gameover frame vs gameover ============================ */

test('gameover frame: 0-diff over real df1535_0 def + df1499_0 children (alpha/blend/scale/rotate)', () => {
  const defDoc = JSON.parse(fs.readFileSync(path.join(A4, 'defs', 'df1535_0.json'), 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(defDoc.payloadB64, 'base64')));
  const children = loadContainer('df1499_0').children;
  assert.equal(children.length, 9, 'df1499_0 stages 9 children');
  const sentinel = 0x1234;
  const coverage = { alpha: false, blend: false, scale: false, rotate: false };
  // (0,0): alpha 10 blendMode 0. (0,6): alpha 255 blendMode 4.
  // (1,3): mixed alphas blendMode 3. (1,6): 40% scale + 90-degree parts.
  for (const [column, frame] of [[0, 0], [0, 6], [1, 3], [1, 6]]) {
    const resolved = resolveRoP4GameOverFrame({ def, children, column, frame, w: W, h: H });
    assert.ok(resolved.blits.length > 0, `col${column} f${frame} resolves blits`);
    for (const b of resolved.blits) {
      if (b.alpha !== 255) coverage.alpha = true;
      if (b.blendMode !== 0) coverage.blend = true;
      if (b.scaleW !== 100 || b.scaleH !== 100) coverage.scale = true;
      if (b.angle === 90 || b.angle === 270) coverage.rotate = true;
    }
    const legacyTarget = { width: W, height: H, data: filledRgba(W, H, expandWord(sentinel)) };
    const legacy = paintRoP4GameOverFrame(legacyTarget, resolved, children);
    const fb = plainFb(sentinel);
    const rop = paintRop4GameOverFrame565(fb, resolved, children);
    assert.equal(rop.painted, legacy.painted, `col${column} f${frame} painted`);
    assert.ok(rop.painted > 0, `col${column} f${frame} painted > 0`);
    assert.equal(rop.blits, legacy.blits, `col${column} f${frame} blits`);
    assert.equal(rop.blits, resolved.blits.length, `col${column} f${frame} blits == resolved count`);
    assertExpandedEquals(fb.px, legacyTarget.data, `col${column} f${frame} pixels`);
    assertPainted(fb.px, new Uint16Array(W * H).fill(sentinel), `gameover col${column} f${frame}`);
  }
  assert.deepEqual(coverage, { alpha: true, blend: true, scale: true, rotate: true },
    'the four picked frames cover non-255 alpha, blend, scale and rotate blits');
});

/* ============================ 8. QuickSave popup ============================ */

test('QuickSave: dark backdrop + #cbc4ba 4-edge border + spinner dots, dirty fired', () => {
  let dirty = 0;
  const fb = new Rop4Fb565(W, H, { onMutate: () => { dirty += 1; } });
  const rec = paintRop4QuickSave565(fb, { anim: 0, state: 0 }, {});
  assert.deepEqual(rec, { bx: 40, by: 78, boxW: 320, boxH: 84 }, 'centred 320x84 box on 400x240');
  assert.equal(dirty, 1, 'QuickSave marks dirty once');
  const border = pack565v4(0xcb, 0xc4, 0xba);
  const at = (x, y) => fb.px[y * W + x];
  // Four 1px edges (corners + midpoints).
  assert.equal(at(40, 78), border, 'top-left corner border');
  assert.equal(at(200, 78), border, 'top edge border');
  assert.equal(at(359, 78), border, 'top-right corner border');
  assert.equal(at(40, 120), border, 'left edge border');
  assert.equal(at(359, 120), border, 'right edge border');
  assert.equal(at(200, 161), border, 'bottom edge border');
  assert.equal(at(359, 161), border, 'bottom-right corner border');
  // Interior is the 0xe0-alpha dark backdrop over black (never the border colour).
  const interior = at(100, 100);
  assert.notEqual(interior, border, 'interior is backdrop, not border');
  assert.equal(interior, 0x0020, 'backdrop = fillRectAlpha 0xe0080808 over black ((8*224>>5)&0x7e0 = 32)');
  // Just outside the box stays black.
  assert.equal(at(39, 78), 0x0000, 'outside the box untouched');
  assert.equal(at(40, 77), 0x0000, 'above the box untouched');
  // Spinner centre (bx+26, by+42): anim 0 -> dot 0 (angle 0, +x) is the white active dot.
  const white = 0xffff;
  const grey = pack565v4(0x77, 0x77, 0x77);
  assert.equal(at(40 + 26 + 9 - 1, 78 + 42 - 1), white, 'active spinner dot (i=0) is white');
  let greyDots = 0;
  for (let i = 1; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const dx = Math.round(66 + Math.cos(angle) * 9) - 1;
    const dy = Math.round(120 + Math.sin(angle) * 9) - 1;
    if (at(dx, dy) === grey) greyDots += 1;
  }
  assert.ok(greyDots >= 6, `inactive spinner dots are grey (found ${greyDots}/7)`);
  assertPainted(fb.px, new Uint16Array(W * H), 'QuickSave');
});

test('QuickSave: state>=3 draws the solid white spinner block; small framebuffer clamps the box', () => {
  const fb = new Rop4Fb565(W, H);
  paintRop4QuickSave565(fb, { anim: 5, state: 3 }, {});
  const at = (x, y) => fb.px[y * W + x];
  // 5x5 white block at (cx-2, cy-2) with cx=66, cy=120.
  for (let y = 118; y < 123; y += 1) {
    for (let x = 64; x < 69; x += 1) assert.equal(at(x, y), 0xffff, `done block pixel (${x},${y})`);
  }
  // Box clamps to min(320,w) x min(84,h) on a 200x100 frame.
  const small = new Rop4Fb565(200, 100);
  const rec = paintRop4QuickSave565(small, { anim: 0, state: 0 }, {});
  assert.deepEqual(rec, { bx: 0, by: 8, boxW: 200, boxH: 84 }, 'clamped box on 200x100');
});

test('QuickSave: optional label/detail text paints without throwing (default + explicit font)', () => {
  const bare = new Rop4Fb565(W, H);
  paintRop4QuickSave565(bare, { anim: 2, state: 1 }, {});
  const withText = new Rop4Fb565(W, H);
  assert.doesNotThrow(
    () => paintRop4QuickSave565(withText, { anim: 2, state: 1 }, { label: '저장 중입니다', detail: '잠시만 기다려주세요' }),
    'label+detail via the installed native font',
  );
  const withFont = new Rop4Fb565(W, H);
  assert.doesNotThrow(
    () => paintRop4QuickSave565(withFont, { anim: 2, state: 1 }, { font, label: '저장 중입니다' }),
    'label via an explicit font',
  );
  assert.ok(countDiffFrom(withText.px, bare.px) > 0, 'text pixels painted beyond box+spinner');
  assert.ok(countDiffFrom(withFont.px, bare.px) > 0, 'explicit-font label painted');
});

/* ============================ 9. debug geometry ============================ */

test('debug geometry: white door + grey zone 1px outlines at (offsetX, offsetY)', () => {
  const fb = plainFb(0x0000);
  const geometry = {
    doors: [{ x: 10, y: 10, w: 20, h: 15 }],
    zones: [{ x: 50, y: 60, w: 30, h: 20 }],
  };
  const drawn = paintRop4DebugGeometry565(fb, geometry, 5, 7);
  assert.equal(drawn, 2, 'one door + one zone drawn');
  const at = (x, y) => fb.px[y * W + x];
  const doorWord = 0xffff; // pack565(#ffffff)
  const zoneWord = pack565v4(0x88, 0x88, 0x88);
  // Door outline shifted to (15,17), spans x 15..34, y 17..31.
  assert.equal(at(15, 17), doorWord, 'door top-left corner');
  assert.equal(at(34, 17), doorWord, 'door top-right corner');
  assert.equal(at(15, 31), doorWord, 'door bottom-left corner');
  assert.equal(at(34, 31), doorWord, 'door bottom-right corner');
  assert.equal(at(24, 17), doorWord, 'door top edge');
  assert.equal(at(15, 24), doorWord, 'door left edge');
  assert.equal(at(34, 24), doorWord, 'door right edge');
  assert.equal(at(24, 31), doorWord, 'door bottom edge');
  assert.equal(at(24, 24), 0x0000, 'door interior untouched (hollow)');
  assert.equal(at(14, 17), 0x0000, 'one pixel left of the shifted door untouched');
  // Zone outline shifted to (55,67), spans x 55..84, y 67..86.
  assert.equal(at(55, 67), zoneWord, 'zone top-left corner');
  assert.equal(at(84, 67), zoneWord, 'zone top-right corner');
  assert.equal(at(55, 86), zoneWord, 'zone bottom-left corner');
  assert.equal(at(84, 86), zoneWord, 'zone bottom-right corner');
  assert.equal(at(70, 76), 0x0000, 'zone interior untouched (hollow)');
  assertPainted(fb.px, new Uint16Array(W * H), 'debug geometry');
});

test('debug geometry: zero offset, invalid rects skipped, empty geometry draws 0', () => {
  const fb = plainFb(0x0000);
  const drawn = paintRop4DebugGeometry565(fb, {
    doors: [
      { x: 5, y: 5, w: 10, h: 10 },
      { x: 30, y: 5, w: 0, h: 10 }, // zero width: skipped
      { x: Number.NaN, y: 5, w: 10, h: 10 }, // non-finite: skipped
    ],
    zones: [{ x: 5, y: 30, w: 12, h: 8 }],
  });
  assert.equal(drawn, 2, 'only the two valid rects count');
  assert.equal(fb.px[5 * W + 5], 0xffff, 'unshifted door corner at exact coords');
  assert.equal(fb.px[30 * W + 5], pack565v4(0x88, 0x88, 0x88), 'unshifted zone corner at exact coords');
  assert.equal(paintRop4DebugGeometry565(plainFb(0), {}, 0, 0), 0, 'missing lists draw 0');
  assert.equal(paintRop4DebugGeometry565(plainFb(0), null, 0, 0), 0, 'null geometry draws 0');
});

/* ============================ 10. RGBA overlay interop ============================ */

test('RGBA overlay: unchanged pixels report changed:false and never fire onMutate', () => {
  let mutations = 0;
  const fb = new Rop4Fb565(8, 6, { onMutate: () => { mutations += 1; } });
  for (let i = 0; i < fb.px.length; i += 1) fb.px[i] = (i * 0x1111) & 0xffff;
  const before = fb.px.slice();
  const seen = [];
  const result = applyRgbaOverlay565(fb, (rgba, w, h) => {
    assert.equal(w, 8, 'overlay width');
    assert.equal(h, 6, 'overlay height');
    // The scratch must be the bit-replication expansion of the current words.
    const expected = expand565(before, 8, 6);
    assertBufferEqual(rgba, expected.slice(0, rgba.length), 'scratch expansion');
    seen.push(rgba[0], rgba[1], rgba[2], rgba[3]);
  });
  assert.deepEqual(result, { changed: false }, 'no-op overlay unchanged');
  assert.equal(mutations, 0, 'onMutate not fired for an unchanged overlay');
  assertBufferEqual(fb.px, before, 'words untouched');
  assert.ok(seen.length === 4, 'painter ran');
  // Alpha-only edits repack identically (alpha is not part of the 565 word).
  const alphaOnly = applyRgbaOverlay565(fb, (rgba) => { rgba.fill(0); });
  // fill(0) also zeroes RGB, so pixels DO change here — isolate alpha with a fresh pass:
  assert.equal(alphaOnly.changed, true, 'zeroing RGB changes words (sanity)');
  assert.ok(mutations >= 1, 'changed overlay fires onMutate');
});

test('RGBA overlay: alpha-only edit is a no-op; RGB edits repack identically and fire once', () => {
  let mutations = 0;
  const fb = new Rop4Fb565(8, 6, { onMutate: () => { mutations += 1; } });
  for (let i = 0; i < fb.px.length; i += 1) fb.px[i] = 0x8410;
  const before = fb.px.slice();
  const alphaOnly = applyRgbaOverlay565(fb, (rgba) => {
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
  });
  assert.deepEqual(alphaOnly, { changed: false }, 'alpha-only overlay unchanged');
  assert.equal(mutations, 0, 'alpha-only overlay does not fire onMutate');
  assertBufferEqual(fb.px, before, 'alpha-only overlay leaves words intact');
  const modified = applyRgbaOverlay565(fb, (rgba, w, h) => {
    rgba[0] = 255; rgba[1] = 0; rgba[2] = 0; rgba[3] = 128; // first pixel -> red (alpha ignored by repack)
    const last = ((h - 1) * w + (w - 1)) * 4;
    rgba[last] = 0; rgba[last + 1] = 0; rgba[last + 2] = 255; rgba[last + 3] = 255;
  });
  assert.deepEqual(modified, { changed: true }, 'modified overlay reports changed');
  assert.equal(mutations, 1, 'modified overlay fires onMutate exactly once');
  assert.equal(fb.px[0], pack565v4(255, 0, 0), 'first pixel repacked to red');
  assert.equal(fb.px[6 * 8 - 1], pack565v4(0, 0, 255), 'last pixel repacked to blue');
  assert.equal(fb.px[1], before[1], 'untouched middle pixel identical');
  // Plain {w,h,px} targets work too (dirty is a no-op there).
  const plain = plainFb(0x0000, 4, 4);
  const plainResult = applyRgbaOverlay565(plain, (rgba) => { rgba[0] = 255; });
  assert.equal(plainResult.changed, true, 'plain target repacks');
  assert.equal(plain.px[0], pack565v4(255, 0, 0), 'plain target word');
});

/* ============================ 11. ending QuickSave confirmation ============================ */

test('ending QuickSave: centred 320x120 black box + white border on sentinel, dirty fired', () => {
  let dirty = 0;
  const fb = new Rop4Fb565(W, H, { onMutate: () => { dirty += 1; } });
  fb.px.fill(0x001f);
  const ending = { id: 39, copy: { title: '검은방 이야기', dsc: '지금까지 모은 키워드' } };
  const rec = paintRop4EndingQuicksave565(fb, ending, { font: null });
  assert.deepEqual(rec, { x: 40, y: 60, w: 320, h: 120 }, 'centred 320x120 box on 400x240');
  assert.ok(dirty >= 1, 'markDirty fired');
  const at = (x, y) => fb.px[y * W + x];
  assert.equal(at(0, 0), 0x001f, 'outer pixel untouched');
  for (const [x, y] of [[40, 60], [359, 60], [40, 179], [359, 179]]) {
    assert.equal(at(x, y), 0xffff, `border corner (${x},${y})`);
  }
  assert.equal(at(45, 65), 0x0000, 'interior black');
  assertPainted(fb.px, new Uint16Array(W * H).fill(0x001f), 'ending QuickSave');
});

test('ending QuickSave: font:null paints cleanly with copy populated; font paints title/dsc/prompt bands', () => {
  const ending = { id: 39, copy: { title: '검은방 이야기', dsc: '지금까지 모은 키워드' } };
  const bare = new Rop4Fb565(W, H);
  bare.px.fill(0x001f);
  assert.doesNotThrow(() => paintRop4EndingQuicksave565(bare, ending, { font: null }), 'font:null with populated copy');
  let glyphs = 0;
  for (let y = 61; y < 179; y += 1) for (let x = 41; x < 359; x += 1) if (bare.px[y * W + x] !== 0x0000) glyphs += 1;
  assert.equal(glyphs, 0, 'font:null leaves zero glyph pixels beyond box + border');
  const withText = new Rop4Fb565(W, H);
  withText.px.fill(0x001f);
  const rec = paintRop4EndingQuicksave565(withText, ending, { font });
  assert.ok(countDiffFrom(withText.px, bare.px) > 0, 'glyph pixels painted beyond the bare box');
  const bandDiffs = (y0, y1) => {
    let n = 0;
    for (let y = y0; y < y1; y += 1) for (let x = rec.x + 1; x < rec.x + rec.w - 1; x += 1) {
      if (withText.px[y * W + x] !== bare.px[y * W + x]) n += 1;
    }
    return n;
  };
  assert.ok(bandDiffs(rec.y + 12, rec.y + 24) > 0, 'title band painted');
  assert.ok(bandDiffs(rec.y + 34, rec.y + 46) > 0, 'dsc band painted');
  assert.ok(bandDiffs(rec.y + 86, rec.y + 98) > 0, 'prompt band painted');
});

test('ending QuickSave: null copy falls back to ENDING <id> title; small framebuffer clamps', () => {
  const bare = new Rop4Fb565(W, H);
  bare.px.fill(0x001f);
  paintRop4EndingQuicksave565(bare, { id: 39, copy: null }, { font: null });
  const fallback = new Rop4Fb565(W, H);
  fallback.px.fill(0x001f);
  assert.doesNotThrow(() => paintRop4EndingQuicksave565(fallback, { id: 39, copy: null }, { font }), 'null copy with font');
  assert.ok(countDiffFrom(fallback.px, bare.px) > 0, 'fallback title (+ prompt) painted beyond bare box');
  const small = new Rop4Fb565(200, 100);
  assert.deepEqual(
    paintRop4EndingQuicksave565(small, { id: 39, copy: null }, { font: null }),
    { x: 0, y: 0, w: 200, h: 100 }, 'clamped box on 200x100',
  );
});
