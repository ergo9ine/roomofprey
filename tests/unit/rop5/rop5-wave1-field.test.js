// Wave-1 field fixes: SLM int32 sprite offsets, live object motion/fade/
// shake stepping + pending poll, camera move/jump/zoom + clamped focus,
// spotlight iris, directional cover, observe hotspots, tutorial pointer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP5Field, createRoP5FieldView, stepRoP5FieldView, rop5FieldObjEventPending,
  rop5FieldTouchTarget,
  roP5FieldPendingObjects, rop5ApplyAutoObjSetting,
  roP5FieldSetObjectMotion, roP5FieldFadeObject, roP5FieldViewPlan, roP5FieldSceneView,
  rop5FieldCameraFocusTarget, rop5FieldCameraStep, rop5FieldCameraMove,
  rop5FieldCameraJump, rop5FieldCameraSetZoom, rop5FieldCameraBusy,
  planRoP5CameraSpotlight, applyRoP5BgEffectEvent, stepRoP5BgEffect,
  planRoP5BgEffectOps, ROP5_FIELD_OBJECT_PENDING_TICK_LIMIT,
  paintRoP5ObserveHotspot, paintRoP5TutorialIcon,
} from '../../../src/packs/rop5/render/field.js';
import { planRoP5Scene, paintRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const MAP0 = new Uint8Array(
  fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png', '1_0.bin')),
);

function mockCtx() {
  const calls = [];
  const rec = (name) => (...args) => { calls.push([name, ...args]); };
  const ctx = {
    calls,
    canvas: { width: 960, height: 640 },
    globalAlpha: 1,
    save: rec('save'), restore: rec('restore'), translate: rec('translate'),
    scale: rec('scale'), rotate: rec('rotate'), fillRect: rec('fillRect'),
    strokeRect: rec('strokeRect'), beginPath: rec('beginPath'), arc: rec('arc'),
    stroke: rec('stroke'), moveTo: rec('moveTo'), lineTo: rec('lineTo'),
    closePath: rec('closePath'), fill: rec('fill'), drawImage: rec('drawImage'),
    createRadialGradient: (...args) => {
      calls.push(['createRadialGradient', ...args]);
      return { addColorStop: rec('addColorStop') };
    },
  };
  return ctx;
}

const nullAssets = {
  spriteSet: () => null, spriteImage: () => null,
  imageAt: () => null, imageSize: () => ({ w: 0, h: 0 }), measure: () => 8,
};

function fakeFieldView(objects, cameraPatch = {}) {
  return {
    field: { width: 2000, height: 1200 },
    camera: {
      x: 0, y: 0, viewW: 960, viewH: 640, zoomPct: 100, zoomTarget: null, zoomStep: 0,
      ...cameraPatch,
    },
    objects,
  };
}

function spriteObject(patch = {}) {
  return {
    index: 0, uid: 7, type: 4, kind: 'sprite', setNo: 9, motion: 3, loop: 1,
    cutIdx: 0, tick: 0, motionDone: true, visible: true, fade: 100, fadeTarget: 100,
    fadeStep: 0, fadeDone: true, shake: null, doorOpen: false, observable: true,
    x: 100, y: 100, w: 64, h: 64, action: 1, ...patch,
  };
}

// --- 1. SLM sprite struct int32 offsets --------------------------------------
test('wave1-field: EP.1 map 0 uid 29/30/31 decode setNo 919 motion 10 (int32 @+0x20/+0x24)', () => {
  const field = parseRoP5Field(MAP0);
  for (const uid of [29, 30, 31]) {
    const el = field.elements.find((e) => e.uid === uid);
    assert.ok(el, `uid ${uid} exists`);
    assert.equal(el.type, 4);
    assert.equal(el.setNo, 919, `uid ${uid} setNo`);
    assert.equal(el.motion, 10, `uid ${uid} motion (int16 read gave the duplicate 0)`);
    assert.notEqual(el.motion, 0);
  }
});

test('wave1-field: SLM sprite (type 4) event/door/trig read from +0x44/+0x50/+0x52, never collision', () => {
  // Native ground truth: cflSlmSprite::Construct @0x196b22-0x196bec does NOT
  // call cflSlmEventable::Construct — its event is s32@+0x44, trigU44/door are
  // u16@+0x50/+0x52, and +0x28..+0x38 are animation/scale fields (no collision).
  const field = parseRoP5Field(MAP0);
  const byUid = (uid) => field.elements.find((e) => e.uid === uid);

  const cabinet = byUid(20);
  assert.equal(cabinet.type, 4);
  assert.equal(cabinet.event, 140, 'uid 20 (cabinet) event from s32@+0x44');
  assert.equal(cabinet.door, true, 'uid 20 door from u16@+0x52');
  assert.equal(cabinet.trigU44, false, 'uid 20 trigU44 from u16@+0x50');
  assert.equal(cabinet.collision, undefined, 'type 4 never carries an Eventable collision box');

  for (const uid of [1, 29, 30, 31]) {
    assert.equal(byUid(uid).event, -1, `uid ${uid} event`);
    assert.equal(byUid(uid).collision, undefined, `uid ${uid} collision`);
  }
  assert.equal(byUid(2).event, 10);
  assert.equal(byUid(3).event, 20);
  assert.equal(byUid(4).event, 30);
  assert.equal(byUid(6).event, 50);

  const uid5 = byUid(5);
  assert.equal(uid5.event, 40);
  assert.equal(uid5.trigU44, true, 'uid 5 trigU44 from u16@+0x50');
  assert.equal(uid5.door, true, 'uid 5 door from u16@+0x52');

  // The cabinet is touchable at its sprite cut area; the uid=1 background
  // sprite has event=-1 so the touch scan never stops on it.
  const created = createRoP5FieldView(field);
  const view = { ...created, camera: { ...created.camera, x: 0, y: 0, zoomPct: 100 } };
  const set79 = parseRoP5SpriteSet(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_79.bin'))),
    79,
    { allowTrailing: true },
  );
  const hit = rop5FieldTouchTarget(view, 311, 476, {
    spriteSet: (n) => (n === 79 ? set79 : null),
  });
  assert.deepEqual(hit, { index: 2, uid: 20, type: 4, event: 140, trigU44: false, door: true });
  assert.equal(rop5FieldTouchTarget(view, 10, 10, { spriteSet: () => null }), null);
});

test('wave1-field: SLM image (type 3) reads event/collision and image fields from the +0x44 layout', () => {
  // Native ground truth: cflSlmImage::Construct @0x196c6a-0x196cae calls
  // cflSlmEventable::Construct (event@+0x28, collision@+0x2c..+0x38), then
  // setNo/imgNo/stretch/p26 at +0x44/+0x46/+0x48/+0x4a — NOT the
  // cflSlmSimpleImage (type 8) offsets +0x20..+0x26. Decoy values sit at the
  // SimpleImage offsets so a wrong-offset decode fails this test.
  const off = 0x30;
  const blob = new Uint8Array(off + 0x4c);
  const view = new DataView(blob.buffer);
  view.setUint32(0, 0, true);
  view.setUint16(8, 960, true);
  view.setUint16(10, 640, true);
  view.setUint32(16, 1, true);
  view.setUint16(0x24, off, true);
  view.setUint32(off, 0x9000, true); // word0: action=1, armed=1 (clickable Eventable)
  view.setInt16(off + 4, 10, true);
  view.setInt16(off + 6, 20, true);
  view.setUint16(off + 8, 100, true);
  view.setUint16(off + 10, 80, true);
  view.setUint16(off + 12, 3, true);
  view.setUint16(off + 14, 42, true);
  // Decoys at the type-8 SimpleImage offsets.
  view.setInt16(off + 0x20, -7, true);
  view.setInt16(off + 0x22, -8, true);
  view.setUint16(off + 0x24, 1111, true);
  view.setUint16(off + 0x26, 2222, true);
  // True type-3 layout.
  view.setInt32(off + 0x28, 77, true);
  view.setInt32(off + 0x2c, 11, true);
  view.setInt32(off + 0x30, 22, true);
  view.setInt32(off + 0x34, 33, true);
  view.setInt32(off + 0x38, 44, true);
  view.setInt16(off + 0x44, 123, true);
  view.setInt16(off + 0x46, 45, true);
  view.setUint16(off + 0x48, 789, true);
  view.setUint16(off + 0x4a, 1011, true);

  const el = parseRoP5Field(blob).elements[0];
  assert.equal(el.type, 3);
  assert.equal(el.event, 77);
  assert.deepEqual([...el.collision], [11, 22, 33, 44]);
  assert.equal(el.setNo, 123);
  assert.equal(el.imgNo, 45);
  assert.equal(el.stretch, 789);
  assert.equal(el.p26, 1011);
});

test('wave1-field: runtime objects carry clean defaults (loop/cutIdx/tick/fade/shake/door/observable)', () => {
  const view = createRoP5FieldView(parseRoP5Field(MAP0));
  const o = view.objects.find((x) => x.uid === 29);
  assert.equal(o.motion, 10);
  assert.equal(o.loop, 1);
  assert.equal(o.cutIdx, 0);
  assert.equal(o.tick, 0);
  assert.equal(o.motionDone, true);
  assert.equal(o.fade, 100);
  assert.equal(o.fadeTarget, 100);
  assert.equal(o.fadeStep, 0);
  assert.equal(o.fadeDone, true);
  assert.equal(o.shake, null);
  assert.equal(o.doorOpen, false);
  assert.equal(o.observable, true);
  assert.equal(o.eventActive, false);
  assert.equal(o.eventMode, null);
  assert.equal(o.eventFramesLeft, 0);
  assert.equal(view.camera.zoomPct, 100);
  assert.equal(
    createRoP5FieldView(parseRoP5Field(MAP0), { centerOrigin: true }).camera.zoomPct, 0,
    'only an explicit centerOrigin request reproduces the pre-ShowField zero zoom',
  );
  assert.equal(view.camera.zoomTarget, null);
  assert.equal(view.camera.zoomStep, 0);
});

// --- 2. motion / cutIdx stepping ---------------------------------------------
test('wave1-field: stepRoP5FieldView advances cuts (loop wraps, one-shot clamps + done)', () => {
  const lookup = () => ({
    spriteDatas: { 3: { cuts: [{ duration: 0 }, { duration: 0 }, { duration: 0 }] } },
  });
  let v = fakeFieldView([spriteObject()]);
  v = stepRoP5FieldView(v, lookup);
  assert.equal(v.objects[0].cutIdx, 1);
  v = stepRoP5FieldView(v, lookup);
  assert.equal(v.objects[0].cutIdx, 2);
  v = stepRoP5FieldView(v, lookup);
  assert.equal(v.objects[0].cutIdx, 0, 'looping ambient wraps % cuts.length');

  let one = fakeFieldView([spriteObject({ loop: 0, motionDone: false, animating: true })]);
  for (let i = 0; i < 6; i += 1) one = stepRoP5FieldView(one, lookup);
  assert.equal(one.objects[0].cutIdx, 2, 'one-shot clamps at the last cut');
  assert.equal(one.objects[0].motionDone, true);
  assert.equal(one.objects[0].animating, false);
  assert.deepEqual(rop5FieldObjEventPending(one), []);
});

test('wave1-field: native cut durations dwell (duration 2 spans 3 ticks)', () => {
  const lookup = () => ({
    spriteDatas: { 3: { cuts: [{ duration: 2 }, { duration: 0 }] } },
  });
  let v = fakeFieldView([spriteObject()]);
  v = stepRoP5FieldView(v, lookup);
  assert.deepEqual([v.objects[0].cutIdx, v.objects[0].tick], [0, 1]);
  v = stepRoP5FieldView(v, lookup);
  assert.deepEqual([v.objects[0].cutIdx, v.objects[0].tick], [0, 2]);
  v = stepRoP5FieldView(v, lookup);
  assert.deepEqual([v.objects[0].cutIdx, v.objects[0].tick], [1, 0]);
});

test('wave1-field: single-cut + still-loading motions settle (bounded pending tick)', () => {
  const single = () => ({ spriteDatas: { 3: { cuts: [{ duration: 0 }] } } });
  let v = fakeFieldView([spriteObject({ loop: 0, motionDone: false, animating: true })]);
  v = stepRoP5FieldView(v, single);
  assert.equal(v.objects[0].motionDone, true);

  let loading = fakeFieldView([spriteObject({ loop: 0, motionDone: false, animating: true })]);
  const stillLoading = () => undefined;
  for (let i = 0; i < ROP5_FIELD_OBJECT_PENDING_TICK_LIMIT; i += 1) {
    loading = stepRoP5FieldView(loading, stillLoading);
  }
  assert.equal(loading.objects[0].motionDone, true, 'headless loop never wedges on a loading set');

  // No lookup at all: an unknown single-cut motion also settles.
  let bare = fakeFieldView([spriteObject({ motionDone: false })]);
  bare = stepRoP5FieldView(bare);
  assert.equal(bare.objects[0].motionDone, true);
});

test('wave1-field: one-shot setters arm loop=0 / fadeTarget and the pending poll shape', () => {
  const view = createRoP5FieldView(parseRoP5Field(MAP0));
  const target = view.objects.find((o) => o.uid === 29);
  const moved = roP5FieldSetObjectMotion(view, 29, 3);
  const mo = moved.objects[target.index];
  assert.equal(mo.motion, 3);
  assert.equal(mo.loop, 0);
  assert.equal(mo.cutIdx, 0);
  assert.equal(mo.motionDone, false);
  assert.deepEqual(rop5FieldObjEventPending(moved), [{ type: 4, done: false }]);

  const faded = roP5FieldFadeObject(moved, 29, 40);
  const fo = faded.objects[target.index];
  assert.equal(fo.fadeTarget, 40);
  assert.equal(fo.fadeDone, false);
  assert.deepEqual(rop5FieldObjEventPending(faded), [{ type: 4, done: false }]);
});

test('wave1-field: obj pending ignores type 5 triggers and non-3/4/8 elements', () => {
  const v = fakeFieldView([
    spriteObject({
      index: 0, uid: 1, type: 5, kind: 'trigger', eventActive: true, eventMode: 2, eventFramesLeft: 3,
      animating: true, motionDone: false, fading: true, fadeDone: false, loop: 0,
    }),
    spriteObject({
      index: 1, uid: 2, type: 7, kind: 'rect', eventActive: true, eventFramesLeft: 2, fading: true,
    }),
    spriteObject({ index: 2, uid: 3, type: 3, kind: 'image', eventFramesLeft: 2 }),
    spriteObject({ index: 3, uid: 4, type: 8, kind: 'image', eventActive: true, eventMode: 0, eventFramesLeft: 1 }),
  ]);
  assert.deepEqual(rop5FieldObjEventPending(v), [{ type: 3, done: false }, { type: 8, done: false }]);
  assert.deepEqual(roP5FieldPendingObjects(v).map((p) => p.type), [3, 8]);
  // A looping (loop=1) legacy motion is ambient, not pending; a visible
  // loop=0 sprite motion still pends (the rop5-core-p1 pinned lane).
  const ambient = fakeFieldView([spriteObject({ animating: true, motionDone: false, loop: 1 })]);
  assert.deepEqual(rop5FieldObjEventPending(ambient), [], 'loop=1 legacy motion never pends');
  const oneShot = fakeFieldView([spriteObject({ animating: true, motionDone: false, loop: 0 })]);
  assert.deepEqual(rop5FieldObjEventPending(oneShot), [{ type: 4, done: false }]);
});

test('wave1-field: bounded eventFramesLeft settles even when visible:false or loop:1', () => {
  // Mode 2 (op127) countdown on a hidden looping object: the motion step
  // bails on visible===false, the countdown lane must still settle it.
  let hidden = fakeFieldView([spriteObject({
    visible: false, loop: 1, eventActive: true, eventMode: 2, eventFramesLeft: 2,
  })]);
  assert.deepEqual(rop5FieldObjEventPending(hidden), [{ type: 4, done: false }]);
  hidden = stepRoP5FieldView(hidden, () => null);
  assert.equal(hidden.objects[0].eventFramesLeft, 1);
  assert.deepEqual(rop5FieldObjEventPending(hidden), [{ type: 4, done: false }]);
  hidden = stepRoP5FieldView(hidden, () => null);
  assert.equal(hidden.objects[0].eventActive, false);
  assert.equal(hidden.objects[0].eventMode, null);
  assert.equal(hidden.objects[0].eventFramesLeft, 0);
  assert.deepEqual(rop5FieldObjEventPending(hidden), []);

  // Mode 1 (op129) fade-in settle with loop=1.
  let show = fakeFieldView([spriteObject({
    visible: true, loop: 1, fade: 75, fadeStep: 25, fadeTarget: 100, fadeTo: 100, fadeDone: false, fading: true,
    eventActive: true, eventMode: 1, eventFramesLeft: 2,
  })]);
  show = stepRoP5FieldView(show);
  assert.equal(show.objects[0].eventFramesLeft, 1);
  assert.deepEqual(rop5FieldObjEventPending(show), [{ type: 4, done: false }]);
  show = stepRoP5FieldView(show);
  assert.equal(show.objects[0].fade, 100);
  assert.equal(show.objects[0].visible, true);
  assert.deepEqual(rop5FieldObjEventPending(show), []);
});

test('wave1-field: rop5ApplyAutoObjSetting restores saved loop on revisit', () => {
  const view = fakeFieldView([spriteObject({ loop: 1, motion: 1 })]);
  const restored = rop5ApplyAutoObjSetting(view, {
    0: { initialized: true, items: { 7: { visible: true, fade: 100, motion: 5, loop: 0 } } },
  }, 0);
  assert.equal(restored.objects[0].motion, 5);
  assert.equal(restored.objects[0].loop, 0, 'saved loop 0 is restored (not the ambient 1)');
  const noLoop = rop5ApplyAutoObjSetting(view, {
    0: { initialized: true, items: { 7: { motion: 2 } } },
  }, 0);
  assert.equal(noLoop.objects[0].loop, 1, 'missing saved loop keeps the fresh loop');
});

// --- 2b. fade + shake stepping -------------------------------------------------
test('wave1-field: fade sweeps to target, syncs visible at 0, and clears pending', () => {
  let v = fakeFieldView([spriteObject({ fade: 50, fadeTarget: 0, fadeDone: false, fading: true })]);
  assert.deepEqual(rop5FieldObjEventPending(v), [{ type: 4, done: false }]);
  for (let i = 0; i < 5; i += 1) v = stepRoP5FieldView(v);
  assert.equal(v.objects[0].fade, 0);
  assert.equal(v.objects[0].fadeTarget, 0);
  assert.equal(v.objects[0].fadeDone, true);
  assert.equal(v.objects[0].visible, false, 'faded to 0 hides the object');
  assert.deepEqual(rop5FieldObjEventPending(v), []);

  // Fading back in from 0 restores visibility.
  let back = fakeFieldView([spriteObject({
    fade: 0, fadeTarget: 30, fadeDone: false, fading: true, visible: false,
  })]);
  back = stepRoP5FieldView(back);
  assert.equal(back.objects[0].fade, 10);
  assert.equal(back.objects[0].visible, true);
});

test('wave1-field: per-object shake counts down and offsets the planned op', () => {
  const view = createRoP5FieldView(parseRoP5Field(MAP0));
  const idx = view.objects.find((o) => o.uid === 29).index;
  const base = roP5FieldViewPlan(view, {});
  const baseOp = base.ops.find((op) => op.elemIndex === idx);
  const shaken = {
    ...view,
    objects: view.objects.map((o) => (o.index === idx ? { ...o, shake: { dx: 5, dy: -3, timer: 2 } } : o)),
  };
  const plan = roP5FieldViewPlan(shaken, {});
  const op = plan.ops.find((p) => p.elemIndex === idx);
  assert.equal(op.x, baseOp.x + 5);
  assert.equal(op.y, baseOp.y - 3);

  let stepped = stepRoP5FieldView(shaken);
  assert.deepEqual(stepped.objects[idx].shake, { dx: 5, dy: -3, timer: 1 });
  stepped = stepRoP5FieldView(stepped);
  assert.equal(stepped.objects[idx].shake, null, 'countdown clears the shake');
});

test('wave1-field: applyFieldViewRuntime stamps dataIdx=motion, cutIdx and tick on sprite ops', () => {
  const view = createRoP5FieldView(parseRoP5Field(MAP0));
  const idx = view.objects.find((o) => o.uid === 29).index;
  const patched = {
    ...view,
    objects: view.objects.map((o) => (
      o.index === idx ? { ...o, motion: 5, cutIdx: 2, tick: 7, fade: 60 } : o
    )),
  };
  const plan = roP5FieldViewPlan(patched, {});
  const op = plan.ops.find((p) => p.elemIndex === idx);
  assert.equal(op.kind, 'sprite');
  assert.equal(op.dataIdx, 5);
  assert.equal(op.cutIdx, 2);
  assert.equal(op.tick, 7);
  assert.equal(op.alpha, 60, 'fade alpha comes from o.fade, never o.loop');
});

// --- 3. camera focus / move / jump / zoom --------------------------------------
test('wave1-field: focus target clamps with the camera viewW/viewH and keeps the {x,y} shape', () => {
  const view = fakeFieldView([], { viewW: 500, viewH: 400 });
  const armed = rop5FieldCameraFocusTarget(view, 1311, 360);
  assert.deepEqual(armed.camera.focusTarget, { x: 1061, y: 160 });
  assert.deepEqual(Object.keys(armed.camera.focusTarget).sort(), ['x', 'y']);
  const far = rop5FieldCameraFocusTarget(view, 5000, 5000);
  assert.deepEqual(far.camera.focusTarget, { x: 1500, y: 800 }, 'clamped to field - view');
});

test('wave1-field: CameraMove arms a sped pan, Jump snaps and clears, Busy tracks both', () => {
  const view = fakeFieldView([]);
  const armed = rop5FieldCameraMove(view, 1311, 360, 100);
  assert.deepEqual(armed.camera.focusTarget, { x: 831, y: 40 });
  assert.equal(rop5FieldCameraBusy(armed), true);
  const stepped = rop5FieldCameraStep(armed);
  assert.deepEqual([stepped.camera.x, stepped.camera.y], [100, 40]);

  const jumped = rop5FieldCameraJump(armed, 1311, 360);
  assert.deepEqual([jumped.camera.x, jumped.camera.y], [831, 40]);
  assert.equal(jumped.camera.focusTarget, null);
  assert.equal(rop5FieldCameraBusy(jumped), false);
});

test('wave1-field: SetZoom interpolates zoomPct per step and clears its target', () => {
  const view = fakeFieldView([]);
  let zoomed = rop5FieldCameraSetZoom(view, 200, 25);
  assert.equal(zoomed.camera.zoomPct, 100, 'arming does not snap');
  assert.equal(zoomed.camera.zoomTarget, 200);
  assert.equal(rop5FieldCameraBusy(zoomed), true);
  zoomed = rop5FieldCameraStep(zoomed);
  assert.equal(zoomed.camera.zoomPct, 125);
  assert.equal(zoomed.camera.zoom, 1.25);
  for (let i = 0; i < 3; i += 1) zoomed = rop5FieldCameraStep(zoomed);
  assert.equal(zoomed.camera.zoomPct, 200);
  assert.equal(zoomed.camera.zoomTarget, null);
  assert.equal(zoomed.camera.zoomStep, 0);
  assert.equal(rop5FieldCameraBusy(zoomed), false);
});

test('wave1-field: zoomPct scales the field plan around the viewport centre', () => {
  const view = createRoP5FieldView(parseRoP5Field(MAP0));
  const at0 = { ...view, camera: { ...view.camera, x: 0, y: 0, zoomPct: 100 } };
  const base = roP5FieldViewPlan(at0, {});
  const idx = view.objects.find((o) => o.uid === 29).index;
  const baseOp = base.ops.find((op) => op.elemIndex === idx);
  const zoomed = { ...at0, camera: { ...at0.camera, zoomPct: 200 } };
  const plan = roP5FieldViewPlan(zoomed, {});
  const op = plan.ops.find((p) => p.elemIndex === idx);
  assert.equal(op.zoomPct, 200);
  assert.equal(op.x, Math.round(480 + (baseOp.x - 480) * 2));
  assert.equal(op.y, Math.round(320 + (baseOp.y - 320) * 2));
  assert.equal(op.w, baseOp.w * 2);
  assert.equal(plan.zoomApplied, true);
});

test('wave1-field: paintRoP5Scene applies plan zoom around the centre for hand-built plans', () => {
  const ctx = mockCtx();
  const plan = {
    viewW: 960, viewH: 640, zoomPct: 200,
    ops: [{
      stage: 'slmBg', kind: 'rect',
      el: { box: { x: 580, y: 320, w: 10, h: 10 }, color: 0xff000000 },
    }],
  };
  paintRoP5Scene(ctx, plan, nullAssets);
  const fills = ctx.calls.filter((c) => c[0] === 'fillRect');
  assert.ok(
    fills.some((c) => c[1] === 680 && c[2] === 320 && c[3] === 20 && c[4] === 20),
    `centre-zoomed rect painted: ${JSON.stringify(fills)}`,
  );
});

// --- 4. spotlight iris ---------------------------------------------------------
test('wave1-field: spotlight plan translates field centre to viewport and paints the iris', () => {
  assert.equal(planRoP5CameraSpotlight({ active: false, cx: 1, cy: 2 }, 960, 640), null);
  const plan = planRoP5Scene({
    viewW: 960, viewH: 640, slm: true,
    camera: { x: 100, y: 50 },
    cameraSpotlight: { cx: 600, cy: 300, r: 120 },
  });
  const spot = plan.ops.find((o) => o.kind === 'camera-spotlight');
  assert.ok(spot, 'scene emits the camera-spotlight op');
  assert.equal(spot.stage, 'flashlight');
  assert.deepEqual([spot.cx, spot.cy, spot.r], [500, 250, 120]);

  const ctx = mockCtx();
  const painted = paintRoP5Scene(ctx, plan, nullAssets);
  assert.ok(painted >= 1);
  const grad = ctx.calls.find((c) => c[0] === 'createRadialGradient');
  assert.deepEqual(grad.slice(1), [500, 250, 96, 500, 250, 120], 'hole to rInner, opaque at r');
});

// --- 4b. directional cover -------------------------------------------------------
test('wave1-field: CoverIn/Out sweep a directional curtain by progress (not a flat rect)', () => {
  const state = applyRoP5BgEffectEvent(null, { name: 'PlayBGEffect_CoverIn', args: [2, 10] });
  const op0 = planRoP5BgEffectOps(state, 960, 640).find((o) => o.kind === 'rect');
  assert.equal(op0.progress, 0.1);
  assert.deepEqual(op0.el.box, { x: 864, y: 0, w: 96, h: 640 }, 'type 2 sweeps in from the right');

  let stepped = state;
  for (let i = 0; i < 9; i += 1) stepped = stepRoP5BgEffect(stepped);
  const opEnd = planRoP5BgEffectOps(stepped, 960, 640).find((o) => o.kind === 'rect');
  assert.equal(opEnd.progress, 1);
  assert.deepEqual(opEnd.el.box, { x: 0, y: 0, w: 960, h: 640 }, 'finished cover is full');

  const out = applyRoP5BgEffectEvent(
    { covered: true, coverTransition: null },
    { name: 'PlayBGEffect_CoverOut', args: [2, 10] },
  );
  const opOut = planRoP5BgEffectOps(out, 960, 640).find((o) => o.kind === 'rect');
  assert.equal(opOut.progress, 0.9);
  assert.equal(opOut.el.box.w, 864, 'CoverOut curtain retreats');
});

// --- 4c. observe hotspots ---------------------------------------------------------
test('wave1-field: observeActive emits observe-hotspot ops only for actionable objects', () => {
  const view0 = createRoP5FieldView(parseRoP5Field(MAP0));
  const idx = view0.objects.find((o) => o.uid === 29).index;
  const view = {
    ...view0,
    camera: { ...view0.camera, x: 0, y: 0, zoomPct: 100 },
    objects: view0.objects.map((o) => (o.index === idx ? { ...o, action: 1 } : o)),
  };
  const off = roP5FieldViewPlan(view, {});
  assert.ok(!off.ops.some((op) => op.kind === 'observe-hotspot'));
  const on = roP5FieldViewPlan(view, { observeActive: true, phase: 3 });
  const hot = on.ops.filter((op) => op.kind === 'observe-hotspot');
  assert.ok(hot.length >= 1, 'observe emits hotspots');
  assert.ok(hot.some((op) => op.uid === 29));
  const hot29 = hot.find((op) => op.uid === 29);
  assert.equal(hot29.tick, 3);
  // Native sweep: SET_919:8 cuts advance across [0, 127) (cutIdx clamped to
  // 126, observeDone once cutIdx >= cutCount - 2 = 125).
  assert.deepEqual(hot29.sprite, { setNo: 919, dataIdx: 8, cutIdx: 3, tick: 3 });
  assert.equal(hot29.setNo, 919);
  for (const [phase, cutIdx, done] of [[0, 0, false], [124, 124, false], [125, 125, true], [126, 126, true], [127, 126, true], [999, 126, true]]) {
    const swept = roP5FieldViewPlan(view, { observeActive: true, phase });
    assert.equal(swept.observeCutIdx, cutIdx, `phase ${phase} sweep cut`);
    assert.equal(swept.observeDone, done, `phase ${phase} observeDone`);
    assert.deepEqual(
      swept.ops.find((op) => op.kind === 'observe-hotspot' && op.uid === 29).sprite,
      { setNo: 919, dataIdx: 8, cutIdx, tick: phase },
      `SET_919:8 at phase ${phase}`,
    );
  }
  // Only actionable objects emit hotspots: action 0, invisible, and
  // non-observable objects are all skipped.
  const filteredView = {
    ...view,
    objects: view.objects.map((o) => {
      if (o.uid === 29) return { ...o, action: 0 };
      if (o.uid === 30) return { ...o, visible: false };
      if (o.uid === 31) return { ...o, observable: false };
      return o;
    }),
  };
  const filteredUids = roP5FieldViewPlan(filteredView, { observeActive: true, phase: 0 })
    .ops.filter((op) => op.kind === 'observe-hotspot').map((op) => op.uid);
  assert.ok(!filteredUids.includes(29), 'action 0 emits no hotspot');
  assert.ok(!filteredUids.includes(30), 'invisible object emits no hotspot');
  assert.ok(!filteredUids.includes(31), 'non-observable object emits no hotspot');

  // Bridge + scene: the hotspot rides fixedEff carrying the SET_919:8 sprite.
  const bridge = roP5FieldSceneView(view, { observeActive: true, phase: 3 });
  const scenePlan = planRoP5Scene({ ...bridge, viewW: 960, viewH: 640, state1: true });
  const spot = scenePlan.ops.find((o) => o.kind === 'observe-hotspot' && o.uid === 29);
  assert.ok(spot, 'scene carries the observe-hotspot op for uid 29');
  assert.equal(spot.stage, 'fixedEff');
  assert.deepEqual(spot.sprite, { setNo: 919, dataIdx: 8, cutIdx: 3, tick: 3 });
  assert.deepEqual([spot.x, spot.y, spot.cx, spot.cy], [831, 406, 863, 438]);
  assert.deepEqual(spot.box, { x: 831, y: 406, w: 64, h: 64 });

  // Painting with a provided assets adapter takes the native sprite path
  // (spriteSet(919) attempted) and never falls back to a synthetic ring.
  const spriteSetCalls = [];
  const trackingNull = {
    spriteSet: (setNo) => { spriteSetCalls.push(setNo); return null; },
    spriteImage: () => null, imageAt: () => null,
    imageSize: () => ({ w: 0, h: 0 }), measure: () => 8,
  };
  const ctx = mockCtx();
  paintRoP5Scene(ctx, scenePlan, trackingNull);
  assert.ok(spriteSetCalls.includes(919), 'SET_919 sprite path attempted for hotspots');
  assert.equal(ctx.calls.some((c) => c[0] === 'arc'), false, 'no synthetic ring when assets are provided');
  assert.equal(ctx.calls.some((c) => c[0] === 'drawImage'), false, 'null spriteSet(919) paints nothing');

  // Assetless branch (field.js allowsHeadlessHighlight): a sprite-bearing
  // hotspot still paints no ring, while a sprite-less op with
  // assets === null takes the headless ring (tick 3: outer r 39, inner 22.32).
  const ctxSpriteNull = mockCtx();
  assert.equal(paintRoP5ObserveHotspot(ctxSpriteNull, { ...spot, sprite: spot.sprite }, null), 0);
  assert.equal(ctxSpriteNull.calls.some((c) => c[0] === 'arc'), false, 'sprite-bearing op never takes the headless ring');
  const ctxBare = mockCtx();
  assert.equal(paintRoP5ObserveHotspot(ctxBare, { ...spot, sprite: null }, null), 1);
  assert.deepEqual(
    ctxBare.calls.filter((c) => c[0] === 'arc').map((c) => c.slice(1)),
    [[863, 438, 39, 0, Math.PI * 2], [863, 438, 22.32, 0, Math.PI * 2]],
    'headless ring radii at tick 3 around the uid 29 centre',
  );
});

// --- 4d. tutorial pointer ---------------------------------------------------------
test('wave1-field: tutorial target (uid) emits a tutorial-icon that paints a pointer', () => {
  const view0 = createRoP5FieldView(parseRoP5Field(MAP0));
  const view = { ...view0, camera: { ...view0.camera, x: 0, y: 0, zoomPct: 100 } };
  const base = roP5FieldViewPlan(view, {});
  const idx = view.objects.find((o) => o.uid === 29).index;
  const plannedEl = base.elements.find((e) => e.index === idx);

  // Bare uid target: the field plan authors no sprite of its own.
  const barePlan = roP5FieldViewPlan(view, { tutorial: { uid: 29 } });
  const bare = barePlan.ops.find((op) => op.kind === 'tutorial-icon');
  assert.ok(bare, 'field plan emits tutorial-icon');
  assert.equal(bare.uid, 29);
  assert.equal(bare.sprite, null, 'bare uid tutorial carries no authored sprite');
  assert.equal(bare.setNo, null);
  assert.equal(bare.cx, plannedEl.screenX + plannedEl.w / 2);
  assert.equal(bare.cy, plannedEl.screenY + plannedEl.h / 2);
  assert.deepEqual([bare.x, bare.y, bare.cx, bare.cy], [863, 438, 863, 438]);

  // Native op253 shape (host boot-play-events): sprite SET_813 authored by
  // the event, preserved verbatim by the field plan and the scene bridge.
  const nativeTut = { uid: 29, tutorialId: 2, sprite: { setNo: 813, dataIdx: 2, cutIdx: 0 } };
  const plan = roP5FieldViewPlan(view, { tutorial: nativeTut });
  const tut = plan.ops.find((op) => op.kind === 'tutorial-icon');
  assert.ok(tut, 'field plan emits tutorial-icon for the SET_813 target');
  assert.equal(tut.uid, 29);
  assert.deepEqual(tut.sprite, { setNo: 813, dataIdx: 2, cutIdx: 0 });
  assert.equal(tut.setNo, 813);
  assert.equal(tut.cx, bare.cx);
  assert.equal(tut.cy, bare.cy);

  const bridge = roP5FieldSceneView(view, { tutorial: nativeTut });
  const scenePlan = planRoP5Scene({ ...bridge, viewW: 960, viewH: 640, state1: true });
  const sceneTut = scenePlan.ops.find((o) => o.kind === 'tutorial-icon');
  assert.ok(sceneTut, 'scene carries the tutorial-icon op');
  assert.equal(sceneTut.stage, 'tutorial');
  assert.equal(sceneTut.uid, 29);
  assert.deepEqual(sceneTut.sprite, { setNo: 813, dataIdx: 2, cutIdx: 0 });

  // Live sprite path: real SET_813 resolves and draws its parts; no
  // synthetic arc/ring and no pointer triangle are painted.
  const spriteSetCalls = [];
  const realAssets = {
    spriteSet: (setNo) => {
      spriteSetCalls.push(setNo);
      if (setNo !== 813) return null;
      return parseRoP5SpriteSet(
        new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_813.bin'))),
        813,
        { allowTrailing: true },
      );
    },
    spriteImage: (setNo, imgNo) => ({ setNo, idx: imgNo, width: 32, height: 32 }),
    imageAt: (setNo, imgNo) => ({ drawable: { setNo, idx: imgNo }, w: 32, h: 32 }),
    imageSize: () => ({ w: 32, h: 32 }),
    measure: () => 8,
  };
  const ctx = mockCtx();
  paintRoP5Scene(ctx, scenePlan, realAssets);
  assert.ok(spriteSetCalls.includes(813), 'SET_813 sprite path attempted');
  assert.ok(ctx.calls.some((c) => c[0] === 'drawImage'), 'SET_813 parts draw');
  assert.equal(ctx.calls.some((c) => c[0] === 'arc'), false, 'no synthetic arc/ring on the live SET_813 path');
  assert.equal(ctx.calls.some((c) => c[0] === 'fill'), false, 'no synthetic pointer triangle on the live SET_813 path');

  // Exact fallback branches of paintRoP5Highlight (field.js):
  // - bare op + assets === null: headless ring + pointer triangle.
  const bareCtx = mockCtx();
  assert.equal(paintRoP5TutorialIcon(bareCtx, bare, null), 1);
  assert.ok(bareCtx.calls.some((c) => c[0] === 'arc'), 'headless pointer ring paints');
  assert.ok(bareCtx.calls.some((c) => c[0] === 'fill'), 'headless pointer triangle fills');
  // - SET_813 op + assets === null: the sprite blocks the headless branch.
  const nativeCtx = mockCtx();
  assert.equal(paintRoP5TutorialIcon(nativeCtx, tut, null), 0);
  assert.equal(nativeCtx.calls.some((c) => c[0] === 'arc'), false, 'sprite-bearing op paints no headless ring');
  assert.equal(nativeCtx.calls.some((c) => c[0] === 'fill'), false, 'sprite-bearing op paints no headless triangle');
  // - bare op + provided stub assets: fallback candidates 34, 36, 919, 762
  //   are attempted in order, then nothing paints (no synthetic ring).
  const fallbackCalls = [];
  const stubCtx = mockCtx();
  const stubPainted = paintRoP5TutorialIcon(stubCtx, bare, {
    spriteSet: (setNo) => { fallbackCalls.push(setNo); return null; },
    spriteImage: () => null, imageAt: () => null, imageSize: () => ({ w: 0, h: 0 }), measure: () => 8,
  });
  assert.equal(stubPainted, 0);
  assert.deepEqual(fallbackCalls, [34, 36, 919, 762], 'tutorial fallback candidate order');
  assert.equal(stubCtx.calls.some((c) => c[0] === 'arc'), false, 'provided assets block the headless ring');
  assert.equal(stubCtx.calls.some((c) => c[0] === 'fill'), false);
});
