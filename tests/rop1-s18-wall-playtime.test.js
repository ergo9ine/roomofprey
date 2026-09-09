import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import { appSource, hostContext, settle } from './helpers/s07-host.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

function fixture(wait = 'dialogue') {
  let wall = 1000, raf = 1000;
  const listeners = new Map();
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, session: {
      gamePack: { id: 1 }, snapshot: () => ({ wait, mapId: 17 }) },
    lastSnap: { wait, mapId: 17 }, lastTick: 0, gameTickMs: 55, gameFrame: 0,
    lastMenuTick: 0, lastQuickRetry: 0, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    timerRun: { minutes: 0, remainingMs: 0, running: false }, quickSaveState: null,
    appHidden: false, paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    isRoomIdle: snap => snap.wait === null, paintOwner: { busy: () => false },
    gate: { isCurrent: t => t === 1 }, pack1HostBoundary: { flush() {} },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false, requestAnimationFrame() {}, tickTimer() {},
    gameStep() {}, gameTouchClock: () => raf, Date: { now: () => wall },
    checkMiniRoomExpiry() {}, ensureGameOverOwner: () => null, ensureCreditsOwner: () => null,
    document: { hidden: false, addEventListener(type, fn) { listeners.set(type, fn); } },
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm() {} },
  });
  const point = appSource.indexOf('let bgmHiddenLive = false;');
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && n.start < point && n.end > point);
  vm.runInContext(appSource.slice(block.start, block.end), c);
  return { c, time(w, r) { wall = w; raf = r; },
    frame(w, r) { wall = w; raf = r; c.frameLoop(r); },
    hide() { c.document.hidden = true; listeners.get('visibilitychange')(); c.appHidden = true; },
    show() { c.document.hidden = false; listeners.get('visibilitychange')(); c.appHidden = false; } };
}

// GameFrame_PlaytimePause0x3d714..738 adds SIGNED currentTime-anchor.
// MIDASKernelManager::currentTime0x690c4 calls ftime, supplied by the
// ARM64 bridge0x1bc080 -> system_clock::now (GOT relocation0x3b1f48).
test('ROP1-B70: playtime follows monotonic elapsed across wall corrections', () => {
  const h = fixture();
  h.frame(1, 1100); assert.equal(h.c.playtimeMs, 100);
  h.frame(999999, 1200); assert.equal(h.c.playtimeMs, 200);
  h.frame(1, 1100); assert.equal(h.c.playtimeMs, 200);
});

test('ROP1-B83: production playtime ignores both directions of wall-clock correction', () => {
  const h = fixture(); let monotonic = 10000;
  h.c.performance = { now: () => monotonic };
  h.c.lastPlaytimeTick = monotonic;
  monotonic = 10100; h.frame(1000, 1100); assert.equal(h.c.playtimeMs, 100);
  monotonic = 10200; h.frame(9000000, 1200); assert.equal(h.c.playtimeMs, 200);
  monotonic = 10350; h.hide(); assert.equal(h.c.playtimeMs, 350);
  monotonic = 21000; h.time(1, 1300); h.show();
  monotonic = 21100; h.frame(2, 1400); assert.equal(h.c.playtimeMs, 450);
});

for (const wait of ['dialogue', 'select', 'movie']) test(`ROP1-B77 / ROP1-B80: ${wait} excludes hidden running playtime`, () => {
  const h = fixture(wait); h.frame(2000, 2000); h.hide();
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

for (let id = 0; id <= 6; id += 1) test(`ROP1-B77 / ROP1-B80: mini${id} excludes its hidden playtime segment`, () => {
  const h = fixture('minigame');
  h.c.mg = { id, controller: { nativeAppTimer: true, active: true, session: {},
    setActive(active) { this.active = active; } } };
  h.frame(2000, 2000); h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

test('ROP1-B65 / ROP1-B77 / ROP1-B80: minimap and Null terminal lifecycle exclude hidden playtime', () => {
  for (const wait of [null, 'gameover']) {
    const h = fixture(wait);
    if (wait === null) h.c.minimapController = { isOpen: () => true, isPainting: () => false, repaint() {} };
    else h.c.lastSnap.pendingRequest = { type: 'gameover', id: 0 };
    h.frame(2000, 2000); h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
    assert.equal(h.c.playtimeMs, 2000);
    assert.equal(h.c.retainedNativePlaytimeAnchor, 12000);
  }
});

// EventMgr_OnMsgEvent 0x37828 installs audio-only Hide/Show (0x4e230/0x4e228);
// GameFrame_HideNotify 0x3d774 alone pauses playtime in the APK. ROP1-B80 applies it to every owner.
test('ROP1-B80: installed event lifecycle banks the partial span once and retains a pre-existing pause', () => {
  const h = fixture('select');
  h.time(2500, 2500); h.hide(); h.hide();
  assert.equal(h.c.playtimeMs, 1500);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.frame(10000, 10000); assert.equal(h.c.playtimeMs, 1500);
  h.time(12000, 12000); h.show(); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2500);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
});

test('S21-03: an inherited paused EventMgr stays paused after real hide/show', () => {
  const h = fixture(); h.c.retainedNativePlaytimePaused = true;
  const checkpoint = { session: h.c.session, request: 1 }; h.c.pendingCheckpointPlaytimeResume = checkpoint;
  h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.pendingCheckpointPlaytimeResume, checkpoint);
  assert.equal(h.c.playtimeMs, 0);
});

// MainFrame_HideNotifySM 0x4e230 and the title/splash owners are sound-only.
// GameFrame_HideNotify 0x3d774 is the only PlaytimePause(1), and it runs
// after a game owner exists. A hide on splash, loading or title must not
// latch the playtime byte or move the anchor.
for (const name of ['splash', 'loading', 'title']) test(`ROP1-B80: ${name} Hide/Show leaves playtime unpaused`, () => {
  const h = fixture(null);
  h.c.screen = name;
  h.time(6000, 6000);
  const tick = h.c.lastPlaytimeTick;
  const paused = h.c.retainedNativePlaytimePaused;
  const played = h.c.playtimeMs;
  h.hide();
  h.show();
  assert.equal(h.c.retainedNativePlaytimePaused, paused);
  assert.equal(h.c.lastPlaytimeTick, tick);
  assert.equal(h.c.playtimeMs, played);
});

test('GameFrame hide banks its partial interval and Show excludes the hidden dwell', () => {
  const h = fixture(null); h.time(2000, 2000); h.hide();
  assert.equal(h.c.retainedNativePlaytimePaused, true); assert.equal(h.c.playtimeMs, 1000);
  h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

// MiniGame_Sla_Move0x52e40..eb4 compares the same wall-clock hold elapsed.
test('ROP1-B70: native mini default clock and holds ignore the wall-clock correction', () => {
  const originalNow = Date.now, descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let wall = 70000, mono = 10000;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => mono } });
  Date.now = () => wall;
  let ctl;
  try {
    const s = new MiniGameSession({ id: 3 }); s.dispatch({ type: 'confirm' });
    const moves = [], dispatch = s.dispatch.bind(s);
    s.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(s, { nativeKeyRender: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    wall = 1; mono = 11100; ctl.step(); assert.equal(moves[0].heldMs, 1100);
  } finally {
    ctl?.destroy(); Date.now = originalNow;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
});

test('ROP1-B83: native mini default clock and holds use monotonic elapsed', () => {
  const originalNow = Date.now, originalPerformanceNow = globalThis.performance.now;
  let wall = 10000, monotonic = 10000;
  Date.now = () => wall;
  globalThis.performance.now = () => monotonic;
  let ctl;
  try {
    const s = new MiniGameSession({ id: 3 }); s.dispatch({ type: 'confirm' });
    const moves = [], dispatch = s.dispatch.bind(s);
    s.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(s, { nativeKeyRender: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    wall = 1; monotonic = 11100; ctl.step(); assert.equal(moves[0].heldMs, 1100);
    wall = 9000000; monotonic = 11200; ctl.step(); assert.equal(moves[1].heldMs, 1200);
  } finally { ctl?.destroy(); Date.now = originalNow; globalThis.performance.now = originalPerformanceNow; }
});

test('ROP1-B70: backward native heat elapsed is clamped and never becomes a host exception', () => {
  const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, { nativeDryerInput: true, now: () => 9000, autoStart: false,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
  s.holding = { index: 0, startMs: 10000 };
  assert.doesNotThrow(() => s.updateHeat(9000)); assert.equal(s.heat[0], 0);
  s.holding = null; s.heat[0] = 500; s.releasedAt[0] = 10000; s.decayDelay[0] = 0;
  s.updateHeat(9000); assert.equal(s.heat[0], 500);
  ctl.destroy();
});

test('ROP1-B83: backward native heat elapsed cannot increase heat', () => {
  const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, { nativeDryerInput: true, now: () => 9000, autoStart: false,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
  s.holding = { index: 0, startMs: 10000 };
  assert.doesNotThrow(() => s.updateHeat(9000)); assert.equal(s.heat[0], 0);
  s.holding = null; s.heat[0] = 500; s.releasedAt[0] = 10000; s.decayDelay[0] = 0;
  s.updateHeat(9000); assert.equal(s.heat[0], 500);
  ctl.destroy();
});

// MIDASKernelManager::currentTime 0x690c4 calls ftime; GameFrame_PlaytimePause
// 0x3d728..0x3d738 and MiniGame_Process 0x53e44..0x53e64 subtract signed wall time.
test('ROP1-B83: real dryer controller ignores wall jumps and clamps a backwards injected span', () => {
  const originalNow = Date.now, originalPerformanceNow = globalThis.performance.now;
  let wall = 100000, monotonic = 10000, ctl;
  Date.now = () => wall; globalThis.performance.now = () => monotonic;
  try {
    const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
    ctl = createMiniGameController(s, { nativeDryerInput: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    monotonic = 10500; wall = 1; ctl.step();
    assert.equal(s.heat[0], 500);
    const elapsed = ctl.nowMs;
    monotonic = 10400; wall = 90000000; ctl.step();
    assert.equal(ctl.nowMs, elapsed);
    assert.equal(s.heat[0], 500);
  } finally { ctl?.destroy(); Date.now = originalNow; globalThis.performance.now = originalPerformanceNow; }
});
