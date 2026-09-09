import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../src/ui/native-startup-splash.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32 + classes.dex):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec (0x6913c adds r0,r0,#10; 0x69144..0x69224
//   fires when now + 10 > deadline)
// - timerCB 0x56874 (0x5687c MC_knlCurrentTime -> start; 0x56894 MainFrame_Process;
//   0x56898 MainFrame_Render; 0x568d0 MyTimer_setTimerAfterPaint)
// - MyTimer_setTimerAfterPaint 0x56778 (0x56780 now2; 0x56798..0x567dc delay = max(30, period - elapsed);
//   0x567d0 MC_knlSetTimer)
// - MainActivity$GameSurface.<init> DEX 0x3ca58 (setRenderMode(1) = RENDERMODE_CONTINUOUSLY)
//   and onDrawFrame DEX 0x3cf40 (pc 0x0031 NativeBridge.frame() once per GL vsync)
//
// Approved ROP1-B133 (S21-V01): period-50 owners run at a steady 20 fps (mean 50 ms) across
// 60, 90, 120 and 144 Hz displays with realistic rAF timestamp jitter, without 66/33 ms
// phase-edge alternation at 60 Hz or high-refresh speedup on 90/120/144 Hz.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createJitterCadenceHost({ workMs = 2, readCost = 0 } = {}) {
  let clock = 0;
  let menuOpen = false;
  const titleStamps = [];
  const menuStamps = [];
  const splashStamps = [];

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
    SPLASH_CADENCE_MS,
    SPLASH_COUNTER_LIMIT,
    TITLE_FRAME_COUNT: 41,
    splashTickDue,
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
    // Each host clock read in frameLoop (poll, callback start, completion,
    // MC_knlSetTimer arm) advances the same monotonic clock like a real
    // browser, instead of freezing every sample of one callback.
    gameTouchClock: () => {
      const value = clock;
      clock += readCost;
      return value;
    },
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => menuOpen,
      open() { menuOpen = true; return true; },
      close() { menuOpen = false; return true; },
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
    splashOwnerTick: () => {
      splashStamps.push(clock);
      clock += workMs;
      return 'painted';
    },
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
    renderGame: () => {
      if (menuOpen) menuStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
  });

  return {
    c,
    titleStamps,
    menuStamps,
    splashStamps,
    setClock(t) { clock = t; },
    async poll(t) {
      clock = t;
      c.frameLoop(t);
      await settle();
    },
  };
}

function analyzeIntervals(stamps) {
  assert.ok(stamps.length >= 20, `expected at least 20 admitted frames, got ${stamps.length}`);
  const intervals = [];
  let alternations = 0;
  let hitches60 = 0;
  for (let i = 1; i < stamps.length; i += 1) {
    const dt = stamps[i] - stamps[i - 1];
    intervals.push(dt);
    if (dt < 42 || dt > 58) hitches60 += 1;
    if (i >= 2) {
      const prev = intervals[i - 2];
      if ((prev > 58 && dt < 42) || (prev < 42 && dt > 58)) alternations += 1;
    }
  }
  const mean = (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
  return { intervals, mean, fps: 1000 / mean, hitches60, alternations };
}

test('S21-V01 / Approved ROP1-B133: 60 Hz jittered rAF timestamps keep a dead-steady 3-poll 50 ms cadence across vsync phases', async () => {
  const vsyncMs = 1000 / 60;
  // Sweep vsync anchor phases across the entire 16.67 ms interval (including 1.5 ms and 8.33 ms edges).
  for (let phaseIdx = 0; phaseIdx < 12; phaseIdx += 1) {
    const anchor = 1000 + (phaseIdx / 12) * vsyncMs;
    const rng = mulberry32(1000 + phaseIdx * 37);
    const h = createJitterCadenceHost({ workMs: 2 });
    h.c.lastTick = Math.trunc(anchor);
    h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };

    for (let k = 1; k <= 360; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.8;
      await h.poll(Math.trunc(1000 + k * vsyncMs + jitter));
    }

    const stats = analyzeIntervals(h.titleStamps);
    assert.ok(stats.mean >= 49.5 && stats.mean <= 50.5,
      `phase=${phaseIdx}: expected ~50 ms mean at 60 Hz, got ${stats.mean.toFixed(2)} ms`);
    assert.equal(stats.alternations, 0,
      `phase=${phaseIdx}: expected 0 66/33 ms alternations at 60 Hz, got ${stats.alternations}`);
    assert.equal(stats.hitches60, 0,
      `phase=${phaseIdx}: expected 0 intervals outside [42, 58] ms at 60 Hz, got ${stats.hitches60}`);
  }
});

test('S21-V01 / Approved ROP1-B133: 60, 90, 120 and 144 Hz jittered rAF cadences average 50 ms (20 fps) without 66/33 alternation', async () => {
  for (const [displayHz, jitterAmp] of [[60, 1.8], [90, 1.4], [120, 1.2], [144, 1.0]]) {
    const vsyncMs = 1000 / displayHz;
    for (const ownerKind of ['title', 'notebook', 'splash']) {
      for (let phaseIdx = 0; phaseIdx < 6; phaseIdx += 1) {
        const anchor = 2000 + (phaseIdx / 6) * vsyncMs;
        const rng = mulberry32(displayHz * 100 + phaseIdx * 17 + ownerKind.length);
        const h = createJitterCadenceHost({ workMs: 2 });
        let stamps;
        if (ownerKind === 'title') {
          h.c.screen = 'title';
          h.c.lastTick = Math.trunc(anchor);
          h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          stamps = h.titleStamps;
        } else if (ownerKind === 'notebook') {
          h.c.screen = 'game';
          h.c.frameLoop.nativeTimer = { period: 55, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          h.c.commitNativeMenuOpen('options', false);
          assert.equal(h.c.frameLoop.nativeTimer.period, 50);
          stamps = h.menuStamps;
        } else {
          h.c.screen = 'splash';
          h.c.splash = createStartupSplash({ token: 1 });
          h.c.splash.notePaintSuccess(h.c.splash.counter);
          h.c.lastSplashTick = Math.trunc(anchor);
          h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          stamps = h.splashStamps;
        }

        const totalPolls = Math.round(displayHz * 8);
        for (let k = 1; k <= totalPolls; k += 1) {
          const jitter = (rng() * 2 - 1) * jitterAmp;
          await h.poll(Math.trunc(2000 + k * vsyncMs + jitter));
        }

        const stats = analyzeIntervals(stamps);
        assert.ok(stats.mean >= 49.4 && stats.mean <= 50.6,
          `${displayHz} Hz ${ownerKind} phase=${phaseIdx}: mean=${stats.mean.toFixed(2)} ms (${stats.fps.toFixed(2)} fps)`);
        assert.equal(stats.alternations, 0,
          `${displayHz} Hz ${ownerKind} phase=${phaseIdx}: expected 0 66/33 alternations, got ${stats.alternations}`);
      }
    }
  }
});

test('S21-V01 / Approved ROP1-B133: Hide/Show re-phasing at 60 Hz with jittered timestamps resumes steady 50 ms without hitches', async () => {
  const vsyncMs = 1000 / 60;
  const rng = mulberry32(4242);
  const h = createJitterCadenceHost({ workMs: 2 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  let tBase = 1000;
  for (let cycle = 0; cycle < 8; cycle += 1) {
    h.setClock(Math.trunc(tBase + cycle * 2.1));
    h.c.onAppHidden();
    tBase += 200;
    h.setClock(Math.trunc(tBase + cycle * 1.7));
    h.c.onAppVisible();

    const startIdx = h.titleStamps.length;
    for (let k = 1; k <= 120; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.6;
      await h.poll(Math.trunc(tBase + k * vsyncMs + jitter));
    }
    tBase += 120 * vsyncMs + 50;

    // Steady-state intervals after the initial Show callback must not hitch at 60 Hz.
    const cycleStamps = h.titleStamps.slice(startIdx + 1);
    const stats = analyzeIntervals(cycleStamps);
    assert.equal(stats.hitches60, 0, `Show cycle ${cycle}: expected 0 hitches, got ${stats.hitches60}`);
    assert.equal(stats.alternations, 0, `Show cycle ${cycle}: expected 0 alternations, got ${stats.alternations}`);
    assert.ok(stats.mean >= 49.3 && stats.mean <= 50.7, `Show cycle ${cycle}: mean=${stats.mean.toFixed(2)} ms`);
  }
});

test('S21-V01: steady period-50 grid keeps the 30 ms completion/arm reservation floor under near-20 ms paint with advancing reads', async () => {
  // MyTimer_setTimerAfterPaint 0x56778 samples completion at 0x56780 and
  // clamps the rearm delay to >= 30 at 0x567dc..0x567e8; MC_knlSetTimer
  // 0x620cc samples the arm clock at 0x62104 and stores arm + delay at
  // 0x62128, so every reservation clears completion/arm + 30. timerLoop
  // 0x690ec admits only when now + 10 > deadline (0x6913c adds 10;
  // 0x69220/0x69224 still wait on equality). A grid boundary kept from a
  // grid-shifted scheduled start must clear the same floor, and the next
  // admission must not undo it with half-poll early admission.
  for (const readCost of [0.1, 0.5, 1]) {
    const h = createJitterCadenceHost({ workMs: 2, readCost });
    let clock = 0;
    let work = 2;
    const paints = [];
    h.c.gameTouchClock = () => {
      const value = clock;
      clock += readCost;
      return value;
    };
    const paint = () => {
      paints.push(clock);
      clock += work;
      return Promise.resolve('painted');
    };
    h.c.drawTitle = paint;
    h.c.paintTitleMenuOverlay = paint;
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    // Ordinary 60 Hz polls with light paint warm the real frameLoop onto
    // its steady grid; then a few callbacks do near-20 ms paint while
    // every clock read advances independently (fractional rAF samples).
    const vsyncMs = 1000 / 60;
    const floors = [];
    for (let k = 1; k <= 63; k += 1) {
      if (k > 60) work = readCost === 0.5 ? 22 : 21;
      clock = 1000.7 + k * vsyncMs;
      const before = paints.length;
      await h.poll(clock);
      if (paints.length > before && k > 60) {
        const timer = h.c.frameLoop.nativeTimer;
        const completed = Math.trunc(paints[paints.length - 1] + work);
        floors.push({ k, completed, deadline: timer.deadline, remaining: timer.deadline - completed });
      }
    }
    assert.ok(floors.length > 0, `readCost=${readCost}: expected heavy paints after warm-up`);
    for (const f of floors) {
      assert.ok(f.remaining >= 30,
        `readCost=${readCost} k=${f.k}: rearm must reserve >= 30 ms after completion (completed=${f.completed} deadline=${f.deadline})`);
    }
    // Approved ROP1-B266 (S18-01): a period-50 true floor waits for its pace boundary without look-ahead. Pace equals deadline here, so polls at deadline-10/-9 wait and deadline admits.
    const last = floors[floors.length - 1];
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.paceDeadline, timer.deadline, `readCost=${readCost}: true floor pace equals deadline`);
    const held = paints.length;
    // frameLoop re-samples gameTouchClock instead of using the rAF
    // argument, so steer the test clock itself for these extra polls.
    clock = timer.deadline - 10;
    await h.poll(clock);
    assert.equal(paints.length, held,
      `readCost=${readCost}: poll at deadline-10 must wait for the pace boundary (completed=${last.completed} deadline=${timer.deadline})`);
    clock = timer.deadline - 9;
    await h.poll(clock);
    assert.equal(paints.length, held,
      `readCost=${readCost}: poll at deadline-9 must wait for the pace boundary (completed=${last.completed} deadline=${timer.deadline})`);
    clock = timer.deadline;
    await h.poll(clock);
    assert.equal(paints.length, held + 1,
      `readCost=${readCost}: the pace boundary admits (completed=${last.completed} deadline=${timer.deadline})`);
  }
});

test('S21-V01 / Approved ROP1-B133: 60 s of 60 Hz polls with independently advancing clock samples keeps the absolute 50 ms grid', async () => {
  const vsyncMs = 1000 / 60;
  // A real host samples gameTouchClock separately at admission, callback
  // start, completion and MC_knlSetTimer rearm. The grid must not add those
  // sub-millisecond offsets to every boundary (MyTimer_setTimerAfterPaint
  // 0x56778 re-arms one owner; B133 keeps the approved steady 20 fps).
  for (const readCost of [0.1, 0.5]) {
    const rng = mulberry32(1000);
    const h = createJitterCadenceHost({ workMs: 2, readCost });
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 3600; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.8;
      // Keep the fractional rAF timestamp: frameLoop truncates each host
      // sample, so a fractional poll advances the boundary phase.
      const sample = 1000 + k * vsyncMs + jitter;
      await h.poll(sample);
    }
    const stats = analyzeIntervals(h.titleStamps);
    assert.equal(stats.hitches60, 0,
      `readCost=${readCost}: period-50 grid must not drift off the vsync lattice (hitches=${stats.hitches60})`);
    assert.ok(stats.mean >= 49.5 && stats.mean <= 50.5,
      `readCost=${readCost}: steady period-50 mean must remain 50 ms; got ${stats.mean} ms`);
  }
});
