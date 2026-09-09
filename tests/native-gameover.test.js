import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALPHA_STATE9,
  ALPHA_STATE12,
  BACKDROP_RGB,
  CHILD6,
  CHILD7,
  FLOWER,
  MOVIE_BAR_HEIGHT_400,
  REC0_ORIGIN,
  SKY_FOOTER,
  SKY_REM1,
  SKY_REM2_A,
  SKY_REM2_B,
  SKY_Y0,
  alphaDrawKind,
  alphaForNewState,
  createNativeGameOver,
  nextStateForKind,
  resourceSpecForKind,
} from '../src/ui/native-gameover.js';
import {
  gameOverPlan,
  movieBarAlpha,
  movieBarHeight,
  paintGameOverPlan,
  paintGameOverPlanGuarded,
  prepareAndPaintGameOver,
} from '../src/render/native-gameover.js';
import { loadSprites } from '../src/resources/sprites.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sprites = loadSprites(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'manifest.json'), 'utf8'));

function driveToDone(kind, maxSteps = 2000) {
  const seen = [];
  const controller = createNativeGameOver({ kind, rec0MaxFrames: 36 });
  let steps = 0;
  let completedCalls = 0;
  void seen;
  while (steps < maxSteps) {
    const result = controller.step(`frame-${steps}`);
    steps += 1;
    if (result.completed) {
      completedCalls += 1;
      break;
    }
  }
  return { controller, steps, completedCalls };
}

test('kind validation and resource specs use exact native banks', () => {
  assert.throws(() => createNativeGameOver({ kind: 4 }), RangeError);
  assert.throws(() => createNativeGameOver({ kind: -1 }), RangeError);
  assert.throws(() => createNativeGameOver({}), RangeError);
  assert.deepEqual({ ...resourceSpecForKind(0) }, {
    kind: 0, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(1) }, {
    kind: 1, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(3) }, {
    kind: 3, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(2) }, {
    kind: 2, rec: 's/REC1', remMini: 's/REM1', remTitle: 's/REM2', startState: 10, skyY: 178,
  });
  assert.equal(SKY_Y0, 178);
  assert.throws(() => resourceSpecForKind(9), RangeError);
});

test('recovered art proves exact sprite/image goldens', () => {
  const rec0 = sprites.get('s/REC0');
  const rec1 = sprites.get('s/REC1');
  assert.equal(rec0.parsed.sequenceCount, 1);
  assert.deepEqual(rec0.parsed.sequences.map((s) => s.frameCount), [36]);
  assert.equal(rec1.parsed.sequenceCount, 2);
  assert.deepEqual(rec1.parsed.sequences.map((s) => s.frameCount), [1, 8]);
  const counts = {};
  for (const record of manifest.records) {
    if (record.name === 's/REM0' || record.name === 's/REM1' || record.name === 's/REM2') {
      counts[record.name] = (record.imageIds || []).length;
    }
  }
  assert.deepEqual(counts, { 's/REM0': 8, 's/REM1': 10, 's/REM2': 11 });
});

test('setState alpha follows the exact 0/130/50/preserve rule', () => {
  assert.equal(alphaForNewState(0, 99), 0);
  assert.equal(alphaForNewState(2, 99), 0);
  assert.equal(alphaForNewState(4, 99), 0);
  assert.equal(alphaForNewState(10, 99), 0);
  assert.equal(alphaForNewState(9, 0), ALPHA_STATE9);
  assert.equal(ALPHA_STATE9, 130);
  assert.equal(alphaForNewState(12, 0), ALPHA_STATE12);
  assert.equal(ALPHA_STATE12, 50);
  assert.equal(alphaForNewState(1, 77), 77);
  assert.equal(alphaForNewState(3, 200), 200);
  assert.equal(alphaForNewState(7, 123), 123);
  assert.equal(alphaForNewState(13, 44), 44);
  assert.throws(() => alphaForNewState(-1, 0), RangeError);
});

test('setNextState traces match the native dispatch', () => {
  assert.deepEqual({ ...nextStateForKind(0, 0) }, { done: false, next: 1, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 1) }, { done: false, next: 7, direct: true });
  assert.deepEqual({ ...nextStateForKind(3, 1) }, { done: false, next: 7, direct: true });
  assert.deepEqual({ ...nextStateForKind(0, 7) }, { done: false, next: 8, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 8) }, { done: false, next: 9, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 9) }, { done: true });
  assert.deepEqual({ ...nextStateForKind(1, 4) }, { done: false, next: 5, direct: false });
  assert.deepEqual({ ...nextStateForKind(1, 5) }, { done: true });
  assert.deepEqual({ ...nextStateForKind(2, 10) }, { done: false, next: 11, direct: false });
  assert.deepEqual({ ...nextStateForKind(2, 11) }, { done: false, next: 12, direct: false });
  assert.deepEqual({ ...nextStateForKind(2, 12) }, { done: true });
  assert.throws(() => nextStateForKind(0, 13), RangeError);
  assert.throws(() => nextStateForKind(9, 0), RangeError);
});

test('state0 fade uses exact +8 steps with a transition-only final tick', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  assert.equal(controller.state.nativeState, 0);
  assert.equal(controller.state.alpha, 0);
  for (let i = 0; i < 31; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
    assert.equal(controller.state.nativeState, 0);
    assert.equal(controller.state.alpha, 8 * (i + 1));
  }
  assert.equal(controller.state.alpha, 248);
  const last = controller.step();
  assert.equal(last.drew, false);
  assert.equal(last.completed, false);
  assert.equal(controller.state.nativeState, 1);
  assert.equal(controller.state.alpha, 255);
  assert.equal(controller.state.counter, 0);
});

test('state1 waits exactly past counter20 then 1->7 keeps counter', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 1);
  for (let i = 0; i < 21; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
    assert.equal(controller.state.nativeState, 1);
  }
  assert.equal(controller.state.counter, 21);
  const jump = controller.step();
  assert.equal(jump.drew, false);
  assert.equal(controller.state.nativeState, 7);
  assert.equal(controller.state.counter, 21);
  assert.equal(controller.state.alpha, 255);
});

test('state7 holds to alpha79 with the retained counter', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) controller.step();
  assert.equal(controller.state.nativeState, 7);
  assert.equal(controller.state.counter, 21);
  let draws = 0;
  while (controller.state.nativeState === 7) {
    const result = controller.step();
    if (result.drew) draws += 1;
    if (draws > 40) throw new Error('state7 never left');
  }
  assert.equal(draws, 22);
  assert.equal(controller.state.nativeState, 8);
  assert.equal(controller.state.alpha, 79);
});

test('kind0/3 full trace ends automatically; kind1 uses 2/4 waits', () => {
  const k0 = driveToDone(0);
  assert.equal(k0.controller.state.done, true);
  assert.equal(k0.controller.state.nativeState, 9);
  assert.ok(k0.steps > 100 && k0.steps < 500);
  const k3 = driveToDone(3);
  assert.equal(k3.controller.state.done, true);
  assert.equal(k0.steps, k3.steps);
  const k1 = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) k1.step();
  assert.equal(k1.state.nativeState, 2);
  assert.equal(k1.state.alpha, 0);
  assert.equal(k1.state.counter, 0);
  for (let i = 0; i < 90; i++) {
    const result = k1.step();
    assert.equal(result.drew, true);
  }
  assert.equal(k1.state.counter, 90);
  const end2 = k1.step();
  assert.equal(end2.drew, false);
  assert.equal(k1.state.nativeState, 3);
});

test('kind2 sky trace: fade, +1 skyY to 203, then 50->255 wait', () => {
  const controller = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  assert.equal(controller.state.nativeState, 10);
  assert.equal(controller.state.skyY, 178);
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 11);
  assert.equal(controller.state.counter, 0);
  for (let i = 0; i < 25; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
  }
  assert.equal(controller.state.skyY, 203);
  assert.equal(controller.state.counter, 25);
  const jump = controller.step();
  assert.equal(jump.drew, false);
  assert.equal(controller.state.nativeState, 12);
  assert.equal(controller.state.alpha, 50);
  assert.equal(controller.state.counter, 0);
});

test('null input is inert and completion fires once with {kind}', () => {
  const calls = [];
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36, onComplete: (e) => calls.push(e) });
  const before = controller.state;
  assert.deepEqual({ ...controller.pressKey('ok') }, {
    next: before, intent: null, changed: false, drew: false,
  });
  assert.deepEqual({ ...controller.touch(120, 200) }, {
    next: before, intent: null, changed: false, drew: false,
  });
  assert.equal(calls.length, 0);
  let completed = 0;
  for (let i = 0; i < 2000 && completed === 0; i++) {
    const result = controller.step();
    if (result.completed) completed += 1;
  }
  assert.equal(completed, 1);
  assert.deepEqual({ ...calls[0] }, { kind: 1 });
  for (let i = 0; i < 5; i++) {
    assert.equal(controller.step().completed, false);
  }
  assert.equal(calls.length, 1);
  assert.throws(() => controller.touch(Number.NaN, 0), TypeError);
});

test('destroyed owners never advance, paint, or complete', () => {
  const calls = [];
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36, onComplete: () => calls.push(1) });
  controller.step();
  const before = controller.state;
  controller.destroy();
  assert.equal(controller.destroyed, true);
  const after = controller.step();
  assert.equal(after.changed, false);
  assert.equal(after.completed, false);
  assert.equal(controller.state.revision, before.revision + 1);
  assert.equal(calls.length, 0);
  const plan = gameOverPlan(before, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(paintGameOverPlanGuarded(stubRenderer([]), stubAssets(), plan, controller.state), 'stale');
});

test('REC0 frame pins without max and stops at max-1 with max', () => {
  const pinned = createNativeGameOver({ kind: 0 });
  for (let i = 0; i < 32 + 22 + 23; i++) pinned.step();
  assert.equal(pinned.state.nativeState, 8);
  for (let i = 0; i < 10; i++) pinned.step();
  assert.equal(pinned.state.rec0Frame, 0);
  const bounded = createNativeGameOver({ kind: 0, rec0MaxFrames: 4 });
  for (let i = 0; i < 32 + 22 + 23; i++) bounded.step();
  for (let i = 0; i < 20; i++) bounded.step();
  assert.equal(bounded.state.rec0Frame, 3);
  assert.throws(() => createNativeGameOver({ kind: 0, rec0MaxFrames: 0 }), RangeError);
  bounded.setRec0MaxFrames(36);
  assert.equal(bounded.state.rec0Frame, 3);
});

test('separate REM1/REM2 sky counters advance only on their own drew frames', () => {
  const controller = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 11);
  const r2a = controller.state.skyFrameREM2;
  controller.step();
  assert.equal(controller.state.skyFrameREM2, r2a + 1);
  assert.equal(controller.state.skyFrameREM1, 0);
  for (let i = 0; i < 25; i++) controller.step();
  assert.equal(controller.state.nativeState, 12);
  const r1a = controller.state.skyFrameREM1;
  controller.step();
  assert.equal(controller.state.skyFrameREM1, r1a + 1);
});

test('representative draw vectors use exact indices/anchors/order/alpha', () => {
  assert.deepEqual({ ...FLOWER }, { child: 5, x: 120, y: 210, anchor: 0x12 });
  assert.deepEqual({ ...CHILD7 }, { child: 7, x: 235, y: 395, anchor: 0x24 });
  assert.deepEqual({ ...CHILD6 }, { child: 6, x: 235, y: 395, anchor: 0x24 });
  assert.deepEqual({ ...SKY_FOOTER }, { child: 9, x: 203, y: 298, anchor: 0x24 });
  assert.equal(SKY_REM2_A.child, 8);
  assert.equal(SKY_REM2_A.anchor, 0x14);
  assert.equal(SKY_REM2_B.child, 10);
  assert.equal(SKY_REM2_B.anchor, 0x11);
  assert.equal(SKY_REM1.child, 8);
  assert.equal(SKY_REM1.anchor, 0x12);
  assert.deepEqual({ ...REC0_ORIGIN }, { x: 120, y: 200, seq: 0, direction: 1 });
  assert.deepEqual([...BACKDROP_RGB], [62, 52, 39]);
  assert.equal(MOVIE_BAR_HEIGHT_400, 124);
  assert.equal(movieBarHeight(400), 124);
  assert.equal(movieBarHeight(206), 27);
  assert.equal(movieBarAlpha(0), 255);
  assert.equal(movieBarAlpha(255), 0);
  assert.equal(alphaDrawKind(0), 'skip');
  assert.equal(alphaDrawKind(-6), 'skip');
  assert.equal(alphaDrawKind(1), 'blend');
  assert.equal(alphaDrawKind(254), 'blend');
  assert.equal(alphaDrawKind(255), 'full');

  const c0 = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 5; i++) c0.step();
  const flowerPlan = gameOverPlan(c0.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(flowerPlan.ops[0].op, 'reset-alpha');
  assert.equal(flowerPlan.ops[1].op, 'fill');
  assert.deepEqual(
    { ...flowerPlan.ops[2] },
    { op: 'image', group: 'rem0', child: 5, x: 120, y: 210, anchor: 0x12, alpha: 40 / 255, nativeAlpha: true },
  );

  const c2 = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) c2.step();
  c2.step();
  const child7Plan = gameOverPlan(c2.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const images = child7Plan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(images.map((op) => op.child), [5, 7]);
  assert.deepEqual([images[1].x, images[1].y, images[1].anchor], [235, 395, 0x24]);

  const sky = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 1; i++) sky.step();
  const skyPlan = gameOverPlan(sky.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(skyPlan.view, 'gameover-sky');
  assert.equal(skyPlan.skyMode, 1);
  const skyImages = skyPlan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(skyImages.map((op) => [op.group, op.child, op.anchor]), [
    ['rem2', 8, 0x14], ['rem2', 10, 0x11],
  ]);
  const skySprites = skyPlan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(skySprites.map((op) => [op.seq, op.direction, op.frame]), [[0, 1, 0], [1, 1, sky.state.skyFrameREM2]]);
  assert.ok(skyPlan.ops.some((op) => op.op === 'bars' && op.mode === 1 && op.height === 124));
});

test('first kind1 alpha8 flower dispatches native RGB565 blend without extending other image paths', () => {
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  const first = controller.step();
  assert.equal(first.display.nativeState, 0);
  assert.equal(first.display.alpha, 8);
  assert.equal(first.next.counter, 1);
  const plan = gameOverPlan(first.display);
  assert.equal(plan.ops.length, 3);
  assert.equal(plan.ops[2].nativeAlpha, true);
  const calls = [], renderer = stubRenderer([]), assets = stubAssets();
  renderer.drawAnchored = (...args) => calls.push(args);
  assert.equal(paintGameOverPlan(renderer, assets, plan), 'painted');
  assert.deepEqual(calls, [[assets.rem0[5], 120, 210, 0x12, 8 / 255, true]]);

  // State2's full flower and child7 are deliberately outside this fix.
  for (let i = 1; i < 32 + 22; i++) controller.step();
  const other = gameOverPlan(controller.step().display);
  assert.deepEqual(other.ops.filter(op => op.op === 'image').map(op => op.nativeAlpha), [undefined, undefined]);
});

test('missing art keeps the previous frame with zero partial writes', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 5; i++) controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const calls = [];
  assert.throws(() => paintGameOverPlan(stubRenderer(calls), { ...stubAssets(), rem0: [] }, plan), Error);
  assert.equal(calls.length, 0);
  const okCalls = [];
  assert.equal(paintGameOverPlan(stubRenderer(okCalls), stubAssets(), plan), 'painted');
  assert.ok(okCalls.length > 0);
  assert.equal(okCalls[0][0], 'clear');
});

test('guarded paint goes stale without touching the canvas', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const calls = [];
  assert.equal(
    paintGameOverPlanGuarded(stubRenderer(calls), stubAssets(), plan, controller.state),
    'painted',
  );
  assert.ok(calls.length > 0);
  controller.step();
  const staleCalls = [];
  assert.equal(
    paintGameOverPlanGuarded(stubRenderer(staleCalls), stubAssets(), plan, controller.state),
    'stale',
  );
  assert.equal(staleCalls.length, 0);
});

test('async preparation rechecks the live owner before any write', async () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintGameOver(
    stubRenderer([]),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  controller.step();
  release();
  assert.equal(await pending, 'stale');
  const livePlan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const liveCalls = [];
  assert.equal(
    await prepareAndPaintGameOver(stubRenderer(liveCalls), async () => stubAssets(), livePlan, () => controller.state),
    'painted',
  );
  assert.ok(liveCalls.length > 0);
});

test('r1 state2 flower stays full while child7 uses tick alpha', () => {
  const c = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) c.step();
  assert.equal(c.state.nativeState, 2);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.display.alpha, 8);
  assert.equal(r.display.counter, 0);
  assert.equal(r.next.counter, 1);
  const plan = gameOverPlan(r.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const images = plan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(images.map((op) => op.child), [5, 7]);
  assert.equal(images[0].alpha, 1);
  assert.equal(images[1].alpha, 8 / 255);
});

test('r1 state9 sprite inherits alpha with no reset; nonpositive frame stays black', () => {
  const c = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  while (c.state.nativeState !== 9) {
    c.step();
    if (c.state.done) throw new Error('never reached state9');
  }
  assert.equal(c.state.alpha, 130);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.display.alpha, 122);
  const plan = gameOverPlan(r.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const resets = plan.ops.filter((op) => op.op === 'reset-alpha');
  assert.equal(resets.length, 1);
  assert.equal(plan.ops[0].op, 'reset-alpha');
  const sprite = plan.ops.find((op) => op.op === 'sprite');
  assert.equal(sprite.alpha, 122 / 255);
  const flower = plan.ops.find((op) => op.op === 'image' && op.child === 5);
  assert.equal(flower.alpha, 122 / 255);
  const staleBase = {
    owner: c.state.owner, revision: 9999, generation: 9999, kind: 0,
    nativeState: 9, counter: 0, alpha: 0, skyY: null,
    rec0Frame: 35, skyFrameREM1: 0, skyFrameREM2: 0,
  };
  const zeroPlan = gameOverPlan(staleBase, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.ok(!zeroPlan.ops.some((op) => op.op === 'image' && op.child === 5));
  // Approved ROP1-B61 (S17-02): alpha<=0 used to keep REC0 at full alpha
  // under a clamped white fill. GameOver_Render 0x3ebd0 would show that
  // caption once white 250 is gone, so the plan is black instead.
  assert.equal(zeroPlan.ops.some((op) => op.op === 'sprite'), false);
  assert.equal(zeroPlan.ops.some((op) => op.op === 'fill-white'), false);
  assert.deepEqual(zeroPlan.ops.map((op) => op.op), ['reset-alpha', 'fill']);
});

test('r3 first frame0 uses displayed sky frame and counter (not post-draw)', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  const r0 = c.step();
  assert.equal(r0.drew, true);
  assert.equal(r0.display.skyFrameREM2, 0);
  assert.equal(r0.next.skyFrameREM2, 1);
  assert.equal(r0.display.counter, 0);
  assert.equal(r0.next.counter, 1);
  const plan = gameOverPlan(r0.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const skySprites = plan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(skySprites.map((op) => [op.seq, op.frame]), [[0, 0], [1, 0]]);
  assert.deepEqual(skySprites.map((op) => op.group), ['rec1-rem2', 'rec1-rem2']);
});

test('r3 footer native counter boundary uses displayed counter', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  while (c.state.nativeState !== 12) c.step();
  let displayAt20 = null;
  let displayAt21 = null;
  for (let i = 0; i < 40; i++) {
    const r = c.step();
    if (!r.drew) continue;
    if (r.display.counter === 20) displayAt20 = r.display;
    if (r.display.counter === 21) { displayAt21 = r.display; break; }
  }
  assert.ok(displayAt20);
  assert.ok(displayAt21);
  const p20 = gameOverPlan(displayAt20, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const p21 = gameOverPlan(displayAt21, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.ok(!p20.ops.some((op) => op.op === 'image' && op.child === 9));
  const footer = p21.ops.find((op) => op.op === 'image' && op.child === 9);
  assert.ok(footer);
  assert.deepEqual([footer.x, footer.y, footer.anchor], [203, 298, 0x24]);
});

test('r4 REM1 vs REM2 sprite namespaces stay independent', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 33; i++) c.step();
  const skyPlan = planForStep(c, c.step());
  const groups = skyPlan.ops.filter((op) => op.op === 'sprite').map((op) => op.group);
  assert.deepEqual(groups, ['rec1-rem2', 'rec1-rem2']);
  while (c.state.nativeState !== 12) c.step();
  c.step();
  const sky0 = gameOverPlan(c.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.deepEqual(sky0.ops.filter((op) => op.op === 'sprite').map((op) => op.group), ['rec1-rem1', 'rec1-rem1']);
  const onlyRem2 = { ...stubAssets() };
  delete onlyRem2['rec1-rem1'];
  assert.throws(() => paintGameOverPlan(stubRenderer([]), onlyRem2, sky0), Error);
  const noSingleRec1 = { ...stubAssets() };
  delete noSingleRec1['rec1-rem1'];
  delete noSingleRec1['rec1-rem2'];
  assert.throws(() => paintGameOverPlan(stubRenderer([]), noSingleRec1, skyPlan), Error);
  const okCalls = [];
  assert.equal(paintGameOverPlan(stubRenderer(okCalls), stubAssets(), skyPlan), 'painted');
  assert.ok(okCalls.length > 0);
});

function stubRenderer(calls) {
  return {
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(...args) { calls.push(['fillRect', ...args]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(source, x, y, anchor, alpha) { calls.push(['anchored', source?.id ?? null, x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) {
      for (const part of parts) {
        if (!images[part.image]) throw new Error('stub: missing sprite part image');
      }
      calls.push(['sprite', parts.map((p) => p.image), x, y, alpha]);
    },
  };
}

const stubImage = (id) => ({ id });

function stubAssets() {
  const rem1 = Array.from({ length: 10 }, (_, i) => stubImage(`rem1:${i}`));
  const rem2 = Array.from({ length: 11 }, (_, i) => stubImage(`rem2:${i}`));
  return {
    rem0: Array.from({ length: 8 }, (_, i) => stubImage(`rem0:${i}`)),
    rem1,
    rem2,
    rec0: Array.from({ length: 40 }, (_, i) => stubImage(`rec0:${i}`)),
    rec1: Array.from({ length: 40 }, (_, i) => stubImage(`rec1:${i}`)),
    'rec1-rem1': Array.from({ length: 10 }, (_, i) => stubImage(`rec1-rem1:${i}`)),
    'rec1-rem2': Array.from({ length: 11 }, (_, i) => stubImage(`rec1-rem2:${i}`)),
  };
}

function planForStep(controller, result) {
  const view = result && result.drew ? result.display ?? controller.state : controller.state;
  return gameOverPlan(view, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
}
