import { readRop1HostFile } from '../../helpers/rop1-host-test-harness.js';
// Consolidated unit suite (4 source files): tests/unit/rop1/rop1-browser-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { buildSlateDrawList } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { WALL_CROP } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { paintNativeAlphaRect } from '../../../src/platform/classic/native-alpha.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { groupChildren, loadManifest, rgb565Of, stripPngTrns } from '../../../src/resources/assets.js';
import { createOptionsMenu, OPTION_DEFAULTS, OPTION_FPS, optionsKey } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readPack1ApkMember } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createS14Browser } from '../../helpers/rop1-s14-browser.js';
import {
  createRop1FlatView,
  createRop1HostContext,
  disposeRop1HostContext,
  settle,
} from '../../helpers/rop1-host-test-harness.js';
import { frameBrowser } from '../../helpers/s21-frame-browser.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s19-v01-game-speed-work-floor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-v01-game-speed-work-floor", async () => {
// Native evidence (libroomofprey1.arm32):
// - timerCB 0x56874:
//   0x5687c bl 0x620bc (MC_knlCurrentTime) -> 0x56890 strd r0,r1,[MyTimer] (MyTimer.start = callbackStart);
//   0x56894 bl MainFrame_Process; 0x56898 bl MainFrame_Render; 0x568c4 flush;
//   0x568c8 bl CheckPlayBGM; 0x568d0 bl MyTimer_setTimerAfterPaint.
//   Native start-to-due = work + max(30, period - work) = period for any work <= period - 30
//   (<= 25 ms at default speed 3 = 55 ms; <= 15 ms at speed 4 = 45 ms).
// - MyTimer_setTimerAfterPaint 0x56778:
//   0x56780 bl 0x620bc (completed); 0x56794 ldrd start,[MyTimer];
//   0x56798..0x5679c elapsed = completed - start (callback's own work only, excluding poll lateness);
//   0x567a0..0x567a8 rawDelay = MyTimer.period - elapsed;
//   0x567b0 blt 0x567e4 / 0x567dc cmp r6,#0x1e / 0x567e4 mov r6,#0x1e -> delay = max(30, rawDelay);
//   0x567d0 bl 0x620cc (MC_knlSetTimer).
// - MC_knlSetTimer 0x620cc:
//   0x62104 bl 0x690b8 (MIDASKernelManager::currentTime -> armNow);
//   0x62114..0x62128 timer.due = armNow + delay.
// - MIDASKernelManager::timerLoop (_ZN18MIDASKernelManager9timerLoopEv) 0x690ec:
//   0x69100 mov r6,#10; 0x69130..0x69138 now > due admits; 0x6913c adds r0,r0,#10 / 0x69140 adc;
//   0x69144..0x69224 admits iff (now + 10) > due (strict unsigned 64-bit; equality waits).
// - OptionMenu_SetValue 0x5af54 (case 3 at 0x5af84..0x5af94):
//   indexes _iOptionSpeed 0x77f08 = [6, 10, 14, 18, 22] -> MyTimer_changeDefaultFps 0x56720 /
//   MyTimer_setFrameRate 0x566e8 -> periods [166, 100, 71, 55, 45] ms.

const root = resolve(__TESTS_DIR, '..');
const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));
const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createOpeningCadenceHost({ pack = 1, readCost = 0 } = {}) {
  let clock = 0;
  let workMs = 0;
  let menuOpen = false;
  const gameStamps = [];
  const menuStamps = [];
  const titleStamps = [];

  const session = new GameSession({
    gamePack: { id: pack },
    mapsJson,
    spritesJson,
    imageDimensions: {},
  });
  trackNativeNotebookColor(session);
  session.startNewGame({ deferLoader: true });

  const c = createRop1HostContext({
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
    screen: 'game',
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
    setBgmEnabled(on) { c.bgmEnabled = on; return on; },
    previewMenuSound() {},
    stopBgmPlayback() {},
    commitOptionsTransaction(values) {
      c.applyOptionsLive(values);
      return { ok: true };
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
    isRoomIdle,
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
    dialogueKeyOf: snap => (snap?.dialogue ? `${snap.mapId}:${snap.dialogue.speaker ?? ''}:${snap.dialogue.text ?? ''}` : null),
    tickDialogueReveal: () => false,
    mapTitleText: () => '',
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    pageIndex: 0,
    pagesCache: { key: null, pages: [] },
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
    lastMapId: null,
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
    drawTitle: () => {
      titleStamps.push(Math.trunc(clock));
      clock += workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(Math.trunc(clock));
      clock += workMs;
      return Promise.resolve('painted');
    },
    renderGame: () => {
      (menuOpen ? menuStamps : gameStamps).push(Math.trunc(clock));
      clock += workMs;
      return Promise.resolve('painted');
    },
  });

  return {
    c,
    session,
    gameStamps,
    menuStamps,
    titleStamps,
    setWork(w) { workMs = w; },
    setClock(t) { clock = t; },
    getClock() { return clock; },
    dispose() { disposeRop1HostContext(c); },
    async poll(t) {
      clock = t;
      c.frameLoop(t);
      await settle();
    },
  };
}

function selectOptionSpeed(c, targetIndex) {
  c.applyOptionsLive([...OPTION_DEFAULTS]);
  let state = createOptionsMenu({
    options: [...OPTION_DEFAULTS],
    endings: [0, 0, 0],
    phase: 'nogame',
    selectedRow: 3,
  });
  while (state.values[3] !== targetIndex) {
    const step = optionsKey(state, -4);
    state = step.state;
    c.runOptionIntents(state, step.effect.intents);
  }
  assert.equal(c.gameTickMs, OPTION_FPS_PERIODS[targetIndex]);
}

function meanIntervalMs(stamps) {
  assert.ok(stamps.length >= 20, `expected >= 20 frames, got ${stamps.length}`);
  return (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
}

function cadenceHostFactory(t) {
  const hosts = [];
  t.after(() => {
    for (const h of hosts) h.dispose();
  });
  return (options) => {
    const h = createOpeningCadenceHost(options);
    hosts.push(h);
    return h;
  };
}

test('S19-V01: 60 Hz work 0/10/15/20/25 ms through shipped opening sequence keeps native start-to-start at speeds 3 and 4 and leaves speeds 0-2 unchanged', async (t) => {
  const newHost = cadenceHostFactory(t);
  const vsyncMs = 1000 / 60;
  const works = [0, 10, 15, 20, 25];

  for (const phase of [0, 0.35]) {
    const results = new Map();
    for (let speedIdx = 0; speedIdx < OPTION_FPS.length; speedIdx += 1) {
      const byWork = new Map();
      for (const workMs of works) {
        const h = newHost({ pack: 1 });
        selectOptionSpeed(h.c, speedIdx);
        h.setWork(workMs);
        // Fresh new-game opening begins on loader6 (50 ms menu cadence), then
        // LoadFrame_Finalize 0x4d694 installs MyTimer_setFrameRateDefault (gameTickMs)
        // as map 105 opening sequence begins.
        const anchor = Math.trunc(1000 + phase * vsyncMs);
        h.c.frameLoop.nativeTimer = {
          period: 50,
          deadline: anchor + 30,
          showAdmission: true,
          busy: false,
          epoch: 0,
        };
        for (let k = 1; k <= 480; k += 1) {
          await h.poll(Math.trunc(1000 + phase * vsyncMs + k * vsyncMs));
        }
        assert.equal(h.session.pendingLoader, null, 'loader6 initialized into opening map');
        assert.equal(h.session.mapId, 105, 'opening sequence is running on map 105');
        assert.equal(h.c.frameLoop.nativeTimer.period, OPTION_FPS_PERIODS[speedIdx]);
        // Measure steady-state opening cadence after the initial loader6 frame.
        const steady = h.gameStamps.slice(1);
        byWork.set(workMs, meanIntervalMs(steady));
      }
      results.set(speedIdx, byWork);
    }

    // Speeds 0-2 (166, 100, 71 ms): work 0..25 ms stays at the native period, unchanged.
    for (const [speedIdx, expected] of [[0, 166], [1, 100], [2, 71]]) {
      const byWork = results.get(speedIdx);
      const baseZero = byWork.get(0);
      for (const workMs of works) {
        const mean = byWork.get(workMs);
        assert.ok(
          Math.abs(mean - expected) <= 0.8,
          `phase=${phase} speed=${speedIdx} (${expected}ms) work=${workMs}ms: expected ~${expected}ms, got ${mean.toFixed(2)}ms`,
        );
        assert.ok(
          Math.abs(mean - baseZero) <= 0.4,
          `phase=${phase} speed=${speedIdx} work=${workMs}ms drifted from work=0ms (${baseZero.toFixed(2)} -> ${mean.toFixed(2)})`,
        );
      }
    }

    // Speed 3 (default 18 fps, period 55 ms): the approved ROP1-B111 due
    // boundary keeps 0/10/15/20 ms work at ~55.0 ms. With 25 ms work the
    // callback owns exactly 30 ms, so MyTimer_setTimerAfterPaint
    // 0x567dc..0x567e8's 30 ms completion floor (S18-W01) forces the deadline
    // to completion + 30 on every late 60 Hz poll; timerLoop 0x6913c..0x69224
    // fires at strict now + 10 > due, producing the 50/50/50/66 ms poll
    // pattern (~54.1 ms mean) instead of the dropped-floor 58.3 ms.
    for (const workMs of works) {
      const mean = results.get(3).get(workMs);
      const lo = workMs === 25 ? 53.6 : 54.4;
      assert.ok(
        mean >= lo && mean <= 55.6,
        `phase=${phase} speed=3 (55ms) work=${workMs}ms: expected ~${workMs === 25 ? '54.1' : '55.0'}ms start-to-start, got ${mean.toFixed(2)}ms`,
      );
    }

    // Speed 4 (22 fps, period 45 ms):
    // - work 0/10/15 ms (own work leaves >= 30 ms): approved ROP1-B111
    //   boundary pacing keeps ~45 ms at 60 Hz. Work 15 used to collapse to
    //   ~50 ms because the grid-only clamp was treated as the native 30 ms
    //   floor; S18-R32-04 keeps the pace boundary instead.
    // - work 20/25 ms (own leaves < 30 ms, true floor): Approved ROP1-B266
    //   keeps max(45,work+30) => 50.0 / 55.0 ms instead of the APK early window.
    for (const workMs of [0, 10, 15]) {
      const mean = results.get(4).get(workMs);
      assert.ok(
        mean >= 44.4 && mean <= 45.6,
        `phase=${phase} speed=4 (45ms) work=${workMs}ms: expected ~45.0ms start-to-start, got ${mean.toFixed(2)}ms`,
      );
    }
    for (const workMs of [20]) {
      const mean = results.get(4).get(workMs);
      assert.ok(
        mean >= 49.4 && mean <= 50.6,
        `phase=${phase} speed=4 (45ms) floor-clamped work=${workMs}ms: expected ~50.0ms at 60 Hz (not 66.7ms), got ${mean.toFixed(2)}ms`,
      );
    }
    {
      const mean = results.get(4).get(25);
      assert.ok(
        mean >= 54.4 && mean <= 55.6,
        `phase=${phase} speed=4 (45ms) work=25ms: expected ~55.0ms (ROP1-B266 max(45,55)), got ${mean.toFixed(2)}ms`,
      );
    }
  }
});

test('S19-V01: non-50 floor-clamped re-arms preserve armNow + 30 floor and strict now + 10 > due while non-floor late polls keep B111 due boundary', async (t) => {
  const newHost = cadenceHostFactory(t);
  // 1. A non-floor late poll keeps the Approved ROP1-B111 due boundary.
  //    At period = 55 ms, prevDeadline = 1055, poll at 1067 (12 ms late) with work = 10 ms:
  //    rawDelay = 55 - (1077 - 1055) = 33 >= 30, so the due boundary remains
  //    1055 + 55 = 1110, floorDeadline stays null, and gameplay waits until 1110.
  {
    const h = newHost({ pack: 1 });
    selectOptionSpeed(h.c, 3);
    await h.poll(1000); // initialize loader6 -> map 105, period becomes 55
    assert.equal(h.c.frameLoop.nativeTimer.period, 55);
    h.c.frameLoop.nativeTimer.deadline = 1055;
    h.c.frameLoop.nativeTimer.floorDeadline = null;
    h.setWork(10);
    await h.poll(1067); // 12 ms late poll + 10 ms own work -> completed = 1077
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1110, 'B111 due boundary 1055 + 55 = 1110 kept without counting poll lateness as work');
    assert.equal(timer.floorDeadline, null, 'rawDelay 33 ms >= 30 does not mark floorDeadline');
    const before = h.gameStamps.length;
    await h.poll(1101);
    await h.poll(1109);
    assert.equal(h.gameStamps.length, before, 'Approved ROP1-B111 non-floor due boundary waits until 1110');
    await h.poll(1110);
    assert.equal(h.gameStamps.length, before + 1, 'admits at due boundary 1110');
  }

  // 1b. S18-R32-04: the same 12 ms late poll with 20 ms own work has own
  //     delay 55 - 20 = 35 (>= 30, not a native floor) although the grid
  //     remainder is only 55 - (1087 - 1055) = 23, so the frame keeps the
  //     next pace boundary 1110 (no completion+30 floor, no +10 window) and
  //     admits there; the old completion+30 floor was the defect.
  {
    const h = newHost({ pack: 1 });
    selectOptionSpeed(h.c, 3);
    await h.poll(1000);
    assert.equal(h.c.frameLoop.nativeTimer.period, 55);
    h.c.frameLoop.nativeTimer.deadline = 1055;
    h.c.frameLoop.nativeTimer.floorDeadline = null;
    h.setWork(20);
    await h.poll(1067); // 12 ms late poll + 20 ms own work -> completed = 1087
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1110, 'boundary keeps the pace boundary 1055 + 55 = 1110');
    assert.equal(timer.floorDeadline, null, 'no completion-floor re-arm for a boundary-only clamp');
    const before = h.gameStamps.length;
    await h.poll(1109);
    assert.equal(h.gameStamps.length, before, 'boundary deadline 1110 waits at 1109');
    await h.poll(1110);
    assert.equal(h.gameStamps.length, before + 1, 'boundary deadline admits at 1110');
  }

  // 2. When callback's own work > period - 30, MC_knlSetTimer 0x62104 armNow + 30 floor applies
  //    and timerLoop 0x6913c..0x69224 admits strictly at now + 10 > due (due - 10 waits, due - 9 admits),
  //    without stacking halfPollTol on top of 10 ms.
  for (let speedIdx = 0; speedIdx < OPTION_FPS.length; speedIdx += 1) {
    const period = OPTION_FPS_PERIODS[speedIdx];
    const h = newHost({ pack: 1, readCost: 0.5 });
    selectOptionSpeed(h.c, speedIdx);
    await h.poll(1000); // initialize loader6 -> map 105, period = gameTickMs
    const timer = h.c.frameLoop.nativeTimer;
    timer.deadline = 2000;
    timer.floorDeadline = null;
    // Warm 60 Hz poll lattice so halfPollTol > 0.
    await h.poll(1967);
    await h.poll(1983);
    const heavyWork = period - 20; // ownRawDelay = 20 < 30 -> floor-clamped for every speed
    h.setWork(heavyWork);
    const before = h.gameStamps.length;
    await h.poll(2000);
    assert.equal(h.gameStamps.length, before + 1);
    // With readCost = 0.5: poll entry=2000.0, callbackStart=2000 (clock->2001.0),
    // renderGame adds heavyWork (clock->2001+heavyWork), completed=2001+heavyWork (clock->2001.5+heavyWork),
    // armNow=Math.trunc(2001.5+heavyWork)=2001+heavyWork; also test fractional 2000.5 below.
    assert.ok(timer.deadline >= 2000 + heavyWork + 30, `speed=${speedIdx}: deadline clears completion/arm + 30`);
    assert.equal(timer.floorDeadline, timer.deadline, `speed=${speedIdx}: floorDeadline marks work-floor reservation`);
    const due = timer.deadline;
    await h.poll(due - 15);
    assert.equal(h.gameStamps.length, before + 1, `speed=${speedIdx}: due - 15 waits (no 10 + halfPollTol stacking)`);
    await h.poll(due - 10);
    assert.equal(h.gameStamps.length, before + 1, `speed=${speedIdx}: due - 10 (equality now + 10 === due) waits`);
    await h.poll(due - 9);
    assert.equal(h.gameStamps.length, before + 2, `speed=${speedIdx}: due - 9 (now + 10 > due) admits`);
  }

  // 3. Advancing armNow sample (completed=3030, armNow=3031 -> due=3061): due - 10 (3051) waits, due - 9 (3052) admits.
  {
    const h = newHost({ pack: 1, readCost: 0.5 });
    selectOptionSpeed(h.c, 3); // period = 55 ms
    await h.poll(1000);
    const timer = h.c.frameLoop.nativeTimer;
    timer.deadline = 3000;
    timer.floorDeadline = null;
    h.setWork(29); // callbackStart=3000 (clock 3000.7->3001.2), +29 -> completed=Math.trunc(3030.2)=3030, armNow=Math.trunc(3030.7)=3030; use 3000.8:
    // At 3000.8: now=3000 (3001.3), callbackStart=3001 (3001.8), +29 -> completed=Math.trunc(3030.8)=3030 (3031.3), armNow=Math.trunc(3031.3)=3031!
    const before = h.gameStamps.length;
    await h.poll(3000.8);
    assert.equal(h.gameStamps.length, before + 1);
    assert.equal(timer.deadline, 3061, 'MC_knlSetTimer 0x62104 re-samples armNow=3031 so due=3061 (completed=3030 + 31)');
    await h.poll(3051);
    assert.equal(h.gameStamps.length, before + 1, '3051 (due - 10) waits under strict equality and armNow floor');
    await h.poll(3052);
    assert.equal(h.gameStamps.length, before + 2, '3052 (due - 9) admits');
  }
});

test('S19-V01: floor-clamped game-period deadline stays early-admitted at strict now + 10 > due when commitNativeMenuOpen or backToTitle switches period to 50', async (t) => {
  const newHost = cadenceHostFactory(t);
  // GMenuFrame_Initialize 0x3b260 -> MyTimer_setFrameRateMenu 0x56760 -> MyTimer_setFrameRate 0x566e8
  // writes _mTimer+8 = 50 without touching the armed kernel timer due ([_mTimer+0x18]), and
  // MIDASKernelManager::timerLoop 0x6913c..0x69224 admits any armed timer at strict now + 10 > due.
  for (let speedIdx = 0; speedIdx < OPTION_FPS.length; speedIdx += 1) {
    const period = OPTION_FPS_PERIODS[speedIdx];
    for (const transition of ['commitNativeMenuOpen', 'backToTitle']) {
      const h = newHost({ pack: 1 });
      selectOptionSpeed(h.c, speedIdx);
      await h.poll(1000); // finalize loader6 -> map 105, timer.period = period
      const timer = h.c.frameLoop.nativeTimer;
      assert.equal(timer.period, period);
      timer.deadline = 2000;
      timer.floorDeadline = null;
      // Warm 60 Hz lattice so halfPollTol > 0 and verify 10 ms does not stack with halfPollTol.
      await h.poll(1967);
      await h.poll(1983);
      const heavyWork = period - 15; // ownRawDelay = 15 < 30 -> floor-clamped
      h.setWork(heavyWork);
      await h.poll(2000);
      const due = 2000 + heavyWork + 30;
      assert.equal(timer.deadline, due);
      assert.equal(timer.floorDeadline, due);
      assert.equal(timer.floorPeriod, period);

      h.setWork(2);
      h.setClock(2000 + heavyWork + 5);
      let targetStamps;
      if (transition === 'commitNativeMenuOpen') {
        assert.equal(h.c.commitNativeMenuOpen('options', false), true);
        assert.equal(h.c.nativeMenu.isOpen(), true);
        targetStamps = h.menuStamps;
      } else {
        h.c.backToTitle({ mainMenu: true });
        assert.equal(h.c.screen, 'title');
        targetStamps = h.titleStamps;
      }
      assert.equal(timer.period, 50, `${transition} sets period to 50`);
      assert.equal(timer.deadline, due, `${transition} retains the armed floor-clamped deadline`);

      await h.poll(due - 15);
      assert.equal(targetStamps.length, 0, `speed=${speedIdx} ${transition}: due - 15 waits (no 10 + halfPollTol stacking)`);
      await h.poll(due - 10);
      assert.equal(targetStamps.length, 0, `speed=${speedIdx} ${transition}: due - 10 (equality now + 10 === due) waits`);
      await h.poll(due - 9);
      assert.equal(targetStamps.length, 1, `speed=${speedIdx} ${transition}: due - 9 (now + 10 > due) admits`);
    }
  }
});

/* Serializable Pack-1 browser probe (installed through the host boot hook). */
function createS19CadenceProbe(c, view) {
  let extraWorkMs = 0;
  const api = c.api;
  const paintOwner = () => {
    const owner = api.paintOwner;
    return typeof owner === 'function' ? owner() : owner;
  };
  const isBusy = () => Boolean(
    api.pack1FrameDelivery?.busy
    || api.frameLoop?.nativeTimer?.busy
    || paintOwner()?.busy?.()
    || view.titlePaintBusy
  );
  const origRenderGame = api.renderGame;
  api.renderGame = function patchedRenderGame(...args) {
    if (view.screen === 'game' && view.session && !view.session.pendingLoader) {
      globalThis.s19Stamps.push(Math.trunc(globalThis.s19Time));
      if (extraWorkMs > 0) {
        globalThis.s19Time += extraWorkMs;
        globalThis.s19Wall += extraWorkMs;
      }
    }
    return origRenderGame.apply(this, args);
  };
  return {
    setExtraWork(ms) { extraWorkMs = ms; },
    prepareMainMenuAtSpeed(idx) {
      if (view.screen !== 'title' || view.titleMenu?.state?.view !== 'main') {
        api.backToTitle({ mainMenu: true });
      }
      return api.setGameFps(globalThis.OPTION_FPS[idx]);
    },
    resetStamps() { globalThis.s19Stamps.length = 0; },
    getStamps() { return [...globalThis.s19Stamps]; },
    state: () => ({
      screen: view.screen,
      busy: isBusy(),
      live: typeof api.pack1InputLive === 'function' ? api.pack1InputLive() : true,
      titleGateOpen: Boolean(view.titleMenu?.isTitleInputOpen?.()),
      titleView: view.titleMenu?.state?.view ?? null,
      pendingLoader: view.session?.pendingLoader ? { ...view.session.pendingLoader } : null,
      mapId: view.session?.mapId ?? null,
      period: api.frameLoop?.nativeTimer?.period ?? null,
      halt: view.halt ? String(view.halt.message ?? view.halt) : null,
    }),
    async stepRaf(targetTime) {
      globalThis.s19Time = targetTime;
      globalThis.s19Wall = 1_791_000_000_000 + Math.trunc(targetTime);
      const cbs = globalThis.s19Rafs.splice(0);
      for (const fn of cbs) fn(globalThis.s19Time);
      for (let g = 0; g < 5000 && isBusy(); g += 1) {
        await new Promise(r => { globalThis.setTimeout(r, 0); });
      }
    },
  };
}

test('S19-V01 browser: Chromium 60 Hz shipped new-game opening keeps native start-to-start at speeds 3 and 4 under 15 ms and 20 ms frame work', async t => {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');

  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));

  await page.addInitScript(() => {
    globalThis.s19Time = 100_000;
    globalThis.s19Wall = 1_791_000_100_000;
    globalThis.s19Stamps = [];
    globalThis.performance.now = () => globalThis.s19Time;
    globalThis.Date.now = () => globalThis.s19Wall;
    globalThis.s19Rafs = [];
    globalThis.requestAnimationFrame = fn => {
      globalThis.s19Rafs.push(fn);
      return globalThis.s19Rafs.length;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  await page.addInitScript(({ flatViewSrc, probeSrc }) => {
    const createRop1FlatView = eval('(' + flatViewSrc + ')');
    const createProbe = eval('(' + probeSrc + ')');
    globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
      const view = createRop1FlatView(c);
      globalThis.s19CadenceProbe = createProbe(c, view);
    };
    import('/src/packs/rop1/presentation/ui/native-secondary-menu.js')
      .then(module => { globalThis.OPTION_FPS = module.OPTION_FPS; })
      .catch(() => {});
  }, { flatViewSrc: createRop1FlatView.toString(), probeSrc: createS19CadenceProbe.toString() });

  await page.route('http://s19-cadence.test/**', async route => {
    const urlPath = new URL(route.request().url()).pathname;
    const file = urlPath === '/'
      ? resolve(root, 'public/index.html')
      : urlPath === '/tests/helpers/legacy-canvas2d-renderer.js'
        ? resolve(root, 'tests/helpers/legacy-canvas2d-renderer.js')
        : urlPath === '/tests/helpers/legacy-native-mask.js'
          ? resolve(root, 'tests/helpers/legacy-native-mask.js')
          : resolve(root, urlPath.startsWith('/src/') ? `.${urlPath}` : `public${urlPath}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    const body = readFileSync(file);
    const contentType = {
      '.js': 'text/javascript',
      '.html': 'text/html',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
    }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });

  await page.goto('http://s19-cadence.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => Boolean(globalThis.s19CadenceProbe) && Array.isArray(globalThis.OPTION_FPS),
    undefined,
    { polling: 10 },
  );

  let now = 100_000;
  for (let i = 0; i < 120; i += 1) {
    now += 60;
    await page.evaluate(ms => globalThis.s19CadenceProbe.stepRaf(ms), now);
    const st = await page.evaluate(() => globalThis.s19CadenceProbe.state());
    if (st.screen === 'title' && st.titleGateOpen && st.live && !st.busy) break;
  }

  async function pressAndPump(key, predicate) {
    await page.keyboard.press(key);
    for (let i = 0; i < 60; i += 1) {
      now += 60;
      await page.evaluate(ms => globalThis.s19CadenceProbe.stepRaf(ms), now);
      const st = await page.evaluate(() => globalThis.s19CadenceProbe.state());
      if (predicate(st)) return st;
    }
    throw new Error('timed out waiting for title transition');
  }

  // TitleFrame -> MenuFrame ('main').
  await pressAndPump('5', st => st.titleView === 'main' && !st.busy);
  assert.deepEqual(errors, []);

  async function startFreshOpeningAtSpeed(speedIdx) {
    const expectedPeriod = await page.evaluate(
      idx => globalThis.s19CadenceProbe.prepareMainMenuAtSpeed(idx),
      speedIdx,
    );
    for (let i = 0; i < 30; i += 1) {
      now += 60;
      await page.evaluate(ms => globalThis.s19CadenceProbe.stepRaf(ms), now);
      const st = await page.evaluate(() => globalThis.s19CadenceProbe.state());
      if (st.screen === 'title' && st.titleView === 'main' && !st.busy) break;
    }
    // MenuFrame ('main') -> NewGame ('new') -> NewGameSub confirm -> loader6 -> map 105.
    await pressAndPump('5', st => st.titleView === 'new' && !st.busy);
    await pressAndPump('5', st => st.titleView !== 'new' && !st.busy);
    await pressAndPump('5', st => st.screen === 'game' && !st.busy);
    now += 60;
    await page.evaluate(ms => globalThis.s19CadenceProbe.stepRaf(ms), now);
    const st = await page.evaluate(() => globalThis.s19CadenceProbe.state());
    assert.equal(st.screen, 'game');
    assert.equal(st.mapId, 105, 'entered map 105 opening sequence');
    assert.equal(st.period, expectedPeriod, 'LoadFrame_Finalize installed selected gameTickMs');
    return expectedPeriod;
  }

  async function measureBrowser60Hz(workMs) {
    await page.evaluate(w => {
      globalThis.s19CadenceProbe.setExtraWork(w);
      globalThis.s19CadenceProbe.resetStamps();
    }, workMs);
    const baseTime = now;
    const stamps = await page.evaluate(async t0 => {
      const vsync = 1000 / 60;
      for (let k = 1; k <= 180; k += 1) {
        await globalThis.s19CadenceProbe.stepRaf(t0 + k * vsync);
      }
      return globalThis.s19CadenceProbe.getStamps();
    }, baseTime);
    now = baseTime + 3000;
    return meanIntervalMs(stamps.slice(1));
  }

  // Speed 3 (default 55 ms) fresh opening: 0/15/20/25 ms work stays ~55 ms (not 58.3 or 66.7 ms).
  assert.equal(await startFreshOpeningAtSpeed(3), 55);
  for (const workMs of [0, 15, 20, 25]) {
    const mean = await measureBrowser60Hz(workMs);
    assert.ok(mean >= 54.3 && mean <= 55.7, `browser speed 3 work=${workMs}ms: expected ~55ms, got ${mean.toFixed(2)}ms`);
  }

  // Speed 4 (45 ms) fresh opening: 0/10/15 ms work stays ~45 ms; 20 ms is a
  // true floor so Approved ROP1-B266 keeps max(45,50) = ~50 ms; 25 ms keeps
  // max(45,55) = ~55 ms. Work 15 used to collapse to ~50 ms because the
  // grid-only clamp was treated as the native 30 ms floor (S18-R32-04).
  assert.equal(await startFreshOpeningAtSpeed(4), 45);
  for (const workMs of [0, 10, 15]) {
    const mean = await measureBrowser60Hz(workMs);
    assert.ok(mean >= 44.3 && mean <= 45.7, `browser speed 4 work=${workMs}ms: expected ~45ms, got ${mean.toFixed(2)}ms`);
  }
  for (const workMs of [20]) {
    const mean = await measureBrowser60Hz(workMs);
    assert.ok(mean >= 49.3 && mean <= 50.7, `browser speed 4 work=${workMs}ms: expected ~50ms, got ${mean.toFixed(2)}ms`);
  }
  {
    const mean = await measureBrowser60Hz(25);
    assert.ok(mean >= 54.3 && mean <= 55.7, `browser speed 4 work=25ms: expected ~55ms (ROP1-B266), got ${mean.toFixed(2)}ms`);
  }
  assert.deepEqual(errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-01-b142-packed-opaque-black.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-01-b142-packed-opaque-black", async () => {
/**
 * Approved ROP1-B142 (S20-01): Pack-1 packed (GBM, rgb565-indexed) images keep
 * only the first 0xF81F magenta palette slot transparent and draw genuine
 * RGB565 black (0x0000) palette entries as opaque black.
 *
 * Native evidence (libroomofprey1.arm32):
 * - GM_LoadImageResID (0x40d18): copies header + palette verbatim (@0x40df4)
 *   and rewrites only the first palette word == 0xF81F to 0 (0x40e08-0x40e54);
 *   any genuine 0x0000 palette word remains 0.
 * - Gbm_DrawGbmImg (0x3f094): calls the blitter at 0x8be34 with mode 0x10
 *   (@0x3f100), bound by GM_Initialize (0x3f548/0x3f570) to
 *   GM_DrawImageMirrorClip565 (0x467dc).
 * - GM_DrawImageMirrorClip565 (0x467dc): mode-0x10 8-bit loop (0x46a80-0x46a98)
 *   and mode-0x10 4-bit loop (0x46d48-0x46d7c) skip every palette word == 0.
 * - Callers: HF_DrawTextAnchorH3 (0x47b1c), GMenuFrame_drawCancel (0x3acc0),
 *   EventMgr_drawDnArrow (0x36114), and MiniGame_Render slate pieces.
 */

const ROOT = resolve(__TESTS_DIR, '..');
const apkBytes = readFileSync(resolve(ROOT, 'roomofprey1_64bit_v6.apk'));
const guestElf = readPack1ApkMember(apkBytes, 'assets/guest/libroomofprey1.arm32');
const vfsBytes = readPack1ApkMember(apkBytes, 'assets/data.vfs.mp3');
const manifest1 = loadManifest(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/manifest.json'), 'utf8')));

function djb2Hash(name) {
  let value = 5381;
  for (let i = 0; i < name.length; i += 1) {
    value = ((value * 33) + name.charCodeAt(i)) >>> 0;
  }
  return value;
}

function buildVfsMap(data) {
  const byHash = new Map();
  let offset = 0;
  while (offset < data.length) {
    const hash = data.readUInt32LE(offset);
    const size = data.readUInt32LE(offset + 4);
    byHash.set(hash, data.subarray(offset + 8, offset + 8 + size));
    offset += 8 + size;
  }
  return byHash;
}

const vfsByHash = buildVfsMap(vfsBytes);

function parseVfsGroup(payload) {
  for (const countWidth of [2, 4]) {
    if (payload.length < countWidth) continue;
    const count = countWidth === 2 ? payload.readUInt16LE(0) : payload.readUInt32LE(0);
    if (count < 1 || count > Math.floor((payload.length - countWidth) / 4)) continue;
    let at = countWidth;
    const out = [];
    let ok = true;
    for (let i = 0; i < count; i += 1) {
      if (at + 4 > payload.length) { ok = false; break; }
      const size = payload.readUInt32LE(at);
      at += 4;
      if (size < 1 || at + size > payload.length) { ok = false; break; }
      out.push(payload.subarray(at, at + size));
      at += size;
    }
    if (ok && at === payload.length) return out;
  }
  throw new Error('unable to parse VFS group payload');
}

function expandRgb565Standard(word) {
  const r5 = (word >>> 11) & 31;
  const g6 = (word >>> 5) & 63;
  const b5 = word & 31;
  return [(r5 << 3) | (r5 >>> 2), (g6 << 2) | (g6 >>> 4), (b5 << 3) | (b5 >>> 2)];
}

/** Independent VFS GBM decoder implementing either Approved ROP1-B142 or raw APK rule. */
function decodeVfsPacked(buf, { improved = true } = {}) {
  const kind = buf[0];
  const count = buf[1];
  const width = buf.readUInt16LE(2);
  const height = buf.readUInt16LE(4);
  const depth = (kind & 0x0f) === 4 ? 4 : 8;
  const stride = depth === 8 ? width : Math.floor((width + 1) / 2);
  let firstMagenta = null;
  const rawWords = new Uint16Array(count);
  for (let i = 0; i < count; i += 1) {
    const w = buf.readUInt16LE(6 + i * 2);
    rawWords[i] = w;
    if (w === 0xf81f && firstMagenta === null) firstMagenta = i;
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  const pixelStart = 6 + count * 2;
  let genuineBlackPixels = 0;
  let keyTransparentPixels = 0;
  for (let y = 0; y < height; y += 1) {
    const row = buf.subarray(pixelStart + y * stride, pixelStart + (y + 1) * stride);
    for (let x = 0; x < width; x += 1) {
      const index = depth === 8 ? row[x] : ((row[x >> 1] >>> (x % 2 === 0 ? 4 : 0)) & 0x0f);
      const word = rawWords[index];
      const out = (y * width + x) * 4;
      if (index === firstMagenta) {
        keyTransparentPixels += 1;
        rgba[out + 3] = 0;
      } else if (word === 0x0000) {
        genuineBlackPixels += 1;
        rgba[out + 3] = improved ? 255 : 0;
      } else {
        const [r, g, b] = expandRgb565Standard(word);
        rgba[out] = r;
        rgba[out + 1] = g;
        rgba[out + 2] = b;
        rgba[out + 3] = 255;
      }
    }
  }
  return { width, height, rgba, genuineBlackPixels, keyTransparentPixels };
}

const EXPECTED_AFFECTED = [
  ['c/RPT1', 0, 123],
  ['c/RPT1', 1, 174],
  ['c/RPT1', 2, 157],
  ['c/RPT1', 8, 55],
  ['c/RPT1', 9, 194],
  ['i/_IMG_M_3', 3, 318],
  ['i/_IMG_M_3', 4, 274],
  ['i/_IMG_M_3', 5, 550],
  ['i/_IMG_M_3', 6, 492],
  ['i/_IMG_M_3', 7, 2295],
  ['i/_IMG_M_3', 8, 2086],
  ['p/RMGC', 4, 28],
  ['p/RMGC', 5, 135],
  ['o/_IMG_ANI_18', 0, 5],
  ['o/_IMG_ANI_18', 1, 5],
];

test('native ARM32 GBM palette rewrite and mode-0x10 zero-skip instructions + port markers are pinned', () => {
  // GM_LoadImageResID 0x40e0c..0x40e54: ip = 0xF81F; first matching slot rewritten to 0.
  assert.equal(guestElf.readUInt32LE(0x40e0c), 0xe3a0cb3e); // mov ip, #0xf800
  assert.equal(guestElf.readUInt32LE(0x40e10), 0xe28cc01f); // add ip, ip, #0x1f
  assert.equal(guestElf.readUInt32LE(0x40e50), 0xe3a03000); // mov r3, #0
  assert.equal(guestElf.readUInt32LE(0x40e54), 0xe1c030b0); // strh r3, [r0]
  // Gbm_DrawGbmImg 0x3f100: mov r3, #0x10
  assert.equal(guestElf.readUInt32LE(0x3f100), 0xe3a03010);
  // GM_DrawImageMirrorClip565 mode-0x10 8-bit (0x46a94..0x46a98) & 4-bit (0x46d68..0x46d6c): cmp #0; strhne
  assert.equal(guestElf.readUInt32LE(0x46a94), 0xe3560000);
  assert.equal(guestElf.readUInt32LE(0x46a98), 0x11c160b0);
  assert.equal(guestElf.readUInt32LE(0x46d68), 0xe35c0000);
  assert.equal(guestElf.readUInt32LE(0x46d6c), 0x11c1c0b0);

  for (const rel of ['src/resources/assets.js', 'tests/helpers/legacy-canvas2d-renderer.js', 'src/packs/rop1/presentation/minigames/view.js']) {
    const src = rel === 'src/packs/rop1/presentation/minigames/view.js'
      ? readRop1HostFile(rel)
      : readFileSync(resolve(ROOT, rel), 'utf8');
    assert.match(src, /Approved ROP1-B142 \(S20-01\)/, `missing marker in ${rel}`);
  }
});

test('Approved ROP1-B142 (S20-01): Renderer.loadImage decodes all 15 affected Pack-1 packed children with exact opaque black counts', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    let totalOpaqueBlack = 0;
    for (const [recordName, childIndex, expectedBlack] of EXPECTED_AFFECTED) {
      const manifestKids = groupChildren(manifest1, recordName);
      const entry = manifestKids[childIndex];
      assert.equal(entry.format, 'rgb565-indexed');

      const vfsKids = parseVfsGroup(vfsByHash.get(djb2Hash(recordName)));
      const oracle = decodeVfsPacked(vfsKids[childIndex], { improved: true });
      assert.equal(oracle.genuineBlackPixels, expectedBlack, `${recordName}[${childIndex}] VFS genuine 0x0000 count`);

      const decoded = await renderer.loadImage(entry.src, entry.format);
      await env.settle();
      assert.deepEqual([decoded.width, decoded.height], [oracle.width, oracle.height]);
      const actual = decoded.getContext('2d').getImageData(0, 0, decoded.width, decoded.height).data;

      let actualBlack = 0;
      let actualTransparent = 0;
      for (let i = 0; i < actual.length; i += 4) {
        if (actual[i + 3] === 0) {
          actualTransparent += 1;
          assert.equal(oracle.rgba[i + 3], 0, `${recordName}[${childIndex}] pixel ${i / 4} transparency`);
        } else {
          assert.deepEqual(
            [actual[i], actual[i + 1], actual[i + 2], actual[i + 3]],
            [oracle.rgba[i], oracle.rgba[i + 1], oracle.rgba[i + 2], 255],
            `${recordName}[${childIndex}] pixel ${i / 4} RGBA`,
          );
          if (actual[i] === 0 && actual[i + 1] === 0 && actual[i + 2] === 0) actualBlack += 1;
        }
      }
      assert.equal(actualBlack, expectedBlack, `${recordName}[${childIndex}] opaque black pixel count`);
      assert.equal(actualTransparent, oracle.keyTransparentPixels, `${recordName}[${childIndex}] magenta-key transparent count`);
      totalOpaqueBlack += actualBlack;
    }
    assert.equal(totalOpaqueBlack, 6891);
  } finally {
    env.restore();
  }
});

test('Approved ROP1-B142 (S20-01): mounted Slate minigame covers the hint sentence with opaque black piece pixels while keeping Pack-2 packed images unchanged', async () => {
  const vfsSlate = parseVfsGroup(vfsByHash.get(djb2Hash('i/_IMG_M_3')));
  const vfsCancel = parseVfsGroup(vfsByHash.get(djb2Hash('c/RPT1')))[9];

  function composeReferenceSlate(positions, selectedLayer, { improved }) {
    const base = decodeVfsPacked(vfsSlate[2], { improved });
    const out = new Uint8ClampedArray(base.rgba);
    const drawList = buildSlateDrawList({ positions, selectedLayer });
    for (const layer of drawList.layers) {
      const childIdx = layer.selected ? 4 + layer.layer * 2 : 3 + layer.layer * 2;
      const piece = decodeVfsPacked(vfsSlate[childIdx], { improved });
      const ox = layer.x - 60;
      const oy = layer.y - 127;
      for (let py = 0; py < piece.height; py += 1) {
        const dy = oy + py;
        if (dy < 0 || dy >= 146) continue;
        for (let px = 0; px < piece.width; px += 1) {
          const dx = ox + px;
          if (dx < 0 || dx >= 120) continue;
          const si = (py * piece.width + px) * 4;
          if (piece.rgba[si + 3] === 0) continue;
          const di = (dy * 120 + dx) * 4;
          out[di] = piece.rgba[si];
          out[di + 1] = piece.rgba[si + 1];
          out[di + 2] = piece.rgba[si + 2];
          out[di + 3] = 255;
        }
      }
    }
    for (let i = 0; i < 3; i += 1) {
      const box = decodeVfsPacked(vfsSlate[i === selectedLayer ? 1 : 0], { improved });
      const ox = 2 + 9 * i;
      const oy = 135;
      for (let py = 0; py < box.height; py += 1) {
        for (let px = 0; px < box.width; px += 1) {
          const si = (py * box.width + px) * 4;
          if (box.rgba[si + 3] === 0) continue;
          const di = ((oy + py) * 120 + (ox + px)) * 4;
          out[di] = box.rgba[si];
          out[di + 1] = box.rgba[si + 1];
          out[di + 2] = box.rgba[si + 2];
          out[di + 3] = 255;
        }
      }
    }
    return out;
  }

  const pack2SampleRel = 'public/assets2/images/5d975458236de4cbbf09e2864aae06ba96b5fa92e4997775bcb02c40cae40667.png';
  const pack2SampleBytes = readFileSync(resolve(ROOT, pack2SampleRel));

  const browser = await createS14Browser();
  try {
    const game = await browser.game(3);
    try {
      await game.page.route('**/assets2/images/**', (route) => route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: pack2SampleBytes,
      }));
      const observed = await game.page.evaluate(async () => {
        globalThis.s14.session.dispatch({ type: 'confirm' });
        globalThis.s14.handle.controller.sync();
        const snap0 = globalThis.s14.session.snapshot();
        const cv = globalThis.s14.handle.currentCanvas();
        const ctx = cv.getContext('2d');
        const initialPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);
        const cancelPic = Array.from(ctx.getImageData(220, 380, 20, 20).data);

        // Move layer 2 (97x94 piece) up to y=4 so its black background covers the top hint sentence on i/_IMG_M_3[2].
        globalThis.s14.session.dispatch({ type: 'selectLayer', layer: 2 });
        globalThis.s14.session.dispatch({ type: 'slateMove', layer: 2, dx: 0, dy: -48 });
        globalThis.s14.handle.controller.sync();
        const snap1 = globalThis.s14.session.snapshot();
        const movedPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);

        // Also load a real Pack-2 rgb565-indexed image through Renderer.loadImage to verify Packs 2-6 stay unchanged.
        const { Renderer: PageRenderer } = await import('/tests/helpers/legacy-canvas2d-renderer.js');
        const p2Renderer = new PageRenderer(globalThis.document.createElement('canvas'));
        const p2Img = await p2Renderer.loadImage(
          '/assets2/images/5d975458236de4cbbf09e2864aae06ba96b5fa92e4997775bcb02c40cae40667.png',
          'rgb565-indexed',
        );
        const p2Data = Array.from(p2Img.getContext('2d').getImageData(0, 0, p2Img.width, p2Img.height).data);
        let p2OpaqueBlack = 0;
        let p2Transparent = 0;
        for (let i = 0; i < p2Data.length; i += 4) {
          if (p2Data[i + 3] === 0) p2Transparent += 1;
          else if (p2Data[i] === 0 && p2Data[i + 1] === 0 && p2Data[i + 2] === 0) p2OpaqueBlack += 1;
        }
        return {
          pos0: snap0.positions,
          sel0: snap0.selectedLayer,
          initialPic,
          cancelPic,
          pos1: snap1.positions,
          sel1: snap1.selectedLayer,
          movedPic,
          p2OpaqueBlack,
          p2Transparent,
        };
      });

      const refInitialImproved = composeReferenceSlate(observed.pos0, observed.sel0, { improved: true });
      const refInitialApk = composeReferenceSlate(observed.pos0, observed.sel0, { improved: false });
      assert.deepEqual(observed.initialPic, Array.from(refInitialImproved), 'initial Slate composite matches improved ROP1-B142');
      let initialDiffVsApk = 0;
      for (let i = 0; i < refInitialImproved.length; i += 4) {
        if (refInitialImproved[i] !== refInitialApk[i]
          || refInitialImproved[i + 1] !== refInitialApk[i + 1]
          || refInitialImproved[i + 2] !== refInitialApk[i + 2]) {
          initialDiffVsApk += 1;
        }
      }
      assert.ok(initialDiffVsApk > 1000, `expected >1000 covered pixels vs APK bug at initial Slate layout, got ${initialDiffVsApk}`);

      const refMovedImproved = composeReferenceSlate(observed.pos1, observed.sel1, { improved: true });
      const refMovedApk = composeReferenceSlate(observed.pos1, observed.sel1, { improved: false });
      assert.deepEqual(observed.movedPic, Array.from(refMovedImproved), 'moved Slate composite matches improved ROP1-B142');
      let movedHintBleedPrevented = 0;
      for (let i = 0; i < refMovedImproved.length; i += 4) {
        if (refMovedImproved[i] !== refMovedApk[i]
          || refMovedImproved[i + 1] !== refMovedApk[i + 1]
          || refMovedImproved[i + 2] !== refMovedApk[i + 2]) {
          movedHintBleedPrevented += 1;
        }
      }
      assert.ok(movedHintBleedPrevented > 1000, `expected >1000 hint/underlay pixels covered by opaque piece black, got ${movedHintBleedPrevented}`);

      // Verify c/RPT1[9] cancel icon drawn over the black bottom-right outer band has all 194 genuine black pixels + 79 transparent key pixels on black = 273 black pixels, and matches VFS non-key colours.
      const cancelOracle = decodeVfsPacked(vfsCancel, { improved: true });
      assert.equal(cancelOracle.genuineBlackPixels, 194);
      for (let i = 0; i < cancelOracle.rgba.length; i += 4) {
        if (cancelOracle.rgba[i + 3] === 255) {
          assert.deepEqual(
            observed.cancelPic.slice(i, i + 4),
            [cancelOracle.rgba[i], cancelOracle.rgba[i + 1], cancelOracle.rgba[i + 2], 255],
          );
        }
      }

      // Pack 2 rgb565-indexed asset keeps 0x0000 palette entries transparent.
      assert.equal(observed.p2OpaqueBlack, 0, 'Pack-2 packed image must not turn 0x0000 pixels opaque');
      assert.ok(observed.p2Transparent >= 5);
      assert.deepEqual(game.errors, []);
    } finally {
      await game.close();
    }
  } finally {
    await browser.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-02-b143-png-trns-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-02-b143-png-trns-alpha", async () => {
/**
 * Approved ROP1-B143 (S20-02): Pack-1 PNG images honour PNG tRNS alpha while
 * keeping the RGB565 0xF81F magenta colour key transparent; Packs 2-6 keep
 * their existing tRNS-stripping + 0xF81F colour-key rule unchanged.
 *
 * Native evidence (libroomofprey1.arm32):
 * - _Z21_knlGrpCreateImagePNGPiiii (0x633b8): looks up "tRNS" (@0x63600..0x63604,
 *   bl _knlPngGetChunk 0x600bc) and loops _knlPngGetByte (0x5fa74 @0x63610..0x63624)
 *   without storing any byte, building pixels solely from PLTE via
 *   MC_grpGetPixelFromRGB (0x603b8).
 * - DM_Initialize (0x34bb4): sets context colour key to
 *   MC_grpGetPixelFromRGB(255, 0, 255) == 0xF81F (@0x34c44..0x34c54).
 * - internalGrpCopyFrameBuffer (0x5f10c): skips only source pixel == [ctx+0x1c]
 *   (@0x5f3f0..0x5f3f8).
 * - Callers: MiniGame_Render (0x54f70/0x5512c, i/_IMG_M_0_01[2] wall base),
 *   TitleFrame_Render (0x5df40/0x5df5c/0x5e170/0x5e194, s/RMT[3,4] and s/RPA[0]),
 *   loadCommon (0x5bffc, p/RMKW[0,1]), loadEvtObj (0x3a65c, o/_IMG_ANI_39[2]).
 */

const ROOT = resolve(__TESTS_DIR, '..');
const apkBytes = readFileSync(resolve(ROOT, 'roomofprey1_64bit_v6.apk'));
const guestElf = readPack1ApkMember(apkBytes, 'assets/guest/libroomofprey1.arm32');
const manifest1 = loadManifest(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/manifest.json'), 'utf8')));

/**
 * The 7 drawn Pack-1 PNG children whose tRNS marks non-magenta pixels transparent:
 * [recordName, childIndex, expectedNonMagentaTrnsPixels].
 */
const AFFECTED_DRAWN_PNG_CHILDREN = [
  ['i/_IMG_M_0_01', 2, 12732],
  ['s/RMT', 3, 13544],
  ['s/RMT', 4, 21300],
  ['s/RPA', 0, 32],
  ['o/_IMG_ANI_39', 2, 15],
  ['p/RMKW', 0, 2],
  ['p/RMKW', 1, 2],
];

test('ROP1-B143 (S20-02): ELF pins _knlGrpCreateImagePNG tRNS discard + 0xF81F key and port marks Approved ROP1-B143', () => {
  // _Z21_knlGrpCreateImagePNGPiiii (0x633b8): _knlPngGetChunk("tRNS") + discard loop 0x63600..0x63624
  assert.equal(guestElf.readUInt32LE(0x63600), 0xe59f1668); // ldr r1, [pc, #0x668] -> "tRNS"
  assert.equal(guestElf.subarray(0x63c70, 0x63c74).reverse().toString('ascii'), 'tRNS');
  assert.equal(guestElf.readUInt32LE(0x63604), 0xebfff2ac); // bl #0x600bc (_knlPngGetChunk)
  assert.equal(guestElf.readUInt32LE(0x63608), 0xe2508000); // subs r8, r0, #0
  assert.equal(guestElf.readUInt32LE(0x6360c), 0xda000005); // ble #0x63628
  assert.equal(guestElf.readUInt32LE(0x63610), 0xe3a05000); // mov r5, #0
  assert.equal(guestElf.readUInt32LE(0x63614), 0xe2855001); // add r5, r5, #1
  assert.equal(guestElf.readUInt32LE(0x6361c), 0xebfff114); // bl #0x5fa74 (_knlPngGetByte, result discarded)
  assert.equal(guestElf.readUInt32LE(0x63620), 0xe1580005); // cmp r8, r5
  assert.equal(guestElf.readUInt32LE(0x63624), 0xcafffffa); // bgt #0x63614

  // internalGrpCopyFrameBuffer (0x5f10c): skips only source pixel == [ctx+0x1c]
  assert.equal(guestElf.readUInt32LE(0x5f3f0), 0xe590301c); // ldr r3, [r0, #0x1c]
  assert.equal(guestElf.readUInt32LE(0x5f3f4), 0xe1520003); // cmp r2, r3
  assert.equal(guestElf.readUInt32LE(0x5f3f8), 0x0affffae); // beq #0x5f2b8

  // DM_Initialize (0x34bb4): sets 0xF81F colour key via MC_grpGetPixelFromRGB + MC_grpSetContext
  assert.equal(guestElf.readUInt32LE(0x34c44), 0xeb00addb); // bl #0x603b8 (MC_grpGetPixelFromRGB)
  assert.equal(guestElf.readUInt32LE(0x34c54), 0xeb00a7ca); // bl #0x5eb84 (MC_grpSetContext)

  for (const rel of ['src/resources/assets.js', 'tests/helpers/legacy-canvas2d-renderer.js', 'src/packs/rop1/presentation/minigames/view.js']) {
    const src = rel === 'src/packs/rop1/presentation/minigames/view.js'
      ? readRop1HostFile(rel)
      : readFileSync(resolve(ROOT, rel), 'utf8');
    assert.match(src, /Approved ROP1-B143 \(S20-02\)/, `${rel} must carry the Approved ROP1-B143 (S20-02) marker`);
  }
});

test('ROP1-B143 (S20-02): Renderer.loadImage honours tRNS on all 7 drawn Pack-1 PNG children, keeps 0xF81F transparent, and reveals 12,387 wall-hole pixels', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));

    for (const [recordName, childIndex, expectedNonMagentaTrns] of AFFECTED_DRAWN_PNG_CHILDREN) {
      const entry = groupChildren(manifest1, recordName)[childIndex];
      assert.equal(entry.format, 'png');
      const rawBytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));

      // Decode stripped PNG directly to classify which pixels are 0xF81F magenta vs non-magenta.
      const strippedBytes = stripPngTrns(rawBytes).bytes;
      const strippedBmp = await globalThis.createImageBitmap(new Blob([strippedBytes], { type: 'image/png' }));
      const rawCanvas = env.createCanvas(entry.width, entry.height);
      const rawCtx = rawCanvas.getContext('2d');
      rawCtx.drawImage(strippedBmp, 0, 0);
      const rgbOnly = rawCtx.getImageData(0, 0, entry.width, entry.height).data;

      // Production Pack-1 decode via Renderer.loadImage:
      const decoded = await renderer.loadImage(entry.src, entry.format);
      const rgba = decoded.getContext('2d').getImageData(0, 0, decoded.width, decoded.height).data;

      let nonMagentaTransparent = 0;
      let magentaOpaque = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const isMagenta = rgb565Of(rgbOnly[i], rgbOnly[i + 1], rgbOnly[i + 2]) === 0xf81f;
        if (isMagenta) {
          if (rgba[i + 3] !== 0) magentaOpaque += 1;
        } else if (rgba[i + 3] === 0) {
          nonMagentaTransparent += 1;
        } else {
          assert.equal(rgba[i + 3], 255);
        }
      }
      assert.equal(magentaOpaque, 0, `${recordName}[${childIndex}] must still key every 0xF81F magenta pixel`);
      assert.equal(
        nonMagentaTransparent,
        expectedNonMagentaTrns,
        `${recordName}[${childIndex}] non-magenta tRNS transparent pixel count`,
      );
    }

    // Title PNG path ({ discardGamma: true }) must also preserve tRNS alpha on s/RMT[3,4] and s/RPA[0].
    for (const [recordName, childIndex, expectedNonMagentaTrns] of [
      ['s/RMT', 3, 13544],
      ['s/RMT', 4, 21300],
      ['s/RPA', 0, 32],
    ]) {
      const entry = groupChildren(manifest1, recordName)[childIndex];
      const rawBytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));
      const strippedBmp = await globalThis.createImageBitmap(new Blob([stripPngTrns(rawBytes).bytes], { type: 'image/png' }));
      const rawCanvas = env.createCanvas(entry.width, entry.height);
      rawCanvas.getContext('2d').drawImage(strippedBmp, 0, 0);
      const rgbOnly = rawCanvas.getContext('2d').getImageData(0, 0, entry.width, entry.height).data;

      const titleDecoded = await renderer.loadImage(entry.src, entry.format, { discardGamma: true });
      const rgba = titleDecoded.getContext('2d').getImageData(0, 0, titleDecoded.width, titleDecoded.height).data;
      let nonMagentaTransparent = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const isMagenta = rgb565Of(rgbOnly[i], rgbOnly[i + 1], rgbOnly[i + 2]) === 0xf81f;
        if (!isMagenta && rgba[i + 3] === 0) nonMagentaTransparent += 1;
      }
      assert.equal(nonMagentaTransparent, expectedNonMagentaTrns, `${recordName}[${childIndex}] discardGamma tRNS count`);
    }

    // Broken-wall composite: dimmed mt/_IMG_M_19 crop + i/_IMG_M_0_01[2] reveals 12,387 non-black room pixels.
    const bgEntry = groupChildren(manifest1, 'mt/_IMG_M_19')[0];
    const wallBaseEntry = groupChildren(manifest1, 'i/_IMG_M_0_01')[2];
    const bgImg = await renderer.loadImage(bgEntry.src, bgEntry.format);
    const wallBaseImg = await renderer.loadImage(wallBaseEntry.src, wallBaseEntry.format);
    const stage = env.createCanvas(120, 146);
    const sctx = stage.getContext('2d');
    sctx.drawImage(bgImg, WALL_CROP.sx, WALL_CROP.sy, WALL_CROP.w, WALL_CROP.h, 0, 0, 120, 146);
    paintNativeAlphaRect(sctx, { x: 0, y: 0, w: 120, h: 146 }, 150);
    sctx.drawImage(wallBaseImg, 0, 0);
    const compositeData = sctx.getImageData(0, 0, 120, 146).data;
    const baseData = wallBaseImg.getContext('2d').getImageData(0, 0, 120, 146).data;
    let holeVisiblePixels = 0;
    for (let i = 0; i < compositeData.length; i += 4) {
      if (baseData[i + 3] === 0 && (compositeData[i] > 0 || compositeData[i + 1] > 0 || compositeData[i + 2] > 0)) {
        holeVisiblePixels += 1;
      }
    }
    assert.equal(holeVisiblePixels, 12387, 'wall composite must reveal 12,387 non-black dimmed map-19 pixels through i/_IMG_M_0_01[2]');
  } finally {
    env.restore();
  }
});

test('ROP1-B143 (S20-02): live Wall minigame (mountMiniGame ID 0) shows darkened mt/_IMG_M_19 through broken wall hole while Pack 2 strips tRNS', async () => {
  const wallBaseEntry = groupChildren(manifest1, 'i/_IMG_M_0_01')[2];
  const wallBaseBytes = readFileSync(resolve(ROOT, 'public', wallBaseEntry.src.slice(1)));

  const browser = await createS14Browser();
  try {
    const game = await browser.game(0);
    try {
      await game.page.route('**/assets2/images/**', (route) => route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: wallBaseBytes,
      }));
      const observed = await game.page.evaluate(async () => {
        // Dismiss intro popup, break 5 of the 6 wall segments (0..4 -> 15 hits each)
        // so popup stays -1 and the broken wall hole is exposed without popup overlay.
        globalThis.s14.session.dispatch({ type: 'confirm' });
        globalThis.s14.handle.controller.sync();
        for (let cell = 0; cell < 5; cell += 1) {
          for (let hit = 0; hit < 15; hit += 1) {
            globalThis.s14.session.dispatch({ type: 'hit', index: cell });
            globalThis.s14.handle.controller.sync();
          }
        }
        // Step frames so shakeRemaining (5 passes), debris (3 frames), and hammer settle to idle.
        for (let f = 0; f < 8; f += 1) {
          globalThis.s14.frame(2100 + f * 50);
        }
        const snap = globalThis.s14.session.snapshot();
        const cv = globalThis.s14.handle.currentCanvas();
        const ctx = cv.getContext('2d');
        const wallPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);

        // Compute the dimmed mt/_IMG_M_19 underlay directly inside the page for exact hole comparison,
        // and verify Pack 1 vs Pack 2 URL routing in Renderer.loadImage.
        const { Renderer: PageRenderer } = await import('/tests/helpers/legacy-canvas2d-renderer.js');
        const { paintNativeAlphaRect: pageDim } = await import('/src/platform/classic/native-alpha.js');
        const { WALL_CROP: crop } = await import('/src/packs/rop1/domain/minigames/wall.js');
        const { groupChildren: gc, loadManifest: lm } = await import('/src/resources/assets.js');
        const m1 = lm(await (await globalThis.fetch('/assets/manifest.json')).json());
        const pageRenderer = new PageRenderer(globalThis.document.createElement('canvas'));

        const bg = await pageRenderer.loadImage(gc(m1, 'mt/_IMG_M_19')[0].src, 'png');
        const p1Base = await pageRenderer.loadImage(gc(m1, 'i/_IMG_M_0_01')[2].src, 'png');
        const p2Probe = await pageRenderer.loadImage('/assets2/images/wall-trns-probe.png', 'png');

        const underlay = globalThis.document.createElement('canvas');
        underlay.width = 120;
        underlay.height = 146;
        const uctx = underlay.getContext('2d');
        uctx.drawImage(bg, crop.sx, crop.sy, crop.w, crop.h, 0, 0, 120, 146);
        pageDim(uctx, { x: 0, y: 0, w: 120, h: 146 }, 150);
        const underlayData = Array.from(uctx.getImageData(0, 0, 120, 146).data);
        const p1BaseData = Array.from(p1Base.getContext('2d').getImageData(0, 0, 120, 146).data);
        const p2ProbeData = Array.from(p2Probe.getContext('2d').getImageData(0, 0, 120, 146).data);

        // Check upper two broken rows (y = 0..85 within the 120x146 wall rect, well above remaining segment 5 & idle hammer)
        let upperHolePixels = 0;
        let upperNonBlackMatchesUnderlay = 0;
        for (let y = 0; y < 85; y += 1) {
          for (let x = 0; x < 120; x += 1) {
            const idx = (y * 120 + x) * 4;
            if (p1BaseData[idx + 3] === 0) {
              upperHolePixels += 1;
              if (wallPic[idx] === underlayData[idx]
                && wallPic[idx + 1] === underlayData[idx + 1]
                && wallPic[idx + 2] === underlayData[idx + 2]
                && (wallPic[idx] > 0 || wallPic[idx + 1] > 0 || wallPic[idx + 2] > 0)) {
                upperNonBlackMatchesUnderlay += 1;
              }
            }
          }
        }

        let p1Transparent = 0;
        let p2Transparent = 0;
        for (let i = 3; i < p1BaseData.length; i += 4) {
          if (p1BaseData[i] === 0) p1Transparent += 1;
          if (p2ProbeData[i] === 0) p2Transparent += 1;
        }

        return {
          popup: snap.popup,
          counters: snap.counters,
          upperHolePixels,
          upperNonBlackMatchesUnderlay,
          p1Transparent,
          p2Transparent,
        };
      });

      assert.equal(observed.popup, -1);
      assert.deepEqual(observed.counters, [15, 15, 15, 15, 15, 0]);
      assert.ok(observed.upperHolePixels > 6000, `expected >6000 upper hole pixels, got ${observed.upperHolePixels}`);
      assert.ok(
        observed.upperNonBlackMatchesUnderlay > 5500,
        `expected >5500 live Wall canvas pixels matching darkened mt/_IMG_M_19 underlay (0 at base), got ${observed.upperNonBlackMatchesUnderlay}`,
      );
      assert.equal(observed.p1Transparent, 12732, 'Pack-1 /assets/images/ PNG honours 12,732 tRNS-transparent pixels');
      assert.equal(observed.p2Transparent, 0, 'Pack-2 /assets2/images/ PNG strips tRNS and keeps non-magenta pixels opaque');
      assert.deepEqual(game.errors, []);
    } finally {
      await game.close();
    }
  } finally {
    await browser.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-frame-browser.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-frame-browser", async () => {
// nativeLoop 0x65354..0x65374 serializes nativeTouchHandleEvent
// 0x653a8..0x653c8. DEX GameSurface.onTouchEvent 0x3c888..0x3c9f2
// queues surface MotionEvents; browser shell controls have their own owner.
test('S21-03/R01: real shell controls during a successful frame keep their owners', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => window.beginFrame());
  for (const id of ['sound', 'fullscreen', 'pause', 'link']) {
    await page.locator(`#${id}`).click();
  }
  await page.locator('#input').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'input');
  const expected = ['sound', 'fullscreen', 'pause', 'link'];
  assert.deepEqual(await page.evaluate(() => window.effects), expected);
  await page.evaluate(() => window.finishFrame());
  assert.deepEqual(await page.evaluate(() => window.effects), expected);
});

// GameSurface.onTouchEvent decodes guest touch actions (DEX 0x3c8be..0x3c91c).
// The browser's primary-button mapping must not give a rejected button a click.
test('S21-03/R03: a busy right click cannot suppress the next idle left click', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => window.beginFrame());
  await page.locator('#game').click({ button: 'right' });
  await page.evaluate(() => window.finishFrame());
  await page.locator('#sound').click();
  assert.equal(await page.evaluate(() => window.effects.filter(e => e === 'sound').length), 1);
  assert.equal(await page.evaluate(() => window.effects.filter(e => e === 'pointerdown').length), 0);
});

test('S21-03: guest surface and bezel margin still queue through frame completion', async t => {
  const page = await frameBrowser(t);
  for (const selector of ['#game', '#margin']) {
    await page.evaluate(() => { window.effects.length = 0; window.beginFrame(); });
    await page.locator(selector).click({ position: { x: 10, y: 10 } });
    assert.deepEqual(await page.evaluate(() => window.effects), []);
    await page.evaluate(() => window.finishFrame());
    assert.deepEqual(await page.evaluate(() => window.effects), ['pointerdown', 'pointerup']);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
