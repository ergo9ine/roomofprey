import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';

function fixture(wait = null) {
  let now = 1000;
  const fired = [];
  const c = hostContext(['pauseTimer', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'finishNativeRoomTimerPaint'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, mg: null, secondary: null,
    paused: false, halt: null, pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    timerRun: { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 },
    timerExpired: false, lastTick: 1000, gameTickMs: 55, Date: { now: () => now },
    gameTouchClock: () => now,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null, gate: { isCurrent: t => t === 1 },
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait, mapId: 17 }),
      fireTimerExpiry: () => fired.push('C11') },
    stopTimer() { c.timerRun = { running: false, minutes: 0, remainingMs: 0 }; },
    syncPlacedBank() {}, ensureTrack() {}, trackKeyFor() {}, syncChrome() {},
  });
  return { c, fired, time(value) { now = value; } };
}

// EventMgr_OnMsgEvent0x37810 installs Null Process, not GameFrame_Process.
test('S18-05/S10-05/S21-08: EventMgr cannot run the room gas resume', () => {
  const h = fixture('dialogue'), c = h.c;
  c.timerRun = { ...c.timerRun, running: false, remainingMs: 12345 };
  Object.assign(c, { pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingQuickSaveIsCurrent: () => false, screen: 'game',
    processNativeCursorInput() {}, serviceNativeMapBgm() {}, consumeNativeChoicePoint() {},
    isRoomIdle: snap => snap.wait === null,
    session: { ...c.session, nativeDialogueServiceCount: 0,
      tick() { throw new Error('stop after observing Process entry'); } },
    pauseWithBoundary() {},
  });
  const real = hostContext(['gameStep'], c);
  real.gameStep(1);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 12345);
});

// GameFrame_HideNotify0x3d768 pauses; Terminal Null Hide (0x3e5c8/0x3e608) does not.
// Approved ROP1-B108 (S21-01, round 9): EventMgr Hide (0x4e230) pauses a running gas timer and Show (0x4e228) resumes it when this Hide paused it.
for (const wait of ['dialogue', 'select', 'movie']) {
  test(`Approved ROP1-B108 (S21-01): hide pauses and show resumes a running EventMgr gas clock under ${wait}`, () => {
    const h = fixture(wait); h.c.pauseTimerForAppHide(); h.time(11000);
    assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRemainingMs(), 60000);
    h.c.resumeTimerAfterAppShow();
    assert.equal(h.c.timerRun.running, true); assert.equal(h.c.timerRemainingMs(), 60000);
    assert.equal(h.c.timerRun.endsAt, 71000);
  });
}
for (const wait of ['gameover', 'credits']) {
  test(`S18-06: hide preserves an inherited running clock under ${wait}`, () => {
    const h = fixture(wait); h.c.pauseTimerForAppHide(); h.time(11000);
    assert.equal(h.c.timerRun.running, true); assert.equal(h.c.timerRemainingMs(), 50000);
  });
}

// GameFrame_HideNotify 0x3d768 calls TimerPause(1) 0x3d0cc without touching _iKeyCode 0x8bdf0.
test('S21-V01: app hide preserves admitted room keys across its timer pause', () => {
  const h = fixture(), c = h.c;
  c.pendingNativeMenuOpen = { session: c.session, request: 1, timer: c.timerRun, tab: 1 };
  c.pendingNativeQuickSave = { session: c.session, token: 1, timer: c.timerRun, mapId: 17 };
  c.pauseTimerForAppHide();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
  assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
});

test('S21-27: every native mini has the same app gas policy', () => {
  for (let id = 0; id <= 6; id += 1) {
    const ctl = createMiniGameController(new MiniGameSession({ id }), {
      nativeKeyRender: id !== 1, nativeDryerInput: id === 1, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    });
    assert.equal(ctl.nativeAppTimer, true, `mini ${id}`); ctl.destroy();
  }
});

// GameFrame_drawTimer0x3d660/0x3d688 samples digits then expiry separately.
for (const [digits, expiry, fire] of [[1, 0, true], [-1, 1, false]]) {
  test(`S18-13: displayed ${digits}ms, second sample ${expiry}ms`, () => {
    const h = fixture(), c = h.c;
    const receipt = { session: c.session, request: 1, timer: c.timerRun,
      mapId: 17, remainingMs: digits, expiryRemainingMs: expiry, consumed: false };
    assert.equal(c.finishNativeRoomTimerPaint(receipt), fire);
    assert.equal(h.fired.length, fire ? 1 : 0);
  });
}

// The entered GameFrame_Render0x3daf0..0x3db0c finishes drawTimer even
// after Cursor_doingOkKey0x30a20 installs EventMgr and0x30a44 pauses gas.
test('S18-23: the entered room tail survives the cursor installing an event', () => {
  const h = fixture('dialogue'), c = h.c, identity = {};
  const old = { ...c.timerRun, nativeIdentity: identity };
  c.timerRun = { ...old, running: false, remainingMs: 0, expiredWhilePaused: true };
  const receipt = { session: c.session, request: 1, timer: old,
    mapId: 17, remainingMs: -1, expiryRemainingMs: -1, nativeFrameTail: true };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true);
  assert.deepEqual(h.fired, ['C11']);
});

test('S18-23: actual VM sets110 and disarms even when C11 finds an active script', () => {
  const s = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] } });
  s.game.timer = { minutes: 1, running: true }; s.wait = 'dialogue';
  // EventMgr_checkEvent0x392e4..f4 refuses an occupied _curScrToken;
  // drawTimer0x3d620..64c has already set110/TimerOff before that call.
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(getSwitchEvent(s.game, 110), 1);
  assert.deepEqual(s.game.timer, { minutes: 0, running: false });
  assert.equal(s.wait, 'dialogue');
});

// QuikSave_Render0x5b948..954: first saving pass, GameFrame_Render
// including its timer tail, then the notice. An expired tail installs
// EventMgr and therefore prevents QuikSave's second saving pass.
test('S18-16: quicksave cannot suppress expiry or retain a later write owner', () => {
  const h = fixture(), c = h.c;
  c.quickSaveState = { nativePack1: true }; c.quickSaveGen = 4;
  c.quickSaveOwnsInput = () => true;
  const receipt = { session: c.session, request: 1, timer: c.timerRun,
    mapId: 17, remainingMs: -1, expiryRemainingMs: -1, nativeFrameTail: true };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true);
  assert.equal(c.quickSaveState, null); assert.equal(c.quickSaveGen, 5);
  assert.deepEqual(h.fired, ['C11']);
});

test('S18-13: mini timer eligibility also uses the independent expiry sample', () => {
  const h = fixture(), c = h.c;
  c.session.snapshot = () => ({ wait: 'minigame', mapId: 17, pendingRequest: { type: 'minigame', id: 0 } });
  const owner = { sessionRef: c.session, token: 1, timer: c.timerRun, miniSession: {}, id: 0, mounted: true };
  c.mg = { id: 0, timerPaintOwner: owner, session: owner.miniSession, controller: { active: true } };
  const strip = { width: 107, height: 11 }; c.minigameTimerStrip = () => strip;
  const real = hostContext(['miniTimerPaintIsCurrent'], c);
  const receipt = { session: owner.miniSession, snapshot: { id: 0 }, strip,
    remainingMs: 1, expiryRemainingMs: 0, stripReady: true };
  assert.equal(real.miniTimerPaintIsCurrent(owner, receipt), true);
  receipt.remainingMs = -1; receipt.expiryRemainingMs = 1;
  assert.equal(real.miniTimerPaintIsCurrent(owner, receipt), false);
});
