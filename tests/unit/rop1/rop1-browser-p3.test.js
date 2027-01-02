// Consolidated unit suite (9 source files): tests/unit/rop1/rop1-browser-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { QUICKSAVE_PHASE_SAVING_WRITE } from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { createRop1FlatView } from '../../helpers/rop1-host-test-harness.js';
import { createS14Browser } from '../../helpers/rop1-s14-browser.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s13-dry-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-dry-slot", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function down(page, id, x, y, target = '.mg-frame') {
  await page.evaluate(({ id, x, y, target }) => {
    document.querySelector(target).dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1,
      clientX: x, clientY: y, button: 0, buttons: 1,
    }));
  }, { id, x, y, target });
}
async function up(page, id) {
  await page.evaluate(id => document.querySelector('.mg-frame').dispatchEvent(new PointerEvent('pointerup', {
    bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1,
  })), id);
}
async function active(game) {
  await game.page.keyboard.down('Enter');
  await game.page.evaluate(() => window.s14.frame());
  await game.page.keyboard.up('Enter');
  assert.equal(await game.page.evaluate(() => window.s14.snapshot().popup), -1);
}

// MainFrame_setTouchPointTime 0x4e158..0x4e180 checks pendingX>0 before
// storing raw XY, even for an outside-picture DOWN. ID1 inside points
// consume immediately (0x4e1dc..0x4e208); outside points wait for Render's
// isTouchState/checkTouchPoint calls at 0x54d90/0x5503c, before KeyProc.
for (const target of ['.mg-frame', '.mg-cell']) {
  test(`S13-V01: outside DOWN blocks a second finger on ${target} until Render`, async () => {
    const game = await browser.game(1);
    try {
      const { page } = game;
      await active(game);
      await down(page, 1, 20, 50);
      await down(page, 2, 90, 151, target);
      assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
      const first = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
      assert.equal(first.heat[0], 0);
      assert.equal(first.holding, null);
      await up(page, 2);
      await down(page, 2, 90, 151, target);
      assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 0);
      assert.equal(await page.evaluate(() => window.s14.frame(window.s14.time + 500).heat[0]), 500);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MainFrame_setTouchReleaseTime 0x4e120 also consumes raw XY through
// checkTouchPoint, then KeyReleased 0x4e12c clears the synthesized key.
test('S13-V01: a delivered UP consumes outside XY before the next DOWN', async () => {
  const game = await browser.game(1);
  try {
    const { page } = game;
    await active(game);
    await down(page, 1, 20, 50); await up(page, 1);
    await down(page, 1, 90, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 0);
    assert.equal(await page.evaluate(() => window.s14.frame(window.s14.time + 500).heat[0]), 500);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// Approved ROP1-B20 (S06-07): queueNativeDryerPoint keeps pending X>=0.
// An inside DOWN still consumes immediately once that slot is free.
test('Approved ROP1-B20 (S06-07): X0 is not replaced and inside DOWNs consume immediately', async () => {
  const game = await browser.game(1);
  try {
    const { page } = game;
    await active(game);
    await down(page, 1, 0, 50); await down(page, 2, 90, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
    await up(page, 2); await up(page, 1);
    await down(page, 1, 90, 151); await down(page, 2, 150, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().selected), 1);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// MainFrame_setTouchPointTime 0x4e140..0x4e1dc (MiniGame_isInPic 0x52c20 -> 0)
// keeps outside-picture XY queued until Render or UP. In native APK,
// MainFrame_setTouchReleaseTime 0x4e0c8..0x4e12c called MiniGame_checkTouchPoint
// 0x53064..0x53094 (synthesizing KeyPressed(-5)) and immediately cleared it via
// MiniGame_KeyReleased 0x53f20..0x53f60. Approved ROP1-B45 (S14-05) preserves an
// unconsumed popup key across UP for one Render (MiniGame_KeyProc 0x54084) while
// Approved ROP1-B42 (S13-R5-03) stamps no grace when no hold was active; a held
// outside DOWN still waits for Render to acknowledge the popup.
test('Approved ROP1-B45 (S14-05): an outside popup tap UP preserves ACK for Render while a held DOWN also waits for Render', async () => {
  const tapGame = await browser.game(1);
  try {
    const { page } = tapGame;
    await down(page, 1, 20, 50); await up(page, 1);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    const acked = await page.evaluate(() => window.s14.frame());
    assert.equal(acked.popup, -1);
    assert.equal(acked.holding, null);
    assert.deepEqual(acked.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
    const next = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
    assert.equal(next.popup, -1);
    assert.equal(next.holding, null);
    assert.deepEqual(next.heat, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(next.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(tapGame.errors, []);
  } finally { await tapGame.close(); }

  const holdGame = await browser.game(1);
  try {
    const { page } = holdGame;
    await down(page, 1, 20, 50);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
    const holdAcked = await page.evaluate(() => window.s14.frame());
    assert.equal(holdAcked.popup, -1);
    assert.equal(holdAcked.holding, null);
    await up(page, 1);
    const afterUp = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(afterUp.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(afterUp.releasedAt, [null, null, null, null, null, null]);
    assert.deepEqual(holdGame.errors, []);
  } finally { await holdGame.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-loading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-loading", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// LoadFrame_Process 0x4d7ec calls MiniGame_LoadRes synchronously. ID0's
// loads at 0x562f8/0x5633c and ID1's at 0x563e0/0x56434 precede Initialize
// 0x56270 and Finalize's callback installation at 0x4d69c.
for (const id of [0, 1]) {
  test(`S13-14: ID${id} discards cold-load keys and touches until the complete initial picture`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.keyboard.down('Enter');
      await page.mouse.move(90, 151); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      game.release(); await page.waitForLoadState('networkidle');
      assert.equal(await page.evaluate(() => window.s14.handle.controller.ready), true);
      assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0));
      assert.ok(await page.evaluate(() => window.s14.popupGlyphs > 0));
      await page.mouse.up(); await page.keyboard.up('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'loading presses cannot leak into the ready frame');
      await page.keyboard.down('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      await page.keyboard.up('Enter');
      await page.mouse.move(90, 151); await page.mouse.down();
      const snapshot = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
      if (id === 0) assert.equal(snapshot.counters[0], 1);
      else assert.equal(snapshot.heat[0], 500);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });

  for (const record of [id === 0 ? 'i/_IMG_M_0_01' : 'i/_IMG_M_1_06', 'p/_IMG_G_UI', 'p/RMGC']) {
    test(`S13-14: ID${id} waits for required ${record}`, async () => {
      const game = await browser.game(id, { holdRecord: record });
      try {
        await game.page.keyboard.down('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
        assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
        game.release(); await game.page.waitForLoadState('networkidle');
        await game.page.keyboard.up('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
        await game.page.keyboard.down('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), -1);
        await game.page.keyboard.up('Enter');
        assert.deepEqual(game.errors, []);
      } finally { await game.close(); }
    });
  }

  test(`S13-14: ID${id} waits for the timer strip and cannot restart after destruction`, async () => {
    const game = await browser.game(id, { holdTimer: true });
    try {
      await game.page.keyboard.down('Enter');
      assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
      await game.page.evaluate(() => window.s14.handle.destroy());
      await game.page.evaluate(() => window.s14.releaseTimer());
      assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
      assert.deepEqual(await game.page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-r25-v01-dryer-ghost-strip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-r25-v01-dryer-ghost-strip", async () => {
/**
 * Round 25 S13-V01: in pack-1 native Dry (ID1, nativeDryerInput) a DOWN on
 * the invisible top-band .mg-ghost strip reserves the native pending point
 * exactly like any other outside-picture first touch, so a second
 * same-frame cell DOWN is rejected.
 *
 * Native rule (re-derived from the APK):
 * - MainFrame_setTouchPointTime 0x4e140: 0x4e158..0x4e164 returns while
 *   _tPointX > 0 (positive X reserved), before storing a later DOWN at
 *   0x4e168..0x4e180. So the first DOWN of a frame owns the slot wherever
 *   it lands.
 * - MiniGame_checkTouchRegion 0x52c20 returns false for (60,7) (top band,
 *   outside the 120x146 picture at base (60,127)), leaving that point
 *   pending. MiniGame_Render 0x54d88 checks the pending touch at
 *   0x54d90..0x54da0 and calls MiniGame_checkTouchPoint 0x5303c; the
 *   outside-picture branch 0x533f0..0x5343c clears it through
 *   MainFrame_initTouchPoint 0x4df48 at 0x53094 without KeyPressed.
 *   The rejected second DOWN (90,151) is never replayed.
 * - DEX GameSurface.onTouchEvent admits both DOWN and POINTER_DOWN with
 *   no coordinate exclusion (two-contact cap only).
 */

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const touch = (cdp, type, points) => cdp.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: points.map(([id, x, y]) => ({ id, x, y, radiusX: 1, radiusY: 1, force: 1 })),
});

async function withDryer(fn) {
  // sharedGesture reproduces the real host: src/packs/rop1/adapters/session.js bindPackHostInput
  // shares one pack-1 gate between the document boundary and the view.
  const game = await browser.game(1, { sharedGesture: true });
  const { page } = game;
  const cdp = await page.context().newCDPSession(page);
  try {
    assert.equal(await page.evaluate(() => window.s14.handle.firstPaint), 'painted');
    await page.keyboard.down('Enter');
    await page.evaluate(() => { window.s14.frame(); });
    await page.keyboard.up('Enter');
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.equal(snap.popup, -1, 'Dry is in active play before the finger sequence');
    return await fn({ page, cdp });
  } finally {
    await game.close();
  }
}

async function advanceMs(page, ms) {
  await page.evaluate(({ ms }) => { window.s14.time += ms; window.s14.frame(); }, { ms });
}

test('S13-V01 Dry: same-frame ghost-strip DOWN then cell DOWN leaves no heat', async () => {
  await withDryer(async ({ page, cdp }) => {
    // First finger on the ghost strip (60,7), outside the picture; the
    // native slot must reserve (60,7) and reject the second finger's cell
    // DOWN (90,151) before the next Render.
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    const pending = await page.evaluate(() => window.s14.handle.controller._pendingNativeDryerPoint);
    assert.deepEqual(pending === null ? null : { x: pending.x, y: pending.y }, { x: 60, y: 7 },
      'ghost-strip DOWN must reserve the native pending point');
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const mid = await page.evaluate(() => {
      const snap = window.s14.snapshot();
      return { holding: snap.holding, pending: window.s14.handle.controller._pendingNativeDryerPoint };
    });
    assert.equal(mid.holding, null, 'the same-frame cell DOWN behind the ghost point must not start a hold');
    assert.deepEqual(
      mid.pending === null ? null : { x: mid.pending.x, y: mid.pending.y },
      { x: 60, y: 7 },
      'the ghost point stays in the slot');
    // Hold both fingers through 1500 ms of Renders: still no heat.
    for (let i = 0; i < 30; i += 1) {
      await page.evaluate(() => { window.s14.time += 50; window.s14.frame(); });
    }
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.heat, [0, 0, 0, 0, 0, 0],
      `both fingers held must not heat any cell, saw ${JSON.stringify(snap.heat)}`);
    assert.equal(snap.holding, null);
    await touch(cdp, 'touchEnd', []);
  });
});

test('S13-V01 Dry: ghost DOWN consumed by one Render, later cell DOWN heats', async () => {
  await withDryer(async ({ page, cdp }) => {
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    await page.evaluate(() => { window.s14.frame(); });
    const cleared = await page.evaluate(() => window.s14.handle.controller._pendingNativeDryerPoint);
    assert.equal(cleared, null, 'the outside-picture Render must clear the ghost point');
    // Second finger taps the cell in the next frame while finger 1 rests.
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.holding, { index: 0, startMs: 0 },
      'a cell DOWN in a later frame must heat as now');
    await advanceMs(page, 1500);
    const heated = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(heated.heat, [1500, 0, 0, 0, 0, 0],
      `the later cell hold must heat to 1500, saw ${JSON.stringify(heated.heat)}`);
    await touch(cdp, 'touchEnd', []);
  });
});

test('S13-V01 Dry control: ordinary outside-picture DOWN blocks same-frame cell', async () => {
  await withDryer(async ({ page, cdp }) => {
    // (60,80) on the frame itself is outside the picture and already
    // reserved the slot before this fix; it must stay unchanged.
    await touch(cdp, 'touchStart', [[1, 60, 80]]);
    await page.waitForTimeout(30);
    await touch(cdp, 'touchStart', [[1, 60, 80], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const mid = await page.evaluate(() => window.s14.snapshot());
    assert.equal(mid.holding, null, 'the same-frame cell DOWN must still be rejected');
    await advanceMs(page, 1500);
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.heat, [0, 0, 0, 0, 0, 0]);
    await touch(cdp, 'touchEnd', []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-timer-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-timer-order", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// MiniGame_SetPop(-1) 0x53888..0x538b8 only changes popup state. After
// KeyProc, Process and family/popup drawing, MiniGame_Render resumes at
// 0x55070..0x55094, immediately before drawTimer(1), tail 0x55038. ID1's
// branch returns to that same tail through 0x55728..0x5572c.
// GameFrame_TimerPause 0x3d100..0x3d104 samples the resume clock here.
for (const id of [0, 1]) {
  test(`S13-V03: ID${id} resumes after the instruction-dismissal picture and before reading the timer`, async () => {
    const game = await browser.game(id);
    try {
      const { page } = game;
      await page.evaluate(async () => {
        const state = window.s14;
        // Execute the production host timer functions from the modular
        // options/save lane on a genuine Pack-1 host context. The room/UI
        // gates are idle; only their wall/monotonic clock provider is
        // deterministic.
        const { createRop1HostContextBase } = await import('/src/packs/rop1/adapters/state.js');
        const { installRop1OptionsSavesLane } = await import('/src/packs/rop1/adapters/options-saves.js');
        const c = createRop1HostContextBase({ Date: { now: () => state.time } });
        installRop1OptionsSavesLane(c);
        c.gameTouchClock = () => state.time;
        c.state.session.gamePackId = 1;
        c.state.session.paused = false;
        c.ports.gamePack = { id: 1 };
        c.ports.nativeMenu = { isOpen: () => false };
        c.ports.minimapController = { isOpen: () => false };
        c.state.timers.timerRun = { running: false, remainingMs: 60000, minutes: 1 };
        const clock = {
          resumeTimer: () => c.api.resumeTimer(),
          timerRemainingMs: forPaint => c.api.timerRemainingMs(forPaint),
        };
        state.timerSamples = [];
        state.onTimerPause = paused => { if (!paused) clock.resumeTimer(); };
        state.timerRemainingMs = () => {
          const remaining = clock.timerRemainingMs(true);
          state.timerSamples.push(remaining);
          return remaining;
        };
        state.events.length = 0; state.imageCost = 10;
      });
      await page.keyboard.down('Enter');
      assert.deepEqual(await page.evaluate(() => window.s14.events), [], 'keydown does not resume or paint');
      assert.equal(await page.evaluate(() => window.s14.frame(10000).popup), -1);
      const events = await page.evaluate(() => window.s14.events);
      const images = events.filter(event => event.kind === 'image');
      assert.ok(images.length > 0, 'the real shipped family picture drew');
      const resumes = events.filter(event => event.kind === 'pause' && !event.paused);
      assert.deepEqual(resumes, [{ kind: 'pause', paused: false, time: 10000 + images.length * 10 }]);
      const resumeIndex = events.findIndex(event => event.kind === 'pause');
      assert.ok(resumeIndex > events.findLastIndex(event => event.kind === 'image'));
      assert.equal(events[resumeIndex + 1].kind, 'timer');
      assert.equal(events[resumeIndex + 1].time, resumes[0].time);
      assert.ok((await page.evaluate(() => window.s14.timerSamples)).every(value => value === 60000),
        'the production host timer charges none of the instruction-dismissal drawing');
      await page.keyboard.up('Enter');
      await page.evaluate(() => {
        window.s14.events.length = 0; window.s14.timerSamples.length = 0;
        window.s14.imageCost = 0; window.s14.frame(window.s14.time + 25);
      });
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(event => event.kind === 'pause')), []);
      assert.ok((await page.evaluate(() => window.s14.timerSamples)).every(value => value === 59975),
        'later drawing reads the existing running deadline without resuming again');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-wall-native-focus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-wall-native-focus", async () => {
// S13-01: Pack-1 wall (minigame ID0) native keyboard play must not paint a
// browser focus rectangle over the recovered art.
//
// Native rule (libroomofprey1.arm32):
// - MiniGame_Render 0x54d88, ID0 body 0x5509c..0x55280: the frame is the
//   cached background child 2 (0x5512c), the six wall parts in ORDER_DRAW
//   (0x55164..0x551a4), optional debris (0x55730) and the hammer sprite
//   (0x55228). The hammer position is selected by the session's Break+1
//   byte (0x551c8..0x55204); MiniGame_KeyProc 0x542ac -> 0x54960..0x54978
//   changes only that byte on a right key. MiniGame_Initialize 0x55bfc
//   draws only the four RGB70 picture border rectangles (0x55c28, 0x55c58,
//   0x55c8c, 0x55cc0); there is no per-cell rectangle.
//
// Port rule: the wall grid still carries real focusable buttons for
// accessibility, and the non-native fallback keeps its :focus-visible ring
// (tests/minigames-wall.test.js pins that), but in the Pack-1 native-key
// presentation (data-native-key-render) the browser ring must not appear:
// the native selected-cell indicator is the hammer sprite.
//
// The native key route moves only the session selection, not DOM focus
// (controller _consumeNativeKey -> wallMove/dispatch 'select'), so a stale
// ring can otherwise stay on the previous cell after ArrowRight.


let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function acknowledgeInstructions(page) {
  await page.keyboard.down('Enter');
  await page.waitForTimeout(100);
  // Native keys are latched by KeyProc and consumed inside Process/Render.
  await page.evaluate(() => window.s14.frame());
  await page.keyboard.up('Enter');
  await page.waitForFunction(() => window.s14.snapshot().popup === -1);
  await page.waitForFunction(() => document.querySelector('.mg-wall-grid.mg-wall-art'));
}

const activeState = page => page.evaluate(() => {
  const el = document.activeElement;
  const cs = el ? getComputedStyle(el) : null;
  return {
    tag: el?.tagName ?? null,
    cls: el?.className ?? '',
    region: el?.getAttribute?.('data-region') ?? null,
    text: el?.textContent ?? '',
    focusVisible: el?.matches?.(':focus-visible') === true,
    outlineStyle: cs?.outlineStyle ?? null,
    outlineWidth: cs?.outlineWidth ?? null,
  };
});

test('S13-01: native wall keyboard focus draws no cell rectangle and leaves no stale ring', async () => {
  const game = await browser.game(0, { native: true });
  try {
    const { page, errors } = game;
    await page.waitForFunction(() => window.s14.snapshot().popup === 0);
    await acknowledgeInstructions(page);
    assert.equal((await page.evaluate(() => window.s14.snapshot())).selected, 0);

    // The native instruction acknowledgement lands DOM focus on region 0.
    // It is genuinely :focus-visible, but native mode must not paint the
    // 2px white browser ring over the wall art (MiniGame_Initialize only
    // draws the four RGB70 picture borders).
    const focused = await activeState(page);
    assert.equal(focused.tag, 'BUTTON');
    assert.equal(focused.region, '0');
    assert.equal(focused.focusVisible, true,
      'the cell keeps accessible keyboard focus');
    assert.equal(focused.outlineStyle, 'none',
      'native wall art must not gain a browser focus rectangle');

    // Right key: MiniGame_KeyProc 0x54960..0x54978 changes Break+1 only;
    // the port moves the session selection, not DOM focus. The old cell
    // stays focused (so an outline rule would leave a stale rectangle).
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(100);
    await page.evaluate(() => window.s14.frame());
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => window.s14.snapshot().selected === 1);

    const afterMove = await activeState(page);
    assert.equal(afterMove.region, '0', 'native key movement does not move DOM focus');
    assert.equal(afterMove.focusVisible, true);
    assert.equal(afterMove.outlineStyle, 'none',
      'no stale white rectangle over the previously selected cell');
    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

test('S13-01: non-native fallback keeps the visible keyboard focus ring', async () => {
  const game = await browser.game(0, { native: false });
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14.snapshot().popup === 0);
    await acknowledgeInstructions(page);
    // No native hammer indicator exists on the fallback path, so the
    // browser ring stays (the native-mode suppression is scoped by
    // data-native-key-render and must not leak into packs 2-6).
    const cell = await page.evaluate(() => {
      const el = document.querySelector('.mg-wall-grid > button');
      el.focus();
      const cs = getComputedStyle(el);
      return { focusVisible: el.matches(':focus-visible'), outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor };
    });
    assert.equal(cell.focusVisible, true);
    assert.equal(cell.outlineStyle, 'solid');
    assert.equal(cell.outlineWidth, '2px');
    assert.equal(cell.outlineColor, 'rgb(255, 255, 255)');
  } finally {
    await game.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-loading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-loading", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// MiniGame_SetPop(-1) 0x53888..0x538b8 does not resume the clock.
// Render paints the puzzle at 0x55284..0x55358, then resumes at 0x55090..
// 0x55094 immediately before GameFrame_drawTimer (tail branch 0x55038).
test('S14-12: puzzle resumes after its first active picture and before the timer readout', async () => {
  const game = await browser.game(2);
  try {
    const { page } = game;
    assert.equal(await page.evaluate(() => window.s14.handle.firstPaint), 'painted');
    await page.evaluate(() => { window.s14.events.length = 0; });
    await page.mouse.click(10, 120);
    const first = await page.evaluate(() => {
      const state = window.s14;
      const resumedEarly = state.events.some(event => event.kind === 'pause' && !event.paused);
      state.events.length = 0;
      state.imageCost = 1;
      const snapshot = state.frame(2000);
      return { resumedEarly, popup: snapshot.popup, events: state.events };
    });
    assert.equal(first.resumedEarly, false, 'input does not resume the timer before Render');
    assert.equal(first.popup, -1, 'the first active frame consumed the instruction acknowledgement');
    const { events } = first;
    const images = events.filter(e => e.kind === 'image');
    assert.equal(images.length, 9, 'base plus eight nonempty tile draws');
    assert.deepEqual(images.map(e => e.time), [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008]);
    assert.deepEqual(events.filter(e => e.kind === 'pause'), [{ kind: 'pause', paused: false, time: 2009 }]);
    const resumedAt = events.findIndex(e => e.kind === 'pause');
    assert.equal(events[resumedAt - 1].kind, 'image');
    assert.equal(events[resumedAt + 1].kind, 'timer');
    assert.equal(events[resumedAt + 1].time, 2009);
    await page.evaluate(() => { window.s14.events.length = 0; window.s14.frame(); });
    assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause')), []);
    await page.evaluate(() => { window.s14.events.length = 0; });
    await page.mouse.click(120, 246);
    await page.evaluate(() => window.s14.frame());
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 3);
    const failure = await page.evaluate(() => window.s14.events);
    assert.equal(failure[0].kind, 'pause');
    assert.equal(failure[0].paused, true, 'failure still pauses before the result picture');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// LoadFrame_Process 0x4d7ec runs MiniGame_LoadRes synchronously before
// Finalize 0x4d69c installs MiniGame_SetElementFunc. ID2 images load at
// 0x56444..0x56458 before Initialize 0x56270.
for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-13: ID${id} cold artwork blocks input and gameplay frames`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.mouse.click(10, 120);
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'early input is discarded');
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0, 'loader owns the frame');
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      game.release();
      await page.waitForLoadState('networkidle');
      assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0), 'complete family painted before accepting input');
      assert.ok(await page.evaluate(() => window.s14.popupGlyphs > 0), 'decoded popup painted before accepting input');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'loading input cannot leak into the ready frame');
      await page.mouse.move(10, 120); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MiniGame_LoadRes 0x56210..0x56238 selects only the current family:
// ID2 loads at 0x56444, IDs4/5/6 at 0x5623c, and ID3 at 0x56474.
// Only ID3's Render branch calls GMenuFrame_drawCancel (0x55720 ->
// 0x3acc0), so its c/RPT1 child9 cannot gate puzzle or lock readiness.
for (const id of [2, 4, 5, 6]) {
  test(`S14-13: ID${id} accepts input while unrelated slate cancel artwork is withheld`, async () => {
    const game = await browser.game(id, { holdRecord: 'c/RPT1' });
    try {
      const { page } = game;
      await page.waitForFunction(() => window.s14.pictureDraws > 0 && window.s14.popupGlyphs > 0);
      await page.waitForFunction(() => window.s14.handle.controller.ready, null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
      await page.mouse.move(10, 120); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 1);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

for (const [id, record] of [[2, 'mt/_IMG_M_20'], [2, 'p/_IMG_G_UI'], [2, 'p/RMGC'], [3, 'c/RPT1']]) {
  test(`S14-13: input waits for required ${record} artwork`, async () => {
    const game = await browser.game(id, { holdRecord: record });
    try {
      const { page } = game;
      await page.mouse.click(10, 120);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
      game.release();
      await page.waitForLoadState('networkidle');
      await page.mouse.click(10, 120);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S14-13: retiring a view while images load cannot restart its controller', async () => {
  const game = await browser.game(2, { holdImages: true });
  try {
    await game.page.evaluate(() => window.s14.handle.destroy());
    game.release();
    await game.page.waitForLoadState('networkidle');
    assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
    assert.equal(await game.page.evaluate(() => window.s14.pictureDraws), 0);
    assert.deepEqual(await game.page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: a press begun during loading cannot acknowledge on release after loading', async () => {
  for (const id of [2, 3, 4, 5, 6]) {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.mouse.move(50, 10); await page.mouse.down();
      game.release(); await page.waitForLoadState('networkidle');
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, `ID${id} discarded loading press`);
      await page.mouse.click(50, 10);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1, `ID${id} accepts a fresh press`);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  }
});

test('S14-13: the timer strip joins the readiness boundary', async () => {
  const game = await browser.game(2, { holdTimer: true });
  try {
    const { page } = game;
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
    assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
    await page.evaluate(() => window.s14.releaseTimer());
    await page.waitForFunction(() => window.s14.handle.controller.ready);
    assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0));
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: finishing resource loading preserves an external pause', async () => {
  const game = await browser.game(3, { holdImages: true });
  try {
    const { page } = game;
    await page.evaluate(() => window.s14.handle.controller.setActive(false));
    game.release(); await page.waitForLoadState('networkidle');
    assert.equal(await page.evaluate(() => window.s14.handle.controller.active), false);
    assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    await page.evaluate(() => window.s14.handle.controller.setActive(true));
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'first complete frame precedes input');
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-pointer", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// MiniGame_checkTouchPoint 0x53064..0x53088 requests OK for every popup
// coordinate before hit testing; MiniGame_Render 0x5503c consumes it.
for (const [id, y] of [[2, 10], [3, 10], [4, 10], [5, 10], [6, 10], [3, 38], [3, 66], [4, 38]]) {
  test(`S14-05: ID${id} popup accepts a real press over invisible controls at y${y}`, async () => {
    const game = await browser.game(id);
    try {
      const { page } = game;
      const target = await page.evaluate(y => document.elementFromPoint(50, y)?.tagName, y);
      assert.equal(target, 'BUTTON');
      await page.mouse.move(50, y);
      await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0, 'press queues until Render');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1, 'held press acknowledges at Render');
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1, 'release cannot confirm the active game');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

for (const success of [false, true]) {
  test(`S14-05: a real top-band press acknowledges ${success ? 'success' : 'failure'} once`, async () => {
    const game = await browser.game(4);
    try {
      const { page } = game;
      await page.evaluate(success => {
        window.s14.session.dispatch({ type: 'confirm' });
        if (success) [9, 3, 1].forEach((digit, index) => {
          for (let i = 0; i < digit; i++) window.s14.session.dispatch({ type: 'digit', index, dir: 'up' });
        });
        window.s14.handle.controller.confirm();
      }, success);
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), success ? 2 : 3);
      await page.mouse.move(50, 10);
      await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.snapshot().resultTaken), false);
      assert.equal(await page.evaluate(() => window.s14.frame().resultTaken), true);
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.handle.controller.finished), true);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MiniGame_checkTouchPoint 0x5364c..0x53754 centers the selected image
// using its actual width/height, then clamps. checkTouchRegion 0x52cbc..
// 0x52cf4 and selector calls 0x531d4/0x534c0 include endpoint pixels.
test('S14-06: slate picture presses reach the raw queue through the overlay', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120);
    await page.evaluate(() => window.s14.frame());
    assert.equal(await page.evaluate(() => document.elementFromPoint(120, 180).className), 'mg-hit');
    await page.mouse.move(120, 180);
    await page.mouse.down();
    assert.deepEqual(await page.evaluate(() => window.s14.snapshot().positions[0]), { x: 77, y: 122 });
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 });
    await page.mouse.move(80, 140);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 }, 'motion is not another press');
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 });
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('Approved ROP1-B131 (S14-02): slate selector and picture endpoint pixels survive DOM gaps', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    for (const [x, layer] of [[77, 1], [86, 2], [68, 0]]) {
      await page.mouse.move(x, 268); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), layer);
      await page.mouse.up();
    }
    await page.mouse.click(179, 272);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 77, y: 122 });
    await page.mouse.click(60, 127);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 0, y: 0 });
    await page.mouse.click(180, 273);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 0, y: 0 });
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// MainFrame_setTouchPointTime 0x4e158..0x4e180 latches DOWN. Render
// 0x5503c consumes it; MiniGame_checkTouchPoint 0x53598..0x535cc moves a
// tile and 0x534cc..0x534dc selects a layer without waiting for release.
for (const releaseFirst of [false, true]) {
  test(`S14-07: puzzle tile moves only at Render (${releaseFirst ? 'quick tap' : 'held press'})`, async () => {
    const game = await browser.game(2);
    try {
      const { page } = game;
      await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
      const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
      await page.mouse.move(118, 210); await page.mouse.down();
      if (releaseFirst) await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), initial);
      const moved = [6, 0, 5, 1, 4, 2, 3, 99, 7];
      assert.deepEqual(await page.evaluate(() => window.s14.frame().board), moved);
      if (!releaseFirst) await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), moved);
      assert.deepEqual(await page.evaluate(() => window.s14.frame().board), moved, 'release cannot undo the move');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S14-07: slate selector button changes layer while still held', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    await page.mouse.move(74, 265); await page.mouse.down();
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 0);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 1);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-07: puzzle confirmation is queued on press and cannot acknowledge its result on release', async () => {
  const game = await browser.game(2);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    await page.mouse.move(120, 246); await page.mouse.down();
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 3);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.s14.frame().resultTaken), false);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: decoded native controls retain semantic keyboard accessibility', async () => {
  for (const id of [2, 3, 4]) {
    const game = await browser.game(id);
    try {
      const { page } = game;
      const clickLabel = text => page.evaluate(text => {
        [...document.querySelectorAll('.mg-ghost')].find(button => button.textContent === text).click();
      }, text);
      await clickLabel('확인');
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1);
      if (id === 3) {
        await clickLabel('네모 2');
        assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 1);
        await clickLabel('←');
        assert.equal(await page.evaluate(() => window.s14.snapshot().positions[1].x), 68);
        await clickLabel('나가기');
        assert.equal(await page.evaluate(() => window.s14.handle.controller.finished), true);
      } else if (id === 4) {
        await clickLabel('선택 2');
        assert.equal(await page.evaluate(() => window.s14.snapshot().selectedDigit), 1);
      }
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r23-ghost-strip-frame-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r23-ghost-strip-frame-touch", async () => {
/**
 * Round 23 S14-01 (corrected scope): in pack-1 native puzzle/slate/lock a
 * touch on the invisible top-band .mg-ghost strip is an ordinary frame
 * touch point.
 *
 * Native rule (re-derived from the APK):
 * - MainFrame_setTouchPointTime 0x4e140: 0x4e158..0x4e164 stores the first
 *   delivered DOWN of a frame and returns immediately while _tPointX > 0,
 *   so a second same-frame DOWN is dropped whatever its position (there is
 *   no screen region that swallows a touch).
 * - MiniGame_checkTouchPoint 0x53040 consumes the stored point at Render.
 *   Popup -1, point outside the picture (MiniGame_checkTouchRegion 0x52c20
 *   -> 0x530c0 -> 0x533f0): for IDs 4..6 both exits write lock[6] = -1
 *   (0x53424..0x53434 MainFrame_checkPointCancel, 0x5343c..0x53448 ->
 *   0x53418), which stops MiniGame_Lock_ReleaseTouch 0x52b58 (dir == -1).
 *   ID2 (puzzle) and ID3 (slate) only clear the point
 *   (MainFrame_initTouchPoint 0x4df48 at 0x5308c).
 * - MainFrame_setTouchReleaseTime 0x4e0c8: 0x4e10c..0x4e118 stores the UP
 *   time for IDs 4/5, ending the hold (MiniGame_Render 0x54f84..0x54fa0).
 *
 * The port has no APK counterpart for the top-band strips, so a press on
 * them must feed the same per-frame raw-point queue as any frame point.
 */

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const touch = (cdp, type, points) => cdp.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: points.map(([id, x, y]) => ({ id, x, y, radiusX: 1, radiusY: 1, force: 1 })),
});

// The fixture advances Render manually. Observe the actual new contact before
// running that frame so event delivery does not depend on a wall-clock sleep.
async function touchDown(page, cdp, points) {
  const [, x, y] = points[points.length - 1];
  await page.evaluate(([x, y]) => {
    window.s14.touchDownObserved = false;
    function observe(event) {
      if (!event.isTrusted || event.pointerType !== 'touch' || event.clientX !== x || event.clientY !== y) return;
      window.s14.touchDownObserved = true;
      document.removeEventListener('pointerdown', observe, true);
    }
    document.addEventListener('pointerdown', observe, true);
  }, [x, y]);
  await touch(cdp, 'touchStart', points);
  await page.waitForFunction(() => window.s14.touchDownObserved, undefined, { timeout: 5000 });
}

/** Mount one active-play minigame and hand its page/CDP session to fn. */
async function withGame(id, fn) {
  // sharedGesture reproduces the real app: the document-level pack-1
  // boundary (pack-1 bindPackHostInput -> installHostGestureBoundary)
  // admits DOM-owner touches into the same gate the view receives.
  const game = await browser.game(id, { sharedGesture: true });
  const { page } = game;
  const cdp = await page.context().newCDPSession(page);
  try {
    // MiniGame_checkTouchPoint 0x53064..0x53088 acknowledges popup 0 at the
    // next Render; (10,10) is the top-band ghost '확인' area.
    await page.locator('.mg-root[aria-busy="false"]').waitFor({ timeout: 5000 });
    await page.mouse.click(10, 10);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), -1, 'the instruction popup closed');
    return await fn({ page, cdp });
  } finally {
    await game.close();
  }
}

/**
 * Hold the digit-1 up arrow (lock cell centre 107,171) and then rest a
 * second finger at (x,y) without lifting it. Returns the leading digit of
 * every Render after the second DOWN.
 */
async function lockHoldThenRest(page, cdp, x, y) {
  await touchDown(page, cdp, [[1, 107, 171]]);
  assert.deepEqual(await page.evaluate(() => window.s14.frame().digits), [1, 0, 0],
    'the held arrow steps once at its Render');
  await page.evaluate(() => { window.s14.time += 1001; });
  assert.deepEqual(await page.evaluate(() => window.s14.frame().digits), [2, 0, 0],
    'the hold repeats after 1000ms');
  // Second finger DOWN and stays down: touchStart carries both live points,
  // so only the new contact gets a pointerdown. 30 frames (1650 ms) cover
  // past the fresh 1000 ms delay, so a merely-delayed repeat would show.
  await touchDown(page, cdp, [[1, 107, 171], [2, x, y]]);
  const digits = [];
  for (let i = 0; i < 30; i += 1) {
    await page.evaluate(() => { window.s14.time += 55; });
    digits.push((await page.evaluate(() => window.s14.frame().digits))[0]);
  }
  await touch(cdp, 'touchEnd', []);
  return digits;
}

test('S14-01 lock: a DOWN-only second finger on the ghost strip stops the held arrow at the next Render', async () => {
  // S24-01 / ROP1-B326: B's DOWN acts on the repeat as in the APK: the DOWN
  // restarts the 1000 ms delay (set_LockFrm(-1), lock[4..5]=-1) and
  // checkTouchPoint writes lock[6]=-1 for an outside point (0x53434), so the
  // repeat stops. Only B's lift is ignored; the hold gate stays alive until A
  // lifts (or a whole-gesture cancel). The ghost strip and the picture edge
  // are both outside the lock zones, so both stop the repeat.
  const ghost = await withGame(4, ({ page, cdp }) => lockHoldThenRest(page, cdp, 60, 7));
  const pictureEdge = await withGame(4, ({ page, cdp }) => lockHoldThenRest(page, cdp, 20, 300));
  assert.deepEqual(ghost, pictureEdge,
    'the ghost strip must behave exactly like a frame point outside the picture');
  assert.ok(ghost.every(d => d === 2),
    `held digit must stay stopped after the ghost-strip DOWN (lock[6]=-1), saw ${ghost.join(',')}`);
});

test('S14-01 lock: a ghost-strip DOWN occupies the frame touch slot for a same-frame second DOWN', async () => {
  await withGame(4, async ({ page, cdp }) => {
    // No held arrow: finger 1 DOWN on the ghost strip (60,7), finger 2 DOWN
    // on the digit-2 cell (137,189) before the next Render.
    // MainFrame_setTouchPointTime 0x4e15c..0x4e164 drops the second point
    // while _tPointX > 0, so the ghost point stays in the slot and the
    // selection must stay 0. With the ghost strip swallowed by the button
    // guard the digit-2 cell is the first frame point and selects 2.
    await touchDown(page, cdp, [[1, 60, 7]]);
    await touchDown(page, cdp, [[1, 60, 7], [2, 137, 189]]);
    const snap = await page.evaluate(() => window.s14.frame());
    assert.equal(snap.selectedDigit, 0,
      'the same-frame digit-cell DOWN after a ghost-strip DOWN must be dropped');
    assert.deepEqual(snap.digits, [0, 0, 0], 'the ghost point itself steps no digit');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 puzzle: a same-frame tile DOWN behind the ghost strip frame point is dropped', async () => {
  await withGame(2, async ({ page, cdp }) => {
    const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), initial);
    await touchDown(page, cdp, [[1, 60, 7]]);
    // Tile 7 cell centre (120,212) in the same frame: dropped by the native
    // first-point rule (MainFrame_setTouchPointTime 0x4e15c).
    await touchDown(page, cdp, [[1, 60, 7], [2, 120, 212]]);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board), initial,
      'a same-frame tile DOWN behind the ghost point must not move the board');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 puzzle: after the ghost point is consumed, a second-finger tile DOWN is delivered', async () => {
  await withGame(2, async ({ page, cdp }) => {
    const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    // Finger 1 rests on the ghost strip; its DOWN is a frame point and the
    // Render below consumes it (MainFrame_initTouchPoint 0x4df48).
    await touchDown(page, cdp, [[1, 60, 7]]);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board), initial);
    // Finger 2 taps tile 7 in the next frame while finger 1 still rests:
    // the secondary DOWN is delivered (v6 host rule) and, with the frame
    // slot free, moves the tile like the APK.
    await touchDown(page, cdp, [[1, 60, 7], [2, 120, 212]]);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board),
      [6, 0, 5, 1, 4, 2, 3, 99, 7],
      'a tile DOWN in a later frame is an ordinary frame point');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 slate: a same-frame selector DOWN behind the ghost strip frame point is dropped', async () => {
  await withGame(3, async ({ page, cdp }) => {
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 0);
    // Ghost-strip row 3 DOWN at (60,66), then selector box 2 centre
    // (75,265) before the next Render.
    await touchDown(page, cdp, [[1, 60, 66]]);
    await touchDown(page, cdp, [[1, 60, 66], [2, 75, 265]]);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 0,
      'a same-frame selector DOWN behind the ghost point must not select');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 slate: after the ghost point is consumed, a second-finger selector DOWN is delivered', async () => {
  await withGame(3, async ({ page, cdp }) => {
    await touchDown(page, cdp, [[1, 60, 66]]);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 0);
    await touchDown(page, cdp, [[1, 60, 66], [2, 75, 265]]);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 1,
      'a selector DOWN in a later frame is an ordinary frame point');
    await touch(cdp, 'touchEnd', []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-02-quicksave-preempt-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-02-quicksave-preempt-host", async () => {
// Approved ROP1-B237 (S15-02): a quick save whose frame is pre-empted by the
// cursor's OK-animation event must leave no stale save popup behind.
//
// Native ground truth (libroomofprey1.arm32):
// - QuikSave_Render 0x5b934 calls QuitMenu_ProcessSave 0x5b948, then
//   GameFrame_Render 0x5b94c and tail-calls drawPopupMsg 0x51ab0 at 0x5b954
//   without reinstalling QuikSave callbacks.
// - GameFrame_Render 0x3dad4 -> drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98:
//   when the 4-frame examine confirmation completes, 0x30c08 branches to
//   Cursor_doingOkKey 0x309e4 -> EventMgr_OnEventMsgOkKey, which installs the
//   EventMgr owner through MainFrame_ElementAt 0x4da70.
// - The save notice record (_popMsg 0x8f5bc, width at +0x24 = 0x50) stays
//   armed because closePopupList 0x516b0 is reached only through
//   keyPressPopupMsg 0x5176c. In the APK the stale notice then draws over
//   ItemMenu_Render 0x4b164 / QuitMenu_Render 0x5bbfc / NewGameSub_Render
//   0x59bb8, and NewGameSub_keyPressDelete 0x596fc starts loader6 on the
//   first title key.
// - Approved ROP1-B237 keeps the port's correction: the retiring save owner
//   (quickSaveState) is dropped when the cursor event takes the frame, so the
//   bag, the Quit tab and the title confirmation behave exactly like a clean
//   run without a quick save.
//
// This drives the real shipped modular host in Chromium (public/index.html +
// src/packs/rop1/adapters/session.js and its lanes) with a deterministic RAF clock:
// real canvas click on the map-0 door hotspot, real '0' quick save during the
// examine confirmation, real renderGame pre-emption, then the real notebook,
// QuitMenu and title menu host paths. It compares every leg against the same
// path run without the quick save.

const root = resolve(__TESTS_DIR, '..');

// The pack-1 session host calls `__ROP1_ON_HOST_CONTEXT__(c)` after installing
// the real lane stack and before boot; this observes that genuine context
// instead of appending probe code to the former monolithic app module scope.
async function installS15Probe(page) {
  await page.addInitScript(({ flatViewSrc }) => {
    const createRop1FlatView = eval(`(${flatViewSrc})`);
    // peekSave/QUICK_SLOT are the checkpoint envelope helpers the host boot
    // lane keys with `state.assets.fingerprint`; resolve them lazily because
    // this init script runs synchronously at document start.
    let saves = null;
    import('/src/packs/rop1/application/saves.js')
      .then((module) => { saves = module; })
      .catch(() => { /* the host boot error surface reports a real failure */ });
    globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
      const view = createRop1FlatView(c);
      const api = c.api ?? {};
      // Pre-paint notebook-art gate: the legacy app module read its manifest
      // and sprite banks directly; publish the same availability decision on
      // the host seam room-paint consults while the notebook holds the frame.
      api.nativeMenuArtAvailable = () => {
        const manifest = c.state.assets.manifest;
        const sprites = c.state.assets.sprites;
        if (!manifest?.recordByName?.has || !sprites?.has) return false;
        for (const name of ['p/RMGM', 'p/RMNI', 'p/RMNT', 'p/RMI', 'p/RMGC', 'c/RPT1', 's/RMNO']) {
          if (!manifest.recordByName.has(name)) return false;
        }
        return sprites.has('s/RCNO');
      };
      const nativeMenu = () => api.nativeMenu?.() ?? null;
      const paintOwner = () => api.paintOwner?.() ?? null;
      const isBusy = () => Boolean(
        api.pack1FrameDelivery?.busy
        || api.frameLoop?.nativeTimer?.busy
        || paintOwner()?.busy?.()
        || view.titlePaintBusy
      );
      const quickEnvelope = () => {
        if (!saves) return null;
        try { return saves.peekSave(localStorage, saves.QUICK_SLOT, { fingerprint: view.fingerprint }); } catch { return null; }
      };
      const roomState = () => {
        if (!view.session) return null;
        const snap = view.session.snapshot();
        return {
          mapId: snap.mapId,
          wait: snap.wait,
          cursor: snap.cursor ? { x: snap.cursor.x, y: snap.cursor.y, type: snap.cursor.type } : null,
          confirmation: view.session.nativeCursorInput?.confirmation ?? null,
        };
      };
      globalThis.s15Probe = {
        state: () => ({
          screen: view.screen,
          request: view.request,
          busy: isBusy(),
          live: typeof api.pack1InputLive === 'function' ? api.pack1InputLive() : true,
          titleView: view.titleMenu?.state?.view ?? null,
          titleGateOpen: Boolean(view.titleMenu?.isTitleInputOpen?.()),
          titleMain: view.titleMenu?.state?.mainSelected ?? null,
          titleNew: view.titleMenu?.state?.newSelected ?? null,
          titleConfirm: view.titleMenu?.state?.confirm?.sel ?? null,
          titleConfirmMax: view.titleMenu?.state?.confirm?.maxSel ?? null,
          titleConfirmKind: view.titleMenu?.state?.confirm?.kind ?? null,
          pendingLoader: view.session?.pendingLoader ? { ...view.session.pendingLoader } : null,
          room: roomState(),
          menuOpen: Boolean(nativeMenu()?.isOpen?.()),
          menuTab: nativeMenu()?.snapshot?.()?.tab ?? null,
          menuLeaf: Boolean(nativeMenu()?.snapshot?.()?.leaf),
          notice: nativeMenu()?.snapshot?.()?.notice ?? null,
          noticeKind: nativeMenu()?.snapshot?.()?.noticeKind ?? null,
          secondaryKind: view.secondary?.kind ?? null,
          secondaryPhase: view.secondary?.phase ?? null,
          selectedRow: view.secondary?.leaf?.selectedIndex ?? null,
          renderPoint: view.secondary?.renderPoint ?? null,
          quickPhase: view.quickSaveState?.phase ?? null,
          quickOwns: typeof api.quickSaveOwnsInput === 'function' ? api.quickSaveOwnsInput() : null,
          pendingQuick: view.pendingNativeQuickSave !== null,
          pendingTitleReturn: view.pendingNativeTitleReturn !== null,
          halt: view.halt ? String(view.halt.message ?? view.halt) : null,
          saved: quickEnvelope()?.ok === true,
          savedPlaytime: quickEnvelope()?.envelope?.playtimeMs ?? null,
          playtime: typeof view.playtimeMs === 'number' ? view.playtimeMs : null,
          playtimePaused: typeof view.retainedNativePlaytimePaused === 'boolean' ? view.retainedNativePlaytimePaused : null,
          gasRunning: view.timerRun && typeof view.timerRun.running === 'boolean' ? view.timerRun.running : null,
          quickPlaytime: view.quickSaveState && typeof view.quickSaveState.playtimeMs === 'number' ? view.quickSaveState.playtimeMs : null,
          now: globalThis.s15Time,
        }),
        worldScreen: async (worldX, worldY) => {
          const { viewportGeometry } = await import('/src/platform/classic/viewport.js');
          const snap = view.session.snapshot();
          const map = view.session.mapsById?.get?.(snap.mapId) ?? null;
          const dims = view.imageDimensions[map?.imageId ?? 0];
          const geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
          return { x: worldX + geometry.originX, y: worldY + geometry.originY };
        },
        canvasRect: () => document.getElementById('game').getBoundingClientRect().toJSON(),
        async advanceIdle(deltaMs) {
          globalThis.s15Time += deltaMs;
          globalThis.s15Wall += deltaMs;
          const callbacks = globalThis.s15Rafs.splice(0);
          for (const fn of callbacks) fn(globalThis.s15Time);
          for (let guard = 0; guard < 5000 && isBusy(); guard += 1) {
            await new Promise(done => { globalThis.setTimeout(done, 0); });
          }
          return this.state();
        },
      };
    };
  }, { flatViewSrc: createRop1FlatView.toString() });
}

async function launchBrowser(t) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find((path) => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.addInitScript(() => {
    globalThis.s15Time = 100_000;
    globalThis.s15Wall = 1_791_000_100_000;
    globalThis.performance.now = () => globalThis.s15Time;
    globalThis.Date.now = () => globalThis.s15Wall;
    globalThis.s15Rafs = [];
    globalThis.requestAnimationFrame = (fn) => {
      globalThis.s15Rafs.push(fn);
      return globalThis.s15Rafs.length;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  await installS15Probe(page);

  await page.route('http://s15-02-host.test/**', async (route) => {
    const urlPath = new URL(route.request().url()).pathname;
    const file = urlPath === '/'
      ? resolve(root, 'public/index.html')
      : resolve(root, urlPath.startsWith('/src/') ? `.${urlPath}` : `public${urlPath}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    const body = readFileSync(file);
    const contentType = {
      '.js': 'text/javascript',
      '.html': 'text/html',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
    }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });

  await page.goto('http://s15-02-host.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => Boolean(globalThis.s15Probe) && globalThis.s15Probe.state().screen !== 'loading',
    undefined,
    { polling: 10 },
  );

  const read = () => page.evaluate(() => globalThis.s15Probe.state());
  const advance = async (deltaMs = 60) => {
    const state = await page.evaluate((ms) => globalThis.s15Probe.advanceIdle(ms), deltaMs);
    assert.equal(state.busy, false, `frame settled at ${state.now}`);
    return state;
  };
  const pumpUntil = async (predicate, label, { deltaMs = 60, maxSteps = 400 } = {}) => {
    let state = await read();
    for (let step = 0; step < maxSteps && !predicate(state); step += 1) state = await advance(deltaMs);
    assert.ok(predicate(state), `timed out waiting for ${label}: ${JSON.stringify(state)}`);
    return state;
  };
  const press = (key) => page.keyboard.press(key);
  const clickWorld = async (worldX, worldY) => {
    const point = await page.evaluate(([x, y]) => globalThis.s15Probe.worldScreen(x, y), [worldX, worldY]);
    const rect = await page.evaluate(() => globalThis.s15Probe.canvasRect());
    await page.mouse.click(
      rect.x + point.x * rect.width / 240,
      rect.y + point.y * rect.height / 400,
    );
  };
  return { page, errors, read, advance, pumpUntil, press, clickWorld };
}

const LEG_FIELDS = (state) => ({
  screen: state.screen,
  titleView: state.titleView,
  menuOpen: state.menuOpen,
  menuTab: state.menuTab,
  menuLeaf: state.menuLeaf,
  notice: state.notice,
  noticeKind: state.noticeKind,
  secondaryKind: state.secondaryKind,
  selectedRow: state.selectedRow,
  renderPoint: state.renderPoint,
  pendingLoader: state.pendingLoader,
  roomMap: state.room?.mapId ?? null,
  roomWait: state.room?.wait ?? null,
  quick: state.quickPhase,
});

async function startNewGameFromTitle(h) {
  let state = await h.read();
  assert.equal(state.screen, 'title', 'title screen before starting a new game');
  if (state.titleView === 'title') {
    await h.press('5');
    state = await h.pumpUntil((s) => s.titleView === 'main' && !s.busy, 'TitleFrame -> MenuFrame');
  }
  if (state.titleView === 'main') {
    await h.press('5');
    state = await h.pumpUntil((s) => s.titleView === 'new' && !s.busy, 'MenuFrame -> NewGame');
  }
  await h.press('5'); // NewGame rows -> NewGameSub confirmation
  state = await h.pumpUntil((s) => s.titleView === 'confirm' || s.screen === 'game', 'NewGameSub confirmation');
  if (state.titleView === 'confirm') {
    await h.press('5'); // YES
    state = await h.pumpUntil((s) => s.screen === 'game' && !s.busy, 'NewGameSub YES -> loader6');
  }
  await h.advance(60); // loader6 initializes map 105
  await h.pumpUntil((s) => s.room?.mapId === 105, 'opening map 105');
  await h.pumpUntil((s) => s.room?.mapId === 105 && s.room?.wait === 'dialogue', 'map 105 first dialogue');
  await h.advance(4000); // human reading time on the opening dialogue
  state = await h.read();
  for (let step = 0; step < 200 && !(state.room?.mapId === 0 && state.room?.wait === null); step += 1) {
    await h.press('Shift+Digit3'); // EventMgr_movieSkip 0x37a5c
    state = await h.advance(60);
  }
  assert.equal(state.room?.mapId, 0, 'shipped 105 -> 106 -> 0 opening reached map 0');
  assert.equal(state.room?.wait, null, 'map 0 idle GameFrame owner installed');
  return state;
}

async function dismissEventToIdle(h) {
  let state = await h.read();
  for (let step = 0; step < 300 && state.room?.wait !== null; step += 1) {
    await h.press('Enter');
    state = await h.advance(60);
  }
  assert.equal(state.room?.wait, null, 'door event retired back to the idle room');
  return state;
}

/** The reviewer's host path: notebook tab 0 (bag) -> tab 4 (Quit) -> row 3 ->
 *  title main -> NewGame/Load confirmation -> LEFT and CLR. */
async function walkMenuLegs(h) {
  const legs = {};
  let state;
  await h.press('Escape'); // CLR -> GMenuFrame_OnMsgGameMenu
  state = await h.pumpUntil((s) => s.menuOpen && !s.busy, 'notebook overview');
  legs.bag = LEG_FIELDS(state);
  await h.press('ArrowUp'); // wrap tab 0 -> tab 4
  state = await h.pumpUntil((s) => s.menuTab === 4 && !s.busy, 'Quit tab');
  legs.quitTab = LEG_FIELDS(state);
  await h.press('Enter');
  state = await h.pumpUntil((s) => s.secondaryKind === 'quit' && !s.busy, 'QuitMenu open');
  legs.quit = LEG_FIELDS(state);
  await h.press('ArrowUp'); // wrap row 0 -> row 3
  state = await h.pumpUntil((s) => s.selectedRow === 3 && !s.busy, 'QuitMenu row 3');
  legs.quitRow3 = LEG_FIELDS(state);
  await h.press('Enter'); // QuitMenu_Select(3) -> loader5 -> MenuFrame
  state = await h.pumpUntil((s) => s.screen === 'title' && s.titleView === 'main' && !s.busy, 'title main');
  legs.titleMain = LEG_FIELDS(state);
  await h.press('5');
  state = await h.pumpUntil((s) => s.titleView === 'new' && !s.busy, 'title NewGame/Load rows');
  legs.titleNew = LEG_FIELDS(state);
  await h.press('5');
  state = await h.pumpUntil((s) => s.titleView === 'confirm' && !s.busy, 'NewGameSub confirmation');
  legs.titleConfirm = LEG_FIELDS(state);
  await h.press('ArrowLeft');
  await h.advance(60);
  state = await h.advance(60);
  legs.afterLeft = LEG_FIELDS(state);
  await h.press('Escape');
  await h.advance(60);
  state = await h.advance(60);
  legs.afterClr = LEG_FIELDS(state);
  return legs;
}

test('Approved ROP1-B237 (S15-02) + ROP1-B255 (S08-Y04): a real map-0 hotspot save pre-empted by the cursor event leaves the bag, Quit tab and title confirmation as clean as a no-save run', async (t) => {
  // Approved ROP1-B255 (S08-Y04) re-approves this same owner retirement for
  // the post-write (저장완료) interruption: the stale _popMsg that the APK
  // leaves armed must not reappear in the bag, the Quit leaf or the title
  // NewGameSub screen, and RIGHT/title keys must act normally. This test
  // passes at the base commit as well (no behaviour change for B255).
  const h = await launchBrowser(t);
  assert.deepEqual(h.errors, []);

  await h.pumpUntil((s) => s.screen === 'title' && s.titleGateOpen && !s.busy, 'boot to TitleFrame');

  // --- Clean run: the same host path without any quick save. ---
  await startNewGameFromTitle(h);
  await h.clickWorld(80, 105); // shipped Map 0 door hotspot (event 2)
  await h.pumpUntil((s) => (s.room?.confirmation?.frame ?? 0) >= 2, 'examine confirmation frames');
  await h.pumpUntil((s) => s.room?.wait !== null, 'clean door event');
  const cleanEventStart = await h.read();
  assert.equal(cleanEventStart.playtimePaused, false, 'control: play time runs during the door event');
  assert.equal(cleanEventStart.gasRunning, false, 'control: Cursor_doingOkKey 0x30a44 leaves the gas timer paused');
  await h.advance(60);
  await h.advance(60);
  const cleanEventEnd = await h.read();
  const cleanEventDelta = cleanEventEnd.playtime - cleanEventStart.playtime;
  assert.ok(cleanEventDelta > 0, `control: the door event charges play time (${cleanEventDelta} ms)`);
  assert.equal(cleanEventEnd.gasRunning, false, 'control: the gas timer stays paused through the door event');
  await dismissEventToIdle(h);
  const clean = await walkMenuLegs(h);
  assert.deepEqual(h.errors, []);

  // --- Quick-save run: press '0' while the examine confirmation animates. ---
  await startNewGameFromTitle(h);
  await h.clickWorld(80, 105);
  let state = await h.pumpUntil((s) => s.room?.confirmation?.frame === 2, 'confirmation frame 2');
  assert.equal(state.room?.confirmation?.mode, 'examine');

  await h.press('0'); // GameFrame_KeyPressed queues native key 0
  state = await h.advance(60);
  assert.equal(state.quickPhase, QUICKSAVE_PHASE_SAVING_WRITE, 'QuikSave_Render step 3 -> 2 presents 저장중 and holds the completing confirmation');
  assert.equal(state.room?.confirmation?.frame, 3, 'the 4th examine frame lands in the first QuikSave_Render');
  const quickOpen = state; // owner.playtimeMs captured by processQuickSaveOpen

  state = await h.advance(60);
  // QuikSave_Render 0x5b94c -> GameFrame_Render -> Cursor_doingOkKey 0x309e4:
  // the door event takes the frame and Approved ROP1-B237 retires the save
  // owner instead of leaving the popup record armed.
  assert.equal(state.quickPhase, null, 'Approved ROP1-B237: the pre-empted save owner is retired');
  assert.equal(state.quickOwns, false, 'quicksave input ownership is released to the event owner');
  assert.notEqual(state.room?.wait, null, 'the door event replaced the idle room');
  assert.equal(state.notice, null, 'no stale save notice is armed on the notebook owner');
  assert.equal(state.saved, true, 'the checkpoint was really written before the event took the frame');

  // Approved ROP1-B261: GameFrame_KeyProcess 0x3da18 paused play time for the
  // quick save (PlaytimePause(1) 0x3d6d8); QuikSave_Render 0x5b934 completes
  // the cursor OK and EventMgr_OnMsgEvent 0x377f0 replaces the owner without
  // PlaytimePause(0); only the later room GameFrame_Process 0x3ddd8 resumes it.
  // The port corrects the pre-emption handoff: the event now charges play time
  // exactly like the same OK started from the room, while the quick-save dwell
  // is excluded and the already-written checkpoint keeps its play time.
  const preempt = state;
  assert.equal(preempt.playtimePaused, false,
    'the event handoff ends the quick-save play-time pause');
  assert.equal(preempt.playtime, quickOpen.quickPlaytime,
    'the time spent in the quick save stays excluded from play time');
  assert.equal(preempt.savedPlaytime, quickOpen.quickPlaytime,
    'the checkpoint keeps the play time it was written with');
  assert.equal(preempt.gasRunning, false,
    'the gas timer keeps the no-quick-save control state through the event');
  await h.advance(60);
  await h.advance(60);
  const afterEvent = await h.read();
  assert.notEqual(afterEvent.room?.wait, null, 'the door event is still running while play time is measured');
  const eventDelta = afterEvent.playtime - preempt.playtime;
  assert.ok(eventDelta > 0,
    `Approved ROP1-B261: the pre-empting event charges play time (${eventDelta} ms)`);
  assert.ok(Math.abs(eventDelta - cleanEventDelta) <= 30,
    `the event charges the same play time as the no-quick-save control (${eventDelta} vs ${cleanEventDelta} ms)`);
  assert.equal(afterEvent.gasRunning, false, 'the gas timer stays paused through the event after the quick save');

  await dismissEventToIdle(h);
  const quick = await walkMenuLegs(h);
  assert.deepEqual(h.errors, []);

  // Every leg of the bag / Quit-tab / title path is identical to the clean
  // run: the pre-empted save leaves no popup row, no Quit notice and no
  // title loader impulse behind.
  for (const leg of ['bag', 'quitTab', 'quit', 'quitRow3']) {
    assert.deepEqual(quick[leg], clean[leg], `${leg} matches the clean no-save run`);
  }
  assert.equal(quick.bag.menuOpen, true, 'the item bag opens after the pre-empted save');
  assert.equal(quick.bag.menuTab, 0, 'the bag is the notebook item tab');
  assert.equal(quick.bag.notice, null);
  assert.equal(quick.quit.secondaryKind, 'quit', 'the Quit tab opens normally');
  assert.equal(quick.quit.notice, null, 'the Quit tab carries no stale save notice');
  assert.equal(quick.quitRow3.selectedRow, 3);

  for (const leg of ['titleMain', 'titleNew', 'titleConfirm', 'afterLeft', 'afterClr']) {
    assert.equal(quick[leg].notice, null, `${leg}: no stale notice at the title`);
    assert.equal(quick[leg].pendingLoader, null, `${leg}: no loader was started`);
    assert.equal(quick[leg].screen, clean[leg].screen, `${leg}: screen matches the clean run`);
    assert.equal(quick[leg].titleView, clean[leg].titleView, `${leg}: title view matches the clean run`);
  }
  assert.equal(quick.titleConfirm.titleView, 'confirm', 'the NewGame/Load confirmation is reached');
  assert.equal(quick.afterLeft.titleView, 'confirm', 'LEFT never starts a load from the confirmation');
  assert.equal(quick.afterClr.titleView, 'new', 'CLR returns to the NewGame/Load rows');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
