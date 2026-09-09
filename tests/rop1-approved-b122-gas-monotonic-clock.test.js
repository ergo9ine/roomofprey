// Approved ROP1-B122 (S18-02): the APK anchors the gas countdown to
// _ZN18MIDASKernelManager11currentTimeEv 0x690b8 (ftime -> CLOCK_REALTIME) at
// GameFrame_TimerOn 0x3d15c and samples it again in GameFrame_drawTimer
// 0x3d660/0x3d688, so an automatic system-clock correction is charged as play.
// The approved port correction keeps the native banked remaining-ms format but
// samples a monotonic elapsed clock for start/resume/pause/draw and for the
// TimerOn/TimerPause strip-load interval (0x3d15c -> 0x3d110).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';

const WALL = 1_700_000_000_000;

function gasFixture() {
  let mono = 100000;
  let wall = WALL;
  let fired = 0;
  const c = hostContext(['startTimer', 'timerRemainingMs', 'pauseTimer', 'resumeTimer',
    'shouldResumeTimer', 'tickTimer', 'timerStatusText'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, paused: false, halt: null, mg: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null, mapId: 17 }),
      fireTimerExpiry: () => { fired += 1; } },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false, secondary: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    // Two independent clocks: the wall clock is what the APK's ftime sees.
    Date: { now: () => wall }, performance: { now: () => mono },
    gameTouchClock: () => mono,
  });
  return { c, fired: () => fired,
    mono(value) { mono = value; }, wall(value) { wall = value; }, wallBy(ms) { wall += ms; } };
}

test('ROP1-B122: a +600000 ms wall correction does not expire a 10-minute gas clock', () => {
  const h = gasFixture(), c = h.c;
  c.startTimer(10, 1);
  assert.equal(c.timerRun.endsAt, 100000 + 600000, 'TimerOn anchors on the monotonic clock');
  assert.equal(c.timerRun.remainingMs, 600000);

  h.mono(110000);
  h.wall(WALL + 600000); // automatic network-time correction, 10 real seconds played
  assert.equal(c.timerRemainingMs(), 590000, 'the APK would report -10000 after ftime jumps');
  assert.equal(c.timerRemainingMs(true), 590000, 'drawTimer samples the same remaining span');
  c.tickTimer(1);
  assert.equal(c.timerExpired, false, 'the paint expiry test must not fire on the corrected wall clock');
  assert.equal(h.fired(), 0);
  assert.match(c.timerStatusText(), /9:50$/, 'the HUD counts 9:50 left, not an expired strip');

  // TimerPause 0x3d10c banks 10 real seconds; TimerPause(0) re-anchors them on
  // the monotonic clock even after another wall correction.
  c.pauseTimer();
  assert.equal(c.timerRun.remainingMs, 590000);
  assert.equal(c.timerRun.bankedElapsedMs, 10000);
  h.mono(115000);
  h.wallBy(600000);
  c.resumeTimer();
  assert.equal(c.timerRun.endsAt, 115000 + 590000, 'resume ignores the corrected wall clock');
  h.mono(120000);
  assert.equal(c.timerRemainingMs(), 585000, 'only 5 real seconds elapsed after resume');
});

function loadFixture() {
  let mono = 100000;
  let wall = WALL;
  const restored = { session: { gamePack: { id: 1 } }, timerRemainingMs: 120000, playtimeMs: 60001 };
  const c = hostContext(['loadFromSlot'], {
    GAME_PACK: { id: 1 }, screen: 'title', session: {}, request: 1,
    Date: { now: () => wall }, performance: { now: () => mono }, gameTouchClock: () => mono,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    currentProfile: () => ({}),
    loadGame: () => { mono += 5; wall += 5; return restored; },
    nativeUseDataForSession: () => [],
    localStorage: {}, mapsJsonRaw: {}, spritesJsonRaw: {}, imageDimensions: {}, characterData: {}, fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0,
    retainedNativePlaytimePaused: false,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    pendingCheckpointPlaytimeResume: null,
    gate: { isCurrent: token => token === c.request }, notify() {}, gameStep() {},
    swapSession(next) { c.session = next; c.request++; },
    minigameTimerStrip() { mono += 7; wall += 600000; return {}; },
  });
  return c;
}

test('ROP1-B122: the timer-strip load interval uses the monotonic clock, not ftime', () => {
  const c = loadFixture();
  c.loadFromSlot('manual:0');
  assert.equal(c.timerRun.bankedElapsedMs, 7,
    'TimerOn 0x3d15c / TimerPause 0x3d110 bank only the 7 ms strip decode');
  assert.equal(c.timerRun.remainingMs, 120000 - 7,
    'the +600000 ms wall correction inside the decode is not charged to gas');
});
