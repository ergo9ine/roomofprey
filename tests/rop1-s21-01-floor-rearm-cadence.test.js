import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../src/ui/native-startup-splash.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec:
//   0x69100 mov r6,#10 / 0x69104 mov r7,#0; 0x69110 bl currentTime (0x690b8);
//   0x69130..0x69138 now > due fires; 0x6913c adds r0,r0,r6 / 0x69140 adc r1,r1,r7;
//   0x69144 cmp r1,r3 / 0x69148 bls 0x69208 -> 0x69220 cmp r0,r2 / 0x69224 bhi 0x6914c:
//   fires iff now + 10 > due (strict; equality waits).
// - timerCB 0x56874:
//   0x5687c bl MC_knlCurrentTime -> 0x56890 strd MyTimer.start;
//   0x56894 MainFrame_Process; 0x56898 MainFrame_Render; 0x568c4 flush;
//   0x568d0 bl MyTimer_setTimerAfterPaint.
// - MyTimer_setTimerAfterPaint 0x56778:
//   0x56780 now2 = MC_knlCurrentTime; 0x56798..0x567a8 rawDelay = period - (now2 - start);
//   0x567b0 blt 0x567e4 / 0x567dc cmp r6,#0x1e / 0x567e4 mov r6,#0x1e -> delay = max(30, rawDelay);
//   0x567d0 bl MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc:
//   0x62104 armNow = currentTime(); 0x62114..0x62128 due = armNow + delay.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createCadenceHost({ pack = 1, readCost = 0, startNewGameLoader = false } = {}) {
  let clock = 0;
  let menuOpen = false;
  let busyUntil = -Infinity;
  let pendingResolve = null;
  let workMs = 2;
  let syncMode = false;
  const titleStamps = [];
  const menuStamps = [];
  const splashStamps = [];
  const gameStamps = [];

  const session = new GameSession({
    gamePack: { id: pack },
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
  if (startNewGameLoader && pack === 1) {
    session.startNewGame({ deferLoader: true });
  } else {
    session.loadMap(105);
    session.drainEffects();
  }

  const recordPaint = (bucket) => {
    bucket.push(clock);
    if (syncMode) {
      clock += workMs;
      return Promise.resolve('painted');
    }
    busyUntil = clock + workMs;
    return new Promise((resolve) => {
      pendingResolve = resolve;
    });
  };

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
    GAME_PACK: { id: pack },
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
      isCurrent: (token) => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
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
    isRoomIdle: (snap) => snap.wait === null,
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
    splashOwnerTick: () => recordPaint(splashStamps),
    drawTitle: () => recordPaint(titleStamps),
    paintTitleMenuOverlay: () => recordPaint(titleStamps),
    renderGame: () => recordPaint(menuOpen ? menuStamps : gameStamps),
  });

  return {
    c,
    titleStamps,
    menuStamps,
    splashStamps,
    gameStamps,
    setWork(w) { workMs = w; },
    setSyncMode(flag) { syncMode = flag; },
    setClock(t) { clock = t; },
    getClock() { return clock; },
    async flushUpTo(t) {
      if (pendingResolve && busyUntil <= t) {
        clock = busyUntil;
        const resolve = pendingResolve;
        pendingResolve = null;
        resolve('painted');
        await settle();
      }
    },
    async poll(t) {
      await this.flushUpTo(t);
      clock = t;
      c.frameLoop(t);
      if (syncMode) {
        await settle();
      } else {
        await this.flushUpTo(t);
      }
    },
  };
}

function meanInterval(stamps) {
  assert.ok(stamps.length >= 20, `expected >= 20 admitted frames, got ${stamps.length}`);
  return (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
}

test('S21-01: floor-clamped period-50 re-arms wait for the pace boundary across title, notebook, splash and loader6', async () => {
  for (const owner of ['title', 'notebook', 'splash', 'loader6']) {
    const h = createCadenceHost({ startNewGameLoader: owner === 'loader6' });
    h.setWork(25);
    let stamps;
    if (owner === 'title') {
      h.c.screen = 'title';
      h.c.lastTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.titleStamps;
    } else if (owner === 'notebook') {
      h.c.screen = 'game';
      h.c.frameLoop.nativeTimer = { period: 55, deadline: 1050, busy: false, epoch: 0 };
      h.c.commitNativeMenuOpen('options', false);
      stamps = h.menuStamps;
    } else if (owner === 'splash') {
      h.c.screen = 'splash';
      h.c.splash = createStartupSplash({ token: 1 });
      h.c.splash.notePaintSuccess(h.c.splash.counter);
      h.c.lastSplashTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.splashStamps;
    } else {
      // Title callback installs loader6 before completing; loader6 inherits the floor-clamped period-50 deadline.
      h.c.screen = 'title';
      h.c.lastTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.gameStamps;
    }

    // Warm the poll lattice (16/17 ms) so halfPollTol > 0 and verify it does NOT add onto 10 ms.
    await h.poll(1017);
    await h.poll(1033);
    await h.poll(1050);
    if (owner === 'loader6') {
      assert.equal(h.titleStamps.length, 1);
      h.c.screen = 'game';
    } else {
      assert.equal(stamps.length, 1);
    }

    // Complete 25 ms callback at 1075 -> rawDelay = 25 < 30 -> delay = 30 -> due = 1105. Approved ROP1-B266: pace 1050 + max(50,55) = 1105.
    await h.flushUpTo(1075);
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1105, `${owner}: floor-clamped due is armNow + 30`);
    assert.equal(timer.floorDeadline, 1105, `${owner}: floorDeadline marks clamped reservation`);
    assert.equal(timer.paceDeadline, 1105, `${owner}: true floor carries the pace boundary`);

    const before = stamps.length;
    // Even with warmed 60 Hz lattice (halfPollTol ~ 8.33 ms), polls at due - 15 and due - 10 must wait.
    await h.poll(1090);
    assert.equal(stamps.length, before, `${owner}: due - 15 waits (no 10 + halfPollTol stacking)`);
    await h.poll(1095);
    assert.equal(stamps.length, before, `${owner}: due - 10 waits for the pace boundary`);
    await h.poll(1096);
    assert.equal(stamps.length, before, `${owner}: due - 9 waits for the pace boundary`);
    await h.poll(1105);
    assert.equal(stamps.length, before + 1, `${owner}: the pace boundary admits`);
  }
});

test('S21-01: sustained 60/90/120/144 Hz work matches native timerLoop in the floor-clamped band while keeping W <= 20 and W >= 30', async () => {
  // 1. 60 Hz across phases 0, 0.3, 0.7. Approved ROP1-B266 (S18-01, round 25): a period-50 true floor (W > 20) keeps the mean at max(50, W+30) instead of the APK early-window 50 ms, while W <= 20 keeps the 50 ms grid and W = 30/35 stay at the 60 Hz lattice 66.67 ms (max(50,W+30) = 60/65 is not a vsync multiple there, like the APK).
  for (const phase of [0, 0.3, 0.7]) {
    for (const workMs of [2, 18, 20, 21, 22, 25, 29, 30, 35, 45]) {
      const h = createCadenceHost();
      h.setWork(workMs);
      const vsyncMs = 1000 / 60;
      const anchor = Math.trunc(1000 + phase * vsyncMs);
      h.c.lastTick = anchor;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
      for (let k = 1; k <= 360; k += 1) {
        await h.poll(Math.trunc(1000 + phase * vsyncMs + k * vsyncMs));
      }
      const portMean = meanInterval(h.titleStamps);
      if (workMs <= 20) {
        assert.ok(portMean >= 49.5 && portMean <= 50.5,
          `60 Hz phase=${phase} W=${workMs}ms: expected steady 50 ms mean, got ${portMean.toFixed(2)} ms`);
      } else if (workMs === 30 || workMs === 35) {
        assert.ok(portMean >= 66.0 && portMean <= 67.3,
          `60 Hz phase=${phase} W=${workMs}ms: expected lattice 66.67 ms mean, got ${portMean.toFixed(2)} ms`);
      } else {
        const target = Math.max(50, workMs + 30);
        assert.ok(Math.abs(portMean - target) <= 1.0,
          `60 Hz phase=${phase} W=${workMs}ms: port mean ${portMean.toFixed(2)} ms must be within 1 ms of max(50,W+30)=${target} ms`);
      }
    }
  }

  // 2. 90, 120 and 144 Hz: light W = 2/18 ms keeps Approved ROP1-B133 50 ms, while floor-clamped W = 22/25/29/45 ms keeps max(50, W+30) per Approved ROP1-B266 (S18-01, round 25).
  for (const hz of [90, 120, 144]) {
    const vsyncMs = 1000 / hz;
    const totalPolls = Math.round(hz * 6);
    for (const workMs of [2, 18, 22, 25, 29, 45]) {
      const h = createCadenceHost();
      h.setWork(workMs);
      const anchor = Math.trunc(1000 + 0.3 * vsyncMs);
      h.c.lastTick = anchor;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
      for (let k = 1; k <= totalPolls; k += 1) {
        await h.poll(Math.trunc(1000 + 0.3 * vsyncMs + k * vsyncMs));
      }
      const portMean = meanInterval(h.titleStamps);
      if (workMs <= 18) {
        assert.ok(portMean >= 49.4 && portMean <= 50.6,
          `${hz} Hz W=${workMs}ms: Approved ROP1-B133 keeps ~50 ms away from floor, got ${portMean.toFixed(2)} ms`);
      } else {
        const target = Math.max(50, workMs + 30);
        assert.ok(Math.abs(portMean - target) <= 1.0,
          `${hz} Hz W=${workMs}ms: floor-clamped port mean ${portMean.toFixed(2)} ms must be within 1 ms of max(50,W+30)=${target} ms`);
      }
    }
  }
});

test('S21-01: a single slow callback (21..29 ms or 45 ms) at 60 Hz carries its pace debt and recovers to 50 ms', async () => {
  const vsyncMs = 1000 / 60;
  for (const spikeWork of [21, 25, 29, 45]) {
    const h = createCadenceHost();
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 60; k += 1) {
      h.setWork(h.titleStamps.length === 5 ? spikeWork : 2);
      await h.poll(Math.trunc(1000 + k * vsyncMs));
    }
    const intervals = [];
    for (let i = 1; i < h.titleStamps.length; i += 1) {
      intervals.push(h.titleStamps[i] - h.titleStamps[i - 1]);
    }
    if (spikeWork <= 29) {
      // Approved ROP1-B266: the spike carries 51/55/59 ms of pace debt, quantized to the next 60 Hz vsync (66 ms), and recovers to ~50 ms right after.
      assert.ok(intervals[5] >= 66 && intervals[5] <= 67, `spike W=${spikeWork}ms successor interval=${intervals[5]} (expected 66..67): ${JSON.stringify(intervals)}`);
      assert.ok(
        intervals.filter((_, idx) => idx !== 5).every((dt) => dt >= 49 && dt <= 51),
        `spike W=${spikeWork}ms must recover at once without secondary hitch: ${JSON.stringify(intervals)}`
      );
    } else {
      // Approved ROP1-B266: W = 45 ms carries 75 ms of pace debt, quantized to one 83 ms interval, and recovers to ~50 ms right after.
      assert.ok(intervals[5] >= 83 && intervals[5] <= 84, `W=45ms spike interval=${intervals[5]} (expected 83..84)`);
      assert.ok(
        intervals.filter((_, idx) => idx !== 5).every((dt) => dt >= 49 && dt <= 51),
        `W=45ms spike must recover at once without secondary hitch: ${JSON.stringify(intervals)}`
      );
    }
  }

  // Main-thread synchronous 46 ms block (no intermediate rAF polls delivered during 1050..1096) also recovers without a secondary hitch.
  const blocked = createCadenceHost();
  blocked.setSyncMode(true);
  blocked.c.lastTick = 1000;
  blocked.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  blocked.setWork(2);
  await blocked.poll(1017);
  await blocked.poll(1033);
  blocked.setWork(46);
  await blocked.poll(1050); // blocks synchronously 1050..1096 -> due = 1126
  assert.equal(blocked.c.frameLoop.nativeTimer.deadline, 1126);
  blocked.setWork(2);
  await blocked.poll(1100); // pollDt = 50 >= 45 resets dts; 1100 < pace 1126 waits
  await blocked.poll(1117); // 1117 < pace 1126 waits (no look-ahead)
  await blocked.poll(1133); // 1133 >= pace 1126 admits; off-grid normal carries pace 1126 + 50 = 1176
  await blocked.poll(1150); // 1150 < 1176 waits
  await blocked.poll(1167); // 1167 < 1176 waits
  await blocked.poll(1183); // 1183 >= 1176 admits; back on the 50 ms cadence
  assert.deepEqual(blocked.titleStamps, [1050, 1133, 1183]);
});

test('S21-01: round-15 clock-floor arm-sample and strict-equality invariants hold across floor-clamped cadences while packs 2-6 stay unchanged', async () => {
  // 1. Direct steady-grid probe across advancing clock read costs and work durations.
  for (const readCost of [0, 0.5, 1, 2]) {
    for (const workMs of [17, 18, 19, 20, 21, 40]) {
      const h = createCadenceHost({ readCost });
      h.setSyncMode(true);
      h.setWork(workMs);
      const timer = h.c.frameLoop.nativeTimer = {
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
      const completed = Math.trunc(h.titleStamps[0] + workMs);
      assert.ok(
        timer.deadline - completed >= 30,
        `readCost=${readCost} workMs=${workMs}: deadline ${timer.deadline} must clear completed ${completed} + 30`
      );
    }
  }

  // 2. Natural 60 Hz warm-up followed by near-floor callback with advancing MC_knlSetTimer arm sample:
  //    at readCost=0.5 and 1.0, completed=2073 while armNow=2074 -> deadline=2104, so poll 2094/2095 waits and the pace boundary 2104 admits.
  for (const readCost of [0.1, 0.5, 1]) {
    const h = createCadenceHost({ readCost });
    h.setSyncMode(true);
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 63; k += 1) {
      h.setWork(k > 60 ? (readCost === 0.5 ? 22 : 21) : 2);
      await h.poll(1000.7 + (k * 1000) / 60);
    }
    const timer = h.c.frameLoop.nativeTimer;
    const lastWork = readCost === 0.5 ? 22 : 21;
    const completed = Math.trunc(h.titleStamps.at(-1) + lastWork);
    assert.ok(timer.deadline - completed >= 30, `readCost=${readCost}: remaining=${timer.deadline - completed}`);
    if (readCost >= 0.5) {
      assert.equal(completed, 2073);
      assert.equal(timer.deadline, 2104, 'MC_knlSetTimer 0x62104 re-samples armNow=2074 so due=2104');
    }
    const held = h.titleStamps.length;
    assert.equal(timer.paceDeadline, timer.deadline, `readCost=${readCost}: true floor pace equals deadline`);
    await h.poll(timer.deadline - 10);
    assert.equal(h.titleStamps.length, held, `readCost=${readCost}: due - 10 waits`);
    await h.poll(timer.deadline - 9);
    assert.equal(h.titleStamps.length, held, `readCost=${readCost}: due - 9 waits for the pace boundary`);
    await h.poll(timer.deadline);
    assert.equal(h.titleStamps.length, held + 1, `readCost=${readCost}: the pace boundary admits`);
  }

  // 3. S19-V01: floor-clamped gameplay speeds (45, 55 ms) admit at strict now + 10 > due, except a B266 true floor waits for its pace boundary. Approved ROP1-B266 (S18-01, round 25): work 40 arms due 1070 and pace 1070, so 1060 (equality) and 1061 (due - 9) both wait and 1070 (the pace boundary) admits; non-floor gameplay deadlines still wait for now >= deadline; packs 2-6 unchanged.
  for (const fps of [18, 22]) {
    const h = createCadenceHost();
    h.setSyncMode(true);
    h.setWork(40);
    h.c.setGameFps(fps);
    h.c.screen = 'game';
    h.c.frameLoop.nativeTimer = { period: h.c.gameTickMs, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1000);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1070);
    assert.equal(h.c.frameLoop.nativeTimer.paceDeadline, 1070, `fps=${fps} ROP1-B266: the true floor carries prevPace+max(period,work+30)`);
    await h.poll(1060);
    assert.deepEqual(h.gameStamps, [1000], `fps=${fps} gameplay floor rearm waits on equality due - 10 (1060)`);
    await h.poll(1061);
    assert.deepEqual(h.gameStamps, [1000], `fps=${fps} ROP1-B266: due - 9 (1061) waits for the pace boundary`);
    await h.poll(1070);
    assert.deepEqual(h.gameStamps, [1000, 1070], `fps=${fps} ROP1-B266: the pace boundary admits`);
  }
  for (let pack = 2; pack <= 6; pack += 1) {
    const other = createCadenceHost({ pack });
    other.setSyncMode(true);
    other.setWork(30);
    other.c.lastTick = 1000;
    await other.poll(1050);
    assert.equal(other.c.frameLoop.nativeTimer, undefined);
    await other.poll(1099);
    assert.deepEqual(other.titleStamps, [1050]);
    await other.poll(1100);
    assert.deepEqual(other.titleStamps, [1050, 1100]);
  }
});
