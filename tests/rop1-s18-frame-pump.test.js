import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { titleReturnHost } from './helpers/approved-title-host.js';

function host(screen = 'title', pack = 1) {
  let clock = 1000, resolvePaint;
  const paints = [], steps = [];
  const paint = () => { paints.push(clock); return new Promise(resolve => { resolvePaint = resolve; }); };
  const session = { gamePack: { id: pack }, snapshot: () => ({ wait: null }) };
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'onAppVisible'], {
    GAME_PACK: { id: pack }, screen, request: 7, session, lastSnap: { wait: null },
    appHidden: false, paused: false, halt: null, mg: null, gameFrame: 0,
    lastTick: 1000, lastMenuTick: 1000, lastPlaytimeTick: 1000, lastQuickRetry: 0,
    gameTickMs: 55, playtimeMs: 0, retainedNativePlaytimePaused: false,
    TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50, titleFrame: 0, TITLE_FRAME_COUNT: 41,
    titleMenu: { state: { view: 'title' } }, titleMount: null, rankingOverlay: null,
    pendingRoomTimerResume: null, quickSaveState: null, menuTickCount: 0,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    processNativeTitleContinue: () => false, processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {}, drawTitle: paint, paintTitleMenuOverlay: paint,
    paintOwner: { busy: () => false }, minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => screen === 'menu' }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, renderGame: paint, revalidateMenuOwnership() {},
    tickTimer() {}, checkMiniRoomExpiry() {}, resumeTimerAfterAppShow() {},
    gameStep: () => { steps.push(clock); return paint(); }, reportError(error) { throw error; },
  });
  if (screen === 'menu') c.screen = 'game';
  return { c, paints, steps, frame(t) { clock = t; c.frameLoop(t); },
    time(t) { clock = t; }, async complete(t) { clock = t; resolvePaint('painted'); await settle(); } };
}

// _ZN18MIDASKernelManager9timerLoopEv 0x6913c..0x69224: STRICT now+10>deadline.
// Approved ROP1-B133 (S21-V01): period-50 title waits for deadline (no deadline-9 early admit), steady 20 fps.
test('S18-20/S21-06/B133: title timer waits for deadline (no deadline-9 early admit)', async () => {
  const h = host(); h.frame(1040); assert.deepEqual(h.paints, []);
  h.frame(1041); assert.deepEqual(h.paints, [], 'B133: deadline-9 waits');
  h.frame(1050); assert.deepEqual(h.paints, [1050]); await h.complete(1050);
});

// timerCB 0x5687c..0x568d0; MyTimer_setTimerAfterPaint 0x56778..0x567ec.
// Approved ROP1-B266 (S18-01): period-50 true-floor rearm (completed+30=1129) waits at 1120/1128 and admits at the pace boundary 1129 without look-ahead.
test('S18-01/B133: slow paint rearms after completion and waits for deadline', async () => {
  const h = host(); h.frame(1050); await h.complete(1099);
  h.frame(1119); assert.deepEqual(h.paints, [1050]);
  h.frame(1120); assert.deepEqual(h.paints, [1050]);
  h.frame(1128); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050, 1129]); await h.complete(1129);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1179);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1110 + 30ms floor = 1140.
// Approved ROP1-B266 (S18-01, round 25): the work-60 true floor arms pace 1140, so 1130/1131/1139 wait (no lattice yet) and the loader admits at the deadline (1140, rest 30 ms).
test('L6-R01/B133: pending title Render still fences a newly installed loader', async () => {
  const h = host(); h.frame(1050);
  h.c.screen = 'game'; h.c.request = 8;
  h.c.session.pendingLoader = { kind: 6, reason: 'new-game' };
  h.frame(1100); assert.deepEqual(h.steps, []);
  await h.complete(1110); h.frame(1131); assert.deepEqual(h.steps, []);
  h.frame(1140); assert.deepEqual(h.steps, [1140]); await h.complete(1140);
});

test('S18-01: Show during pending Render retains the same completion floor', async () => {
  const h = host(); h.frame(1050); h.time(1060); h.c.appHidden = true; h.c.onAppVisible();
  await h.complete(1110); assert.equal(h.c.frameLoop.nativeTimer.deadline, 1140);
  h.frame(1130); assert.deepEqual(h.paints, [1050]);
  h.frame(1131); assert.deepEqual(h.paints, [1050, 1131]); await h.complete(1131);
});

test('S21-10: a blocked notebook Render holds MainFrame at one Process', async () => {
  const h = host('menu');
  for (let t = 1050; t <= 1300; t += 50) h.frame(t);
  assert.equal(h.c.gameFrame, 1); assert.deepEqual(h.paints, [1050]);
  await h.complete(1300);
});

// TitleFrame_SetElementFunc 0x5dd44 installs callbacks/clip8 but no MyTimer
// rate; MenuFrame_SetElementFunc 0x51ee4 does the same. Only
// GMenuFrame_Initialize 0x3b208 -> MyTimer_setFrameRateMenu 0x56760 installs
// 50ms, so a title/menu reached from loader5 keeps the game's period.
// Approved ROP1-B133 (S21-V01): period-50 title entry waits for deadline 100050, not deadline-9.
test('ROP1-B67/B133: production title entry replaces the inherited game period with50ms', () => {
  const h = titleReturnHost(1, 166);
  h.c.backToTitle({ scheduledLoader: true });
  h.c.frameLoop.nativeTimer.deadline = null;
  h.poll(100040, 1); assert.deepEqual(h.paints, []);
  h.poll(100041, 1); assert.deepEqual(h.paints, [], 'B133: deadline-9 waits');
  h.poll(100050, 1); assert.deepEqual(h.paints, [1]);
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);
});

// MiniGame_SetElementFunc 0x53b9c installs Render without changing MyTimer.
// Approved ROP1-B111 (S18-02): non-20fps game periods run at their own rate on 60Hz instead of collapsing 55ms to 20fps.
test('S18-02/S21-11: mini steps inherit the single timer and selected period', () => {
  for (const [period, count] of [[55, 18], [166, 6]]) {
    const h = host('game'); h.c.gameTickMs = period; h.c.lastTick = 0;
    const s = new MiniGameSession({ id: 3 });
    const ctl = createMiniGameController(s, {
      nativeKeyRender: true, now: () => 1000, autoStart: true,
      scheduler: { requestFrame(fn) { h.c.frameLoop.miniFrame = fn; return fn; },
        cancelFrame(fn) { if (h.c.frameLoop.miniFrame === fn) h.c.frameLoop.miniFrame = null; } },
      onFrame() { h.c.gameFrame += 1; },
    });
    h.c.mg = { controller: ctl };
    // A callback has just completed at0; the next timer already exists.
    h.c.frameLoop.nativeTimer = { period, deadline: period, busy: false, epoch: 0 };
    for (let frame = 1; frame <= 60; frame += 1) h.frame(Math.round(frame * 1000 / 60));
    assert.equal(h.c.gameFrame, count, `period ${period}`); ctl.destroy();
  }
});

// MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer 0x56848..0x56864.
// Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): keep the selected period instead of forcing 50ms.
test('ROP1-B68 / ROP1-B79: Show reserves 30ms and retains the selected period after the first callback', async () => {
  const h = host('game'); h.c.gameTickMs = 166; h.c.appHidden = true; h.time(2000);
  h.c.onAppVisible(); h.frame(2020); assert.deepEqual(h.steps, []);
  h.frame(2021); assert.deepEqual(h.steps, [2021]); await h.complete(2021);
  // Approved ROP1-B76 (S19-09): Show still reserves 30ms (MyTimer_setTimer 0x56848) and then keeps gameTickMs.
  assert.equal(h.c.gameTickMs, 166); assert.equal(h.c.frameLoop.nativeTimer.period, 166);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2187);
});

// MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer 0x56864 forces 50ms in the APK.
// Approved ROP1-B79 keeps the installed owner period while retaining its first 30ms callback.
test('ROP1-B79: production Show preserves every installed game, mini and menu period', () => {
  for (const screen of ['game', 'menu', 'title']) for (const period of [45, 55, 71, 100, 166]) {
    const h = host(screen);
    h.c.gameTickMs = 166;
    h.c.frameLoop.nativeTimer = { period, deadline: 1100, busy: false, epoch: 0 };
    h.c.appHidden = true; h.time(2000); h.c.onAppVisible();
    assert.equal(h.c.frameLoop.nativeTimer.period, period, `${screen}/${period}`);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  }
});

test('shared host keeps pack2 title cadence unchanged', async () => {
  const h = host('title', 2); h.frame(1041); assert.deepEqual(h.paints, []);
  h.frame(1050); await h.complete(1099); h.frame(1100);
  assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});
