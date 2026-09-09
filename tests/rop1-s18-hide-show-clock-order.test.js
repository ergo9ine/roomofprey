// S18-V01: Room app hide/show samples playtime before gas, and Show resumes
// playtime before gas with no extra pre-owner scheduling read.
// Native GameFrame_HideNotify 0x3d768: audio pause at 0x3d76c precedes
// PlaytimePause(1) at 0x3d774 then TimerPause(1) at 0x3d780.
// GameFrame_ShowNotify 0x3d748: audio resume at 0x3d750 precedes
// PlaytimePause(0) at 0x3d758 then TimerPause(0) at 0x3d764.
// MainFrame_ShowNotify 0x4e260 calls the owner before MyTimer_setTimer
// at 0x4e264. MC_knlSetTimer samples once at 0x62104 and stores now+30 at 0x62128.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { appSource, hostContext } from './helpers/s07-host.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

function lifecycleBlock1Source() {
  const marker = "document.addEventListener('visibilitychange'";
  const at = appSource.indexOf(marker);
  assert.ok(at > 0, 'first lifecycle marker present');
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'first lifecycle guard present');
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('first lifecycle block unbalanced');
}

function lifecycleBlock2Source() {
  const marker = "document.addEventListener('visibilitychange'";
  const firstAt = appSource.indexOf(marker);
  const at = appSource.indexOf(marker, firstAt + 1);
  assert.ok(at > 0, 'second lifecycle marker present');
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'second lifecycle guard present');
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('second lifecycle block unbalanced');
}

function fixture(overrides = {}) {
  let wall = 1000;
  const clockLog = [];
  const eventLog = [];
  const docListeners = {};
  const frameLoop = Object.assign(() => {}, {
    nativeTimer: { epoch: 0, deadline: null, period: 55, busy: false },
  });
  const pack1Delivery = overrides.pack1FrameDelivery !== undefined
    ? overrides.pack1FrameDelivery
    : createBusyFrame();
  const c = hostContext([
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'onAppHidden', 'onAppVisible',
  ], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1,
    session: { gamePack: { id: 1 },
      snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null,
    Date: {
      now: () => {
        clockLog.push(wall);
        eventLog.push({ type: 'clock', val: wall });
        return wall;
      },
    },
    // Approved ROP1-B66/B70 (S18-02, S18-08): the pack-1 playtime and frame
    // scheduling samples read gameTouchClock; keep it on the same test clock.
    gameTouchClock: () => {
      clockLog.push(wall);
      eventLog.push({ type: 'clock', val: wall });
      return wall;
    },
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000,
      bankedElapsedMs: 0 },
    timerExpired: false,
    lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    gameTickMs: 55, lastTick: 1000,
    appHidden: false,
    pack1FrameDelivery: pack1Delivery,
    frameLoop,
    document: {
      hidden: false,
      addEventListener(type, fn) {
        (docListeners[type] ??= []).push(fn);
      },
    },
    audioOwner: {
      snapshot: () => ({ ok: true, pending: false, nativeRoomKey: 'bgm:1' }),
      pauseBgm() {
        eventLog.push({ type: 'audioPause', val: wall });
        return 'paused';
      },
      deferBgmToRender() {
        eventLog.push({ type: 'audioResume', val: wall });
        return 'deferred';
      },
    },
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
    },
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:1',
    desiredTrackKey: () => 'bgm:1',
    gate: { isCurrent: token => token === 1 },
    window: { addEventListener() {} },
    shouldSkipVisibleBlurForFocusLoss: () => false,
    pack1HostBoundary: null,
    rankingOverlay: null,
    lastPanelSig: null,
    titleMenu: null,
    charSelOwnsPoint: () => false,
    terminalCredits: null,
    menuPaintIdentity: { seq: 0 },
    ...overrides,
  });
  return { c, setWall(v) { wall = v; }, clockLog, eventLog, docListeners, frameLoop, pack1Delivery };
}

// With successive Date.now calls T+1000 and T+1001, the native HideNotify
// banks playtime at sample1 (T+1000), then gas at sample2 (T+1001).
// The port must do the same: playtime samples before gas.
test('S18-V01: hide samples playtime before gas', () => {
  const { c, clockLog } = fixture();
  let callIdx = 0;
  const samples = [61000, 61001];
  c.Date = { now: () => { const v = samples[Math.min(callIdx++, samples.length - 1)]; clockLog.push(v); return v; } };
  c.gameTouchClock = c.Date.now;
  c.pauseTimerForAppHide();
  assert.equal(c.retainedNativePlaytimePaused, true);
  // playtimeMs should bank using the first clock read (61000)
  assert.equal(c.playtimeMs, 60000, 'playtime banks from tick 1000 to 61000');
  assert.equal(c.lastPlaytimeTick, 61000, 'playtime anchor is first sample');
  assert.equal(c.timerRun.running, false, 'gas is paused');
  // Gas used the later sample, so its remainder differs by 1ms from if
  // it had been sampled first.
  assert.equal(c.timerRun.remainingMs, 539999, 'gas banks with its own later sample');
});

// Show: native order is playtime resume, then gas resume, then scheduler.
test('S18-V01: show resumes playtime before gas', () => {
  const { c } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 5000;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  const samples = [70000, 70001, 70002];
  c.Date = { now: () => samples[Math.min(callIdx++, samples.length - 1)] };
  c.gameTouchClock = c.Date.now;
  c.resumeTimerAfterAppShow();
  // Playtime should resume first (using the first sample)
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 70000, 'playtime anchor is the first sample');
  // Gas should resume second (using the second sample)
  assert.equal(c.timerRun.running, true, 'gas is resumed');
  assert.equal(c.timerRun.endsAt, 70001 + 540000, 'gas deadline uses the second sample');
});

// The consolidated scheduling transaction takes exactly one sample after
// owner clocks, updating both legacy lastTick and nativeTimer.deadline to now+30.
test('S18-V01: consolidated frame scheduling transaction sets deadline T+7032', () => {
  const { c, frameLoop, clockLog } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  const samples = [70000, 70001, 70002];
  c.Date = {
    now: () => {
      const v = samples[Math.min(callIdx++, samples.length - 1)];
      clockLog.push(v);
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  c.resumeTimerAfterAppShow();
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'exactly 3 samples: playtime resume, gas resume, frame scheduling');
  assert.equal(frameLoop.nativeTimer.deadline, 70002 + 30,
    'nativeTimer.deadline is exactly now+30 (MC_knlSetTimer 0x62128)');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): Show retains owner-selected speed (gameTickMs = 55) instead of hardcoding 50ms (20fps).
  assert.equal(frameLoop.nativeTimer.period, c.gameTickMs, 'Show retains owner-selected period (ROP1-B19)');
  assert.equal(frameLoop.nativeTimer.period, 55, 'ROP1-B68 / ROP1-B76 / ROP1-B79 Show preserves the selected gameplay period');
  assert.equal(c.lastTick, 70002 + 30 - c.gameTickMs,
    'legacy lastTick consolidated from the exact same sample');
});

// Scheduler sample 0 must not trigger a 4th sample via timestamp truthiness;
// presence check must consume the zero-valued marker and retain deadline 30.
test('S18-V01: scheduler sample 0 consumes zero-valued marker without extra read', () => {
  const { c, frameLoop, clockLog, pack1Delivery } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  // All reads return 0; a redundant 4th read would return 1
  const samples = [0, 0, 0, 1];
  c.Date = {
    now: () => {
      const v = samples[Math.min(callIdx++, samples.length - 1)];
      clockLog.push(v);
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  c.resumeTimerAfterAppShow();
  assert.equal(frameLoop.nativeTimer.scheduledShowTick, 0, 'zero-valued marker set by resume');
  assert.equal(frameLoop.nativeTimer.epoch, 1, 'epoch incremented once');
  assert.equal(frameLoop.nativeTimer.deadline, 30, 'deadline set to 0+30');

  // Second listener runs onAppVisible
  c.appHidden = true;
  c.onAppVisible();

  assert.equal(frameLoop.nativeTimer.scheduledShowTick, 0, 'zero marker remains before retry');
  assert.equal(c.appHidden, true, 'appHidden remains true before retry');
  pack1Delivery.retry();

  assert.deepEqual(clockLog, [0, 0, 0], 'sample 0 does not trigger a 4th clock read');
  assert.equal(frameLoop.nativeTimer.epoch, 1, 'epoch not incremented again');
  assert.equal(frameLoop.nativeTimer.deadline, 30, 'deadline remains native 30, not 31');
  assert.equal(frameLoop.nativeTimer.scheduledShowTick, undefined, 'zero marker is consumed');
});

// GameFrame_ShowNotify 0x3d758 unpauses the room even when hide found the flag
// already set. A menu that paused playtime first is not the room owner, so
// hide/show must leave that pause in place.
test('Approved ROP1-B77 (S19-10): a menu pause stays paused across hide and show', () => {
  const { c } = fixture();
  c.nativeMenu = { isOpen: () => true };
  c.retainedNativePlaytimePaused = true;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 5000;
  c.pauseTimerForAppHide();
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, false);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 5000);
  assert.equal(c.retainedNativePlaytimeAnchor, 1000);
});

// A destroyed minigame used to return before the playtime un-pause and leave
// the hide's pause stuck. Playtime resumes first; the gas clock stays paused.
test('Approved ROP1-B77 (S19-10): a destroyed mini still resumes the playtime this hide paused', () => {
  const { c, setWall } = fixture();
  c.session.snapshot = () => ({ wait: 'minigame', mapId: 17 });
  c.lastSnap = { wait: 'minigame', mapId: 17 };
  c.mg = { controller: { nativeAppTimer: true, destroyed: false, finished: false, session: {} } };
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 0;
  setWall(3000);
  c.pauseTimerForAppHide();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, true);
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  c.mg.controller.destroyed = true;
  setWall(8000);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.lastPlaytimeTick, 8000);
  // Approved ROP1-B121 (S21-V02, round 10): active-phase minigame Hide paused the armed gas timer, and a destroyed mini on Show returns before resuming gas.
  assert.equal(c.timerRun.running, false, 'Approved ROP1-B121 (S21-V02): destroyed mini leaves its hide-paused gas clock paused');
});

// Session or request mismatch returns before PlaytimePause(0). A hide that
// paused a non-room owner must stay paused when Show belongs to another session.
test('Approved ROP1-B77 (S19-10): another session does not resume playtime this hide paused', () => {
  const { c, setWall } = fixture();
  c.session.snapshot = () => ({ wait: 'dialogue', mapId: 17 });
  c.lastSnap = { wait: 'dialogue', mapId: 17 };
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 0;
  setWall(3000);
  c.pauseTimerForAppHide();
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, true);
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  assert.equal(c.playtimeMs, 2000);
  c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: 'dialogue', mapId: 17 }) };
  setWall(8000);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.retainedNativePlaytimeAnchor, 1000);
  assert.equal(c.playtimeMs, 2000);
});

// Running both installed visibilitychange listeners in source registration
// order results in exactly 3 clock samples and nativeTimer.deadline = T+7032.
// Audio pause/resume precedes clock effects in the installed path.
test('S18-V01: both installed visibilitychange listeners consolidate scheduling and strictly order audio before clocks', () => {
  const { c, frameLoop, clockLog, eventLog, docListeners, pack1Delivery } = fixture();
  // Install listener 1 from app.js source
  vm.runInContext(lifecycleBlock1Source(), c);
  // Install listener 2 from app.js source
  vm.runInContext(lifecycleBlock2Source(), c);

  const listeners = docListeners.visibilitychange;
  assert.equal(listeners?.length, 2, 'both listeners installed from app.js source');

  // Hide
  c.document.hidden = true;
  let callIdx = 0;
  const hideSamples = [61000, 61001];
  c.Date = {
    now: () => {
      const v = hideSamples[Math.min(callIdx++, hideSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  for (const fn of listeners) fn();

  // Audio pause must strictly precede clock reads (GameFrame_HideNotify 0x3d76c precedes 0x3d774/0x3d780)
  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const firstHideClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(pauseIdx >= 0, 'audioPause was logged');
  assert.ok(firstHideClockIdx >= 0, 'clock was sampled');
  assert.ok(pauseIdx < firstHideClockIdx, 'audio pause must strictly precede clock reads on hide');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);

  // Show
  c.document.hidden = false;
  clockLog.length = 0;
  eventLog.length = 0;
  callIdx = 0;
  const showSamples = [70000, 70001, 70002, 70003]; // 70003 must NOT be sampled!
  c.Date = {
    now: () => {
      const v = showSamples[Math.min(callIdx++, showSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  for (const fn of listeners) fn();

  // Show remains pending before the next draw
  assert.equal(eventLog.length, 0, 'Show remains pending before next draw');
  assert.equal(c.retainedNativePlaytimePaused, true);
  pack1Delivery.retry();

  // Audio resume must strictly precede clock reads (GameFrame_ShowNotify 0x3d750 precedes 0x3d758/0x3d764)
  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  const firstShowClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(resumeIdx >= 0, 'audioResume was logged');
  assert.ok(firstShowClockIdx >= 0, 'clock was sampled');
  assert.ok(resumeIdx < firstShowClockIdx, 'audio resume must strictly precede clock reads on show');
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 70000, 'playtime anchor is sample 1');
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 70001 + c.timerRun.remainingMs, 'gas deadline uses sample 2');

  // Frame scheduling consolidated into sample 3: T+7002 + 30 = T+7032
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'both listeners taken together yield exactly 3 samples, never 4');
  assert.equal(frameLoop.nativeTimer.deadline, 70032,
    'frameLoop.nativeTimer.deadline is T+7032, not T+7033');
});

// Busy frame FIFO queues lifecycle notifications and delivers them upon finish(),
// preserving the strict audio-before-clock order and 3-sample consolidated schedule.
test('S18-V01: busy frame FIFO delays lifecycle delivery and preserves strict audio-before-clock order', () => {
  const { c, frameLoop, clockLog, eventLog, docListeners, pack1Delivery } = fixture();
  vm.runInContext(lifecycleBlock1Source(), c);
  vm.runInContext(lifecycleBlock2Source(), c);

  const listeners = docListeners.visibilitychange;
  assert.equal(listeners?.length, 2, 'both listeners installed');

  // Begin a busy frame: FIFO should hold all notifications until finish()
  const busyToken = pack1Delivery.begin();
  assert.equal(pack1Delivery.busy, true, 'frame is busy');

  // Hide while busy
  c.document.hidden = true;
  let callIdx = 0;
  const hideSamples = [61000, 61001];
  c.Date = {
    now: () => {
      const v = hideSamples[Math.min(callIdx++, hideSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  for (const fn of listeners) fn();

  // GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c strictly before
  // PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780, so the busy-frame
  // Hide silences audio at the request (before clocks bank), and delivered
  // HideNotify never pauses a second time.
  assert.equal(eventLog.filter(e => e.type === 'audioPause').length, 1, 'audio silenced at Hide request');
  assert.equal(c.retainedNativePlaytimePaused, true, 'playtime banked at Hide request');
  assert.equal(c.timerRun.running, false, 'gas banked at Hide request');
  const earlyPauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const earlyClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(earlyPauseIdx >= 0 && earlyClockIdx >= 0 && earlyPauseIdx < earlyClockIdx,
    'audio pause precedes clock reads at the Hide request');

  // Finish busy frame: FIFO drains and executes hide
  pack1Delivery.finish(busyToken);
  assert.equal(pack1Delivery.busy, false, 'frame is no longer busy');

  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const firstHideClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(pauseIdx >= 0 && firstHideClockIdx >= 0 && pauseIdx < firstHideClockIdx,
    'SM_StopSound 0x3d76c strictly precedes PlaytimePause 0x3d774 / TimerPause 0x3d780');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);

  // Begin another busy frame and trigger show
  const busyToken2 = pack1Delivery.begin();
  c.document.hidden = false;
  clockLog.length = 0;
  eventLog.length = 0;
  callIdx = 0;
  const showSamples = [70000, 70001, 70002, 70003];
  c.Date = {
    now: () => {
      const v = showSamples[Math.min(callIdx++, showSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  for (const fn of listeners) fn();

  assert.equal(eventLog.length, 0, 'show callbacks delayed while frame is busy');

  // Finish frame: FIFO drains hide; show remains pending until retry
  pack1Delivery.finish(busyToken2);
  assert.equal(pack1Delivery.busy, false);
  assert.equal(eventLog.length, 0, 'show remains pending before retry');
  assert.equal(pack1Delivery.guestPaused, true, 'guest remains paused until retry');

  pack1Delivery.retry();

  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  const firstShowClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(resumeIdx >= 0 && firstShowClockIdx >= 0 && resumeIdx < firstShowClockIdx,
    'FIFO delivery strictly orders audio resume before clock resume');
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'FIFO delivery consolidated into exactly 3 clock samples');
  assert.equal(frameLoop.nativeTimer.deadline, 70032,
    'deadline is T+7032');
});

// S18-UNREL: non-Pack-1 shared branches preserve the original order:
// clock freeze precedes audio pause on hide, and clock resume precedes
// audio resume on show.
test('S18-UNREL: non-Pack-1 preserves clock-freeze before audio pause on hide', () => {
  let wall = 60000;
  const eventLog = [];
  const docListeners = {};
  const c = hostContext([
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  ], {
    GAME_PACK: { id: 2 }, screen: 'game', request: 1,
    session: { gamePack: { id: 2 }, snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: () => true,
    Date: { now: () => { eventLog.push({ type: 'clock', val: wall }); return wall; } },
    timerRun: { running: true, minutes: 10, endsAt: 600000, remainingMs: 540000, bankedElapsedMs: 60000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    gameTickMs: 55, lastTick: 1000, appHidden: false,
    document: { hidden: false, addEventListener: (t, fn) => (docListeners[t] ??= []).push(fn) },
    audioOwner: {
      snapshot: () => ({ ok: true, pending: false }),
      pauseBgm() {
        eventLog.push({ type: 'audioPause', val: wall });
        wall += 5; // audio pause takes 5ms
        return 'paused';
      },
      deferBgmToRender() {
        eventLog.push({ type: 'audioResume', val: wall });
        wall += 7;
        return 'deferred';
      },
    },
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7;
    },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:1',
    window: { addEventListener() {} },
  });

  vm.runInContext(lifecycleBlock1Source(), c);
  c.document.hidden = true;
  docListeners.visibilitychange[0]();

  const clockIdx = eventLog.findIndex(e => e.type === 'clock');
  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  assert.ok(clockIdx >= 0 && pauseIdx >= 0 && clockIdx < pauseIdx,
    'non-Pack-1 clock freeze precedes audio pause on hide');
  assert.equal(c.timerRun.remainingMs, 540000,
    'gas retained at T=60000 before 5ms audio operation, not eroded to 539995ms');
});

test('S18-UNREL: non-Pack-1 preserves clock-resume before audio resume on show', () => {
  let wall = 70000;
  const eventLog = [];
  const docListeners = {};
  const c = hostContext([
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  ], {
    GAME_PACK: { id: 2 }, screen: 'game', request: 1,
    session: { gamePack: { id: 2 }, snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: () => true,
    Date: { now: () => { eventLog.push({ type: 'clock', val: wall }); return wall; } },
    timerRun: { running: false, minutes: 10, endsAt: 0, remainingMs: 540000, bankedElapsedMs: 60000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    gameTickMs: 55, lastTick: 1000, appHidden: false,
    document: { hidden: false, addEventListener: (t, fn) => (docListeners[t] ??= []).push(fn) },
    audioOwner: {
      snapshot: () => ({ ok: true, pending: false }),
      pauseBgm() {
        eventLog.push({ type: 'audioPause', val: wall });
        wall += 5;
        return 'paused';
      },
      deferBgmToRender() {
        eventLog.push({ type: 'audioResume', val: wall });
        wall += 7; // audio resume takes 7ms
        return 'deferred';
      },
    },
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7;
    },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:1',
    window: { addEventListener() {} },
  });

  vm.runInContext(lifecycleBlock1Source(), c);
  // Hide first to set bgmHiddenLive
  c.document.hidden = true;
  docListeners.visibilitychange[0]();

  // Show
  eventLog.length = 0;
  wall = 70000;
  c.document.hidden = false;
  docListeners.visibilitychange[0]();

  const clockIdx = eventLog.findIndex(e => e.type === 'clock');
  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  assert.ok(clockIdx >= 0 && resumeIdx >= 0 && clockIdx < resumeIdx,
    'non-Pack-1 clock resume precedes audio resume on show');
  assert.equal(c.timerRun.endsAt, 70000 + 540000,
    'gas endsAt computed at T=70000 before 7ms audio operation, not delayed');
});
