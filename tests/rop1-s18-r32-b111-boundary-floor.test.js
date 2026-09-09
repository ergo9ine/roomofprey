// S18-R32-04: Approved ROP1-B111 pacing loses the selected speed for
// 13-25 ms frames: a grid-only clamp was treated as the native 30 ms floor.
//
// Native evidence (libroomofprey1.arm32), re-derived this session:
// - MyTimer_setFrameRate 0x566e8: 0x56700 mov r0,#0x3e8 (1000), bl 0x6b490,
//   0x56710 strd -> [timer+8], so period = 1000 / fps (22 -> 45, 18 -> 55).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion, work =
//   now - start (0x56794..0x567a8), delay = period - work, and 0x567dc
//   cmp r6,#0x1e / 0x567e4 mov r6,#0x1e clamps delay to 30 ONLY when that
//   own delay is below 30; then MC_knlSetTimer 0x620cc stores due = now +
//   delay (0x62104..0x62128).
// - MIDASKernelManager::timerLoop 0x690ec admits iff now + 10 > due,
//   strict (0x6913c..0x69224).
// The native 30 ms floor therefore binds only when the owner's own delay
// (period - work) is < 30; a boundary-only clamp (own >= 30) keeps the
// grid boundary. Expected rates: 60 Hz period 45 work 13 -> 22.2 fps
// (boundary, own 32); 30 Hz periods 45/55/50 keep their own rate for work
// up to the native floor (own == 30, e.g. period 50 work 20); true floors
// are unchanged (60 Hz period 45 work 25 -> 18.2 fps, own 20).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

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
        id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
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

  const c = hostContext(['setGameFps', 'frameLoop', 'nextTickAnchor', 'gameStep'], {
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

async function measurePace({ period, hz, work, frames = 120 }) {
  const h = createPaceHost({ workAt: () => work });
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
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
        delivered.push({ stamp: h.paints.at(-1).stamp });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `period=${period} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const tail = intervals.slice(20);
  return tail.reduce((sum, v) => sum + v, 0) / tail.length;
}

// Boundary-only clamps (own delay >= 30) used to fall to 20/15 fps — the
// APK behaviour Approved ROP1-B111 corrects.
const BOUNDARY_CELLS = [
  [60, 45, 13, 45], // 22.2 fps (own 32)
  [30, 45, 13, 45],
  [30, 45, 15, 45],
  [30, 55, 13.5, 55], // 18.2 fps (own 41.5)
  [30, 55, 20, 55],
  [30, 50, 13.5, 50], // 20 fps title/menu/notebook owners (own 36.5)
  [30, 50, 20, 50], // own exactly 30
  [24, 50, 15, 50], // low cadence, no lattice, no pace chain: one poll late must still keep its boundary
  [25, 50, 15, 50], // own 35: the 25 ms stall budget must not bind this boundary-only frame
];

for (const [hz, period, work, expected] of BOUNDARY_CELLS) {
  test(`S18-R32-04: hz=${hz} period=${period} work=${work} keeps the ${expected} ms rate (own delay ${period - work} >= 30)`, async () => {
    const meanMs = await measurePace({ period, hz, work });
    assert.ok(
      Math.abs(meanMs - expected) <= 1.0,
      `hz=${hz} period=${period} work=${work}: mean ${meanMs.toFixed(2)} ms must stay at ${expected} ms`,
    );
  });
}

// True floors (own delay < 30) keep the completion+30 floor mean
// max(period, work+30): unchanged.
const FLOOR_CELLS = [
  [60, 45, 25, 55], // 18.2 fps
  [60, 45, 20, 50], // own 25: floor mean max(45,50)=50
  [30, 50, 25, 66.6667], // lattice floor (every-second-poll)
];

for (const [hz, period, work, expected] of FLOOR_CELLS) {
  test(`S18-R32-04 (floor control): hz=${hz} period=${period} work=${work} keeps the ${expected} ms true-floor mean (own delay ${period - work} < 30)`, async () => {
    const meanMs = await measurePace({ period, hz, work });
    assert.ok(
      Math.abs(meanMs - expected) <= 2,
      `hz=${hz} period=${period} work=${work}: mean ${meanMs.toFixed(2)} ms must stay at ${expected} ms`,
    );
  });
}

// S18-R32-04 round 2: MyTimer_setTimerAfterPaint 0x567ac..0x567e8 clamps to
// 30 only when own period - work is < 30, on every grid, including a
// low-cadence period-50 owner with an active pace chain. A single true-floor
// frame (work 22) must not lock the owner to the completion+30 floor: the
// next boundary-only frames keep the carried pace boundary (b266PaceBase+50)
// with no floorDeadline, so the mean returns to 50 ms.
async function measurePaceWithSpike({ period, hz, baseWork, spikeWork, spikeIndex, frames = 400 }) {
  const workAt = idx => (idx === spikeIndex ? spikeWork : baseWork);
  const h = createPaceHost({ workAt });
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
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
        delivered.push(h.paints.at(-1).stamp);
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `spike: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i] - delivered[i - 1]);
  const after = intervals.slice(spikeIndex + 5);
  return after.reduce((s, v) => s + v, 0) / after.length;
}

test('S18-R32-04 round 2: 30 Hz period 50 work 15 with one 22 ms frame recovers to 50 ms (isolated floor averages max(50,work+30))', async () => {
  const meanMs = await measurePaceWithSpike({ period: 50, hz: 30, baseWork: 15, spikeWork: 22, spikeIndex: 40 });
  assert.ok(
    Math.abs(meanMs - 50) <= 1,
    `30 Hz p50 spike: mean after spike ${meanMs.toFixed(2)} ms must stay at 50 ms (the native boundary rule)`,
  );
});
