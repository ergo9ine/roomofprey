// Field-move continuity: op80/81/82/83 camera moves (held multi-step vs
// instant), clamped 0-delta no-ops, cancellation opcodes 84/85/88/91, the
// draw-only pan list, and uid=-1 touch-effect coordinates at a scrolled
// camera. Real staged Pack 6 fields 1 and 21 via createRoP6SlmResolver.
//
// API notes (verified against src/packs/rop6/host/boot.js):
// - rop6CreateSceneFxState / rop6StartFieldMove / rop6StepFieldMove are
//   module-private; the exported surface is rop6ApplyFieldOrCamEvent +
//   rop6StepSceneFx (boot.js export line), so sceneFx is built with the
//   wave1-fixes makeSceneFx/stepCtx shape and driven through those two.
// - A held multi-step move finishes as a sticky {done:true} fieldMove
//   record (rop6StepFieldMove), never null; null means 0-delta, instant
//   (holdMotionParks:false or steps<=1), or cancelled. rop6MotionParkReady
//   ('field') treats done as ready.
// - Field 1 and Field 21 both ship 1536x768 headers: at zoom 100 the
//   clamp window is cam (256,0); at zoom 130 the scaled real is
//   1996x998, i.e. cam (716,230). Field 21's first visible sprite (uid 0)
//   sits at real (0,0), so its scene op is exactly (0-cam.x, 0-cam.y).
//   Expectations use `0 - cam` (not unary minus) so a zero cam compares
//   equal to the op's +0 under assert/strict (Object.is rejects -0).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { rop6ApplyFieldOrCamEvent, rop6StepSceneFx } from '../../../src/packs/rop6/host/boot.js';
import { ROP6_HELD_MOTION_PARKS, rop6MotionParkReady } from '../../../src/packs/rop6/host/boot-tick.js';
import {
  createRoP6FieldView, createRoP6SlmResolver, parseRoP6Field, roP6FieldSceneOps,
  roP6FieldSetPanList, roP6FieldSetTouchEffect, roP6FieldSetZoom, roP6FieldStepTouchEffect,
  roP6FieldTouchScreenPos,
} from '../../../src/packs/rop6/render/field.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));

function fieldBytes(m) {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
}
function fieldView(m) {
  const fv = createRoP6FieldView(parseRoP6Field(fieldBytes(m), m), { fieldNo: m, viewW: 1280, viewH: 768 });
  // Stub art resolution only: roP6FieldSceneOps needs header.imageSetNo per
  // set; geometry (real rects) stays the real record fold.
  fv.sprites = new Map(
    [...new Set(fv.objects.filter((o) => o.kind === 'sprite').map((o) => o.setNo))]
      .map((s) => [s, { header: { imageSetNo: 150 } }]),
  );
  return fv;
}
function makeSceneFx(holdMotionParks = true) {
  return {
    fades: [null, null], cutIns: [null, null], cutInSharedAlpha: 0, staffroll: null, staffSpeed: 5,
    flashlight: { active: false, state: -1, size: 100, cx: 640, cy: 384 },
    flashlightAnim: null, flashlightEnable: null,
    fieldZoom: { fieldView: null, pct: 100 }, fieldZoomAnim: null, fieldShake: { on: false, x: 0, y: 0 },
    cameraFocus: { active: false, state: 0, big: false, cx: 640, cy: 384, alpha: 100, color: 0 },
    portraitAnim: new Map(), typingFont: { draw() {} }, manualTypingPause: false, mono: null,
    fieldMove: null, lastPanStep: { x: 0, y: 0 }, holdMotionParks,
  };
}
const stepCtx = (fieldView, holdMotionParks = true) => ({
  fieldView, tables: null, costumeCatalog: null, sprites: null, pausedFrame: false,
  speaking: false, typingActive: false, backlogOpen: false, waits: [], holdMotionParks,
});
function rig(m, cam, hold) {
  const fv = fieldView(m);
  fv.cam = { ...cam };
  const fx = makeSceneFx(hold);
  const rt = { holdMotionParks: hold, sceneFx: fx, fieldView: fv };
  return { fv, fx, rt };
}
const step = (fx, fv, hold = true) => rop6StepSceneFx(fx, stepCtx(fv, hold));
const firstOp = (fv) => roP6FieldSceneOps(fv)[0];

test('staged fields 1 and 21: 1536x768, clamp window (256,0) at zoom 100, (716,230) at zoom 130', () => {
  assert.deepEqual([...ROP6_HELD_MOTION_PARKS], ['mono', 'staff', 'fadestate', 'field', 'fieldzoom', 'flashlightcam', 'flashlight', 'cutin']);
  assert.equal(SLM.fileOf(1).file, '1_1.bin');
  assert.equal(SLM.fileOf(21).file, '1_21.bin');
  for (const m of [1, 21]) {
    const fv = fieldView(m);
    assert.deepEqual([fv.header.w, fv.header.h], [1536, 768], `field ${m} header`);
    assert.deepEqual([fv.real.w, fv.real.h], [1536, 768], `field ${m} real at zoom 100`);
    assert.deepEqual(
      [fv.real.w - fv.viewW, fv.real.h - fv.viewH], [256, 0],
      `field ${m} max cam at zoom 100`,
    );
    assert.equal(roP6FieldSetZoom(fv, 130), true);
    assert.deepEqual([fv.real.w, fv.real.h], [1996, 998], `field ${m} scaled real at zoom 130`);
    assert.deepEqual(
      [fv.real.w - fv.viewW, fv.real.h - fv.viewH], [716, 230],
      `field ${m} max cam at zoom 130`,
    );
  }
  // Field 21 anchors: uid 0 at real (0,0); uid 1 centre (1108,329) clamps right.
  const fv21 = fieldView(21);
  const byUid = (uid) => fv21.objects.find((o) => o.uid === uid);
  assert.deepEqual(
    { x: byUid(0).real.x, y: byUid(0).real.y, w: byUid(0).real.w, h: byUid(0).real.h },
    { x: 0, y: 0, w: 64, h: 64 },
  );
  assert.equal(firstOp(fv21).uid, 0, 'first scene op is the origin sprite');
});

test('zero-delta clamped moves (op80/op82, hold true and false): no move armed, cam and ops untouched', () => {
  for (const hold of [true, false]) {
    for (const op of [80, 82]) {
      // Right clamp: cam already at (256,0); Field 21 uid 1 centre (1108,329)
      // clamps to exactly (256,0) — a 0-delta move in both hold modes.
      {
        const { fv, fx, rt } = rig(21, { x: 256, y: 0 }, hold);
        const label = `op${op} hold=${hold} right-clamp`;
        rop6ApplyFieldOrCamEvent(fx, { k: 'field', op, args: [1, 12] }, fv);
        assert.equal(fx.fieldMove, null, `${label}: no move armed`);
        assert.equal(rop6MotionParkReady(rt, 'field'), true, `${label}: field park ready`);
        assert.deepEqual(fv.cam, { x: 256, y: 0 }, `${label}: cam unchanged`);
        const o = firstOp(fv);
        assert.equal(o.x, 0 - fv.cam.x, `${label}: ops[0].x === -cam.x`);
        assert.equal(o.y, 0 - fv.cam.y, `${label}: ops[0].y === -cam.y`);
        for (let i = 0; i < 3; i += 1) {
          step(fx, fv, hold);
          assert.deepEqual(fv.cam, { x: 256, y: 0 }, `${label}: tick ${i} cam still`);
          assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, `${label}: tick ${i} no pan`);
          assert.equal(firstOp(fv).x, 0 - fv.cam.x, `${label}: tick ${i} ops[0].x`);
        }
      }
      // Left/top clamp: cam (0,0); Field 21 uid 0 centre (32,32) clamps to (0,0).
      {
        const { fv, fx, rt } = rig(21, { x: 0, y: 0 }, hold);
        const label = `op${op} hold=${hold} left-clamp`;
        rop6ApplyFieldOrCamEvent(fx, { k: 'field', op, args: [0, 12] }, fv);
        assert.equal(fx.fieldMove, null, `${label}: no move armed`);
        assert.equal(rop6MotionParkReady(rt, 'field'), true, `${label}: field park ready`);
        assert.deepEqual(fv.cam, { x: 0, y: 0 }, `${label}: cam unchanged`);
        const o = firstOp(fv);
        assert.equal(o.x, 0 - fv.cam.x, `${label}: ops[0].x === -cam.x`);
        assert.equal(o.y, 0 - fv.cam.y, `${label}: ops[0].y === -cam.y`);
        for (let i = 0; i < 3; i += 1) {
          step(fx, fv, hold);
          assert.deepEqual(fv.cam, { x: 0, y: 0 }, `${label}: tick ${i} cam still`);
        }
      }
    }
  }
  // Field 1 left clamp: uid 1 centre (32,33) at cam (0,0) is also 0-delta;
  // its real y is 1, so ops[0].y === 1 - cam.y (not -cam.y).
  const { fv, fx, rt } = rig(1, { x: 0, y: 0 }, true);
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [1, 12] }, fv);
  assert.equal(fx.fieldMove, null, 'field 1 left-clamp: no move armed');
  assert.equal(rop6MotionParkReady(rt, 'field'), true, 'field 1 left-clamp: park ready');
  assert.deepEqual(fv.cam, { x: 0, y: 0 });
  const o1 = firstOp(fv);
  assert.equal(o1.x, 0 - fv.cam.x, 'field 1 ops[0].x === real.x - cam.x');
  assert.equal(o1.y, 1 - fv.cam.y, 'field 1 ops[0].y === real.y - cam.y');
});

test('held op80 forward 0 -> 256 over 12 steps: strictly monotonic, park held until done, ops track cam every tick', () => {
  const { fv, fx, rt } = rig(21, { x: 0, y: 0 }, true);
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [1, 12] }, fv);
  assert.ok(fx.fieldMove, 'multi-step move armed');
  assert.deepEqual(
    { fromX: fx.fieldMove.fromX, fromY: fx.fieldMove.fromY, toX: fx.fieldMove.toX, toY: fx.fieldMove.toY, steps: fx.fieldMove.steps },
    { fromX: 0, fromY: 0, toX: 256, toY: 0, steps: 12 },
  );
  assert.equal(rop6MotionParkReady(rt, 'field'), false, 'park held before first tick');
  let prev = -1;
  for (let i = 1; i <= 12; i += 1) {
    step(fx, fv, true);
    assert.ok(fv.cam.x > prev, `tick ${i}: cam.x strictly increases (${prev} -> ${fv.cam.x})`);
    assert.ok(fv.cam.x <= 256, `tick ${i}: no overshoot past 256`);
    prev = fv.cam.x;
    assert.equal(fv.cam.y, 0, `tick ${i}: no vertical drift`);
    const o = firstOp(fv);
    assert.equal(o.x, 0 - fv.cam.x, `tick ${i}: ops[0].x === -cam.x (no double-apply)`);
    assert.equal(o.y, 0 - fv.cam.y, `tick ${i}: ops[0].y === -cam.y (no double-apply)`);
    assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, `tick ${i}: pan lane untouched`);
    assert.equal(fx.fieldMove.done, i === 12, `tick ${i}: done only at completion`);
    assert.equal(rop6MotionParkReady(rt, 'field'), i === 12, `tick ${i}: park ready iff completed`);
  }
  assert.deepEqual(fv.cam, { x: 256, y: 0 }, 'lands exactly on the clamped target');
  // A completed record is sticky: extra ticks never re-step or snap.
  step(fx, fv, true);
  assert.deepEqual(fv.cam, { x: 256, y: 0 }, 'post-completion tick is inert');
  assert.equal(fx.fieldMove.done, true, 'completion leaves a done record (not null)');
});

test('held op82 reverse 256 -> 0 over 12 steps: strictly monotonic, park held until done, ops track cam every tick', () => {
  const { fv, fx, rt } = rig(21, { x: 256, y: 0 }, true);
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 82, args: [0, 12] }, fv);
  assert.ok(fx.fieldMove, 'multi-step move armed');
  assert.deepEqual(
    { fromX: fx.fieldMove.fromX, fromY: fx.fieldMove.fromY, toX: fx.fieldMove.toX, toY: fx.fieldMove.toY, steps: fx.fieldMove.steps },
    { fromX: 256, fromY: 0, toX: 0, toY: 0, steps: 12 },
  );
  assert.equal(rop6MotionParkReady(rt, 'field'), false, 'park held before first tick');
  let prev = 257;
  for (let i = 1; i <= 12; i += 1) {
    step(fx, fv, true);
    assert.ok(fv.cam.x < prev, `tick ${i}: cam.x strictly decreases (${prev} -> ${fv.cam.x})`);
    assert.ok(fv.cam.x >= 0, `tick ${i}: no overshoot past 0`);
    prev = fv.cam.x;
    assert.equal(fv.cam.y, 0, `tick ${i}: no vertical drift`);
    const o = firstOp(fv);
    assert.equal(o.x, 0 - fv.cam.x, `tick ${i}: ops[0].x === -cam.x (no double-apply)`);
    assert.equal(o.y, 0 - fv.cam.y, `tick ${i}: ops[0].y === -cam.y (no double-apply)`);
    assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, `tick ${i}: pan lane untouched`);
    assert.equal(fx.fieldMove.done, i === 12, `tick ${i}: done only at completion`);
    assert.equal(rop6MotionParkReady(rt, 'field'), i === 12, `tick ${i}: park ready iff completed`);
  }
  assert.deepEqual(fv.cam, { x: 0, y: 0 }, 'lands exactly on the clamped target');
});

function zoomRig(cam, hold) {
  const r = rig(21, cam, hold);
  assert.equal(roP6FieldSetZoom(r.fv, 130), true, 'zoom 130 applied');
  assert.equal(r.fv.zoom, 130);
  assert.deepEqual([r.fv.real.w, r.fv.real.h], [1996, 998], 'scaled real at zoom 130');
  return r;
}

test('zoom-scaled held moves (op81 forward, op83 reverse) at zoom 130: zoomed clamp, monotonic, done on completion', () => {
  // op81 coords are unscaled field coords; boot scales by 130/100 then
  // clamps against the scaled real (716,230). (1536,768) is the far corner.
  const fwd = zoomRig({ x: 0, y: 0 }, true);
  rop6ApplyFieldOrCamEvent(fwd.fx, { k: 'field', op: 81, args: [1536, 768, 12] }, fwd.fv);
  assert.ok(fwd.fx.fieldMove, 'zoomed move armed');
  assert.deepEqual(
    { fromX: fwd.fx.fieldMove.fromX, fromY: fwd.fx.fieldMove.fromY, toX: fwd.fx.fieldMove.toX, toY: fwd.fx.fieldMove.toY, steps: fwd.fx.fieldMove.steps },
    { fromX: 0, fromY: 0, toX: 716, toY: 230, steps: 12 },
    'target clamped to the zoomed bounds',
  );
  let px = -1; let py = -1;
  for (let i = 1; i <= 12; i += 1) {
    step(fwd.fx, fwd.fv, true);
    assert.ok(fwd.fv.cam.x > px, `fwd tick ${i}: cam.x strictly increases`);
    assert.ok(fwd.fv.cam.y > py, `fwd tick ${i}: cam.y strictly increases`);
    assert.ok(fwd.fv.cam.x <= 716 && fwd.fv.cam.y <= 230, `fwd tick ${i}: inside zoomed bounds`);
    px = fwd.fv.cam.x; py = fwd.fv.cam.y;
    const o = firstOp(fwd.fv);
    assert.equal(o.x, 0 - fwd.fv.cam.x, `fwd tick ${i}: ops[0].x === -cam.x`);
    assert.equal(o.y, 0 - fwd.fv.cam.y, `fwd tick ${i}: ops[0].y === -cam.y`);
    assert.equal(rop6MotionParkReady(fwd.rt, 'field'), i === 12, `fwd tick ${i}: park iff completed`);
  }
  assert.deepEqual(fwd.fv.cam, { x: 716, y: 230 }, 'lands on the zoomed corner');
  assert.equal(fwd.fx.fieldMove.done, true, 'held completion leaves a done record');

  const rev = zoomRig({ x: 716, y: 230 }, true);
  rop6ApplyFieldOrCamEvent(rev.fx, { k: 'field', op: 83, args: [0, 0, 12] }, rev.fv);
  assert.ok(rev.fx.fieldMove, 'zoomed reverse armed');
  assert.deepEqual(
    { toX: rev.fx.fieldMove.toX, toY: rev.fx.fieldMove.toY, steps: rev.fx.fieldMove.steps },
    { toX: 0, toY: 0, steps: 12 },
  );
  let qx = 717; let qy = 231;
  for (let i = 1; i <= 12; i += 1) {
    step(rev.fx, rev.fv, true);
    assert.ok(rev.fv.cam.x < qx, `rev tick ${i}: cam.x strictly decreases`);
    assert.ok(rev.fv.cam.y < qy, `rev tick ${i}: cam.y strictly decreases`);
    assert.ok(rev.fv.cam.x >= 0 && rev.fv.cam.y >= 0, `rev tick ${i}: no undershoot`);
    qx = rev.fv.cam.x; qy = rev.fv.cam.y;
    const o = firstOp(rev.fv);
    assert.equal(o.x, 0 - rev.fv.cam.x, `rev tick ${i}: ops[0].x === -cam.x`);
    assert.equal(o.y, 0 - rev.fv.cam.y, `rev tick ${i}: ops[0].y === -cam.y`);
    assert.equal(rop6MotionParkReady(rev.rt, 'field'), i === 12, `rev tick ${i}: park iff completed`);
  }
  assert.deepEqual(rev.fv.cam, { x: 0, y: 0 }, 'lands exactly on origin');
  assert.equal(rev.fx.fieldMove.done, true, 'held completion leaves a done record');
});

test('zoom-scaled unheld moves (op81/op83) at zoom 130 snap instantly to the zoomed clamp', () => {
  const fwd = zoomRig({ x: 0, y: 0 }, false);
  rop6ApplyFieldOrCamEvent(fwd.fx, { k: 'field', op: 81, args: [1536, 768, 12] }, fwd.fv);
  assert.equal(fwd.fx.fieldMove, null, 'unheld: no move armed');
  assert.deepEqual(fwd.fv.cam, { x: 716, y: 230 }, 'snaps to the zoomed corner in one call');
  assert.equal(rop6MotionParkReady(fwd.rt, 'field'), true, 'park ready');
  const o1 = firstOp(fwd.fv);
  assert.equal(o1.x, 0 - fwd.fv.cam.x, 'ops[0].x === -cam.x at zoom 130');
  assert.equal(o1.y, 0 - fwd.fv.cam.y, 'ops[0].y === -cam.y at zoom 130');
  step(fwd.fx, fwd.fv, false);
  assert.deepEqual(fwd.fv.cam, { x: 716, y: 230 }, 'next tick inert');

  const rev = zoomRig({ x: 716, y: 230 }, false);
  rop6ApplyFieldOrCamEvent(rev.fx, { k: 'field', op: 83, args: [0, 0, 12] }, rev.fv);
  assert.equal(rev.fx.fieldMove, null, 'unheld reverse: no move armed');
  assert.deepEqual(rev.fv.cam, { x: 0, y: 0 }, 'snaps to origin in one call');
  assert.equal(rop6MotionParkReady(rev.rt, 'field'), true, 'park ready');
});

test('unheld op80 snaps cam in a single call, fieldMove stays null, park ready', () => {
  const { fv, fx, rt } = rig(21, { x: 0, y: 0 }, false);
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [1, 12] }, fv);
  assert.equal(fx.fieldMove, null, 'no multi-step record without the hold');
  assert.deepEqual(fv.cam, { x: 256, y: 0 }, 'cam snapped to the clamped target');
  assert.equal(rop6MotionParkReady(rt, 'field'), true, 'field park ready');
  const o = firstOp(fv);
  assert.equal(o.x, 0 - fv.cam.x, 'uid0.x === -cam.x after snap');
  assert.equal(o.y, 0 - fv.cam.y, 'uid0.y === -cam.y after snap');
  step(fx, fv, false);
  assert.deepEqual(fv.cam, { x: 256, y: 0 }, 'next tick inert');
  assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, 'pan lane untouched');
});

test('cancellation opcodes 84/85/88/91 null the move and later ticks never resume it', () => {
  // Exact event shapes rop6ApplyFieldOrCamEvent consumes: {k:'field', op, args}
  // — op84 args[0]=uid, op85 args=[uid, zoom, steps], op88 args ignored,
  // op91 args[0]=uid, args[1]=big. Each branch nulls fieldMove synchronously;
  // op84/88/91 (and instant op85) land their own instant focus at event
  // time, so the no-jump assertion is on ticks AFTER the cancel event.
  const cancels = [
    { op: 84, args: [0] },
    { op: 85, args: [1, 130, 1] },
    { op: 88, args: [0] },
    { op: 91, args: [0, 0] },
  ];
  for (const c of cancels) {
    const { fv, fx, rt } = rig(21, { x: 0, y: 0 }, true);
    rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [1, 12] }, fv);
    step(fx, fv, true);
    step(fx, fv, true);
    assert.equal(fv.cam.x, 43, `op${c.op}: two ticks into the interpolation`);
    assert.ok(fx.fieldMove && fx.fieldMove.done === false, `op${c.op}: move in flight`);
    assert.equal(rop6MotionParkReady(rt, 'field'), false, `op${c.op}: park held mid-move`);
    rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: c.op, args: c.args }, fv);
    assert.equal(fx.fieldMove, null, `op${c.op}: fieldMove cancelled`);
    assert.equal(rop6MotionParkReady(rt, 'field'), true, `op${c.op}: park released`);
    const settled = { ...fv.cam };
    for (let i = 0; i < 3; i += 1) {
      step(fx, fv, true);
      assert.deepEqual(fv.cam, settled, `op${c.op}: tick ${i} after cancel — zero camera jump`);
      assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, `op${c.op}: tick ${i} pan clean`);
      assert.equal(fx.fieldMove, null, `op${c.op}: tick ${i} move stays cancelled`);
    }
  }
});

test('pan list is draw-only: lastPanStep surfaces each offset, cam never moves, clean {0,0} finish', () => {
  const { fv, fx, rt } = rig(21, { x: 256, y: 0 }, true);
  assert.equal(roP6FieldSetPanList(fv, [[5, -3], [7, 2], [-2, 4]], 3), true, 'pan list installed');
  assert.equal(rop6MotionParkReady(rt, 'field'), false, 'live pan list holds the field park');
  const expect = [[5, -3], [7, 2], [-2, 4]];
  for (let i = 0; i < expect.length; i += 1) {
    step(fx, fv, true);
    assert.deepEqual(fx.lastPanStep, { x: expect[i][0], y: expect[i][1] }, `tick ${i}: lastPanStep`);
    assert.deepEqual(fv.cam, { x: 256, y: 0 }, `tick ${i}: cam untouched by pan`);
    const o = roP6FieldSceneOps(fv, { pan: fx.lastPanStep })[0];
    assert.equal(o.x, -256 + expect[i][0], `tick ${i}: pan shifts the DRAW only`);
    assert.equal(o.y, 0 + expect[i][1], `tick ${i}: pan shifts the DRAW only (y)`);
  }
  assert.equal(rop6MotionParkReady(rt, 'field'), true, 'park releases once the list is consumed');
  step(fx, fv, true);
  assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, 'finished list steps cleanly to {0,0}');
  assert.deepEqual(fv.cam, { x: 256, y: 0 }, 'cam still untouched');
  step(fx, fv, true);
  assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, 'empty list stays {0,0}');
});

test('uid=-1 touch effect: exact screen round-trip at scrolled cams; stored point moves with the field', () => {
  for (const cam of [{ x: 0, y: 0 }, { x: 256, y: 0 }, { x: 128, y: 64 }]) {
    const fv = fieldView(21);
    fv.cam = { ...cam };
    roP6FieldSetTouchEffect(fv, 400, 300, 0, [12, 12, 24]);
    const label = `cam (${cam.x},${cam.y})`;
    assert.deepEqual(
      fv.lastTouch, { px: 400 + cam.x, py: 300 + cam.y },
      `${label}: stored in true field space (screen + cam at zoom 100)`,
    );
    assert.deepEqual(
      roP6FieldTouchScreenPos(fv), { x: 400, y: 300 },
      `${label}: screen pos round-trips at the arming camera`,
    );
  }
  // Shift the camera AFTER arming: the stored field-space coordinate must
  // not change, and the screen position must travel with the field.
  const fv = fieldView(21);
  fv.cam = { x: 128, y: 64 };
  roP6FieldSetTouchEffect(fv, 400, 300, 0, [12, 12, 24]);
  assert.deepEqual(fv.lastTouch, { px: 528, py: 364 }, 'armed field-space point');
  fv.cam.x += 32;
  fv.cam.y += 16;
  assert.deepEqual(fv.lastTouch, { px: 528, py: 364 }, 'stored point unchanged by the cam shift');
  assert.deepEqual(
    roP6FieldTouchScreenPos(fv), { x: 368, y: 284 },
    'screen pos moved with the field (-32,-16), not stuck in screen space',
  );
  const ring = roP6FieldStepTouchEffect(fv);
  assert.deepEqual({ x: ring.x, y: ring.y }, { x: 368, y: 284 }, 'ring op draws at the shifted screen point');
  assert.deepEqual(fv.lastTouch, { px: 528, py: 364 }, 'lastTouch survives the ring tick');
});
