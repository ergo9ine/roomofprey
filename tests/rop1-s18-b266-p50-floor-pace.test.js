import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRateMenu 0x56760 -> 50 ms period.
// - MyTimer_setTimerAfterPaint 0x56778: delay = max(30, period - work),
//   due = armNow + delay (MC_knlSetTimer 0x620cc).
// - MIDASKernelManager::timerLoop 0x690ec: admits iff now + 10 > due.
// Approved ROP1-B266 (S18-01, round 25): 50 ms owners with work above
// period - 30 keep the mean at max(50, work + 30) instead of the APK
// early-window shortcut, and no frame starts before work end + 20.

function createPaceHost({ workMs, workAt = null }) {
  let clock = 0;
  let paintIndex = 0;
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
    OPTION_FPS_PERIODS: Object.freeze([166, 100, 71, 55, 45]),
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
      clock += workAt ? workAt(paintIndex++) : workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(clock);
      clock += workAt ? workAt(paintIndex++) : workMs;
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

async function measureCadence({ hz, workMs, workAt = null, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs: workAt ? 0 : workMs, workAt });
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
        delivered.push({ stamp: h.titleStamps.at(-1) });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i].stamp - tail[i - 1].stamp);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return { mean, tail };
}

// S18-01 (round 25, review round 6): same cadence drive, but the rAF
// lattice loses every `dropEvery`-th vsync (browser frame skip). A real
// browser cannot deliver rAF mid-callback, so polls inside the previous
// frame's work window are skipped.
async function measureCadenceWithDrop({ hz = 60, workMs = 25, dropEvery = 29, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs });
  const anchor = 1000;
  h.c.lastTick = anchor;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((anchor + 50) / interval) + 1;
  const delivered = [];
  let guard = 0;
  while (delivered.length < frames && guard < 200000) {
    guard += 1;
    const t = Math.trunc(k * interval);
    const kk = k; k += 1;
    if (kk % dropEvery === 0) continue;
    const last = delivered.length ? delivered.at(-1) : null;
    if (last !== null && t < last + workMs) continue;
    const before = h.titleStamps.length;
    await h.poll(t);
    if (h.titleStamps.length > before) delivered.push(h.titleStamps.at(-1));
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs} drop/1of${dropEvery}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i] - tail[i - 1]);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return { mean, tail };
}

test('ROP1-B266: period-50 slow frames keep max(50,work+30)', async () => {
  for (const hz of [144, 165]) {
    const { mean, tail } = await measureCadence({ hz, workMs: 21 });
    assert.ok(Math.abs(mean - 51) <= 1,
      `${hz} Hz work=21: mean ${mean.toFixed(2)} ms must be within 1 ms of 51 ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const rest = tail[i].stamp - (tail[i - 1].stamp + 21);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: period-50 normal work keeps 50 ms', async () => {
  const { mean } = await measureCadence({ hz: 144, workMs: 16 });
  assert.ok(Math.abs(mean - 50) <= 0.5,
    `144 Hz work=16: mean ${mean.toFixed(2)} ms must stay at 50 ms`);
});

test('ROP1-B266: period-50 intermittent floors keep max(50,work+30) on average', async () => {
  // Alternating normal and true-floor work (5 then 22 at 60 Hz, cycle target
  // (50 + 52) / 2 = 51): the pace chain carries the boundary through floor
  // runs and through the off-grid normal frame (pace=prevPace+50), so an
  // isolated floor averages max(50,work+30) instead of dropping its debt.
  // S18-01 (round 25, review fix): 85/90 Hz early vsync-edge admissions used
  // to keep timer.gridDeadline while b266WorkFloor was armed, so the next
  // normal frame wiped timer.paceDeadline and dropped the debt (means
  // ~49.9 ms vs 51.0/51.25 ms targets). The floor now leaves the grid.
  for (const { hz, seq, tol } of [
    { hz: 60, seq: [5, 22], tol: 0.5 },
    { hz: 120, seq: [5, 22], tol: 0.5 },
    { hz: 240, seq: [5, 22], tol: 0.5 },
    { hz: 60, seq: [5, 45], tol: 0.5 },
    { hz: 120, seq: [5, 45], tol: 0.5 },
    { hz: 144, seq: [5, 50], tol: 0.5 },
    { hz: 240, seq: [5, 50], tol: 0.5 },
    { hz: 85, seq: [5, 22], tol: 0.5 },
    { hz: 90, seq: [5, 22], tol: 0.5 },
    { hz: 85, seq: [5, 5, 5, 25], tol: 0.5 },
    { hz: 90, seq: [5, 5, 5, 24], tol: 0.5 },
    { hz: 90, seq: [5, 5, 5, 25], tol: 0.5 },
  ]) {
    const { mean, tail } = await measureCadence({ hz, workAt: i => seq[i % seq.length] });
    const target = seq.reduce((sum, w) => sum + Math.max(50, w + 30), 0) / seq.length;
    assert.ok(Math.abs(mean - target) <= tol,
      `${hz} Hz [${seq.join(',')}]: mean ${mean.toFixed(2)} ms must be within ${tol} ms of ${target.toFixed(2)} ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const prevWork = seq[(40 + i - 1) % seq.length];
      const rest = tail[i].stamp - (tail[i - 1].stamp + prevWork);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

// S18-01 (round 25, review fix): a period-50 true floor (work=25) followed
// by a stall past prevDeadline must break the pace chain. Without the
// !b266Stalled guard, b266PaceCarry50 advanced timer.paceDeadline in the
// past and later frames burst at ~33 ms until it caught up (postWork=2
// showed [33,33,34,...] instead of one recovery then 50 ms).
test('S18-01: a post-floor stall breaks the pace chain (no 30 FPS catch-up)', async () => {
  let phase = 0;
  const postWork = 2;
  const h = createPaceHost({ workAt: () => (phase === 1 ? 25 : (phase === 2 ? postWork : 2)) });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  const vsync = 1000 / 60;
  let k = 1;
  while (h.titleStamps.length < 6) { await h.poll(Math.trunc(1000 + k * vsync)); k += 1; }
  phase = 1;
  while (h.titleStamps.length < 7) { await h.poll(Math.trunc(1000 + k * vsync)); k += 1; }
  const floorDeadline = h.c.frameLoop.nativeTimer.deadline;
  phase = 2;
  const startIdx = h.titleStamps.length;
  const stallStart = floorDeadline + 120;
  for (let i = 0; i < 40; i += 1) { await h.poll(Math.trunc(stallStart + i * vsync)); }
  const stamps = h.titleStamps.slice(startIdx);
  const dts = stamps.slice(1).map((s, idx) => s - stamps[idx]);
  assert.ok(dts.length >= 8, `expected post-stall stamps, got ${JSON.stringify(stamps)}`);
  // First post-stall interval is the single recovery frame (~33 ms); the
  // next must already be back at the 50 ms period, not a 30 FPS burst.
  assert.ok(dts[1] >= 40 && dts[1] <= 60,
    `post-stall second interval ${dts[1]} ms must be ~50 ms (recovered), not ~33 ms (runaway burst); dts=${JSON.stringify(dts)}`);
  assert.ok(dts[2] >= 40 && dts[2] <= 60,
    `post-stall third interval ${dts[2]} ms must be ~50 ms; dts=${JSON.stringify(dts)}`);
});

// S18-01 (round 25, review round 6): below ~38 Hz the poll-lattice
// estimator has no measurement (pollMs=0), so a one-vsync-late admission
// (25-33 ms) is an ordinary floor, not a stall; the floor classification
// uses the same one-period budget as the carry guard. The native rule
// (MyTimer_setTimerAfterPaint 0x56778, timerLoop 0x690ec) plus Approved
// ROP1-B266 keep mean max(50,work+30).
test('S18-01: period-50 carry survives one-vsync-late admission below 40 Hz', async () => {
  for (const { hz, seq, tol } of [
    { hz: 30, seq: [5, 22], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 24], tol: 0.5 },
    { hz: 30, seq: [5, 45], tol: 0.5 },
    { hz: 30, seq: [10, 40], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 25], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 5, 5, 5, 5, 31], tol: 0.5 },
    { hz: 25, seq: [5, 50], tol: 0.5 },
  ]) {
    const { mean, tail } = await measureCadence({ hz, workAt: i => seq[i % seq.length] });
    const target = seq.reduce((sum, w) => sum + Math.max(50, w + 30), 0) / seq.length;
    assert.ok(Math.abs(mean - target) <= tol,
      `${hz} Hz [${seq.join(',')}]: mean ${mean.toFixed(2)} ms must be within ${tol} ms of ${target.toFixed(2)} ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const prevWork = seq[(40 + i - 1) % seq.length];
      const rest = tail[i].stamp - (tail[i - 1].stamp + prevWork);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

// S18-01 (round 25, review round 6): a single dropped 60 Hz vsync must
// not break the pace chain either. Losing one vsync (1 of 13/29) delays
// one admission by ~16.7 ms, inside the period-50 budget.
test('S18-01: a single dropped 60 Hz vsync does not break the pace chain', async () => {
  for (const dropEvery of [29, 13]) {
    const { mean } = await measureCadenceWithDrop({ hz: 60, workMs: 25, dropEvery });
    assert.ok(Math.abs(mean - 55) <= 0.5,
      `60 Hz work=25 drop/1of${dropEvery}: mean ${mean.toFixed(2)} ms must be within 0.5 ms of 55.00 ms`);
  }
});

// S18-01 (round 25, review round 7): the pace boundary must not lag more
// than one period behind. At 60 Hz with work=31 the rAF lattice has no
// vsync in (work+20, work+30] after the start, so every slow frame is one
// vsync late against its deadline and the pace debt grows; without the
// one-period bound, light frames after the run burst at ~33 ms for seconds
// (61 of the next 100 frames under 45 ms). The APK re-arm reads only the
// current callback start and the period (MyTimer_setTimerAfterPaint
// 0x56778..0x567ec), so it never catches up.
async function measureSyncLongRun({ hz = 60, slowFrames = 180, slowWork = 31, lightWork = 5, lightFrames = 100 }) {
  const workOf = i => (i < slowFrames ? slowWork : lightWork);
  const h = createPaceHost({ workMs: 0, workAt: workOf });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  const iv = 1000 / hz;
  let k = Math.floor(1050 / iv) + 1;
  const total = slowFrames + lightFrames;
  let guard = 0;
  while (h.titleStamps.length < total && guard < 200000) {
    guard += 1;
    const t = Math.trunc(k * iv); k += 1;
    const n = h.titleStamps.length;
    if (n > 0 && t < h.titleStamps[n - 1] + workOf(n - 1)) continue;
    await h.poll(t);
  }
  const s = h.titleStamps.slice(slowFrames);
  const ints = s.slice(1).map((v, i) => v - s[i]);
  return { avg: ints.reduce((a, b) => a + b, 0) / ints.length, under45: ints.filter(v => v < 45).length };
}

test('S18-01: a long slow run does not burst light frames at ~33 ms', async () => {
  const { avg, under45 } = await measureSyncLongRun({});
  assert.ok(avg >= 48, `60 Hz: 100 light frames after 180 frames of work 31 average ${avg.toFixed(2)} ms (must be >= 48)`);
  assert.ok(under45 <= 5, `60 Hz: ${under45} of the 100 light frames after the slow run are under 45 ms (must be <= 5)`);
});

// S18-01 (round 25, review fix): a mid-callback period switch (55 -> 50
// inside the paint) must break the pace chain. prevPaceSamePeriod is
// captured at admit() before the switch, so without the
// admittedPeriod === timer.period guard the 55 ms floor leaked a
// b266Pace=true chain for period 50.
test('S18-01: a mid-callback 55->50 switch breaks the pace chain', async () => {
  let cbCount = 0;
  const h = createPaceHost({
    workAt: () => {
      cbCount += 1;
      if (cbCount === 1) return 30;
      if (cbCount === 2) { h.c.frameLoop.nativeTimer.period = 50; return 5; }
      return 5;
    },
  });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  const afterFloor = h.c.frameLoop.nativeTimer;
  assert.equal(afterFloor.b266Pace, true, 'the 55 ms true floor arms the pace chain');
  assert.equal(afterFloor.paceDeadline, 1060, '55 ms floor carries pace 1000 + max(55,60) = 1060');
  await h.poll(1060);
  const afterSwitch = h.c.frameLoop.nativeTimer;
  assert.equal(afterSwitch.paceDeadline, null, 'the 55->50 switch clears the 55 ms pace boundary instead of leaking it');
  assert.equal(afterSwitch.b266Pace, false, 'the 55->50 switch does not start a period-50 pace chain');
});

// S18-01 (round 25, review round 8): the same switch inside a true-floor
// callback must also break the chain on the b266WorkFloor path, so the new
// period never repays the old period's pace debt.
// Native: MyTimer_setTimerAfterPaint 0x56778 delay = max(30, period - work),
// MC_knlSetTimer 0x62104 due = completion + delay. No state survives frames.
test('S18-01: a floor-callback 55->50 switch does not leak pace into period 50', async () => {
  let n = 0;
  const h = createPaceHost({
    workAt: () => {
      n += 1;
      if (n === 4) {
        h.c.frameLoop.nativeTimer.period = 50;
        return 30;
      }
      return n <= 3 ? 30 : 5;
    },
  });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  const iv = 1000 / 60;
  let k = 60;
  let afterSwitch = null;
  let guard = 0;
  while (h.titleStamps.length < 12 && guard < 10000) {
    guard += 1;
    const t = Math.trunc(k * iv);
    k += 1;
    const before = h.titleStamps.length;
    await h.poll(t);
    if (h.titleStamps.length === 4 && before === 3) {
      afterSwitch = { ...h.c.frameLoop.nativeTimer };
    }
  }
  assert.ok(afterSwitch !== null, 'the switching floor must paint');
  assert.equal(afterSwitch.period, 50);
  assert.equal(afterSwitch.paceDeadline, afterSwitch.deadline,
    `floor switch: pace ${afterSwitch.paceDeadline} must equal deadline ${afterSwitch.deadline}, not the old chain`);
  // Light period-50 frames can never run faster than work 5 + 45 - 10 = 40 ms
  // (timerLoop 0x6913c early window); the leaked chain produced 33/34 ms.
  const s = h.titleStamps.slice(3);
  const ints = s.slice(1).map((v, i) => v - s[i]);
  assert.deepEqual(ints.slice(0, 3), [66, 50, 50],
    `floor switch: next intervals ${ints.slice(0, 3).join(',')} must be 66,50,50, not 66,34,50`);
});

// S18-01 (round 25, review round 8): a Show admission is the same break --
// a floor armed from a Show must start from its own start, not from the
// pace it carried before the hide.
test('S18-01: a Show-admission floor does not repay the pre-hide pace', async () => {
  const h = createPaceHost({ workMs: 30 });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  // Simulate resumeTimerAfterAppShow: deadline pushed out, Show admission
  // flagged, but the stale pace boundary is still on the timer.
  h.c.frameLoop.nativeTimer.deadline = 1200;
  h.c.frameLoop.nativeTimer.paceDeadline = 1060;
  h.c.frameLoop.nativeTimer.b266Pace = true;
  h.c.frameLoop.nativeTimer.pacePeriod = 50;
  h.c.frameLoop.nativeTimer.showAdmission = true;
  await h.poll(1200);
  const t = h.c.frameLoop.nativeTimer;
  assert.equal(t.paceDeadline, t.deadline,
    `Show floor: pace ${t.paceDeadline} must equal deadline ${t.deadline}, not 1060 + 60`);
});
