import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: 0x56700 mov r0,#0x3e8 / 0x5670c bl 0x6b490
//   (1000 / fps) / 0x56710 strd -> period at [timer+8]; 22 fps -> 45, 18 fps -> 55.
// - timerCB 0x56874: 0x5687c samples the callback start, 0x56890 strd stores it
//   at [timer+0], 0x56894/0x56898 run Process/Render, 0x568d0 re-arms.
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion,
//   0x56798..0x567a8 delay = period - (completion - start), 0x567b0/0x567dc
//   cmp #0x1e / 0x567e4..e8 clamp to 30, 0x567d0 MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: 0x62104 samples armNow, 0x62128 stores due = armNow + delay.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now,
//   0x69144/0x69148 admits only when now + 10 > due (strict; equality waits).
//
// S18-V01 (round 22): Approved ROP1-B111/B133 pace game speeds on the nominal
// period. S18-W01 added the native 30 ms completion floor. A floor-clamped
// re-arm whose clamp comes from the boundary correction alone (period - work
// is still >= 30) was admitted through the timerLoop window before its
// intended boundary, and the early start was then adopted as the new pace
// grid: at the pre-correction base, 60 Hz period 45 with 11-12 ms frame work
// alternated 50/33.33 ms frames (41.67 ms mean = 24 fps). The re-arm now
// measures its delay from the intended boundary (paceFrom), so the grid stays
// paceFrom + period. Both the true native floor (period - work < 30) and the
// boundary-correction clamp (rawDelay < 30 while period - work >= 30) arm
// floorDeadline and keep the native timerLoop early window; a clamp only
// recovers the nominal period when the 30 ms reservation can still reach the
// pace boundary on the display lattice. Work 13-15 ms at 60 Hz cannot: the
// admission window sits at S+34..S+36 and the next 60 Hz point is S+50, so
// that band stays at the APK's steady 50 ms. The complete matrix below derives
// every cell from the native reservation and admission rules, independent of
// frameLoop.

const PERIOD_BY_FPS = Object.freeze({ 18: 55, 22: 45 });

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
  });
  c.screen = 'game';
  return {
    c,
    stamps,
    paints,
    getClock: () => clock,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

const START_MS = 1000;

// Drive the real frameLoop on an ideal rAF lattice and collect every delivered
// frame with the deadline that was armed after its paint work completed.
async function measurePace({ fps, hz, workAt, frames = 120 }) {
  const h = createPaceHost({ workAt });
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
    for (let guard = 0; guard < 10000; guard += 1) {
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
        });
        break;
      }
    }
  }
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

// Lattice derivation of the approved ROP1-B111/B133 pacing rule. This function
// is independent of frameLoop: it only models the native timer arithmetic.
// Native inputs (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: period = 1000 / fps (0x56700, 0x5670c),
//   stored at [timer+8] by 0x56710.
// - MyTimer_setTimerAfterPaint 0x56778: completion sample 0x56780, subtract
//   the callback start 0x56794..0x567a8, clamp the delay to 30 at
//   0x567dc/0x567e4/0x567e8.
// - MC_knlSetTimer 0x620cc: due = armNow + delay (0x62104, 0x62128).
// - MIDASKernelManager::timerLoop 0x690ec: now += 10 at 0x6913c and admit
//   only when now + 10 > due (0x69144/0x69148, strict low-word compare at
//   0x69214..0x69224).
// Approved correction: the delay is measured from the intended pace boundary P
// instead of the early callback start S, and a non-floor deadline uses strict
// admission (now >= due). With completion C = S + work:
//   period - work < 30  -> due = C + 30, P += max(period,work+30) (B266 true floor)
//   otherwise           -> due = P + period, P = due (boundary keeps the
//     pace boundary, S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8
//     reserves completion+30 only when period - work < 30)
// A floor deadline keeps the timerLoop early window (now + 10 > due); a
// B266 true-floor deadline additionally waits for its pace boundary.
// Approved ROP1-B266 (S18-01, round 25): the true-floor pace carries the
// intended schedule instead of restarting at the early start.
// The returned starts are the vsync lattice points at which timerLoop admits.
function derivePace({ hz, period, work, frames = 600 }) {
  const gap = 1000 / hz;
  const start = 1000; // same clock origin as measurePace
  let due = start + period;
  let pace = start + period;
  let floor = false;
  let k = Math.floor(due / gap) + 1;
  const starts = [];
  let floorPace = false;
  while (starts.length < frames) {
    let admitted = null;
    while (admitted === null) {
      const now = Math.trunc(k * gap);
      k += 1;
      const ok = floor ? (now + 10 > due && (!floorPace || now >= pace)) : now >= due;
      if (ok) admitted = now;
    }
    const completion = admitted + work;
    if (period - work < 30) {
      due = completion + 30;
      pace = pace + Math.max(period, work + 30);
      floor = true;
      floorPace = true;
    } else {
      // S18-R32-04: a boundary-only clamp keeps the next pace boundary as
      // the deadline (no completion+30 floor, no +10 window).
      due = pace + period;
      pace = due;
      floor = false;
      floorPace = false;
    }
    starts.push(admitted);
  }
  const intervals = starts.slice(1).map((s, i) => s - starts[i]);
  return {
    starts,
    intervals,
    meanMs: intervals.reduce((sum, v) => sum + v, 0) / intervals.length,
  };
}

function assertNominalPace(result, label) {
  const { period, meanMs, delivered } = result;
  // The measured lattice mean is the selected period; the pre-correction base
  // loses up to 7.4 % (41.65 ms = 24 fps) when the floor clamp restarts the
  // pace grid.
  assert.ok(Math.abs(meanMs - period) <= 0.8,
    `${label}: mean frame time ${meanMs.toFixed(2)} ms must stay at the selected period ${period} ms`);
  // The completion+30 reservation is the native rule only for true floors
  // (period - work < 30); boundary-only re-arms keep the pace boundary
  // (S18-R32-04).
  for (const frame of delivered) {
    if (period - (frame.completion - frame.stamp) < 30) {
      assert.ok(frame.deadline >= frame.completion + 30,
        `${label}: reservation ${frame.deadline} must be >= completion ${frame.completion} + 30`);
    }
  }
  // The intended pace boundary advances by exactly one period per delivered
  // callback; an early floor admission must not restart it at the early start.
  for (let i = 1; i < delivered.length; i += 1) {
    assert.equal(delivered[i].pace - delivered[i - 1].pace, period,
      `${label}: pace boundary must keep advancing by ${period} ms (frame ${i})`);
  }
}

test('S18-V01: 22 and 18 fps keep the selected period at 60/120/144 Hz outside the true native floor', async () => {
  const cases = [];
  for (let work = 0; work <= 12; work += 1) cases.push({ fps: 22, hz: 60, work });
  for (let work = 0; work <= 20; work += 1) cases.push({ fps: 18, hz: 60, work });
  for (const hz of [120, 144]) {
    for (let work = 0; work <= 15; work += 1) cases.push({ fps: 22, hz, work });
    for (const work of [11, 12, 13, 14, 15]) cases.push({ fps: 18, hz, work });
  }
  for (const { fps, hz, work } of cases) {
    const result = await measurePace({ fps, hz, workAt: () => work });
    assertNominalPace(result, `fps=${fps} hz=${hz} work=${work}`);
  }
});

test('S18-V01: the complete 60/120/144 Hz x 45/55 ms x 0..20 ms matrix follows the derived lattice', async () => {
  // Binary rules: the completion+30 reservation at MyTimer_setTimerAfterPaint
  // 0x567dc..0x567e8 / MC_knlSetTimer 0x62128 applies only when period -
  // work < 30; otherwise the pace boundary is the deadline (S18-R32-04).
  // Strict timerLoop admission now + 10 > due at 0x6913c..0x69148 and
  // 0x69214..0x69224 for floor deadlines; strict admission (now >= due)
  // for boundary deadlines.
  // Approved ROP1-B266 (S18-01, round 25): true native floor cells
  // (period - work < 30) now keep the mean at max(period,work+30) instead of
  // 50 ms at 60 Hz / 41.67 ms at 120/144 Hz.
  for (const hz of [60, 120, 144]) {
    for (const fps of [22, 18]) {
      const period = PERIOD_BY_FPS[fps];
      for (let work = 0; work <= 20; work += 1) {
        const key = `${fps}:${hz}:${work}`;
        const derived = derivePace({ hz, period, work, frames: 600 });
        const real = await measurePace({ fps, hz, workAt: () => work, frames: 600 });
        assert.equal(real.delivered.length, 600, `${key}: 600 delivered frames`);
        assert.deepEqual(real.delivered.map(frame => frame.stamp), derived.starts,
          `${key}: the real frameLoop must admit exactly the derived lattice points`);
        assert.ok(Math.abs(real.meanMs - derived.meanMs) <= 1e-9,
          `${key}: mean ${real.meanMs} ms must equal the derived ${derived.meanMs} ms`);
        // MyTimer_setTimerAfterPaint 0x567dc..0x567e8 / MC_knlSetTimer 0x62128:
        // the 30 ms completion floor binds only true floors (period - work
        // < 30); boundary-only work keeps the pace boundary.
        if (period - work < 30) {
          const floorReservations = real.delivered.map(frame => frame.deadline - frame.completion);
          const minFloorReservation = Math.min(...floorReservations);
          assert.ok(minFloorReservation >= 30, `${key}: true-floor reservation ${minFloorReservation} ms must be >= 30`);
        }
        // S18-R32-04: every nominal cell (own period - work >= 30) now
        // keeps its selected period; only true-floor cells run slower.
        if (period - work >= 30) {
          assert.ok(Math.abs(real.meanMs - period) <= 0.8,
            `${key}: mean ${real.meanMs.toFixed(2)} ms must stay at the selected period ${period} ms`);
        }
      }
    }
  }
});

test('S18-V01: a varying 6..14 ms frame work keeps the nominal game-speed cadence', async () => {
  const cycle = [6, 7, 8, 9, 10, 11, 12, 13, 14];
  for (const { fps, hz } of [{ fps: 22, hz: 60 }, { fps: 22, hz: 120 }, { fps: 22, hz: 144 }, { fps: 18, hz: 60 }]) {
    const result = await measurePace({ fps, hz, workAt: i => cycle[i % cycle.length] });
    assertNominalPace(result, `varying fps=${fps} hz=${hz}`);
  }
});

// Approved ROP1-B266 (S18-01, round 25): a TRUE native floor
// (period - work < 30) carries its intended boundary
// (prevPace+max(period,work+30)) instead of restarting at the early start,
// so slow frames keep the mean at max(period,work+30). The APK floor still
// arms completion+30, but the port waits for the carried boundary.
test('S18-V01/ROP1-B266: a true native floor carries its intended pace boundary', async () => {
  // period 45: start 1012, work 25 -> completion 1037, native delay
  // max(30, 45 - 25) = 30, MC_knlSetTimer 0x62128 arms due 1067.
  const h = createPaceHost({ workAt: i => (i === 0 ? 25 : 8) });
  h.c.setGameFps(22);
  h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1012);
  assert.deepEqual(h.stamps, [1012], 'first callback starts at 1012');
  let timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1067, 'true floor: completion 1037 + 30');
  assert.equal(timer.floorDeadline, 1067, 'the floor keeps the deadline');
  // Approved ROP1-B266: pace 1000 + max(45,55) = 1055, so due 1067 still admits at 1058.
  assert.equal(timer.paceDeadline, 1055, 'ROP1-B266: the true floor carries prevPace+max(period,work+30)');
  await h.poll(1058);
  assert.deepEqual(h.stamps, [1012, 1058], 'due 1067 admits at 1058 (pace 1055 does not delay this late start)');
  timer = h.c.frameLoop.nativeTimer;
  // The admitted frame is measured from the carried boundary 1055:
  // delay = 45 - (1066 - 1055) = 34; MC_knlSetTimer 0x62128 arms 1066 + 34.
  assert.equal(timer.deadline, 1100, 'ROP1-B266: the frame after a true floor is measured from the pace boundary');
  assert.equal(timer.paceDeadline, 1100, 'the re-armed pace follows the intended boundary');
  assert.equal(timer.floorDeadline, null, 'work 8 clears the 30 ms completion floor');
});

// Measured means of the ROP1-B266 tree for 22 fps: the frame after a true
// floor is measured from the carried pace boundary, so mixed cycles crossing
// the true floor keep the B266 cadence. 18 fps period 55 with work <= 22
// never reaches the true floor (55 - 22 = 33 >= 30); the [10,10,10,22] cell
// exercises only the approved boundary-correction band and stays at the
// base values.
// Approved ROP1-B266 (S18-01, round 25): retargeted from the base/APK-rule
// means to the pace-boundary cadence.
const MIXED_MEANS = Object.freeze({
  '22:[8,8,8,8,18]:60': 45.603,
  '22:[8,8,8,8,18]:120': 45.589,
  '22:[8,8,8,8,18]:144': 45.598,
  '22:[20,5]:60': 47.496,
  '22:[20,5]:120': 47.496,
  '22:[20,5]:144': 47.499,
  '22:[16,4]:60': 45.519,
  '22:[16,4]:120': 45.492,
  '22:[16,4]:144': 45.504,
  '22:[10,10,10,22]:60': 46.745,
  '22:[10,10,10,22]:120': 46.745,
  '22:[10,10,10,22]:144': 46.745,
  '18:[10,10,10,22]:60': 54.982,
  '18:[10,10,10,22]:120': 54.995,
  '18:[10,10,10,22]:144': 55.000,
});

test('S18-V01/ROP1-B266: mixed work crossing the true floor keeps the B266 cadence', async () => {
  const cases = [];
  for (const work of [[8, 8, 8, 8, 18], [20, 5], [16, 4], [10, 10, 10, 22]]) {
    for (const hz of [60, 120, 144]) cases.push({ fps: 22, hz, work });
  }
  for (const hz of [60, 120, 144]) cases.push({ fps: 18, hz, work: [10, 10, 10, 22] });
  for (const { fps, hz, work } of cases) {
    const key = `${fps}:[${work.join(',')}]:${hz}`;
    const result = await measurePace({ fps, hz, workAt: i => work[i % work.length], frames: 600 });
    assert.equal(result.delivered.length, 600, `${key}: 600 delivered frames`);
    const expected = MIXED_MEANS[key];
    assert.ok(Math.abs(result.meanMs - expected) <= 0.001,
      `${key}: mean ${result.meanMs.toFixed(3)} ms must stay at the B266 ${expected.toFixed(3)} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const prev = result.delivered[i - 1];
      const prevWork = prev.completion - prev.stamp;
      if (result.period - prevWork >= 30) continue; // previous callback was not a true floor
      const frame = result.delivered[i];
      // Approved ROP1-B266: the frame after a true floor is measured from
      // the carried boundary (prev.pace), not from its early start.
      // S18-R32-04: a boundary-only re-arm (own >= 30) keeps the next pace
      // boundary as the deadline (no completion+30 floor); a true floor
      // still arms completion+30.
      const frameWork = frame.completion - frame.stamp;
      const expectedAfterFloor = result.period - frameWork < 30
        ? frame.completion + 30 : prev.pace + result.period;
      assert.equal(frame.deadline, expectedAfterFloor,
        `${key}: frame ${i} after the true floor must re-arm from the carried pace boundary (${expectedAfterFloor})`);
    }
    // MyTimer_setTimerAfterPaint 0x567dc..0x567e8: the 30 ms reservation
    // binds only true floors (S18-R32-04).
    for (const frame of result.delivered) {
      if (result.period - (frame.completion - frame.stamp) < 30) {
        assert.ok(frame.deadline >= frame.completion + 30,
          `${key}: reservation ${frame.deadline - frame.completion} ms must be >= 30`);
      }
    }
  }
});

test('S18-V01/S18-R32-04: true floors keep the native 30 ms completion floor; boundary-only re-arms keep the pace boundary', async () => {
  // period 45, work 25: own delay 20 < 30, so the completion+30 floor binds:
  // start 1012, completion 1037, due 1067, timerLoop first admits at 1058.
  {
    const h = createPaceHost({ workAt: () => 25 });
    h.c.setGameFps(22);
    h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.deepEqual(h.stamps, [1012], 'fps=22: first callback starts at 1012');
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067, 'fps=22: MyTimer_setTimerAfterPaint arms completion 1037 + 30');
    assert.equal(timer.floorDeadline, 1067, 'fps=22: the completion floor keeps the timerLoop window');
    await h.poll(1057);
    assert.deepEqual(h.stamps, [1012], 'fps=22: due 1067 waits at 1057');
    await h.poll(1058);
    assert.deepEqual(h.stamps, [1012, 1058], 'fps=22: due 1067 admits at 1058');
  }
  // period 55, work 25: own delay 30 (>= 30, not a native floor), so the
  // frame keeps the next pace boundary 1000 + 55 = 1055 and admits there.
  {
    const h = createPaceHost({ workAt: () => 25 });
    h.c.setGameFps(18);
    h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.deepEqual(h.stamps, [1012], 'fps=18: first callback starts at 1012');
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1055, 'fps=18: the boundary re-arm keeps the pace boundary 1055');
    assert.equal(timer.floorDeadline, null, 'fps=18: no completion floor for a boundary-only clamp');
    await h.poll(1054);
    assert.deepEqual(h.stamps, [1012], 'fps=18: due 1055 waits at 1054');
    await h.poll(1055);
    assert.deepEqual(h.stamps, [1012, 1055], 'fps=18: due 1055 admits at 1055');
  }
  // period 45, work 15: own delay 30 (>= 30), boundary keeps 1000 + 45 =
  // 1045 and admits there; no completion floor reservation.
  {
    const h = createPaceHost({ workAt: () => 15 });
    h.c.setGameFps(22);
    h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1045, 'fps=22: due-boundary correction arms 1045');
    assert.equal(h.c.frameLoop.nativeTimer.floorDeadline, null);
    const before = h.stamps.length;
    await h.poll(1044);
    assert.deepEqual(h.stamps.slice(before), []);
    await h.poll(1045);
    assert.deepEqual(h.stamps.slice(before), [1045]);
  }
});
