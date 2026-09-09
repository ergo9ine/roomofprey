import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRateMenu 0x56760 loads 20 fps and branches to
//   MyTimer_setFrameRate 0x566e8, which stores 1000/20 = 50 at [timer+8].
// - MyTimer_setTimerAfterPaint 0x56778 samples completion at 0x56780,
//   computes delay = period - (completion - start) at 0x56794..0x567a8,
//   clamps delay < 30 to 30 at 0x567dc..0x567e8 and arms MC_knlSetTimer
//   (0x567d0; due = armNow + delay, 0x62104/0x62128).
// - MIDASKernelManager::timerLoop 0x690ec admits a due timer when
//   now + 10 > due (0x6913c adds 10; 0x69144/0x69214/0x69220 are strict).
//
// Approved ROP1-B133 keeps period-50 owners on an absolute 50 ms boundary
// grid on every display. A late grid callback can have boundary-corrected
// rawDelay < 30 while its own period - work is still >= 30 (the native floor
// is not what limits it): the next boundary, not completion + 30, is the
// re-arm target, it is not marked as a floor deadline (no timerLoop early
// window) and the grid is not restarted at an early start.
//
// S18-01 (round 24): at the base the clamped re-arm armed completion + 30,
// marked floorDeadline, was admitted up to 10 ms early and restarted the
// grid from that early start. 20 fps owners then ran at 20.6-22.2 fps on
// 72/75/144/165 Hz displays with 14-20 ms callbacks.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createPaceHost({ workMs }) {
  let clock = 0;
  const titleStamps = [];
  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = hostContext([
    'setGameFps',
    'commitNativeMenuOpen',
    'closeNativeMenu',
    'onAppHidden',
    'onAppVisible',
    'pauseTimerForAppHide',
    'resumeTimerAfterAppShow',
    'backToTitle',
    'frameLoop',
    'nextTickAnchor',
    'gameStep',
  ], {
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'title',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    splash: null,
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => false,
      open() { return true; },
      close() { return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    splashOwnerTick: () => 'painted',
    drawTitle: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    renderGame: () => Promise.resolve('painted'),
  });

  return {
    c,
    titleStamps,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

// Drive the real frameLoop on an ideal rAF lattice and collect every delivered
// title callback with the deadline that MyTimer_setTimerAfterPaint's port armed.
async function measureCadence({ hz, workMs, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs });
  const anchor = 1000;
  h.c.lastTick = anchor;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((anchor + 50) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 10000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.titleStamps.length;
      await h.poll(t);
      if (h.titleStamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        delivered.push({
          stamp: h.titleStamps.at(-1),
          deadline: timer.deadline,
          floor: timer.floorDeadline === timer.deadline,
          grid: timer.gridDeadline === timer.deadline,
        });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i].stamp - tail[i - 1].stamp);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  const floorRearms = tail.filter(frame => frame.floor).length;
  return { mean, intervals, floorRearms, tail };
}

function assertSteadyTwentyFps(result, label) {
  // 20 fps owners must stay at the approved 50 ms grid: the base ran 46.6-48.9
  // ms (20.6-22.2 fps) on these displays.
  assert.ok(result.mean >= 49.5 && result.mean <= 50.5,
    `${label}: mean frame time ${result.mean.toFixed(2)} ms must stay at the approved 50 ms`);
  assert.equal(result.floorRearms, 0,
    `${label}: a boundary-corrected clamp must keep the grid, not mark a floor deadline`);
  for (const frame of result.tail) {
    assert.ok(frame.grid,
      `${label}: every steady re-arm keeps the 50 ms grid boundary as its deadline`);
  }
}

test('S18-01: a steady period-50 boundary clamp keeps the next 50 ms grid deadline, not completion + 30', async () => {
  // Steady 75 Hz grid boundary 1050; the callback starts 13 ms late at 1063
  // with 16 ms of work. MyTimer_setTimerAfterPaint 0x56794..0x567a8 would
  // measure 50 - 16 = 34 from the callback start, but the approved ROP1-B133
  // grid measures from the boundary: rawDelay = 50 - (1079 - 1050) = 21.
  const h = createPaceHost({ workMs: 16 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = {
    period: 50,
    deadline: 1050,
    busy: false,
    epoch: 0,
    gridDeadline: 1050,
    gridEpoch: 0,
    pollEpoch: 0,
    polls: [1016, 1033],
    dts: [17, 17],
    pollMs: 17,
    lastAdmittedStart: 1000,
    lastAdmittedEpoch: 0,
  };
  await h.poll(1063);
  assert.deepEqual(h.titleStamps, [1063], 'the due grid callback starts at 1063');
  const timer = h.c.frameLoop.nativeTimer;
  // The next grid boundary is 1050 + 50 = 1100. Completion + 30 would be 1109.
  assert.equal(timer.deadline, 1100,
    'the boundary-corrected clamp keeps the next 50 ms grid boundary as the deadline');
  assert.equal(timer.floorDeadline, null,
    'the clamp is not a native work floor, so timerLoop 0x6913c must not early-admit it');
  assert.equal(timer.gridDeadline, 1100,
    'the grid must continue from the intended boundary, not restart from an early start');
  assert.equal(timer.paceDeadline, null, 'period-50 owners keep the absolute grid deadline');

  // The next callback is admitted only at the 1100 boundary; a 1099 poll
  // (inside the native now + 10 > due window of the rejected 1109 floor arm)
  // waits. Then 1100 re-arms the following boundary 1150.
  await h.poll(1099);
  assert.deepEqual(h.titleStamps, [1063], 'the 1099 poll must wait for the 1100 grid boundary');
  await h.poll(1100);
  assert.deepEqual(h.titleStamps, [1063, 1100], 'the 1100 boundary admits the next callback');
  const next = h.c.frameLoop.nativeTimer;
  assert.equal(next.deadline, 1150, 'the following re-arm keeps advancing the 50 ms grid');
  assert.equal(next.floorDeadline, null);
});

test('S18-01: 20 fps stays at 50 ms on 72/75/144/165 Hz with 14-20 ms callbacks', async () => {
  for (const [hz, works] of [
    [75, [14, 16, 17, 18, 19]],
    [72, [16, 20]],
    [144, [19, 20]],
    [165, [20]],
  ]) {
    for (const workMs of works) {
      const result = await measureCadence({ hz, workMs });
      assertSteadyTwentyFps(result, `${hz} Hz work=${workMs} ms`);
    }
  }
  // 60/85/100/120 Hz stayed at 50 ms at the base; the fix must keep them there.
  for (const hz of [60, 85, 100, 120]) {
    const result = await measureCadence({ hz, workMs: 16 });
    assertSteadyTwentyFps(result, `${hz} Hz work=16 ms`);
  }
});

test('S18-01/ROP1-B266: a true work floor (21+ ms) arms completion + 30 and waits for its pace boundary', async () => {
  // period 50 - 21 ms work = 29 < 30: MyTimer_setTimerAfterPaint
  // 0x567dc..0x567e8 clamps the native delay to 30 and MC_knlSetTimer
  // 0x62128 arms due = completion + 30. Approved ROP1-B266 (S18-01,
  // round 25): the port carries the pace boundary 1050 + max(50,51) = 1101
  // and every period-50 successor waits for it without look-ahead, so
  // 1092 waits and the pace boundary 1101 admits (rest 30 ms).
  const h = createPaceHost({ workMs: 21 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = {
    period: 50,
    deadline: 1050,
    busy: false,
    epoch: 0,
    gridDeadline: 1050,
    gridEpoch: 0,
    pollEpoch: 0,
    polls: [1016, 1033],
    dts: [17, 17],
    pollMs: 17,
    lastAdmittedStart: 1000,
    lastAdmittedEpoch: 0,
  };
  await h.poll(1050);
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1101, 'true floor: completion 1071 + 30');
  assert.equal(timer.floorDeadline, 1101, 'the true floor keeps the deadline');
  // Approved ROP1-B266: pace 1050 + max(50,51) = 1101, and the successor waits for it without look-ahead.
  assert.equal(timer.paceDeadline, 1101, 'ROP1-B266: the true floor carries the pace boundary');
  await h.poll(1091);
  assert.deepEqual(h.titleStamps, [1050], 'pace-10 (1091) waits for the pace boundary');
  await h.poll(1092);
  assert.deepEqual(h.titleStamps, [1050], 'pace-9 (1092) waits for the pace boundary');
  await h.poll(1101);
  assert.deepEqual(h.titleStamps, [1050, 1101], 'ROP1-B266: the pace boundary admits (rest 30 ms)');
});
