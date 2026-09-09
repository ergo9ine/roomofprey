/** Pack-2 (검은방 2) native-parity pins — the DM_* DRAWING PRIMITIVES.
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32. Golden
 *  vectors: tests/fixtures/rop2-parity-primitives/native-vectors.json,
 *  produced by tools/rop-audit/rop2-primitives-cpu.py — unicorn running the
 *  guest's own DM_Initialize (565 arm, blend tables) and then each routine on
 *  a 240x400 RGB565 framebuffer seeded with a xorshift32 stream: DM_FillRectRGB,
 *  DM_FillRectAlphaRGB, DM_FillRectBlendingRGB, DM_FillRectBlendingAlphaRGB,
 *  DM_DrawRectRGB, DM_DrawRectAlphaRGB, DM_DrawRectBlendingAlphaRGB,
 *  DM_FillRoundRectRGB, DM_DrawLineRGB (edge/negative/odd/clipped args), the
 *  MenuFrame helpers built on them (drawPopupFrame_XYWH styles 0/1/2,
 *  drawRoundLineRect, drawSelRectColor, drawMenuSelRect, drawEdgeDrawBox,
 *  drawItemDscBox, drawSideGraBox, drawScrollBar, drawArrow),
 *  QuickMenu_drawSelRoundRect, EventMgr_drawDscBox / drawNameBox, plus
 *  DM_ProcPixelBlending on single words and MC_grpGetPixelFromRGB (the pen
 *  every fill and HF glyph stores). src/render/rop2/prim565.js must reproduce
 *  every resulting framebuffer byte for byte (sha256 over the 565 words).
 *
 *  What this file pins as FIXED:
 *   1. every pack-2 fill colour is the packed 565 word, expanded like every
 *      pack-2 raster (bit replication) — '#1e2217' is 0x1902 → '#182010';
 *      no 8-bit colour reaches the canvas un-quantised (glyph pens included);
 *   2. DM_FillRectAlphaRGB is the 565 integer lerp (a = pct*255/100, no
 *      clamp), not canvas source-over — pct 100 is NOT opaque (it
 *      re-quantises: '#444738' paints '#424531');
 *   3. DM_FillRoundRectRGB is the integer arc test + three bands (the arc
 *      pixels ride DM_ProcPixelBlending even at pct 100, losing the low green
 *      bit), never an anti-aliased canvas roundRect;
 *   4. DM_DrawRectRGB / DM_DrawLineRGB are the kernel Bresenham walkers;
 *   5. the MenuFrame composites keep their own band colours and corner rules
 *      (edge boxes / round-line rects never touch their four corners; the
 *      DSC sheet rows sit at y..y+2 with the body from y+3; the popup frame's
 *      style-1 table is 898989/575757/292929 for every caller);
 *   6. the painters (menu / title / select / secondary / collection /
 *      minigame / gameover / credits / quickmenu / boot HUD + dialogue)
 *      reach these primitives — a painted op equals the native vector.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as P from '../src/render/rop2/prim565.js';
import { paintRoP2Menu, paintRoP2MenuSelRect } from '../src/render/rop2/menu.js';
import { paintRoP2TitlePlan, paintRoP2PopupFrameStyle1, paintRoP2RoundLineRect, ROP2_ROUND_LINE_RECT } from '../src/render/rop2/title.js';
import { paintRoP2SelectPlan, ROP2_SELECT } from '../src/render/rop2/select.js';
import { paintRoP2Minigame } from '../src/render/rop2/minigame.js';
import { ROP2_TEXTBOX_SHEET, rop2GlyphInk, ROPE2_COLOR, layoutRoP2Text, drawRoP2Page, rope2TextWidth, rop2HfGetWidth } from '../src/render/rop2/text.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../src/render/rop2/collection.js';
import { paintRoP2PTone, rop2Change255Alpha } from '../src/render/rop2/effects.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va);
const W = 240; const H = 400;

/* ------------------------------------------------------------ harness */

const seedCache = new Map();
/** The generator's framebuffer seed: xorshift32 (13/17/5), word = state >>> 16. */
function seedWords(seed) {
  if (!seedCache.has(seed)) {
    let s = (seed >>> 0) || 1;
    const out = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i += 1) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      out[i] = s >>> 16;
    }
    seedCache.set(seed, out);
  }
  return seedCache.get(seed).slice();
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

/** UM_Rand replay: the harness recorded every native UM_Rand(lo, hi) call as
 *  [lo, hi, value]; the port must ask for the same inclusive ranges, in the
 *  same order, and gets the recorded values back. */
let currentCase = null;
function replayRand() {
  const log = currentCase?.rand ?? [];
  let k = 0;
  return (lo, hi) => {
    assert.ok(k < log.length, `UM_Rand call #${k} beyond the native log`);
    const [elo, ehi, v] = log[k];
    assert.deepEqual([lo, hi], [elo, ehi], `UM_Rand call #${k} range`);
    k += 1;
    return v;
  };
}

const FN = {
  DM_ProdLcdMosaic: (fb, x, y, w, h, block) => P.dmProdLcdMosaic(fb, x, y, w, h, block, replayRand()),
  DM_FillRectRGB: P.dmFillRectRGB,
  DM_FillRectAlphaRGB: P.dmFillRectAlphaRGB,
  DM_FillRectBlendingRGB: P.dmFillRectBlendingRGB,
  DM_FillRectBlendingAlphaRGB: P.dmFillRectBlendingAlphaRGB,
  DM_DrawRectRGB: P.dmDrawRectRGB,
  DM_DrawRectAlphaRGB: P.dmDrawRectAlphaRGB,
  DM_DrawRectBlendingAlphaRGB: P.dmDrawRectBlendingAlphaRGB,
  DM_FillRoundRectRGB: P.dmFillRoundRectRGB,
  DM_DrawLineRGB: P.dmDrawLineRGB,
  MenuFrame_drawPopupFrame_XYWH: P.rop2MenuFramePopupXYWH,
  MenuFrame_drawRoundLineRect: P.rop2MenuFrameRoundLineRect,
  MenuFrame_drawSelRectColor: P.rop2MenuFrameSelRectColor,
  MenuFrame_drawMenuSelRect: P.rop2MenuFrameMenuSelRect,
  MenuFrame_drawEdgeDrawBox: P.rop2MenuFrameEdgeDrawBox,
  MenuFrame_drawItemDscBox: P.rop2MenuFrameItemDscBox,
  MenuFrame_drawSideGraBox: P.rop2MenuFrameSideGraBox,
  MenuFrame_drawScrollBar: P.rop2MenuFrameScrollBar,
  MenuFrame_drawArrow: P.rop2MenuFrameArrow,
  QuickMenu_drawSelRoundRect: P.rop2QuickMenuSelRoundRect,
  EventMgr_drawDscBox: P.rop2EventMgrDscBox,
  EventMgr_drawNameBox: (fb, x, y, _nameId, side, fade) => P.rop2EventMgrNameBox(fb, x, y, side, fade),
};

/** A strict 240x400 raster canvas double: opaque source-over fills only
 *  (a translucent canvas fill in the exact path is a bug and throws),
 *  getImageData/putImageData over the backing bytes, pure translations. */
class RasterCtx {
  constructor(words, { w = W, h = H } = {}) {
    this.canvas = { width: w, height: h };
    this.data = new Uint8ClampedArray(w * h * 4);
    if (words) {
      for (let i = 0; i < w * h; i += 1) {
        const [r, g, b] = P.rop2Expand565(words[i]);
        this.data.set([r, g, b, 255], i * 4);
      }
    }
    this.fillStyle = '#000000'; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over';
    this.tx = 0; this.ty = 0; this.stack = []; this.fills = []; this.puts = [];
  }
  save() { this.stack.push([this.fillStyle, this.globalAlpha, this.globalCompositeOperation, this.tx, this.ty]); }
  restore() { const s = this.stack.pop(); if (s) [this.fillStyle, this.globalAlpha, this.globalCompositeOperation, this.tx, this.ty] = s; }
  translate(x, y) { this.tx += x; this.ty += y; }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: this.tx, f: this.ty }; }
  fillRect(x, y, w, h) {
    if (this.globalAlpha !== 1 || this.globalCompositeOperation !== 'source-over') throw new Error(`raster double: translucent/composited fill (${this.globalAlpha}, ${this.globalCompositeOperation})`);
    const m = /^#([0-9a-f]{6})$/i.exec(this.fillStyle);
    if (!m) throw new Error(`raster double: fillStyle ${this.fillStyle}`);
    const v = parseInt(m[1], 16);
    let x0 = x + this.tx; let y0 = y + this.ty; let x1 = x0 + w; let y1 = y0 + h;
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    this.fills.push([x, y, w, h, this.fillStyle]);
    for (let yy = Math.max(0, y0); yy < Math.min(this.canvas.height, y1); yy += 1) {
      for (let xx = Math.max(0, x0); xx < Math.min(this.canvas.width, x1); xx += 1) {
        this.data.set([v >> 16, (v >> 8) & 0xff, v & 0xff, 255], (yy * this.canvas.width + xx) * 4);
      }
    }
  }
  getImageData(x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const si = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        out.set(this.data.subarray(si, si + 4), (yy * w + xx) * 4);
      }
    }
    return { width: w, height: h, data: out };
  }
  putImageData(img, x, y) {
    this.puts.push([x, y, img.width, img.height]);
    for (let yy = 0; yy < img.height; yy += 1) {
      for (let xx = 0; xx < img.width; xx += 1) {
        const di = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        this.data.set(img.data.subarray((yy * img.width + xx) * 4, (yy * img.width + xx) * 4 + 4), di);
      }
    }
  }
  drawImage() {}
  beginPath() {}
  /** The framebuffer as 565 words (exact inverse of the replication). */
  words() {
    const n = this.canvas.width * this.canvas.height;
    const out = new Uint16Array(n);
    for (let i = 0; i < n; i += 1) {
      const d = this.data;
      out[i] = ((d[i * 4] >> 3) << 11) | ((d[i * 4 + 1] >> 2) << 5) | (d[i * 4 + 2] >> 3);
    }
    return out;
  }
}

const casesOf = (fn) => V.cases.filter((c) => c.fn === fn);
const findCase = (fn, args) => {
  const c = V.cases.find((k) => k.fn === fn && JSON.stringify(k.args) === JSON.stringify(args));
  assert.ok(c, `fixture carries ${fn}(${args.join(', ')})`);
  return c;
};

/* ------------------------------------------------------------ guest words */

test('guest words: the fixture is this ELF; DM_Initialize selects the 565 arm; the primitive leaves are the pinned bytes', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'), 'vectors were generated from this guest');
  assert.equal(V.framebuffer.format, 'rgb565le');
  // DM_Initialize: strb #1 -> [_lcdG+0x86] (the 565 arm flag every leaf tests)
  assert.equal(u32(0x37f98), 0xe3a03001, 'mov r3,#1');
  assert.equal(u32(0x37fa4), 0xe5ce3086, 'strb r3,[lr,#0x86]');
  // MC_grpGetPixelFromRGB depth-16 arm: (R>>3)<<11 | (G>>2)<<5 | B>>3
  assert.deepEqual([u32(0x77eb8), u32(0x77ebc), u32(0x77ec0), u32(0x77ec4), u32(0x77ec8)],
    [0xe1a04144, 0xe1a051c5, 0xe1a061c6, 0xe1854284, 0xe1840586]);
  // DM_FillRectAlphaRGB: pct byte, 0 returns, a = pct*0xff*0x51eb851f>>37 & 0xff
  assert.equal(u32(0x33d1c), 0xe5dd704c, 'ldrb r7,[sp,#0x4c] (percent BYTE)');
  assert.equal(u32(0x33d68), 0xe00c0c97, 'mul ip,r7,ip (pct*0xff)');
  assert.equal(u32(0x33f74), 0x51eb851f, '/100 magic');
  assert.equal(u32(0x33e00), 0xe20cc0ff, 'and ip,ip,#0xff (no clamp)');
  // 565 arm: R (inv*R8 + a*S) & 0xf800, G >>5 & 0x7e0, B <<16 >>27
  assert.deepEqual([u32(0x33f1c), u32(0x33f2c), u32(0x33f38), u32(0x33f48)], [0xe2011b3e, 0xe021a19c, 0xe2066e7e, 0xe1815da5]);
  // DM_FillRoundRectRGB: arc pixels via memcpy (pct 0xff) or DM_ProcPixelBlending(mode 0)
  assert.equal(u32(0x37210), 0xe35300ff, 'cmp pct,#0xff');
  assert.equal(u32(0x3720c), 0xe3a02000, 'mode 0 into DM_ProcPixelBlending');
  assert.equal(u32(0x37240) >>> 24, 0xeb, 'bl DM_ProcPixelBlending');
  assert.equal(u32(0x371b8), 0xe1530009, 'cmp dx*dx+dy*dy, r*r (strict <)');
  // DM_ProcPixelBlending 565 arm: opaque iff alpha == 0xff; a6 = (alpha & 0xf8) >> 2
  assert.equal(u32(0x3334c), 0xe35500ff);
  assert.deepEqual([u32(0x33360), u32(0x33368)], [0xe20500f8, 0xe1a00120]);
  // DM_FillRectBlendingAlphaRGB: opaque iff alpha>>3 > 30
  assert.equal(u32(0x34304), 0xe359001e);
  // DM_DrawRectRGB -> MC_grpDrawRect(x, y, w-1, h-1)
  assert.deepEqual([u32(0x36a44), u32(0x36a60)], [0xe2455001, 0xe2473001]);
  // MenuFrame_drawPopupFrame_XYWH style-1 literals + style-2 edge
  assert.deepEqual([u32(0x62774), u32(0x62778), u32(0x6277c), u32(0x62780)], [0x383838, 0x898989, 0x575757, 0x292929]);
  // drawMenuSelRect palette + PERCENT 100
  assert.deepEqual([u32(0x62eac), u32(0x62eb0), u32(0x62eb4), u32(0x62eb8)], [0x444738, 0xe1bd76, 0x1e2217, 0x505342]);
  assert.equal(u32(0x62e94), 0xe3a0c064);
  // drawItemDscBox / EventMgr_drawDscBox: the same five literals
  assert.deepEqual([0x62a38, 0x62a3c, 0x62a40, 0x62a44, 0x62a48].map(u32), [0x4b4d4b, 0x898989, 0x575757, 0x292929, 0x080808]);
  assert.deepEqual([0x39d94, 0x39d98, 0x39d9c, 0x39da0, 0x39da4].map(u32), [0x4b4d4b, 0x898989, 0x575757, 0x292929, 0x080808]);
  // QuickMenu_drawSelRoundRect colours
  assert.deepEqual([u32(0x6ee70), u32(0x6ee74)], [0x151611, 0x9a9d8d]);
  // HF_SetColor packs the pen through MC_grpGetPixelFromRGB; HF_DrawPixel memcpys it
  assert.equal(u32(0x52c88), 0xeb009476, 'bl MC_grpGetPixelFromRGB');
});

/* ------------------------------------------------------------ vectors */

test('every native framebuffer vector replays byte-exact through prim565 (array framebuffer)', () => {
  assert.ok(V.cases.length >= 900, `${V.cases.length} vectors`);
  const byFn = new Map();
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `a prim565 twin for ${c.fn}`);
    const words = seedWords(c.seed);
    currentCase = c;
    f(P.rop2ArrayFb565(W, H, words), ...c.args);
    const got = sha(words);
    if (got !== c.sha256) {
      const seed = seedWords(c.seed);
      let changed = 0;
      for (let i = 0; i < W * H; i += 1) if (seed[i] !== words[i]) changed += 1;
      assert.fail(`${c.fn}(${c.args.join(', ')}) seed ${c.seed}: native changed ${c.changed} words (box ${c.box}), prim565 changed ${changed}`);
    }
    byFn.set(c.fn, (byFn.get(c.fn) ?? 0) + 1);
  }
  for (const fn of Object.keys(FN)) assert.ok(byFn.get(fn) > 0, `${fn} has vectors`);
  // the vectors actually exercise pixels (not a no-op fixture)
  assert.ok(V.cases.filter((c) => c.changed > 0).length > 750);
});

test('DM_ProcPixelBlending: 3000 single-word native results (18 modes, alpha 0..255 incl. 247/248/254/255)', () => {
  assert.equal(V.procPixelBlending.length, 3000);
  for (const [src, dst, mode, alpha, out] of V.procPixelBlending) {
    assert.equal(P.rop2ProcPixelBlending(src, dst, mode, alpha), out, `src ${src} dst ${dst} mode ${mode} alpha ${alpha}`);
  }
});

test('MC_grpGetPixelFromRGB: every pack-2 fill / pen colour packs to the native word; the canvas colour is its replication', () => {
  assert.ok(V.pack565.length > 200);
  for (const [rgb, word] of V.pack565) {
    assert.equal(P.rop2Pack565(rgb), word, `0x${rgb.toString(16)}`);
    const [r, g, b] = P.rop2Expand565(word);
    assert.equal(P.rop2Quantize888(rgb), (r << 16) | (g << 8) | b);
    assert.equal(P.rop2Pack565(P.rop2Quantize888(rgb)), word, 'the expansion round-trips to the same word');
  }
  assert.equal(P.rop2Pack565(0x1e2217), 0x1902);
  assert.equal(P.rop2Css565('#1e2217'), '#182010');
  assert.equal(P.rop2Css565('#ffffff'), '#ffffff');
  assert.equal(P.rop2Css565('#000000'), '#000000');
  assert.equal(P.rop2Css565('#e1bd76'), '#e7be73', '0xe1bd76 -> 0xe5ee -> (28,47,14) replicated');
  assert.equal(P.rop2Css565('rgb(14,17,12)'), '#081008', 'the HUD band colour 0x0e110c');
});

/* ------------------------------------------------------------ canvas path */

test('the canvas target (getImageData/putImageData, pure translation) paints the same words as the array framebuffer', () => {
  const sample = V.cases.filter((_, i) => i % 7 === 0);
  for (const c of sample) {
    const words = seedWords(c.seed);
    const ctx = new RasterCtx(words);
    currentCase = c;
    FN[c.fn](ctx, ...c.args);
    assert.equal(sha(ctx.words()), c.sha256, `${c.fn}(${c.args.join(', ')}) through a canvas`);
  }
  // a translated context: logical coords + (tx, ty) clip in DEVICE space
  const c = V.cases.find((k) => k.fn === 'DM_FillRoundRectRGB' && k.args[0] === -3 && k.args[1] === -3);
  assert.ok(c, 'a clipped round-rect vector');
  const ctx = new RasterCtx(seedWords(c.seed));
  ctx.translate(5, 7);
  P.dmFillRoundRectRGB(ctx, c.args[0] - 5, c.args[1] - 7, ...c.args.slice(2));
  assert.equal(sha(ctx.words()), c.sha256, 'translation folds into the device clip');
});

test('pct 100 is not opaque, pct 0 draws nothing, pct > 100 wraps (DM_FillRectAlphaRGB), and the round rect never anti-aliases', () => {
  const ctx = new RasterCtx(new Uint16Array(W * H));
  P.dmFillRectAlphaRGB(ctx, 0, 0, 1, 1, 100, 0x444738);
  P.dmFillRectRGB(ctx, 1, 0, 1, 1, 0x444738);
  P.dmFillRectAlphaRGB(ctx, 2, 0, 1, 1, 0, 0xffffff);
  const w = ctx.words();
  assert.equal(P.rop2Expand565(w[0]).map((v) => v.toString(16).padStart(2, '0')).join(''), '424531', 'pct 100 = (255*S)>>11 per channel');
  assert.equal(w[1], P.rop2Pack565(0x444738), 'the opaque fill is the packed word');
  assert.equal(w[2], 0, 'pct 0 returns before touching the LCD (@0x33d28)');
  assert.equal(P.rop2PctToAlpha(0xff), 138, '0xff percent wraps to alpha 138');
  // round rect: every pixel is either untouched or one of the exact outputs
  const rr = new RasterCtx(new Uint16Array(W * H));
  P.dmFillRoundRectRGB(rr, 10, 10, 20, 12, 4, 100, 0xffffff);
  const vals = new Set(rr.words());
  assert.deepEqual([...vals].sort((a, b) => a - b), [0, 0xffdf, 0xffff], 'bands 0xffff, arcs 0xffdf (ProcPixelBlending drops the low green bit), nothing in between');
});

test('without pixel access the primitives paint the SAME native coverage as canvas fills (percent opacity, quantised colour)', () => {
  const log = [];
  const ctx = {
    globalAlpha: 1, fillStyle: '#000000', canvas: { width: W, height: H },
    fillRect(x, y, w, h) { log.push([x, y, w, h, this.fillStyle, this.globalAlpha]); },
  };
  assert.equal(P.dmFillRectAlphaRGB(ctx, 0, 391, 240, 9, 0x50, 0x0e110c), 'fallback');
  assert.deepEqual(log.pop(), [0, 391, 240, 9, P.rop2Css565(0x0e110c), 0.8]);
  P.rop2MenuFrameEdgeDrawBox(ctx, 10, 10, 20, 8, 0, 0x64, 0x383838, 0);
  assert.deepEqual(log.slice(-5).map((c) => c.slice(0, 4)), [[10, 11, 1, 6], [11, 10, 18, 1], [11, 17, 18, 1], [29, 11, 1, 6], [11, 11, 18, 6]], 'edge box corners are never covered');
  log.length = 0;
  P.dmFillRoundRectRGB(ctx, 0, 0, 12, 12, 4, 0xff, 0xffffff);
  const covered = new Set(log.map((c) => `${c[0]},${c[1]},${c[2]},${c[3]}`));
  assert.ok(!covered.has('0,0,1,1') && covered.has('1,0,1,1') && covered.has('0,1,1,1'), 'r4: only the corner pixel stays uncovered');
  assert.equal(ctx.globalAlpha, 1, 'no alpha leaks out of a primitive');
});

/* ------------------------------------------------------------ painters */

test('menu painter: dsc-box / popup-frame / sel pill / edge box / scrollbar ops land on the native vectors', () => {
  const paint = (c, draws) => {
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Menu(ctx, { tab: 0, tabKey: 'item', draws }, { banks: {}, sprites: {}, spriteImages: {} });
    return sha(ctx.words());
  };
  for (const y of [346, 300]) {
    const c = findCase('MenuFrame_drawItemDscBox', [y]);
    assert.equal(paint(c, [{ kind: 'dsc-box', y }]), c.sha256, `dsc-box ${y}: rows y..y+2, body from y+3 (the old port was one pixel low)`);
  }
  for (const [style, mode] of [[1, 1], [2, 2]]) {
    const c = findCase('MenuFrame_drawPopupFrame_XYWH', [0, 137, 240, 196, style, 0x3c]);
    assert.equal(paint(c, [{ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 196, mode, alphaPct: 0x3c, lines: ['#575757', '#292929', '#292929'], bottom: ['#292929', '#292929', '#898989'] }]), c.sha256,
      `popup style ${style}: the routine's own band table regardless of op decoration`);
  }
  for (const c of casesOf('MenuFrame_drawMenuSelRect').filter((k) => [0, 9, 0x11, 0x12, 0x14, 0x24].includes(k.args[4]))) {
    const [x, y, w, h, align, sel] = c.args;
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2MenuSelRect(ctx, { x, y, w, h, anchor: align, selected: sel === 1 });
    assert.equal(sha(ctx.words()), c.sha256, `menu sel pill anchor 0x${align.toString(16)}`);
  }
  for (const c of casesOf('MenuFrame_drawEdgeDrawBox').filter((k) => k.args[0] === 120)) {
    const [x, y, w, h, align, pct] = c.args;
    assert.equal(paint(c, [{ kind: 'edge-box', x, y, w, h, anchor: align, alphaPct: pct, edge: '#4b4d4b', fill: '#151611' }]), c.sha256, `edge box anchor 0x${align.toString(16)}`);
  }
  for (const c of casesOf('MenuFrame_drawScrollBar').filter((k) => k.args[3] <= k.args[2] && k.args[3] >= 1)) {
    const [x, y, total, cur, len] = c.args;
    assert.equal(paint(c, [{ kind: 'scrollbar', x, y, len, total, cur }]), c.sha256, `scrollbar ${total}/${cur}`);
  }
});

test('title / select / minigame painters and the shared frame helpers reach the native primitives', () => {
  const pop = findCase('MenuFrame_drawPopupFrame_XYWH', [0, 177, 240, 40, 1, 0x50]);
  let ctx = new RasterCtx(seedWords(pop.seed));
  paintRoP2PopupFrameStyle1(ctx, { x: 0, y: 177, w: 240, h: 40, alphaPct: 0x50 });
  assert.equal(sha(ctx.words()), pop.sha256, 'paintRoP2PopupFrameStyle1 = drawPopupFrame_XYWH style 1');

  const rl = findCase('MenuFrame_drawRoundLineRect', [55, 150, 130, 50, 0x374430, 0x7d846a, 0x32]);
  assert.deepEqual([ROP2_ROUND_LINE_RECT.edge, ROP2_ROUND_LINE_RECT.fill, ROP2_ROUND_LINE_RECT.alphaPct], ['#374430', '#7d846a', 0x32]);
  ctx = new RasterCtx(seedWords(rl.seed));
  paintRoP2RoundLineRect(ctx, { x: 55, y: 150, w: 130, h: 50 });
  assert.equal(sha(ctx.words()), rl.sha256, 'round-frame corners stay untouched');

  const dsc = findCase('MenuFrame_drawItemDscBox', [0x154]);
  ctx = new RasterCtx(seedWords(dsc.seed));
  paintRoP2TitlePlan(ctx, { kind: 'probe', draws: [{ kind: 'dsc-box', x: 0, y: 0x154, w: 240, h: 400 - 0x154 }] }, {});
  assert.equal(sha(ctx.words()), dsc.sha256, 'title dsc-box = drawItemDscBox(H-0x3b)');

  for (const pct of [100, 0x50, 0x3c, 20]) {
    const c = findCase('MenuFrame_drawSelRectColor', [39, 250, 161, 16, 9, 0x6d7867, 0xdeead3, pct]);
    assert.deepEqual([ROP2_SELECT.rowColors.selectedBody, ROP2_SELECT.rowColors.selectedEdges], ['#6d7867', '#deead3']);
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2SelectPlan(ctx, { kind: 'probe', draws: [{ kind: 'select-frame', x: 39, y: 250, w: 161, h: 16, alphaPct: pct }] }, { banks: { STIMER: [{ width: 77, height: 9 }] } });
    assert.equal(sha(ctx.words()), c.sha256, `select frame at ${pct}%`);
  }

  for (const c of casesOf('DM_FillRoundRectRGB').filter((k) => k.args[5] === 0x50 && k.args[4] > 0).slice(0, 4)) {
    const [x, y, w, h, r, pct, rgb] = c.args;
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Minigame(ctx, { draws: [{ op: 'roundRect', x, y, w, h, r, rgb: `#${rgb.toString(16).padStart(6, '0')}`, alphaPct: pct, ox: 0, oy: 0 }] }, {});
    assert.equal(sha(ctx.words()), c.sha256, `minigame roundRect r${r}`);
  }
  for (const c of casesOf('DM_DrawRectRGB').slice(0, 6)) {
    const [x, y, w, h, rgb] = c.args;
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Minigame(ctx, { draws: [{ op: 'strokeRect', x, y, w, h, color: rgb, ox: 0, oy: 0 }] }, {});
    assert.equal(sha(ctx.words()), c.sha256, `minigame strokeRect (${c.args.slice(0, 4).join(',')})`);
  }
});

test('dialogue DSC sheet: EventMgr_drawDscBox pct = (60 - min(20*[+0xbe], 60)) & 0xff over the native sheet; the name tag rows', () => {
  for (const dsc of [0, 1, 2, 3]) {
    const fade = 20 * dsc;
    const c = findCase('EventMgr_drawDscBox', [326, fade]);
    assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(dsc), (0x3c - Math.min(fade, 0x3c)) & 0xff);
    const ctx = new RasterCtx(seedWords(c.seed));
    P.rop2DscBox(ctx, 326, ROP2_TEXTBOX_SHEET.alphaPct(dsc));
    assert.equal(sha(ctx.words()), c.sha256, `sheet at +0xbe = ${dsc}`);
  }
  for (const side of [0, 1]) {
    const c = findCase('EventMgr_drawNameBox', [0, 310, 7, side, 20]);
    const ctx = new RasterCtx(seedWords(c.seed));
    const tag = P.rop2EventMgrNameBox(ctx, 0, 310, side, 20);
    assert.equal(sha(ctx.words()), c.sha256, `name tag side ${side}`);
    assert.deepEqual([tag.x, tag.y, tag.pct], [side ? 0 : W - 57, 294, 60]);
  }
});

test('HF glyph pens are the 565 words: every CTT colour and the name-tag tints paint their packed colour', () => {
  for (const [ch, css] of Object.entries(ROPE2_COLOR)) {
    const rgb = parseInt(css.slice(1), 16);
    const word = V.pack565.find(([c]) => c === rgb)?.[1];
    assert.ok(Number.isInteger(word), `native pack for CTT '${ch}'`);
    const [r, g, b] = P.rop2Expand565(word);
    assert.equal(rop2GlyphInk(css), `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`, `CTT '${ch}' ${css}`);
  }
  assert.equal(rop2GlyphInk('#c69f59'), '#c69e5a', 'the current-player name tint (@0x3b840)');
  assert.equal(rop2GlyphInk('#ffffff'), '#ffffff');
});

test('ptone: mode 0 = DM_FillRectAlphaRGB(level); modes 1..17 blend at Change255Alpha(level); s8(target) > 100 takes the OPAQUE DM_FillRectBlendingRGB branch', () => {
  const seed = 0x1234567;
  const run = (ptone) => { const ctx = new RasterCtx(seedWords(seed)); const audit = paintRoP2PTone(ctx, ptone, W, H); return [sha(ctx.words()), audit]; };
  const ref = (fn) => { const words = seedWords(seed); fn(P.rop2ArrayFb565(W, H, words)); return sha(words); };
  const color = 0x5a3c8f;
  assert.equal(run({ mode: 0, level: 40, color, target: 0 })[0], ref((fb) => P.dmFillRectAlphaRGB(fb, 0, 0, W, H, 40, color)), 'mode 0');
  for (const mode of [1, 5, 11, 17]) {
    const [alpha, a1] = run({ mode, level: 40, color, target: 60 });
    assert.equal(alpha, ref((fb) => P.dmFillRectBlendingAlphaRGB(fb, 0, 0, W, H, mode, rop2Change255Alpha(40), color)), `mode ${mode} alpha`);
    assert.ok(!a1.opaque);
    for (const target of [101, 0x7f]) {
      const [opaque, a2] = run({ mode, level: 40, color, target });
      assert.equal(opaque, ref((fb) => P.dmFillRectBlendingRGB(fb, 0, 0, W, H, mode, color)), `mode ${mode} target ${target} opaque`);
      assert.ok(a2.opaque);
      assert.notEqual(opaque, alpha, 'the >100 branch ignores the level');
    }
    // target is a signed byte: 0xff = -1 stays on the alpha branch
    assert.equal(run({ mode, level: 40, color, target: 0xff })[0], alpha, `mode ${mode} target 0xff (s8 -1)`);
    assert.equal(run({ mode, level: 40, color, target: 100 })[0], alpha, `mode ${mode} target 100 is not > 100`);
  }
});

test('keyword hub: the description box is drawItemDscBox(H - 0x36) = 346 (KeywordMenu_drawBg @0x5a100), byte-exact', () => {
  const c = findCase('MenuFrame_drawItemDscBox', [346]);
  const content = { textBanks: {}, keywordById: new Map(), keywordsByCat: [[], [], [], []] };
  for (const gridFocus of [false, true]) {
    const plan = describeRoP2CollectionDraw({ view: 'keyword', heading: 'H', openTotal: 0, cat: 0, sel: 0, gridFocus, content, kwSwitch: () => 0, mapIndex: 0 });
    const boxes = plan.draws.filter((d) => d.kind === 'dsc-box');
    assert.deepEqual(boxes, [{ kind: 'dsc-box', y: 346 }], `gridFocus ${gridFocus}`);
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2CollectionPlan(ctx, { ...plan, draws: boxes });
    assert.equal(sha(ctx.words()), c.sha256, `gridFocus ${gridFocus}: the painted box is the native one`);
  }
});

test('collection text goes through the HF bitmap font (no canvas fillText): mode-1 runs centre on x - HF_GetWidth/2, glyph ink is the 565 word', () => {
  const glyphs = [];
  const font = { drawGlyph(_ctx, ch, x, y, ink) { glyphs.push({ ch, x, y, ink }); } };
  const assets = { font: { font, layout: layoutRoP2Text, drawPage: drawRoP2Page } };
  const plan = {
    kind: 'rop2-collection',
    draws: [
      { kind: 'text', text: 'AB', x: 120, y: 145, color: '#fdff9a', mode: 'center', anchor: 1 },
      { kind: 'text', text: 'L', x: 10, y: 20, color: '#00cea35d' },
      { kind: 'num-title', number: 4, text: 'K', cx: 120, y: 300, color: '#ffffff' },
      { kind: 'ci-field', text: 'F', x: 30, y: 40, color: '#c69f59' },
      { kind: 'char-name', text: 'N', x: 60, y: 50, color: '#ffffff', anchor: 1 },
      { kind: 'desc', text: 'D', x: 26, y: 200, width: 188, color: '#cea35d' },
    ],
  };
  const ctx = new RasterCtx(seedWords(1));
  ctx.fillText = () => { throw new Error('collection text must not use canvas fillText'); };
  paintRoP2CollectionPlan(ctx, plan, assets);
  const at = (ch) => glyphs.filter((g) => g.ch === ch);
  assert.equal(at('A')[0].x, 120 - (rope2TextWidth('AB') >> 1));
  assert.equal(at('A')[0].y, 145);
  assert.equal(at('A')[0].ink, rop2GlyphInk('#fdff9a'));
  assert.equal(at('L')[0].x, 10, 'mode 0 draws at x');
  assert.equal(at('L')[0].ink, rop2GlyphInk('#cea35d'), 'ARGB words drop the alpha byte');
  // KeywordMenu_drawTitle @0x59530/0x59550 calls HF_GetWidth for the '%02d.'
  // prefix and then for the subject separately (each returns 1 + advances),
  // sums the two and centres on cx - sum/2 @0x59568-0x59570.
  assert.equal(at('0')[0].x, 120 - ((rop2HfGetWidth('05.') + rop2HfGetWidth('K')) >> 1),
    'num-title "%02d.%s" centred from the two separate native widths');
  assert.equal(at('F')[0].x, 30);
  assert.equal(at('F')[0].ink, '#c69e5a');
  assert.equal(at('N')[0].x, 60 - (rope2TextWidth('N') >> 1));
  assert.deepEqual([at('D')[0].x, at('D')[0].y, at('D')[0].ink], [26, 200, rop2GlyphInk('#cea35d')], 'desc page line 0');
});
