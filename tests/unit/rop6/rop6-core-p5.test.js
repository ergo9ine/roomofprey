// Consolidated unit suite (3 source files): tests/unit/rop6/rop6-core-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_FIELD_HOLD_FRAMES, ROP6_PLAY_CROSS_BUDGET, ROP6_PLAY_PLAYER_VERBS } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Minigame, roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRoP6QteModel, ROP6_QTE_OPS, ROP6_QTE_TIMING, ROP6_QTE_VERDICT, roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { createRoP6TalentModel, ROP6_TALENT_STAGES, ROP6_TALENT_TIMER_SET, roP6TalentSelectScripts, roP6TalentStart } from '../../../src/packs/rop6/core/minigames/talent.js';
import { ROP6_OPCODES } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6GameSwitch, installRoP6Save, makeRoP6MapRecord, readRoP6Save, readRoP6SaveContinueEpis, ROP6_MAP_TAIL_BYTES, ROP6_SAVE_NS, rop6ContinueStamp, rop6DecodeMapTail, rop6EncodeMapTail, rop6SaveSlotView, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile, resolveRoP6Text } from '../../../src/packs/rop6/core/script.js';
import { createRoP6FetchGate, createRoP6FrameFaults, createRoP6GuestStop, createRoP6Lifecycle, createRoP6RobustHost, createRoP6SafeStorage, paintRoP6Notice, paintRoP6Refusal, pauseRoP6Media, resumeRoP6Media, ROP6_RB_BACKOFF, ROP6_RB_NOTICE_ORDER, ROP6_RB_NOTICE_TEXT, rop6HttpError, rop6IsQuotaError } from '../../../src/packs/rop6/core/session-resilience.js';
import { createRoP6Stepper, createRoP6TickClock, ROP6_FRAME_PERIOD_MS } from '../../../src/packs/rop6/core/stepper.js';
import { installFramePresenter, installGestureCancel, installGuestFault, installPlayTick, installTickBody } from '../../../src/packs/rop6/host/frame-input.js';
import { createRoP6EffectManager, createRoP6EffSprTable, ROP6_QTE_DIM, ROP6_QTE_ELEMENT_SET, ROP6_TALENT_HEARTBEAT_MAX, ROP6_TALENT_HEARTBEAT_SET, roP6EffectFromOp, roP6EffSprPoint, roP6FadeStageOps, roP6FixedSprPlan, roP6QtePlan, roP6TalentPlan } from '../../../src/packs/rop6/render/effects.js';
import { beginRoP6Fade, ROP6_FADE_TABLE, roP6FadeLayerOp, roP6FadeRecord, stepRoP6Fade } from '../../../src/packs/rop6/render/fade.js';
import { createRoP6FieldView, createRoP6SlmResolver, parseRoP6Field, parseRoP6SlmIndex, ROP6_SLM_FIELD_COUNT, ROP6_SLM_NAMES_OFF, roP6FieldCameraFocus, roP6FieldDrawOffset, roP6FieldSceneOps, roP6FieldSetPanList, roP6FieldSetShake, roP6FieldStepPan } from '../../../src/packs/rop6/render/field.js';
import { applyRoP6LinkFx, describeRoP6Cut, describeRoP6Frame, describeRoP6NextCut, freshRoP6Anim, freshRoP6Fx, paintRoP6Frame, parseRoP6Link, parseRoP6SpriteSet, ROP6_SPRITE_CUT_SIZE, ROP6_SPRITE_LINK_SIZE, ROP6_SPRITE_PART_SIZE, ROP6_SPRITE_SET_HEADER } from '../../../src/packs/rop6/render/sprite.js';
import { advanceRoP6, fontSizeRoP6, layoutRoP6Text, lineHeightRoP6, linePitchRoP6, nextLenRoP6, paintRoP6Text, utf8RoP6Step, wrapRoP6Bytes } from '../../../src/packs/rop6/render/text.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { createRoP6Transfer } from '../../../src/packs/rop6/ui/transfer.js';
import { alignCflX as alignRoP6X, alignCflY as alignRoP6Y, applyCflViewBox as applyRoP6ViewBox, CFL_ALIGN_HCENTRE as ROP6_ALIGN_HCENTRE, CFL_ALIGN_HRIGHT as ROP6_ALIGN_HRIGHT, CFL_ALIGN_VBOTTOM as ROP6_ALIGN_VBOTTOM, CFL_ALIGN_VCENTRE as ROP6_ALIGN_VCENTRE, cflBox as boxRoP6, clampCflSrc as clampRoP6Src, clipTestCfl as clipTestRoP6, describeCflBlit as describeRoP6Blit, describeCflTile as describeRoP6Tile, flipCflPivot as flipRoP6Pivot, freshCflClipState, intersectCflBox as intersectRoP6Box, paintCflBlit as paintRoP6Blit, popCflClip as popRoP6Clip, pushCflClip as pushRoP6Clip, scaleCflSize as scaleRoP6Size, setCflViewBox as setRoP6ViewBox } from '../../../src/platform/primitives/cfl-draw.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
async function withStrictPolicyAsync(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-render.test.js ---
await __suiteDescribe("rop6-render", async () => {
/** Pack-6 render proofs: blit rules, sprite records, text layout — all driven
 *  by REAL shipped bytes and verified by SAMPLED PIXELS on a software raster,
 *  not by asserting the model back to itself.
 *
 * Owns ONLY this file. Reads (never writes) staged art under public/assets6.
 * Addresses/rules: `.analysis/rop6/audit/K-draw.md`.
 */

const freshRoP6ClipState = () => freshCflClipState('single');

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const STAGED = path.join(ROOT, 'public', 'assets6');

// ---------------------------------------------------------------------------
// A small axis-aware software raster. Supports integer translate, ±1 scale
// (flip) about a pivot, and 1:1 / nearest image blits of {width,height,rgba}
// sources, straight-alpha `source-over` and additive `lighter`, and pixel
// sampling. fillText/fillRect lay down real pixels so geometry can be
// PROVEN by sampling, not counting.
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
    if (state.composite === 'lighter') { // additive: premult sum, alpha saturates
      const loa = Math.min(1, sa + da);
      if (loa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
      for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round(Math.min(255, src[k] * sa + data[idx + k] * da) / loa);
      data[idx + 3] = Math.round(loa * 255);
      return;
    }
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
    set globalCompositeOperation(v) { if (v !== 'source-over' && v !== 'lighter') throw new Error(`raster composite unhandled: ${v}`); state.composite = v; },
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

test('guards: PackError text errors carry code and Error prototype', () => {
  const e = new PackError('ROP6_TEXT', 'x');
  assert.ok(e instanceof Error);
  assert.equal(e.name, 'PackError');
  assert.equal(e.code, 'ROP6_TEXT');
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
  assert.throws(() => parseRoP6Field(new Uint8Array(4), 0), (e) => e instanceof PackError && e.code === 'ROP6_FIELD' && e.kind === 'short');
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
  assert.equal(roP6FadeLayerOp(g), null, 'done fade-IN paints nothing');
  // PG6-11: completed fade-OUT (flag===2, level===100) holds opaque cover until fade-in clears it (@T 0x1b18e0).
  const heldOp = roP6FadeLayerOp(f);
  assert.ok(heldOp && heldOp.alpha === 100 && heldOp.css === 'rgb(0,0,0)', 'done fade-OUT holds level 100 cover');
  let cleared = beginRoP6Fade(inRec, f);
  while (!cleared.done) cleared = stepRoP6Fade(cleared);
  assert.equal(roP6FadeLayerOp(cleared), null, 'fade-in after fade-out hold collapses cover back to null');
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
  for (let i = 0; i < ROP6_QTE_TIMING.appearCuts; i += 1) m.tick(null); // 9-cut appear -> current
  assert.equal(m.state.pos, 0, 'marker waits until CURRENT begins after 9-cut appear');
  m.tick(null);
  assert.equal(m.state.pos, 100, 'tick after appear runs first CURRENT move (pos += step*dir)');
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
  assert.equal(m.verdict(), 0, 'ResultCommon holds for 30 frames before verdict resolves');
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold - 1; i += 1) m.tick(null);
  assert.equal(m.verdict(), 0, 'still holding at frame 29');
  m.tick(null);
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, 'press inside window = 1 after 30f ResultCommon hold');
  // and the FAIL leg, on a fresh model:
  const m2 = createRoP6QteModel(spec, { bound: 1000, step: 100, start: 900, span: 50, cx: 640, cy: 384, radius: 50 });
  for (let i = 0; i < ROP6_QTE_TIMING.appearCuts + 3; i++) m2.tick(null);
  assert.equal(m2.state.inWindow, false, 'pos 300 outside [900,950]');
  m2.tick({ press: true });
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) m2.tick(null);
  assert.equal(m2.verdict(), ROP6_QTE_VERDICT.lose, 'press outside = 2 after 30f hold (@0x1a7894)');
  // refused normalization = alive forever, never a silent win/loss:
  const m3 = createRoP6QteModel(spec, {});
  for (let i = 0; i < 200; i++) m3.tick(null);
  m3.tick({ press: true });
  assert.equal(m3.verdict(), 0, 'REFUSED BY NAME window math stays inert (@0x1a7b78 vstr/ldr mix)');
});

test('PG6-12 sprite: link selector 0/2/6 blend modes & rot pivot cleanly around frame origin', () => {
  const fxOverlay = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x15, selector: 6, amount: 75, rot: 45 }, { layerFlip: false });
  assert.equal(fxOverlay.blend, 'overlay');
  assert.equal(fxOverlay.blendAlpha, 75);
  assert.equal(fxOverlay.rot, 45);
  const fxScreenFlip = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x15, selector: 2, amount: 50, rot: 30 }, { layerFlip: true });
  assert.equal(fxScreenFlip.blend, 'screen');
  assert.equal(fxScreenFlip.blendAlpha, 50);
  assert.equal(fxScreenFlip.rot, -30, 'layerFlip negates linked rot angle');
  const fxMul = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x11, selector: 0, amount: 60 }, {});
  assert.equal(fxMul.blend, 'multiply');
  assert.equal(fxMul.blendAlpha, 60);

  const fakeParsed = {
    frames: [{
      linkIdx: 0,
      parts: [{ dx: 12, dy: 8, image: 0, flip: 0, link: 0 }],
    }],
  };
  const desc = describeRoP6Frame(fakeParsed, 0, {
    pt: { x: 100, y: 200 },
    images: new Map([[0, { w: 10, h: 10 }]]),
    fx: fxScreenFlip,
  });
  const p0 = desc.parts[0];
  assert.deepEqual({ x: p0.x, y: p0.y, originX: p0.originX, originY: p0.originY, rot: p0.fx.rot, blend: p0.fx.blend }, {
    x: 112, y: 208, originX: 100, originY: 200, rot: -30, blend: 'screen',
  });
  const ops = [];
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    translate(x, y) { ops.push(['translate', x, y]); },
    rotate(rad) { ops.push(['rotate', Math.round(rad * 1000) / 1000]); },
    scale(x, y) { ops.push(['scale', x, y]); },
    drawImage() { ops.push(['draw', this.globalCompositeOperation, this.globalAlpha]); },
  };
  paintRoP6Frame(ctx, desc, { image: () => ({ w: 10, h: 10 }) });
  assert.ok(ops.some((o) => o[0] === 'translate' && o[1] === 100 && o[2] === 200), 'pivots at pt originX/Y');
  assert.ok(ops.some((o) => o[0] === 'rotate' && o[1] !== 0), 'rotates part transform');
  assert.ok(ops.some((o) => o[0] === 'draw' && o[1] === 'screen' && o[2] === 0.5), 'applies selector blend + blendAlpha');
});

test('PG6-30 qte timing: appearCuts=9, paused freezes, plan cut/hold progress through ResultCommon', () => {
  assert.deepEqual({ ...ROP6_QTE_TIMING }, { set: 225, appearMotion: 16, appearCuts: 9, resultHold: 30 });
  let isPaused = false;
  const spec = { kind: 'timing', stepSrc: 50, startSrc: 200, spanSrc: 300, win: 1, lose: 2 };
  const m = createRoP6QteModel(spec, { surfaceW: 1280, surfaceH: 768, cx: 640, cy: 384, paused: () => isPaused });
  const cuts = [];
  for (let i = 0; i < 9; i += 1) {
    m.tick({ press: true }); // press during appear is ignored without advancing frames
    const p = m.tick(null);
    cuts.push(p[1].cut ?? -1);
  }
  assert.deepEqual(cuts.slice(0, 8), [1, 2, 3, 4, 5, 6, 7, 8], 'appear cuts track 1..8 and ignore presses');
  assert.equal(m.state.phase, 1, 'transitions to CURRENT after 9 cuts');
  isPaused = true;
  m.tick(null);
  assert.equal(m.state.frozen, 1, 'paused freezes CURRENT');
  isPaused = false;
  m.tick(null);
  assert.equal(m.state.pos, 50);
  m.tick({ press: true });
  assert.equal(m.state.phase, 3, 'outside press enters fail ResultCommon hold');
  for (let i = 1; i < 30; i += 1) {
    const p = m.tick(null);
    assert.equal(p[1].hold, i);
    assert.equal(m.verdict(), 0);
  }
  m.tick(null);
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose);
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
  const { planRoP6Scene, paintRoP6Scene } = await import("../../../src/packs/rop6/render/scene.js");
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
});

// --- tests/rop6-resume.test.js ---
await __suiteDescribe("rop6-resume", async () => {
/** [p6-RS] RS1 proofs: what the device saves as the resume position and what
 *  Continue restores (record .analysis/rop6/audit/RS1-resume.md).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - GameUtilSave::SaveDData @0x1efe64 writes the Map singleton's [Map+8]
 *    (the current map, @0x1eff7a/@0x1eff7c) and [Map+0xc] (the inner-field
 *    parent, -1 otherwise, @0x1eff8c/@0x1eff8e) as 2 x Int32ToByte_LE;
 *    LoadDData @0x1f0260 restores them (@0x1f0398/@0x1f03b2). No script PC,
 *    no def offset, no camera, no armed slot is saved.
 *  - Both Continue legs call StartGame(newGame 0) (EpisodeMenu @0x1d9a10,
 *    MainMenu @0x1e2d4e): no map arm (@0x1c8ea0-a2), Load case 1 restores
 *    the D file, SetIngameState(5) -> LoadIngameState @0x1c8cfe ->
 *    Map::ShowField @0x1c9084 shows Map+8 and arms ITS band, then
 *    RunMapFirstScript(0) @0x1c90d6 fires the band script.
 *  So a game saved on map 20 resumes ON MAP 20 at band 20000 — never on
 *  map 1, and never at the port's saved block.
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups; no verdict is resolved by the harness (trap #4).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
// [p6-ID] the record FILE for a map id comes from the ONE resolver (0.bin
// child index i carries map id ids[i]; index != id from 312).
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};

/** A fresh boot per walk: the loop plays on the BOOT's store (the app passes
 *  the resumed store to createRoP6Boot), so a reload = a new boot over the
 *  restored store, exactly like app.js's resume hunk. */
const boot = (gs = null) => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, ...(gs ? { gameSwitch: gs } : {}) });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

/** The player's hands: text / choice row 0 / popups. Never a verdict. */
function drive(loop, { max = 4000, until = null } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (until && until(r)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

/** The app's play creation: field 1 shown up front, the frontier resident. */
function hostLoop(b, opts = {}) {
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, ...opts });
  for (const m of [0, ...(opts.preload ?? [])]) loop.preloadFieldBytes(field(m), m);
  const lf = loop.loadFieldBytes(field(1), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
}

/** REAL PLAY to a save on map 20: mission row 24's Start (SET_16 row 24 word
 *  +8 = 1020, the TRUE arm) fires 1020 raw, its ChangeMap(20) crosses to map
 *  20 at the scene end, the band 20000 runs and its op114 autosaves there. */
async function mintMap20() {
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage, preload: [20] });
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 24 });
  assert.equal(se.refusal, null, 'row 24 arms (type-0 row)');
  assert.equal(se.goal.firstScript, 1020, 'SET_16 row 24 word+8 = 1020');
  const mf = loop.mapFirstScript();
  assert.deepEqual({ fired: mf.fired, via: mf.via }, { fired: 1020, via: 'map-first-slot' }, 'the slot fires RAW');
  const r = drive(loop);
  assert.equal(r.status, 'done', `the map-20 hub drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.fieldState().fieldNo, 20, 'the play is ON MAP 20');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the band’s op114 autosaved on map 20');
  return { b, storage, loop };
}

test('rs: the D-tail Map leg is 8 bytes = 2 x i32LE [Map+8][Map+0xc] (SaveDData @0x1eff7c/@0x1eff8e); decode is fail-closed', () => {
  assert.equal(ROP6_MAP_TAIL_BYTES, 8);
  const enc = rop6EncodeMapTail({ id: 20, sub: -1 });
  assert.deepEqual([...enc], [0x14, 0, 0, 0, 0xff, 0xff, 0xff, 0xff], 'Int32ToByte_LE x2: 20 then -1');
  assert.deepEqual(rop6DecodeMapTail(enc), { id: 20, sub: -1 });
  assert.deepEqual(rop6DecodeMapTail(rop6EncodeMapTail({ id: 169, sub: 4 })), { id: 169, sub: 4 }, 'an inner-field pair round-trips verbatim');
  assert.deepEqual(rop6DecodeMapTail(rop6EncodeMapTail({ id: -0x80000000, sub: 0x7fffffff })), { id: -0x80000000, sub: 0x7fffffff }, 'the i32 extremes');
  assert.throws(() => rop6EncodeMapTail({ id: 1.5, sub: -1 }), /map tail id 1.5 is not an i32/);
  assert.throws(() => rop6EncodeMapTail({ id: 2 ** 31, sub: -1 }), /is not an i32/);
  assert.throws(() => rop6EncodeMapTail(null), /map tail id undefined/);
  assert.equal(rop6DecodeMapTail(new Uint8Array(7)), null, 'short -> null');
  assert.equal(rop6DecodeMapTail(new Uint8Array(9)), null, 'long -> null');
  assert.equal(rop6DecodeMapTail([1, 2, 3, 4, 5, 6, 7, 8]), null, 'not bytes -> null');
});

test('rs: the envelope carries `map`; a pre-RS envelope and a corrupt leg both read map = null (never a throw)', () => {
  const gs = createRoP6GameSwitch();
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, { map: { id: 20, sub: -1 } }));
  assert.equal(env.map, 'FAAAAP////8=', 'base64 of the 8 native bytes');
  assert.deepEqual(installRoP6Save(env).map, { id: 20, sub: -1 });
  const old = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, {}));
  assert.equal('map' in old, false, 'no leg passed -> no key (a pre-RS writer)');
  assert.equal(installRoP6Save(old).map, null, 'a pre-RS envelope installs with map null');
  assert.equal(installRoP6Save({ ...env, map: 'FAAAAP//' }).map, null, '6 bytes -> null');
  // [p6-INV] V-K-INV must-fix: an `inv` with illegal base64 fails closed like map/vars (null = fresh-empty), never a throw
  assert.equal(installRoP6Save({ ...env, inv: '....' }).inv, null, 'illegal base64 inv -> null, no throw');
  assert.equal(installRoP6Save({ ...env, inv: 'AAAA' }).inv, null, 'a short inv -> null');
  assert.equal(installRoP6Save({ ...env, map: '!!!!' }).map, null, 'bad base64 -> null, no throw');
  const st = memStorage();
  assert.deepEqual(readRoP6Save(st).map, null, 'no save -> map null');
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(env));
  assert.deepEqual(readRoP6Save(st).map, { id: 20, sub: -1 }, 'readRoP6Save passes the leg through');
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(old));
  const r = readRoP6Save(st);
  assert.ok(r.gs, 'the old envelope still LOADS (flags, A file)');
  assert.equal(r.map, null, '...with no Map leg (the host names the legacy resume)');
});

test('rs: REAL PLAY on map 20 autosaves the Map leg {20,-1}; the device Continue on a FRESH loop shows map 20 and fires band 20000; a field tap there fires in band 20000', async () => {
  const { b, storage, loop } = await mintMap20();
  assert.deepEqual(loop.mapTail(), { id: 20, sub: -1 }, 'Map+8 = 20 (ChangeMap @0x1b022c), Map+0xc = -1');
  assert.deepEqual(loop.lastSave.map, { id: 20, sub: -1 }, 'the op114 write carried the leg');
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 20, sub: -1 }, 'the envelope on disk carries [Map+8, Map+0xc]');
  // A reload: a NEW boot + loop over the restored store, field 1 shown up
  // front (the app's play creation), map 20 resident (the app warms it).
  void b;
  const b2 = await boot(saved.gs);
  const loop2 = hostLoop(b2, { storage, preload: [20] });
  assert.equal(loop2.fieldState().fieldNo, 1, 'before Continue the port shows field 1 (the HT finding’s symptom)');
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 20000, 'RunMapFirstScript fires the BAND of the saved map (slot -1 -> RunEventScript(0,0) + [Event+4])');
  assert.equal(c.via, 'map-first-band', 'the band leg (slot -1), not a slot');
  assert.equal(c.fieldNo, 20, 'Map::ShowField showed Map+8 = 20');
  assert.equal(c.band, 20000, 'the shown record’s band (+0x20) armed while unlocked');
  assert.deepEqual(loop2.fieldSwap(), { fieldNo: 20, band: 20000 }, 'the ShowField swap is observable');
  assert.equal(loop2.block, 20000);
  const r = drive(loop2);
  assert.equal(r.status, 'done', 'the band drains by player verbs');
  const objs = loop2.fieldState().objects;
  assert.ok(objs.length >= 1, `map 20 carries eventables (${objs.length})`);
  const t = loop2.fieldTap({ objectId: objs[0].uid });
  assert.equal(t.fired, 20000 + objs[0].scriptNo, 'a field tap THERE adds the RESTORED band 20000 (map 1’s 2000 is gone)');
});

test('rs: Continue fires the saved MAP’s band, never the port’s saved block — a 2013 autosave on map 1 resumes at hub 2000', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage });
  loop.startEpisode({ epiNum: 0, goalIdx: -1 }); // entry-new's FALSE arm: hub map 1 (@0x1c79ca-da), slot -1
  loop.startBlock(2013);
  drive(loop, { until: () => loop.lastSave && loop.lastSave.saved });
  assert.equal(loop.lastSave.block, 2013, 'op114 at 2013@1 autosaved');
  const saved = readRoP6Save(storage);
  const pos = JSON.parse(new TextDecoder().decode(saved.vm));
  assert.equal(pos.block, 2013, 'the port position blob says 2013 (the legacy resume target)');
  assert.deepEqual(saved.map, { id: 1, sub: -1 }, 'Map+8 = 1 (the hub arm), Map+0xc = -1');
  const loop2 = hostLoop(await boot(saved.gs), { storage });
  const c = loop2.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, fieldNo: c.fieldNo, band: c.band }, { fired: 2000, fieldNo: 1, band: 2000 },
    'the device re-shows map 1 and fires ITS band 2000 — no script position is in the D file');
});

test('rs: continueSaved refuses BY NAME what the port cannot show, holds for a missing record, and restoreOnly only restores Map+8', async () => {
  const b = await boot();
  const loop = hostLoop(b);
  assert.equal(loop.continueSaved(null).refusal, 'rop6-continue-no-map-tail');
  assert.equal(loop.continueSaved({ id: 3 }).refusal, 'rop6-continue-no-map-tail');
  assert.match(loop.continueSaved({ id: 20, sub: 4 }).refusal, /^rop6-continue-inner-field-unmodelled:20\/4 /);
  assert.match(loop.continueSaved({ id: -1, sub: -1 }).refusal, /^rop6-continue-map-negative:-1 /);
  assert.deepEqual(loop.mapTail(), { id: -1, sub: -1 }, 'refusals leave Map+8 alone (unarmed: -1, Map::Init @0x1c780e)');
  const p = loop.continueSaved({ id: 20, sub: -1 });
  assert.deepEqual(p, { pending: true, map: 20 }, 'record 20 not resident -> pending (the host lands the fetch)');
  assert.equal(loop.fieldState().fieldNo, 1, 'nothing showed yet');
  assert.deepEqual(loop.mapTail(), { id: 20, sub: -1 }, 'but Map+8 is restored (LoadDData ran)');
  const ro = loop.continueSaved({ id: 1, sub: -1 }, { restoreOnly: true });
  assert.deepEqual(ro, { restored: true, map: 1, resident: true }, 'restoreOnly: the shown field 1 counts as resident');
  loop.preloadFieldBytes(field(20), 20);
  const c = loop.continueSaved({ id: 20, sub: -1 });
  assert.equal(c.fired, 20000, 'once resident the same tail fires the band');
});

test('rs: every save write carries the Map leg (op114 autosave, manual save, doSave) and loadManual re-shows the SAVED map', async () => {
  const { b, storage, loop } = await mintMap20();
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'op114');
  const m = loop.saveManual({ netOk: true });
  assert.equal(m.saved, true);
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'the manual Save writes the op114 payload incl. the leg');
  assert.equal(loop.doSave({ via: 'rs-test' }).saved, true);
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'doSave (the DC flush) carries it too');
  // The in-game Load (Load case 1 + state 6 ShowField): a fresh loop on map 1
  // loads the store and the re-show is map 20, band 20000.
  void b;
  const loop3 = hostLoop(await boot(), { storage, preload: [20] });
  const ld = loop3.loadManual({ confirm: true });
  assert.equal(ld.loaded, true);
  assert.equal(ld.installed, true);
  assert.equal(ld.firstScript.fired, 20000, 'state 6 ShowField fires the SAVED map’s band');
  assert.equal(loop3.fieldState().fieldNo, 20, 'LoadDData restored Map+8 before the re-show (@0x1f0398)');
});

test('rs: mapTail IS the live Map words: -1 unarmed (Map::Init), then the StartGame arm, then ChangeMap', async () => {
  const b = await boot();
  const loop = hostLoop(b, { preload: [4] });
  assert.deepEqual(loop.mapTail(), { id: -1, sub: -1 }, 'no arm yet: Map::Init @0x1c780e stores -1 (the host’s field-1 show arms nothing)');
  loop.startEpisode({ epiNum: 0, goalIdx: 1 }); // the TRUE arm: Map+8 = 0 (@0x1c79d4-da)
  assert.deepEqual(loop.mapTail(), { id: 0, sub: -1 }, 'the goal arm stores Map+8 = 0');
  loop.mapFirstScript(); // 1011 raw: ChangeMap(4)
  drive(loop, { until: () => loop.fieldState().fieldNo === 4 });
  assert.deepEqual(loop.mapTail(), { id: 4, sub: -1 }, 'ChangeMap(4) -> Map+8 = 4');
});

test('rs: an UNARMED write (a hub-time A-lane save: options/ScreenRate) carries the STORED Map leg forward verbatim, and keeps a pre-RS save legacy — only an armed Map+8 is written', async () => {
  // Save @0x1f0c20 writes the D file only in cases 0/1, whose 4 callers are
  // all in-scene (SetSwitchClear @0x198c96, SetThreadFunc @0x19b9de/@0x19b97e,
  // SaveNetCB @0x1c9eb8); the options/ScreenRate saves pass case 3
  // (@0x1cb9f2 / @0x1cf6d8) and never rewrite the Map words.
  const OPT = [1, 1, 0, 1, 50, 60, 100, 0, 0];
  // (a) a pre-RS envelope on disk stays pre-RS through an unarmed write.
  const st1 = memStorage();
  st1.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, {})));
  const l1 = hostLoop(await boot(), { storage: st1 });
  assert.equal(l1.saveOpt(OPT).saved, true);
  assert.equal('map' in rop6SaveSlotView(JSON.parse(st1.getItem(`${ROP6_SAVE_NS}save`))), false, 'no Map leg is invented (the field-1 show is not Map+8)');
  assert.equal(readRoP6Save(st1).map, null, '...so its Continue stays the named legacy lane');
  // (b) an RS envelope's leg survives an unarmed write verbatim.
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  assert.equal(l2.saveOpt(OPT).saved, true);
  assert.deepEqual(readRoP6Save(st2).map, { id: 20, sub: -1 }, 'the stored [Map+8, Map+0xc] = 20/-1 carried forward');
  // (c) once armed, the live Map+8 is what a write carries.
  l2.startEpisode({ epiNum: 0, goalIdx: -1 }); // the hub arm: Map+8 = 1
  assert.equal(l2.doSave({ via: 'rs-test' }).saved, true);
  assert.deepEqual(readRoP6Save(st2).map, { id: 1, sub: -1 }, 'an armed Map+8 is written');
});

test('rs: ROP6_FIELD_HOLD_FRAMES is 600 guest ticks = ~20 s at SetGameFps(30) (THEATER @0x1923c8) — the port-only overdue-report threshold (P6-C04: it never fires) ([p6-INT5] VD reconciliation: RS kept 300 until VD re-derived; VD1 re-pins 600 x 33 ms = 19.8 s)', () => {
  assert.equal(ROP6_FIELD_HOLD_FRAMES, 600);
  assert.equal(ROP6_FRAME_PERIOD_MS, 33, 'one guest tick = cNixSystem::SetFps 1000/30 (idiv @0x297a5c) = 33 ms');
  assert.equal(ROP6_FIELD_HOLD_FRAMES * ROP6_FRAME_PERIOD_MS, 19800, '600 x 33 ms = 19.8 s');
});

// ---- THEATER blob reader (the stepper suite's PT_LOAD map + THUMB-2 branch decode) ----
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TDV = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
const TSEGS = (() => {
  const phoff = TDV.getUint32(0x1c, true);
  const phentsize = TDV.getUint16(0x2a, true);
  const segs = [];
  for (let i = 0; i < TDV.getUint16(0x2c, true); i += 1) {
    const o = phoff + i * phentsize;
    if (TDV.getUint32(o, true) === 1) segs.push({ va: TDV.getUint32(o + 0x8, true), off: TDV.getUint32(o + 0x4, true), filesz: TDV.getUint32(o + 0x10, true) });
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const s of TSEGS) if (va >= s.va && va + n <= s.va + s.filesz) return Buffer.from(TBIN.subarray(s.off + (va - s.va), s.off + (va - s.va) + n));
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};
const hex = (va, n) => Tat(va, n).toString('hex');
/** THUMB-2 BL / B.W (T4) target at `pc`, or null. */
const branchAt = (pc) => {
  const w1 = Tat(pc, 2).readUInt16LE(0);
  const w2 = Tat(pc + 2, 2).readUInt16LE(0);
  if ((w1 & 0xf800) !== 0xf000 || ((w2 & 0xd000) !== 0xd000 && (w2 & 0xd000) !== 0x9000)) return null;
  const S = (w1 >> 10) & 1;
  let imm = (S << 24) | ((~(((w2 >> 13) & 1) ^ S) & 1) << 23) | ((~(((w2 >> 11) & 1) ^ S) & 1) << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
  if (S) imm -= 1 << 25;
  return (pc + 4 + imm) >>> 0;
};

test('rs: the in-script Load leg that re-shows the restored map (Load + ChangeMap(-1,-1)) is T op118 @0x19b8fc, NOT op115 — SetThreadFunc dispatch re-derived (V-RS mustFix 2)', () => {
  // Level 1: ldrh r7,[cmd] @0x19925a; sub.w r3,r7,#0x3d @0x199284; cmp r3,#0xbf; tbh [pc,r3,lsl #1] @0x19928e (table @0x199292).
  assert.equal(hex(0x19925a, 2), '1788', 'ldrh r7,[r2] @0x19925a (the u16 opcode)');
  assert.equal(hex(0x199284, 4), 'a7f13d03', 'sub.w r3,r7,#0x3d @0x199284');
  assert.equal(hex(0x19928e, 4), 'dfe813f0', 'tbh [pc,r3,lsl #1] @0x19928e');
  const level1 = (op) => 0x199292 + 2 * Tat(0x199292 + 2 * (op - 0x3d), 2).readUInt16LE(0);
  assert.deepEqual([114, 115, 116].map(level1), [0x199526, 0x199526, 0x199526], 'ops 114-116 enter the shared leg @0x199526');
  assert.deepEqual([117, 118].map(level1), [0x199858, 0x199858], 'ops 117/118 enter @0x199858 (u8 operand fetch)');
  assert.equal(branchAt(0x199862), 0x198d9c, '@0x199858 fetches the u8 operand (bl 0x198d9c @0x199862) into ip ...');
  assert.equal(hex(0x19986a, 4), '844660e6', '... mov ip,r0 @0x19986a; b 0x199530 @0x19986c (the shared level 2)');
  // Level 2 @0x199530: sub.w r3,r7,#0x3e; cmp r3,#0xbe; adr r1,#8 (= 0x199544); ldr.w r2,[r1,r3,lsl #2]; add r1,r2; bx r1.
  assert.equal(hex(0x199530, 4), 'a7f13e03', 'sub.w r3,r7,#0x3e @0x199530');
  assert.equal(hex(0x19953a, 10), '02a151f8232011440847', 'adr r1,#8; ldr.w r2,[r1,r3,lsl #2]; add r1,r2; bx r1 @0x19953a');
  const level2 = (op) => (0x199544 + Tat(0x199544 + 4 * (op - 0x3e), 4).readUInt32LE(0)) & ~1;
  assert.equal(level2(115), 0x19b9ac, 'op115 -> 0x19b9ac');
  assert.equal(level2(118), 0x19b8fc, 'op118 -> 0x19b8fc');
  // op115 @0x19b9ac: Load(save, 1, -1, -1) and return — no ChangeMap, no loading view.
  assert.equal(hex(0x19b9b0, 6), '4ff0ff320121', 'mov.w r2,#-1; movs r1,#1 @0x19b9b0-b4');
  assert.equal(hex(0x19b9ba, 2), '1346', 'mov r3,r2 @0x19b9ba');
  assert.equal(branchAt(0x19b9bc), 0x1f0d08, 'bl GameUtilSave::Load @0x19b9bc');
  assert.equal(branchAt(0x19b9c0), 0x199270, 'b.w the common return @0x19b9c0 (nothing else)');
  // op118 @0x19b8fc: ShowLoadingView; Load(save, 2, [GS+0xa], ip); ChangeMap(-1,-1) unless the IE slot is null; CloseLoadingView.
  assert.equal(branchAt(0x19b90a), 0x18fce0, 'bl cGameManager::ShowLoadingView @0x19b90a');
  assert.equal(hex(0x19b912, 2), '0221', 'movs r1,#2 @0x19b912 (Load case 2)');
  assert.equal(hex(0x19b928, 4), '92f90a20', 'ldrsb.w r2,[r2,#0xa] @0x19b928 ([GS+0xa], the episode)');
  assert.equal(branchAt(0x19b92c), 0x1f0d08, 'bl GameUtilSave::Load @0x19b92c');
  assert.equal(hex(0x19b938, 8), '20b14ff0ff310a46', 'cbz r0 @0x19b938; mov.w r1,#-1; mov r2,r1 (map = sub = -1)');
  assert.equal(branchAt(0x19b940), 0x1b020c, 'bl IngameEvent::ChangeMap(-1,-1) @0x19b940');
  assert.equal(branchAt(0x19b946), 0x18fd40, 'bl cGameManager::CloseLoadingView @0x19b946');
  // The port's opcode table agrees, and neither op ships a command.
  assert.equal(ROP6_OPCODES[115].g2, '0x19b9ac');
  assert.equal(ROP6_OPCODES[118].g2, '0x19b8fc');
  assert.deepEqual([ROP6_OPCODES[115].cnt, ROP6_OPCODES[118].cnt], [0, 0], 'op115 and op118 ship 0 commands');
});

/** [p6-RS] V-RS mustFix 1: the hold in WALL time. The merged host's display
 *  loop (app.js frame(): `due = rop6TkStepper.step(ts)`, then one
 *  rop6TkTickBody -> play.tick() per granted tick, with the loop's clock =
 *  createRoP6TickClock) driven at `hz` from rAF-like timestamps, over REAL
 *  play: row 24's Start fires 1020 raw, whose ChangeMap(20) owes the ShowField
 *  moment at once; map 20's record never lands, so the moment holds; after
 *  ROP6_FIELD_HOLD_FRAMES ticks it is reported overdue (and still fires
 *  nothing). Returns the display-clock times of the first held tick and the
 *  report. */
async function holdUnderStepper(hz) {
  const loop = hostLoop(await boot(), { now: createRoP6TickClock().now });
  assert.equal(loop.startEpisode({ epiNum: 0, goalIdx: 24 }).refusal, null);
  assert.equal(loop.mapFirstScript().fired, 1020, 'row 24 fires 1020 raw');
  const stepper = createRoP6Stepper();
  let first = null;
  let ticks = 0;
  for (let f = 0; f < 100000; f += 1) {
    const ts = 1000 + (f * 1000) / hz;
    const due = stepper.step(ts);
    for (let i = 0; i < due; i += 1) {
      const r = loop.tick();
      ticks += 1;
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      if (r.holdField === 20 && !first) first = { ts, tick: ticks, frames: r.holdFrames };
      if (r.status === 'seam' && r.refusal && r.refusal.kind === 'load') {
        return { first, report: { ts, tick: ticks, map: r.holdField, frames: r.holdFrames, name: r.refusal.name }, path: loop.crossState().path, staleFires: loop.crossState().staleFires, arm: loop.ingameArm() };
      }
      assert.ok(r.status !== 'done' && r.status !== 'seam' && r.status !== 'refused', `the walk holds before it ends (${r.status} at ${r.block})`);
    }
  }
  throw new Error(`no overdue report at ${hz} Hz`);
}

test('rs: [P6-C04] a ShowField moment whose record never lands is REPORTED overdue after 600 guest ticks = 19.8 s of WALL time at 30 / 60 / 120 / 144 Hz under the TK stepper, and fires NOTHING (no stale band, the arm still owed)', async () => {
  const expectMs = ROP6_FIELD_HOLD_FRAMES * ROP6_FRAME_PERIOD_MS; // 19800
  for (const hz of [30, 60, 120, 144]) {
    const h = await holdUnderStepper(hz);
    assert.ok(h.first, `${hz} Hz: the owed ShowField moment for map 20 holds (record absent)`);
    assert.equal(h.first.frames, 1, `${hz} Hz: the hold is observed from its first tick`);
    assert.deepEqual({ map: h.report.map, name: h.report.name, frames: h.report.frames }, { map: 20, name: 'rop6-field-load-timeout:20:record', frames: ROP6_FIELD_HOLD_FRAMES + 1 }, `${hz} Hz: reported on held tick 601`);
    assert.equal(h.report.tick - h.first.tick, ROP6_FIELD_HOLD_FRAMES, `${hz} Hz: exactly ${ROP6_FIELD_HOLD_FRAMES} ticks separate the first held tick and the report`);
    assert.deepEqual(h.path, ['map-first-slot:1020'], `${hz} Hz: nothing fired after 1020`);
    assert.equal(h.staleFires, 0, `${hz} Hz: no record-less fire`);
    assert.equal(h.arm, 1, `${hz} Hz: the moment is still owed`);
    const wall = h.report.ts - h.first.ts;
    assert.ok(Math.abs(wall - expectMs) <= 1000 / hz + 1e-6, `${hz} Hz: the report came ${wall.toFixed(1)} ms of display-clock time after the first held tick = ${expectMs} ms within one display frame (${(1000 / hz).toFixed(1)} ms)`);
  }
});

// [p6-INT3] RB x RS: RB's lifecycle leg (PH-14) writes "exactly what an op114
// opening that block writes" — and every op114 write carries RS's D-tail Map leg.
// Without the leg, a hide-time save turned the next Continue into the named
// legacy lane (rop6ResumeLane legacy:no-map-tail) and resumed the saved BLOCK.
test('int3: RB\'s lifecycle save carries the Map leg — armed (the live Map+8) and unarmed (the STORED words carried forward)', async () => {
  // (a) armed: play on map 20 (op114 saved there), a field tap fires a band-20000
  // block, the page hides: the block-START write carries {20,-1}.
  const { storage, loop } = await mintMap20();
  const objs = loop.fieldState().objects;
  const t = loop.fieldTap({ objectId: objs[0].uid });
  assert.equal(t.fired, 20000 + objs[0].scriptNo, 'a block fired after the op114 save');
  const ls = loop.lifecycleSave({ via: 'int3-test' });
  assert.equal(ls.saved, true, `the lifecycle leg wrote the block START (${JSON.stringify(ls)})`);
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal(JSON.parse(new TextDecoder().decode(Uint8Array.from(Buffer.from(env.vm, 'base64')))).via, 'lifecycle', 'the stored position is the lifecycle write');
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'the lifecycle write carries [Map+8 = 20, Map+0xc = -1]');
  // (b) unarmed: a fresh process over an RS envelope on map 20 starts a block
  // (no ChangeMap yet, Map+8 unarmed): the write carries the stored words forward.
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  l2.startBlock(2009);
  l2.tick();
  assert.deepEqual(l2.mapTail(), { id: -1, sub: -1 }, 'nothing armed Map+8 in this process');
  const ls2 = l2.lifecycleSave({ via: 'int3-test' });
  assert.equal(ls2.saved, true, `the lifecycle leg wrote (${JSON.stringify(ls2)})`);
  assert.deepEqual(readRoP6Save(st2).map, { id: 20, sub: -1 }, 'the stored Map leg is carried forward verbatim (mapLegForWrite\'s rule)');
});

// [p6-INT3] CT x RS: the device Continue's LoadDData restores the countdown from
// the same D file as the Map words (LoadTimerData @0x1b3a90 inside LoadDData
// @0x1f0378). The host (app.js rop6RsFire / the episode restore) loads the carry
// on the device lane; this pins the loop-level composition it relies on: the
// ShowField moment's band fire pauses the restored slot but never clears it, and
// the HUD's first draw resumes it to its RAW expiry fire.
test('int3: a countdown carry loaded on the device Continue survives the ShowField band fire, resumes with the HUD and fires its script RAW', () => withStrictPolicyAsync(async () => {
  const CARRY = { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] };
  // RS's proven map-20 Continue (REAL play saved there; the reload = a new boot over the
  // restored store, map 20 resident), with the countdown carry loaded first like the host.
  const { storage } = await mintMap20();
  const saved = readRoP6Save(storage);
  const loop = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  assert.deepEqual(loop.timerLoad(CARRY), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, 'LoadTimerData: whole seconds, paused');
  const c = loop.continueSaved(saved.map);
  assert.equal(c.fired, 20000, 'the device continue fired map 20\'s band');
  const s0 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s0.armed, paused: s0.paused, totalMs: s0.totalMs }, { armed: true, paused: true, totalMs: 6000 }, 'the band fire paused the restored slot and kept it');
  const r = drive(loop);
  assert.equal(r.status, 'done', 'the band drains by player verbs');
  assert.equal(loop.timerHudDraw().resumed, true, 'the HUD\'s first draw resumes it (@0x1af7a2)');
  let fired = null;
  for (let n = 0; n < 400 && !fired; n += 1) { loop.tick(); fired = loop.timerState().fired; if (!fired) loop.timerHudDraw(); }
  assert.ok(fired && fired.script === 340015, `the restored countdown expires and fires 340015 (${JSON.stringify(fired)})`);
  assert.ok(loop.crossState().path.includes('timer:2:340015'), 'RAW, from slot 2');
}));

// [p6-INT3] TL x RS: TL's lane continues the save its wrong path writes (the 8356 bad
// end's op116 autosave at the fired leg 8398, inside the map-8 interrogation) and pinned
// the PRE-RS resume: the saved block, whose first talent op (8398[1] op146) finds no
// form and stops BY NAME (rop6-talent-no-form, TL1 §6; TL's own rop6-talent-ui test
// models Continue as readPosition -> startBlock). RS's device Continue never resumes the
// saved block: LoadDData restores Map+8 (@0x1f0398) and the state-5 ShowField fires that
// map's BAND (RunMapFirstScript @0x1c90d6).
// [p6-INT5] TLC F1: the op116 write is A-only on device (Save case 2 @0x1f0cb0, no D
// write), so it carries the STORED Map leg forward — never the live Map+8. The INT3
// flow ran on fresh storage (no stored leg), which TLC turns into map = null; the
// device-true flow always has an earlier op114 (no player reaches map 8's
// interrogation without one), so this seeds the last op114's envelope first (map
// {1,-1}, the SET_15 episode 0 hub the intent arms below). TL's harness enters 8350
// caller-named (?block=8350&offset=8000, no ChangeMap), so the live Map+8 is the one
// the hub Continue's intent armed first (app.js rop6HubContinue -> startEpisode({
// episode }): SET_15 episode 0's hub map 1, RS-F6) — and the op116 carries the same
// {1,-1} as the STORED leg (stored-vs-live discrimination is TLC's own suite).
// Composed, as the host runs them: the save this play writes continues the
// DEVICE way (map 1's band shows map 21, whose band runs to done — no interrogation
// resumes, so no talent op runs without its form); the same envelope without its Map
// leg (what this play wrote before RS) takes the legacy lane and keeps TL's named stop.
async function tlWrongPathBadEndSave() {
  const storage = memStorage();
  // [p6-INT5] the last op114's envelope (device-true seed; TLC F1 carries its Map leg forward through the op116)
  // [P6-C09] that op114 envelope is episode 0's D file (the hub Continue intent below arms episode 0, so the
  // op116's K lane names episode 0 and the stored Map leg it carries forward is d_000's).
  const seedGs = createRoP6GameSwitch();
  seedGs.setCurEpisodeIdx(0);
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(seedGs, new Uint8Array(0), 1, { map: { id: 1, sub: -1 } })));
  const loop = hostLoop(await boot(), { storage, talentUi: true });
  assert.equal(loop.startEpisode({ episode: 0 }).hubMap, 1, 'the hub Continue intent arms SET_15 episode 0\'s hub map 1 (RS-F6)');
  assert.equal(loop.loadDefOffset(8000, false), null, 'TL\'s caller-named mid-band entry: offset 8000 (8482[1] op74) ...');
  assert.equal(loop.startBlock(8350).status, 'running', '... then 8350, with no ChangeMap');
  const KEY_WRONG = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 }; // TL1 §4, by each question's TRUE-leg script
  let cur = null;
  for (let i = 0; i < 40000 && !(loop.lastSave && loop.lastSave.saved); i += 1) {
    const r = loop.tick();
    assert.ok(!['refused', 'seam', 'done'].includes(r.status), `the wrong path plays on (${r.status} ${JSON.stringify(r.refusal ?? null)})`);
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open' && KEY_WRONG[cur.T] !== undefined) {
      loop.talentPress(KEY_WRONG[cur.T]);
      cur.pressed = true;
    }
  }
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  return storage;
}

test('int3: TL x RS — the wrong path\'s bad-end save continues the DEVICE way (the saved Map+8\'s band, never the interrogation block 8398, so no talent op runs without its form); without its Map leg (a pre-RS save) the legacy lane keeps TL\'s named stop', async () => {
  const storage = await tlWrongPathBadEndSave();
  const raw = storage.getItem(`${ROP6_SAVE_NS}save`);
  const saved = readRoP6Save(storage);
  // [P6-C01] the bad-end save is an op116 = Save(2) @0x19b994-0x19b99c
  // (A{3,6} only, no SaveDFile): the stored position rides the D span, so
  // it stays the seeded envelope's (empty) one — the pre-C01 expectation
  // (positioned at 8398) encoded the port's old full-envelope rewrite.
  assert.equal(saved.vm.length, 0, 'the op116 (A-only) save keeps the stored position verbatim (Save(2) writes no D span)');
  assert.deepEqual(saved.map, { id: 1, sub: -1 }, 'the op116 write carries the STORED Map leg {1,-1} forward (TLC F1; the seeded op114 envelope)');
  // (a) the device Continue: a new boot over the restored store, the hub Continue's intent,
  // then RS's continue; map 21's record resident (the host's frontier fetch lands it).
  const loop = hostLoop(await boot(saved.gs), { storage, talentUi: true, preload: [21] });
  loop.startEpisode({ episode: 0 });
  const c = loop.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, via: c.via, map: c.map, band: c.band }, { fired: 2000, via: 'map-first-band', map: 1, band: 2000 }, 'the saved map 1 is shown and ITS band fires — never the saved block 8398');
  const texts = [];
  let r = null;
  for (let i = 0; i < 4000; i += 1) {
    r = loop.tick();
    if ((r.waits || []).includes('text')) {
      const p = loop.published && loop.published.print;
      if (p && p.text) texts.push(String(p.text));
      loop.advanceText();
    }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.equal(r.status, 'done', `the band chain drains by the player's taps — no stop (${JSON.stringify(r.refusal ?? null)})`);
  assert.deepEqual(loop.crossState().path, ['map-first-band:2000', 'map-first:21000'], 'map 1\'s band shows map 21 and its band 21000 runs');
  assert.equal(loop.fieldState().fieldNo, 21, 'the player stands on map 21');
  assert.equal(texts.some((t) => t.indexOf('엔딩 04') >= 0), false, `the bad end does not replay (${texts.length} lines)`);
  assert.equal(loop.talentView().alive, false, 'no Talent form was invented');
  // (b) the same envelope WITHOUT its Map leg: the host's lane is the NAMED legacy one
  // (readRoP6Save().map === null -> legacy:no-map-tail), which resumes the saved block
  // after the same hub Continue intent: TL's named stop, unchanged.
  const env = rop6SaveSlotView(JSON.parse(raw)); // [P6-C09] a v1-shaped (pre-RS) envelope; it migrates at read time
  delete env.map;
  // [P6-C01] a pre-RS envelope's position was written by the old
  // full-envelope saves; model that stored position directly (the op116
  // above no longer writes one — Save(2) @0x19b99c is A-only).
  env.vm = Buffer.from(JSON.stringify({ block: 8398, frame: 0 }), 'utf8').toString('base64');
  const pre = memStorage();
  pre.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(env));
  const legacy = readRoP6Save(pre);
  assert.equal(legacy.map, null, 'a pre-RS envelope reads map = null');
  const lg = hostLoop(await boot(legacy.gs), { storage: pre, talentUi: true });
  lg.startEpisode({ episode: 0 });
  assert.equal(lg.startBlock(JSON.parse(new TextDecoder().decode(legacy.vm)).block).status, 'running');
  let lr = null;
  for (let i = 0; i < 4000; i += 1) {
    lr = lg.tick();
    if ((lr.waits || []).includes('text')) lg.advanceText();
    if (lr.status !== 'running' && lr.status !== 'busy') break;
  }
  assert.equal(lr.status, 'refused', 'the legacy resume stops');
  assert.deepEqual({ name: lr.refusal.name, op: lr.refusal.op, block: lr.refusal.block }, { name: 'rop6-talent-no-form', op: 146, block: 8398 }, 'BY NAME at 8398[1] op146 (TL1 §6)');
  assert.equal(lg.talentView().alive, false, 'no form was invented');
});

test('kinv: Continue restores the carried inventory EXACTLY (LoadDData Item::LoadInven THEATER @0x19e75c from @0x1f03b8; ids verbatim + (b==1)?1:0); absent inv keeps live/loading', async () => {
  // (a) REAL PLAY earns item 1 at 4041 (InsertItem by play) and the REAL manual-save leg writes it.
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage, preload: [20] });
  loop.startBlock(4041);
  const r = drive(loop);
  assert.equal(r.status, 'done', `4041 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  const earned = loop.itemState();
  assert.deepEqual(earned.slots, [1], 'real play holds item 1 (the InsertItem popup fired)');
  // Arm the cursor (the equipped/selected state): the device does NOT persist
  // it (the 27 B span is 9 x (i16 id + u8 flag) only) and resets it on every
  // Continue (Item::InitCursorValue THEATER @0x19e1fc: [0x2a]=0xff, [0x29]=0,
  // [0x28]=0xff, from LoadIngameState case 5 @0x1c8d08).
  const arm = loop.useSpecificItem(1);
  assert.equal(arm.armed, true, 'item 1 arms (held, slotted)');
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the manual save lands');
  const rawEnv = rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal(typeof rawEnv.inv, 'string', 'the envelope carries inv');
  assert.equal(rawEnv.inv.length, 36, '27 B -> 36 chars (the K-PERF F-G6R probe value)');
  const saved = readRoP6Save(storage);
  assert.equal(saved.inv.length, 27, 'the reader passes the 27 native bytes through');
  // (b) reload + device Continue WITH the carry: the same items come back, the arm is reset, the band fires.
  const loop2 = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  assert.deepEqual(loop2.itemState().slots, [], 'a reload starts fresh-empty');
  const c = loop2.continueSaved({ id: 20, sub: -1 }, { inv: saved.inv });
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 20000, 'the saved map’s band fires');
  assert.equal(c.fieldNo, 20, 'Map::ShowField showed Map+8 = 20');
  assert.deepEqual(loop2.itemState().slots, earned.slots, 'THE CARRY: the same items after Continue');
  assert.deepEqual(loop2.itemState().first, earned.first, 'the same first-flags after Continue');
  assert.deepEqual(loop2.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'the arm is RESET on Continue (InitCursorValue), never carried');
  // (c) old saves without inv keep loading: an absent carry keeps the live slots
  // (fresh-empty on a reload; untouched on a same-process Continue — the RS/SF2 keep-live precedent).
  const loop3 = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  const c3 = loop3.continueSaved({ id: 20, sub: -1 });
  assert.equal(c3.fired, 20000, 'a pre-AO envelope (no inv) still fires the band — never a throw');
  assert.deepEqual(loop3.itemState().slots, [], '...with empty slots on a fresh reload');
  const keep = loop.continueSaved({ id: 20, sub: -1 });
  assert.equal(keep.fired, 20000, 'the same-process Continue fires too');
  assert.deepEqual(loop.itemState().slots, [1], '...and keeps the live items (no inv key = no wipe)');
  // (d) restoreOnly (the episode leg) restores Map+8 AND the carry, and resets the cursor.
  const loop4 = hostLoop(await boot(saved.gs), { storage });
  const ro = loop4.continueSaved({ id: 1, sub: -1 }, { restoreOnly: true, inv: saved.inv });
  assert.deepEqual(ro, { restored: true, map: 1, resident: true }, 'restoreOnly: the shown field 1 counts as resident');
  assert.deepEqual(loop4.itemState().slots, [1], 'restoreOnly restores the carry (LoadDData runs before the episode fireStart)');
  assert.deepEqual(loop4.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'restoreOnly resets the arm (case 5 runs on every StartGame(0) Continue)');
});

test('kinv: an A-lane options write carries the stored inv + vars spans forward (OptionMenu case 3 @0x1cb9f2 writes A only — the D file keeps its spans); a pre-AO envelope stays span-less', async () => {
  // Stage a with-items save (map 20, bank slot0 = 5, slot0 item 31 first) and
  // boot fresh over it — the hub ScreenRate/options write must not wipe what
  // the next Continue restores (K-PERF F-G6R's second half).
  const bank = new Int32Array(32); bank[0] = 5;
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  dv.setInt16(0, 31, true); inv[2] = 1;
  for (let s = 1; s < 9; s += 1) { dv.setInt16(s * 3, -1, true); inv[s * 3 + 2] = 0; }
  const st = memStorage();
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 }, vars: bank, inv })));
  const loop = hostLoop(await boot(), { storage: st });
  assert.deepEqual(loop.itemState().slots, [], 'the fresh boot holds nothing live');
  assert.equal(loop.saveOpt([1, 1, 0, 1, 50, 60, 100, 0, 0]).saved, true, 'the options write lands');
  const after = readRoP6Save(st);
  assert.deepEqual(after.map, { id: 20, sub: -1 }, 'the Map leg rides forward (the RS precedent)');
  assert.equal(after.vars[0], 5, 'the script bank rides forward (the D span is untouched by an A-lane write)');
  assert.equal(after.inv.length, 27, 'the Item span rides forward');
  assert.equal(new DataView(after.inv.buffer, after.inv.byteOffset, after.inv.byteLength).getInt16(0, true), 31, 'slot 0 is still item 31');
  // The T37 net-leg shape ({auto:false, via:'net-leg'} — Save(7)+Save(6)
  // @0x19a330-ish, A only) carries the spans forward too (a boot-login
  // exchange over a progress file must not wipe them).
  const stN = memStorage();
  stN.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 }, vars: bank, inv })));
  const loopN = hostLoop(await boot(), { storage: stN });
  assert.equal(loopN.doSave({ auto: false, via: 'net-leg' }).saved, true, 'the net-leg write lands');
  const afterN = readRoP6Save(stN);
  assert.deepEqual(afterN.map, { id: 20, sub: -1 }, 'net-leg: the Map leg rides forward');
  assert.equal(afterN.vars[0], 5, 'net-leg: the script bank rides forward');
  assert.equal(afterN.inv.length, 27, 'net-leg: the Item span rides forward');
  // ...and the carried spans still Continue device-true on a fresh loop.
  const loop2 = hostLoop(await boot(after.gs), { storage: st, preload: [20] });
  const c = loop2.continueSaved(after.map, { inv: after.inv });
  assert.equal(c.fired, 20000, 'the saved map’s band fires');
  assert.deepEqual(loop2.itemState().slots, [31], 'Continue restores the carried-forward span');
  // A pre-AO envelope stays span-less through the same write (never an invented span).
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  assert.equal(l2.saveOpt([1, 1, 0, 1, 50, 60, 100, 0, 0]).saved, true);
  const env2 = rop6SaveSlotView(JSON.parse(st2.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal('inv' in env2, false, 'no inv is invented (a pre-AO writer)');
  assert.equal('vars' in env2, false, 'no bank is invented (a pre-SF2 writer)');
});

// ---------------------------------------------------------------------------
// [P6-C09] THE CONTINUE LEGS OPEN PER-EPISODE D FILES. EpisodeMenu Continue
// loads the SELECTED ROW's file; MainMenu Continue / in-game Load load the
// K-lane episode's file. Native oracle (THEATER, file offset = vaddr).
// ---------------------------------------------------------------------------

test('P6-C09 R1: the Continue legs open per-episode D files (THEATER guest bytes)', () => {
  // EpisodeMenu Continue -> StartGame(new 0, 0, epi = ldr [this+0x278] (the SELECTED row), -1, b6 = 1)
  assert.equal(hex(0x1d99fe, 22), '0122d5f878324ff0ff318de8060000210a46eff71cfa', 'EpisodeMenu @0x1d99fe: movs r2,#1; ldr.w r3,[r5,#0x278]; mov.w r1,#-1; stm sp,{r1,r2}; movs r1,#0; mov r2,r1; bl StartGame');
  // MainMenu Continue -> StartGame(new 0, 0, epi = ldrsh [GS+0xa], -1, b6 = 0)
  assert.equal(hex(0x1e2d3a, 24), '00214ff0ff32e3581b68b3f90a3000920a460191e6f77df8', 'MainMenu @0x1e2d3a: ldrsh r3,[r3,#0xa] = [GS+0xa]; str r2,[sp]; str r1,[sp,#4] (b6 = 0)');
  // StartGame's Load: r1 = sxtb(new ^ 1), r2 = b6 ? uxtb(epi) : 0xff, r3 = -1
  assert.equal(hex(0x1c8eb8, 32), '234b87f00107eab2e3581868b8f1000f00d1ff2279b252b24ff0ff3327f018ff', 'StartGame Load @0x1c8eb8: epi rides only when b6 != 0');
  // Load case 1: InitNonSaveGameData(0); LoadAData(3) (K -> [GS+0xa]); epi != -1 -> SetCurEpisodeIdx(epi); LoadDFile(11, ldrsb [GS+0xa])
  assert.equal(hex(0x1f0dd2, 58), '13 4d 00 21 7d 44 2d 68 28 68 01 92 b3 f7 fd fa 03 21 20 46 ff f7 79 fe 01 9a 53 1c 03 d0 28 68 11 46 b0 f7 8c fb 2b 68 20 46 0b 21 93 f9 0a 20 03 b0 bd e8 30 40 ff f7 00 bb'.replace(/ /g, ''), 'Load case 1 @0x1f0dd2');
  assert.equal(hex(0x1a26c4, 8), '01 46 38 46 fe f7 22 ff'.replace(/ /g, ''), 'LoadKData ends in SetCurEpisodeIdx @0x1a26c8');
  assert.equal(hex(0x1a251a, 4), 'b6f90a10', 'SaveKData stores ldrsh [GS+0xa] @0x1a251a');
  // LoadDData order: GameSwitch payload, script bank, timer, Map words, Item span
  assert.equal(hex(0x1f035c, 4), 'b4f7fcfd', 'GameSwitch::LoadDData @0x1f035c');
  assert.equal(hex(0x1f036a, 4), '9ef76ffc', 'cflScript::LoadScpVariable @0x1f036a');
  assert.equal(hex(0x1f0378, 4), 'c3f78afb', 'EventTimer::LoadTimerData @0x1f0378');
  assert.equal(hex(0x1f0398, 2), 'b860', 'Map+8 @0x1f0398');
  assert.equal(hex(0x1f03b8, 4), 'aef7d0f9', 'Item::LoadInven @0x1f03b8');
});

/** episode 0's real play (map 20, op114 autosave) then episode 1's manual checkpoint with a marker flag */
async function twoEpisodeStore() {
  const { storage, loop } = await mintMap20();
  const se = loop.startEpisode({ epiNum: 1 });
  assert.equal(se.refusal, null, 'episode 1 arms');
  assert.ok(Number.isInteger(se.hubMap), 'episode 1 has a hub map');
  // a marker no script played here reads (the mint plays map 20's band; episode 1 plays nothing)
  loop.gameSwitch().setSwitchEvent(10007, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the case-0 write of episode 1');
  return { storage, loop, hubMap: se.hubMap };
}

test('P6-C09 R2: REAL PLAY — two episodes, two Continue files, each Continue restores its own state', async () => {
  const { storage, hubMap } = await twoEpisodeStore();
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [0, 1], 'both episodes own a D file');
  assert.deepEqual(readRoP6Save(storage, { epi: 0 }).map, { id: 20, sub: -1 }, 'episode 0 keeps its map-20 checkpoint');
  assert.deepEqual(readRoP6Save(storage, { epi: 1 }).map, { id: hubMap, sub: -1 }, 'episode 1 has its own hub checkpoint');
  assert.equal(readRoP6Save(storage).epi, 1, 'the K lane names the last written episode');
  const d1 = JSON.stringify(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)).dFiles.d_001);
  // A reload boots over the K episode's record (the device loads no D file at boot).
  const b2 = await boot(readRoP6Save(storage).gs);
  const loop2 = hostLoop(b2, { storage, preload: [20] });
  assert.equal(loop2.gameSwitch().getSwitchEvent(10007), 1, 'the boot installed the K episode (1) record');
  // EpisodeMenu Continue on row 0 = Load(1, 0): LoadDFile(11, 0) -> GameSwitch::LoadDData of d_000
  const rd0 = readRoP6Save(storage, { epi: 0 });
  assert.equal(rd0.hasD, true);
  const ld = loop2.loadSavedD(rd0.dBytes, { epi: 0 });
  assert.equal(ld.loaded, true, JSON.stringify(ld));
  assert.equal(loop2.gameSwitch().getSwitchEvent(10007), 0, 'episode 1\'s marker is gone: this is episode 0\'s file');
  assert.deepEqual([...loop2.gameSwitch().events], [...rd0.gs.events], 'the whole 0x4e3-byte event table is the file\'s');
  assert.equal(loop2.gameSwitch().epiNum, 0, 'SetCurEpisodeIdx(row) @0x1f0df4');
  const c = loop2.continueSaved(rd0.map, { inv: rd0.inv });
  assert.equal(c.fired, 20000, 'episode 0\'s own map-20 band fires, as the RS map-20 Continue');
  // a later case-0 write rewrites episode 0's file only
  assert.equal(loop2.saveManual({ netOk: true }).saved, true);
  const raw = JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
  assert.equal(JSON.stringify(raw.dFiles.d_001), d1, 'episode 1\'s file is byte-identical');
  assert.equal(raw.epi.n, 0, 'the K lane follows the written episode');
});

test('P6-C09 R3: the lifecycle leg rewrites only its own episode\'s file', async () => {
  const { storage } = await mintMap20();
  const mint = JSON.stringify(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)).dFiles.d_000);
  const loop = hostLoop(await boot(readRoP6Save(storage).gs), { storage, preload: [20] });
  assert.equal(loop.startEpisode({ epiNum: 1 }).refusal, null);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'episode 1 writes d_001');
  loop.startBlock(2009);
  loop.tick(); // the fired block's START snapshot
  const ls = loop.lifecycleSave({ via: 'p6-c09' });
  assert.equal(ls.saved, true, JSON.stringify(ls));
  const raw = JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
  assert.equal(JSON.stringify(raw.dFiles.d_000), mint, 'episode 0\'s file is byte-identical to the mint\'s');
  assert.equal(JSON.parse(Buffer.from(raw.dFiles.d_001.vm, 'base64').toString('utf8')).via, 'lifecycle', 'episode 1\'s file is the lifecycle write');
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [0, 1]);
});

test('P6-C09 R4: loadSavedD refuses a truncated payload by name (live store untouched) and skips an absent file', async () => {
  const { storage } = await mintMap20();
  const rd = readRoP6Save(storage, { epi: 0 });
  const loop = hostLoop(await boot(), { storage });
  const before = [...loop.gameSwitch().events];
  const bad = loop.loadSavedD(rd.dBytes.subarray(0, 10), { epi: 0 });
  assert.equal(bad.loaded, false);
  assert.match(bad.refusal, /^rop6-continue-d-corrupt:/);
  assert.deepEqual([...loop.gameSwitch().events], before, 'a refused payload never half-writes the live store');
  assert.equal(loop.gameSwitch().epiNum, -1, 'and does not move the episode word');
  assert.equal(loop.loadSavedD(new Uint8Array(0)).skip, 'rop6-continue-no-d-file');
  assert.equal(loop.loadSavedD(null).skip, 'rop6-continue-no-d-file');
});

// ---------------------------------------------------------------------------
// [P6-C02] Same-process Continue = Load case 1 @0x1f0dd2 (SP-08): one checkpoint
// install (InitNonSaveGameData(0), the K install, SetCurEpisodeIdx(row), the
// selected D file or InitDData), and StartGame(new=1) = Load case 0 (U1).
// ---------------------------------------------------------------------------

const KEY = `${ROP6_SAVE_NS}save`;
const C02_CARRY = { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] };
/** Item::SaveInven's 27-byte shape: ids first-flagged, the rest (-1, 0). */
const invOf = (...ids) => {
  const b = new Uint8Array(27);
  const dv = new DataView(b.buffer);
  for (let s = 0; s < 9; s += 1) { dv.setInt16(s * 3, s < ids.length ? ids[s] : -1, true); b[s * 3 + 2] = s < ids.length ? 1 : 0; }
  return b;
};
const idsOf = (inv) => {
  const out = [];
  if (!inv) return out;
  const dv = new DataView(inv.buffer, inv.byteOffset, inv.byteLength);
  for (let s = 0; s < 9; s += 1) { const id = dv.getInt16(s * 3, true); if (id === -1) break; out.push(id); }
  return out;
};

test('P6-C02 C1: InitSaveDGameData @0x1a4354 / InitNonSaveGameData @0x1a43dc mirrored on the store (THEATER bytes)', () => {
  assert.equal(hex(0x1a43de, 4), '41f60232');
  assert.equal(hex(0x1a43ea, 4), 'c0f20302');
  assert.equal(hex(0x1a43fe, 4), '83f83650');
  assert.equal(hex(0x1a4402, 6), '4ff0ff33a352');
  assert.equal(hex(0x1a4408, 4), '4ff4bc72');
  assert.equal(branchAt(0x1a4412), 0x1a4308);
  assert.equal(hex(0x1a4416, 2), '06b9');
  assert.equal(branchAt(0x1a441c), 0x1a2368);
  assert.equal(branchAt(0x1a442c), 0x1a2f0c);
  assert.equal(hex(0x1a2f0e, 2), '0124');
  assert.equal(hex(0x1a2f16, 6), '00224ff0ff33');
  assert.equal(branchAt(0x1a2f1e), 0x1a2e60);
  assert.equal(branchAt(0x1a2f2e), 0x1a2e60);
  assert.equal(hex(0x1a4362, 4), '4ff0ff33');
  assert.equal(hex(0x1a436a, 4), 'a4f83033');
  assert.equal(hex(0x1a4372, 4), 'c4f83433');
  assert.equal(hex(0x1a435e, 4), '40f2e342');
  assert.equal(hex(0x1a4380, 2), 'bc22');
  assert.equal(hex(0x1a438c, 4), '0222ff21');
  assert.equal(hex(0x1a439a, 8), '85f86e6085f86f60');
  assert.equal(branchAt(0x1a43a2), 0x1a4308);
  assert.equal(hex(0x1a43a8, 2), '0121');
  assert.equal(branchAt(0x1a43aa), 0x1a366c);
  assert.equal(hex(0x1a43b0, 4), '40f2ef22');
  assert.equal(branchAt(0x1a43be), 0x1a29f4);
  assert.equal(branchAt(0x1a43d0), 0x1ab43c);
  assert.equal(hex(0x1ab43e, 6), '052300214371');
  const gs = createRoP6GameSwitch({ charCount: 3 });
  gs.setCurEpisodeIdx(2);
  gs.headSlot = 4; gs.headSeq = 9; gs.setSwitchEvent(1004, 1); gs.sideBlock[0] = 7;
  gs.flags68.set([3, 9]); gs.flags6a.set([1, 1]);
  gs.mapRecords.push(makeRoP6MapRecord(7));
  gs.block1a1a[0] = 1; gs.block1ab1[0] = 1; gs.tailSlot = 6; gs.tailBlock.fill(0); gs.block1952.fill(0);
  gs.goalStates[0] = 0x40; gs.challengeInD[100] = 5; gs.charPositions = new Int32Array([1, 2, 3]);
  gs.talent = 0; gs.bigGoal[2] = 24; gs.bigGoal[1] = 7;
  gs.setClearGoalState(5, 1); gs.setEpiState(2, 2); gs.costume.buy[0] = 3;
  const wearBefore = [...gs.costume.wear];
  gs.initSaveDGameData();
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.ok(gs.events.every((v) => v === 0), 'events memset 0 @0x1a4376');
  assert.ok(gs.sideBlock.every((v) => v === 0), 'sideBlock memset 0 @0x1a4388');
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [255, 255, 0, 0]);
  assert.equal(gs.mapRecords.length, 0);
  assert.ok(gs.block1a1a.every((v) => v === 0) && gs.block1ab1.every((v) => v === 0));
  assert.equal(gs.tailSlot, -1);
  assert.ok(gs.tailBlock.every((v) => v === 0xff) && gs.block1952.every((v) => v === 0xff));
  assert.ok(gs.goalStates.every((v) => v === 0) && gs.challengeInD.every((v) => v === 0));
  assert.deepEqual([...gs.charPositions], [0, 0, 0]);
  assert.equal(gs.talent, 5, 'InitTalentData strb #5 @0x1ab442');
  assert.equal(gs.bigGoal[2], -1, 'only [GS+0xa]\'s word @0x1a36bc');
  assert.equal(gs.bigGoal[1], 7);
  assert.equal(gs.getClearGoalState(5), 1, 'K lane untouched');
  assert.equal(gs.getEpiState(2), 2, 'episode states untouched');
  assert.equal(gs.costume.buy[0], 3, 'script-cos untouched (r1 = 1 only in InitNonSaveGameData)');
  gs.tailSlot = 6; gs.mapRecords.push(makeRoP6MapRecord(9));
  gs.initNonSaveGameData(false);
  assert.equal(gs.tailSlot, -1);
  assert.equal(gs.mapRecords.length, 0);
  assert.equal(gs.costume.buy[0], 3, 'no cos loop on r1 = 0 (cbnz r6 @0x1a4416)');
  gs.initNonSaveGameData(true);
  assert.ok([...gs.costume.buy].every((v) => v === -1), 'ReturnScriptCosData per char @0x1a442c');
  assert.deepEqual([...gs.costume.wear], wearBefore, 'wear unchanged');
});

test('P6-C02 C2: an install INTO the live store writes the WHOLE K span; absent carries are fresh zeros (LoadKData @0x1a2688)', () => {
  assert.equal(branchAt(0x1a26c8), 0x1a1510);
  assert.equal(hex(0x1a26ce, 4), '4ff44872');
  assert.equal(hex(0x1a26d8, 4), 'a5f7a0ee');
  assert.equal(hex(0x1a2722, 2), '9922');
  assert.equal(hex(0x1a2736, 4), '40f2ef22');
  assert.equal(hex(0x1a2752, 2), '3f22');
  const saved = createRoP6GameSwitch();
  saved.setCurEpisodeIdx(0);
  const env = serializeRoP6Save(saved, new Uint8Array(0), 1, {});
  for (const k of ['bg', 'cg', 'sum', 'ext']) assert.equal(k in env, false, `${k} absent while all zero (the dirty rule)`);
  const live = createRoP6GameSwitch();
  live.bigGoal[3] = 7; live.setClearGoalState(5, 1); live.setSwitchSummary(9); live.extra[1][0] = 0x40; live.summaryMaxEpi = 4;
  installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live, aSlots: ['k'] });
  assert.ok([...live.bigGoal].every((v) => v === 0), 'bigGoal 0x320 @0x1a26d8');
  assert.ok([...live.clearGoals].every((v) => v === 0), 'clear pool 0x2ef @0x1a2740');
  assert.ok([...live.summaryBits].every((v) => v === 0), 'summary 0x3f @0x1a275c');
  assert.ok(live.extra.every((pool) => [...pool].every((v) => v === 0)), 'extra 0x99 @0x1a2726');
  assert.equal(live.summaryMaxEpi, 4, 'GS+8 rides no lane');
  const live2 = createRoP6GameSwitch();
  live2.setClearGoalState(5, 1);
  installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live2, aSlots: ['opt'] });
  assert.equal(live2.getClearGoalState(5), 1, 'without slot k the K span stays live');
  const dirty = createRoP6GameSwitch();
  dirty.setCurEpisodeIdx(0); dirty.setClearGoalState(8, 2);
  const live3 = createRoP6GameSwitch();
  installRoP6Save(JSON.parse(JSON.stringify(serializeRoP6Save(dirty, new Uint8Array(0), 1, {}))), { into: live3, aSlots: ['k'] });
  assert.equal(live3.getClearGoalState(8), 2, 'a present carry still installs');
});

test('P6-C02 C3: Load case 1 and its init leg (THEATER bytes)', () => {
  assert.equal(hex(0x1f0d16, 4), '34005e00');
  assert.equal(hex(0x1f0dd4, 2), '0021');
  assert.equal(branchAt(0x1f0dde), 0x1a43dc);
  assert.equal(hex(0x1f0de2, 2), '0321');
  assert.equal(branchAt(0x1f0de6), 0x1f0adc);
  assert.equal(branchAt(0x1f0df4), 0x1a1510);
  assert.equal(branchAt(0x1f0e08), 0x1f040c);
  assert.equal(branchAt(0x1f04d6), 0x1efd54);
  assert.equal(hex(0x1f04e2, 2), '0021');
  assert.equal(branchAt(0x1f049e), 0x1a0ecc);
  assert.equal(hex(0x1f04a6, 10), 'd0f10103304638bf0023');
  assert.equal(branchAt(0x1f04b0), 0x1f0260);
  assert.equal(hex(0x1f0274, 6), '002b40f0b580');
  assert.equal(branchAt(0x1f03e4), 0x1efe10);
  assert.equal(branchAt(0x1efe1a), 0x1a4354);
  assert.equal(branchAt(0x1efe24), 0x18ec34);
  assert.equal(hex(0x1efe2a, 4), '4ff0ff31');
  assert.equal(branchAt(0x1efe34), 0x1b36e4);
  assert.equal(branchAt(0x1efe40), 0x19e210);
  assert.equal(branchAt(0x1efe50), 0x1a6290);
  assert.equal(hex(0x18ec56, 2), '2024');
  assert.equal(hex(0x18ec74, 4), '46f8040f');
  assert.equal(hex(0x19e796, 2), '242d');
  assert.equal(hex(0x19e784, 2), '9880');
  assert.equal(branchAt(0x19e214), 0x19e1fc);
  assert.equal(hex(0x19e21c, 4), '84f82b30');
  assert.equal(branchAt(0x19e224), 0x19e184);
  assert.equal(hex(0x19e18e, 2), '242b');
  assert.equal(hex(0x19e190, 4), '4ff0ff34');
  assert.equal(hex(0x19e194, 4), '91719480');
  assert.equal(branchAt(0x1f035c), 0x1a4f58);
  assert.equal(branchAt(0x1f036a), 0x18ec4c);
  assert.equal(branchAt(0x1f0378), 0x1b3a90);
  assert.equal(branchAt(0x1f03b8), 0x19e75c);
  assert.equal(branchAt(0x1f03da), 0x1a6ba4);
});

test("P6-C02 C4: REAL PLAY: a same-process Continue restores the checkpoint's flags, bank and items (SP-08)", async () => {
  const { storage, loop } = await mintMap20();
  loop.gameSwitch().setSwitchEvent(1004, 1);
  loop.writeVar('global', 5, 2);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the checkpoint: Save(0) = SaveDFile(11, 0) @0x1f0c86-0x1f0c92');
  const cp = readRoP6Save(storage, { epi: 0 });
  assert.equal(cp.gs.getSwitchEvent(1004), 1);
  assert.equal(cp.vars[5], 2);
  assert.deepEqual(idsOf(cp.inv), [19, 20, 75], "the mint's real play holds items 19/20/75");
  loop.gameSwitch().setSwitchEvent(1004, 0);
  loop.writeVar('global', 5, 7);
  loop.restoreInventory(invOf(31));
  const raw = storage.getItem(KEY);
  loop.startEpisode({ episode: 0 });
  const ld = loop.loadCheckpoint();
  assert.deepEqual({ loaded: ld.loaded, init: ld.init, legacy: ld.legacy, epi: ld.epi, dName: ld.dName, vars: ld.vars, inv: ld.inv },
    { loaded: true, init: false, legacy: false, epi: 0, dName: 'd_000', vars: 'loaded', inv: 'loaded' });
  assert.equal(storage.getItem(KEY), raw, 'Load case 1 writes no file');
  assert.equal(loop.gameSwitch().getSwitchEvent(1004), 1, 'GameSwitch::LoadDData @0x1f035c');
  assert.deepEqual([...loop.gameSwitch().events], [...cp.gs.events]);
  assert.equal(loop.readVar('global', 5), 2, 'LoadScpVariable @0x1f036a: the live 7 is gone');
  assert.deepEqual(loop.itemState().slots, [19, 20, 75], 'Item::LoadInven @0x1f03b8: the live item 31 is gone');
  assert.deepEqual(ld.map, { id: 20, sub: -1 });
  assert.equal(loop.continueSaved(ld.map).fired, 20000, "then the ShowField moment fires map 20's band");
});

test('P6-C02 C5: a current record without vars/inv is the zero bank / empty inventory; a migrated v1 record keeps live; the in-game Load resets', async () => {
  const { storage, loop } = await mintMap20();
  for (let i = 0; i < 32; i += 1) loop.writeVar('global', i, 0);
  loop.restoreInventory(null);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  const view = rop6SaveSlotView(JSON.parse(storage.getItem(KEY)), 0);
  assert.equal('vars' in view, false, 'an all-zero bank writes no vars key');
  assert.equal('inv' in view, false, 'an empty inventory writes no inv key');
  assert.equal(JSON.parse(storage.getItem(KEY)).dFiles.d_000.legacy, undefined, 'a record the current writer wrote');
  loop.writeVar('global', 5, 8);
  loop.restoreInventory(invOf(31));
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual([ld.vars, ld.inv], ['zero', 'empty']);
  assert.equal(loop.readVar('global', 5), 0, 'LoadScpVariable writes all 32 words, 0x20 passes @0x18ec56');
  assert.deepEqual(loop.itemState().slots, [], 'LoadInven writes all 9 slots @0x19e796');
  const env = JSON.parse(storage.getItem(KEY));
  env.dFiles.d_000.legacy = 1;
  storage.setItem(KEY, JSON.stringify(env));
  loop.writeVar('global', 5, 8);
  loop.restoreInventory(invOf(31));
  const lg = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual([lg.legacy, lg.vars, lg.inv], [true, 'kept', 'kept']);
  assert.equal(loop.readVar('global', 5), 8, 'a migrated v1 record keeps the live bank');
  assert.deepEqual(loop.itemState().slots, [31], '... and the live items');
  const lm = loop.loadManual({ confirm: true });
  assert.equal(lm.loaded, true);
  assert.equal(loop.readVar('global', 5), 0, "the in-game Load resets a legacy record's absent tails");
  assert.deepEqual(loop.itemState().slots, []);
});

test('P6-C02 C6: the countdown comes from the same record; LoadTimerData @0x1f0378 runs on every Load (absent = every slot -1)', () => withStrictPolicyAsync(async () => {
  const { loop } = await mintMap20();
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  loop.timerLoad(C02_CARRY);
  assert.equal(loop.timerState().slots[2].armed, true);
  const a = loop.loadCheckpoint({ epi: 0 });
  assert.equal(a.timerCarried, false);
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'an absent countdown clears every slot');
  loop.timerLoad(C02_CARRY);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  loop.startEpisode({ episode: 0 });
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'InitTimer(-1) at the entry');
  const b = loop.loadCheckpoint({ epi: 0 });
  assert.equal(b.timerCarried, true);
  assert.deepEqual(b.timer, { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] });
  const s2 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s2.armed, paused: s2.paused, totalMs: s2.totalMs }, { armed: true, paused: true, totalMs: 6000 });
}));

test('P6-C02 C7: no file for the episode runs InitDData; no envelope too; a corrupt record refuses with the live store untouched', async () => {
  const b = await boot();
  const storage = memStorage();
  const seed = createRoP6GameSwitch();
  seed.setCurEpisodeIdx(1); seed.setSwitchEvent(10007, 1);
  storage.setItem(KEY, JSON.stringify(serializeRoP6Save(seed, new Uint8Array(0), 1, { saveCase: 0, map: { id: 1, sub: -1 } })));
  const loop = hostLoop(b, { storage });
  const gs = loop.gameSwitch();
  gs.setSwitchEvent(1004, 1);
  loop.writeVar('global', 5, 9);
  loop.restoreInventory(invOf(31));
  loop.timerLoad(C02_CARRY);
  loop.setSaveLock(1);
  gs.talent = 0;
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual({ loaded: ld.loaded, init: ld.init, installed: ld.installed, epi: ld.epi, dName: ld.dName, vars: ld.vars, inv: ld.inv, map: ld.map },
    { loaded: true, init: true, installed: true, epi: 0, dName: 'd_000', vars: 'init', inv: 'init', map: null });
  assert.equal(gs.epiNum, 0, 'K header 1 @0x1a26c8, then SetCurEpisodeIdx(0) @0x1f0df4');
  assert.ok(gs.events.every((v) => v === 0), 'InitDData cleared the events (d_001 is not read)');
  assert.equal(gs.getSwitchEvent(10007), 0);
  assert.equal(loop.readVar('global', 5), 0);
  assert.deepEqual(loop.itemState().slots, []);
  assert.ok(loop.timerState().slots.every((s) => !s.armed));
  assert.equal(loop.saveLockState(), 0, 'InitNonSaveGameData cleared the lock @0x1a43fe');
  assert.equal(gs.talent, 5);
  assert.equal(gs.bigGoal[0], -1);
  assert.equal(gs.bigGoal[1], 0);
  assert.equal(gs.tailSlot, -1);
  assert.deepEqual([...gs.flags68], [255, 255]);
  const bare = hostLoop(await boot(), { storage: memStorage() });
  bare.gameSwitch().setSwitchEvent(1004, 1);
  const bl = bare.loadCheckpoint();
  assert.deepEqual([bl.loaded, bl.init, bl.installed], [true, true, false]);
  assert.equal(bare.gameSwitch().getSwitchEvent(1004), 0);
  const { storage: st2, loop: l2 } = await mintMap20();
  const env = JSON.parse(st2.getItem(KEY));
  env.dFiles.d_000.d = env.dFiles.d_000.d.slice(0, 16);
  st2.setItem(KEY, JSON.stringify(env));
  l2.setSaveLock(1);
  l2.gameSwitch().setSwitchEvent(1004, 1);
  const evBefore = [...l2.gameSwitch().events];
  const epiBefore = l2.gameSwitch().epiNum;
  const bad = l2.loadCheckpoint({ epi: 0 });
  assert.equal(bad.loaded, false);
  assert.match(bad.refusal, /^rop6-load-read-failed:/);
  assert.deepEqual([...l2.gameSwitch().events], evBefore, 'a refused read changes nothing');
  assert.equal(l2.gameSwitch().epiNum, epiBefore);
  assert.equal(l2.saveLockState(), 1, 'InitNonSaveGameData did not run');
});

test("P6-C02 C8: the Load's K install is the whole K span; the lanes no Load reads stay live", async () => {
  const b = await boot();
  const storage = memStorage();
  const seed = createRoP6GameSwitch();
  seed.setCurEpisodeIdx(0);
  storage.setItem(KEY, JSON.stringify(serializeRoP6Save(seed, new Uint8Array(0), 1, { saveCase: 0, map: { id: 1, sub: -1 } })));
  const loop = hostLoop(b, { storage });
  const gs = loop.gameSwitch();
  gs.setClearGoalState(5, 1); gs.setSwitchSummary(9); gs.extra[1][0] = 0x40; gs.bigGoal[3] = 7;
  gs.setEpiState(2, 2); gs.summaryMaxEpi = 4; gs.netServer = 'LIVE';
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.equal(ld.init, false);
  assert.equal(gs.getClearGoalState(5), 0, 'clear pool @0x1a2740');
  assert.ok([...gs.summaryBits].every((v) => v === 0), 'summary @0x1a275c');
  assert.ok(gs.extra.every((pool) => [...pool].every((v) => v === 0)), 'extra @0x1a2726');
  assert.equal(gs.bigGoal[3], 0, 'bigGoal @0x1a26d8');
  assert.equal(gs.getEpiState(2), 2, 'GS+0x32554 rides no Load lane');
  assert.equal(gs.summaryMaxEpi, 4, 'GS+8 rides no Load lane');
  assert.equal(gs.netServer, 'LIVE', 'the bridge snapshot stays live');
  assert.equal(ld.srv, null);
});

test('P6-C02 C9: both host Continue legs take the one checkpoint install (host source)', () => {
  const hostSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const playSessionSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'play-session.js'), 'utf8');
  const src = `${hostSrc}\n${playSessionSrc}`;
  const at = src.indexOf('c.rop6RsContinue = (via, epi = null) => {');
  assert.ok(at > 0);
  const body = src.slice(at, src.indexOf('function installGameStartAudio', at));
  assert.ok(body.indexOf('rop6CheckpointLoad(epi)') > 0, 'Load case 1 runs first');
  assert.ok(body.indexOf('rop6CheckpointLoad(epi)') < body.indexOf('play.continueSaved('), '... before the Map+8 / ShowField leg');
  assert.match(src, /play\.loadCheckpoint\(/);
  for (const gone of ['play.loadSavedD(', 'play.restoreScriptVars(', 'play.restoreInventory(', 'rop6RsTimerLoad']) {
    assert.equal(src.indexOf(gone), -1, `${gone}: no host leg installs a piece of the D file on its own`);
  }
  assert.doesNotMatch(src, /continueSaved\(tail, \{[^}]*\binv\b/, 'the Item leg is not passed again at the fire');
});

test('P6-C02 C10 (U1): every StartGame(new=1) runs Load case 0 (InitNonSaveGameData(1) + InitDData); the Continue-shaped start does not', async () => {
  assert.equal(hex(0x1f0d7e, 26), '274b01217b441b681868b3f728fb204603b0bde83040fff73cb8');
  assert.equal(branchAt(0x1f0d88), 0x1a43dc);
  assert.equal(branchAt(0x1f0d94), 0x1efe10);
  assert.equal(hex(0x1c8eba, 4), '87f00107');
  assert.equal(hex(0x1c8ecc, 2), '79b2');
  assert.equal(branchAt(0x1c8ed4), 0x1f0d08);
  assert.equal(hex(0x1d995a, 12), 'dfe803f0316c645c04350400'); // modes 4 and 6 -> 0x1d9966
  assert.equal(hex(0x1d99ae, 2), '0121');
  assert.equal(branchAt(0x1d99b0), 0x1c8e4c);
  assert.equal(branchAt(0x1d9a10), 0x1c8e4c);
  const { loop } = await mintMap20();
  const gs = loop.gameSwitch();
  const dirty = () => { gs.setSwitchEvent(1004, 1); loop.writeVar('global', 5, 7); loop.restoreInventory(invOf(31)); loop.timerLoad(C02_CARRY); loop.setSaveLock(1); gs.mapRecords.push(makeRoP6MapRecord(7)); gs.goalStates[0] = 0x40; gs.costume.buy[0] = 3; };
  dirty();
  gs.setClearGoalState(5, 1);
  const c7 = gs.getChallengeCounter(7);
  const opt = [...gs.option];
  // Continue shape: StartGame(0) leaves D to Load case 1.
  const cont = loop.startEpisode({ epiNum: 0 });
  assert.equal(cont.refusal, null);
  assert.equal(cont.newGame, undefined, 'the Continue-shaped start runs no Load case 0');
  assert.equal(gs.getSwitchEvent(1004), 1);
  assert.equal(loop.readVar('global', 5), 7);
  // NewStart: StartGame(1, 0, epi, -1) -> Load(0) @0x1c8ed4.
  const se = loop.startEpisode({ epiNum: 0, goalIdx: -1 });
  assert.equal(se.refusal, null);
  assert.ok(se.newGame, 'Load case 0 ran (newGameLoad)');
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.ok(gs.events.every((v) => v === 0), 'InitSaveDGameData cleared the events @0x1a4376');
  assert.ok(gs.sideBlock.every((v) => v === 0), 'sideBlock @0x1a4388');
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [255, 255, 0, 0], 'the map-20 pass chars are gone');
  assert.equal(gs.mapRecords.length, 0);
  assert.equal(gs.tailSlot, -1);
  assert.ok(gs.tailBlock.every((v) => v === 0xff) && gs.block1952.every((v) => v === 0xff));
  assert.ok(gs.block1a1a.every((v) => v === 0) && gs.block1ab1.every((v) => v === 0));
  assert.ok(gs.goalStates.every((v) => v === 0) && gs.challengeInD.every((v) => v === 0), 'the goal pool @0x1a43b8');
  assert.equal(gs.bigGoal[0], -1, "InitCurBigGoal(1) clears the new episode's word @0x1a36bc (the mint's op220 had set 24)");
  assert.equal(gs.charPositions.length, gs.charCount);
  assert.ok([...gs.charPositions].every((v) => v === 0), 'InitCharPosition @0x1a43be');
  assert.equal(gs.talent, 5, 'InitTalentData strb #5 @0x1ab442');
  for (let i = 0; i < 32; i += 1) assert.equal(loop.readVar('global', i), 0, `global ${i} zero (InitScpVariable @0x18ec34)`);
  assert.deepEqual(loop.itemState().slots, [], 'InitInven @0x19e184');
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'InitTimer(-1) @0x1b36e4');
  assert.equal(loop.saveLockState(), 0, 'InitNonSaveGameData cleared the lock @0x1a43fe');
  assert.ok([...gs.costume.buy].every((v) => v === -1), 'ReturnScriptCosData per char @0x1a442c (r1 = 1 @0x1f0d80)');
  assert.equal(gs.getClearGoalState(5), 1, 'K lane kept: Load case 0 has no LoadAData');
  assert.equal(gs.getChallengeCounter(7), c7, 'A lane kept');
  assert.deepEqual([...gs.option], opt, 'options kept');
  // Mission row: StartGame(1, 1, epi, row) -> Load(0) @0x1c8ed4 (the one new=1 site @0x1d99b0).
  dirty();
  const row = loop.startEpisode({ epiNum: 0, goalIdx: 24 });
  assert.equal(row.refusal, null);
  assert.ok(row.newGame, 'Load case 0 ran (newGameLoad)');
  assert.equal(gs.getSwitchEvent(1004), 0);
  assert.equal(loop.readVar('global', 5), 0);
  assert.deepEqual(loop.itemState().slots, []);
  // Refused start: nothing ran.
  dirty();
  const refused = loop.startEpisode({ goalIdx: -1 });
  assert.match(refused.refusal, /needs-epi/);
  assert.equal(gs.getSwitchEvent(1004), 1, 'a refused start changes nothing');
});

test('P6-C08 P1: SetSwitchClear @0x198c64 = SetEpiState, Save(0), T34, DeleteDFile(s16 epi, false), SetLastSaveEpiNumAndClear(0,-1,0,0) (THEATER bytes)', () => {
  assert.equal(hex(0x19aad0, 4), '4ff0ff31');
  assert.equal(branchAt(0x19aad4), 0x198c64);
  assert.equal(hex(0x19b5a4, 4), '4ff0ff31');
  assert.equal(branchAt(0x19b5a8), 0x198c64);
  assert.equal(hex(0x198c78, 4), 'b0f90a10');
  assert.equal(hex(0x198c7c, 4), '03220023');
  assert.equal(branchAt(0x198c80), 0x1a3c70);
  assert.equal(hex(0x198c8e, 2), '0021');
  assert.equal(hex(0x198c92, 4), '92f90a20');
  assert.equal(branchAt(0x198c96), 0x1f0c20);
  assert.equal(hex(0x198c9c, 2), '2221');
  assert.equal(branchAt(0x198c9e), 0x198bbc);
  assert.equal(hex(0x198ca6, 2), '0022');
  assert.equal(hex(0x198caa, 4), 'b3f90a10');
  assert.equal(branchAt(0x198cae), 0x1efa40);
  assert.equal(hex(0x198cc8, 2), '0021');
  assert.equal(hex(0x198ccc, 4), '4ff0ff32');
  assert.equal(hex(0x198cd0, 2), '0b46');
  assert.equal(branchAt(0x198cd2), 0x1a4224);
  assert.equal(hex(0x1efa44, 2), '1646');
  assert.equal(hex(0x1efa46, 2), '0121');
  assert.equal(branchAt(0x1efa4c), 0x1ef870);
  assert.equal(branchAt(0x1efa58), 0x1ef9cc);
  assert.equal(hex(0x1efa62, 2), '06b1');
  assert.equal(hex(0x1efa6a, 2), '0121');
  assert.equal(branchAt(0x1efa6c), 0x1ef81c);
  assert.equal(branchAt(0x1efa7a), 0x1ef9cc);
  assert.equal(hex(0x1f0c9e, 4), '20460421');
  assert.equal(branchAt(0x1f0ca2), 0x1f0830);
  assert.equal(branchAt(0x1f0a62), 0x1f0628);
});

test('P6-C08 P2: SaveLastDSaveInfo / LoadLastDSaveInfo / the GS+0x34258 record (THEATER bytes)', () => {
  assert.equal(hex(0x1a4226, 8), '44f25c25c0f20305');
  assert.equal(hex(0x1a4234, 2), '4251');
  assert.equal(hex(0x1a4236, 2), '51b1');
  assert.equal(hex(0x1a423a, 2), '51b2');
  assert.equal(branchAt(0x1a4242), 0x1efbcc);
  assert.equal(hex(0x1a4246, 8), '00280cbf03460123');
  assert.equal(hex(0x1a4250, 4), '44f26422');
  assert.equal(hex(0x1a4262, 4), '85f85832');
  assert.equal(hex(0x1a4266, 4), '85f86062');
  assert.equal(hex(0x1a426a, 4), '82e80300');
  assert.equal(hex(0x1a428a, 2), '4559');
  assert.equal(hex(0x1a428e, 2), '0d60');
  assert.equal(hex(0x1a4290, 4), '94f86012');
  assert.equal(hex(0x1a429e, 4), '94f85802');
  assert.equal(hex(0x1f064a, 4), 'b1f90a90');
  assert.equal(branchAt(0x1f0650), 0x1e5d8c);
  assert.equal(branchAt(0x1f065e), 0x1a3a84);
  assert.equal(hex(0x1f0664, 4), 'a0f10300');
  assert.equal(hex(0x1f0668, 4), 'd0f1000a');
  assert.equal(hex(0x1f066c, 4), '4aeb000a');
  assert.equal(hex(0x1f0672, 4), '07f803a0');
  assert.equal(branchAt(0x1f0678), 0x26ec30);
  assert.equal(branchAt(0x1f06a6), 0x1e5cd4);
  assert.equal(hex(0x1f06bc, 2), '0121');
  assert.equal(hex(0x1f06c0, 2), '5346');
  assert.equal(branchAt(0x1f06c2), 0x1a4224);
  assert.equal(hex(0x1f06e2, 2), 'bbb1');
  assert.equal(hex(0x1f0700, 2), '0021');
  assert.equal(hex(0x1f0704, 4), '4ff0ff32');
  assert.equal(hex(0x1f0708, 2), '0b46');
  assert.equal(branchAt(0x1f070a), 0x1a4224);
  assert.equal(branchAt(0x1f0722), 0x1e5d18);
  assert.equal(hex(0x1f0730, 4), '19f80390');
  assert.equal(branchAt(0x1f073e), 0x1e5d30);
  assert.equal(branchAt(0x1f0758), 0x1a151c);
  assert.equal(hex(0x1a151c, 8), 'c8298cbf00200120');
  assert.equal(hex(0x1f075e, 2), '98b9');
  assert.equal(branchAt(0x1f0782), 0x1a4224);
  assert.equal(hex(0x1f078c, 4), 'a9f1010e');
  assert.equal(hex(0x1f0792, 4), 'def10003');
  assert.equal(hex(0x1f0796, 4), '43eb0e03');
  assert.equal(hex(0x1f079e, 2), '0121');
  assert.equal(hex(0x1f07a2, 2), '5246');
  assert.equal(branchAt(0x1f07a4), 0x1a4224);
  assert.equal(hex(0x1f0b40, 4), 'd7f10107');
  assert.equal(hex(0x1f0b4e, 4), 'dfe808f0');
  assert.equal(hex(0x1f0b52, 8), '045f58514a433c35');
  assert.equal(0x1f0b52 + 2 * Tat(0x1f0b56, 1)[0], 0x1f0be6);
  assert.equal(hex(0x1f0bec, 2), '3b46');
  assert.equal(branchAt(0x1f0bee), 0x1f06d4);
  assert.equal(hex(0x1cf3ca, 2), '0521');
  assert.equal(branchAt(0x1cf3d6), 0x1f0d08);
  assert.equal(0x1f0d16 + 2 * Tat(0x1f0d20, 2).readUInt16LE(0), 0x1f0db6);
  assert.equal(hex(0x1f0db8, 2), '0421');
  assert.equal(branchAt(0x1f0dc0), 0x1f0adc);
});

test('P6-C08 P3: MainMenu::__Init shows Continue only on present; the start reads the live word (THEATER bytes)', () => {
  assert.equal(branchAt(0x1e33c2), 0x1a4274);
  assert.equal(hex(0x1e33c6, 2), '8346');
  assert.equal(hex(0x1e33ca, 4), '00f00b81');
  assert.equal(hex(0x1e35e4, 4), 'd4f83001');
  assert.equal(hex(0x1e35e8, 2), '5946');
  assert.equal(hex(0x1e33da, 4), '4ff47a72');
  assert.equal(branchAt(0x1e33f4), 0x1e25f4);
  assert.equal(hex(0x1e34e2, 4), 'c4f8dc12');
  assert.equal(hex(0x1e34e6, 2), '0121');
  assert.equal(hex(0x1e2842, 4), '4ff0ff31');
  assert.equal(hex(0x1e2854, 4), 'c4f8dc12');
  assert.equal(hex(0x1e2d44, 4), 'b3f90a30');
  assert.equal(branchAt(0x1e2d4e), 0x1c8e4c);
});

const clearAct0 = async (storage, { lock = false } = {}) => {
  const cb = await boot();
  const clr = createRoP6PlayLoop({ boot: cb, tables: cb.tables, surface: SURFACE, storage });
  if (lock) clr.setSaveLock(1);
  clr.loadDefOffset(0, false);
  assert.equal(clr.startEpisode({ epiNum: 0 }).refusal, null);
  clr.startBlock(30006);
  const r = drive(clr, { max: 6000 });
  assert.equal(r.status, 'done', 'the real act-close block 30006 plays out (op197 + op79)');
  return clr;
};

test('P6-C08 R1: REAL PLAY: clearing episode 0 deletes d_000 only; episode 1\'s file and the shared lanes survive; no Continue after a reload; episode 1 still continues', async () => {
  const { storage, loop } = await mintMap20();
  loop.startEpisode({ epiNum: 1 });
  loop.gameSwitch().setSwitchEvent(10007, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  const before = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(before.dFiles).sort(), ['d_000', 'd_001']);
  const clr = await clearAct0(storage);
  assert.equal(clr.epiState(0), 3);
  const after = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(after.dFiles), ['d_001']);
  assert.deepEqual(after.dFiles.d_001, before.dFiles.d_001);
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [1], 'EpisodeMenu row 1 only, IsExistContinueFile @0x1dcdc6');
  assert.deepEqual([clr.lastChapterClear.epi, clr.lastChapterClear.dName, clr.lastChapterClear.removed], [0, 'd_000', true]);
  assert.equal(clr.continueSave(), null);
  const b2 = await boot(readRoP6Save(storage).gs);
  const l2 = hostLoop(b2, { storage });
  assert.equal(l2.continueSave(), null);
  const rec = l2.gameSwitch().getLastSaveEpiNumAndClear();
  assert.deepEqual([rec.present, rec.epi, rec.clear], [0, 0, 1], "LoadLastDSaveInfo @0x1f06d4: slot 4 = the clear's Save(0); IsExistContinueFile(0) false");
  const ld = l2.loadCheckpoint({ epi: 1 });
  assert.deepEqual([ld.loaded, ld.init, ld.dName], [true, false, 'd_001']);
  assert.equal(l2.gameSwitch().getSwitchEvent(10007), 1);
});

test('P6-C08 R2: under the +0x36 lock Save(0) is skipped, but DeleteDFile and the record clear still run; the lifecycle leg writes nothing back', async () => {
  const { storage } = await mintMap20();
  const before = JSON.parse(storage.getItem(KEY));
  const clr = await clearAct0(storage, { lock: true });
  assert.match(String(clr.lastSave.refusal), /^rop6-save-locked/);
  const after = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(after.dFiles), []);
  assert.equal(after.a, before.a, 'no SaveAData under the lock @0x1f0c26-0x1f0c32');
  assert.deepEqual(after.epi, before.epi);
  assert.equal(clr.lastChapterClear.removed, false, 'the LAST (op79) clear finds no file: under the lock no Save rewrote d_000 between op197 and op79, so the second DeleteDFile @0x198cae is a no-file no-op (the first removed it)');
  assert.equal(clr.lastChapterClear.skip, 'rop6-delete-d-no-file');
  assert.equal(clr.lastChapterClear.saved, false);
  assert.equal(clr.continueSave(), null);
  const lf = clr.lifecycleSave();
  assert.equal(lf.saved, false);
  assert.match(String(lf.skip), /^rop6-life-up-to-date/);
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(KEY)).dFiles), [], 'the pre-clear block snapshot never resurrects d_000');
});

test('P6-C08 R3: a landed op114 and a landed lifecycle write are slot-4 writes: the record and the hub line follow them', async () => {
  const { storage, loop } = await mintMap20();
  const rec0 = loop.gameSwitch().getLastSaveEpiNumAndClear();
  assert.deepEqual([rec0.present, rec0.epi], [1, 0], 'the band op114 = Save(0)');
  loop.startEpisode({ epiNum: 1 });
  loop.startBlock(2009);
  const lf = loop.lifecycleSave();
  assert.equal(lf.saved, true);
  const back = readRoP6Save(storage).gs;
  assert.deepEqual([back.lastDSave.epi, back.lastDSave.flag], [1, 0]);
  assert.deepEqual(loop.gameSwitch().getLastSaveEpiNumAndClear(), { present: 1, epi: 1, clear: 0, ts: back.lastDSave.timestamp });
  assert.equal(loop.continueSave().epi, 1);
  assert.equal(loop.continueSave().stamp, rop6ContinueStamp(back.lastDSave.timestamp));
});

test('P6-C08 R4: the hub Continue starts on the live [GS+0xa] (app.js source)', () => {
  assert.equal(hex(0x1e2d44, 4), 'b3f90a30', 'MainMenu Continue: ldrsh.w r3,[r3,#0xa] — the StartGame epi');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'hub-menus.js'), 'utf8');
  const at = src.indexOf('c.rop6HubContinue = (epi) => {');
  assert.ok(at > 0);
  const body = src.slice(at, src.indexOf('c.rop6EnterEpisode', at));
  assert.match(body, /const live = h\.play\.gameSwitch\(\)\.epiNum;/);
  assert.match(body, /h\.play\.startEpisode\(\{ episode: live \}\)/);
  assert.doesNotMatch(body, /startEpisode\(\{ episode: epi \}\)/);
});
});

// --- tests/rop6-robust.test.js ---
await __suiteDescribe("rop6-robust", async () => {
/** [p6-RB] A LONG PHONE SESSION MUST NOT DIE — unit proofs for the PH1
 *  phone-reality risks this track fixes (record:
 *  .analysis/rop6/audit/RB1-robustness.md; risk ids from PH1-phone-reality.md):
 *   PH-01 the cross budget counts only UNATTENDED fires (a real self-loop still
 *         stops BY NAME; a long honest session never does; the verifier's
 *         per-scene `chases` keeps its meaning);
 *   PH-14 lifecycleSave writes the block-START store, only when newer, never
 *         over a foreign save; the lifecycle edges pause/resume the media;
 *         its lock refusal cites THEATER Save @0x1f0c20 (verify:RB mustFix 2);
 *   PH-06 the safe storage (denied / null / quota / throwing reads);
 *   PH-10 the per-key fetch backoff (+ online reset); the connection notice
 *         never sticks on a one-shot failure (verify:RB mustFix 1);
 *   PH-11 the frame-fault recorder;
 *   PH-09 the capped audio call log with O(1) totals.
 *  Real shipped bytes wherever a loop runs (blocks 1013 = op1,op72,op2 and
 *  4040 = the map-4 item pickup, both from script000).
 *
 *  BY NAME ONLY: node --test tests/rop6-robust.test.js
 */

 // [p6-INT2] the TK guest clock rides the RB lifecycle edges

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(HERE, '..', 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SAVE_KEY = `${ROP6_SAVE_NS}save`;

let bootP = null;
const boot = () => { bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }); return bootP; };

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    clear: () => m.clear(),
  };
}

/** Block 1013 (script000: op1 marker, op72 ChangeMap, op2 end) with its OWN id
 *  armed as the band: every scene end owes a ShowField fire of the band
 *  (RunMapFirstScript @0x177a28 slot -1 -> the offset as the absolute id), and
 *  with no record loaded the loop fires 1013 again — a real self-referencing
 *  chain with NO player verb anywhere. */
async function selfLoop(extra = {}) {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage(), ...extra });
  loop.loadDefOffset(1013, false);
  const st = loop.startBlock(1013);
  assert.equal(st.status, 'running', 'block 1013 ships and starts');
  return loop;
}

// ---------------------------------------------------------------------------
// PH-01 — the cross budget
// ---------------------------------------------------------------------------

test('PH-01: a real unattended self-loop (block 1013 re-fired by its own band) still stops BY NAME after 401 consecutive fires, and holds', async () => {
  const loop = await selfLoop();
  let r = null;
  let frames = 0;
  for (; frames < 5000; frames += 1) {
    r = loop.tick();
    if (r.status === 'refused') break;
  }
  assert.equal(r.status, 'refused', `the self-loop stopped (frames=${frames})`);
  assert.equal(r.refusal.name, 'rop6-play-cross-budget', 'stopped BY NAME (the verifier classifies it as cross-budget)');
  assert.match(r.refusal.why, /401 consecutive cross chases with no player verb/);
  const cs = loop.crossState();
  assert.equal(cs.unattended, ROP6_PLAY_CROSS_BUDGET + 1, 'exactly budget+1 unattended fires');
  assert.equal(cs.crosses, ROP6_PLAY_CROSS_BUDGET + 1);
  assert.deepEqual(cs.path.slice(-2), ['show-field:1013', 'show-field:1013'], 'the chain IS the ShowField self-fire');
  // It holds: more ticks fire nothing and stay refused (never spins).
  for (let i = 0; i < 60; i += 1) assert.equal(loop.tick().refusal?.name, 'rop6-play-cross-budget');
  assert.equal(loop.crossState().crosses, ROP6_PLAY_CROSS_BUDGET + 1, 'no fire while stopped');
  // A player verb ends the chain; the band spins on for another 401 and stops again.
  loop.qteTouch('press', 0, 0); // no QTE armed: a byte-faithful no-op — but the player touched the screen
  assert.equal(loop.crossState().unattended, 0, 'the verb reset the unattended count');
  let again = null;
  for (let i = 0; i < 5000; i += 1) {
    again = loop.tick();
    if (again.status === 'refused') break;
  }
  assert.equal(again.refusal?.name, 'rop6-play-cross-budget', 'the same named stop, after a fresh 401');
  assert.equal(loop.crossState().crosses, 2 * (ROP6_PLAY_CROSS_BUDGET + 1));
});

test('PH-01: a long honest session never trips it — 1,500 fires in ONE scene run with a player touch every 50 frames keep ticking; the per-scene `chases` passes 400', async () => {
  const loop = await selfLoop();
  let maxUnattended = 0;
  for (let i = 1; i <= 1500; i += 1) {
    const r = loop.tick();
    assert.notEqual(r.status, 'refused', `frame ${i} was refused (${r.refusal?.name})`);
    maxUnattended = Math.max(maxUnattended, loop.crossState().unattended);
    if (i % 50 === 0) loop.qteTouch('press', 0, 0);
  }
  const cs = loop.crossState();
  assert.ok(cs.crosses >= 1400, `${cs.crosses} fires in one scene run (the old budget stopped at 401)`);
  assert.ok(cs.chases > ROP6_PLAY_CROSS_BUDGET, `chases=${cs.chases}: the OLD per-scene count would have stopped the live host`);
  assert.equal(cs.chases, cs.crosses, 'chases keeps its per-scene meaning (reset only by startBlock/startEpisode)');
  assert.ok(maxUnattended <= 50, `the budget's count never exceeded the verb spacing (${maxUnattended})`);
});

test('PH-01: every ROP6_PLAY_PLAYER_VERBS entry ends the unattended chain; tick/autosave/doSave/lifecycleSave/loadFieldBytes/crossState and the minigame frame pump do not', async () => {
  const ARGS = {
    advanceText: [], answerChoice: [0], closePopup: [], resolvePrintPopup: [], releaseSeamPark: ['costume'],
    setSkip: [0], changeAutoMode: [0], openBacklog: [], setStaffWord: [5], setStaff: [5], resolveMono: [],
    qteTouch: ['press', 0, 0], talentPress: [0], talentRetry: [], talentSwipe: [0, 120], talentSkip: [], minigameInput: ['digit', 1], // [p6-INT3] TL x RB: + talentSwipe (34 -> 35 verbs); [P6-UI-15] + talentSkip (35 -> 36 verbs)
    fieldTap: [{ objectId: 1 }], fieldScreenTap: [10, 10], fieldPan: [0, 0], mapFirstScript: [], startEpisode: [{}],
    openIngameMenu: [4], closeIngameMenu: [],
    invenUse: [0, -1], invenPass: [0, -1, 0], invenMerge: [0, 1], invenMergePopClose: [], invenClose: [], setItemUseFlag: [1], useSpecificItem: [-1],
    saveManual: [{ netOk: false }], loadManual: [{ confirm: false }], saveOpt: [[1, 1, 0, 1, 50, 60, 100, 0, 0]], setHintReadByGetIdx: [0], netPopupChoice: [0],
  };
  assert.deepEqual(Object.keys(ARGS).sort(), [...ROP6_PLAY_PLAYER_VERBS].sort(), 'the table covers every listed verb');
  for (const name of ROP6_PLAY_PLAYER_VERBS) {
    const loop = await selfLoop();
    for (let i = 0; i < 6; i += 1) loop.tick();
    const before = loop.crossState().unattended;
    assert.ok(before >= 3, `${name}: the chain is live before the verb (${before})`);
    try { loop[name](...ARGS[name]); } catch { /* the reset happens before the verb runs */ }
    const after = loop.crossState().unattended;
    // A verb may fire one cross itself (mapFirstScript fires the band) — at most 1.
    assert.ok(after < before && after <= 1, `${name}: unattended ${before} -> ${after}`);
  }
  const loop = await selfLoop();
  for (let i = 0; i < 6; i += 1) loop.tick();
  const u = loop.crossState().unattended;
  loop.minigameInput('tick'); // the host's per-frame OnDraw pump
  loop.minigameInput(function snapshot() { return this; }); // the host's read-only snapshot
  loop.autosave({ auto: true });
  loop.doSave({ via: 'test' });
  loop.lifecycleSave({ via: 'test' });
  loop.loadFieldBytes(new Uint8Array(0), 1);
  loop.crossState();
  assert.equal(loop.crossState().unattended, u, 'none of the host/engine calls is a player verb');
  loop.tick();
  assert.ok(loop.crossState().unattended >= u, 'tick never resets it');
});

test('PH-01: startBlock/startEpisode keep their per-scene resets of `chases` (the route verifier reads it) and reset the unattended count', async () => {
  const loop = await selfLoop();
  for (let i = 0; i < 30; i += 1) loop.tick();
  assert.ok(loop.crossState().chases >= 20);
  loop.startEpisode({ epiNum: 0 }); // the CONTINUE lane (episode only): a menu entry resets the scene count
  assert.equal(loop.crossState().chases, 0, 'startEpisode naming an episode resets chases (unchanged behaviour)');
  assert.equal(loop.crossState().unattended, 0);
  for (let i = 0; i < 10; i += 1) loop.tick();
  loop.startBlock(1013);
  const cs = loop.crossState();
  assert.deepEqual([cs.chases, cs.unattended, cs.crosses, cs.path.length, cs.pathDropped], [0, 0, 0, 0, 0], 'startBlock starts everything fresh');
  assert.equal(ROP6_PLAY_CROSS_BUDGET, 400, 'the budget number is unchanged (rop6-vm pins route == loop budget)');
});

test('PH-01: crossLogCap keeps the newest cap..2cap path entries for the live host (pathDropped counts the rest); no cap = the full path the verifier indexes', async () => {
  const capped = await selfLoop({ crossLogCap: 16 });
  const full = await selfLoop();
  for (let i = 0; i < 150; i += 1) { capped.tick(); full.tick(); }
  const c = capped.crossState();
  const f = full.crossState();
  assert.equal(c.crosses, f.crosses, 'the cap changes nothing but the kept path');
  assert.ok(c.path.length >= 16 && c.path.length <= 32, `kept ${c.path.length}`);
  assert.equal(c.pathDropped + c.path.length, c.crosses, 'every fire is accounted for');
  assert.deepEqual(c.path, f.path.slice(-c.path.length), 'the kept entries are the newest, in order');
  assert.equal(f.path.length, f.crosses, 'uncapped: the full path');
  assert.equal(f.pathDropped, 0);
});

// ---------------------------------------------------------------------------
// PH-14 — the lifecycle save (block-start state)
// ---------------------------------------------------------------------------

const vmOf = (env) => JSON.parse(Buffer.from(rop6SaveSlotView(env).vm, 'base64').toString('utf8'));

test('PH-14: lifecycleSave writes the store AS IT STOOD WHEN THE BLOCK FIRED (block 4040, the map-4 item pickup, changes its store mid-block) — never the mid-block store', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(4040);
  const d0 = rop6SaveSlotView(serializeRoP6Save(loop.gameSwitch())).d; // the store at the block's start
  assert.equal(loop.itemState().slots.length, 0, 'nothing held when 4040 starts');
  // Play the block by taps to its item-pickup popup: the item is granted
  // mid-block, before the block's op114 (the network park after the popup).
  let parked = false;
  for (let i = 0; i < 3000 && !parked; i += 1) {
    const r = loop.tick();
    const w = r.waits || [];
    if (w.includes('itempop')) parked = true;
    else if (w.includes('text')) loop.advanceText();
  }
  assert.ok(parked, 'parked on 4040’s item popup');
  assert.equal(loop.block, 4040, 'still inside 4040');
  assert.equal(loop.crossState().crosses, 0, 'no fire since the block started');
  assert.equal(loop.lastSave, null, 'the block’s op114 has not run yet');
  assert.ok(loop.itemState().slots.length > 0, 'the item is held (a mid-block store)');
  const s = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s.saved, true);
  assert.equal(s.block, 4040);
  assert.equal(s.via, 'visibilitychange');
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.equal(env.d, d0, 'the D payload is the block-START store');
  assert.equal(env.inv, undefined, 'no inventory carried: the pickup is NOT in the save (a reload re-runs 4040 and grants it once)');
  const pos = vmOf(env);
  assert.equal(pos.block, 4040);
  assert.equal(pos.via, 'lifecycle');
  // The reload path reads it like any autosave.
  const back = readRoP6Save(storage);
  assert.ok(back.gs, 'readRoP6Save installs it');
  assert.equal(back.inv ?? null, null, 'the restored inventory is the pre-pickup one');
  assert.equal(JSON.parse(new TextDecoder().decode(back.vm)).block, 4040);
  // Nothing newer since: the next hide is a no-op.
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/);
  // The block goes on: its own op114 lands (with the item) and outranks the snapshot.
  const lifeSave = loop.lastSave;
  loop.closePopup();
  for (let i = 0; i < 200 && loop.lastSave === lifeSave; i += 1) loop.tick();
  assert.notEqual(loop.lastSave, lifeSave, 'the op114 autosave landed');
  assert.equal(loop.lastSave.saved, true);
  assert.equal(loop.lastSave.block, 4040);
  assert.ok(rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY))).inv, 'the op114 save carries the item');
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/, 'an op114 inside the block wins over its start snapshot');
});

test('PH-14: an op114 that landed after the block started wins (up-to-date); a save another writer landed is never overwritten; lock and no-storage refuse by name', async () => {
  const b = await boot();
  // 2013's first command after its op1 marker is an op114.
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2013);
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true, 'the op114 autosave landed');
  const stored = storage.getItem(SAVE_KEY);
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/);
  assert.equal(storage.getItem(SAVE_KEY), stored, 'untouched');

  const s2 = memStorage();
  const l2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: s2 });
  l2.startBlock(4040);
  for (let i = 0; i < 20; i += 1) l2.tick();
  s2.setItem(SAVE_KEY, 'written-by-an-import');
  assert.match(l2.lifecycleSave().skip, /^rop6-life-foreign-save/);
  assert.equal(s2.getItem(SAVE_KEY), 'written-by-an-import', 'the foreign save survives');

  const s3 = memStorage();
  const l3 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: s3 });
  assert.match(l3.lifecycleSave().skip, /^rop6-life-no-block/, 'nothing started yet');
  l3.startBlock(4040);
  l3.setSaveLock(1);
  assert.match(l3.lifecycleSave().refusal, /^rop6-save-locked/, 'the +0x36 lock suppresses it like every Save');
  l3.setSaveLock(0);
  assert.equal(l3.lifecycleSave().saved, true);

  const l4 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: null });
  l4.startBlock(4040);
  assert.equal(l4.lifecycleSave().refusal, 'rop6-save-no-storage');
});

/** A minimal ELF32-LE guest reader (PT_LOAD map + .dynsym), for byte claims. */
function readGuest(file) {
  const B = fs.readFileSync(path.join(HERE, '..', '.analysis', 'rop6', 'native', 'assets', 'guest', file));
  const segs = [];
  for (let i = 0, ph = B.readUInt32LE(0x1c); i < B.readUInt16LE(0x2c); i += 1) {
    const e = ph + i * B.readUInt16LE(0x2a);
    if (B.readUInt32LE(e) === 1) segs.push({ o: B.readUInt32LE(e + 4), v: B.readUInt32LE(e + 8), m: B.readUInt32LE(e + 16) });
  }
  const off = (va) => {
    const s = segs.find((x) => x.v <= va && va < x.v + x.m);
    if (!s) throw new Error(`0x${va.toString(16)} is in no PT_LOAD`);
    return s.o + (va - s.v);
  };
  const funcs = [];
  const sh = [];
  for (let i = 0, so = B.readUInt32LE(0x20); i < B.readUInt16LE(0x30); i += 1) {
    const e = so + i * B.readUInt16LE(0x2e);
    sh.push({ t: B.readUInt32LE(e + 4), of: B.readUInt32LE(e + 16), sz: B.readUInt32LE(e + 20), link: B.readUInt32LE(e + 24) });
  }
  for (const s of sh.filter((x) => x.t === 11)) { // SHT_DYNSYM
    const str = sh[s.link];
    for (let e = s.of; e < s.of + s.sz; e += 16) {
      const nm = B.readUInt32LE(e);
      const val = B.readUInt32LE(e + 4);
      if (!nm || !val || (B[e + 12] & 0xf) !== 2) continue; // functions only
      const p = str.of + nm;
      funcs.push({ name: B.subarray(p, B.indexOf(0, p)).toString('latin1'), val, addr: val & ~1, size: B.readUInt32LE(e + 8) });
    }
  }
  return {
    hw: (va) => B.readUInt16LE(off(va)),
    hex: (va, n) => B.subarray(off(va), off(va) + n).toString('hex'),
    sym: (name) => funcs.find((f) => f.name === name) ?? null,
    funcAt: (va) => funcs.filter((f) => f.addr <= va && va < f.addr + Math.max(2, f.size)).sort((x, y) => y.addr - x.addr)[0] ?? null,
  };
}

test('PH-14 (verify:RB mustFix 2): the lifecycle lock refusal cites GameUtilSave::Save on the THEATER blob — @0x1f0c20 (ldrb [+0x36] @0x1f0c26, the locked return @0x1f0c32), re-read from the bytes; never the ORIGINAL blob\'s @0x19c83e', async () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  const O = readGuest('libmyst2.original.4a6c17d3.arm32');
  const SAVE = '_ZN12GameUtilSave4SaveEaaa'; // GameUtilSave::Save(signed char, signed char, signed char)
  assert.equal(T.sym(SAVE).val, 0x1f0c21, 'THEATER .dynsym: Save @0x1f0c20 (THUMB, +1)');
  assert.equal(O.sym(SAVE).val, 0x19c839, 'ORIGINAL .dynsym: Save @0x19c838 — the blob the old cite came from');
  // THEATER: push.w {r4-r8,lr} @0x1f0c20; ldrb.w r1,[r0,#0x36] @0x1f0c26;
  // cbz r1 -> @0x1f0c36 @0x1f0c30; pop.w {r4-r8,pc} @0x1f0c32 (the locked return).
  assert.equal(T.hex(0x1f0c20, 4), '2de9f041');
  const [l1, l2] = [T.hw(0x1f0c26), T.hw(0x1f0c28)];
  assert.deepEqual([l1 & 0xfff0, l1 & 0xf, l2 >> 12, l2 & 0xfff], [0xf890, 0, 1, 0x36], 'LDRB.W r1, [r0, #0x36] @0x1f0c26 (r0 = the GameUtilSave this)');
  const cbz = T.hw(0x1f0c30);
  assert.equal(cbz & 0xfd00, 0xb100, 'CBZ @0x1f0c30');
  assert.equal(cbz & 7, 1, 'tests r1 (the +0x36 byte)');
  assert.equal(0x1f0c30 + 4 + ((((cbz >> 9) & 1) << 6) | (((cbz >> 3) & 0x1f) << 1)), 0x1f0c36, 'zero -> @0x1f0c36 (the save body)');
  assert.deepEqual([T.hw(0x1f0c32), T.hw(0x1f0c34)], [0xe8bd, 0x81f0], 'POP.W {r4-r8,pc} @0x1f0c32: nonzero returns void (the lock)');
  // The OLD cite: @0x19c83e is that ldrb on the ORIGINAL blob only; on THEATER it is another function.
  assert.equal(O.hex(0x19c83e, 4), '90f83610');
  assert.equal(T.hex(0x1f0c26, 4), '90f83610');
  assert.notEqual(T.hex(0x19c83e, 4), '90f83610');
  assert.match(T.funcAt(0x19c83e).name, /^_ZN18GameEffectObj_BlurD[12]Ev$/, 'THEATER @0x19c83e = GameEffectObj_Blur::~GameEffectObj_Blur+0x2e (D1/D2 alias one body)');
  // The refusal string names exactly the THEATER addresses, each inside Save.
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(4040);
  loop.setSaveLock(1);
  const r = loop.lifecycleSave().refusal;
  assert.match(r, /^rop6-save-locked:\+0x36 /);
  const cited = [...r.matchAll(/@0x([0-9a-f]+)/g)].map((m) => Number.parseInt(m[1], 16));
  assert.deepEqual(cited, [0x1f0c20, 0x1f0c26, 0x1f0c32], `cites ${r}`);
  for (const va of cited) assert.equal(T.funcAt(va).name, SAVE, `0x${va.toString(16)} lies in THEATER Save`);
  assert.doesNotMatch(r, /0x19c8/, 'no ORIGINAL-blob address');
});

test('PH-14: createRoP6Lifecycle — one hide per stay in the background (visibilitychange / pagehide / freeze), one show on return (visible / pageshow / resume); stale sessions detach', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const seen = [];
  let current = true;
  const life = createRoP6Lifecycle({ doc, win, onHide: (v) => seen.push(`hide:${v}`), onShow: (v) => seen.push(`show:${v}`), isCurrent: () => current });
  win.dispatchEvent(new Event('pageshow')); // initial load: not hidden -> no show
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide'));
  doc.dispatchEvent(new Event('freeze'));
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.dispatchEvent(new Event('resume'));
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('pageshow'));
  assert.deepEqual(seen, ['hide:visibilitychange', 'show:visibilitychange', 'hide:pagehide', 'show:pageshow']);
  assert.deepEqual(life.state(), { hidden: false, hides: 2, shows: 2 });
  current = false;
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(seen.length, 4, 'a stale session detaches instead of acting');
});

test('PH-14: pause touches only the playing media and resume restarts exactly those', () => {
  const el = (paused) => ({ paused, plays: 0, pause() { this.paused = true; }, play() { this.paused = false; this.plays += 1; return Promise.resolve(); } });
  const a = el(false);
  const b = el(true);
  const c = el(false);
  const paused = pauseRoP6Media([a, b, c, null]);
  assert.deepEqual(paused, [a, c]);
  assert.deepEqual([a.paused, b.paused, c.paused], [true, true, true]);
  assert.equal(resumeRoP6Media(paused), 2);
  assert.deepEqual([a.paused, b.paused, c.paused], [false, true, false], 'the element that was not playing stays paused');
  assert.equal(b.plays, 0);
});

test('PH-14: the host bundle — hide runs play.lifecycleSave + pauses, show resumes; published on rop6Life', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const saves = [];
  const play = { lifecycleSave: (o) => { saves.push(o.via); return { saved: true, block: 4040 }; } };
  const media = [{ paused: false, pause() { this.paused = true; }, play() { this.paused = false; } }, { paused: true, pause() {}, play() { throw new Error('never resumed'); } }];
  host.attach({ getPlay: () => play, media: () => media });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(saves, ['visibilitychange'], 'one save per hide');
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:saved:4040:paused1');
  assert.equal(media[0].paused, true);
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  assert.equal(media[0].paused, false);
  const noPlay = createRoP6RobustHost({ win, doc, canvas: { width: 1, height: 1, dataset: {} } });
  noPlay.attach({ getPlay: () => null, media: () => [] });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(noPlay.lifecycle().hides, 1);
});

test('PH-14: a block-start snapshot that throws never breaks the fire, and the lifecycle save NAMES it (never a silent skip, never an older block\'s state)', async () => {
  const b = await boot();
  const gs = b.gameSwitch;
  const keep = gs.epiStates;
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  let armed = true;
  // one-shot fault in the snapshot's serialisation (serializeRoP6Save reads gs.epiStates)
  Object.defineProperty(gs, 'epiStates', { configurable: true, enumerable: true, get() { if (armed) { armed = false; throw new Error('rb-snap-broken'); } return keep; } });
  let started;
  try {
    started = loop.startBlock(4040);
  } finally {
    Object.defineProperty(gs, 'epiStates', { configurable: true, enumerable: true, writable: true, value: keep });
  }
  assert.equal(armed, false, 'the snapshot met the fault');
  assert.equal(started.block, 4040, 'the block still fired');
  const r = loop.lifecycleSave();
  assert.equal(r.saved, false);
  assert.equal(r.refusal, 'rop6-life-snapshot-failed:rb-snap-broken', 'named, never rop6-life-no-block');
  assert.equal(storage.getItem(SAVE_KEY), null, 'nothing written');
  for (let i = 0; i < 5; i += 1) loop.tick();
  assert.notEqual(loop.status, 'refused', 'the loop runs on');
  loop.startBlock(4040); // the next fire snapshots normally again
  assert.equal(loop.lifecycleSave().saved, true);
});

test('PH-14: a resume the browser refuses (async rejection / synchronous throw) is reported, never swallowed — the host publishes rop6LifeRefused and warns; a throwing lifecycle save is published and logged', async () => {
  const seen = [];
  const rej = { id: 'rop6-snd-1:0', paused: true, play: () => Promise.reject(new DOMException('needs a gesture', 'NotAllowedError')) };
  const thr = { id: 'rop6-snd-2:0', paused: true, play: () => { throw new Error('sync-refused'); } };
  const ok = { id: 'rop6-bgm', paused: true, play() { this.paused = false; return Promise.resolve(); } };
  assert.equal(resumeRoP6Media([rej, thr, ok], (el, e) => seen.push(`${el.id}:${e.name}`)), 2, 'a synchronous throw is not counted as a resume');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(seen.sort(), ['rop6-snd-1:0:NotAllowedError', 'rop6-snd-2:0:Error']);

  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const warned = [];
  const logged = [];
  win.console = { warn: (m) => warned.push(m), error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const el = { id: 'rop6-snd-1:0', paused: false, pause() { this.paused = true; }, play: () => Promise.reject(new DOMException('needs a gesture', 'NotAllowedError')) };
  host.attach({ getPlay: () => ({ lifecycleSave: () => { throw new Error('rb-life-broken'); } }), media: () => [el] });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:error:rb-life-broken:paused1');
  assert.equal(canvas.dataset.rop6FrameErr, '1:lifecycle-save:rb-life-broken', 'the throwing save is published');
  assert.equal(logged.length, 1, 'and logged (console.error)');
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(canvas.dataset.rop6LifeRefused, '1:rop6-snd-1:0:NotAllowedError');
  assert.equal(warned.length, 1);
  assert.match(warned[0], /refused \(NotAllowedError: needs a gesture\) — it stays paused$/);
  assert.equal(el.paused, true, 'the refused element stays paused, and the oracle says so');
});

// ---------------------------------------------------------------------------
// PH-06 — storage
// ---------------------------------------------------------------------------

test('PH-06: a throwing localStorage getter (SecurityError), a lazily-throwing store and a null store all give a NULL handle + storage-denied — never a throw', () => {
  const denied = createRoP6SafeStorage(() => { throw new DOMException('The operation is insecure.', 'SecurityError'); });
  assert.equal(denied.handle(), null);
  assert.equal(denied.notice(), 'storage-denied');
  assert.match(denied.describe(), /^denied:SecurityError:The operation is insecure\./);
  const lazy = createRoP6SafeStorage(() => ({ getItem() { throw new DOMException('no', 'SecurityError'); }, setItem() {} }));
  assert.equal(lazy.handle(), null, 'the probe read catches a store that throws on first use');
  const none = createRoP6SafeStorage(() => null);
  assert.equal(none.handle(), null);
  assert.equal(none.notice(), 'storage-denied');
  assert.equal(none.state().reason, 'storage-null');
});

test('PH-06 [p6-INT4] INT4b(b): a quota write fails the session OVER to a seeded memory store — the save LANDS there (saved:true, persistent:false, refusal storage-full), the notice says storage-full and never clears; the origin is never retried', async () => {
  const b = await boot();
  let full = true;
  const inner = memStorage();
  inner.setItem('roomofprey6.keep', 'old'); // a pre-existing key the failover must seed
  const store = {
    getItem: (k) => { if (k === 'poison') throw new Error('read-broken'); return inner.getItem(k); },
    setItem: (k, v) => { if (full) throw new DOMException('quota', 'QuotaExceededError'); inner.setItem(k, v); },
    removeItem: (k) => inner.removeItem(k),
    key: (i) => inner.key(i),
    get length() { return inner.length; },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h, 'a working-but-full store is available');
  assert.equal(h.getItem('poison'), null, 'a throwing read is a missing key');
  assert.equal(safe.state().readFails, 1);
  assert.equal(safe.notice(), null, 'no notice before the first failure');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013); // op114 is its first command
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true, 'the failing save LANDED (in memory — the player keeps playing)');
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-full');
  assert.equal(safe.notice(), 'storage-full');
  assert.match(safe.describe(), /^memory:storage-full:w\d+\/f\d+:write:QuotaExceededError\/r1$/);
  assert.ok(rop6IsQuotaError(new DOMException('q', 'QuotaExceededError')));
  assert.equal(h.getItem('roomofprey6.keep'), 'old', 'the memory copy was seeded from the readable store');
  assert.ok(h.getItem(SAVE_KEY), 'the save reads back through the handle');
  full = false; // the origin has room again — the session must NOT go back (nothing silent, nothing lost)
  assert.equal(loop.autosave({ auto: true }).saved, true);
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-full');
  assert.equal(safe.notice(), 'storage-full', 'a memory session stays loud (it still persists nothing)');
  assert.equal(inner.getItem(SAVE_KEY), null, 'no later write touched the origin store');
  assert.equal(h.length, 2, 'seed + save, both in memory');
  h.removeItem(SAVE_KEY);
  assert.equal(h.key(1), null);
});

test('PH-06 [p6-INT4] INT4b: only QUOTA fails over — a non-quota write error is still RECORDED + RE-THROWN (the save names rop6-save-write-failed, the notice says storage-failed, no memory session starts)', async () => {
  const b = await boot();
  const inner = memStorage();
  const store = {
    getItem: (k) => inner.getItem(k),
    setItem: () => { throw new DOMException('disk gone', 'InvalidStateError'); },
    removeItem: (k) => inner.removeItem(k),
    key: (i) => inner.key(i),
    get length() { return inner.length; },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h);
  assert.throws(() => h.setItem('k', 'v'), /disk gone/);
  assert.equal(safe.notice(), 'storage-failed');
  assert.match(safe.describe(), /^failed:w0\/f1:write:InvalidStateError$/);
  assert.equal(safe.state().memoryRefusal, null, 'no failover on a non-quota error');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013);
  assert.equal(loop.autosave({ auto: true }).saved, false);
  assert.match(loop.lastSave.refusal, /^rop6-save-write-failed:disk gone/);
  assert.equal(loop.lastSave.persistent, undefined, 'a refused save carries no persistence claim');
});

test('PH-06 [p6-INT4] INT4b(a): the boot-installed memory store (rop6Ph2Memory) is a WORKING session that stays LOUD — handle up, notice storage-denied, every save lands session-only (saved:true, persistent:false, refusal storage-denied)', async () => {
  const b = await boot();
  const mem = memStorage();
  mem.rop6Ph2Memory = true; // the marker PH2's installer sets on its in-memory store
  const safe = createRoP6SafeStorage(() => mem);
  const h = safe.handle();
  assert.ok(h, 'the memory session is available (the game boots and plays)');
  assert.equal(h.rop6MemoryRefusal, 'storage-denied');
  assert.equal(safe.notice(), 'storage-denied');
  assert.match(safe.describe(), /^memory:storage-denied:w0\/f0$/);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013); // op114 is its first command
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true);
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-denied');
  const exp = loop.doSave({ via: 'test' });
  assert.equal(exp.saved, true);
  assert.equal(exp.persistent, false);
  assert.equal(exp.refusal, 'storage-denied');
  assert.equal(safe.notice(), 'storage-denied', 'landed writes never silence a memory session');
  assert.ok(mem.getItem(SAVE_KEY), 'the saves landed in the memory store');
  const fresh = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  fresh.startBlock(4040);
  const life = fresh.lifecycleSave();
  assert.equal(life.saved, true);
  assert.equal(life.persistent, false);
  assert.equal(life.refusal, 'storage-denied');
});

test('PH-06: a removal that fails is RECORDED and RE-THROWN (a removal never looks like it landed — the transfer legs see it as before) and published; key/length failures read as missing and count', () => {
  const m = new Map();
  const store = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: () => { throw new DOMException('remove broken', 'InvalidStateError'); },
    clear: () => { throw new DOMException('clear broken', 'InvalidStateError'); },
    key: () => { throw new Error('key broken'); },
    get length() { throw new Error('length broken'); },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h);
  assert.throws(() => h.removeItem('roomofprey6.pos'), /remove broken/);
  assert.throws(() => h.clear(), /clear broken/);
  assert.equal(h.key(0), null);
  assert.equal(h.length, 0);
  assert.equal(safe.state().removeFails, 2);
  assert.equal(safe.state().readFails, 2);
  assert.equal(safe.describe(), 'ok:w0/f0/r2/x2:clear:InvalidStateError', 'published on rop6Storage (the last removal failure)');
  h.setItem('k', 'v');
  assert.equal(safe.notice(), null, 'a removal failure is no save failure');
});

// ---------------------------------------------------------------------------
// PH-10 — the fetch gate
// ---------------------------------------------------------------------------

test('PH-10: 60 s of per-frame retries against a dead link make 7 requests (backoff 500 ms x 2^(n-1), cap 30 s) instead of 3,601; online reopens at once; a success clears', async () => {
  let t = 0;
  const gate = createRoP6FetchGate({ now: () => t });
  let requests = 0;
  const dead = async () => { requests += 1; throw new TypeError('Failed to fetch'); };
  let calls = 0;
  let blocked = 0;
  for (let f = 0; f <= 3600; f += 1) {
    t = f * (1000 / 60);
    calls += 1;
    try { await gate.run('blobs/sprite.png/1_81.bin', dead); } catch (e) { if (e instanceof PackError && e.code === 'ROP6_BACKOFF') blocked += 1; }
  }
  assert.equal(calls, 3601);
  assert.equal(requests, 7, 'requests at ~0, 0.5, 1.5, 3.5, 7.5, 15.5, 31.5 s (the 8th is due at 61.5 s)');
  assert.equal(blocked, calls - requests, 'every other frame answered WITHOUT a request');
  assert.deepEqual([1, 2, 3, 6, 7, 8, 20].map((n) => gate.delayOf(n)), [500, 1000, 2000, 16000, 30000, 30000, 30000]);
  assert.equal(ROP6_RB_BACKOFF.capMs, 30000);
  assert.equal(gate.notice(), 'offline');
  gate.reset(); // the `online` event
  await gate.run('blobs/sprite.png/1_81.bin', async () => new Uint8Array(1));
  assert.equal(requests, 7);
  assert.equal(gate.failing(), 0);
  assert.equal(gate.notice(), null);
  assert.match(gate.describe(), /^req8\/fail7\/blk3594\/open0$/);
});

test('PH-10: an HTTP error backs off as `http` (notice fetch-failed, not offline); the host bundle resets every key on the online event', async () => {
  const gate = createRoP6FetchGate({ now: () => 0 });
  await assert.rejects(gate.run('a', async () => { throw rop6HttpError(404, 'gone'); }), /gone/);
  assert.equal(gate.entry('a').kind, 'http');
  assert.equal(gate.notice(), 'fetch-failed');
  await assert.rejects(gate.run('a', async () => 1), (e) => e instanceof PackError && e.code === 'ROP6_BACKOFF');
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas: { width: 10, height: 10, dataset: {} }, now: () => 0 });
  await assert.rejects(host.net.run('k', async () => { throw new TypeError('offline'); }));
  assert.equal(host.net.may('k'), false);
  win.dispatchEvent(new Event('online'));
  assert.equal(host.net.may('k'), true, 'online re-opens the key');
});

// verify:RB mustFix 1 — the connection notice must never stick. A ONE-SHOT
// site (rop6FetchForm app.js:25629 caches 'refused'; the boot prefetches
// :25415/:25447/:25452) asks for its key once: before the fix its failed
// entry was cleared only by a successful re-request that never comes, so
// 'offline' stayed painted for the session after the link returned.
const lostLink = async () => { throw new TypeError('Failed to fetch'); };

test('PH-10 (verify:RB mustFix 1): a ONE-SHOT fetch that failed while the link was down never pins the notice after the online event — reset() forgets every failed key; a key that fails again re-enters with a fresh backoff', async () => {
  let t = 0;
  const gate = createRoP6FetchGate({ now: () => t });
  await assert.rejects(gate.run('blobs/gameui.png/1_5.bin', lostLink), TypeError); // one-shot (the verifier's stuck key)
  await assert.rejects(gate.run('blobs/sprite.png/1_81.bin', lostLink), TypeError); // a per-frame site
  assert.equal(gate.notice(), 'offline');
  t = 2000;
  gate.reset(); // the `online` event
  assert.equal(gate.notice(), null, 'the one-shot key no longer pins the connection notice');
  assert.equal(gate.failing(), 0, 'every failed key is forgotten');
  assert.equal(gate.entry('blobs/gameui.png/1_5.bin'), null);
  assert.equal(gate.may('blobs/gameui.png/1_5.bin'), true, 'open: a later ask is a real request');
  assert.equal(await gate.run('blobs/sprite.png/1_81.bin', async () => 1), 1, 'the per-frame site asks again at once and recovers');
  assert.equal(gate.notice(), null);
  assert.equal(gate.describe(), 'req3/fail2/blk0/open0');
  await assert.rejects(gate.run('blobs/sprite.png/1_81.bin', lostLink), TypeError);
  assert.equal(gate.entry('blobs/sprite.png/1_81.bin').n, 1, 'a key that fails again after the reset starts a fresh backoff (500 ms)');
  assert.equal(gate.entry('blobs/sprite.png/1_81.bin').next, 2000 + 500);
  assert.equal(gate.notice(), 'offline', 'and raises the notice again');
});

test('PH-10 (verify:RB mustFix 1): with NO online event a failed key stops counting toward the notice once the host has not asked for it for cap + base (30.5 s) — a one-shot failure clears; a site that keeps asking keeps it up; a blocked ask and a retry in flight are asks', async () => {
  let t = 0;
  const now = () => t;
  // (1) a one-shot site: asked once at t=0, never again.
  const g1 = createRoP6FetchGate({ now });
  await assert.rejects(g1.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  t = 30500;
  assert.equal(g1.notice(), 'offline', 'live through the window (cap + base after the last ask)');
  t = 30501;
  assert.equal(g1.notice(), null, 'idle after it: the one-shot failure no longer pins the notice');
  assert.equal(g1.failing(), 1, 'the key is still failed (nothing asked again) — not forgotten');
  assert.equal(g1.describe(), 'req1/fail1/blk0/open1/idle1', 'the oracle names the idle key');
  await assert.rejects(g1.run('blobs/gameui.png/1_5.bin', lostLink), TypeError); // asked again (due) and failed again
  assert.equal(g1.notice(), 'offline', 'a key asked again is live again');
  assert.equal(g1.describe(), 'req2/fail2/blk0/open1');
  assert.equal(g1.idleMs, ROP6_RB_BACKOFF.capMs + ROP6_RB_BACKOFF.baseMs, 'the window = the longest backoff + one base step');
  // (2) a per-frame site against a dead link: 120 s at 60 Hz, the notice on EVERY frame.
  const g2 = createRoP6FetchGate({ now });
  let down = 0;
  for (let f = 0; f <= 7200; f += 1) {
    t = f * (1000 / 60);
    try { await g2.run('blobs/sprite.png/1_81.bin', lostLink); } catch { /* backing off or failed: the site retries next frame */ }
    if (g2.notice() !== 'offline') down += 1;
  }
  assert.equal(down, 0, 'a site that keeps asking keeps the notice up on every frame');
  // (3) blocked asks are asks: failures at 0 / 0.5 / 1.5 / 3.5 / 7.5 / 15.5 s
  // (next = 31.5 s), then BLOCKED asks every 100 ms up to 20 s, then none.
  const g3 = createRoP6FetchGate({ now });
  let blocked = 0;
  for (t = 0; t <= 20000; t += 100) {
    try { await g3.run('k3', lostLink); } catch (e) { if (e instanceof PackError && e.code === 'ROP6_BACKOFF') blocked += 1; }
  }
  assert.equal(g3.entry('k3').n, 6);
  assert.equal(g3.entry('k3').next, 31500);
  assert.ok(blocked > 0);
  t = 20000 + 30500;
  assert.equal(g3.notice(), 'offline', 'the last BLOCKED ask (20 s) keeps it live — not the last failure (15.5 s)');
  t = 20000 + 30501;
  assert.equal(g3.notice(), null);
  // (4) a retry in flight is the host still asking: failed at 0, a retry
  // starts at 1 s and hangs until 45 s (a slow link), then fails.
  t = 0;
  const g4 = createRoP6FetchGate({ now });
  await assert.rejects(g4.run('k4', lostLink), TypeError);
  t = 1000;
  let failRetry = null;
  const retry = g4.run('k4', () => new Promise((_, rej) => { failRetry = rej; }));
  t = 40000;
  assert.equal(g4.notice(), 'offline', 'in flight 39 s after its ask: still live');
  t = 45000;
  failRetry(new TypeError('Failed to fetch'));
  await assert.rejects(retry, TypeError);
  assert.equal(g4.entry('k4').n, 2);
  t = 45000 + 30500;
  assert.equal(g4.notice(), 'offline', 'the failure is an ask: live for the window after it');
  t = 45000 + 30501;
  assert.equal(g4.notice(), null);
  // ... and a retry in flight that succeeds clears the key.
  t = 0;
  const g5 = createRoP6FetchGate({ now });
  await assert.rejects(g5.run('k5', lostLink), TypeError);
  t = 1000;
  let land = null;
  const ok = g5.run('k5', () => new Promise((res) => { land = res; }));
  t = 60000;
  assert.equal(g5.notice(), 'offline', 'in flight: live');
  land(7);
  assert.equal(await ok, 7);
  assert.equal(g5.notice(), null);
  assert.equal(g5.failing(), 0);
});

test('PH-10 (verify:RB mustFix 1): the host bundle clears rop6Notice after a one-shot failure — at once on the online event, and without one when the key goes idle; rop6Net names the idle key', async () => {
  let t = 0;
  const mk = () => {
    const doc = new EventTarget();
    const win = new EventTarget();
    Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
    const canvas = { width: 390, height: 234, dataset: {} };
    return { win, canvas, host: createRoP6RobustHost({ win, doc, canvas, now: () => t }) };
  };
  const { ctx } = mockCtx();
  const a = mk();
  await assert.rejects(a.host.net.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  assert.equal(a.host.paint(ctx), 'offline');
  assert.equal(a.canvas.dataset.rop6Notice, 'offline');
  t = 5000;
  a.win.dispatchEvent(new Event('online'));
  assert.equal(a.host.paint(ctx), null, 'the online event clears it at the next paint');
  assert.equal(a.canvas.dataset.rop6Notice, '');
  assert.equal(a.canvas.dataset.rop6Net, 'req1/fail1/blk0/open0');
  t = 0;
  const b = mk();
  await assert.rejects(b.host.net.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  t = 30500;
  assert.equal(b.host.paint(ctx), 'offline');
  t = 30501;
  assert.equal(b.host.paint(ctx), null, 'no online event: idle after cap + base');
  assert.equal(b.canvas.dataset.rop6Notice, '');
  assert.equal(b.canvas.dataset.rop6Net, 'req1/fail1/blk0/open1/idle1');
});

// ---------------------------------------------------------------------------
// PH-11 — the frame-fault recorder
// ---------------------------------------------------------------------------

test('PH-11: a caught frame fault is counted, published and logged (first sighting + every 100th), and the recorder never throws', () => {
  const logs = [];
  const f = createRoP6FrameFaults({ log: (m) => logs.push(m), every: 100 });
  for (let i = 0; i < 250; i += 1) f.record(new Error('boom'), 'tick');
  assert.equal(logs.length, 3, 'first + 100th + 200th');
  assert.match(logs[0], /frame fault caught \(tick, x1\).*boom/);
  f.record(new Error('other'), 'paint');
  assert.equal(logs.length, 4, 'a new message logs at once');
  assert.equal(f.describe(), '251:paint:other');
  const quiet = createRoP6FrameFaults({ log: () => { throw new Error('console gone'); } });
  assert.equal(quiet.record('x'), 1, 'a throwing logger never escapes');
  const canvas = { width: 10, height: 10, dataset: {} };
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas, log: () => {} });
  host.frameFault(new TypeError("Cannot read properties of null (reading 'putImageData')"), 'paint');
  assert.equal(canvas.dataset.rop6FrameErr, "1:paint:Cannot read properties of null (reading 'putImageData')");
});

// [p6-INT2] re-pinned for the TK stepper (INT2 merge): TK turned the old rAF body into
// rop6TkTickBody (one guest tick) and the rAF callback into a presenter that runs 0..2
// granted ticks. RB's guard moved with the body; the outer callback now guards the
// stepper and each granted tick (H-RB-1) and re-arms unconditionally. Every property the
// pre-TK test pinned is pinned on the body it now lives in, and frame() is held to an
// allowlist (guarded calls + plain loop/counter lines), so the test is stricter, not looser.
test('PH-11/P6-C14: the production frame guards every stage, exits guest work at the first fault and keeps the host rAF chain armed', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
  const lines = src.split('\n');
  const indent = (l) => l.length - l.trimStart().length;
  const code = (a, b) => lines.slice(a, b).filter((l) => l.trim() && !l.trim().startsWith('//'));
  const GUARDED = /^try \{ .+ \} catch \(err\) \{ (?:c\.)?(?:rop6GuestFault|rop6Rb\.frameFault)\(err, '[a-z-]+'\); \}$/;
  const open = lines.findIndex((l) => l.includes('try { // [p6-RB] PH-11: the body is guarded'));
  assert.ok(open > 0, 'the tick-body guard is present');
  assert.equal(lines.filter((l) => l.includes('try { // [p6-RB] PH-11: the body is guarded')).length, 1, 'exactly one tick-body guard');
  assert.match(lines[open - 2], /^\s*const rop6TkTickBody = \(\) => \{$/, 'the guard is in the pack-6 guest-tick body');
  assert.match(lines[open - 1], /^\s*if \(!gate\.isCurrent\(token\)\) \{.*return false; \}$/, 'only the stale-session gate (which ends the loop on purpose) runs before the guard');
  const close = lines.findIndex((l, i) => i > open && l.includes('} catch (err) { rop6GuestFault(err, `frame:${c.mode}`); }'));
  assert.ok(close > open, 'the guard closes with a published fault');
  const tail = lines.findIndex((l, i) => i > close && /^\s*return true;$/.test(l));
  assert.ok(tail > close, 'the tick body reports a live tick after the guard');
  assert.match(lines[tail + 1], /^\s*\};$/, '`return true` is the last statement of the tick body');
  assert.equal(indent(lines[open]), indent(lines[close]), 'the guard opens and closes at the body level');
  assert.equal(indent(lines[tail]), indent(lines[close]), '`return true` sits at the body level (inside no if/try)');
  const between = code(close + 1, tail);
  const STOP_RETURN = /^if \(rop6GuestStopped\(\)\) return true;$/;
  assert.equal(between.length, 4, 'exactly two guarded painters and two stop boundaries');
  for (const l of between) assert.ok(GUARDED.test(l.trim()) || STOP_RETURN.test(l.trim()), `guarded + published or stopped exit: ${l.trim().slice(0, 90)}`);
  assert.ok(STOP_RETURN.test(between[0].trim()) && between[1].includes('rop6Rb.paint(ctx2d)'), 'a body fault exits before notice paint');
  assert.ok(STOP_RETURN.test(between[2].trim()) && between[3].includes('rop6CouponPaintFrame()'), 'a notice fault exits before coupon paint');
  const guestStart = lines.findIndex((l) => /^\s*const rop6FrameGuest = \(ts\) => \{$/.test(l));
  assert.ok(guestStart > 0, 'the guarded guest presenter is present');
  const guestEnd = lines.findIndex((l, i) => i > guestStart && /^\s*\};$/.test(l) && indent(l) === indent(lines[guestStart]));
  assert.ok(guestEnd > guestStart, 'the guest presenter closes');
  const guest = code(guestStart + 1, guestEnd);
  for (const call of ['rop6PumpOwedEntryFire()', 'rop6DcPoll()', 'rop6TkTickBody()']) {
    const at = guest.filter((l) => l.includes(call));
    assert.equal(at.length, 1, `${call} appears once in the guest presenter`);
    assert.match(at[0].trim(), GUARDED, `${call} runs under a published guard`);
  }
  assert.ok(guest.some((l) => l.includes('rop6TkStepper.step(')), 'the stepper step runs once in the guest presenter');
  assert.ok(guest.some((l) => l.includes("c.rop6GuestFault(err, 'stepper')")), 'the stepper step is guarded and latched');
  assert.ok(guest.some((l) => /^if \(!live\) return false;$/.test(l.trim())), 'a stale tick body ends the rAF chain, never a throw');
  assert.equal(guest.filter((l) => /^if \(c\.rop6GuestStopped\(\)\) break;$/.test(l.trim())).length, 2, 'both the DC poll and the guest body have immediate stop boundaries');
  const fr = lines.findIndex((l) => /^\s*const frame = \(ts\) => \{$/.test(l));
  assert.ok(fr > guestEnd, 'the rAF callback follows the guest presenter');
  const frameEnd = lines.findIndex((l, i) => i > fr && /^\s*\};$/.test(l) && indent(l) === indent(lines[fr]));
  const frameBody = code(fr + 1, frameEnd);
  assert.match(frameBody[0].trim(), /^if \(!c\.gate\.isCurrent\(c\.token\)\) \{ rop6FrameStale\(\); return; \}$/, 'only the stale-session gate runs before the guarded work');
  assert.ok(frameBody.some((l) => l.includes('if (c.rop6GuestStopped()) rop6FrameStoppedPoll();')), 'the stopped branch polls the host modal only');
  assert.ok(frameBody.some((l) => l.includes('else if (rop6FrameGuest(ts) === false) return;')), 'a stale guest body ends the chain before re-arming');
  const rearms = frameBody.filter((l) => /^c\.raf = raf\(frame\);$/.test(l.trim()));
  assert.equal(rearms.length, 1, 'exactly one re-arm inside frame()');
  assert.equal(frameBody.at(-1).trim(), 'c.raf = raf(frame);', 'the re-arm is the last statement of frame()');
});


test('PH-14 [p6-INT2: RB x TK]: attach(onHide/onShow) — the TK guest clock rides the SAME deduped edges: hide suspends it first (no ticks while away, one suspend per stay), show resumes it with ONE re-anchor tick; a throwing hook is published (lifecycle-hook) and the save + media legs still run', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const logged = [];
  win.console = { warn: () => {}, error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const stepper = createRoP6Stepper();
  const order = [];
  const play = { lifecycleSave: (o) => { order.push(`save:${o.via}`); return { saved: true, block: 21000 }; } };
  const el = { paused: false, pause() { order.push('pause'); this.paused = true; }, play() { order.push('play'); this.paused = false; } };
  host.attach({
    getPlay: () => play,
    media: () => [el],
    onHide: (v) => { order.push(`hook-hide:${v}`); stepper.suspend(); },
    onShow: (v) => { order.push(`hook-show:${v}`); stepper.resume(); },
  });
  assert.equal(stepper.step(0), 1, 'the first frame anchors (one tick)');
  assert.equal(stepper.step(33), 1);
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide')); // the same stay in the background: deduped
  doc.dispatchEvent(new Event('freeze'));
  assert.deepEqual(order, ['hook-hide:visibilitychange', 'save:visibilitychange', 'pause'], 'the clock stops first, then the block-start save and the media pause — once per stay');
  assert.equal(stepper.suspended, true);
  assert.equal(stepper.suspends, 1, 'one suspend per stay in the background');
  assert.equal(stepper.step(5000), 0, 'no guest ticks while away');
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pageshow')); // deduped
  assert.deepEqual(order.slice(3), ['hook-show:visibilitychange', 'play'], 'one show: the clock resumes, then exactly the paused element');
  assert.equal(stepper.suspended, false);
  assert.equal(stepper.step(60000), 1, 'the return re-anchors with ONE tick, never a catch-up burst');
  assert.equal(stepper.step(60033), 1);
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  assert.deepEqual(logged, [], 'nothing faulted');
  // A hook that throws is published and logged; the save and the pause still run.
  const doc2 = new EventTarget();
  const win2 = new EventTarget();
  doc2.visibilityState = 'visible';
  win2.console = { warn: () => {}, error: (m) => logged.push(m) };
  Object.defineProperty(win2, 'localStorage', { get: () => memStorage() });
  const canvas2 = { width: 390, height: 234, dataset: {} };
  const host2 = createRoP6RobustHost({ win: win2, doc: doc2, canvas: canvas2 });
  const el2 = { paused: false, pause() { this.paused = true; }, play() { this.paused = false; } };
  const saves2 = [];
  host2.attach({ getPlay: () => ({ lifecycleSave: (o) => { saves2.push(o.via); return { saved: true, block: 4040 }; } }), media: () => [el2], onHide: () => { throw new Error('hook boom'); } });
  doc2.visibilityState = 'hidden';
  doc2.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(saves2, ['visibilitychange'], 'the save ran');
  assert.equal(el2.paused, true, 'the media pause ran');
  assert.equal(canvas2.dataset.rop6FrameErr, '1:lifecycle-hook:hook boom', 'the throwing hook is published');
  assert.equal(canvas2.dataset.rop6Life, 'hidden:visibilitychange:saved:4040:paused1');
  assert.ok(logged.some((m) => /lifecycle-hook/.test(m) && /hook boom/.test(m)), 'and logged');
});

test('PH-14 [p6-INT2: RB x TK; p6-HOLDS G8]: one owner per DOM event — the pack-6 host (startRoP6) adds no lifecycle listener of its own; RB\'s lifecycle (attach) carries the audio-host pause FIRST, then the TK stepper\'s suspend/resume, by explicit order', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const a = src.indexOf('export async function startRoP6(');
  const b = src.indexOf('\nexport async function bootPack6(', a);
  assert.ok(a > 0 && b > a, 'startRoP6 is in src/packs/rop6/index.js');
  const host = src.slice(a, b);
  for (const ev of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume']) {
    assert.doesNotMatch(host, new RegExp(`addEventListener\\(\\s*'${ev}'`), `the pack-6 host adds no '${ev}' listener of its own (robust.js createRoP6Lifecycle owns it)`);
  }
  const attach = host.indexOf('rop6Rb.attach({');
  assert.ok(attach > 0, 'the lifecycle is attached');
  const call = host.slice(attach, host.indexOf('});', attach));
  assert.match(call, /onHide: \(\) => \{ if \(!INSPECT\) rop6AudioHost\.hide\(\); rop6TkStepper\.suspend\(\); \}/, 'hide pauses the audio host first, then suspends the guest clock (explicit order, not registration luck)');
  assert.match(call, /onShow: \(\) => \{ if \(rop6GuestStopped\(\)\) return; if \(!INSPECT\) rop6AudioHost\.resume\(\); rop6TkStepper\.resume\(\); \}/, 'show resumes the audio host first, then the clock — unless the guest is stopped (P6-C14: onDrawFrame stays exited while failed/maintenance)');
  assert.ok(call.indexOf('rop6AudioHost.hide()') < call.indexOf('rop6TkStepper.suspend()'), 'hide order: audio pause before clock suspend');
  assert.ok(call.indexOf('rop6AudioHost.resume()') < call.indexOf('rop6TkStepper.resume()'), 'show order: audio resume before clock resume');
  assert.doesNotMatch(host, /rop6AudioHost\.install\(\)/, 'the audio host installs no suspend listeners of its own (gesture unlock only)');
  const made = host.indexOf('const rop6TkStepper = createRoP6Stepper();');
  assert.ok(made > 0 && made < attach, 'the stepper exists before the lifecycle can call it');
});

test('PH-14: on hide a media lookup that throws and an element whose pause() throws are published (rop6FrameErr lifecycle-media / lifecycle-pause) and logged, never swallowed — the save runs and the other elements still pause', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const logged = [];
  win.console = { warn: () => {}, error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const saves = [];
  const play = { lifecycleSave: (o) => { saves.push(o.via); return { saved: true, block: 2013 }; } };
  const lookupFails = createRoP6RobustHost({ win, doc, canvas });
  lookupFails.attach({ getPlay: () => play, media: () => { throw new Error('rb-media-lookup-broken'); } });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(saves, ['visibilitychange'], 'the save still ran');
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:saved:2013:paused0');
  assert.equal(canvas.dataset.rop6FrameErr, '1:lifecycle-media:rb-media-lookup-broken', 'the failed lookup is published');
  assert.equal(logged.length, 1, 'and logged (console.error)');
  lookupFails.attach({ getPlay: () => null, media: () => [] }).detach(); // retire this bundle's listeners

  const doc2 = new EventTarget();
  doc2.visibilityState = 'visible';
  const canvas2 = { width: 390, height: 234, dataset: {} };
  const bad = { id: 'rop6-snd-9:0', get paused() { throw new Error('rb-paused-getter-broken'); }, pause() {} };
  const good = { id: 'rop6-snd-1:0', paused: false, pause() { this.paused = true; } };
  const pauseFails = createRoP6RobustHost({ win, doc: doc2, canvas: canvas2 });
  pauseFails.attach({ getPlay: () => play, media: () => [bad, good] });
  doc2.visibilityState = 'hidden';
  doc2.dispatchEvent(new Event('visibilitychange'));
  assert.equal(good.paused, true, 'the other element still paused');
  assert.equal(canvas2.dataset.rop6Life, 'hidden:visibilitychange:saved:2013:paused1');
  assert.equal(canvas2.dataset.rop6FrameErr, '1:lifecycle-pause:rb-paused-getter-broken', 'the throwing element is published');
  assert.equal(logged.length, 2, 'and logged');
  const reported = [];
  assert.deepEqual(pauseRoP6Media([bad, good, null], (el, e) => reported.push(`${el.id}:${e.message}`)), [], 'good is already paused; bad threw');
  assert.deepEqual(reported, ['rop6-snd-9:0:rb-paused-getter-broken'], 'pauseRoP6Media reports the element that threw');
  assert.deepEqual(pauseRoP6Media([bad], () => { throw new Error('reporter broken'); }), [], 'a throwing reporter never escapes');
});

test('PH-06: a refused boot that cannot be painted says why on the canvas dataset (rop6RefusalPaint) — never a silent black screen', () => {
  const noCtx = { width: 390, height: 234, dataset: {}, getContext: () => null };
  assert.equal(paintRoP6Refusal(noCtx, '회색도시 2 시작에 실패했습니다.', 'rop6-x'), false);
  assert.equal(noCtx.dataset.rop6RefusalPaint, 'no-2d-context');
  const noSize = { width: 0, height: 0, dataset: {}, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(noSize, 't'), false);
  assert.equal(noSize.dataset.rop6RefusalPaint, 'no-size:0x0');
  const throws = { width: 390, height: 234, dataset: {}, getContext: () => ({ save() { throw new DOMException('canvas lost', 'InvalidStateError'); } }) };
  assert.equal(paintRoP6Refusal(throws, 't'), false, 'never a throw');
  assert.equal(throws.dataset.rop6RefusalPaint, 'error:InvalidStateError:canvas lost');
  const ok = { width: 390, height: 234, dataset: {}, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(ok, 't', 'd'), true);
  assert.equal(ok.dataset.rop6RefusalPaint, undefined, 'a painted refusal leaves no reason');
  assert.equal(paintRoP6Refusal(null, 't'), false, 'no canvas at all: false, never a throw');
});

// ---------------------------------------------------------------------------
// PH-06 / PH-10 — the notice strip
// ---------------------------------------------------------------------------

function mockCtx() {
  const calls = [];
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      return (...a) => { calls.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; calls.push([`set:${String(k)}`, v]); return true; },
  });
  return { ctx, calls };
}

test('PH-06/PH-10: the host paints the top-priority notice strip over the frame and publishes rop6Notice/rop6Storage/rop6Net only when they change', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  const writes = [];
  const dataset = new Proxy({}, { set(t, k, v) { writes.push(k); t[k] = v; return true; } });
  const canvas = { width: 390, height: 234, dataset };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const { ctx, calls } = mockCtx();
  assert.equal(host.paint(ctx), 'storage-denied');
  assert.equal(dataset.rop6Notice, 'storage-denied');
  assert.match(dataset.rop6Storage, /^denied:SecurityError/);
  const text = calls.find((c) => c[0] === 'fillText');
  assert.equal(text[1], ROP6_RB_NOTICE_TEXT['storage-denied']);
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 0 && c[2] === 0 && c[3] === 390 && c[4] >= 16), 'a full-width strip at the top');
  const n = writes.length;
  host.paint(ctx);
  assert.equal(writes.length, n, 'unchanged keys are not rewritten every frame');
  assert.deepEqual(ROP6_RB_NOTICE_ORDER.slice(0, 2), ['storage-denied', 'storage-full']);
  for (const k of ROP6_RB_NOTICE_ORDER) {
    const s = ROP6_RB_NOTICE_TEXT[k];
    assert.ok(typeof s === 'string' && s.length > 4 && !s.includes(String.fromCharCode(0xfffd)), `${k} text is intact UTF-8 Hangul`);
  }
  assert.equal(paintRoP6Notice(null, 10, 10, 'offline'), false);
  assert.equal(paintRoP6Notice(ctx, 10, 10, 'no-such-notice'), false);
  const cv = { width: 390, height: 234, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(cv, '회색도시 2 시작에 실패했습니다.', 'rop6-x'), true, 'a refused boot paints its message');
  assert.equal(paintRoP6Refusal({ width: 1, height: 1, getContext: () => null }, 't'), false, 'no context -> false, never a throw');
});

// ---------------------------------------------------------------------------
// PH-09 — the audio call log
// ---------------------------------------------------------------------------

test('PH-09: with callLogCap the controller keeps the newest cap..2cap calls while callCount/playStats keep the controller totals; no cap = the full ordered log', async () => {
  // [p6-INT6] aua x RB seam: aua's verified device-order execute logs stop + volume + play per call
  // (ChStopSound FIRST @T 0x18e638), not the RB-era volume + play; and the rop6Sound oracle now
  // publishes aua-filtered loop-fed plays, not playStats totals. Intent unchanged, counts moved.
  const b = await boot();
  const capped = createRoP6AudioController({ tables: b.tables, callLogCap: 8 });
  const full = createRoP6AudioController({ tables: b.tables });
  for (let i = 0; i < 100; i += 1) {
    const id = i % 2 === 0 ? 255 : 472;
    for (const c of [capped, full]) c.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id, target: 100, loop: 1, frames: 0 });
  }
  const log = capped.callsOf();
  assert.ok(log.length >= 8 && log.length <= 16, `kept ${log.length}`);
  assert.deepEqual(log, full.callsOf().slice(-log.length), 'the kept calls are the newest, in order');
  assert.equal(capped.callCount(), full.callsOf().length, 'the all-time count survives the cap');
  const ps = capped.playStats();
  const plays = full.callsOf().filter((c) => c.op === 'play');
  assert.equal(ps.count, plays.length);
  assert.deepEqual(ps.first, plays.slice(0, 2).map((p) => p.name), 'the FIRST two played names (the rop6Sound `n:a,b` shape)');
  assert.deepEqual(full.playStats(), ps);
  assert.equal(full.callsOf().length, 300, 'uncapped: the full ordered log (stop + volume + play per call)');
  assert.deepEqual(full.callsOf().slice(0, 3).map((c) => c.op), ['stop', 'volume', 'play'], 'device order per call: ChStopSound first @T 0x18e638');
});

// ---------------------------------------------------------------------------
// P6-C14 (HL-05/HL-06) — the guest-stop latch: fatal / maintenance / frame
// fault stop the guest for this owner; the first reason wins (device:
// failed @0x41c50 + storageMaintenance @0x432a2 both exit onDrawFrame
// @0x41e40-0x41e50; a thrown frame op latches failed @0x41f60).
// ---------------------------------------------------------------------------

test('P6-C14: the guest-stop latch keeps the first reason and a fresh latch starts unstopped', () => {
  const stop = createRoP6GuestStop();
  assert.equal(stop.stopped(), false);
  assert.equal(stop.reason(), null);
  assert.equal(stop.stop('fatal'), true, 'the first stop latches');
  assert.equal(stop.stop('maintenance'), false, 'a later reason never replaces the first');
  assert.equal(stop.stopped(), true);
  assert.equal(stop.reason(), 'fatal');
  const fresh = createRoP6GuestStop();
  assert.equal(fresh.stopped(), false, 'a new owner (restart) starts unstopped');
  assert.equal(fresh.stop('maintenance'), true);
  assert.equal(fresh.reason(), 'maintenance');
});

test('P6-C14: the robust host publishes the stop once (rop6GuestStop) and frame faults alone do not stop the guest', () => {
  const canvas = { width: 10, height: 10, dataset: {} };
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas, log: () => {} });
  assert.equal(host.guestStopped(), false);
  host.frameFault(new Error('boom'), 'tick');
  assert.equal(host.guestStopped(), false, 'recording a fault is not itself the stop — the Pack-6 frame legs latch it');
  assert.equal(host.stopGuest('frame-fault'), true);
  assert.equal(host.guestStopped(), true);
  assert.equal(canvas.dataset.rop6GuestStop, 'frame-fault');
  assert.equal(host.stopGuest('fatal'), false, 'first reason wins at the host too');
  assert.equal(canvas.dataset.rop6GuestStop, 'frame-fault');
});

test('P6-C14: startRoP6 wires the stop into tick, owed fire, fatal, maintenance and every pointer phase (HL-05/HL-06)', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const toolsSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'tools-transfer.js'), 'utf8');
  const playSessionSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'play-session.js'), 'utf8');
  const frameSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
  const a = src.indexOf('export async function startRoP6(');
  const b = src.indexOf('\nexport async function bootPack6(', a);
  assert.ok(a > 0 && b > a, 'startRoP6 is in src/packs/rop6/index.js');
  const host = src.slice(a, b);
  assert.match(host, /const rop6GuestStopped = \(\) => rop6Rb\.guestStopped\(\);/, 'one stopped predicate for this owner');
  assert.match(host, /const rop6GuestInputAllowed = \(\) => !rop6GuestStopped\(\) && !rop6ModalActive\(\);/, 'one input predicate (stopped or modal blocks the game)');
  assert.match(toolsSrc, /beginMaintenance: \(\) => \{ h\.dcMaintenance = true; h\.rop6LatchGuestStop\('maintenance'\); \}/, 'transfer beginMaintenance latches');
  assert.match(toolsSrc, /rop6LatchGuestStop\('fatal'\);[^\n]*\n\s+rop6DcTransfer\.reportFatal\(\{ stack: String\(stack \|\| message \|\| 'fatal'\) \}\);/, 'native fail stores failed @0x41c50 before invoking showFailure @0x41c58');
  assert.match(`${src}\n${playSessionSrc}`, /if \(rop6GuestStopped\(\)\) \{ canvas\.dataset\.rop6EntryFire = `held:/, 'the owed entry fire is held, not dropped, while stopped');
  assert.match(frameSrc, /if \(rop6GuestStopped\(\)\) return true;/, 'the guest tick body runs no guest work while stopped');
  for (const where of ['tick', 'paint', 'notice', 'coupon', 'owed-fire', 'stepper', 'dc-poll', 'tick-loop']) {
    assert.ok(frameSrc.includes(`rop6GuestFault(err, '${where}')`), `frame leg '${where}' latches through rop6GuestFault`);
  }
  assert.ok(frameSrc.includes('rop6GuestFault(err, `frame:${c.mode}`)'), 'the tick-body guard latches through rop6GuestFault');
  assert.match(src, /for \(const type of \['pointerdown', 'pointermove', 'pointerup', 'pointercancel'\]\) canvas\.addEventListener\(type, rop6ModalPointer, (?:true|captureOpts)\);/, 'the modal owns all four pointer phases in capture');
  assert.ok(toolsSrc.includes('ev.stopImmediatePropagation();'), 'modal ownership stops the game handlers on the same canvas');
  assert.ok(frameSrc.includes('const rop6GestureCancel = () => {'), 'opening a surface installs the gesture cancel');
  for (const down of ['rop6TqDown', 'rop6QxDown', 'rop6PpDown']) void down;
  const talentSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'talent-qte.js'), 'utf8');
  const inputGates = (host.match(/!rop6GuestInputAllowed\(\)/g) || []).length + (frameSrc.match(/!guestInputAllowed\(\)/g) || []).length + (talentSrc.match(/!c\.rop6GuestInputAllowed\(\)/g) || []).length;
  assert.ok(inputGates >= 5, 'the down/input handlers check the predicate');
  // The two remaining canvas input lanes: the scratch pointer (armed only
  // inside the gated rop6PpDown) and the talent lane whose MOVE itself fires
  // play.talentSwipe.
  assert.match(frameSrc, /if \(!guestInputAllowed\(\)\) \{ c\.rop6PpTrail = null; c\.rop6HostState\.ingame\.qte\.downFed = false; return; \}[\s\S]{0,160}?if \(c\.rop6PpTrail\) c\.rop6MgScratchDown\(c\.rop6ToDesign\(c\.rop6PpTrail\[0\]\), ev\.pointerId\);/, 'the scratch pointer never arms behind a modal/stop (its pp-down lane checks the predicate first)');
  assert.match(talentSrc, /if \(!c\.rop6GuestInputAllowed\(\)\) \{ c\.state\.talent\.down = null; return; \}/, 'the talent lane never arms behind a modal/stop');
  assert.match(talentSrc, /!play\.talentView \|\| !c\.rop6GuestInputAllowed\(\)\) return;/, 'a talent swipe-move never acts behind a modal/stop');
  assert.match(frameSrc, /state\.ingame\.talent\.down = null;/, 'the gesture cancel disarms a pre-armed talent swipe');
  assert.ok(frameSrc.includes('if (c.rop6ScratchCtrl.isActive()) c.rop6ScratchCtrl.clear();'), 'the gesture cancel drops the live scratch pointer');
  // Media delivery: neither trusted-gesture resume nor focus resumes behind a stop.
  assert.match(host, /const rop6AudioGesture = \(e\) => \{ if \(e && e\.isTrusted === false\) return; if \(rop6Rb\.guestStopped\(\)\) return;/, 'gesture resume is stop-gated');
  assert.match(host, /window\.addEventListener\('focus', \(\) => \{ if \(rop6Rb\.guestStopped\(\)\) return;/, 'focus resume is stop-gated');
  // frame(): the stopped branch returns before the owed fire + stepper (PH-11
  // pins the exact shape); here the host-level ordering fact.
  const frAt = frameSrc.indexOf('const frame = (ts) => {');
  assert.ok(frAt > 0 && frameSrc.indexOf('if (c.rop6GuestStopped()) rop6FrameStoppedPoll();', frAt) < frameSrc.indexOf('rop6FrameGuest(ts)', frAt), 'frame() polls only the host modal while stopped');
  assert.match(toolsSrc, /stopped: rop6GuestStopped\(\), \/\/ \[p6-HL\] P6-C14/, 'the stopped state is observable for QA');
});

// The APK's catch-all returns from THIS frame after fail() (0x41f60..0x41f68),
// not just the next frame. Wire the production frame/tick installers over a
// boundary context: drawing adapters are observed, while boot, shipped blocks,
// minigames, storage, lifecycle, transfer and the guest stepper are real.
function createFrameBoundary(play = null, storage = memStorage(), overrides = {}) {
  const doc = new EventTarget();
  const win = new EventTarget();
  win.console = { error() {}, warn() {} };
  Object.defineProperty(win, 'localStorage', { value: storage });
  const canvas = { width: 1280, height: 768, dataset: {}, removeEventListener() {}, releasePointerCapture() {} };
  const rb = createRoP6RobustHost({ win, doc, canvas, log() {} });
  const stepper = createRoP6Stepper();
  const c = {
    document: doc, win, canvas, play, mode: 'play', gate: { isCurrent: () => true }, token: 1, INSPECT: false,
    rop6Rb: rb, rop6TkStepper: stepper, rop6TkClock: createRoP6TickClock(), rop6AudioHost: { hide() {}, resume() {} },
    rop6DcTransfer: createRoP6Transfer(), rop6DcPaintInto() {}, rop6DcPublish() {},
    ctx2d: new Proxy({}, { get: () => () => {}, set: () => true }), tkRun: 0, raf: 0,
    requestAnimationFrame: () => 1,
    rop6HostState: {
      overlays: { focusDown: new Map(), upPointerId: 9, ingTalentPop: null, ingTalentStamp: '', ingSounds: 0, backlog: { screen: null, plan: null } },
      ingame: {
        menu: null, menuMode: null, inven: null, invenPref: { selected: -1, type: 0 },
        choice: { capture: null, epoch: null, token: null }, fieldIdle: 0,
        talent: { down: null }, qte: { claim: null, presses: 0, finger: null, point: null, edges: 0, downFed: false },
      },
      hub: { current: null, screen: null, pending: null, voiceAsk: null, lobby: null, screenRate: null, episodeSelected: -1, episodeSidePage: 0 },
      tk: { owedEntryFire: null },
    },
    rop6EpState: { ep: { gesture: null } },
    rop6ScratchCtrl: { isActive: () => false, clear: () => {}, cancel() {} },
    rop6PpTrail: null, pointerDown: null,
    rop6EventPaused: () => false,
    rop6FetchForm() {}, rop6PpFieldIdleTick() {}, rop6EnterMainMenu() {}, rop6PpMenuPaint() {}, rop6PpInvenPaint() {},
    rop6PpChoicePaint() {}, rop6PpTalkPaint() {}, rop6PpHudPaint() {}, paintBacklogOverlay() {}, paintVerdictDimAndQte() {},
    rop6TqTimingPaint() {}, rop6CtTimerFrame() {}, rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    rop6RequestSaveLoadConfirm() {}, rop6UiArtHost: () => ({}), rop6TqArt: { images: new Map() },
    tickMinigameFrame() {}, tickTalentFrame() {}, tickChallengeToast() {}, publishPlayDatasets() {},
    paintPlayScene: () => 0, rop6ReleaseTitleArt() {}, paintTitle: () => null, paintedPixels: 0, titleHosts: null,
    rop6ScreenRateFrame() {}, rop6TickOptRateCountdown() {}, rop6OptRate: { countdown: 0, fullview: 1, dirty: false },
    rop6TmTickTheater() {}, rop6HubPaint() {}, rop6PpEpisodePaint() {}, rop6ModalPass() {}, rop6CouponPaintFrame() {},
    rop6PumpOwedEntryFire() {}, rop6DcPoll() {}, releasePatchPolicy() {}, audioDetach() {},
  };
  c.rop6GuestStopped = () => rb.guestStopped();
  c.latchGuestStop = (reason) => { if (!rb.stopGuest(reason)) return false; stepper.suspend(); return true; };
  Object.assign(c, overrides);
  installGuestFault(c);
  installPlayTick(c);
  installTickBody(c);
  installFramePresenter(c);
  installGestureCancel(c);
  return c;
}

async function rop6TerminalKeypad() {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(9400);
  for (let i = 0; i < 400 && !loop.verdictState().minigame; i += 1) {
    loop.tick();
    if (loop.waits().includes('text')) loop.advanceText();
    if (loop.waits().includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.equal(loop.verdictState().minigame?.game, 'keypad', 'the shipped block reaches its real keypad');
  loop.minigameInput('tick'); loop.minigameInput('tick'); // intro mode 3 -> 0 (cancel gated on mode === 0)
  loop.minigameInput('cancel');
  for (let i = 0; i < 10; i += 1) loop.minigameInput('tick');
  assert.ok(loop.verdictState().minigame, 'one native outro frame remains');
  return loop;
}

for (const stage of ['tick', 'paint']) {
  test(`P6-C14 fixer: a ${stage} fault ends the current frame before the real terminal keypad verdict`, async () => {
    const control = await rop6TerminalKeypad();
    const resolved = control.minigameInput('tick');
    assert.ok(resolved.resolved.some((r) => r.kind === 'minigame' && r.scp === 26), 'the next live frame really would deliver lose script 26');
    const loop = await rop6TerminalKeypad();
    const before = JSON.stringify(loop.verdictState().minigame);
    const fault = new Error(`terminal-keypad-${stage}`);
    const paints = [];
    const feeds = [];
    const c = createFrameBoundary(loop, memStorage(), {
      paintPlayScene: () => { paints.push('scene'); if (stage === 'paint') throw fault; return 0; },
      rop6MgFeed: (...args) => { feeds.push(args); return loop.minigameInput(...args); },
      rop6MgSnapshot: () => null,
    });
    if (stage === 'tick') c.play = new Proxy(loop, { get: (o, key) => key === 'tick' ? () => { throw fault; } : Reflect.get(o, key) });
    assert.equal(c.rop6TkTickBody(), true, 'the owner remains live for the host fatal surface');
    assert.equal(c.rop6Rb.guestStop.reason(), 'frame-fault');
    assert.equal(paints.length, stage === 'tick' ? 0 : 1, 'no scene paint starts after the fault');
    assert.deepEqual(feeds, [], 'no terminal minigame frame or verdict delivery after the fault');
    assert.equal(JSON.stringify(loop.verdictState().minigame), before, 'the real keypad stays at its last good frame');
    assert.equal(c.canvas.dataset.rop6FrameErr, `1:${stage}:terminal-keypad-${stage}`, 'only the injected fault is recorded');
  });
}

for (const stage of ['owed-fire', 'stepper', 'dc-poll', 'tick-loop', 'maintenance']) {
  test(`P6-C14 fixer: ${stage} stops all remaining guest work in the display frame and still re-arms`, () => {
    const calls = [];
    const c = createFrameBoundary(null, memStorage(), { requestAnimationFrame: () => { calls.push('rearm'); return 1; } });
    c.rop6PumpOwedEntryFire = () => { calls.push('owed-fire'); if (stage === 'owed-fire') throw new Error(stage); };
    c.rop6DcPoll = () => {
      calls.push('dc-poll');
      if (stage === 'dc-poll') throw new Error(stage);
      if (stage === 'maintenance') c.latchGuestStop('maintenance');
    };
    c.rop6TkTickBody = () => { calls.push('tick-loop'); if (stage === 'tick-loop') throw new Error(stage); return true; };
    c.rop6TkStepper.step(0); // the next display frame would grant TWO catch-up ticks
    if (stage === 'stepper') c.rop6TkStepper.step = () => { calls.push('stepper'); throw new Error(stage); };
    c.frame(70);
    assert.equal(c.rop6Rb.guestStop.reason(), stage === 'maintenance' ? 'maintenance' : 'frame-fault');
    assert.equal(c.rop6TkStepper.suspended, true, 'an owed-fire fault cannot undo the stop by resuming the stepper');
    assert.equal(calls.filter((x) => x === 'tick-loop').length, stage === 'tick-loop' ? 1 : 0, 'no subsequent guest tick');
    assert.equal(c.tkRun, 0, 'no successfully completed guest tick is published');
    assert.equal(calls.filter((x) => x === 'rearm').length, 1, 'the host UI remains scheduled');
    assert.equal(calls.at(-1), 'rearm');
  });
}

for (const reason of ['fatal', 'maintenance']) {
  test(`P6-C14 fixer: ${reason} preserves the previous real save on pagehide/freeze/visibility and never resumes media`, async () => {
    const b = await boot();
    const storage = memStorage();
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
    loop.startBlock(2009); loop.tick();
    assert.equal(loop.doSave({ via: 'pre-failure-checkpoint' }).saved, true);
    loop.startBlock(5133); loop.tick();
    const raw = storage.getItem(SAVE_KEY);
    const c = createFrameBoundary(loop, storage);
    const calls = [];
    const audio = { paused: false, pause() { this.paused = true; calls.push('pause'); }, play() { calls.push('resume-media'); } };
    c.rop6Rb.attach({ getPlay: () => { calls.push('getPlay'); return loop; }, media: () => [audio], onHide: () => calls.push('hide-guest'), onShow: () => calls.push('show-guest') });
    c.latchGuestStop(reason);
    c.win.dispatchEvent(new Event('pagehide'));
    c.document.dispatchEvent(new Event('freeze'));
    c.document.hidden = true;
    c.document.dispatchEvent(new Event('visibilitychange'));
    c.win.dispatchEvent(new Event('pageshow'));
    c.document.dispatchEvent(new Event('resume'));
    assert.ok(storage.getItem(SAVE_KEY) === raw, 'canonical checkpoint bytes are unchanged');
    assert.deepEqual(calls, ['pause'], 'only host media safety pause runs; guest lookup/save/suspend/resume are skipped');
    assert.match(c.canvas.dataset.rop6Life, /guest-stopped/);
  });
}

test('P6-C14 fixer: a guest stopped while hidden cannot resume the media saved by the preceding hide', () => {
  const c = createFrameBoundary();
  let resumed = 0;
  const audio = { paused: false, pause() { this.paused = true; }, play() { resumed += 1; } };
  c.rop6Rb.attach({ media: () => [audio] });
  c.win.dispatchEvent(new Event('pagehide'));
  c.latchGuestStop('fatal');
  c.win.dispatchEvent(new Event('pageshow'));
  assert.equal(resumed, 0, 'the robust lifecycle itself guards media delivery, independently of the app hook');
});

for (const stage of ['notice', 'coupon']) {
  test(`P6-C14 fixer: the ${stage} frame fault keeps the intentional native catch-all latch (sonnet A-03)`, () => {
    const calls = [];
    const c = createFrameBoundary(null, memStorage(), {
      rop6CouponPaintFrame: () => { calls.push('coupon'); if (stage === 'coupon') throw new Error(stage); },
    });
    c.mode = 'title';
    c.paintTitle = () => null;
    c.rop6Rb.paint = () => { calls.push('notice'); if (stage === 'notice') throw new Error(stage); };
    assert.equal(c.rop6TkTickBody(), true);
    assert.equal(c.rop6Rb.guestStop.reason(), 'frame-fault');
    assert.equal(c.rop6DcTransfer.fatal.kind, 'fatal');
    assert.deepEqual(calls, stage === 'notice' ? ['notice'] : ['notice', 'coupon'], 'no stage follows the fault');
    assert.equal(c.canvas.dataset.rop6FrameErr, `1:${stage}:${stage}`);
  });
}

for (const stopped of [false, true]) {
  test(`P6-C14 fixer: gesture takeover ${stopped ? 'after fatal clears owners without guest delivery' : 'on a live modal lifts once at the tracked point'}`, () => {
    const c = createFrameBoundary();
    const calls = [];
    let scratchCleared = false;
    Object.assign(c, {
      play: { qteTouch: (...args) => calls.push(args) }, rop6PpTrail: [{ x: 320, y: 250 }], pointerDown: {}, rop6EpState: { ep: { gesture: {} } },
      rop6ScratchCtrl: { isActive: () => true, clear: () => { scratchCleared = true; } },
    });
    Object.assign(c.rop6HostState.ingame.qte, { finger: 73, point: { x: 400, y: 320 }, claim: 73, downFed: true });
    c.rop6HostState.ingame.talent.down = {};
    c.rop6HostState.ingame.choice.capture = {};
    const released = [];
    c.canvas.releasePointerCapture = (id) => released.push(id);
    if (stopped) c.rop6Rb.stopGuest('fatal');
    c.rop6GestureCancel(); c.rop6GestureCancel();
    assert.deepEqual(calls, stopped ? [] : [['release', 400, 320]], 'native queueTouch drops delivery after failed; live cancel uses the stored x/y');
    assert.deepEqual(released, [73], 'capture is released once even for duplicate modal notifications');
    for (const key of ['finger', 'point', 'claim']) assert.equal(c.rop6HostState.ingame.qte[key], null, `qte.${key} is cleared`);
    assert.equal(c.rop6PpTrail, null);
    assert.equal(c.pointerDown, null);
    assert.equal(c.rop6HostState.ingame.talent.down, null, 'the armed talent swipe is disarmed');
    assert.equal(c.rop6HostState.ingame.qte.downFed, false);
    assert.equal(scratchCleared, true, 'the live scratch pointer is dropped on cancel');
    assert.equal(c.rop6EpState.ep.gesture, null);
    assert.equal(c.rop6HostState.overlays.focusDown.size, 0, 'the focus map is cleared');
    assert.equal(c.rop6HostState.overlays.upPointerId, null, 'the dispatch pointer is cleared');
  });
}

test('w4g-9: a between-tick inven close keeps the painted-overlay record until the next repaint', () => {
  const play = { tick: () => ({ status: 'done' }), waits: () => [], fieldState: () => ({ loaded: true }), status: 'done' };
  const c = createFrameBoundary(play);
  c.rop6HostState.ingame.inven = { type: 0 };
  c.rop6TkWorldTick();
  assert.equal(c.canvas.dataset.rop6PaintOverlay, 'inven', 'the painted frame records the inventory overlay');
  c.rop6HostState.ingame.inven = null;
  c.canvas.dataset.rop6Inven = 'closed';
  assert.equal(c.canvas.dataset.rop6PaintOverlay, 'inven', 'a between-tick close does not rewrite the painted framebuffer record');
  c.rop6TkWorldTick();
  assert.equal(c.canvas.dataset.rop6PaintOverlay, '', 'the next repaint without inventory clears the record');
});
});
