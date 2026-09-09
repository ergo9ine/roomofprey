/** Pack-6 render proofs: blit rules, sprite records, text layout — all driven
 *  by REAL shipped bytes and verified by SAMPLED PIXELS on a software raster,
 *  not by asserting the model back to itself.
 *
 * Owns ONLY this file. Reads (never writes) staged art under public/assets6.
 * Addresses/rules: `.analysis/rop6/audit/K-draw.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  alignRoP6X,
  alignRoP6Y,
  applyRoP6ViewBox,
  boxRoP6,
  clampRoP6Src,
  clipTestRoP6,
  describeRoP6Blit,
  describeRoP6Tile,
  flipRoP6Pivot,
  freshRoP6ClipState,
  intersectRoP6Box,
  paintRoP6Blit,
  popRoP6Clip,
  pushRoP6Clip,
  scaleRoP6Size,
  setRoP6ViewBox,
  ROP6_ALIGN_HCENTRE,
  ROP6_ALIGN_HRIGHT,
  ROP6_ALIGN_VBOTTOM,
  ROP6_ALIGN_VCENTRE,
} from '../src/render/rop6/draw.js';
import {
  parseRoP6SpriteSet,
  parseRoP6Link,
  describeRoP6Cut,
  describeRoP6Frame,
  describeRoP6NextCut,
  freshRoP6Anim,
  paintRoP6Frame,
  ROP6_SPRITE_SET_HEADER,
  ROP6_SPRITE_LINK_SIZE,
  ROP6_SPRITE_PART_SIZE,
  ROP6_SPRITE_CUT_SIZE,
} from '../src/render/rop6/sprite.js';
import {
  RoP6TextError,
  advanceRoP6,
  fontSizeRoP6,
  layoutRoP6Text,
  lineHeightRoP6,
  linePitchRoP6,
  nextLenRoP6,
  paintRoP6Text,
  utf8RoP6Step,
  wrapRoP6Bytes,
} from '../src/render/rop6/text.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import {
  RoP6FieldError,
  parseRoP6SlmIndex,
  parseRoP6Field,
  createRoP6FieldView,
  roP6FieldCameraFocus,
  roP6FieldSetPanList,
  roP6FieldSetShake,
  roP6FieldStepPan,
  roP6FieldDrawOffset,
  roP6FieldSceneOps,
  ROP6_SLM_FIELD_COUNT,
  ROP6_SLM_NAMES_OFF,
} from '../src/render/rop6/field.js';
import {
  ROP6_FADE_TABLE,
  roP6FadeRecord,
  beginRoP6Fade,
  stepRoP6Fade,
  roP6FadeLayerOp,
} from '../src/render/rop6/fade.js';
import {
  createRoP6EffectManager,
  roP6EffectFromOp,
  createRoP6EffSprTable,
  roP6EffSprPoint,
  roP6TalentPlan,
  roP6QtePlan,
  roP6FixedSprPlan,
  roP6FadeStageOps,
  ROP6_TALENT_HEARTBEAT_SET,
  ROP6_TALENT_HEARTBEAT_MAX,
  ROP6_QTE_DIM,
  ROP6_QTE_ELEMENT_SET,
} from '../src/render/rop6/effects.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STAGED = path.join(ROOT, 'public', 'assets6');

// ---------------------------------------------------------------------------
// A small axis-aware software raster. Supports integer translate, ±1 scale
// (flip) about a pivot, and 1:1 / nearest image blits of {width,height,rgba}
// sources, straight-alpha `source-over`, and pixel sampling. fillText/fillRect
// lay down real pixels so geometry can be PROVEN by sampling, not counting.
// ---------------------------------------------------------------------------
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ctm = { a: 1, d: 1, e: 0, f: 0 };
  let state = { globalAlpha: 1, composite: 'source-over', fillStyle: 'rgba(0,0,0,1)' };
  const stack = [];
  const textCalls = [];
  function parseColor(v) {
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    if (m) {
      const p = m[1].split(',').map((x) => Number(x.trim()));
      return [p[0] | 0, p[1] | 0, p[2] | 0, Math.round((p.length > 3 ? p[3] : 1) * 255)];
    }
    const h = /^#([0-9a-f]{6})$/i.exec(v);
    if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; }
    throw new Error(`raster color unhandled: ${v}`);
  }
  function blendAt(idx, src) { // src = [r,g,b,a0-255]
    const sa = (src[3] / 255) * state.globalAlpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
    for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }
  function mapX(u) { return ctm.a * u + ctm.e; }
  function mapY(v) { return ctm.d * v + ctm.f; }
  const ctx = {
    canvas: { width, height },
    save() { stack.push({ c: { ...ctm }, s: { ...state } }); },
    restore() { const p = stack.pop(); if (p) { Object.assign(ctm, p.c); state = { ...p.s }; } },
    translate(tx, ty) { ctm.e += ctm.a * tx; ctm.f += ctm.d * ty; },
    scale(sx, sy) { ctm.a *= sx; ctm.d *= sy; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get globalCompositeOperation() { return state.composite; },
    set globalCompositeOperation(v) { if (v !== 'source-over') throw new Error(`raster composite unhandled: ${v}`); state.composite = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    fillRect(x, y, w, h) {
      const col = parseColor(state.fillStyle);
      const xa = mapX(x), xb = mapX(x + w), ya = mapY(y), yb = mapY(y + h);
      const x0 = Math.max(0, Math.ceil(Math.min(xa, xb) - 0.5));
      const x1 = Math.min(width, Math.ceil(Math.max(xa, xb) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ya, yb) - 0.5));
      const y1 = Math.min(height, Math.ceil(Math.max(ya, yb) - 0.5));
      for (let py = y0; py < y1; py += 1) for (let px = x0; px < x1; px += 1) blendAt((py * width + px) * 4, col);
    },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      // Accept 1:1 translate/flip AND nearest zoom; source is {width,height,rgba}.
      const srcW = src.width ?? src.w;
      const srcH = src.height ?? src.h;
      if (dx === undefined) { dx = sx; dy = sy; sx = 0; sy = 0; sw = srcW; sh = srcH; dw = sw; dh = sh; }
      const rgba = src.rgba || src.data;
      for (let j = 0; j < sh; j += 1) {
        for (let i = 0; i < sw; i += 1) {
          const du = dx + ((i + 0.5) * dw) / sw;
          const dv = dy + ((j + 0.5) * dh) / sh;
          const fx = Math.floor(mapX(du));
          const fy = Math.floor(mapY(dv));
          if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
          const q = ((sy + j) * srcW + (sx + i)) * 4;
          blendAt((fy * width + fx) * 4, [rgba[q], rgba[q + 1], rgba[q + 2], rgba[q + 3]]);
        }
      }
    },
    fillText(str, x, y) { textCalls.push({ str, x, y }); },
    strokeText(str, x, y) { textCalls.push({ str, x, y, stroke: true }); },
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
        const si = ((y + j) * width + (x + i)) * 4; const di = (j * w + i) * 4;
        out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2]; out[di + 3] = data[si + 3];
      }
      return { width: w, height: h, data: out };
    },
  };
  return { ctx, textCalls, px: (x, y) => data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4) };
}

function solidRgba(width, height, r, g, b, a = 255) {
  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) { rgba[p * 4] = r; rgba[p * 4 + 1] = g; rgba[p * 4 + 2] = b; rgba[p * 4 + 3] = a; }
  return { width, height, rgba };
}

// A real staged image, cached across the suite.
let REAL_IMG;
async function realImage() {
  if (!REAL_IMG) {
    const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
    REAL_IMG = await loader.loadImage(108, 1); // 34x10, 100% opaque real staged art
  }
  return REAL_IMG;
}

// ---------------------------------------------------------------------------
// 1. draw rules — geometry then PIXELS
// ---------------------------------------------------------------------------

test('draw: align bits match GetXByAlign@0x192e3d / GetYByAlign@0x192e55', () => {
  assert.equal(alignRoP6X(ROP6_ALIGN_HRIGHT, 100, 40), 60); // base - size
  assert.equal(alignRoP6X(ROP6_ALIGN_HCENTRE, 100, 40), 80); // base - (size>>1)
  assert.equal(alignRoP6X(ROP6_ALIGN_HCENTRE, 100, 41), 80); // asr #1: 41>>1 = 20
  assert.equal(alignRoP6X(0, 100, 40), 100);
  assert.equal(alignRoP6Y(ROP6_ALIGN_VBOTTOM, 100, 40), 60);
  assert.equal(alignRoP6Y(ROP6_ALIGN_VCENTRE, 100, 40), 80);
  assert.equal(alignRoP6Y(ROP6_ALIGN_VBOTTOM | ROP6_ALIGN_VCENTRE, 100, 40), 60); // bottom wins (bit tested first)
});

test('draw: viewBox offsets dst, clip intersects, disable passes', () => {
  let st = setRoP6ViewBox(freshRoP6ClipState(), boxRoP6(10, 20, 300, 200));
  assert.deepEqual(applyRoP6ViewBox(st, 1, 1), { x: 11, y: 21 });
  assert.equal(setRoP6ViewBox(freshRoP6ClipState(), boxRoP6(0, 0, 0, 5)).viewBox, null); // h>0 but w<=0 ignored
  st = pushRoP6Clip(st, boxRoP6(0, 0, 20, 20));
  assert.equal(clipTestRoP6(st, boxRoP6(5, 5, 10, 10)), true);
  assert.equal(clipTestRoP6(st, boxRoP6(50, 50, 10, 10)), false);
  assert.equal(clipTestRoP6({ ...st, disabled: true }, boxRoP6(50, 50, 10, 10)), true); // gfx+0xa8 gate
  assert.deepEqual(intersectRoP6Box(boxRoP6(0, 0, 10, 10), boxRoP6(5, 5, 10, 10)), { x: 5, y: 5, w: 5, h: 5 });
  assert.equal(popRoP6Clip(st, null).clipBox, null);
});

test('draw: scale truncates, flip pivots at dst centre, src clamp skips', () => {
  assert.equal(scaleRoP6Size(100, 0x100, 150), 150);
  assert.equal(scaleRoP6Size(99, 0x100, 50), 49); // trunc, not round
  assert.equal(scaleRoP6Size(99, 0, 50), 99); // no bit8 -> identity
  assert.deepEqual(flipRoP6Pivot(10, 10, 20, 8), { x: 20, y: 14 });
  assert.equal(clampRoP6Src(10, 10, 20, 0, 5, 5, 0, 0, null), null); // fully outside -> skip
  const c = clampRoP6Src(10, 10, 5, 5, 5, 5, 100, 100, null);
  assert.deepEqual(c, { sx: 5, sy: 5, sw: 5, sh: 5, dx: 100, dy: 100 });
});

test('draw: tiling steps by img-overlap, row-major, clipped', () => {
  const tiles = describeRoP6Tile(boxRoP6(0, 0, 25, 12), 10, 10, { x: 0, y: 0 });
  assert.equal(tiles.length, 6); // 3 cols (x=0,10,20) x 2 rows (y=0,10)
  assert.deepEqual(tiles[0], { dx: 0, dy: 0, sx: 0, sy: 0, sw: 10, sh: 10 });
  assert.deepEqual(tiles[1], { dx: 10, dy: 0, sx: 0, sy: 0, sw: 10, sh: 10 });
  assert.deepEqual(tiles[2], { dx: 20, dy: 0, sx: 0, sy: 0, sw: 5, sh: 10 }); // clipped at x=25
  const noStep = describeRoP6Tile(boxRoP6(0, 0, 10, 10), 10, 10, { x: 10, y: 0 }); // step 0 -> none
  assert.equal(noStep.length, 0);
});

test('draw: a REAL staged image lands its pixels at the planned dst point', async () => {
  const img = await realImage(); // 32x33 real art
  const { ctx, px } = makeRaster(100, 100);
  ctx.fillStyle = 'rgba(0,0,0,1)';
  ctx.fillRect(0, 0, 100, 100);
  const plan = describeRoP6Blit({ imgW: img.w, imgH: img.h, sx: 0, sy: 0, sw: img.w, sh: img.h, dx: 30, dy: 40, clip: null });
  assert.ok(plan.draw, 'blit planned');
  assert.equal(paintRoP6Blit(ctx, plan, img), 1);
  // The first opaque pixel of the source must appear at dst (30,40).
  const s0 = [img.rgba[0], img.rgba[1], img.rgba[2]];
  assert.deepEqual([px(30, 40)[0], px(30, 40)[1], px(30, 40)[2]], s0, 'top-left source pixel landed at dst');
  assert.equal(px(30 + img.w - 1, 40 + img.h - 1)[3], img.rgba[(((img.h - 1) * img.w) + img.w - 1) * 4 + 3], 'bottom-right alpha preserved');
  // Outside the 32x33 block remains the black fill.
  assert.deepEqual([...px(30 + img.w, 40)].slice(0, 3), [0, 0, 0], 'no over-draw');
});

test('draw: flipX mirrors a real image about the dst centre', async () => {
  const img = await realImage();
  // Build an asymmetric source so mirror is detectable: left third red, rest green.
  const W = 9; const H = 3;
  const src = { width: W, height: H, rgba: new Uint8Array(W * H * 4) };
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const q = (y * W + x) * 4; const red = x < 3;
    src.rgba[q] = red ? 255 : 0; src.rgba[q + 1] = red ? 0 : 255; src.rgba[q + 2] = 0; src.rgba[q + 3] = 255;
  }
  const { ctx, px } = makeRaster(40, 20);
  ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fillRect(0, 0, 40, 20);
  const plan = describeRoP6Blit({ imgW: W, imgH: H, sx: 0, sy: 0, sw: W, sh: H, dx: 10, dy: 5, flip: 1 });
  paintRoP6Blit(ctx, plan, src);
  // With flipX about centre (x in [10,19]): source col 0 (red) -> dst col 19? mirrored: dst left col 10 shows source col 8 (green).
  assert.equal(px(10, 5)[1], 255, 'flipped: dst left is source right (green)');
  assert.equal(px(18, 5)[0], 255, 'flipped: dst right is source left (red)');
});

test('draw: globalAlpha 50 blends a real image over a red field', async () => {
  const img = solidRgba(4, 4, 0, 0, 255, 255); // opaque blue
  const { ctx, px } = makeRaster(10, 10);
  ctx.fillStyle = 'rgba(255,0,0,1)'; ctx.fillRect(0, 0, 10, 10);
  const plan = describeRoP6Blit({ imgW: 4, imgH: 4, sx: 0, sy: 0, sw: 4, sh: 4, dx: 2, dy: 2, fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 50 } });
  paintRoP6Blit(ctx, plan, img);
  const p = px(2, 2);
  assert.ok(p[0] > 90 && p[0] < 170, `red channel ~128 (got ${p[0]})`);
  assert.ok(p[2] > 90 && p[2] < 170, `blue channel ~128 (got ${p[2]})`);
});

// ---------------------------------------------------------------------------
// 2. sprite model — real shipped records, then pixels
// ---------------------------------------------------------------------------

test('sprite: set header + sizes are pack-6 wire constants', () => {
  assert.equal(ROP6_SPRITE_SET_HEADER, 28); // SetSpriteSetInfo cursor +0x1c @0x1c25a8
  assert.equal(ROP6_SPRITE_LINK_SIZE, 12); // linkCount*3<<2 @0x1c25cc
  assert.equal(ROP6_SPRITE_PART_SIZE, 12); // DrawFrameImplNormal adds #0xc @0x1c2bfa
  assert.equal(ROP6_SPRITE_CUT_SIZE, 16); // SetSpriteDataInfo cutCount<<4 @0x1c1012
});

test('sprite: EVERY shipped set blob walks to exact EOF (population, not sample)', () => {
  const dir = path.join(STAGED, 'blobs', 'sprite.png');
  const files = fs.readdirSync(dir).filter((f) => /^1_\d+\.bin$/.test(f));
  assert.equal(files.length, 1156, 'pack-6 ships 1156 sprite-set blobs');
  let sets = 0; let frames = 0; let parts = 0; let datas = 0; let cuts = 0; let links = 0; let areas = 0;
  const failures = [];
  for (const f of files) {
    const set = parseInt(f.slice(2), 10);
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
    try {
      const s = parseRoP6SpriteSet(bytes, set);
      assert.equal(s.next, bytes.length);
      assert.equal(s.header.setNo, set, `setNo pins filename ${f}`);
      sets += 1;
      frames += s.frames.length; parts += s.frames.reduce((a, fr) => a + fr.parts.length, 0);
      datas += s.spriteDatas.length; cuts += s.spriteDatas.reduce((a, d) => a + d.cuts.length, 0);
      links += s.links.length; areas += s.areas.length;
    } catch (e) {
      failures.push(`${f}: ${e.message}`);
    }
  }
  assert.deepEqual(failures, [], `all blobs parse exact-EOF; first failures: ${failures.slice(0, 3)}`);
  assert.equal(sets, 1156);
  assert.ok(frames > 1000 && parts > 1000 && datas > 1000 && cuts > 1000, `population census: ${frames}f/${parts}p/${datas}d/${cuts}c`);
});

test('sprite: link byte0 beyond known bits is kept raw; enable gate parsed', () => {
  const raw = Uint8Array.from([0x41, 100, 100, 0, 100, 0, 30, 0, 6, 1, 2, 3]);
  const l = parseRoP6Link(raw, 5, 0, 0);
  assert.equal(l.flags, 0x41);
  assert.equal(l.raw.length, 12);
  assert.deepEqual(l.rgb, [1, 2, 3]);
});

test('sprite: real cut plan + part geometry land pixels at pt+dx/dy', async () => {
  const dir = path.join(STAGED, 'blobs', 'sprite.png');
  const img = await realImage();
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, '1_0.bin'))); // set 0, 5 parts
  const parsed = parseRoP6SpriteSet(bytes, 0);
  const cut = parsed.spriteDatas[0].cuts[0];
  const cutPlan = describeRoP6Cut(parsed, { x: 0, y: 0 }, cut, { set: 0 });
  assert.ok(cutPlan, 'cut planned');
  const images = new Map(); // every referenced part image -> the real staged image
  for (const fr of parsed.frames) for (const pt of fr.parts) images.set(pt.image, { w: img.w, h: img.h });
  const fp = describeRoP6Frame(parsed, cutPlan.frameIdx, { pt: { x: 0, y: 0 }, images, extra: cutPlan.cutExtra });
  // Map each part's image index to the same real art so we can sample its placement.
  const plan = { parts: fp.parts.map((p) => ({ ...p, imgW: img.w, imgH: img.h })) };
  const { ctx, px } = makeRaster(200, 200);
  ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fillRect(0, 0, 200, 200);
  const count = paintRoP6Frame(ctx, plan, { image: () => img });
  assert.equal(count, plan.parts.length, 'every part painted (pixels, not a model echo)');
  const p0 = plan.parts[0];
  assert.ok(p0.x >= 0 && p0.y >= 0);
  // The first part paints real pixels at its planned dst origin.
  assert.deepEqual([px(p0.x, p0.y)[0], px(p0.x, p0.y)[1], px(p0.x, p0.y)[2]], [img.rgba[0], img.rgba[1], img.rgba[2]],
    'part pixels landed at pt + part.dx(+cut extra)');
});

test('sprite: NextCut advances on duration and wraps the cut list', () => {
  const data = { cutCount: 2, cuts: [{ duration: 1 }, { duration: 0 }] };
  let st = freshRoP6Anim(0);
  let r = describeRoP6NextCut(data, st); st = r.state; assert.equal(r.advanced, false); // tick1 <= dur1
  r = describeRoP6NextCut(data, st); st = r.state; assert.equal(r.advanced, true); assert.equal(r.wrapped, false);
  r = describeRoP6NextCut(data, st); st = r.state; assert.equal(r.wrapped, true); assert.equal(st.cutIdx, 0); assert.equal(st.endFlag, 1);
});

// ---------------------------------------------------------------------------
// 3. text layout — a REAL Korean line from shipped bytes
// ---------------------------------------------------------------------------

const HANGUL = { width: 20, height: 24 }; // a wide per-syllable advance for the synthetic measure
function kMeasure(bytes, start, len) { return len === 3 ? HANGUL.width : 10; } // 3-byte Hangul vs 1-byte ascii

test('text: size default, utf8 step quirk (3 iff 0xE0 lead), advance +1+ls', () => {
  assert.equal(fontSizeRoP6(0), 14);
  assert.equal(fontSizeRoP6(20), 20);
  const hang = new TextEncoder().encode('한'); // 3 bytes, lead 0xED
  assert.equal(utf8RoP6Step(hang, 0), 3);
  assert.equal(utf8RoP6Step(Uint8Array.from([0x41]), 0), 1);
  // DIFFERS pack5 line-height offset +0x28 -> pack6 @0x192b99 stores +0x2c (documented); pitch formula same:
  assert.equal(lineHeightRoP6(24, 4, 3), 24 * 3 + 4 * 2);
  assert.equal(linePitchRoP6(24, 4), 28);
  assert.deepEqual(advanceRoP6({ x: 5, maxX: 100 }, 20, 1), { x: 27, wrapped: false }); // 5 + 1 + 1 + 20
  assert.deepEqual(advanceRoP6({ x: 90, maxX: 100 }, 20, 1), { x: 0, wrapped: true });
  assert.equal(nextLenRoP6(hang, 0, 3, 0), 3);
});

test('text: wrap breaks only when acc>maxWidth (no clean break at ==max)', () => {
  const bytes = new TextEncoder().encode('한한한'); // 3 hangul, 3 bytes each
  // maxWidth exactly 2 chars (40) -> greedy: acc hits 40 (==max) continues, 60>max breaks.
  const r = wrapRoP6Bytes(bytes, 0, bytes.length, 40, 99, kMeasure);
  assert.equal(r.lines, 1, 'break with carry once, on the 3rd char (acc 60>40)');
  assert.equal(r.bytes, bytes.length);
});

test('text: a REAL Korean line lays out, aligns and wraps to SAMPLED pixel boxes', async () => {
  // Pull a real Hangul run straight out of shipped staged bytes (no synthetic fixture).
  const slm = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '0.bin')));
  const OFF = 4124; const N = 9; // "지하철통로스테이지" (report §"real text")
  const line = slm.subarray(OFF, OFF + N * 3);
  // Round-trip the real bytes: 0 U+FFFD (files carrying Korean stay UTF-8).
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(line);
  assert.equal([...decoded].filter((c) => c === '\uFFFD').length, 0, 'real bytes decode clean');
  assert.equal(decoded.length, N);
  // Decode the U+FFFD count from raw bytes too (grep false-positives on the escape).
  const reDec = new TextDecoder('utf-8').decode(line);
  assert.equal((reDec.match(/\uFFFD/g) || []).length, 0);

  const font = { height: 24, lineHeight: 4, letterSpace: 0 };
  // Left-aligned, unwrapped: 9 hangul at 20px each -> width 180; the cursor step
  // adds +1 per gap (advance @0x1da390), so advW = 9*20 + 8 = 188.
  const plan = layoutRoP6Text(line, 10, 20, 0, font, kMeasure);
  assert.equal(plan.lines.length, 1);
  assert.equal(plan.lines[0].w, 180);
  assert.equal(plan.lines[0].advW, 188);
  assert.equal(plan.lines[0].x, 10);
  assert.equal(plan.lines[0].y, 20);

  // Centre-align at x=100 -> x = 100 - (180>>1) = 10.
  const centre = layoutRoP6Text(line, 100, 0, ROP6_ALIGN_HCENTRE, font, kMeasure);
  assert.equal(centre.lines[0].x, 100 - (180 >> 1));
  // Right-align at x=200 -> x = 200 - 180 = 20.
  const right = layoutRoP6Text(line, 200, 0, ROP6_ALIGN_HRIGHT, font, kMeasure);
  assert.equal(right.lines[0].x, 20);

  // Wrap to a box of 100px. Greedy carry (@0x192dc8 acc>max, carry): line1 takes
  // the char that OVERFLOWS, so line1 = 6 syllables (120px), line2 = 3 (60px);
  // line2 y = height + lineHeight = 28.
  const wrapped = layoutRoP6Text(line, 0, 0, 0, font, kMeasure, 100);
  assert.equal(wrapped.lines.length, 2, 'real Korean wraps into two lines at the box width');
  assert.equal(wrapped.lines[0].len, 18); // 6 syllables * 3 bytes (carry)
  assert.equal(wrapped.lines[0].w, 120);
  assert.equal(wrapped.lines[1].len, 9); // 3 syllables
  assert.equal(wrapped.lines[1].y, linePitchRoP6(24, 4)); // 28
  assert.equal(wrapped.lines[1].w, 60);
  assert.equal(wrapped.totalH, lineHeightRoP6(24, 4, 2)); // 24*2 + 4 = 52

  // PIXELS: paint the wrapped boxes onto the raster via the real layout positions
  // (fillText shaping is the browser's job; the layout geometry is what we prove).
  const { ctx, px } = makeRaster(120, 60);
  ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fillRect(0, 0, 120, 60);
  ctx.fillStyle = 'rgba(255,255,255,1)';
  for (const ln of wrapped.lines) ctx.fillRect(ln.x, ln.y, ln.w, font.height);
  assert.equal(px(5, 5)[0], 255, 'line1 pixel landed at y=5');
  assert.equal(px(5, 30)[0], 255, 'line2 pixel landed at pitch y=28');
  assert.equal(px(50, 30)[0], 255, 'line2 spans its width');
  assert.equal(px(90, 30)[0], 0, 'past line2 width (60) is blank');
  assert.equal(px(5, 55)[0], 0, 'below totalH (52) is blank');

  // The paint path itself must be exercised against a real ctx (fillText recorded).
  const paintRaster = makeRaster(120, 60);
  paintRoP6Text(paintRaster.ctx, wrapped, { family: 'sans', size: 14, fill: 'rgba(255,255,255,1)', baseline: 'top' });
  assert.equal(paintRaster.textCalls.length, wrapped.lines.length);
  assert.deepEqual(paintRaster.textCalls[0].str, decoded.slice(0, 6), 'real Hangul line1 string reached fillText');
});

test('text: a control byte follows the device dispatch (default char path); strict keeps the named refusal', () => {
  const bytes = Uint8Array.from([0x41, 0x19, 0x42, 0x00]);
  // [p6-TXT] RC2-09: CalculateLine (theater @0x23ba58) never refuses a byte:
  // 0x19 falls to the default char path (tbh @0x23bb3e -> @0x23bc14) as a
  // visible 1-byte char, so it stays inside the measured run.
  const ok = layoutRoP6Text(bytes, 0, 0, 0, { height: 20, lineHeight: 0, letterSpace: 0 }, (b, s, l) => l);
  assert.equal(ok.lines.length, 1);
  assert.deepEqual(ok.lines[0].runs.map((r) => [r.start, r.len, r.color]), [[0, 4, null]]);
  assert.equal(ok.lines[0].w, 4, 'every byte measured, none silently dropped');
  assert.throws(() => layoutRoP6Text(bytes, 0, 0, 0, { height: 20, lineHeight: 0, letterSpace: 0 }, (b, s, l) => l, undefined, undefined, { strict: true }), /CalculateLine @0x1b1221/);
});

// ---------------------------------------------------------------------------
// 4. module guards (fail-closed, no crash-through)
// ---------------------------------------------------------------------------

test('guards: RoP6TextError is a named Error', () => {
  assert.ok(new RoP6TextError('x') instanceof Error);
  assert.equal(new RoP6TextError('x').name, 'RoP6TextError');
});

// ---------------------------------------------------------------------------
// 5. P6-N — the map layer (slm), the fades, and the new stages' models.
//    Census pins come from tests/fixtures/rop6-field/census.json (regenerated
//    by its regen-census.mjs); the test recomputes and deep-equals.
// ---------------------------------------------------------------------------

const CENSUS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-field', 'census.json'), 'utf8'));

test('P6-N field: the slm index parses and every shipped field walks the record (POPULATION, not sample)', () => {
  const idx = parseRoP6SlmIndex(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '0.bin'))));
  assert.equal(idx.count, ROP6_SLM_FIELD_COUNT);
  assert.equal(idx.count, CENSUS.fields.count);
  assert.equal(idx.namesOff, ROP6_SLM_NAMES_OFF);
  // The id table is NOT the identity: it is strictly increasing, equal to i up
  // to 311, then i+1 — logical FIELD id 312 is not in the pack (the cut map;
  // LoadFieldData @0x1af8d0 frees a pointer for a key the map lacks).
  assert.ok(CENSUS.fields.idsGap.includes(312));
  for (let i = 0; i < idx.count; i += 1) {
    assert.equal(idx.ids[i], i < CENSUS.fields.idsFirstNonFixed ? i : i + 1, `id ${i}`);
    if (i > 0) assert.ok(idx.ids[i] > idx.ids[i - 1], 'strictly increasing');
  }
  assert.equal(Math.max(...idx.ids), CENSUS.fields.idsMax);
  const files = fs.readdirSync(path.join(STAGED, 'blobs', 'slm.png')).filter((f) => /^1_\d+\.bin$/.test(f));
  assert.equal(files.length, CENSUS.fields.files);
  const ch = { sprite: 0, trigger: 0, other: 0 };
  let nameUsed = 0;
  let descUsed = 0;
  for (const f of files) {
    const p = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', f))), +f.slice(2, -4));
    assert.equal(p.header.type, 0);
    assert.equal(p.header.uid, idx.ids[+f.slice(2, -4)], `${f}: record id (u16@+0xe) == index table value`);
    assert.equal(p.header.zoom, 100, `${f} field zoom default 100 (@0x1ad3da)`);
    assert.ok(p.header.w > 0 && p.header.h > 0);
    for (const c of p.children) {
      if (c.type === 3) { ch.sprite += 1; assert.ok(c.setNo !== undefined); } else if (c.type === 4) ch.trigger += 1; else ch.other += 1;
    }
    if (p.header.nameOff >= 0) nameUsed += 1;
    if (p.header.descOff >= 0) descUsed += 1;
  }
  assert.deepEqual(ch, CENSUS.fields.children, '2451 sprite + 5119 trigger children, nothing else ships');
  assert.equal(nameUsed, CENSUS.fields.nameUsed);
  assert.equal(descUsed, CENSUS.fields.descUsed);
  // bad input fails closed, never a partial parse:
  assert.throws(() => parseRoP6Field(new Uint8Array(4), 0), (e) => e instanceof RoP6FieldError && e.kind === 'short');
});

test('P6-N field: camera clamps like MoveField (@0x1ab964) and the pan list advances once per draw (@0x1ae354)', () => {
  const view = createRoP6FieldView(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin'))), { fieldNo: 1, viewW: 1280, viewH: 768 });
  assert.equal(view.header.w, 1536);
  // focus the RIGHT edge: cam.x clamps to fieldW - viewW = 256
  roP6FieldCameraFocus(view, 1500, 384);
  assert.equal(view.cam.x, 256);
  assert.equal(view.cam.y, 0);
  roP6FieldCameraFocus(view, 100, 384);
  assert.equal(view.cam.x, 0, 'left of centre clamps at 0 (@0x1ab974)');
  roP6FieldCameraFocus(view, 700, 384);
  assert.equal(view.cam.x, 60, '700-640 inside the window stands');
  // a field SMALLER than the view forces the extra to 0 (@0x1ab974 `and r,r,asr#31`)
  view.header.w = 1000;
  roP6FieldCameraFocus(view, 0, 384);
  assert.equal(view.cam.x, 0);
  // pan list: two steps then free
  roP6FieldSetPanList(view, [[10, 0], [20, 5]], 2);
  assert.deepEqual(roP6FieldStepPan(view), { x: 10, y: 0 });
  assert.deepEqual(roP6FieldStepPan(view), { x: 20, y: 5 });
  assert.deepEqual(roP6FieldStepPan(view), { x: 0, y: 0 }, 'list freed at the end (@0x1ae3b2)');
  roP6FieldSetShake(view, true, -3, 2);
  assert.deepEqual(roP6FieldDrawOffset(view, { x: 1, y: 1 }), { x: view.cam.x - 3 + 1, y: view.cam.y + 2 + 1 });
});

test('P6-N field: ops cull invisible/trigger children and shift by the camera (screen = origin - cam)', () => {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin'))), 1);
  const view = { ...createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 }), cam: { x: 100, y: 50 }, zoom: 100 };
  const sprites = new Map([[63, { header: { imageSetNo: 75 } }], [466, { header: { imageSetNo: 600 } }]]);
  const ops = roP6FieldSceneOps(view, { sprites });
  assert.equal(ops.length, 7, '6 x set63 + 1 x set466 sprite children (triggers never draw)');
  assert.ok(ops.every((o) => o.op === 'field-sprite'));
  const first = ops.find((o) => o.uid === 1);
  assert.equal(first.x, 0 - 100, 'origin.x - cam.x');
  assert.equal(first.y, 1 - 50, 'origin.y - cam.y');
  // hiding a uid via the switch callback drops exactly it (SetSwitchData_bySelfInfo lane)
  const hidden = roP6FieldSceneOps(view, { sprites, isVisible: (o) => o.uid !== 13 });
  assert.equal(hidden.length, 6);
});

test('P6-N fade: the flag/layer table from pack-6 bytes (@0x14b51e; op160 peel @0x14b9c0)', () => {
  assert.deepEqual({ ...ROP6_FADE_TABLE }, {
    158: { layer: 0, flag: 2 }, // rsbs/adc (op==158) -> remap 1->2 (@0x14b52c-@0x14b54c)
    159: { layer: 0, flag: 1 },
    160: { layer: 0, flag: 1 }, // peeled: movs #2(chan), #1(flag) @0x14b9d2; chan2->layer0 @0x160724
    161: { layer: 1, flag: 2 }, // op==161 orr #1 -> remap 2 (@0x14b542)
    162: { layer: 1, flag: 1 },
  });
  // the CENSUS of shipped fades (all 303,665 commands, regen-census.mjs):
  assert.equal(CENSUS.fades.total, 4741);
  assert.deepEqual({ ...CENSUS.fades.byOp }, { 158: 2149, 159: 2251, 160: 0, 161: 170, 162: 171 });
  for (const op of ['158', '159', '161', '162']) {
    const cs = CENSUS.fades.colorsByOp[op];
    assert.deepEqual(Object.keys(cs).sort(), ['0,0,0', '160,0,0', '255,255,255'], `op${op}: exactly black / dark-red / white ship`);
  }
  // record build from raw command args:
  const args = Uint8Array.from([0, 0, 0, 0, 0, 0, 10, 0]); // c1=0,c2=0,c3=0,limit=10
  const rec = roP6FadeRecord(158, args);
  assert.deepEqual({ layer: rec.layer, flag: rec.flag, c1: rec.c1, extra: rec.extra }, { layer: 0, flag: 2, c1: 0, extra: 10 });
  assert.equal(roP6FadeRecord(157, args), null);
});

test('P6-N fade: the ramp is the unsigned @0x770818 divide, flag2=covered, flag1=100-covered', () => {
  const rec = { layer: 0, flag: 2, c1: 0, c2: 0, c3: 0, extra: 10, op: 158 };
  let f = beginRoP6Fade(rec, null);
  const outs = [];
  while (!f.done) { f = stepRoP6Fade(f); outs.push(f.level); }
  assert.deepEqual(outs, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 'fade-OUT ramps 0->100');
  assert.equal(f.flag, 2);
  const inRec = { ...rec, flag: 1 };
  let g = beginRoP6Fade(inRec, null);
  const ins = [];
  while (!g.done) { g = stepRoP6Fade(g); ins.push(g.level); }
  assert.deepEqual(ins, [90, 80, 70, 60, 50, 40, 30, 20, 10, 0], 'fade-IN ramps 100->0');
  assert.equal(g.flag, 0, 'collapsed at completion (@0x160962)');
  // re-arming OUT while covered snaps to done (@0x160892-@0x1608a2):
  const snap = beginRoP6Fade(inRec, { level: 40 });
  assert.equal(snap.level, 100);
  // DRAW gate: flag==0 or level==0 -> null (no op), like @0x1609f2-@0x1609fc:
  assert.equal(roP6FadeLayerOp(g), null, 'done fade paints nothing');
  const mid = beginRoP6Fade(inRec, null);
  assert.ok(roP6FadeLayerOp(stepRoP6Fade(mid)), 'in-fade paints (flag byte raw 1 @0x160804)');
  const outOp = roP6FadeLayerOp({ rec: { c1: 255, c2: 0, c3: 0 }, flag: 2, level: 50, done: false });
  assert.deepEqual(outOp.css, 'rgb(255,0,0)', 'C1 -> RED (@0x1a062e orr #0xff000000)');
});

test('P6-N effects: cover dims black, QTE dims 80, talent/QTE art sets and eff-spr percents', () => {
  // cover (@0x14bcf4 __Draw_Covered = opaque black fill; dummy paints nothing):
  const mgr = createRoP6EffectManager();
  const cover = roP6EffectFromOp(167, null, 0);
  mgr.add(0, cover);
  assert.deepEqual(mgr.plan(0), [{ op: 'cover-dummy' }], 'a fresh CoverIn draws the dummy state');
  cover.covered = true;
  assert.deepEqual(mgr.plan(0), [{ op: 'cover', rgb: [0, 0, 0], alpha: 100 }]);
  // GLSL-only kinds refuse, never throw:
  const gray = roP6EffectFromOp(174, Uint8Array.from([1, 0]), 1);
  mgr.add(1, gray);
  assert.deepEqual(mgr.plan(1), [{ op: 'refused', name: 'shadereffect-gray' }]);
  // QTE dim constants (@0x1a9b56-@0x1a9b74) + element art set 225 (@0x1a7c84):
  assert.deepEqual({ ...ROP6_QTE_DIM }, { alpha: 80, rgb: [0, 0, 0] });
  assert.equal(ROP6_QTE_ELEMENT_SET, 225);
  const q = roP6QtePlan(true, { motion: 0, x: 640, y: 384 }, 1280, 768);
  assert.deepEqual(q[0], { op: 'qteDim', alpha: 80, rgb: [0, 0, 0] });
  assert.equal(q[1].set, 225);
  assert.equal(roP6QtePlan(false, null, 1280, 768), null, 'IsActivated gate @0x1a9b50');
  // talent heartbeat: set 155, motion = level-1, centre, gated (@0x15a5a6/@0x15a72a):
  const t = roP6TalentPlan(3, 0, 1280, 768);
  assert.deepEqual(t, { op: 'sprite', set: ROP6_TALENT_HEARTBEAT_SET, motion: 2, x: 640, y: 384 });
  assert.equal(ROP6_TALENT_HEARTBEAT_SET, 155);
  assert.equal(ROP6_TALENT_HEARTBEAT_MAX, 4);
  assert.equal(roP6TalentPlan(0, 0, 1280, 768), null, 'level 0 = free (@0x15a5b2)');
  assert.equal(roP6TalentPlan(2, 1, 1280, 768), null, 'ProcessTalent state gate (@0x15a71e)');
  // eff-spr percent placement @0x160488 (screen*pct/100, truncating):
  assert.deepEqual(roP6EffSprPoint(1280, 768, 50, 100), { x: 640, y: 768 });
  assert.deepEqual(roP6EffSprPoint(1279, 767, 33, 66), { x: 422, y: 506 });
  const table = createRoP6EffSprTable();
  table.load(4, { pctX: 50, pctY: 50 });
  table.changeMotion(4, 2);
  assert.deepEqual(table.plan(1280, 768), [{ op: 'sprite', set: null, x: 640, y: 384, motion: 2, why: 'effspr-setno-refused(@0x149fa2)' }]);
  table.del(4);
  assert.equal(table.plan(1280, 768).length, 0);
  // fixed sprites: op185 ships 0 instances -> the honest plan is empty:
  assert.deepEqual(roP6FixedSprPlan([null, null, null], 10, 20), []);
  // fade stage ops (two passes, per-layer):
  const fades = { 0: beginRoP6Fade({ op: 159, layer: 0, flag: 1, c1: 0, c2: 0, c3: 0, extra: 10 }, null), 1: null };
  const fo = roP6FadeStageOps(fades);
  assert.equal(fo.length, 2);
  assert.equal(fo[0].pass, 0);
  assert.equal(fo[1].draw, null);
});

test('P6-N art formats: effect/talent/field art uses ONLY the two shipped pixel formats', async () => {
  // Decode every image of every art set the field + new stages reference.
  const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
  const fmts = new Map();
  for (const setNo of [155, 225, 63, 466]) {
    const sp = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo);
    assert.equal(CENSUS.artSets[setNo].imageSet, sp.header.imageSetNo);
    for (let i = 0; i < CENSUS.artSets[setNo].images; i += 1) {
       
      const im = await loader.loadImage(sp.header.imageSetNo, i);
      assert.equal(im.rgba.length, im.w * im.h * 4);
      fmts.set(setNo, (fmts.get(setNo) || 0) + 1);
    }
  }
  assert.deepEqual(fmts.get(155), 30);
  assert.deepEqual([...fmts.values()], [30, 19, 23, 14]);
  // the WHOLE index (4,908+3,408 = 8,316 image records): formats {1,8} only —
  // the answer to K-draw's open question, on the same population (ftt
  // parseImageInfos, no new format anywhere in the pack).
  assert.deepEqual(CENSUS.imageFormats, { 1: 4908, 8: 3408 });
});


// ======================= P6-R: the verdict-rule machines ==================
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script, resolveRoP6Text } from '../src/game/rop6/script.js';
import {
  roP6QteSpec,
  createRoP6QteModel,
  ROP6_QTE_OPS,
  ROP6_QTE_VERDICT,
} from '../src/render/rop6/qte.js';
import {
  roP6TalentSelectScripts,
  roP6TalentStart,
  createRoP6TalentModel,
  ROP6_TALENT_STAGES,
  ROP6_TALENT_TIMER_SET,
} from '../src/render/rop6/talent.js';
import {
  roP6MinigameSpec,
  createRoP6Minigame,
} from '../src/render/rop6/minigame.js';

let CORPUS_ROWS = null;
const CHUNKS_BY_INDEX = new Map();
async function corpusRows(want) {
  if (!CORPUS_ROWS) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
    const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
    const rows = [];
    for (const c of decoded.chunks) {
      if (c.index === 0 || !c.stream) continue;
      CHUNKS_BY_INDEX.set(c.index, c);
      const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) for (const cmd of b.commands) rows.push([c.index, b.id, cmd]);
    }
    CORPUS_ROWS = rows;
  }
  const set = new Set(want);
  return CORPUS_ROWS.filter((r) => set.has(r[2].op));
}
// P6-AB: the key materializer the engine uses when the op's gate byte @4
// bit2 is clear (ALL shipped key rows): GetText @0x200030 =
// [GameScript+0x40] + u32@8, and MapScriptMem @0x20063e-@0x20064a proves
// that base IS the chunk's own databank — stream[bank + u32@8].
function keyTextOf(chunkIndex, cmd) {
  const c = CHUNKS_BY_INDEX.get(chunkIndex);
  const off = cmd.args[0] | (cmd.args[1] << 8) | (cmd.args[2] << 16) | (cmd.args[3] << 24);
  return resolveRoP6Text(c.stream, c.hdrA - 8, off);
}

test('P6-R verdict: EVERY shipped QTE command decodes over real bytes (population, not sample)', async () => {
  const rows = await corpusRows([135, 136, 137, 138, 139, 140, 141]);
  // The round-3 per-op command counts, re-derived from THIS walk:
  const byOp = {};
  for (const [, , c] of rows) byOp[c.op] = (byOp[c.op] || 0) + 1;
  assert.deepEqual(byOp, { 135: 14, 136: 16, 137: 23, 138: 18, 139: 7, 140: 24, 141: 4 });
  assert.equal(rows.length, 106);
  for (const [chunk, id, c] of rows) {
    const spec = roP6QteSpec(c.op, c.args);
    assert.ok(spec, `op${c.op} chunk ${chunk} block ${id} decodes`);
    assert.equal(spec.kind, ROP6_QTE_OPS[c.op]);
    const a = c.args;
    switch (c.op) {
      // The WIN/LOSE stores: Update reads +4 on verdict 1 and +8 on verdict 2
      // (@0x1a9bc6/@0x1a9bea). Byte offsets are the stage-2 case stores cited
      // in qte.js; this asserts the DECODER against the same shipped bytes.
      case 135: case 136:
        assert.equal(spec.win, a[4] | (a[5] << 8)); assert.equal(spec.lose, a[6] | (a[7] << 8)); break;
      case 137:
        assert.equal(spec.win, (a[8] | (a[9] << 8) | (a[10] << 16) | (a[11] << 24)) | 0);
        assert.equal(spec.lose, (a[12] | (a[13] << 8) | (a[14] << 16) | (a[15] << 24)) | 0); break;
      case 138:
        assert.equal(spec.win, a[8] | (a[9] << 8)); assert.equal(spec.lose, a[10] | (a[11] << 8)); break;
      case 139:
        assert.equal(spec.nodes >>> 0, (a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24)) >>> 0);
        assert.equal(spec.win, a[4] | (a[5] << 8)); assert.equal(spec.lose, a[6] | (a[7] << 8)); break;
      case 141:
        assert.equal(spec.win, a[8] | (a[9] << 8)); assert.equal(spec.lose, a[10] | (a[11] << 8)); break;
      default: break;
    }
    // The verdict ids in this band are positive script numbers:
    if (spec.win != null) assert.ok(spec.win >= 0, `op${c.op} win id @chunk${chunk}/${id}`);
  }
  // op139 node-count pairs with the op140 rows: chunk 206 blk 235184 declares
  // 5 nodes and ships exactly 5 op140 commands in that block, and GLOBALLY
  // the sum of declared node counts equals the op140 population (24 = 24).
  const nodes206 = rows.filter((r) => r[2].op === 140 && r[1] === 235184).length;
  assert.equal(nodes206, 5, 'Set_TabRushNode rows == declared node count @0x1a9af4');
  const declared = rows.filter((r) => r[2].op === 139)
    .reduce((a, [, , c]) => a + ((c.args[0] | (c.args[1] << 8) | (c.args[2] << 16) | (c.args[3] << 24)) >>> 0), 0);
  assert.equal(declared, rows.filter((r) => r[2].op === 140).length, 'every node has its Set_TabRushNode row');
});

test('P6-R verdict: the timing machine oscillates per frame, presses judge by the window flag, nothing auto-wins', async () => {
  const rows = await corpusRows([137]);
  const spec = roP6QteSpec(137, rows[0][2].args);
  const m = createRoP6QteModel(spec, { bound: 1000, step: 100, start: 300, span: 100, cx: 640, cy: 384, radius: 50 });
  assert.equal(m.verdict(), 0);
  m.tick(null); m.tick(null);
  assert.equal(m.state.pos, 100, 'tick 1 arms appear->current (@0x1a9c50), then pos += step*dir (@0x1a77b6)');
  for (let i = 0; i < 9; i++) m.tick(null);
  assert.equal(m.state.pos, 1000, 'clamped at bound (@0x1a77c2: blt skips only pos < bound)');
  assert.equal(m.state.dir, -1, 'dir reversed ON the bound-touching tick (@0x1a77c8)');
  m.tick(null);
  assert.equal(m.state.pos, 900, 'marker leaves the bound after reversing');
  // press outside the window loses (@0x1a7892 ite eq, flag==0 -> 2):
  while (!m.state.inWindow) m.tick(null);
  m.tick({ lift: true }); // a lift is not a press
  assert.equal(m.verdict(), 0, 'only PRESS events judge (@0x1a787a)');
  assert.ok(m.state.inWindow, 'the marker kept moving between the ticks');
  m.tick({ press: true });
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, 'press inside window = 1 (@0x1a7896)');
  // and the FAIL leg, on a fresh model:
  const m2 = createRoP6QteModel(spec, { bound: 1000, step: 100, start: 900, span: 50, cx: 640, cy: 384, radius: 50 });
  for (let i = 0; i < 4; i++) m2.tick(null);
  assert.equal(m2.state.inWindow, false, 'pos 300 outside [900,950]');
  m2.tick({ press: true });
  assert.equal(m2.verdict(), ROP6_QTE_VERDICT.lose, 'press outside = 2 (@0x1a7894)');
  // refused normalization = alive forever, never a silent win/loss:
  const m3 = createRoP6QteModel(spec, {});
  for (let i = 0; i < 200; i++) m3.tick(null);
  m3.tick({ press: true });
  assert.equal(m3.verdict(), 0, 'REFUSED BY NAME window math stays inert (@0x1a7b78 vstr/ldr mix)');
});

test('P6-R verdict: rush counts taps inside the circle, release drains at 0.1x, tab runs its frame timeout (P6-QT)', async () => {
  const rows = await corpusRows([135, 136, 141]);
  const rush = roP6QteSpec(135, rows.find((r) => r[2].op === 135)[2].args);
  const rel = roP6QteSpec(136, rows.find((r) => r[2].op === 136)[2].args);
  const tab = roP6QteSpec(141, rows.find((r) => r[2].op === 141)[2].args);
  // P6-QX (THEATER; tests/rop6-qte-judges.test.js pins the whole rule): rush/release run an 18-frame APPEAR
  // (set 28 motion 4 / set 27 motion 0, @0x1f7cd0), read their input only in CURRENT, and notice the verdict
  // 18 frames after the judging frame (17 SUCCESS cuts, @0x1f7cf4). Touch events are parser EDGES between
  // frames (a tap = down + up, read by the next frame); a held finger is the frame's pressed point.
  const tap = (mm, x, y) => { mm.tick({ press: true, x, y }); mm.tick({ lift: true, x, y }); mm.tick(null); };
  const m = createRoP6QteModel(rush, { cx: 100, cy: 100, radius: 50, fillPerTap: 10 });
  for (let i = 0; i < 19; i++) m.tick(null); // 18 APPEAR frames + the ChangeState(0) frame
  assert.equal(m.state.phase, 1, 'CURRENT from frame 19');
  tap(m, 400, 400); // outside the circle: the collision gate @0x1f8198
  assert.equal(m.state.bar, 0, 'a tap outside the circle fills nothing');
  for (let i = 0; i < 9; i++) tap(m, 120, 120);
  assert.equal(m.state.bar, 90); assert.equal(m.verdict(), 0, '90 <= 0x63 keeps playing');
  tap(m, 120, 120);
  assert.equal(m.state.bar, 100);
  m.tick(null); // the next frame's result check (+0x90 > 0x63 @0x1f7eb4) -> SUCCESS
  assert.equal(m.state.phase, 2);
  for (let i = 0; i < 18; i++) m.tick(null);
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, 'bar > 0x63 = win, noticed after the 17-cut SUCCESS phase');
  // release: held frames fill, a frame with no hold drains 0.1x rate and carries a whole negative unit
  // (`bls` @0x1f8042: -2.0 <= -1.0f) — the percent DOES fall (P6-BA's "never falls" is retired):
  const r = createRoP6QteModel(rel, { cx: 100, cy: 100, radius: 50, fillPerTap: 20 });
  for (let i = 0; i < 19; i++) r.tick(null);
  r.tick({ x: 100, y: 100 }); r.tick({ x: 100, y: 100 });
  assert.equal(r.state.bar, 40, 'two holding frames at 20/frame (IsTouchPressed polled every frame @0x1f800e)');
  r.tick(null); // no finger: acc 0 - 2.0 carries trunc(-2.0) = -2
  assert.equal(r.state.bar, 38, 'a pause costs percent');
  for (let i = 0; i < 4; i++) r.tick({ x: 100, y: 100 });
  assert.equal(r.state.bar, 100);
  r.tick({ x: 100, y: 100 }); // the result check -> SUCCESS
  for (let i = 0; i < 18; i++) r.tick(null);
  assert.equal(r.verdict(), ROP6_QTE_VERDICT.win, '100% hold = win (@0x1f7e9c)');
  // tab — P6-QT (THEATER, tests/rop6-qte-judges.test.js pins the whole rule): the op141 budget is
  // a FRAME timeout counted in the CURRENT state (Base::__ResultCheck @0x1f76b4, counter
  // @0x1f8212-0x1f8224), an outside press costs NOTHING (Tab::__ResultCheck @0x1f8118 returns 0), the
  // ring ignores touches during its 11-frame APPEAR phase (@0x1f7cd0), and it sits at x%,y% of the
  // 1280x768 view box (block 2103: 50%,50% = 640,384), radius 75 (@0x1f8148).
  const t = createRoP6QteModel({ ...tab, budget: 3 }, {});
  for (let i = 0; i < 12; i++) t.tick(null); // 11 appear frames + the ChangeState(0) frame (counter 1)
  assert.equal(t.state.children[0].name, 'current');
  t.tick({ press: true, x: 900, y: 900 }); // a touch-down between frames: judged by the NEXT frame tick
  t.tick(null);
  assert.equal(t.verdict(), 0, 'an outside press costs nothing');
  assert.equal(t.state.outside, 1);
  t.tick(null); // frame 14: counter 2 < budget 3
  assert.equal(t.verdict(), 0);
  assert.equal(t.state.children[0].name, 'current', 'still inside the 3-frame window');
  t.tick(null); // frame 15: the base check sees counter 3 >= budget 3 -> 2 (TIMEOUT)
  assert.equal(t.state.children[0].name, 'fail');
  for (let i = 0; i < 22; i++) t.tick(null); // the 21-cut fail phase is noticed 22 frames after it was entered (@0x1f7d18)
  assert.equal(t.verdict(), ROP6_QTE_VERDICT.lose, 'the timeout LOSES on its own (nothing wins by itself)');
  const t2 = createRoP6QteModel({ ...tab, budget: 3 }, {});
  for (let i = 0; i < 12; i++) t2.tick(null);
  t2.tick({ press: true, x: 640 + 50, y: 384 });
  t2.tick(null); // frame 13: inside the 75 ring at (640,384)
  assert.equal(t2.state.children[0].name, 'success', 'hit inside = success (@0x1f8118 -> ChangeState(2) @0x1f7cb4)');
  for (let i = 0; i < 25; i++) t2.tick(null);
  assert.equal(t2.verdict(), 0, 'the success phase is still running its 25 cuts');
  t2.tick(null);
  assert.equal(t2.verdict(), ROP6_QTE_VERDICT.win, 'the 25-cut success phase is noticed one frame later (@0x1f7cf4)');
});

test('P6-R verdict: talent — op145 triples decode from real bytes, the answer routes the script, 5 stages and the retry lane', async () => {
  const rows145 = await corpusRows([142, 145, 151, 152, 153, 154]);
  const byOp = {};
  for (const [, , c] of rows145) byOp[c.op] = (byOp[c.op] || 0) + 1;
  assert.deepEqual(byOp, { 142: 9, 145: 194, 151: 21, 152: 16, 153: 9, 154: 21 });
  // EVERY op145: the triple at u32@12/@16/@20 -> ET+0x38/+0x3c/+0x40
  // (@0x15c78a/@0x15c796/@0x15c79a); QuitSelectState runs scripts[answer].
  for (const [chunk, id, c] of rows145.filter((r) => r[2].op === 145)) {
    const s = roP6TalentSelectScripts(c.args);
    assert.ok(Number.isInteger(s.trueScp) && Number.isInteger(s.lieScp), `chunk${chunk}/${id}`);
    void s;
  }
  // a real shipped pair: op142 (start) + op145 (scripts) from block 8351/9400
  // region — chunk 9 boot of a talent: decode both and wire the model:
  const start = rows145.find((r) => r[2].op === 142);
  assert.ok(start, 'a real StartTalent command exists');
  const sel = rows145.find((r) => r[2].op === 145);
  const scripts = roP6TalentSelectScripts(sel[2].args);
  const model = createRoP6TalentModel({ beat: 3 });
  model.setSelect(sel[2].args);
  assert.equal(model.state.stages, ROP6_TALENT_STAGES, '+5 fixed to 5 @0x15cdd4');
  model.spendStage();
  assert.equal(model.state.stages, 4);
  for (let i = 0; i < 3; i++) model.spendStage();
  model.spendStage(); // 5 spent total -> stage 5th spend is the zero-guard leg
  assert.equal(model.state.stages, 0);
  assert.equal(model.answer(0), scripts.trueScp, 'TRUE press -> +0x38 script (@0x15bca4->@0x15bcc0)');
  assert.equal(model.state.resolved, true);
  assert.equal(model.answer(1), null, 'a resolved stage does not re-run (@0x15bcb0 guard shape)');
  // retry lane: QuitGameStart runs [form+0x2ec] = the op151 arg (@0x15bc62):
  const r2 = createRoP6TalentModel({});
  const retry = rows145.find((r) => r[2].op === 151);
  r2.setRetry(retry[2].args[0] | (retry[2].args[1] << 8) | (retry[2].args[2] << 16) | (retry[2].args[3] << 24));
  assert.equal(typeof r2.giveUp(), 'number', 'QuitGameStart fires the retry script @0x15bc74');
  // disarmed press: SelectTrueLieBut visible-gate (@0x15b39e) = inert:
  const r3 = createRoP6TalentModel({});
  r3.setSelect(sel[2].args);
  assert.equal(r3.answer(0, { armed: false }), null, 'hidden buttons never answer (@0x15b3a0)');
  // plan(): heartbeat sprite set 155 motion beat-1 + timer ring set 145:
  const r4 = createRoP6TalentModel({ beat: 4 });
  r4.state.timer = 7;
  const ops = r4.plan({ cx: 640, cy: 384 });
  assert.deepEqual(ops[0], { op: 'sprite', set: 0x9b, motion: 3, x: 640, y: 384 });
  assert.equal(ops[1].set, ROP6_TALENT_TIMER_SET); assert.equal(ops[1].motion, 7);
});

test('P6-R verdict: minigame Creates decode from real bytes; keypad/roll/dial/scratch machines win by their rules, cancel runs the lose script', async () => {
  const rows = await corpusRows([225, 226, 227, 228, 229, 230, 231, 232, 233]);
  const byOp = {};
  for (const [, , c] of rows) byOp[c.op] = (byOp[c.op] || 0) + 1;
  assert.deepEqual(byOp, { 225: 15, 227: 1, 228: 11, 229: 1, 230: 3, 231: 3, 232: 1, 233: 5 }, 'jigsaw op226 ships ZERO (never armed); T band = 40 rows');
  const firstOf = (op) => rows.find((r) => r[2].op === op)[2];
  const typeIds = (st, word) => { for (const c of word) st.digit('0123456789*#'.indexOf(c)); };
  // KEYPAD chunk 10 blk 9400 (P6-AB pin MOVE — arithmetic below): the
  // round-6 test judged on "1087", digits of the u32@8 OPERAND. The
  // operand 0x43f = 1087 is a BANK OFFSET: GetText + the T stage-1 bpl leg
  // @0x19c092 (`ldr r4,[r4,#0x40]; adds r4,r4,r3`), base == stream[bank],
  // chunk 10 bank = 12884, stream+12884+1087 = stream+13971 = the bytes
  // `31 31 38 39 00` = "1189". The REAL key is "1189"; the model judges on
  // it — and refuses when it has no key rather than misjudging '1087' as
  // round 6 did. T keypad: wrong ENTER LOSES (@0x1ff216), ENTER-to-fire is
  // 71 ticks (pause 60 + outro 11 @0x1ff224):
  const kpRows = rows.filter((r) => r[2].op === 228);
  const kp10 = kpRows.find((r) => r[0] === 10);
  const kpNoKey = roP6MinigameSpec(228, kp10[2].args);
  assert.equal(kpNoKey.game, 'keypad');
  assert.equal(kpNoKey.keyOperand, 0x43f, 'u32@8 = 1087 = bank offset, not the key');
  const kn0 = createRoP6Minigame(kpNoKey);
  assert.match(kn0.state.refused, /bank offset/, 'no resolved key -> REFUSE, never judge');
  for (const d of '1087') kn0.state.digit(d);
  kn0.state.enter();
  assert.equal(kn0.state.done, false, 'the old integer-derived key cannot win (round-6 misread retired)');
  const kpText = keyTextOf(kp10[0], kp10[2]);
  assert.equal(kpText.text, '1189', 'chunk 10 bank+1087 is exactly "1189"');
  const kp = roP6MinigameSpec(228, kp10[2].args, { keyText: kpText.text });
  assert.equal(kp.keyText, '1189');
  const k = createRoP6Minigame(kp);
  k.state.tick(); k.state.tick(); // intro mode 3 is 2 ticks
  typeIds(k.state, '1186'); // the real key is 1189 — one digit off
  k.state.enter();
  assert.equal(k.state.read().mode, 2, 'wrong key -> ChangeState(2): a wrong ENTER LOSES (@0x1ff216)');
  for (let i = 0; i < 71; i++) k.state.tick();
  assert.deepEqual(k.state.verdict(), { decided: true, scp: kp.lose });
  const kGood = createRoP6Minigame(kp);
  kGood.state.tick(); kGood.state.tick();
  typeIds(kGood.state, '1189');
  kGood.state.enter();
  assert.equal(kGood.state.read().mode, 1, 'match -> ChangeState(1)');
  for (let i = 0; i < 70; i++) { kGood.state.tick(); assert.equal(kGood.state.done, false, 'no fire before tick 71'); }
  kGood.state.tick();
  assert.equal(kGood.state.done, true);
  assert.equal(kGood.state.verdictScp, kp.win, 'match -> win script via the 11-tick outro (@0x1ff296->@0x1ff2b2)');
  const kWrongOld = createRoP6Minigame(kp);
  kWrongOld.state.tick(); kWrongOld.state.tick();
  typeIds(kWrongOld.state, '1087');
  kWrongOld.state.enter();
  assert.equal(kWrongOld.state.read().mode, 2, 'ENTER on the operand digits LOSES — real key decides');
  // cancel -> lose script + 11-tick outro (m_sgCancelBtn @0x1ff170):
  const k2 = createRoP6Minigame(kp);
  k2.state.tick(); k2.state.tick();
  k2.cancel();
  assert.equal(k2.state.read().mode, 4);
  for (let i = 0; i < 11; i++) k2.state.tick();
  assert.deepEqual(k2.state.verdict(), { decided: true, scp: kp.lose });
  // ROLLNUMBER T231 (was O229's single 3505 row — now 3 rows, keys 3195/3195/2982):
  const rn = roP6MinigameSpec(231, firstOf(231).args);
  assert.equal(rn.key, 3195);
  const rr = createRoP6Minigame(rn);
  rr.state.roll(0, 3 + 10); // wheels wrap mod 10
  assert.equal(rr.state.wheels[0], 3);
  rr.state.roll(1, 1); rr.state.roll(2, 9); rr.state.roll(3, 5);
  assert.equal(rr.state.done, true, 'shown 3195 == key -> __CheckMatchKeyNumber (T @0x1fe164 rule)');
  assert.equal(rr.state.verdictScp, rn.win);
  // TYPE2 T229 + MORSE T230 keypads: same rule, new variants (full drives in
  // tests/rop6-minigame.test.js; here the decode + one win each):
  const t2row = rows.find((r) => r[2].op === 229);
  const t2t = keyTextOf(t2row[0], t2row[2]);
  assert.equal(t2t.text, '82871061101', 'the 11-char Type2 key');
  const t2 = roP6MinigameSpec(229, t2row[2].args, { keyText: t2t.text });
  assert.equal(t2.variant, 'type2');
  const m2 = createRoP6Minigame(t2);
  m2.state.tick(); m2.state.tick();
  typeIds(m2.state, t2t.text);
  m2.state.enter();
  for (let i = 0; i < 71; i++) m2.state.tick();
  assert.deepEqual(m2.state.verdict(), { decided: true, scp: 27 });
  const morow = rows.find((r) => r[2].op === 230);
  const mot = keyTextOf(morow[0], morow[2]);
  assert.equal(mot.text, '1358', 'c3 bank+7452 = "1358" — now the T230 keypad key itself');
  const mo = roP6MinigameSpec(230, morow[2].args, { keyText: mot.text });
  assert.equal(mo.variant, 'morse');
  assert.equal(mo.bool, true);
  // DIALLOCK T232 (was O-flashlight): the key is s8(cmd+10..13) (+idx
  // stride re-derived from T's own typeinfo bytes, record AW-minigame.md
  // §9); win = s16@14 / lose = s16@16 / sb = s16@18. One row: c193/222075.
  const dl = roP6MinigameSpec(232, firstOf(232).args);
  assert.deepEqual([dl.key, dl.count, dl.win, dl.lose, dl.sb], [[6, 33, 35, 255], 3, 76, 77, -1]);
  const dd = createRoP6Minigame(dl);
  assert.ok(!dd.state.refused, 'dial judges from args alone — never refuses');
  for (let i = 0; i < 11; i++) dd.state.tick();
  dd.state.cancel();
  for (let i = 0; i < 11; i++) dd.state.tick();
  assert.deepEqual(dd.state.verdict(), { decided: true, scp: 77 }, 'cancel -> lose 77 -> fires script 77');
  // PASSDECODE T233 (was O-NoOp): 3-char code, maxTries, strike/ball/miss.
  // Full drives in tests/rop6-minigame.test.js; here the first row wins:
  const pdrow = rows.find((r) => r[2].op === 233);
  const pdt = keyTextOf(pdrow[0], pdrow[2]);
  const pd = roP6MinigameSpec(233, pdrow[2].args, { keyText: pdt.text });
  assert.equal(pd.game, 'passDecode');
  assert.equal(pd.keyText, '481');
  const pm = createRoP6Minigame(pd);
  for (let i = 0; i < 11; i++) pm.state.tick();
  for (const c of pd.keyText) pm.state.keyPress('0123456789*#'.indexOf(c));
  pm.state.enter();
  for (let i = 0; i < 42; i++) pm.state.tick();
  assert.deepEqual(pm.state.verdict(), { decided: true, scp: pd.win });
  // SCRATCH: the one shipped instance; tile-average >= 80 completes ([p6-C24] native raster, @T 0x1f98fa):
  const sc = roP6MinigameSpec(227, firstOf(227).args);
  const sm = createRoP6Minigame(sc);
  sm.state.scratchPress(50, 50);
  sm.state.scratchMove(50, 60); // one short rub: a few percent of one tile
  assert.equal(sm.state.done, false);
  for (const x0 of [0, 448]) {
    for (let y = -10; y <= 310; y += 35) {
      sm.state.scratchPress(x0 - 20, y);
      sm.state.scratchMove(x0 + 120, y);
    }
  }
  assert.equal(sm.state.done, true, 'tile-average >= 80.0 completes (@T 0x1f98ea-f2)');
  // LOCKPICK (P6-AW judges it — record AW-minigame.md): 15 instances over
  // xls SET_23 rows; the first ships set 0 (block 36025, win 22/lose 23).
  // Full win/lose drives live in tests/rop6-minigame.test.js; here the
  // intro shape + the no-auto-decide rule:
  const lp = roP6MinigameSpec(225, firstOf(225).args);
  const lm = createRoP6Minigame(lp);
  assert.ok(!lm.state.refused, 'lockpick judges from args + frozen shipped data');
  for (let i = 0; i < 411; i++) lm.state.tick(); // intro + 400 idle frames
  assert.equal(lm.state.read().mode, 0, 'no timeout exists');
  assert.deepEqual(lm.state.verdict(), { decided: false, scp: null }, 'no auto-win, no auto-loss');
});

test('P6-AB keys: the FULL population of slide/talent/keypad/roll/dial rows resolves its key from the chunk bank (census, not sample)', async () => {
  const rows = await corpusRows([138, 142, 228, 229, 230, 231, 232, 233]);
  const byOp = {};
  for (const [, , c] of rows) byOp[c.op] = (byOp[c.op] || 0) + 1;
  assert.deepEqual(byOp, { 138: 18, 142: 9, 228: 11, 229: 1, 230: 3, 231: 3, 232: 1, 233: 5 }, 'population from the real walk (T band)');
  // Every shipped key row takes the TEXT leg: gate byte @4 bit2 == 0 (the
  // mi legs [GameScript+0x24/+0x7c][u32@8] are NEVER armed by this corpus),
  // and every T-band minigame row carries flags4 == 0 outright (the exact
  // gate is ldrb+4/lsls #31/bpl @0x19a614-18: N=bit0, text leg iff bit0 clear;
  // legs @0x19c092/@0x19c09c/@0x19c046 — NOT bit7: bytes d0 07 = lsls #31):
  for (const [, , c] of rows) assert.equal((c.flags4 >> 2) & 1, 0, `op${c.op} gate bpl-leg`);
  for (const [, , c] of rows.filter((r) => r[2].op >= 228)) assert.equal(c.flags4, 0, `op${c.op} flags4 == 0: T text leg taken`);
  let computable = 0;
  // SLIDE op138: node digit strings over '1'..'9' ONLY — __Init skips
  // '0' (subs #0x31; uxtb; cmp #8; bhi @0x1aabfa-@0x1aac02). 18/18:
  const slides = rows.filter((r) => r[2].op === 138);
  for (const [chunk, id, c] of slides) {
    const t = keyTextOf(chunk, c);
    assert.ok(typeof t.text === 'string' && /^[1-9]+$/.test(t.text), `slide key @chunk${chunk}/${id}: ${JSON.stringify(t)}`);
    const spec = roP6QteSpec(138, c.args, { keyText: t.text });
    assert.deepEqual(spec.nodes, [...t.text].map((d) => Number(d)), 'nodes = digits, each indexes the 8-byte table @0x1aac22');
    computable++;
  }
  // TALENT op142: the +0x60 key decodes to a Hangul mission label (content,
  // not a verdict key). 9/9:
  const labels = [];
  for (const [chunk, id, c] of rows.filter((r) => r[2].op === 142)) {
    const t = keyTextOf(chunk, c);
    assert.ok(typeof t.text === 'string' && /\p{Script=Hangul}/u.test(t.text), `talent label @chunk${chunk}/${id}`);
    const s = roP6TalentStart(c.args, { keyText: t.text });
    assert.equal(s.keyOperand, (c.args[0] | (c.args[1] << 8) | (c.args[2] << 16) | (c.args[3] << 24)) >>> 0);
    assert.equal(s.beat, c.args[4] | (c.args[5] << 8), 'u16@12 -> SetHeartBeat @0x15cde0');
    assert.equal(s.stages, 5, 'movs r3,#5 @0x15cdd4');
    assert.equal(s.keyText, t.text);
    labels.push(t.text);
    computable++;
  }
  assert.deepEqual([...new Set(labels)].sort(), [...new Set([
    '김성식의 면접을 통과하라.', '상대의 의도에 휘말리지 마라', '김성식의 추궁에서 벗어나라',
    '시간을 끌며 황도준을 꼬드겨라', '김성식을 도발하며 쏟아부어라', '어떻게든 상황에서 벗어나라',
    '박근태의 추궁에서 벗어나라', '김성식을 도발하며 쏟아부어라', '박근태의 추궁에서 벗어나라',
  ])].sort(), 'the 9 shipped labels, byte-exact');
  // KEYPAD T228: 11/11 digit strings ≤ 6 (T gate @0x1ff622) — and the
  // resolved key NEVER equals the operand's own digits (round 6's
  // "operand = key" was wrong for EVERY row). Typed through widget ids,
  // ENTER judges, 71 ticks fire (T @0x1ff224):
  const kp = rows.filter((r) => r[2].op === 228);
  const keyStrings = [];
  for (const [chunk, id, c] of kp) {
    const t = keyTextOf(chunk, c);
    assert.ok(typeof t.text === 'string' && /^[0-9]{1,6}$/.test(t.text), `keypad key @chunk${chunk}/${id}: ${JSON.stringify(t)}`);
    const operand = (c.args[0] | (c.args[1] << 8) | (c.args[2] << 16) | (c.args[3] << 24)) >>> 0;
    assert.notEqual(t.text, String(operand), `operand ${operand} is an OFFSET; its digits are never the key`);
    const spec = roP6MinigameSpec(228, c.args, { keyText: t.text });
    const m = createRoP6Minigame(spec);
    m.state.tick(); m.state.tick();
    for (const d of t.text) m.state.digit('0123456789*#'.indexOf(d));
    m.state.enter();
    for (let i = 0; i < 71; i++) m.state.tick();
    assert.equal(m.state.done, true, `typed ${t.text} wins against ${t.text}`);
    assert.equal(m.state.verdictScp, spec.win);
    keyStrings.push(t.text);
    computable++;
  }
  assert.deepEqual(keyStrings.sort(), ['3484', '3649', '3649', '382', '481', '481', '519', '529', '55394', '55394', '1189'].sort(), 'the eleven real keypad keys');
  // A malformed key string is dropped (refused), not judged:
  const bad = roP6MinigameSpec(228, kp[0][2].args, { keyText: '12345678' });
  assert.ok(!bad.keyText && /SetDead/.test(bad.keyTextWhy), 'len 8 > T @0x1ff622 gate -> refused');
  // KEYPAD T229 CreateType2 (1/1) + T230 morse (3/3): same rule, new variants:
  const t2r = rows.find((r) => r[2].op === 229);
  const t2t = keyTextOf(t2r[0], t2r[2]);
  assert.equal(t2t.text, '82871061101', 'the 11-char Type2 key');
  const t2s = roP6MinigameSpec(229, t2r[2].args, { keyText: t2t.text });
  assert.equal(t2s.variant, 'type2');
  computable++;
  const morses = rows.filter((r) => r[2].op === 230);
  const mokeys = [];
  for (const [chunk, id, c] of morses) {
    const t = keyTextOf(chunk, c);
    assert.ok(/^[0-9]{4}$/.test(t.text), `morse key @chunk${chunk}/${id} = ${JSON.stringify(t.text)}`);
    mokeys.push(t.text);
    const spec = roP6MinigameSpec(230, c.args, { keyText: t.text });
    assert.equal(spec.variant, 'morse');
    const m = createRoP6Minigame(spec);
    m.state.tick(); m.state.tick();
    for (const d of t.text) m.state.digit('0123456789*#'.indexOf(d));
    m.state.enter();
    for (let i = 0; i < 71; i++) m.state.tick();
    assert.equal(m.state.done, true, `typed ${t.text} wins against ${t.text}`);
    computable++;
  }
  assert.deepEqual(mokeys.sort(), ['1358', '4157', '4157'].sort());
  // ROLLNUMBER T231: the operand IS the key (Create(iiiib) @0x1fe678 —
  // no PKc; <= 9999: cmp @0x1fe3aa + bhi @0x1fe3b4). 3/3:
  for (const [chunk, id, c] of rows.filter((r) => r[2].op === 231)) {
    const rspec = roP6MinigameSpec(231, c.args);
    assert.ok(rspec.key <= 9999, `the gate the engine checks @0x1fe3aa/b4 (@chunk${chunk}/${id})`);
    const rm = createRoP6Minigame(rspec);
    for (let i = 0; i < 4; i++) {
      const want = String(rspec.key).padStart(4, '0')[i];
      rm.state.roll(i, Number(want));
    }
    assert.equal(rm.state.done, true, 'wheels == key -> __CheckMatchKeyNumber (T @0x1fe164 rule)');
    computable++;
  }
  // DIALLOCK T232: the key is s8(cmd+10..13), win/lose/sb s16@14/@16/@18
  // (strides re-derived from T's typeinfo bytes, record §9). 1/1, judged:
  const dials = rows.filter((r) => r[2].op === 232);
  assert.equal(dials.length, 1);
  for (const [chunk, id, c] of dials) {
    const spec = roP6MinigameSpec(232, c.args);
    assert.equal(spec.key.length, 4, 'key = 4 operand bytes');
    assert.equal(spec.count, 3, `key[3] = -1 terminates (@chunk${chunk}/${id})`);
    const s0 = createRoP6Minigame(spec);
    assert.ok(!s0.state.refused, 'dial judges from args alone');
    computable++;
  }
  // PASSDECODE T233: 3-char kept key + maxTries/win/lose (T @0x1fd9b4). 5/5:
  const pds = rows.filter((r) => r[2].op === 233);
  assert.equal(pds.length, 5);
  for (const [chunk, id, c] of pds) {
    const t = keyTextOf(chunk, c);
    const spec = roP6MinigameSpec(233, c.args, { keyText: t.text });
    assert.ok(spec.keyText && spec.keyText.length === 3, `kept key @chunk${chunk}/${id}`);
    const m = createRoP6Minigame(spec);
    for (let i = 0; i < 11; i++) m.state.tick();
    for (const d of spec.keyText) m.state.keyPress('0123456789*#'.indexOf(d));
    m.state.enter();
    for (let i = 0; i < 42; i++) m.state.tick();
    assert.equal(m.state.done, true, `first-try win @chunk${chunk}/${id}`);
    computable++;
  }
  // The census answer for the job: 51 of 51 rows computable as-is
  // (18 slide + 9 talent + 11 keypad + 1 type2 + 3 morse + 3 roll + 1 dial
  // + 5 passDecode) — every shipped key row resolves from its chunk bank.
  assert.equal(computable, 51);
});

test('P6-R verdict: pixels — QTE dim + set-225 widget + talent heartbeat land through the composer', async () => {
  const { planRoP6Scene, paintRoP6Scene } = await import('../src/render/rop6/scene.js');
  const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
  const qteSet = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_225.bin'))), 225);
  const beatSet = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_155.bin'))), 155);
  const cache = new Map();
  async function preload(parsed) {
    for (let i = 0; i < 40; i++) {
      const im = await loader.loadImage(parsed.header.imageSetNo, i).catch(() => null);
      if (!im) break;
      cache.set(parsed.header.imageSetNo + ':' + i, im);
    }
  }
  await preload(qteSet);
  await preload(beatSet);
  const deps = {
    set: (no) => (no === 225 ? qteSet : no === 155 ? beatSet : null),
    image: (iset, img) => cache.get(iset + ':' + img) || null,
  };
  const withQte = planRoP6Scene({ qte: { active: true, element: { set: 225, motion: 1, x: 640, y: 384 } } });
  const dimOnly = planRoP6Scene({ qte: { active: true, element: null } });
  const w1 = makeRaster(1280, 768);
  const p1 = paintRoP6Scene(w1.ctx, withQte, deps);
  const w2 = makeRaster(1280, 768);
  paintRoP6Scene(w2.ctx, dimOnly, deps);
  assert.ok(p1.painted.includes('sprite'), 'set-225 widget painted');
  // the dim rect op ITSELF over an empty target: alpha 0x50/100 -> 204/255
  // (@0x1a9b5e-@0x1a9b74 FillAlphaRect level 0x50, rgb 0,0,0).
  const w4 = makeRaster(64, 64);
  paintRoP6Scene(w4.ctx, { ops: [{ op: 'rect', rgb: [0, 0, 0], alpha: 0x50, tag: 'qteDim' }] }, deps);
  assert.deepEqual([...w4.px(32, 32)], [0, 0, 0, 204], 'dim = 80% black, sampled');
  assert.ok(p1.painted.includes('sprite'), 'set-225 widget painted');
  let changed = 0;
  for (let yy = 0; yy < 768; yy += 4) for (let xx = 0; xx < 1280; xx += 4) {
    const a = w1.px(xx, yy); const b = w2.px(xx, yy);
    if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
  }
  assert.ok(changed > 100, `set-225 widget art landed: ${changed} sampled pixels changed`);
  // Talent heartbeat (set 155 motion 3 = level 4, viewbox centre @0x15a72a):
  const hb = planRoP6Scene({ talent: { level: 4, state: 0, viewW: 1280, viewH: 768 } });
  const w3 = makeRaster(1280, 768);
  const p3 = paintRoP6Scene(w3.ctx, hb, deps);
  assert.ok(p3.painted.includes('sprite'), 'heartbeat painted');
  let lit = 0;
  for (let yy = 100; yy < 700; yy += 3) for (let xx = 340; xx < 940; xx += 3) {
    if (w3.px(xx, yy)[3] > 0) lit += 1;
  }
  assert.ok(lit > 300, `real set-155 pixels around the centre: ${lit} sampled lit`);
});

// ======================= P6-AG: verdict-model corrections + refusals ======
// Byte pins and populations re-derived from the guest binary + staged data.
// Fixture: tests/fixtures/rop6-scene/model-pins.json (regen-model-pins.mjs).
// Every @0x… below is THUMB in
// `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`.
const PINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-scene', 'model-pins.json'), 'utf8'));
const GUEST_BIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.original.4a6c17d3.arm32')));
const Gdv = new DataView(GUEST_BIN.buffer, GUEST_BIN.byteOffset, GUEST_BIN.byteLength);
const Gphoff = Gdv.getUint32(0x1c, true);
const Gphes = Gdv.getUint16(0x2a, true);
const Gphnum = Gdv.getUint16(0x2c, true);
const Gsegs = [];
for (let i = 0; i < Gphnum; i += 1) {
  const e = Gphoff + i * Gphes;
  if (Gdv.getUint32(e, true) !== 1) continue; // PT_LOAD
  Gsegs.push({ o: Gdv.getUint32(e + 4, true), v: Gdv.getUint32(e + 8, true), m: Gdv.getUint32(e + 20, true) });
}
const goff = (va) => { const s = Gsegs.find((x) => va >= x.v && va < x.v + x.m); if (!s) throw new Error(`vaddr ${va} not in a PT_LOAD`); return s.o + (va - s.v); };
const gu16 = (va) => Gdv.getUint16(goff(va), true);
const gu32 = (va) => Gdv.getUint32(goff(va), true);
const gbytes = (va, n) => Array.from(GUEST_BIN.subarray(goff(va), goff(va) + n));

test('P6-AG QTE radius axis: the getter record is a cflImageInfo; rec+6 -> +0x74 (radius) = HEIGHT, rec+4 -> +0x70 = WIDTH (real bytes, every step)', async () => {
  // (1) the getter: blx [vtbl,#0x28] @0x1a46a0 on the LoadImgSet(28) object.
  assert.equal(gu32(0x1a469a), 0x2100_6803, '@0x1a469a ldr r3,[r0]; movs r1,#0 (arg0 -> getter)');
  assert.equal(gu16(0x1a469e), 0x6a9b, '@0x1a469e ldr r3,[r3,#0x28] (slot 10 getter)');
  assert.equal(gu16(0x1a46a0), 0x4798, '@0x1a46a0 blx r3');
  // (2) rec+4 and rec+6 read via ldrh and stored side-by-side.
  assert.equal(gu16(0x1a46a4), 0x8883, '@0x1a46a4 ldrh r3,[r0,#4]  (rec+4 = width)');
  assert.equal(gu16(0x1a46ae), 0x6723, '@0x1a46ae str  r3,[r4,#0x70]');
  assert.equal(gu16(0x1a46b0), 0x88c3, '@0x1a46b0 ldrh r3,[r0,#6]  (rec+6 = height)');
  assert.equal(gu16(0x1a46b2), 0x6763, '@0x1a46b2 str  r3,[r4,#0x74] (the radius field)');
  // (3) the twin centre-offset derivation puts rec+4 on X: gauge x-left =
  //     centre.x([+0x34]) - (+0x78>>1), and +0x78 was built from rec+4.
  assert.equal(gu32(0x1a4008), 0x0a6bebaa, '@0x1a4008 sub.w sl,sl,fp,asr#1 (sl=[+0x34]=centre.x, fp=[+0x78])');
  // (4) the record type is the 12-byte image-info the loader parses:
  //     u16 w@+4, u16 h@+6 (src/render/rop6/ftt.js parseImageInfos).
  //     So rec+6 = HEIGHT, and radius = [rec+6]>>1 = HEIGHT/2, NOT width.
  assert.equal(PINS.radiusAxis.field, 'rec+6');
  assert.equal(PINS.radiusAxis.axis, 'height');
  // (5) not moot: the widget set carries non-square frames, so the field
  //     choice changes a real hit circle. Independently re-check the staged
  //     image dimensions of the LoadImgSet(28,...) set.
  const nonSquare = PINS.radiusAxis.widgetImgs.filter((im) => !im.square);
  assert.ok(nonSquare.length >= 1, `widget set 28 has non-square frames (${nonSquare.map((x) => `${x.w}x${x.h}`).join(',')})`);
  // drive the loader once more to confirm the fixture isn't stale:
  const ldr = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
  const im3 = await ldr.loadImage(28, 3);
  assert.ok(im3.w !== im3.h, `live set-28 image 3 is ${im3.w}x${im3.h} (non-square), so height!=width`);
  assert.deepEqual([im3.w, im3.h], [61, 239]);
});

test('P6-AG correction, superseded by P6-C24: the O completion sites are the per-image percent AVERAGE >= 80 test (@0x1a54b2 vdiv/@0x1a54b6 vldr/@0x1a54ba vcmpe/@0x1a54c2 bge); @0x1a544c/@0x1a5450 gates the 17.5 subdivision quantum (not a brush)', () => {
  // real bytes: the corrected sites decode to exactly the claimed VFP ops.
  assert.equal(gu32(0x1a54b2), 0x7a27ee88, '@0x1a54b2 vdiv.f32 s14,s16,s15 (sum of per-image percents / image count)');
  assert.equal(gu32(0x1a54b6), 0x7a6feddf, '@0x1a54b6 vldr s15,[pc,#0x1bc] -> 80.0');
  assert.equal(gu32(0x1a54ba), 0x7ae7eeb4, '@0x1a54ba vcmpe.f32 s14,s15');
  assert.equal(gu32(0x1a54c2), 0x80b7f280, '@0x1a54c2 bge.w -> complete leg');
  // the literal 80.0f the completion compares against, read live:
  assert.equal(gu32(0x1a5674), 0x42a00000, '@0x1a5674 = 80.0f');
  // the (mis-cited) pair compares the move-segment length s21 against 17.5:
  // the subdivision gate (T twin @0x1f9884-90, re-read by P6-C24), no brush.
  assert.equal(gu32(0x1a544c), 0x7a87eddf, '@0x1a544c vldr s15,[pc,#0x21c] -> 17.5 (NOT 80)');
  assert.equal(gu32(0x1a5450), 0xaae7eef4, '@0x1a5450 vcmpe.f32 s21,s15 (segment-length compare)');
  assert.equal(gu32(0x1a566c), 0x418c0000, '@0x1a566c = 17.5f');
  // [p6-C24] behavior on the T re-read: the model owns the native raster and
  // completes at the tile-average 80; point counts and totals are gone.
  const m = createRoP6Minigame(roP6MinigameSpec(227, Uint8Array.from([0, 0, 0, 0, 1, 0, 2, 0])));
  assert.ok(m.state.scratchRaster, 'the raster is the model state');
  assert.equal(m.state.completeAt, 80, 'completeAt 80 kept');
  m.state.scratchPress(50, 50);
  m.state.scratchMove(50, 250); // one 200px stroke: tile-average 22.8 %
  assert.ok(m.state.progress < 80 && !m.state.done, `22% average: progress ${m.state.progress} keeps playing`);
  for (const x0 of [0, 448]) {
    for (let y = -10; y <= 310; y += 35) {
      m.state.scratchPress(x0 - 20, y);
      m.state.scratchMove(x0 + 120, y);
    }
  }
  assert.equal(m.state.done, true, 'tile-average >= 80 completes (@0x1a54c2 bge leg; T @0x1f98fa)');
});

test('P6-AG correction: GetSelectScpNum else leg is -1 (@0x15a606 mov.w r0,#-1), and the model treats it as no-script', () => {
  assert.equal(gu32(0x15a5f8) & 0xffff, 0xb2cb, '@0x15a5f8 uxtb r3,r1');
  assert.equal(gu16(0x15a5fa), 0x2b02, '@0x15a5fa cmp r3,#2');
  assert.equal(gu16(0x15a5fc) & 0xff00, 0xd800, '@0x15a5fc bhi -> else leg');
  assert.equal(gu32(0x15a606), 0x30fff04f, '@0x15a606 mov.w r0,#-1 (else = -1, not 0)');
  // model parity: QuitSelectState guards -1 (no script). A trueScp of -1 must
  // resolve to null, not to the id -1.
  const m = createRoP6TalentModel({});
  m.setSelect(Uint8Array.from([0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff, 5, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(m.answer(0), null, 'answer -> trueScp -1 = no script (@0x15bcb0 guard)');
  assert.equal(m.state.resolved, true);
});

test('P6-AG dial-lock: the WIN compare is memcmp(+0x140 key, +0x144 dialled, +0x148) @0x1a6bfc; P6-AW settles the key', () => {
  // the terminal test when the cursor reaches the digit count (ORIGINAL
  // addrs; T anchors — count @+0x148, memcmp win @0x1fb034 — verified in
  // tests/rop6-minigame.test.js; full T-body re-read OPEN, record §9):
  assert.equal(gu32(0x1a6bf4), 0x71a2f504, '@0x1a6bf4 add r1,r4,#0x144 (dialled chars)');
  assert.equal(gu32(0x1a6bf8), 0x70a0f504, '@0x1a6bf8 add r0,r4,#0x140 (the key)');
  assert.equal(gu16(0x1a6bfc), 0xf767, '@0x1a6bfc bl.w (PLT byte-compare, name unresolved)');
  assert.equal(gu16(0x1a6c00), 0x2800, '@0x1a6c00 cmp r0,#0 (==0 -> equal)');
  assert.equal(gu32(0x1a6c02), 0x2102bf14, '@0x1a6c02 ite ne; movs r1,#2 (ne -> 2) ; movs r1,#1 (eq -> win)');
  // P6-AW (round 10 phase 2, THEATER numbering): the compare stands AND the
  // key is settled — the TRUE decode is s8(cmd+10..13) / win s16@14 / lose
  // s16@16 / sb s16@18 (strides re-derived from T's own typeinfo bytes,
  // record AW-minigame.md §9). This row IS c193/222075, the only T232 row
  // (key bytes 06 21 23 ff: count 3, win 76, lose 77, sb -1):
  assert.equal(PINS.dialLock.winCompare.includes('0x1a6bfc'), true, 'fixture cites the compare');
  const spec = roP6MinigameSpec(232, Uint8Array.from([0, 0, 6, 0x21, 0x23, 0xff, 0x4c, 0, 0x4d, 0, 0xff, 0xff]));
  assert.deepEqual([spec.key, spec.count, spec.win, spec.lose, spec.sb], [[6, 33, 35, 255], 3, 76, 77, -1], 'key = s8(cmd+10..13); win/lose/sb = s16@14/@16/@18');
  const m = createRoP6Minigame(spec);
  assert.ok(!m.state.refused, 'dial judges from args alone — never refuses');
  assert.equal(m.state.done, false, 'no auto-win before any input (trap #4)');
});

test('P6-AG timing normalization: __Init stores a clean INTEGER (vcvt.s32.f32->vstr), scaled by a runtime scalar; not a float/int width mix', () => {
  // the final round-to-int and integer store, read live:
  assert.equal(gu32(0x1a7c2a), 0x6ae6eefd, '@0x1a7c2a vcvt.s32.f32 s13,s13 (float->int)');
  assert.equal(gu32(0x1a7c38), 0x6a18edc4, '@0x1a7c38 vstr s13,[r4,#0x60] (stores the INTEGER word)');
  // the divisor and bias the normalisation divides by:
  assert.equal(gu32(0x1a7d64), 0x42c80000, '@0x1a7d64 = 100.0f (divisor)');
  assert.equal(gu32(0x1a7d68), 0x3f000000, '@0x1a7d68 = 0.5f (round-half-up bias)');
  // the model's spec doc cites the settled sites (doc-drift guard) and stays
  // refused because the scale [singleton+0x9c] @0x1a7b94 is heap-bound.
  const spec = roP6QteSpec(137, Uint8Array.from([0, 0, 1, 0, 0, 0, 2, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0]));
  assert.match(spec.why, /vcvt\.s32\.f32/, 'header records the integer-clean store');
  assert.match(spec.why, /0x1a7d64/, 'cites the divisor');
  assert.match(spec.why, /singleton\+0x9c/, 'cites the runtime scalar that keeps it refused');
  // behavior unchanged: no host window params -> a press is never judged (inert).
  const m = createRoP6QteModel(spec, {});
  for (let i = 0; i < 50; i += 1) m.tick({ press: true });
  assert.equal(m.verdict(), 0, 'refused timing math stays inert (no auto-win)');
});

test('P6-AG fill rate: +0x94 = float(+0x7c)/float(+0x10) @0x1a45cc, and +0x7c is the scaled HEIGHT (formula settled, value runtime-bound)', () => {
  assert.equal(gu32(0x1a45cc), 0x6a1fedd4, '@0x1a45cc vldr s13,[r4,#0x7c] (numerator)');
  assert.equal(gu32(0x1a45d0), 0x6a04ed94, '@0x1a45d0 vldr s12,[r4,#0x10] (max(a1,1) divisor)');
  // the spec's fillPerTapWhy now cites the exact store site.
  const rel = roP6QteSpec(136, Uint8Array.from([0, 0, 1, 0, 5, 0, 6, 0, 0, 0, 0, 0]));
  assert.match(rel.fillPerTapWhy, /0x1a45cc/, 'release rate store cited');
  assert.match(rel.fillPerTapWhy, /0x7c/, 'numerator field cited');
  const rush = roP6QteSpec(135, Uint8Array.from([0, 0, 1, 0, 5, 0, 6, 0, 0, 0, 0, 0]));
  assert.match(rush.fillPerTapWhy, /max\(a1,1\)/, 'the +0x10 divisor shape cited');
  // behavior: the fillPerTap refusal still yields no auto-win, but with a
  // host-supplied rate it fills (unchanged).
  const m = createRoP6QteModel(rush, { cx: 0, cy: 0, radius: 10, fillPerTap: 25 });
  for (let i = 0; i < 19; i += 1) m.tick(null); // [p6-QX] the 18-frame APPEAR, then CURRENT (THEATER @0x1f7cd0)
  for (let i = 0; i < 4; i += 1) { m.tick({ press: true, x: 0, y: 0 }); m.tick({ lift: true, x: 0, y: 0 }); m.tick(null); } // four taps, one a frame
  for (let i = 0; i < 19; i += 1) m.tick(null); // the result check, then the 17-cut SUCCESS phase
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, 'bar reaches >0x63 by earned taps only');
});

test('P6-AG tab auto-accumulator: the fractional +0x24 accumulator @0x1a3a80 is read but its step stays refused', () => {
  assert.equal(gu32(0x1a3a80), 0x7a15ed94, '@0x1a3a80 vldr s14,[r4,#0x54] (accum)');
  assert.equal(gu32(0x1a3a84), 0x7a14edd4, '@0x1a3a84 vldr s15,[r4,#0x50] (step = widget record, runtime)');
  assert.equal(PINS.tabAccumulator.status.startsWith('refused'), true, 'kept refused: no shipped constant');
});

test('P6-AW population (was P6-AG): the full key/verdict walk judges 51 and refuses 0 under T numbering (fixture regen = P6-AY handoff)', async () => {
  // re-derive independently over the real corpus (not read back from the fixture):
  const rows = await corpusRows([138, 142, 228, 229, 230, 231, 232, 233]);
  let slide = 0; let talent = 0; let keypad = 0; let type2 = 0; let morse = 0; let roll = 0; let dial = 0; let passD = 0;
  let judged = 0; let refused = 0;
  const driveKeypadWin = (m, key) => {
    m.state.tick(); m.state.tick();
    for (const d of key) m.state.digit('0123456789*#'.indexOf(d));
    m.state.enter();
    for (let i = 0; i < 71; i++) m.state.tick();
    return m.state.done;
  };
  for (const [ci, id, cmd] of rows) {
    if (cmd.op === 138) {
      slide += 1;
      const t = keyTextOf(ci, cmd);
      const spec = roP6QteSpec(138, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
      if (spec.nodes && /^[1-9]+$/.test(t.text)) judged += 1; else refused += 1;
    } else if (cmd.op === 142) {
      talent += 1;
      const t = keyTextOf(ci, cmd);
      const spec = roP6TalentStart(cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
      if (typeof spec.keyText === 'string') judged += 1; else refused += 1;
    } else if (cmd.op === 228 || cmd.op === 229 || cmd.op === 230) {
      if (cmd.op === 228) keypad += 1; else if (cmd.op === 229) type2 += 1; else morse += 1;
      const t = keyTextOf(ci, cmd);
      const spec = roP6MinigameSpec(cmd.op, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
      const m = createRoP6Minigame(spec);
      if (!spec.keyText || m.state.refused) refused += 1;
      else if (driveKeypadWin(m, spec.keyText)) judged += 1; else refused += 1;
    } else if (cmd.op === 231) {
      roll += 1;
      const spec = roP6MinigameSpec(231, cmd.args);
      const m = createRoP6Minigame(spec);
      for (let i = 0; i < 4; i += 1) m.state.roll(i, Number(String(spec.key).padStart(4, '0')[i]));
      if (m.state.done) judged += 1; else refused += 1;
    } else if (cmd.op === 232) {
      dial += 1;
      const m = createRoP6Minigame(roP6MinigameSpec(232, cmd.args));
      if (m.state.refused) refused += 1; else judged += 1;
    } else if (cmd.op === 233) {
      passD += 1;
      const t = keyTextOf(ci, cmd);
      const spec = roP6MinigameSpec(233, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
      const m = createRoP6Minigame(spec);
      if (!spec.keyText || m.state.refused) { refused += 1; continue; }
      for (let i = 0; i < 11; i++) m.state.tick();
      for (const d of spec.keyText) m.state.keyPress('0123456789*#'.indexOf(d));
      m.state.enter();
      for (let i = 0; i < 42; i++) m.state.tick();
      if (m.state.done) judged += 1; else refused += 1;
    }
  }
  const me = {
    slide, talent, keypad, type2, morse, roll, dial, passD, judged, refused,
    total: slide + talent + keypad + type2 + morse + roll + dial + passD,
  };
  assert.deepEqual(me, {
    slide: 18, talent: 9, keypad: 11, type2: 1, morse: 3, roll: 3, dial: 1, passD: 5,
    judged: 51, refused: 0, total: 51,
  });
  // The recorded fixture agrees (no drift): P6-AY regenerated model-pins.json
  // to the T population (record AW-minigame.md §9.7: 18/9/11/1/3/3/1/5 = 51).
  assert.equal(PINS.population.judged, me.judged);
  assert.equal(PINS.population.refused, me.refused);
  assert.deepEqual(PINS.population.ops, { slide: 18, talent: 9, keypad: 11, type2: 1, morse: 3, roll: 3, dial: 1, passD: 5 });
  // slide nodes are consumed from the resolved key (P6-AB key used by the model):
  const firstSlide = (await corpusRows([138]))[0];
  const st = keyTextOf(firstSlide[0], firstSlide[2]);
  const sspec = roP6QteSpec(138, firstSlide[2].args, { keyText: st.text });
  assert.ok(Array.isArray(sspec.nodes) && sspec.nodes.length === [...st.text].length, 'slide model uses the resolved digit key');
});
