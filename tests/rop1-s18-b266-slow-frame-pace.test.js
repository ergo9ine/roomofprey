import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - MyTimer_setTimerAfterPaint 0x56778: delay = max(30, period - work),
//   MC_knlSetTimer due = completion + 30.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10, admits iff
//   now + 10 > due (strict), so a floor frame starts at completion + 20.
// - timerCB 0x56874 stores the callback start (0x5687c/0x56890).
// Approved ROP1-B266 (S18-01, round 25): slow frames keep the intended
// schedule on average: the long-run period is max(period, work + 30) on the
// ROP1-B133 pace grid instead of the early-window shortcut, and no frame
// starts before work end + 20.

const PERIOD_BY_FPS = Object.freeze({ 18: 55, 22: 45 });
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
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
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
        const paint = h.paints.at(-1);
        delivered.push({ stamp: paint.stamp, completion: paint.stamp + paint.work });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `fps=${fps} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

test('ROP1-B266: slow frames keep max(period,work+30) over 60+ frames', async () => {
  const cells = [
    { fps: 18, hz: 60, work: 26 },
    { fps: 22, hz: 120, work: 16 },
    { fps: 22, hz: 240, work: 16 },
  ];
  for (const { fps, hz, work } of cells) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    const target = Math.max(result.period, work + 30);
    assert.ok(Math.abs(result.meanMs - target) <= 1,
      `fps=${fps} hz=${hz} work=${work}: mean ${result.meanMs.toFixed(2)} ms must be within 1 ms of max(period,work+30)=${target} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const rest = result.delivered[i].stamp - result.delivered[i - 1].completion;
      assert.ok(rest >= 20, `fps=${fps} hz=${hz} work=${work} frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: heavy and over-period work keep max(period,work+30)', async () => {
  // MyTimer_setTimerAfterPaint 0x56778 delay = max(30, period-work); a period-20
  // frame (work 37 at period 45) is a true floor with target 67, not the
  // old stalled alternation (74.90). Work >= period (60 at period 55, target
  // 90) is a true floor too, not the APK look-ahead (83.33).
  for (const { fps, hz, work } of [
    { fps: 22, hz: 60, work: 37 },
    { fps: 18, hz: 60, work: 46 },
    { fps: 18, hz: 120, work: 50 },
    { fps: 18, hz: 120, work: 60 },
  ]) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    const target = Math.max(result.period, work + 30);
    assert.ok(Math.abs(result.meanMs - target) <= 1,
      `fps=${fps} hz=${hz} work=${work}: mean ${result.meanMs.toFixed(2)} ms must be within 1 ms of max(period,work+30)=${target} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const rest = result.delivered[i].stamp - result.delivered[i - 1].completion;
      assert.ok(rest >= 20, `fps=${fps} hz=${hz} work=${work} frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: normal-work cells keep the approved period', async () => {
  for (const { fps, hz, work } of [
    { fps: 18, hz: 60, work: 10 },
    { fps: 22, hz: 120, work: 8 },
    { fps: 22, hz: 144, work: 10 },
  ]) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    assert.ok(Math.abs(result.meanMs - result.period) <= 0.8,
      `fps=${fps} hz=${hz} work=${work}: normal mean ${result.meanMs.toFixed(2)} ms must stay at period ${result.period} ms`);
  }
});
