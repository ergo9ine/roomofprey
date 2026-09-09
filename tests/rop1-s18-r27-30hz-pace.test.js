import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: period = 1000 / fps (0x56700 mov r0,#0x3e8,
//   0x5670c bl 0x6b490, 0x56710 strd -> [timer+8]).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion,
//   0x56794..0x567a8 delay = period - (completion - start), 0x567dc cmp
//   #0x1e / 0x567e4..0x567e8 clamps delay to >= 30, 0x567d0 MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: due = armNow + delay (0x62104, 0x62114..0x62128).
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now and admits
//   iff now + 10 > due (0x69144/0x69148, strict; equality waits), so the
//   native minimum rest is start > completion + 20.
//
// Approved ROP1-B111 / B133 / B266 (S18-02, S21-V01, S18-01): the port paces
// non-20 fps game speeds from the due boundary with the 30 ms work floor and
// the mean at max(period, work + 30) instead of the APK's completion re-arm.
// S18-R27-01: the poll-lattice estimator ignored rAF gaps above 26 ms, so at
// a 30 Hz cap (iOS Low Power Mode, Energy Saver) the lattice was never
// learned, the stall limit fell to 25 ms (below one poll), every frame was
// classed as a stall and speeds fell back toward the APK's 66.7 ms collapse
// (22/18 fps) or worse (14 fps with heavy work). The estimator now learns
// gaps up to 55 ms and the rawDelay stall test allows one poll of overrun,
// so a callback admitted within one observed rAF interval of its boundary
// keeps the due-boundary pace and the S18-V01 floor-clamp early window.
//
// At a 30 Hz lattice some heavy-work cells cannot reach max(period,work+30):
// the native rest (start > completion + 20, i.e. interval >= work + 21)
// forces every-second-poll admission (66.7 ms), so the test asserts that
// lattice floor instead of an unreachable mean there; the 30 ms reservation
// (deadline >= completion + 30) and rest >= 20 are asserted for every cell.

const PERIOD_BY_FPS = Object.freeze({ 22: 45, 18: 55, 14: 71 });
const START_MS = 1000;

function createPaceHost({ workAt }) {
  let clock = 0;
  let paintIndex = 0;
  const stamps = [];
  const paints = [];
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
    'frameLoop',
    'nextTickAnchor',
    'gameStep',
  ], {
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS: Object.freeze([166, 100, 71, 55, 45]),
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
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
    renderGame: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
    drawTitle: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
  });
  c.screen = 'game';
  return {
    c,
    stamps,
    paints,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

async function measurePace({ fps, hz, work, frames = 120 }) {
  const h = createPaceHost({ workAt: () => work });
  h.c.setGameFps(fps);
  const period = h.c.gameTickMs;
  assert.equal(period, PERIOD_BY_FPS[fps]);
  h.c.frameLoop.nativeTimer = {
    period,
    deadline: START_MS + period,
    busy: false,
    epoch: 0,
  };
  const interval = 1000 / hz;
  let k = Math.floor((START_MS + period) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 20000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({
          t,
          stamp: paint.stamp,
          completion: paint.stamp + paint.work,
          deadline: timer.deadline,
          floor: timer.floorDeadline === timer.deadline,
          pace: timer.paceDeadline,
          pollMs: timer.pollMs,
        });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `fps=${fps} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

// S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 reserves
// completion + 30 only when the owner's own period - work is < 30; a
// boundary-only clamp (own >= 30) keeps the grid boundary as the deadline
// instead, so the completion+30 floor holds for true floors only.
function ownDelayOf(period, frame) { return period - (frame.completion - frame.stamp); }

function assertCommonFloor(result, label, { pollLo = 31, pollHi = 35 } = {}) {
  const { delivered, period } = result;
  for (let i = 0; i < delivered.length; i += 1) {
    const frame = delivered[i];
    if (ownDelayOf(period, frame) < 30) {
      assert.ok(frame.deadline >= frame.completion + 30,
        `${label}: reservation ${frame.deadline} must be >= completion ${frame.completion} + 30 (frame ${i})`);
    }
    // The lattice was learned: one poll is not a stall (first two frames
    // warm up the two-sample estimate).
    if (i >= 2) {
      assert.ok(frame.pollMs >= pollLo && frame.pollMs <= pollHi,
        `${label}: pollMs ${frame.pollMs} must track the rAF interval (frame ${i})`);
    }
    if (i > 0 && ownDelayOf(period, frame) < 30) {
      // S18-R32-04: rest >= 20 is emergent from the true-floor reservation
      // (admission requires now+10 > completion+30); boundary frames rest
      // whatever the poll lattice gives.
      const rest = frame.stamp - delivered[i - 1].completion;
      assert.ok(rest >= 20,
        `${label}: rest ${rest} ms after work end must be >= 20 ms (frame ${i})`);
    }
  }
}

test('S18-R27-01: 30 Hz rAF holds the nominal 22/18/14 fps cadence with light frame work', async () => {
  for (const fps of [22, 18, 14]) {
    for (const work of [5, 10]) {
      const result = await measurePace({ fps, hz: 30, work });
      const label = `fps=${fps} hz=30 work=${work}`;
      assert.ok(Math.abs(result.meanMs - result.period) <= 1.0,
        `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at the selected period ${result.period} ms`);
      assertCommonFloor(result, label);
      // The pace boundary advances by exactly one period per frame.
      for (let i = 1; i < result.delivered.length; i += 1) {
        assert.equal(result.delivered[i].pace - result.delivered[i - 1].pace, result.period,
          `${label}: pace boundary must keep advancing by ${result.period} ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01: 30 Hz rAF holds the nominal/S18-V01 cadence with heavy frame work', async () => {
  // 14 fps (71 ms) holds its period for 20-40 ms work; 22/18 fps hold
  // max(period,work+30) when that exceeds the lattice floor. Cells whose
  // target sits below the every-second-poll floor (66.7 ms, forced by the
  // native rest completion + 20) assert the floor itself. S18-R32-04:
  // 18:20 has own delay 35 (>= 30), so the boundary rule holds its 55 ms
  // period instead of the old completion+30 floor collapse.
  const expectations = new Map();
  for (const work of [20, 30, 40]) expectations.set(`14:${work}`, 71);
  expectations.set('22:20', 66.6667);
  expectations.set('22:30', 66.6667);
  expectations.set('22:40', 70);
  expectations.set('18:20', 55);
  expectations.set('18:30', 66.6667);
  expectations.set('18:40', 70);
  for (const [key, expectedMean] of expectations) {
    const [fpsText, workText] = key.split(':');
    const fps = Number(fpsText);
    const work = Number(workText);
    const result = await measurePace({ fps, hz: 30, work });
    const label = `fps=${fps} hz=30 work=${work}`;
    assert.ok(Math.abs(result.meanMs - expectedMean) <= 1.5,
      `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at ${expectedMean} ms`);
    assertCommonFloor(result, label);
    // Pace carries the intended schedule where the lattice lets it: 14 fps
    // advances one period per frame, 22/18 fps hold the work-floor step.
    if (fps === 14 || work === 40) {
      const step = Math.max(result.period, work + 30);
      for (let i = 1; i < result.delivered.length; i += 1) {
        assert.equal(result.delivered[i].pace - result.delivered[i - 1].pace, step,
          `${label}: pace boundary must keep advancing by ${step} ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01: a throttled 24 Hz rAF cadence also holds the nominal 22/18/14 fps', async () => {
  for (const fps of [22, 18, 14]) {
    const result = await measurePace({ fps, hz: 24, work: 5 });
    const label = `fps=${fps} hz=24 work=5`;
    assert.ok(Math.abs(result.meanMs - result.period) <= 1.5,
      `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at the selected period ${result.period} ms`);
    assertCommonFloor(result, label, { pollLo: 40, pollHi: 44 });
  }
});

// S18-R27-01 round 3 (review r27-S18-review): the low-cadence lattice learned
// by a game-speed owner must not leak into period-50 owners, a mid-session
// drop to a low cadence must re-learn, sync-blocked 66.7 ms gaps must keep
// the low lattice, and a single dropped vsync at 50-90 Hz must not bias the
// bootstrapped lattice. Native addresses as at the top of this file
// (MyTimer_setFrameRate 0x566e8, MyTimer_setTimerAfterPaint 0x56778,
// MC_knlSetTimer 0x620cc, timerLoop 0x690ec).

test('S18-R27-01 round 3 (S18-R32-04): period-50 owner after 30 Hz play keeps its 20 fps boundary rate (no low-lattice leak)', async () => {
  // commitNativeMenuOpen (src/app.js 12045) and backToTitle (src/app.js
  // 17760) set timer.period = 50 with no epoch change, keeping the lattice.
  // The test drives the production frameLoop through 18 fps play at 30 Hz
  // and then the same period-50 switch with work 20: S18-R32-04 keeps the
  // grid boundary (work 20 gives own delay 30, not a native floor), so the
  // owner keeps its 20 fps rate (mean 50) with rest > 20 (native timerLoop
  // 0x6913c strict + 10 > due), instead of the old 66.67 ms floor.
  async function carried({ toTitle }) {
    const gameFrames = 60;
    const menuFrames = 120;
    const h = createPaceHost({ workAt: (i) => (i < gameFrames ? 5 : 20) });
    h.c.setGameFps(18);
    const period = h.c.gameTickMs;
    assert.equal(period, 55);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    let k = Math.floor((START_MS + period) / interval) + 1;
    let switched = false;
    const delivered = [];
    let guard = 0;
    while (delivered.length < gameFrames + menuFrames) {
      guard += 1;
      assert.ok(guard < 200000, 'carried run must terminate');
      const t = Math.trunc(k * interval);
      k += 1;
      if (!switched && delivered.length >= gameFrames && t >= START_MS + 3000) {
        switched = true;
        // GMenuFrame_Initialize via commitNativeMenuOpen / backToTitle:
        // period 50, same epoch, lattice carried.
        h.c.frameLoop.nativeTimer.period = 50;
        if (toTitle) h.c.screen = 'title';
      }
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({
          t, stamp: paint.stamp, completion: paint.stamp + paint.work,
          deadline: timer.deadline, pollMs: timer.pollMs, period: timer.period,
        });
      }
    }
    const menu = delivered.slice(gameFrames);
    assert.equal(menu.length, menuFrames);
    for (const frame of menu) {
      assert.equal(frame.period, 50, 'menu frames run at period 50');
    }
    const intervals = [];
    for (let i = 1; i < menu.length; i += 1) {
      intervals.push(menu[i].stamp - menu[i - 1].stamp);
      // S18-R32-04: rest > 20 holds only for true floors (own period - work
      // < 30); boundary frames rest whatever the 30 Hz lattice gives, which
      // at period 50 / work 20 alternates 13/47 ms.
      if (ownDelayOf(50, menu[i]) < 30) {
        const rest = menu[i].stamp - menu[i - 1].completion;
        assert.ok(rest > 20,
          `carried period-50 rest ${rest} ms must be > 20 ms (frame ${i})`);
      }
      // S18-R32-04: period 50 work 20 has own delay 30 (>= 30), so the
      // native floor does not bind and the grid boundary stands.
      if (ownDelayOf(50, menu[i]) < 30) {
        assert.ok(menu[i].deadline >= menu[i].completion + 30,
          `reservation must be >= completion + 30 (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    return { menu, meanMs };
  }
  for (const toTitle of [false, true]) {
    const label = toTitle ? 'title' : 'notebook';
    const { menu, meanMs } = await carried({ toTitle });
    // S18-R32-04: with the boundary-only clamp keeping the grid (no longer
    // the completion+30 floor), the 30 Hz period-50 owner keeps its 20 fps
    // rate (mean 50) instead of collapsing to the 66.67 ms lattice floor.
    assert.ok(Math.abs(meanMs - 50) <= 1.5,
      `${label}: carried period-50 mean ${meanMs.toFixed(2)} ms must stay at the 50 ms boundary`);
    // Base can never hold pollMs > 26; a carried ~33 ms lattice is the leak.
    for (let i = 2; i < menu.length; i += 1) {
      assert.ok(menu[i].pollMs < 26,
        `${label}: pollMs ${menu[i].pollMs} must not carry the low lattice (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 3: a mid-session 60 Hz to 30 Hz drop re-learns the low cadence', async () => {
  for (const fps of [22, 18]) {
    const period = PERIOD_BY_FPS[fps];
    const h = createPaceHost({ workAt: () => 5 });
    h.c.setGameFps(fps);
    assert.equal(h.c.gameTickMs, period);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    // Pre-generate a continuous poll lattice: 4 s at 60 Hz then 10 s at 30 Hz.
    const polls = [];
    let t = START_MS;
    for (let i = 0; i < Math.round(4000 / (1000 / 60)); i += 1) { t += 1000 / 60; polls.push(Math.trunc(t)); }
    for (let i = 0; i < Math.round(10000 / (1000 / 30)); i += 1) { t += 1000 / 30; polls.push(Math.trunc(t)); }
    const switchAt = START_MS + 4000;
    const delivered = [];
    for (const p of polls) {
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({ stamp: paint.stamp, completion: paint.stamp + paint.work, deadline: timer.deadline, pollMs: timer.pollMs });
      }
    }
    const after = delivered.filter(f => f.stamp > switchAt + 1000);
    assert.ok(after.length >= 100, `fps=${fps}: expected >= 100 frames after the switch, got ${after.length}`);
    const intervals = [];
    for (let i = 1; i < after.length; i += 1) intervals.push(after[i].stamp - after[i - 1].stamp);
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    const label = `fps=${fps} 60->30 Hz`;
    assert.ok(Math.abs(meanMs - period) <= 2,
      `${label}: mean ${meanMs.toFixed(2)} ms must re-learn the selected period ${period} ms`);
    for (let i = 0; i < after.length; i += 1) {
      assert.ok(after[i].pollMs >= 31 && after[i].pollMs <= 35,
        `${label}: pollMs ${after[i].pollMs} must track the 30 Hz interval (frame ${i})`);
      if (ownDelayOf(period, after[i]) < 30) {
        assert.ok(after[i].deadline >= after[i].completion + 30, `${label}: reservation floor (frame ${i})`);
      }
      if (i > 0) {
        const rest = after[i].stamp - after[i - 1].completion;
        assert.ok(rest > 20, `${label}: rest ${rest} ms must be > 20 ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01 round 3: sync-blocked 40 ms work at 30 Hz keeps 14 fps at 71 ms', async () => {
  // When frame work blocks rAF (synchronous JS), only the first vsync after
  // completion is delivered: gaps are 66.7 ms, which must keep the low
  // lattice instead of resetting it every frame.
  const h = createPaceHost({ workAt: () => 40 });
  h.c.setGameFps(14);
  const period = h.c.gameTickMs;
  assert.equal(period, 71);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 30;
  const polls = [];
  let t = START_MS;
  for (let k = 0; k < 400; k += 1) { t += interval; polls.push(Math.trunc(t)); }
  const delivered = [];
  let lastCompletion = -Infinity;
  for (const p of polls) {
    if (p < lastCompletion) continue; // rAF blocked by sync work
    const before = h.stamps.length;
    await h.poll(p);
    if (h.stamps.length > before) {
      const timer = h.c.frameLoop.nativeTimer;
      const paint = h.paints.at(-1);
      const completion = paint.stamp + paint.work;
      delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
      lastCompletion = completion;
    }
  }
  // Warm up the pace chain, then assert the steady state.
  const steady = delivered.slice(10);
  assert.ok(steady.length >= 40, `sync run delivered ${delivered.length} frames`);
  const intervals = [];
  for (let i = 1; i < steady.length; i += 1) {
    intervals.push(steady[i].stamp - steady[i - 1].stamp);
    const rest = steady[i].stamp - steady[i - 1].completion;
    assert.ok(rest > 20, `sync rest ${rest} ms must be > 20 ms (frame ${i})`);
    if (ownDelayOf(period, steady[i]) < 30) {
      assert.ok(steady[i].deadline >= steady[i].completion + 30, `sync reservation floor (frame ${i})`);
    }
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  assert.ok(Math.abs(meanMs - 71) <= 3,
    `sync 14 fps mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not the 100 ms reset collapse`);
  for (let i = 0; i < steady.length; i += 1) {
    assert.ok(steady[i].pollMs >= 31 && steady[i].pollMs <= 35,
      `sync pollMs ${steady[i].pollMs} must track the 30 Hz interval (frame ${i})`);
  }
});

test('S18-R27-01 round 4: sync-blocked 35 and 40 ms work from a cold start holds 14 fps at 71 ms', async () => {
  // measurePace start with the first poll admitting a frame (deadline START)
  // instead of two idle polls first. With sync blocking the gaps alternate
  // 33/67 ms; the bootstrap must confirm via the sync signature
  // (|g2 - 2*g1| <= 4). Native evidence: MyTimer_setFrameRate 0x566e8
  // period 1000/14, timerCB 0x5687c/0x56890, MyTimer_setTimerAfterPaint
  // 0x56780..0x567e8, MC_knlSetTimer 0x62104/0x62114..0x62128, timerLoop
  // 0x6913c..0x69148/0x69220 (fires iff now+10>due).
  for (const work of [35, 40]) {
    const h = createPaceHost({ workAt: () => work });
    h.c.setGameFps(14);
    const period = h.c.gameTickMs;
    assert.equal(period, 71);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    const polls = [];
    let t = START_MS;
    for (let k = 0; k < 400; k += 1) { t += interval; polls.push(Math.trunc(t)); }
    const delivered = [];
    let lastCompletion = -Infinity;
    for (const p of polls) {
      if (p < lastCompletion) continue;
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        const completion = paint.stamp + paint.work;
        delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
        lastCompletion = completion;
      }
    }
    const steady = delivered.slice(10);
    assert.ok(steady.length >= 40, `cold start work=${work} delivered ${delivered.length} frames`);
    const intervals = [];
    for (let i = 1; i < steady.length; i += 1) {
      intervals.push(steady[i].stamp - steady[i - 1].stamp);
      const rest = steady[i].stamp - steady[i - 1].completion;
      assert.ok(rest > 20, `cold work=${work} rest ${rest} ms must be > 20 ms (frame ${i})`);
      if (ownDelayOf(period, steady[i]) < 30) {
        assert.ok(steady[i].deadline >= steady[i].completion + 30, `cold work=${work} reservation floor (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    assert.ok(Math.abs(meanMs - 71) <= 3,
      `cold work=${work} mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not ${(work === 35 ? '83' : '100')} ms`);
    for (let i = 0; i < steady.length; i += 1) {
      assert.ok(steady[i].pollMs >= 31 && steady[i].pollMs <= 35,
        `cold work=${work} pollMs ${steady[i].pollMs} must track 30 Hz (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 4: appHidden and Show resets during sync-blocked 40 ms work keep 14 fps at 71 ms', async () => {
  // From warm 71 ms play, a tab hide/show (appHidden) or a Show epoch change
  // clears the lattice and must re-learn via the sync signature.
  for (const resetKind of ['appHidden', 'show']) {
    const h = createPaceHost({ workAt: () => 40 });
    h.c.setGameFps(14);
    const period = h.c.gameTickMs;
    assert.equal(period, 71);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    const delivered = [];
    let blocked = -Infinity;
    let resetDone = false;
    const resetAt = START_MS + 4000;
    for (let k = 1; k < 400; k += 1) {
      const p = Math.trunc(START_MS + k * interval);
      if (p < blocked) continue;
      if (!resetDone && p >= resetAt) {
        resetDone = true;
        if (resetKind === 'appHidden') {
          h.c.appHidden = true;
          // one hidden poll clears the lattice
          const before = h.stamps.length;
          await h.poll(p);
          assert.equal(h.stamps.length, before, 'hidden poll must not admit');
          h.c.appHidden = false;
          // deadline cleared by the hidden path, next frame re-arms from
          // completion + 30 via the base admit path
          // keep blocked unchanged so the next visible poll is delivered
        } else {
          const t = h.c.frameLoop.nativeTimer;
          t.epoch += 1;
          t.deadline = p + 30;
          t.showAdmission = true;
        }
        // skip this poll's normal delivery, go to next
        continue;
      }
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        const completion = paint.stamp + paint.work;
        delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
        blocked = completion;
      }
    }
    const after = delivered.filter(f => f.stamp > resetAt + 2000);
    assert.ok(after.length >= 30, `${resetKind} delivered ${after.length} frames after reset`);
    const intervals = [];
    for (let i = 1; i < after.length; i += 1) {
      intervals.push(after[i].stamp - after[i - 1].stamp);
      const rest = after[i].stamp - after[i - 1].completion;
      assert.ok(rest > 20, `${resetKind} after rest ${rest} ms must be > 20 ms (frame ${i})`);
      if (ownDelayOf(period, after[i]) < 30) {
        assert.ok(after[i].deadline >= after[i].completion + 30, `${resetKind} after reservation floor (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    assert.ok(Math.abs(meanMs - 71) <= 3,
      `${resetKind} after mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not 100 ms`);
    for (let i = 0; i < after.length; i += 1) {
      assert.ok(after[i].pollMs >= 31 && after[i].pollMs <= 35,
        `${resetKind} after pollMs ${after[i].pollMs} must track 30 Hz (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 3: a single dropped vsync at 60 Hz does not bias the bootstrapped lattice', async () => {
  // Bootstrap adopts a > 26 ms gap only after two consecutive such gaps,
  // so one dropped vsync (a single 33 ms gap at 60 Hz) leaves pollMs at
  // the 16.7 ms cadence exactly like base.
  const h = createPaceHost({ workAt: () => 5 });
  h.c.setGameFps(22);
  const period = h.c.gameTickMs;
  assert.equal(period, 45);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 60;
  const polls = [];
  let t = START_MS;
  for (let k = 0; k < 300; k += 1) {
    t += interval;
    if (k === 2) continue; // one dropped vsync inside the bootstrap window
    polls.push(Math.trunc(t));
  }
  const delivered = [];
  const pollMsTrace = [];
  for (const p of polls) {
    const before = h.stamps.length;
    await h.poll(p);
    const timer = h.c.frameLoop.nativeTimer;
    pollMsTrace.push(timer.pollMs);
    if (h.stamps.length > before) {
      const paint = h.paints.at(-1);
      delivered.push({ stamp: paint.stamp, pollMs: timer.pollMs });
    }
  }
  assert.ok(delivered.length >= 60, `jank run delivered ${delivered.length} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  assert.ok(Math.abs(meanMs - 45) <= 1.5,
    `60 Hz jank mean ${meanMs.toFixed(2)} ms must stay at 45 ms`);
  // Warm up the estimator (first polls still learn), then the bias window
  // (a single adopted drop would hold ~25 ms for ~7 polls). At 60 Hz with
  // the drop at poll index 2, poll index 6 is learned at 16.7 ms with the
  // two-consecutive rule and still biased ~22 ms without it.
  for (let i = 6; i < Math.min(pollMsTrace.length, 40); i += 1) {
    assert.ok(pollMsTrace[i] >= 14 && pollMsTrace[i] <= 19,
      `pollMs ${pollMsTrace[i]} must stay at the 16.7 ms cadence (poll ${i})`);
  }
  for (let i = 5; i < delivered.length; i += 1) {
    assert.ok(delivered[i].pollMs >= 14 && delivered[i].pollMs <= 19,
      `pollMs ${delivered[i].pollMs} must stay at the 16.7 ms cadence (frame ${i})`);
  }
});

test('S18-R27-01: a real stall after the 30 Hz cadence still re-arms from completion + 30', async () => {
  const h = createPaceHost({ workAt: () => 5 });
  h.c.setGameFps(18);
  const period = h.c.gameTickMs;
  assert.equal(period, 55);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 30;
  let k = Math.floor((START_MS + period) / interval) + 1;
  for (let frame = 0; frame < 60; frame += 1) {
    for (let guard = 0; guard < 20000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) break;
    }
  }
  assert.ok(h.stamps.length >= 60, 'steady 30 Hz cadence delivered 60 frames');
  // A 500 ms stall (background tab) admits once and drops the pace debt.
  const stallAt = h.stamps.at(-1) + 500;
  const beforeStall = h.stamps.length;
  await h.poll(stallAt);
  assert.equal(h.stamps.length, beforeStall + 1, 'a 500 ms stall admits exactly one frame');
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, h.stamps.at(-1) + 5 + 30,
    'a stalled frame re-arms at completion + 30, not from the pace boundary');
});
