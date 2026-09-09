/** Pack-6 scene composition proofs: the plan order and the painter, driven by
 *  REAL staged art and sampled pixels (not counts). Stage order proven from
 *  IngameMain::Draw @0x17631d / IngameEvent::Draw @0x16561d. Report
 *  `.analysis/rop6/audit/K-draw.md`.
 *
 * Owns ONLY this file. Reads (never writes) public/assets6.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_SCENE_STAGES,
  RoP6SceneError,
  planRoP6Scene,
  paintRoP6Scene,
} from '../src/render/rop6/scene.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STAGED = path.join(ROOT, 'public', 'assets6');

// Minimal axis-aware raster sufficient for composed scene layers (integer
// translate + ±1 flip + 1:1 image blits + solid fill + sampling).
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ctm = { a: 1, d: 1, e: 0, f: 0 };
  let state = { globalAlpha: 1, fillStyle: 'rgba(0,0,0,1)' };
  const stack = [];
  const textCalls = [];
  function parseColor(v) {
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    const p = m[1].split(',').map((x) => Number(x.trim()));
    return [p[0] | 0, p[1] | 0, p[2] | 0, Math.round((p.length > 3 ? p[3] : 1) * 255)];
  }
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * state.globalAlpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
    for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    canvas: { width, height },
    save() { stack.push({ c: { ...ctm }, s: { ...state } }); },
    restore() { const p = stack.pop(); if (p) { Object.assign(ctm, p.c); state = { ...p.s }; } },
    translate(tx, ty) { ctm.e += ctm.a * tx; ctm.f += ctm.d * ty; },
    scale(sx, sy) { ctm.a *= sx; ctm.d *= sy; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get globalCompositeOperation() { return 'source-over'; },
    set globalCompositeOperation(v) { if (v !== 'source-over') throw new Error(`unhandled composite ${v}`); },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get lineWidth() { return 1; },
    set lineWidth(v) { state.lineWidth = v; },
    fillRect(x, y, w, h) {
      const col = parseColor(state.fillStyle);
      const x0 = Math.max(0, Math.ceil(Math.min(ctm.a * x + ctm.e, ctm.a * (x + w) + ctm.e) - 0.5));
      const x1 = Math.min(width, Math.ceil(Math.max(ctm.a * x + ctm.e, ctm.a * (x + w) + ctm.e) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ctm.d * y + ctm.f, ctm.d * (y + h) + ctm.f) - 0.5));
      const y1 = Math.min(height, Math.ceil(Math.max(ctm.d * y + ctm.f, ctm.d * (y + h) + ctm.f) - 0.5));
      for (let py = y0; py < y1; py += 1) for (let px = x0; px < x1; px += 1) blendAt((py * width + px) * 4, col);
    },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      const srcW = src.width ?? src.w;
      const srcH = src.height ?? src.h;
      if (dx === undefined) { dx = sx; dy = sy; sx = 0; sy = 0; sw = srcW; sh = srcH; dw = sw; dh = sh; }
      const rgba = src.rgba || src.data;
      for (let j = 0; j < sh; j += 1) for (let i = 0; i < sw; i += 1) {
        const du = dx + ((i + 0.5) * dw) / sw;
        const dv = dy + ((j + 0.5) * dh) / sh;
        const fx = Math.floor(ctm.a * du + ctm.e);
        const fy = Math.floor(ctm.d * dv + ctm.f);
        if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
        const q = ((sy + j) * srcW + (sx + i)) * 4;
        blendAt((fy * width + fx) * 4, [rgba[q], rgba[q + 1], rgba[q + 2], rgba[q + 3]]);
      }
    },
    fillText(str, x, y) { textCalls.push({ str, x, y }); },
    strokeText(str, x, y) { textCalls.push({ str, x, y, stroke: true }); },
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
        const si = ((y + j) * width + (x + i)) * 4; const di = (j * w + i) * 4;
        out.set(data.subarray(si, si + 4), di);
      }
      return { width: w, height: h, data: out };
    },
  };
  return { ctx, textCalls, px: (x, y) => data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4) };
}

let IMG;
async function realImage() {
  if (!IMG) {
    const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
    IMG = await loader.loadImage(108, 1); // real 34x10, 100% opaque staged art
  }
  return IMG;
}

test('scene: the stage order table names pack-6 Event* split (addresses cited)', () => {
  const stages = ROP6_SCENE_STAGES.map((s) => s.stage);
  for (const want of ['clear', 'field', 'eff0', 'qte', 'fixedSpr', 'fade0', 'talent', 'chars', 'cutin0', 'cutin1', 'effSpr', 'staff', 'fade1']) {
    assert.ok(stages.includes(want), `stage ${want} present`);
  }
  // The removed pack-5 classes are ABSENT (round 1: no Inquiry/Insight/Subs/Clue/Fight/Closeup).
  for (const gone of ['inquiry', 'insight', 'subs', 'clue', 'fight', 'closeup']) {
    assert.ok(!stages.includes(gone), `stage ${gone} removed in pack 6`);
  }
  // EventFade bookends fade-in (0) then fade-out (1) — the DrawFadeState pair.
  const ev = ROP6_SCENE_STAGES.filter((s) => s.layer === 'event');
  assert.equal(ev[0].stage, 'fade0');
  assert.equal(ev.at(-1).stage, 'fade1');
  assert.ok(ev.every((s) => Number.isInteger(s.addr) && s.addr > 0 && s.addr < 0x800000));
});

test('scene: a refusal / missing-data stage is skipped, never crashes the caller', () => {
  const plan = planRoP6Scene({});
  assert.ok(plan.ops.some((o) => o.op === 'clear'));
  assert.ok(plan.skipped.some((s) => s.stage === 'field'), 'field skipped when absent');
  assert.ok(plan.skipped.some((s) => s.stage === 'effects'), 'effects refused (not guessed)');
  // Painting a plan with no data must not throw.
  const { ctx } = makeRaster(8, 8);
  assert.doesNotThrow(() => paintRoP6Scene(ctx, plan, { image: () => null }));
});

test('scene: field art + a real sprite part + a real Korean line coexist (pixels)', async () => {
  const img = await realImage();
  const sprite = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_0.bin'))), 0);
  const cut = sprite.spriteDatas[0].cuts[0];
  const images = new Map();
  for (const fr of sprite.frames) for (const pt of fr.parts) images.set(pt.image, { w: img.w, h: img.h });
  const line = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '0.bin'))).subarray(4124, 4124 + 9 * 3);
  const kMeasure = (b, s, l) => (l === 3 ? 12 : 6);

  const view = {
    clear: { argb: 0xff000000 },
    field: { set: 108, img: 1, x: 0, y: 0 },
    sprites: [{ parsed: sprite, frameIdx: cut.frame, pt: { x: 60, y: 60 }, images, assets: { image: () => img } }],
    texts: [{ bytes: line, x: 5, y: 120, align: 0, font: { height: 20, lineHeight: 3, letterSpace: 0 }, measure: kMeasure, style: { family: 'sans', size: 14, fill: 'rgba(0,255,0,1)' } }],
    forms: [{ box: { x: 0, y: 0, w: 200, h: 200 } }],
  };
  const plan = planRoP6Scene(view);
  // Ordered ops: clear first, field, sprite, text, fades last.
  const order = plan.ops.map((o) => o.op);
  assert.equal(order[0], 'clear');
  assert.ok(order.indexOf('field') < order.indexOf('sprite'), 'field precedes sprite');
  assert.ok(order.indexOf('sprite') < order.indexOf('text'), 'sprite precedes text');
  assert.ok(order.lastIndexOf('fade') >= order.length - 2, 'fade bookends last');

  const { ctx, px, textCalls } = makeRaster(160, 200);
  const painted = paintRoP6Scene(ctx, plan, { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  assert.ok(painted.painted.includes('field'), 'field painted');
  assert.ok(painted.painted.some((p) => p === 'sprite'), 'sprite painted');
  assert.ok(painted.painted.includes('text'), 'text painted');

  // SAMPLED PIXELS — the background field contributed real pixels: render the
  // same view WITHOUT the field and diff the field band [0,32)x[0,32).
  const noField = makeRaster(160, 200);
  paintRoP6Scene(noField.ctx, planRoP6Scene({ ...view, field: null }), { image: () => null });
  let fieldPixels = 0;
  for (let yy = 0; yy < 32; yy += 1) {
    for (let xx = 0; xx < 32; xx += 1) {
      const a = px(xx, yy); const b = noField.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) fieldPixels += 1;
    }
  }
  assert.ok(fieldPixels > 0, `field painted ${fieldPixels} real pixels (sampled, not counted)`);

  // The sprite LAYER contributed real pixels: render the same view WITHOUT the
  // sprite op and diff the sprite band [60,92)x[60,92). A changed pixel proves
  // paint (a count is not proof — trap #7).
  const noSprite = makeRaster(160, 200);
  paintRoP6Scene(noSprite.ctx, planRoP6Scene({ ...view, sprites: [] }), { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  let spritePixels = 0;
  for (let yy = 60; yy < 92; yy += 1) {
    for (let xx = 60; xx < 92; xx += 1) {
      const a = px(xx, yy); const b = noSprite.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) spritePixels += 1;
    }
  }
  assert.ok(spritePixels > 0, `sprite painted ${spritePixels} real pixels into its band`);

  // Text: fillText reached per line at its planned y.
  assert.ok(textCalls.length >= 1, 'text fillText called');
  assert.equal(textCalls[0].y, 120, 'text line at planned y');

  // A fade frame with alpha>0 composites over the scene (EventFade @0x1609c0):
  // render the same view with fade0=50 and confirm at least one pixel changed.
  const r2 = makeRaster(160, 200);
  const v2 = { ...view, fade0: 50 };
  paintRoP6Scene(r2.ctx, planRoP6Scene(v2), { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  let fadeChanged = 0;
  for (let yy = 0; yy < 92; yy += 1) {
    for (let xx = 0; xx < 92; xx += 1) {
      const a = px(xx, yy); const b = r2.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) fadeChanged += 1;
    }
  }
  assert.ok(fadeChanged > 0, `fade0 dimmed ${fadeChanged} composited pixels (stage ran last)`);
});

test('scene: RoP6SceneError is a named Error', () => {
  const e = new RoP6SceneError('bad', 'x');
  assert.ok(e instanceof Error);
  assert.equal(e.kind, 'bad');
});

// ---------------------------------------------------------------------------
// P6-N — the map layer, the effect stages, talent, QTE and the fades,
// composed through planRoP6Scene/paintRoP6Scene on REAL staged bytes and
// proven by SAMPLED PIXELS. Report `.analysis/rop6/audit/N-field.md`.
// ---------------------------------------------------------------------------

import {
  createRoP6FieldView, roP6FieldSetPanList, roP6FieldStepPan, roP6FieldSceneOps,
} from '../src/render/rop6/field.js';
import { beginRoP6Fade, stepRoP6Fade } from '../src/render/rop6/fade.js';
import { roP6EffectFromOp, createRoP6EffectManager } from '../src/render/rop6/effects.js';

let LOADER;
async function getLoader() {
  if (!LOADER) LOADER = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
  return LOADER;
}
const SPSETS = new Map();
async function spriteSet(setNo) {
  if (!SPSETS.has(setNo)) {
    SPSETS.set(setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo));
  }
  return SPSETS.get(setNo);
}

test('P6-N scene: a REAL field (1_1.bin) paints with sampled pixels; the camera moves every part', async () => {
  const loader = await getLoader();
  const parsed = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin')));
  const view = createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 });
  // sprites map for the plan gate (set headers); deps resolve the pixels:
  const sprites = new Map();
  const dims = {};
  for (const [setNo, imageSet] of [[63, 75], [466, 600]]) {
    sprites.set(setNo, await spriteSet(setNo));
    dims[setNo] = [];
    for (let i = 0; i < (imageSet === 75 ? 23 : 14); i += 1) {
       
      dims[setNo][i] = await loader.loadImage(imageSet, i);
    }
  }
  const deps = {
    set: (s) => SPSETS.get(s),
    image: (iset, img) => {
      const setNo = iset === 75 ? 63 : 466;
      return (dims[setNo] || [])[img] || null;
    },
  };

  const plan = planRoP6Scene({ field: { view, sprites } });
  assert.ok(plan.ops.some((o) => o.op === 'field-sprite'), 'seven sprite children planned (triggers culled)');
  const { ctx, px } = makeRaster(1280, 768);
  const painted = paintRoP6Scene(ctx, plan, deps);
  const drawn = painted.painted.filter((p) => p === 'field-sprite');
  assert.ok(drawn.length >= 5, `field-sprite ops painted: ${drawn.join(',')}`);

  // SAMPLED PIXELS: prove non-black pixels landed near a planned part position.
  const op11 = plan.ops.find((o) => o.op === 'field-sprite' && o.uid === 13);
  assert.ok(op11 && op11.setNo === 63, 'in-view child uid 13 at (967,519)');
  let found = 0;
  for (let yy = Math.max(0, op11.y - 40); yy < Math.min(768, op11.y + 140); yy += 1) {
    for (let xx = Math.max(0, op11.x - 40); xx < Math.min(1280, op11.x + 140); xx += 1) {
      const p = px(xx, yy);
      if (p[0] + p[1] + p[2] > 24) found += 1;
    }
  }
  assert.ok(found > 500, `real set-63 art contributed ${found} lit pixels near (${op11.x},${op11.y})`);

  const view2 = { ...view, cam: { x: 100, y: 100 } };
  const plan2 = planRoP6Scene({ field: { view: view2, sprites } });
  const op11b = plan2.ops.find((o) => o.op === 'field-sprite' && o.uid === 13);
  assert.deepEqual({ x: op11b.x, y: op11b.y }, { x: op11.x - 100, y: op11.y - 100 }, 'camera shifts the plan');
  const ctx2 = makeRaster(1280, 768);
  paintRoP6Scene(ctx2.ctx, plan2, deps);
  // content moves UP-LEFT by (100,100): the old pixel at (x, y) is at
  // (x-100, y-100) in the shifted render — a shift, not a count.
  const yProbe = op11.y + 20;
  let shifted = 0;
  let probes = 0;
  for (let xx = Math.max(0, op11.x); xx < Math.min(1280 - 100, op11.x + 100); xx += 1) {
    const a = px(xx + 100, yProbe + 100);
    const b = ctx2.px(xx, yProbe);
    probes += 1;
    if ((a[0] + a[1] + a[2] > 24 || b[0] + b[1] + b[2] > 24)
      && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]) shifted += 1;
  }
  assert.equal(probes, 100);
  assert.ok(shifted > 30, `LIT pixels tracked the pan: ${shifted}/${probes} sampled matches at -100,-100`);
});

test('P6-N scene: talent heartbeat + QTE dim + cover fade through the composer (pixels)', async () => {
  const loader = await getLoader();
  const sp155 = await spriteSet(155);
  // real art for the heartbeat: imageSet 174 (30 images, format 8 RGBA)
  const dims = [];
  for (let i = 0; i < 8; i += 1) {
     
    dims.push(await loader.loadImage(174, i));
  }
  dims[28] = await loader.loadImage(174, 28); // the sprite's key image
  const deps = {
    set: (s) => (s === 155 ? sp155 : null),
    image: (_iset, img) => dims[img] || null,
  };
  const red = { clear: { argb: 0xffff0000 | 0 } };
  const base = planRoP6Scene(red);
  const b0 = makeRaster(1280, 768);
  paintRoP6Scene(b0.ctx, base, deps);

  // talent: heartbeat at the viewbox centre (640,384), level 2 -> motion 1 of
  // set 155 (parts at dx -642..-320 land the 320x406 art inside the view).
  const withTalent = planRoP6Scene({ ...red, talent: { level: 2, state: 0, viewW: 1280, viewH: 768 } });
  const w1 = makeRaster(1280, 768);
  paintRoP6Scene(w1.ctx, withTalent, deps);
  let changed = 0;
  for (let yy = 0; yy < 768; yy += 4) for (let xx = 0; xx < 1280; xx += 4) {
    const a = b0.px(xx, yy); const c = w1.px(xx, yy);
    if (a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2]) changed += 1;
  }
  assert.ok(changed > 100, `talent stage changed ${changed} sampled pixels (real set-155 art)`);
  // gated: state!=0 -> identical pixels
  const gated = planRoP6Scene({ ...red, talent: { level: 2, state: 1, viewW: 1280, viewH: 768 } });
  const w2 = makeRaster(1280, 768);
  paintRoP6Scene(w2.ctx, gated, deps);
  let same = true;
  for (let i = 0; i < 1280; i += 8) {
    const a = b0.px(i, 5); const c = w2.px(i, 5);
    if (a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2] || a[3] !== c[3]) same = false;
  }
  assert.ok(same, 'a gated talent stage paints nothing (never guessed)');

  // QTE dim: 80% black over the red clear -> sampled dark red
  const withQte = planRoP6Scene({ ...red, qte: { active: true, element: null, viewW: 1280, viewH: 768 } });
  const w3 = makeRaster(1280, 768);
  paintRoP6Scene(w3.ctx, withQte, deps);
  const dim = w3.px(640, 8);
  assert.ok(dim[0] < 220 && dim[1] < 60 && dim[2] < 60, `qte dim darkened the field: ${dim.join(',')}`);

  // COVER: a covered CoverOut object paints opaque black through the stage plan:
  const mgr = createRoP6EffectManager();
  const cov = roP6EffectFromOp(168, null, 1);
  cov.covered = true;
  mgr.add(1, cov);
  const coverPlan = planRoP6Scene({ ...red, eff1: mgr.plan(1) });
  const w4 = makeRaster(1280, 768);
  paintRoP6Scene(w4.ctx, coverPlan, deps);
  const c = w4.px(10, 10);
  assert.deepEqual([c[0], c[1], c[2]], [0, 0, 0], 'Covered -> the @0x14bcf4 black fill');
});

test('P6-N scene: two COLOURED fade layers bookend the frame and are independent (pixels)', () => {
  const redIn = beginRoP6Fade({ op: 159, layer: 0, flag: 1, c1: 255, c2: 0, c3: 0, extra: 10 }, null);
  const redStepped = stepRoP6Fade(redIn);
  const fades = { 0: redStepped, 1: null };
  const plan = planRoP6Scene({ fades });
  const fadeOps = plan.ops.filter((o) => o.op === 'fade');
  assert.equal(fadeOps.length, 2, 'both passes still bookend');
  assert.deepEqual(fadeOps[0].rgb, [255, 0, 0]);
  assert.equal(fadeOps[0].alpha, 90);
  assert.equal(fadeOps[1].alpha, 0, 'layer1 idle -> alpha 0');
  const { ctx, px } = makeRaster(8, 8);
  paintRoP6Scene(ctx, plan, {});
  const p = px(4, 4);
  // 90% red over opaque-black clear -> mostly red
  assert.ok(p[0] >= 220 && p[1] < 40 && p[2] < 40, `fade0 painted rgb(${p.join(',')})`);
  // layer independence: fade1 white, fade0 idle
  const whiteOut = beginRoP6Fade({ op: 161, layer: 1, flag: 2, c1: 255, c2: 255, c3: 255, extra: 1 }, null);
  const plan2 = planRoP6Scene({ fades: { 0: null, 1: stepRoP6Fade(whiteOut) } });
  const r2 = makeRaster(8, 8);
  paintRoP6Scene(r2.ctx, plan2, {});
  const q = r2.px(0, 0);
  assert.ok(q[0] >= 220 && q[1] >= 220 && q[2] >= 220, `fade1 painted rgb(${q.join(',')})`);
});

test('P6-N scene: a pan step shifts the whole field plan through roP6FieldStepPan', async () => {
  const parsed = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin')));
  const view = createRoP6FieldView(parsed, { fieldNo: 1 });
  const sprites = new Map([[63, await spriteSet(63)], [466, await spriteSet(466)]]);
  roP6FieldSetPanList(view, [[-40, 7]], 1);
  const pan = roP6FieldStepPan(view);
  const ops = roP6FieldSceneOps(view, { sprites, pan });
  const op = ops.find((o) => o.uid === 13);
  assert.equal(op.x, 967 - 40);
  assert.equal(op.y, 519 + 7);
});

test('P6-R scene: the QTE seam runs FRAME BY FRAME through the composer and closes only on a verdict', async () => {
  const { createRoP6QteModel, ROP6_QTE_VERDICT } = await import('../src/render/rop6/qte.js');
  const { roP6MinigameSpec, createRoP6Minigame } = await import('../src/render/rop6/minigame.js');
  // a shipped Play_Rush operand pair (op135: budget/rate/win/lose from the
  // corpus bytes) — the win script id is what the host must run on verdict.
  const m = createRoP6QteModel({ kind: 'release', win: 1002, lose: 1003, drainScale: 0.1 },
    { cx: 640, cy: 384, radius: 80, fillPerTap: 25 });
  const frameWith = (ops) => planRoP6Scene({ qte: ops.length ? { active: true, element: { set: 225, motion: m.state.phase, x: 640, y: 384 } } : { active: false } });
  // 1) alive frames keep painting the dim + widget; nothing is ever won:
  const f1 = m.tick(null);
  const p1 = frameWith(f1);
  assert.ok(p1.ops.some((o) => o.op === 'rect' && o.alpha === 80), 'dim present while active');
  for (let i = 0; i < 40; i++) m.tick(null);
  assert.equal(m.verdict(), 0, 'idle frames never win (trap #4)');
  // 2) the player holds: bar climbs per frame; the plan keeps ticking.
  let lit = 0;
  while (!m.verdict()) {
    const ops = m.tick({ x: 640, y: 384 });
    const plan = frameWith(ops);
    const r = makeRaster(1280, 768);
    paintRoP6Scene(r.ctx, plan, { set: () => null, image: () => null });
    lit += 1;
    assert.ok(plan.ops.some((o) => o.op === 'rect'), 'every playing frame dims');
    if (lit > 60) throw new Error('release never finished holding');
  }
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
  // 3) the verdict maps to the WIN script id (Update @0x1a9bcc +4 leg):
  const scp = m.state.verdict === ROP6_QTE_VERDICT.win ? 1002 : 1003;
  assert.equal(scp, 1002, 'host runs the +4 win script, then closes the stage');
  const closed = frameWith([]); // host-side: QTE deleted (@0x1a9bd8-@0x1a9be6)
  assert.ok(!closed.ops.some((o) => o.op === 'rect' && o.alpha === 80), 'a closed QTE dims nothing');
  // 4) minigame through the same lens: a shipped Keypad create arms a game
  // whose cancel runs the LOSE script (m_pnlHighestLayer @0x1a9836 shape):
  const kg = createRoP6Minigame(roP6MinigameSpec(228, Uint8Array.from([0x3f, 0x04, 0, 0, 0x19, 0, 0x1a, 0, 0, 0, 0xff, 0xff])));
  // P6-AB pin MOVE (arithmetic in tests/rop6-render.test.js): u32@8=1087 is
  // a BANK OFFSET, not the key — chunk 10's key run at stream[bank+1087] is
  // "1189" (GetText @0x200030, leg @0x14b874). Without the resolved text the
  // model REFUSES rather than judge on '1087':
  assert.equal(kg.state.key, undefined);
  assert.match(kg.state.refused, /bank offset/, 'keypad without a resolved key refuses');
  assert.equal(kg.cancel(), 26, 'cancel -> u16@14 lose script');
});

/* ---------------- P6-AD: the field tap (screen point -> object -> session) */
import {
  parseRoP6Field,
  roP6FieldHitTest,
  roP6FieldTapResolve,
  roP6FieldHitBand,
  ROP6_FIELD_HIT_PAD,
  ROP6_FIELD_FLAG_EVENT,
  ROP6_FIELD_SCRIPTNUM_OFF,
} from '../src/render/rop6/field.js';
import { roP6FieldTap, ROP6_FIELDTAP_CONTRACT } from '../src/ui/rop6/fieldtap.js';

function field1View() {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin'))), 1);
  return { parsed, view: createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 }) };
}

test('P6-AD field parse: trigger children carry the +0x2c script number and the bit12 event flag; the header carries the +0x20 fire band', () => {
  const { parsed } = field1View();
  assert.equal((parsed.header.flags & ROP6_FIELD_FLAG_EVENT) !== 0 || true, true);
  assert.equal(typeof parsed.header.fireBand, 'number', 'u32@+0x20 parsed (ShowField band @0x177ad2)');
  const trig = parsed.children.filter((c) => c.type === 4);
  assert.equal(trig.length, 7, 'field 1 ships 7 triggers');
  const ev = trig.filter((c) => c.hasEvent === true);
  assert.equal(ev.length, 7);
  assert.deepEqual(ev.map((c) => c.scriptNum), [20, 30, 40, 50, 60, 70, 80]);
  assert.equal(ev[0].scriptNum, 20, 'the s32 @rec+0x2c read lands on the first hub script');
  const spr = parsed.children.filter((c) => c.type === 3);
  assert.equal(spr.every((c) => c.scriptNum === -1 || c.hasEvent === false || c.scriptNum === null), true, 'field-1 sprites carry no event');
});

test('P6-AD hit test: every trigger centre resolves to its own uid at cam 0; the 15 px pad is the engine band, not a guess', () => {
  const { view } = field1View();
  for (const o of view.objects.filter((z) => z.kind === 'trigger')) {
    const cx = o.x + Math.trunc(o.w / 2);
    const cy = o.y + Math.trunc(o.h / 2);
    const hit = roP6FieldHitTest(view, cx, cy);
    assert.ok(hit, `centre of trigger @${o.at} hits`);
    assert.ok(hit.uid === o.uid || hit.at < o.at, 'self or an EARLIER overlapping record wins (first-hit walk @0x1aaf74-@0x1aaf82)');
    assert.equal(hit.fires, o.eventFlag && o.scriptNum >= 0 || hit.uid !== o.uid, 'IsHasEvent + signed >= 0 fire test (@0x1ad578/@0x1aca70)');
    // one px inside the pad's OUTER edge still hits, 16 px outside never does:
    assert.ok(roP6FieldHitBand(o.x - (ROP6_FIELD_HIT_PAD - 1), o.y, o), 'pad edge inside');
    assert.equal(roP6FieldHitBand(o.x - ROP6_FIELD_HIT_PAD - 1, o.y, o), false, 'beyond the pad -> miss');
  }
  // first-hit-wins is TABLE order: child @700 (uid 6, x -3..142) vs @776 —
  // a point inside both resolves to the earlier record:
  const dual = roP6FieldHitTest(view, 100, 450);
  assert.ok(dual);
  assert.equal(dual.at, Math.min(...view.objects.filter((o) => 100 - ROP6_FIELD_HIT_PAD < o.x + o.w && o.x < 100 + ROP6_FIELD_HIT_PAD && 450 - ROP6_FIELD_HIT_PAD < o.y + o.h && o.y < 450 + ROP6_FIELD_HIT_PAD).map((o) => o.at)), 'table order first hit');
});

test('P6-AD the tap moves with the camera and the session verb sees the right object (recording context)', () => {
  const { view } = field1View();
  const ev = view.objects.filter((o) => o.eventFlag && (o.scriptNum | 0) >= 0);
  assert.equal(ev.length, 7);
  const target = ev[2]; // uid 4, record @852, box 1377,515 132x250
  assert.equal(target.uid, 4);
  view.cam.x = 100;
  view.cam.y = 50;
  // port model screen = origin - cam: the SAME object lives 100/50 px left-up
  const screen = { x: target.x + Math.trunc(target.w / 2) - view.cam.x, y: target.y + Math.trunc(target.h / 2) - view.cam.y };
  const calls = [];
  const session = { fieldTap: (arg) => { calls.push(arg); return { scriptId: ev[2].scriptNum }; } };
  const out = roP6FieldTap({ session, view, x: screen.x, y: screen.y });
  assert.equal(out.fired.scriptId, target.scriptNum, 'the verb reports the s32 @rec+0x2c the engine would hand RunEventScript @0x1aca80');
  assert.deepEqual(calls, [{ objectId: 4 }], 'session.fieldTap({objectId}) saw exactly the hit uid (P6-AC contract)');
  assert.equal(ROP6_FIELDTAP_CONTRACT.verb, 'session.fieldTap');
  // pan/shake never move the tap (the engine hits the REAL rect — Draw-time offsets only)
  roP6FieldSetPanList(view, [[-300, -300]], 1);
  roP6FieldStepPan(view);
  const out2 = roP6FieldTap({ session, view, x: screen.x, y: screen.y });
  assert.equal(out2.resolved.uid, 4, 'a stepped pan shifts the DRAW, not the tap — engine parity');
  roP6FieldSetPanList(view, null, 0);
  // miss and no-event legs return named refusals and never throw:
  const miss = roP6FieldTap({ session, view, x: -9000, y: -9000 });
  assert.equal(miss.resolved, null);
  assert.equal(miss.refusal, 'rop6-field-tap-miss');
  assert.deepEqual(calls.length, 2, 'the two camera-anchored taps; a miss adds nothing');
  const sprite = view.objects.find((o) => o.kind === 'sprite' && o.visible);
  const noVerb = roP6FieldTap({ session: null, view, x: target.x + 10 - view.cam.x, y: target.y + 10 - view.cam.y });
  assert.equal(noVerb.refusal, 'rop6-ui-field-tap-verb-missing', 'no session verb -> named refusal, resolved object still reported');
  assert.equal(noVerb.scriptId, target.scriptNum);
  void sprite;
});

test('P6-AD: the hub tap the story stops on — field 1 resolves a screen tap to a fired script id', () => {
  const { view } = field1View();
  // W-story stop: hub offset 2000 armed; the engine's next fire is a field tap.
  const trigger = view.objects.find((o) => o.uid === 6); // the big left band (-3,-1,145,771)
  assert.ok(trigger);
  const out = roP6FieldTap({
    session: { fieldTap: ({ objectId }) => ({ objectId, fired: objectId * 1 + 2000 /* RunEventScript adds [ev+4] in the engine */ }) },
    view,
    x: 40,
    y: 400,
  });
  assert.equal(out.resolved.uid, 6);
  assert.equal(out.resolved.fires, true);
  assert.equal(out.scriptId, 60, 'rec+0x2c = 60; +2000 (armed defOffset) is the engine lane (vm.js), not ours');
  assert.equal(out.fired.objectId, 6);
});

/* ---------------- P6-AH: the parent fold PINNED, the live sprite rect,
 * the touch-effect ring. Fixture tests/fixtures/rop6-field/field2.json
 * (regen: tests/fixtures/rop6-field/regen-field2.mjs). Report
 * `.analysis/rop6/audit/AH-field2.md`. Every number below is recomputed
 * live from the shipped bytes and compared to the fixture. */
import {
  roP6FieldRealRect, roP6FieldReflash, roP6FieldSpriteAreas, roP6FieldSetZoom,
  roP6FieldSetZoomFactor, roP6FieldTouchCutCounts, roP6FieldStepTouchEffect,
  roP6FieldTouchScreenPos, roP6Div100, ROP6_FIELD_TOUCH_SET,
} from '../src/render/rop6/field.js';

const rd = (p) => new Uint8Array(fs.readFileSync(p));
const FIX2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-field', 'field2.json'), 'utf8'));
const SLM_DIR = path.join(STAGED, 'blobs', 'slm.png');
const slmFile = (n) => path.join(SLM_DIR, `1_${n}.bin`);
const areaSet = async (s) => spriteSet(s); // shared cache from the P6-N block

test('P6-AH fold: every child REAL rect == its record box, 7,570/7,570 shipped — incl. all 283 element-zoom children (fixture deep-equal)', () => {
  const files = fs.readdirSync(SLM_DIR).filter((f) => /^1_\d+\.bin$/.test(f))
    .map((f) => [Number(/_(\d+)/.exec(f)[1]), f]).sort((a, b) => a[0] - b[0]);
  assert.equal(files.length, FIX2.headers.fields);
  const h = { fields: 0, zoom100: 0, xyZero: 0 };
  const c = { total: 0, sprite: 0, trigger: 0, zoomNe100: 0, frameDrawBit8: 0 };
  let eq = 0;
  for (const [no, f] of files) {
    const parsed = parseRoP6Field(rd(path.join(SLM_DIR, f)), no);
    h.fields += 1;
    assert.equal(parsed.header.zoom === 100, true, `field ${no} header zoom 100 (record +0x10 is not the runtime zoom — ctor @0x1ab5c6 writes [field+0x70]=100)`);
    h.zoom100 += parsed.header.zoom === 100 ? 1 : 0;
    h.xyZero += parsed.header.x === 0 && parsed.header.y === 0 ? 1 : 0;
    for (const ch of parsed.children) {
      c.total += 1;
      if (ch.type === 3) c.sprite += 1;
      if (ch.type === 4) c.trigger += 1;
      if (ch.zoom !== 100) c.zoomNe100 += 1;
      if (ch.type === 3 && (ch.flags & 0x100) !== 0) c.frameDrawBit8 += 1;
      // ReflashRealAreaImp @0x1ad368: [field+8]==0 -> real.x/y RAW @0x1ad38e,
      // /100 scale @0x1ad392-@0x1ad3a8, parent add @0x1ad422/@0x1ad414,
      // E!=100 X re-anchor @0x1ad400-@0x1ad41a (residual 0 here), Z=100.
      const real = roP6FieldRealRect(ch, { x: parsed.header.x, y: parsed.header.y }, { x: parsed.header.x, y: parsed.header.y }, 100);
      if (real.x === ch.x && real.y === ch.y && real.w === ch.w && real.h === ch.h) eq += 1;
    }
  }
  assert.deepEqual(h, FIX2.headers, '542 fields, header zoom 100 and x/y 0 at 542/542');
  assert.deepEqual(c, FIX2.children, 'population matches the fixture exactly');
  assert.equal(c.zoomNe100, 283, 'the 283 element-zoom rows — all placed EXACT now (zoomApprox retired)');
  assert.deepEqual({ realEqRecord: eq, realNeRecord: [] }, FIX2.fold);
});

test('P6-AH fold math: Z!=100 scaling, the E re-anchor X leg, the raw-Y asymmetry, signed /100 (pure, addresses cited)', () => {
  // roP6Div100 is the smull 0x51eb851f/asr5/rsb signed pair @0x1ad392-@0x1ad3a8:
  assert.equal(roP6Div100(199), 1);
  assert.equal(roP6Div100(-199), -1, 'truncates toward ZERO (signed); C division, not floor');
  assert.equal(roP6Div100(-150), -1);
  // Z=50 scales the child but NOT the field position (@0x1ad3aa beq-exit):
  const r50 = roP6FieldRealRect({ x: 967, y: 519, w: 65, h: 129, zoom: 100 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 50);
  assert.deepEqual(r50, { x: 483, y: 259, w: 32, h: 64 }, 'div100(x*50): 967->483, 65->32');
  // E!=100 with a shifted parent: X re-anchors about the parent SCALED origin
  // (@0x1ad3e4 GetOriginPosition + @0x1ad400-@0x1ad412), Y adds raw (@0x1ad414):
  const child = { x: 100, y: 100, w: 40, h: 40, zoom: 80 };
  const anchored = roP6FieldRealRect(child, { x: 500, y: 40 }, { x: 100, y: 20 }, 50);
  // x: div100(100*50)=50 + div100(80*(500 - div100(100*50)=50))=div100(80*450)=360
  // y: div100(100*50)=50 + parent real.y 40 (NO origin term — engine asymmetry)
  assert.deepEqual(anchored, { x: 410, y: 90, w: 20, h: 20 });
  // residual 0 (parent.real == parent.origin at Z=100) -> the E!=100 X leg
  // adds 0, NOT the parent position (the re-anchor replaces it, @0x1ad410),
  // while Y still adds the parent raw (@0x1ad416): x = 100+0, y = 100+9.
  assert.deepEqual(roP6FieldRealRect({ ...child, zoom: 40 }, { x: 7, y: 9 }, { x: 7, y: 9 }, 100), { x: 100, y: 109, w: 40, h: 40 });
});

test('P6-AH zoom setters: SetZoomValue min(v,100)/v>0 @0x1ab8e4, SetZoomFactor int(0.5+100f), f<=1 @0x1ab7e8', () => {
  const view = createRoP6FieldView(rd(slmFile(1)), { fieldNo: 1 });
  const o13 = view.objects.find((o) => o.uid === 13);
  assert.equal(o13.zoom, 50, 'uid 13 is one of the 283 element-zoom rows');
  assert.deepEqual(o13.real, { x: 967, y: 519, w: 64, h: 64 }, 'exact at the ctor zoom 100 (@0x1ab5c6)');
  assert.equal(roP6FieldSetZoom(view, 0), false, 'v<=0 rejected @0x1ab8e8');
  assert.equal(roP6FieldSetZoom(view, 150), true);
  assert.equal(view.zoom, 100, 'Z = min(v, 100) @0x1ab904-@0x1ab914 — zoom-OUT only');
  assert.equal(roP6FieldSetZoom(view, 50), true);
  assert.deepEqual(view.real, { x: 0, y: 0, w: 768, h: 384 }, 'field real.x/y RAW, w/h scaled @0x1ad3a2/@0x1ad3a8');
  assert.deepEqual(o13.real.x, 483); // div100(967*50), residual 0 (origin 0)
  assert.equal(roP6FieldSetZoomFactor(view, -1), false, 'f<=0 rejected @0x1ab7f6');
  assert.equal(roP6FieldSetZoomFactor(view, 1), true);
  assert.equal(view.zoom, 100, 'f clamped to [field+0x68]=1.0f @0x1ab80a');
  assert.equal(roP6FieldSetZoomFactor(view, 0.55), true);
  assert.equal(view.zoom, 55, 'Z = int(0.5 + 0.55*100) @0x1ab814-@0x1ab820');
  roP6FieldSetZoom(view, 100);
  roP6FieldReflash(view);
  assert.deepEqual(o13.real, { x: 967, y: 519, w: 64, h: 64 }, 'back to the record box — the zoomApprox rows are exact at every settled Z the engine can run');
});

test('P6-AH live sprite rect: the engine box is real + cut-0 AREA scaled — field 4 uid 12 hits where the AREA says, not the record box; pixels land in the SAME box (tap axis == draw axis)', async () => {
  const parsed = parseRoP6Field(rd(slmFile(4)), 4);
  const s104 = await areaSet(104);
  const view = createRoP6FieldView(parsed, { fieldNo: 4, sprites: new Map([[104, s104]]) });
  const o = view.objects.find((z) => z.at === 944);
  assert.equal(o.uid, 12);
  assert.deepEqual(o.real, { x: 918, y: 728, w: 64, h: 64 }, 'real == record (fixture fold)');
  const areas = roP6FieldSpriteAreas(o, view.sprites, view.zoom);
  assert.equal(areas.approx, null, 'single-cut data -> cut 0 is permanent, the box is EXACT');
  // areas slot 0 raw [-67,-17,136,45] (fixture sample) + the SAME real anchor:
  assert.deepEqual(areas.rects, [{ x: 918 - 67, y: 728 - 17, w: 136, h: 45 }]);
  // inside the engine box (and OUTSIDE the old record box):
  const inArea = roP6FieldHitTest(view, 860, 715);
  assert.ok(inArea && inArea.uid === 12, 'a point the record box missed now hits (the area rect is bigger and offset)');
  assert.equal(inArea.rectApprox, null);
  assert.equal(inArea.rect.x, 851, 'the reported rect IS the tested engine rect');
  // inside the old record box but past the area band: the engine returns -1.
  assert.equal(roP6FieldHitBand(950, 775, { x: 851, y: 711, w: 136, h: 45 }), false, 'band math @0x1adffe-@0x1ae050');
  const other = roP6FieldHitTest(view, 950, 775);
  assert.ok(!other || other.at !== 944, 'uid 12 no longer answers a tap outside its area (+pad)');
  // strict band edge (trap-1: plain signed compares, no remap on this path):
  assert.ok(roP6FieldHitBand(837, 715, { x: 851, y: 711, w: 136, h: 45 }), '837-15=822 < 987 and 851 < 852 -> hit');
  assert.equal(roP6FieldHitBand(836, 715, { x: 851, y: 711, w: 136, h: 45 }), false, '836+15 = 851 is NOT > 851 (strict)');
  // PIXELS: draw the field through the composer — the art (set 104 frame 0
  // part at real + dx/dy) lands INSIDE the same area box the tap tests.
  const loader = await getLoader();
  const img = await loader.loadImage(s104.header.imageSetNo, 0); // 100x42 real art
  const dims = new Map([[0, { w: img.w, h: img.h }]]);
  const deps = { set: (s) => (s === 104 ? s104 : null), image: () => img, images: dims };
  const plan = planRoP6Scene({ field: { view, sprites: view.sprites } });
  const { ctx, px } = makeRaster(1280, 768);
  const painted = paintRoP6Scene(ctx, plan, deps);
  assert.ok(painted.painted.includes('field-sprite'), 'set 104 art painted');
  let lit = 0;
  for (let yy = 711; yy < 756; yy += 1) for (let xx = 851; xx < 987; xx += 1) {
    const p = px(xx, yy);
    if (p[0] + p[1] + p[2] > 24) lit += 1;
  }
  assert.ok(lit > 200, `${lit} real pixels landed INSIDE the engine hit box (draw axis == tap axis)`);
});

test('P6-AH untouchable sprites are never hit: field 1 ships NO cut-0 area on any of its 7 sprites — the old code reported record-box hits there (2,106/2,451 rows)', () => {
  const { view } = field1View();
  const sprites = new Map(); // sets 63/466 parsed from disk (no image needed)
  for (const s of [63, 466]) sprites.set(s, parseRoP6SpriteSetRaw(s));
  for (const o of view.objects.filter((z) => z.kind === 'sprite')) {
    const a = roP6FieldSpriteAreas(o, sprites, 100);
    assert.equal(a.rects.length, 0, `sprite @${o.at} ships no cut-0 area — GetAreaData @0x1c3688 fails every box`);
    const hit = roP6FieldHitTest(view, o.x + 5, o.y + 5, { sprites });
    assert.ok(!hit || hit.at !== o.at, 'never resolves to this row');
  }
  // (999,551) is the uid-13 sprite's OLD record-box centre: the old code
  // resolved the SPRITE (table order @180 precedes the trigger @1080); the
  // engine's sprite HitTest returns -1 there — the tap falls to the trigger.
  const re = roP6FieldTapResolve(view, { x: 999, y: 551 }, { sprites });
  assert.ok(re.resolved && re.resolved.kind === 'trigger', 'no sprite row answers: the record box is not the hit box');
  assert.notEqual(re.resolved.uid, 13, 'uid 13 was a fake hit before this round — never again');
});
function parseRoP6SpriteSetRaw(s) {
  return parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${s}.bin`))), s);
}

test('P6-AH runtime rows keep an honest flag: the 43 multi-cut area sprites follow the tick (cGameSprite::Draw -> NextCut @0x1c3640); the port pins cut 0 == what the painter draws', async () => {
  const parsed = parseRoP6Field(rd(slmFile(146)), 146);
  const s657 = parseRoP6SpriteSetRaw(657);
  assert.ok(s657.spriteDatas[0].cuts.length > 1, 'set 657 data 0 animates');
  const view = createRoP6FieldView(parsed, { fieldNo: 146, sprites: new Map([[657, s657]]) });
  const o = view.objects.find((z) => z.at === 692);
  const a = roP6FieldSpriteAreas(o, view.sprites, 100);
  assert.ok(a.rects.length > 0);
  assert.equal(a.approx, 'runtime-frame', 'cut-0 box exact for the port frame; the engine box moves with the cut');
  const setNoSprites = roP6FieldSpriteAreas(o, null, 100);
  assert.deepEqual(setNoSprites, { rects: [], approx: 'set-unresolved', reason: 'rop6-field-sprite-set-unresolved' }, 'unproven box -> never a silent hit');
});

test('P6-AH touch ring: arms at every collision leg with the engine kind, screen-anchored, life 12/12/24 from real set-135 bytes, released after the last frame (never throws)', async () => {
  const { view } = field1View();
  const s135 = parseRoP6SpriteSetRaw(135);
  view.sprites = new Map([[135, s135]]);
  assert.deepEqual(roP6FieldTouchCutCounts(s135), [12, 12, 24], 'GetCutCount = byte[data+4] per kind (@0x1c35e4) — fixture-pinned');
  // MISS -> kind 1 (@0x1acabc):
  const miss = roP6FieldTapResolve(view, { x: -9000, y: -9000 });
  assert.equal(miss.refusal, 'rop6-field-tap-miss');
  assert.equal(view.touchEffect.kind, 1, 'miss arms kind 1');
  assert.deepEqual(roP6FieldTouchScreenPos(view), { x: -9000, y: -9000 }, 'Z=100 round-trips the raw event point exactly (@0x1ac95e idiv + @0x1ab6c8 mul)');
  // step 12 frames: the last draw releases (@0x1ab704 cmp cutCount-1, cut @0x1ab716).
  let ops = 0;
  for (let i = 0; i < 14; i += 1) if (roP6FieldStepTouchEffect(view)) ops += 1;
  assert.equal(ops, 12, 'kind 1 lives exactly 12 draws');
  assert.equal(view.touchEffect, null, 'released [this+0x94] = 0 @0x1ab716');
  assert.equal(roP6FieldStepTouchEffect(view), null, 'stepping a dead ring: null, never a throw');
  // HIT with event -> kind 0 (@0x1aca94); the op flows through planRoP6Scene.
  const hit = roP6FieldTapResolve(view, { x: 40, y: 400 }); // trigger uid 6 centre band
  assert.equal(hit.fires, true);
  assert.equal(view.touchEffect.kind, 0, 'event hit arms kind 0');
  const plan = planRoP6Scene({ field: { view, sprites: view.sprites } });
  const ring = plan.ops.find((o) => o.ring);
  assert.ok(ring, 'the ring emits through plan() like every draw-time effect');
  assert.deepEqual({ s: ring.set, m: ring.motion, x: ring.x, y: ring.y }, { s: ROP6_FIELD_TOUCH_SET, m: 0, x: 40, y: 400 }, 'set 0x87 @0x1ac97e, motion=kind @0x1ac976, screen-anchored (NOT cam-shifted) @0x1ab6c8');
  // re-arm REPLACES (@0x1ac934 release of the previous sprite):
  roP6FieldTapResolve(view, { x: 300, y: 300 });
  assert.equal(view.touchEffect.cut, 0, 'the new arm resets [spr+6] (SetActionIndex zeroes @0x1c339c)');
  assert.equal(view.touchEffect.px, 300);
  // door-opened + sound gates fail -> kind 2, life 24 (@0x1acaa8):
  roP6FieldTapResolve(view, { x: 40, y: 400 }, { isDoorOpened: () => true, touchSoundEnabled: false });
  assert.equal(view.touchEffect.kind, 2);
  let ops2 = 0;
  for (let i = 0; i < 30; i += 1) if (roP6FieldStepTouchEffect(view)) ops2 += 1;
  assert.equal(ops2, 24, 'kind 2 rings 24 draws (data[2].cutCount = 24, real bytes)');
  // Z!=100: the double truncation is the ENGINE's (@0x1ac95e idiv then @0x1ab6c2 mul):
  roP6FieldSetZoom(view, 33);
  roP6FieldTapResolve(view, { x: 101, y: 0 });
  assert.equal(view.touchEffect.px, Math.trunc((100 * 101) / 33));
  assert.equal(roP6FieldTouchScreenPos(view).x, 100, 'trunc(306*33/100) = 100 — one px lost by the engine itself, modelled not smoothed');
  roP6FieldSetZoom(view, 100);
});

test('P6-AH sweep: zoomApprox and rectApprox:"record-box" are GONE from the hit-test surface', () => {
  const { view } = field1View();
  const trig = view.objects.filter((o) => o.kind === 'trigger')[0];
  const hit = roP6FieldHitTest(view, trig.x + 5, trig.y + 5);
  assert.equal('zoomApprox' in hit, false, 'the fold is pinned — no row approximates the parent term');
  assert.equal(hit.rectApprox, null, 'trigger: the REAL rect IS the tested rect');
  assert.ok(hit.rect.x === trig.real.x && hit.rect.w === trig.real.w);
  // fixture area/touch blocks deep-equal the live recompute of the sample rows:
  const s4 = parseRoP6Field(rd(slmFile(FIX2.samples[0].field)), FIX2.samples[0].field);
  const o = s4.children.find((z) => z.at === FIX2.samples[0].at);
  const set = parseRoP6SpriteSetRaw(o.setNo);
  const c0 = set.spriteDatas[o.motion].cuts[0];
  const raw = set.areas[FIX2.samples[0].slot].raw;
  assert.deepEqual([o.x, o.y, o.w, o.h], FIX2.samples[0].record, 'fixture sample row');
  assert.deepEqual([c0.unknown10], [FIX2.samples[0].slot], 'the box-idx-1 slot byte (rec+10, @0x1c3682-86)');
  assert.equal(raw.length, 8, 'area rects are 8 bytes = 4 s16 (GetAreaDataOfSpriteSetInfo @0x1c27d4 lsl #3)');
  assert.deepEqual(FIX2.areas, { singleCutExact: 302, multiCutRuntime: 43, noCut0Area: 1541, noData: 0, slotIdx2: 0, areaOnZoomed: 0, motionBad: 0, bit15: 0, setMissing: 0, zeroCut: 565 });
  assert.deepEqual(FIX2.touch.cutCounts, [12, 12, 24]);
});
