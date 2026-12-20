/**
 * RoP5 UI/QTE/seam regression suite (P5-UI-08, P5-UI-13, P5-UI-14, P5-UI-23):
 * slide hit plates, form-41 frame plates, form-31 visibility, staffroll
 * TouchSkip, tint compositing, vignette height, and tile-seam bleed.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  createRoP5RollNumberLock,
  ROP5_ROLL_FORM_PLATES,
  rop5RollFormPlates,
  roP5RollPlan,
  roP5RollSurface,
} from '../../../src/packs/rop5/core/minigames/roll.js';
import { roP5MinigameLayout } from '../../../src/packs/rop5/core/minigames/form.js';
import {
  createRoP5QteSurface,
  ROP5_QTE_DEFAULT_RADIUS,
  roP5QteLiveSurface,
  roP5QtePlan,
  roP5QteRows,
  rop5QteTargetRadius,
} from '../../../src/packs/rop5/ui/qte.js';
import {
  createRoP5Inquiry,
  rop5InquiryFormView,
  rop5InquiryPanelVisibility,
  roP5InquiryRows,
  roP5InquirySetAnswers,
} from '../../../src/packs/rop5/ui/inquiry.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiStaffRollForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/staffroll-form.js';
import {
  createRoP5Staff,
  paintRoP5Staff,
  planRoP5Staff,
  rop5StaffPressSkip,
  rop5StaffSkipRect,
  rop5StaffSkipSpriteRect,
  startRoP5Staff,
} from '../../../src/packs/rop5/render/staff.js';
import {
  freshRoP5Fx,
  paintRoP5Frame,
  parseRoP5SpriteSet,
  rop5ApplyTintToPixels,
  rop5PixelBleedRect,
  rop5TintPixel,
  rop5VividLightChannel,
} from '../../../src/packs/rop5/render/sprite.js';
import { rop5FieldLayerRect } from '../../../src/packs/rop5/render/field.js';
import {
  paintRoP5Scene,
  planRoP5Scene,
  rop5VignetteStops,
} from '../../../src/packs/rop5/render/scene.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

function loadForm(blobIndex, formIndex) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', `1_${blobIndex}.bin`)));
  return parseRoP5Form(bytes, { formIndex });
}

function recordingCtx() {
  const calls = { rects: [], stops: [], draws: [] };
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    canvas: { width: 960, height: 640 },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    setTransform() {},
    fillRect(x, y, w, h) { calls.rects.push({ x, y, w, h }); },
    strokeRect() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    stroke() {},
    drawImage(...args) { calls.draws.push(args); },
    createLinearGradient(x0, y0, x1, y1) {
      calls.gradient = { x0, y0, x1, y1 };
      return { addColorStop: (t, c) => calls.stops.push({ t, c }) };
    },
  };
  return { ctx, calls };
}

test('P5-UI-13: slide QTE targets use the canonical 140px touch radius, never 1x1', () => {
  assert.equal(ROP5_QTE_DEFAULT_RADIUS, 140);
  assert.equal(rop5QteTargetRadius({ kind: 'slide', r: null }), 140);
  assert.equal(rop5QteTargetRadius({ kind: 'tab', r: null }), 75);
  const surface = createRoP5QteSurface(
    { kind: 'slide', win: 10, lose: 11, xPct: 50, yPct: 50 },
    { surfaceW: 960, surfaceH: 640, durations: { 1: 30 } },
  );
  assert.equal(surface.target.r, 140, 'slide machine centre resolves the default radius');
  const rows = roP5QteRows(surface, 960, 640);
  assert.ok(rows[0].rect.w > 1 && rows[0].rect.h > 1, `slide hit plate ${rows[0].rect.w}x${rows[0].rect.h}`);
  assert.equal(rows[0].rect.w, 280);
  const nullRow = roP5QteRows({ target: { x: 480, y: 320, r: null } }, 960, 640)[0];
  assert.equal(nullRow.rect.w, 280, 'a bare r:null target no longer collapses to 1px');
});

test('P5-UI-13: multi-target/op189 overlays paint every live QTE element', () => {
  const live = roP5QteLiveSurface({
    state: 2,
    update: 'normal',
    elements: [
      { kind: 'tab', state: 1, cx: 160, cy: 180, cut: 0, budget: 20, target: 1, presses: 0, timerDone: 1, gauge: 0, q: 1, prog: 0 },
      { kind: 'timing', state: 1, cx: 420, cy: 260, cut: 0, budget: 20, target: 1, presses: 0, timerDone: 1, gauge: 0, q: 1, prog: 0 },
    ],
    alert: null,
    code: 0,
    win: 0,
    lose: 0,
    bars: 0,
    added: 0,
    spawned: 0,
  });
  assert.equal(live.targets.length, 2);
  const plan = roP5QtePlan(live, 960, 640);
  const circles = plan.ops.filter((op) => op.kind === 'circle');
  assert.equal(circles.length, 2, 'both multi-touch elements draw a ring');
  assert.deepEqual(circles.map((c) => c.r), [75, 140]);
});

test('P5-UI-08: form-41 frame BG, metal ornament, dial arrows and side ornaments hydrate', () => {
  // No geometry: the plan is exactly the dim + four live wheels (+ fore), so a
  // minimal unit fixture never grows synthetic form chrome.
  const geometryLess = roP5RollPlan(roP5RollSurface(createRoP5RollNumberLock({
    target: 1234,
    success: 5,
    cancel: 6,
  })));
  const bareSprites = geometryLess.ops.filter((op) => op.kind === 'sprite');
  assert.equal(bareSprites.length, 4, 'geometry-less plan keeps the four live wheel sprites');
  assert.ok(bareSprites.every((op) => op.sprite.setNo === 458), 'wheels are the shipped set-458 art');
  assert.ok(!geometryLess.ops.some((op) => op.role === 'roll-frame'), 'no frame plate without geometry');

  const form = loadForm(40, 40);
  const geometry = { form, layout: roP5MinigameLayout(form, 960, 640) };
  const ctl = createRoP5RollNumberLock({ target: 1234, success: 5, cancel: 6 });
  ctl.geometry = geometry;
  const withForm = rop5RollFormPlates(roP5RollSurface(ctl));
  // Opening intro (ticks < 9): static frame 458:42 and intro metal ornament
  // 458:43 are mutually exclusive, so 12 authored plates paint as 11.
  assert.equal(withForm.length, 11, 'opening plates: 458:42/458:43 exclusivity paints 11, never both');
  const data = new Set(withForm.map((op) => op.sprite.dataIdx));
  for (const idx of [40, 41, 43, 44, 45]) assert.ok(data.has(idx), `set 458 plate ${idx}`);
  assert.ok(!data.has(42), 'static frame 458:42 is hidden during the opening intro');
  assert.equal(withForm.find((op) => op.sprite.dataIdx === 43).role, 'roll-metal-ornament',
    'intro metal ornament paints while the static frame is hidden');
  assert.equal(withForm.filter((op) => op.sprite.dataIdx === 44).length, 4, 'four up arrows');
  assert.equal(withForm.filter((op) => op.sprite.dataIdx === 45).length, 4, 'four down arrows');
  // Settled (intro done): the exclusivity flips — 458:42 paints, 458:43 hides.
  const settled = rop5RollFormPlates(roP5RollSurface({ ...ctl, ticks: 20 }));
  assert.equal(settled.length, 11, 'settled plates also paint 11 (42 instead of 43)');
  assert.ok(settled.some((op) => op.sprite.dataIdx === 42), 'settled frame 458:42 paints');
  assert.ok(!settled.some((op) => op.sprite.dataIdx === 43), 'intro ornament 458:43 hides once settled');
  assert.equal(settled.find((op) => op.sprite.dataIdx === 42).role, 'roll-frame',
    'the frame op keeps the byte-pinned role name');
  assert.deepEqual(
    { x: withForm[0].x, y: withForm[0].y },
    { x: geometry.layout.reg[1].x, y: geometry.layout.reg[1].y },
  );
  const plan = roP5RollPlan(roP5RollSurface(ctl));
  assert.equal(
    plan.ops.filter((op) => op.kind === 'sprite'
      && ROP5_ROLL_FORM_PLATES.some((p) => p.dataIdx === op.sprite.dataIdx)).length,
    withForm.length,
    'form-41 geometry hydrates every visible opening plate (11: 42/43 exclusivity)',
  );
});

test('P5-UI-08: form-31 gauge plates leave 0 eff-vis and active panels mirror ShowWindow', () => {
  const form = loadForm(30, 30);
  const start = createRoP5Inquiry({ question: '누구인가?' });
  const startView = rop5InquiryFormView(form, start, 960, 640);
  assert.equal(startView.plates.length, 40, '10/10 gauge plates are visible (40 self sprites)');
  assert.equal(startView.visibleCount, 40);
  const startPanels = rop5InquiryPanelVisibility(start);
  assert.equal(startPanels.find((p) => p.panel === 'pnlAllTouch').visible, true);
  assert.equal(startPanels.find((p) => p.panel === 'pnlLBut').visible, false);

  const answer = roP5InquirySetAnswers(start, [1, 2, 3]);
  const answerView = rop5InquiryFormView(form, answer, 960, 640);
  assert.equal(answerView.plates.length, 40, 'answer stage keeps the gauge plates shown');
  const answerPanels = rop5InquiryPanelVisibility(answer);
  for (const name of ['pnlLBut', 'pnlRBut', 'pnlInfoBut', 'pnlIntuBut']) {
    assert.equal(answerPanels.find((p) => p.panel === name).visible, true, `${name} shown`);
  }
  assert.equal(answerPanels.find((p) => p.panel === 'pnlQuestBut').visible, false,
    'QuestBut waits for its quest-in intro to finish');
  const settled = rop5InquiryPanelVisibility({ ...answer, mot: null });
  assert.equal(settled.find((p) => p.panel === 'pnlQuestBut').visible, true,
    'QuestBut appears once the intro motion is idle');
  const rows = roP5InquiryRows(answer, 960, 640);
  const left = rows.find((r) => r.panel === 'pnlLBut');
  assert.ok(left && left.visible === true, 'active left button row is visible');
  assert.ok(answerView.plates.every((p) => p.sprite.setNo === 201), 'plates are the shipped set-201 investigation art');
});

test('P5-UI-14: staffroll TouchSkip is shown, press-highlighted and surface-clamped', () => {
  const tables = {
    sheets: { SET_38: { count: 1, stride: 4, rows: new Uint8Array(4) } },
    pool: new Uint8Array([0, 0, 0, 0]),
  };
  const minimal = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640 }));
  assert.equal(planRoP5Staff(minimal).ops.length, 2, 'text-only plan = backdrop + row 0');
  assert.ok(!planRoP5Staff(minimal).ops.some((op) => op.kind === 'staffSkip'),
    'TouchSkip stays out of a staffLine-only fixture');
  assert.ok(planRoP5Staff(minimal, 960, 640, { touchSkip: true }).ops.some((op) => op.kind === 'staffSkip'),
    'a host can opt into the form-72 panel without a live model flag');

  let staff = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640, touchSkip: true }));
  const skip = planRoP5Staff(staff).ops.find((op) => op.kind === 'staffSkip');
  assert.ok(skip, 'TouchSkip op is emitted while the roll is active');
  assert.equal(skip.reg, 5);
  assert.equal(skip.panel, 'pnlTouchSkip');
  assert.equal(skip.artHidden, false, 'SET_1022:3 is visible by default (iw=0x1)');
  assert.deepEqual(skip.rect, { x: 844, y: 592, w: 116, h: 48 });
  assert.deepEqual(skip.spriteRect, { ...rop5StaffSkipSpriteRect(960, 640) });
  assert.deepEqual(skip.spriteRect, { x: 844, y: 583, w: 116, h: 49 });
  assert.deepEqual(skip.sprite, { setNo: 1022, dataIdx: 3, cutIdx: 0 });
  assert.equal(skip.pressed, false);

  staff = rop5StaffPressSkip(staff, true);
  const pressedSkip = planRoP5Staff(staff).ops.find((op) => op.kind === 'staffSkip');
  assert.equal(pressedSkip.pressed, true);
  assert.deepEqual(pressedSkip.sprite, { setNo: 1022, dataIdx: 1, cutIdx: 0 }, 'pressed SET_1022:1 swap');
  staff = rop5StaffPressSkip(staff, false);
  const releasedSkip = planRoP5Staff(staff).ops.find((op) => op.kind === 'staffSkip');
  assert.equal(releasedSkip.pressed, false);
  assert.deepEqual(releasedSkip.sprite, { setNo: 1022, dataIdx: 3, cutIdx: 0 });

  assert.deepEqual(rop5StaffSkipRect(400, 240), { x: 284, y: 192, w: 116, h: 48 });
  const { ctx } = recordingCtx();
  const drawn = [];
  const assets = {
    drawSprite(_ctx, spriteOp) { drawn.push(spriteOp); return 1; },
  };
  assert.ok(paintRoP5Staff(ctx, planRoP5Staff(staff), assets) >= 1, 'skip sprite paints without mis-clipping');
  assert.ok(drawn.length >= 1, 'TouchSkip native sprite reaches drawSprite');
  assert.deepEqual(drawn[0].sprite, { setNo: 1022, dataIdx: 3, cutIdx: 0 });
  assert.deepEqual({ x: drawn[0].x, y: drawn[0].y, w: drawn[0].w, h: drawn[0].h },
    { x: 844, y: 583, w: 116, h: 49 });
  const form72 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', '1_71.bin'))),
    { formIndex: 71 },
  );
  const staffAdapter = createCflUiStaffRollForm(form72, {
    surface: { width: 960, height: 640 },
    touchSkip: true,
    skipPressed: true,
  });
  const traceOps = [];
  const realSet1022 = parseRoP5SpriteSet(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'sprite.png', '1_1022.bin'))),
    1022,
    { allowTrailing: true },
  );
  drawCflUiForm(ctx, staffAdapter.form, {
    spriteSet: (s) => (s === 1022 ? realSet1022 : null),
    spriteImage: () => ({ w: 116, h: 49 }),
    imageSize: () => ({ w: 116, h: 49 }),
  }, { traceSink: (op) => traceOps.push(op) });
  const skipOp = traceOps.find((op) => op.kind === 'sprite' && op.setNo === 1022);
  assert.ok(skipOp, 'Form 72 cfl-ui paints TouchSkip SET_1022 sprite');
  assert.equal(skipOp.dataIdx, 3, 'pressed TouchSkip uses SET_1022 dataIdx 3');
});

test('P5-UI-23: tintColor multiplies RGB while preserving alpha', () => {
  // ABGR 0xff204080: r=0x80, g=0x40, b=0x20 (FillSpriteFx @0x1911fe packing).
  assert.deepEqual(rop5TintPixel(255, 128, 64, 0xff204080), [128, 32, 8]);
  const px = new Uint8ClampedArray([255, 128, 64, 200]);
  rop5ApplyTintToPixels(px, 0xff204080);
  assert.deepEqual([...px], [128, 32, 8, 200]);
  assert.ok(rop5VividLightChannel(0.5, 0.75) > 0.5, 'vivid-light brightens rather than hard-light darkening');
});

test('P5-UI-23: vivid-light parts blend per-pixel with integer-snapped rects', () => {
  const ops = [];
  let gco = 'source-over';
  let ga = 1;
  const dstPx = [200, 30, 90, 255];
  const srcPx = [16, 128, 240, 255];
  const ctx = {
    canvas: { width: 960, height: 640 },
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); gco = 'source-over'; ga = 1; },
    translate(x, y) { ops.push(['t', x, y]); },
    scale(x, y) { ops.push(['s', x, y]); },
    rotate(a) { ops.push(['r', a]); },
    set globalCompositeOperation(v) { gco = v; ops.push(['gco', v]); },
    get globalCompositeOperation() { return gco; },
    set globalAlpha(v) { ga = v; },
    get globalAlpha() { return ga; },
    drawImage(...args) { ops.push(['draw', gco, ga, ...args]); },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    setTransform(...a) { ops.push(['setTransform', ...a]); },
    transform() {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) data.set(dstPx, i);
      return { data, width: w, height: h };
    },
    putImageData(img, dx, dy) { ops.push(['put', img, dx, dy]); },
  };
  class MockScratchCtx {
    constructor() {
      this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.filter = 'none';
      this.drawn = []; this.put = null;
    }
    setTransform() {}
    transform() {}
    drawImage(...args) { this.drawn.push(args); }
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) data.set(srcPx, i);
      return { data, width: w, height: h };
    }
    createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
    putImageData(img, dx, dy) { this.put = { img, dx, dy }; }
  }
  class MockScratchCanvas {
    constructor(w, h) { this.width = w; this.height = h; this.ctx = new MockScratchCtx(); }
    getContext() { return this.ctx; }
  }
  const fx = { ...freshRoP5Fx(), alpha: 75, blend: 'vivid-light' };
  const plan = { parts: [{ image: 0, imgW: 40.4, imgH: 30.6, x: 10.4, y: 20.6, flip: 0, fx, notes: [] }] };
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = MockScratchCanvas;
  let painted = 0;
  try {
    painted = paintRoP5Frame(ctx, plan, { image: () => 'D' });
  } finally {
    globalThis.OffscreenCanvas = prev;
  }
  assert.equal(painted, 1);
  const draws = ops.filter((o) => o[0] === 'draw');
  assert.equal(draws.length, 1, 'exactly one write-back drawImage on the target');
  assert.equal(draws[0][1], 'copy', 'vivid-light blends per-pixel, then copies back');
  assert.deepEqual(draws[0].slice(4), [0, 0, 40, 31, 10, 21, 40, 31],
    'explicit source-crop write-back at the integer-snapped device origin');
  const scratch = draws[0][3];
  assert.deepEqual(scratch.ctx.drawn, [['D', 10, 21, 40, 31]], 'part rendered to scratch at the snapped rect');
  assert.ok(scratch.ctx.put, 'blended pixels written to scratch');
  const sa = 0.75;
  const expectedPx = dstPx.map((d, c) => (c < 3
    ? Math.round(d * (1 - sa) + 255 * rop5VividLightChannel(d / 255, srcPx[c] / 255) * sa)
    : 255));
  const blended = scratch.ctx.put.img.data;
  for (let i = 0; i < blended.length; i += 4) {
    assert.deepEqual([...blended.subarray(i, i + 4)], expectedPx, `vivid pixel ${i / 4} at 75% alpha`);
  }
});

test('P5-UI-23: portrait/tile pixel bleed snaps sub-rects to whole pixels', () => {
  assert.deepEqual(rop5PixelBleedRect({ x: 10.4, y: 111.6, w: 512, h: 512 }, 1),
    { x: 9, y: 111, w: 514, h: 514 });
  const layer = rop5FieldLayerRect({ x: 10.4, y: 111.6, w: 512, h: 512 });
  assert.ok(Number.isInteger(layer.x) && Number.isInteger(layer.y));
  assert.ok(layer.y <= 112 && layer.y + layer.h >= 112, 'the y=112 tile boundary is overlapped');
});

test('P5-UI-23: vignette paints native SPRITE_775:0 with live assets; headless null-set silent-skips', () => {
  // Pure stop math still spans the full 0..640 log-area height.
  const stops = rop5VignetteStops(640);
  assert.equal(stops[0].y, 0);
  assert.equal(stops[stops.length - 1].y, 640);
  assert.equal(stops.find((s) => s.y === 320).alpha, 0.12);

  // ScreenEffectMgr vignette (slmBg stage) plans exactly one native sprite.
  const plan = planRoP5Scene({ viewW: 960, viewH: 640, slm: true, vignette: true });
  const vig = plan.ops.filter((op) => op.sprite?.setNo === 775);
  assert.equal(vig.length, 1, 'vignette plans a single SPRITE_775 op');
  assert.deepEqual({ ...vig[0].sprite }, { setNo: 775, dataIdx: 0, cutIdx: 0, tick: 0 });
  assert.deepEqual([vig[0].x, vig[0].y], [480, 320], 'vignette sprite centred on the surface');

  const liveAssets = {
    spriteSet: () => ({
      frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
      links: [{ flags: 0 }],
      spriteDatas: Array.from({ length: 4 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] })),
      datas: null,
    }),
    spriteImage: (setNo, idx) => ({ tag: `set${setNo}:${idx}` }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
  const live = recordingCtx();
  assert.equal(paintRoP5Scene(live.ctx, plan, liveAssets), 1, 'live vignette sprite paints once');
  assert.ok(live.calls.draws.some((args) => args[0]?.tag === 'set775:0'),
    'native SPRITE_775:0 drawImage issued');
  assert.equal(live.calls.gradient, undefined, 'no synthetic gradient over the native sprite');
  assert.equal(live.calls.rects.length, 0, 'no synthetic vignette fill rect');

  // Headless fallback: a null-set mount is the engine silent skip
  // (cGameSprite::Draw @0x192aac) — nothing paints, no gradient fallback.
  const emptyAssets = {
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: () => null,
    measure: () => 8,
  };
  const headless = recordingCtx();
  assert.equal(paintRoP5Scene(headless.ctx, plan, emptyAssets), 0, 'null-set vignette paints nothing');
  assert.equal(headless.calls.draws.length, 0, 'null-set vignette draws nothing');
  assert.equal(headless.calls.gradient, undefined, 'null-set vignette creates no gradient');
  assert.equal(headless.calls.rects.length, 0, 'null-set vignette fills nothing');

  // Distinct ScreenEffectMgr frame overlay (EnableFrame) still paints its
  // top/bottom bars with assets null — it never creates a gradient either.
  const frame = recordingCtx();
  assert.equal(paintRoP5Scene(frame.ctx, {
    ops: [{ kind: 'screenfx-overlay', mode: 'frame', fx: { alpha: 100, size: 60 } }],
    viewW: 960,
    viewH: 640,
  }, null), 1, 'frame overlay paints with assets null');
  assert.deepEqual(frame.calls.rects, [
    { x: 0, y: 0, w: 960, h: 60 },
    { x: 0, y: 580, w: 960, h: 60 },
  ], 'frame overlay paints 60px top/bottom bars');
  assert.equal(frame.calls.gradient, undefined, 'frame overlay creates no gradient');
});
