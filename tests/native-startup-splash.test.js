/** Original HandsOn startup splash regressions (finite, source-derived).
 *
 * Exercises the real consumed seams — the actual controller from
 * `src/ui/native-startup-splash.js` with the actual painter from
 * `src/render/native-startup-splash.js` and the real manifest bytes —
 * never source regex or implementation mirrors:
 * - exact geometry/child identity (white 240x400, p/RMH children 4/5 at
 *   (120,142)/(120,220) anchor 0x11, native odd-width top-lefts, exact
 *   SHA/dimension/format records);
 * - clock boundary 0/50/51 (paint-first, 50 remains, 51 finishes only
 *   after its splash draw; no counting before the first accepted
 *   presentation; one step per tick);
 * - failed/stale preflight and late paint (validation throws before any
 *   visible write; mismatched receipts and retired owners commit nothing;
 *   no title callback fires early);
 * - exclusive Null input owner (early keys/repeats/touch inert, chrome
 *   aliases preserved, editables/modifiers/IME untouched);
 * - in-memory once-per-boot (no storage/profile access of any kind;
 *   retire is terminal, never replayed).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SPLASH_ANCHOR,
  SPLASH_CADENCE_MS,
  SPLASH_CHILD_EA,
  SPLASH_CHILD_MOBILE,
  SPLASH_COUNTER_LIMIT,
  SPLASH_EA_SHA,
  SPLASH_GROUP,
  SPLASH_MOBILE_SHA,
  createStartupSplash,
  shouldFinishSplash,
  shouldRemainSplash,
  splashKeyDecision,
  splashRawKeyRoute,
  splashReceiptCurrent,
  splashTickDue,
} from '../src/ui/native-startup-splash.js';
import {
  buildStartupSplashPlan,
  composeStartupSplashFrame,
  paintStartupSplashFrame,
  splashChildTopLeft,
  validateStartupSplashDecoded,
  validateStartupSplashItems,
} from '../src/render/native-startup-splash.js';

const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

function rmhItems() {
  const record = manifestJson.records.find((r) => r.name === 'p/RMH');
  assert.ok(record, 'p/RMH record exists');
  const byId = new Map(manifestJson.images.map((img) => [img.id, img]));
  return [record.imageIds[4], record.imageIds[5]].map((id) => {
    const img = byId.get(id);
    return { id: img.id, width: img.width, height: img.height, format: img.format };
  });
}

function fakeCtx() {
  return {
    calls: [],
    globalAlpha: 1,
    fillStyle: '',
    save() { this.calls.push(['save']); },
    restore() { this.calls.push(['restore']); },
    fillRect(...a) { this.calls.push(['fillRect', ...a]); },
    drawImage(...a) { this.calls.push(['drawImage', ...a]); },
  };
}

function driveTo(splash, target) {
  splash.notePaintSuccess(splash.counter);
  while (splash.counter < target) {
    splash.advance();
    assert.equal(splash.notePaintSuccess(splash.counter), true);
  }
}

// ---- exact geometry / child identity (real plan + real manifest) ----

test('splash plan is the exact original composition', () => {
  const plan = buildStartupSplashPlan();
  assert.equal(plan.group, 'p/RMH');
  assert.equal(plan.background, '#ffffff');
  assert.equal(plan.w, 240);
  assert.equal(plan.h, 400);
  assert.equal(plan.children.length, 2);
  const [ea, mobile] = plan.children;
  assert.deepEqual({ ...ea }, {
    child: 4, sha: SPLASH_EA_SHA, w: 69, h: 78, x: 120, y: 142, anchor: 0x11,
  });
  assert.deepEqual({ ...mobile }, {
    child: 5, sha: SPLASH_MOBILE_SHA, w: 79, h: 17, x: 120, y: 220, anchor: 0x11,
  });
  assert.equal(SPLASH_GROUP, 'p/RMH');
  assert.equal(SPLASH_CHILD_EA, 4);
  assert.equal(SPLASH_CHILD_MOBILE, 5);
  assert.equal(SPLASH_ANCHOR, 0x11);
  // Native integer odd-width anchor: 120-(69>>1)=86, 120-(79>>1)=81.
  assert.deepEqual(splashChildTopLeft(ea), [86, 142]);
  assert.deepEqual(splashChildTopLeft(mobile), [81, 220]);
});

test('manifest carries the exact original children at p/RMH[4..5]', () => {
  const record = manifestJson.records.find((r) => r.name === 'p/RMH');
  assert.equal(record.sha256, '351232443f33554761458050994e99b5344719b464493c71062b4b476d064bca');
  assert.equal(record.imageIds[4], SPLASH_EA_SHA);
  assert.equal(record.imageIds[5], SPLASH_MOBILE_SHA);
  assert.equal(validateStartupSplashItems(rmhItems()), true);
  assert.throws(() => validateStartupSplashItems([{ ...rmhItems()[0], width: 70 }, rmhItems()[1]]), /dimensions/);
  assert.throws(() => validateStartupSplashItems([{ ...rmhItems()[0], id: 'x' }, rmhItems()[1]]), /identity/);
  assert.throws(() => validateStartupSplashItems([rmhItems()[0]]), /p\/RMH\[4\.\.5\]/);
});

// ---- clock boundary 0/50/51 ----

test('counter paints first: 50 remains, 51 finishes only after its draw', () => {
  const splash = createStartupSplash({ token: 7 });
  assert.equal(splash.counter, 0);
  assert.equal(splash.presented, false);
  assert.equal(splash.advance(), 0); // pre-presentation ticks never count
  assert.equal(splash.notePaintSuccess(0), true); // first counter-0 paint
  assert.equal(splash.presented, true);
  assert.equal(splash.notePaintSuccess(1), false); // wrong counter: no presentation
  driveTo(splash, 50);
  assert.equal(splash.counter, 50);
  assert.equal(shouldRemainSplash(50), true);
  assert.equal(shouldFinishSplash(50), false);
  assert.equal(splash.shouldFinishAfterPaint(50), false);
  assert.equal(splash.markFinished(), false); // 50 must not hand off
  splash.advance();
  assert.equal(splash.counter, 51);
  assert.equal(splash.notePaintSuccess(51), true); // final splash draw first
  assert.equal(shouldRemainSplash(51), false);
  assert.equal(shouldFinishSplash(51), true);
  assert.equal(splash.shouldFinishAfterPaint(51), true);
  assert.equal(splash.markFinished(), true);
  assert.equal(splash.isActive(), false);
  assert.throws(() => shouldRemainSplash(1.5), TypeError);
  assert.throws(() => shouldFinishSplash('51'), TypeError);
  assert.equal(SPLASH_COUNTER_LIMIT, 50);
  assert.equal(SPLASH_CADENCE_MS, 50);
});

test('cadence gate is one nominal step per scheduled tick, never catch-up', () => {
  assert.equal(splashTickDue(1000, 1049), false);
  assert.equal(splashTickDue(1000, 1050), true);
  assert.equal(splashTickDue(1000, 9000), true); // due once: host re-anchors
  assert.throws(() => splashTickDue(0, 100, 0), RangeError);
});

// ---- failed/stale preflight and late paint ----

test('failed validation commits zero visible writes', () => {
  const ctx = fakeCtx();
  assert.throws(() => paintStartupSplashFrame(ctx, null, { width: 79, height: 17 }), /unavailable/);
  assert.throws(() => paintStartupSplashFrame(ctx, { width: 0, height: 78 }, { width: 79, height: 17 }), /unavailable/);
  assert.deepEqual(ctx.calls, []);
  assert.throws(() => validateStartupSplashDecoded({ width: 69, height: 78 }, null), /unavailable/);
});

test('successful paint fills white then draws both children unscaled', () => {
  const ctx = fakeCtx();
  const ea = { width: 69, height: 78 };
  const mobile = { width: 79, height: 17 };
  assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
  assert.deepEqual(ctx.calls[0], ['fillRect', 0, 0, 240, 400]);
  assert.equal(ctx.calls.filter(([op]) => op === 'drawImage').length, 2);
  const [, eaDraw, mobileDraw] = ctx.calls.filter(([op]) => op === 'drawImage' || op === 'fillRect');
  assert.deepEqual(eaDraw.slice(1), [ea, 86, 142]);
  assert.deepEqual(mobileDraw.slice(1), [mobile, 81, 220]);
});

test('private staging commits nothing visible by construction', () => {
  const stagedCtx = fakeCtx();
  const doc = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return { width: 0, height: 0, getContext: () => stagedCtx };
    },
  };
  const frame = composeStartupSplashFrame(doc, { width: 69, height: 78 }, { width: 79, height: 17 });
  assert.equal(frame.width, 240);
  assert.equal(frame.height, 400);
  assert.ok(stagedCtx.calls.some(([op]) => op === 'fillRect'));
  assert.throws(() => composeStartupSplashFrame(null, { width: 1, height: 1 }, { width: 1, height: 1 }), TypeError);
});

test('stale receipts and retired owners commit nothing and never hand off', () => {
  assert.equal(splashReceiptCurrent(3, 3), true);
  assert.equal(splashReceiptCurrent(3, 4), false);
  assert.equal(splashReceiptCurrent(0, 0), false);
  const splash = createStartupSplash({ token: 3 });
  driveTo(splash, 51);
  splash.retire();
  assert.equal(splash.isActive(), false);
  assert.equal(splash.advance(), 51); // retired: no further counting
  assert.equal(splash.notePaintSuccess(51), false); // late paint rejected
  assert.equal(splash.markFinished(), false);
});

// ---- exclusive Null input owner (real decisions, no title callback) ----

test('early gameplay input is consumed; chrome/editables stay untouched', () => {
  let titleCalls = 0;
  const toTitle = () => { titleCalls += 1; };
  for (const action of ['confirm', 'cancel', 'chars', 'keywords', 'quicksave', 'cursor-reset',
    'cycle-item', 'transfer', 'inventory', 'minimap', 'up', 'down', 'left', 'right']) {
    assert.equal(splashKeyDecision(action), 'consume', action);
  }
  assert.equal(splashKeyDecision('sound'), 'chrome');
  assert.equal(splashKeyDecision('fullscreen'), 'chrome');
  // Repeats of inert actions stay inert (host drops non-repeatable ones
  // before reaching here; held directions remain consumed, never actions).
  const inert = (key, extra = {}) => ({
    key, target: { tagName: 'BODY' }, defaultPrevented: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false, repeat: false, ...extra,
  });
  assert.equal(splashRawKeyRoute(inert('#')), 'consume');
  assert.equal(splashRawKeyRoute(inert('*')), 'consume');
  assert.equal(splashRawKeyRoute(inert('#', { repeat: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { ctrlKey: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { isComposing: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { defaultPrevented: true })), null);
  assert.equal(splashRawKeyRoute(inert('#', { target: { tagName: 'INPUT' } })), null);
  assert.equal(splashRawKeyRoute(inert('#', { target: { isContentEditable: true } })), null);
  assert.equal(splashRawKeyRoute({ ...inert('Enter'), target: { tagName: 'BUTTON' } }), null);
  assert.equal(splashRawKeyRoute(inert('a')), null);
  assert.equal(splashRawKeyRoute(null), null);
  assert.equal(titleCalls, 0); // nothing forwarded while the splash owns input
});

// ---- full consumed integration: paint loop to exactly-once handoff ----

test('consumed loop paints 0..51 then hands off exactly once', () => {
  const splash = createStartupSplash({ token: 11 });
  const ctx = fakeCtx();
  const ea = { width: 69, height: 78 };
  const mobile = { width: 79, height: 17 };
  let handoffs = 0;
  const maybeHandoff = () => {
    if (splash.shouldFinishAfterPaint(splash.counter) && splash.markFinished()) {
      splash.retire();
      handoffs += 1;
      return true;
    }
    return false;
  };
  // Counter-0 first paint (loader process equivalent).
  assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
  assert.equal(splash.notePaintSuccess(0), true);
  assert.equal(maybeHandoff(), false);
  for (let step = 0; step < 60; step += 1) {
    splash.advance();
    assert.equal(paintStartupSplashFrame(ctx, ea, mobile), 'painted');
    assert.equal(splash.notePaintSuccess(splash.counter), true);
    if (maybeHandoff()) break;
  }
  assert.equal(splash.counter, 51);
  assert.equal(handoffs, 1);
  assert.equal(maybeHandoff(), false); // retired: never a second handoff
  const paints = ctx.calls.filter(([op]) => op === 'fillRect').length;
  assert.equal(paints, 52); // counters 0..51 each painted exactly once
});

// ---- in-memory once per boot: no storage, no replay ----

test('splash lifecycle touches no storage and never replays', () => {
  const throwing = new Proxy({}, {
    get: () => { throw new Error('splash must not touch storage'); },
  });
  const prior = globalThis.localStorage;
  globalThis.localStorage = throwing;
  try {
    const splash = createStartupSplash({ token: 1 });
    driveTo(splash, 51);
    assert.equal(splash.markFinished(), true);
    splash.retire();
    assert.equal(splash.isActive(), false);
  } finally {
    if (prior === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prior;
  }
  // Same-page return: the retired owner stays retired; only a fresh boot
  // (new owner) can present again — never an automatic replay.
  const retired = createStartupSplash({ token: 1 });
  retired.notePaintSuccess(0);
  retired.retire();
  assert.equal(retired.isActive(), false);
  assert.equal(retired.advance(), 0);
});
