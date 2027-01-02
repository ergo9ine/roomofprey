// Consolidated unit suite (39 source files): tests/unit/rop1/rop1-approved-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP1_PACK, ROP2_PACK } from '../../../src/game/registry.js';
import { parseConditionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchEvent, getSwitchKeyword, getSwitchQuest, insertItem, setSwitchEvent, setSwitchKeyword, setSwitchQuest } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGame, createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { createRecordingAdapter } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { planSceneDrawList } from '../../../src/platform/classic/scene-plan.js';
import { overlayForSnapshot } from '../../../src/platform/classic/scene.js';
import { getKeywordCategory, getKeywordDsc, getKeywordSubject, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { buildKeywordEnabledIds, createKeywordMenu, createMenuOwner, createOptionsMenu, keywordPageCount, OPTION_DEFAULTS, OPTION_FPS, optionsKey } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createRop1HostContext, readRop1HostFile, readRop1HostSources, settle } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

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

/**
 * Keep the frame-delivery mirrors off `runtime`/`ports` so the API alias is the
 * single live cell. These fixtures drive Hide/Show synchronously, exactly like
 * the former extracted lifecycle owners did before the lane split.
 * @param {any} c
 * @returns {void}
 */
function disableFrameDelivery(c) {
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) {
      delete holder.pack1FrameDelivery;
    }
  }
  c.pack1FrameDelivery = null;
}

/**
 * Slice one `function name(...)` declaration out of a host lane file for
 * marker-hygiene assertions (no application source is executed).
 * @param {string} fileText
 * @param {string} name
 * @returns {string}
 */
function hostFunctionText(fileText, name) {
  const start = fileText.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `function ${name} must exist in the host lane`);
  const next = fileText.indexOf('\nfunction ', start + 1);
  return fileText.slice(start, next < 0 ? undefined : next);
}

// --- tests/rop1-approved-b111-speed-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b111-speed-cadence", async () => {
// Native evidence (libroomofprey1.arm32):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec (0x6913c adds 10; 0x69144..0x69224
//   strict (now + 10) > due; Java nativeLoop 0x6533c polls once per GL frame at 0x65360)
// - MyTimer_setFrameRate 0x566e8 (period = 1000 / fps)
// - MyTimer_changeDefaultFps 0x56720 / MyTimer_setFrameRateMenu 0x56760 (20 fps -> 50 ms)
// - MyTimer_setTimerAfterPaint 0x56778..0x567ec (delay = max(30, period - elapsed);
//   MC_knlSetTimer 0x62104 samples armNow and stores armNow + delay at 0x62128)
// - OptionMenu_SetValue 0x5af54 (case 3 at 0x5af84..0x5af94 indexes _iOptionSpeed 0x77f08
//   = [6, 10, 14, 18, 22]; OptionMenu_FirstSetting 0x5b370 defaults row 3 to index 3 = 18 fps)
//
// Approved ROP1-B111 (S18-02, round 9): at 60 Hz the APK's (now + 10) > due early-fire
// tolerance and callback-start re-arm collapse both 18 fps (55 ms) and 22 fps (45 ms) to
// 20 fps (50 ms). Pack 1 gameplay speeds wait for their deadline and preserve phase from
// the due boundary with the 30 ms work floor and single-callback stall recovery, while
// keeping the default 20 fps (50 ms) cadence and first-frame-after-Show (now + 10 > due)
// admission native and leaving packs 2-6 unchanged.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createProductionCadenceHost({ pack = 1, workMs = 2, startNewGameLoader = false } = {}) {
  let clock = 0;
  let menuOpen = false;
  let resolveDeferredPaint = null;
  let deferNextPaint = false;
  const stamps = [];
  const menuStamps = [];
  const titleStamps = [];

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
    screen: startNewGameLoader ? 'game' : 'title',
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
      else stamps.push(clock);
      if (deferNextPaint) {
        deferNextPaint = false;
        return new Promise(resolve => { resolveDeferredPaint = resolve; });
      }
      clock += workMs;
      return Promise.resolve('painted');
    },
  });
  disableFrameDelivery(c);

  return {
    c,
    stamps,
    menuStamps,
    titleStamps,
    setClock(t) { clock = t; },
    getClock() { return clock; },
    deferPaint() { deferNextPaint = true; },
    async completePaint(t, status = 'painted') {
      clock = t;
      resolveDeferredPaint(status);
      await settle();
    },
    async poll(t) {
      clock = t;
      c.frameLoop(t);
      await settle();
    },
  };
}

function selectOptionSpeedViaMenu(c, targetIndex) {
  let state = createOptionsMenu({
    options: [...OPTION_DEFAULTS],
    endings: [0, 0, 0],
    phase: c.screen === 'title' ? 'nogame' : 'ingame',
    selectedRow: 3,
  });
  while (state.values[3] !== targetIndex) {
    const step = optionsKey(state, -4);
    state = step.state;
    c.runOptionIntents(state, step.effect.intents);
  }
  return state;
}

function meanIntervalMs(stamps) {
  assert.ok(stamps.length >= 2, `need at least 2 timestamps, got ${stamps.length}`);
  return (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
}

test('ROP1-B111: default 18 fps and all OptionMenu speed choices run at distinct 60 Hz rates', async () => {
  for (const workMs of [0, 2]) {
    const measured = new Map();

    // 1. Default speed (OPTION_DEFAULTS[3] === 3 -> 18 fps, 55 ms) through new-game loader6 -> LoadFrame_Finalize.
    {
      const h = createProductionCadenceHost({ pack: 1, workMs, startNewGameLoader: true });
      h.c.applyOptionsLive([...OPTION_DEFAULTS]);
      assert.equal(OPTION_FPS[OPTION_DEFAULTS[3]], 18);
      assert.equal(h.c.gameTickMs, 55);
      // Loader6 begins on the 50 ms menu cadence, then LoadFrame_Finalize 0x4d694 installs gameTickMs (55 ms).
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 30, showAdmission: true, busy: false, epoch: 0 };
      for (let k = 1; k <= 600; k += 1) {
        await h.poll(Math.trunc((k * 1000) / 60));
      }
      // Skip the initial loader6 frame when measuring steady-state GameFrame cadence.
      const gameOnly = h.stamps.slice(1);
      const fps = 1000 / meanIntervalMs(gameOnly);
      assert.ok(fps > 17.8 && fps < 18.6, `default 18 fps at work=${workMs}ms ran at ${fps.toFixed(2)} fps`);
    }

    // 2. Every OptionMenu row-3 speed choice [6, 10, 14, 18, 22] selected via optionsKey + runOptionIntents.
    for (let idx = 0; idx < OPTION_FPS.length; idx += 1) {
      const h = createProductionCadenceHost({ pack: 1, workMs });
      selectOptionSpeedViaMenu(h.c, idx);
      assert.equal(h.c.gameTickMs, OPTION_FPS_PERIODS[idx]);
      h.c.screen = 'game';
      h.c.frameLoop.nativeTimer = {
        period: h.c.gameTickMs,
        deadline: 30,
        showAdmission: true,
        busy: false,
        epoch: 0,
      };
      for (let k = 1; k <= 600; k += 1) {
        await h.poll(Math.trunc((k * 1000) / 60));
      }
      const steady = h.stamps.slice(1);
      measured.set(OPTION_FPS[idx], {
        fps: 1000 / meanIntervalMs(steady),
        meanMs: meanIntervalMs(steady),
        count: steady.length,
      });
    }

    assert.ok(measured.get(6).fps > 5.8 && measured.get(6).fps < 6.2, `6 fps: ${measured.get(6).fps}`);
    assert.ok(measured.get(10).fps > 9.8 && measured.get(10).fps < 10.2, `10 fps: ${measured.get(10).fps}`);
    assert.ok(measured.get(14).fps > 13.8 && measured.get(14).fps < 14.4, `14 fps: ${measured.get(14).fps}`);
    assert.ok(measured.get(18).fps > 17.8 && measured.get(18).fps < 18.6, `18 fps: ${measured.get(18).fps}`);
    assert.ok(measured.get(22).fps > 21.6 && measured.get(22).fps < 22.6, `22 fps: ${measured.get(22).fps}`);

    // Neither 18 fps nor 22 fps collapses to 20 fps, and rates are strictly separated.
    assert.ok(measured.get(14).count < measured.get(18).count);
    assert.ok(measured.get(18).count < 190, `18 fps must stay below 20 fps (got ${measured.get(18).count} in ~10s)`);
    assert.ok(measured.get(22).count > 210, `22 fps must exceed 20 fps (got ${measured.get(22).count} in ~10s)`);
  }
});

test('ROP1-B111: in-game Notebook keeps 20 fps and live Options speed switch takes effect on close', async () => {
  const h = createProductionCadenceHost({ pack: 1, workMs: 2 });
  h.c.screen = 'game';
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 55, busy: false, epoch: 0 };

  // Open in-game Notebook -> GMenuFrame_Initialize 0x3b260 installs 50 ms (20 fps).
  h.c.commitNativeMenuOpen('options', false);
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);

  // Approved ROP1-B133 (S21-V01): Notebook period-50 waits for deadline (55 ms), not early admission.
  await h.poll(54);
  assert.equal(h.menuStamps.length, 0);
  await h.poll(55);
  assert.equal(h.menuStamps.length, 1);

  // Switch OptionMenu row 3 from 18 fps (index 3) to 22 fps (index 4) while Notebook is open.
  selectOptionSpeedViaMenu(h.c, 4);
  assert.equal(h.c.gameTickMs, 45);
  assert.equal(h.c.frameLoop.nativeTimer.period, 50, 'open Notebook keeps its 20 fps period');

  h.menuStamps.length = 0;
  for (let k = 4; k <= 63; k += 1) {
    await h.poll(Math.trunc((k * 1000) / 60));
  }
  const menuFps = 1000 / meanIntervalMs(h.menuStamps);
  assert.ok(menuFps > 19.8 && menuFps < 20.2, `Notebook menu stayed at 20 fps (${menuFps.toFixed(2)})`);

  // Close Notebook -> Approved ROP1-B27/B82 restores gameTickMs (45 ms -> 22 fps).
  h.c.closeNativeMenu();
  assert.equal(h.c.frameLoop.nativeTimer.period, 45);

  for (let k = 64; k <= 663; k += 1) {
    await h.poll(Math.trunc((k * 1000) / 60));
  }
  const gameFps = 1000 / meanIntervalMs(h.stamps);
  assert.ok(gameFps > 21.6 && gameFps < 22.6, `closed Notebook resumed at 22 fps (${gameFps.toFixed(2)})`);
});

test('Approved ROP1-B133 (S21-V01): default 20 fps title and splash cadences wait for deadline and run at 20 fps on every display', async () => {
  // Title 20 fps cadence after backToTitle from a 22 fps session.
  const h = createProductionCadenceHost({ pack: 1, workMs: 2 });
  h.c.setGameFps(22);
  h.c.screen = 'game';
  h.c.frameLoop.nativeTimer = { period: 45, deadline: 45, busy: false, epoch: 0 };
  h.c.backToTitle({ mainMenu: true, scheduledLoader: true });
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);
  h.c.frameLoop.nativeTimer.deadline = null;
  h.c.lastTick = 1000;

  // Approved ROP1-B133: Title 20 fps waits for deadline (1050), not early admission at deadline - 9.
  await h.poll(1049);
  assert.equal(h.titleStamps.length, 0, 'title 20 fps waits before deadline');
  await h.poll(1050);
  assert.equal(h.titleStamps.length, 1, 'title 20 fps admits at deadline');

  h.titleStamps.length = 0;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 50, busy: false, epoch: 0 };
  for (let k = 1; k <= 600; k += 1) {
    await h.poll(Math.trunc((k * 1000) / 60));
  }
  const titleFps = 1000 / meanIntervalMs(h.titleStamps);
  assert.ok(titleFps > 19.8 && titleFps < 20.2, `title 20 fps ran at ${titleFps.toFixed(2)} fps`);

  // Splash 20 fps cadence also waits for deadline (2050).
  const splashTicks = [];
  const splashHost = createProductionCadenceHost({ pack: 1, workMs: 0 });
  splashHost.c.screen = 'splash';
  splashHost.c.splash = createStartupSplash({ token: 1 });
  splashHost.c.splash.notePaintSuccess(splashHost.c.splash.counter);
  splashHost.c.lastSplashTick = 2000;
  splashHost.c.splashOwnerTick = () => { splashTicks.push(splashHost.getClock()); return 'painted'; };
  splashHost.c.frameLoop.nativeTimer = { period: 50, deadline: 2050, busy: false, epoch: 0 };
  await splashHost.poll(2049);
  assert.deepEqual(splashTicks, []);
  await splashHost.poll(2050);
  assert.deepEqual(splashTicks, [2050]);

  // Approved ROP1-B133: Verify period-50 cadence across 60, 75, 90, 120, and 144 Hz displays.
  for (const displayHz of [60, 75, 90, 120, 144]) {
    const testHost = createProductionCadenceHost({ pack: 1, workMs: 2 });
    testHost.c.screen = 'title';
    testHost.c.frameLoop.nativeTimer = { period: 50, deadline: 50, busy: false, epoch: 0 };
    const totalFrames = Math.round(displayHz * 10);
    for (let f = 1; f <= totalFrames; f += 1) {
      await testHost.poll(Math.trunc((f * 1000) / displayHz));
    }
    const actualFps = (testHost.titleStamps.length * 1000) / (Math.trunc((totalFrames * 1000) / displayHz));
    assert.ok(actualFps >= 19.8 && actualFps <= 20.2,
      `title period-50 must run at steady 20 fps on ${displayHz} Hz display (got ${actualFps.toFixed(2)} fps)`);
  }
});

test('ROP1-B111: first frame after Show retains strict now + 10 > deadline, then resumes exact game cadence', async () => {
  for (let idx = 0; idx < OPTION_FPS.length; idx += 1) {
    const period = OPTION_FPS_PERIODS[idx];
    const h = createProductionCadenceHost({ pack: 1, workMs: 0 });
    h.c.setGameFps(OPTION_FPS[idx]);
    h.c.screen = 'game';
    h.c.frameLoop.nativeTimer = { period, deadline: 1000 + period, busy: false, epoch: 0 };

    h.setClock(2000);
    h.c.onAppHidden();
    h.c.onAppVisible();
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
    assert.equal(h.c.frameLoop.nativeTimer.period, period);

    // First callback after Show still uses strict (now + 10) > deadline: 2020 waits, 2021 admits.
    await h.poll(2020);
    assert.deepEqual(h.stamps, [], `fps=${OPTION_FPS[idx]} Show deadline-10 waits`);
    await h.poll(2021);
    assert.deepEqual(h.stamps, [2021], `fps=${OPTION_FPS[idx]} Show deadline-9 admits`);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2021 + period);

    // Second callback is steady-state gameplay: deadline-9 and deadline-1 both wait; deadline admits.
    await h.poll(2021 + period - 9);
    await h.poll(2021 + period - 1);
    assert.deepEqual(h.stamps, [2021], `fps=${OPTION_FPS[idx]} steady-state waits until deadline`);
    await h.poll(2021 + period);
    assert.deepEqual(h.stamps, [2021, 2021 + period]);
  }

  // Show arriving during an async gameplay Render keeps completed + 30 floor AND strict now + 10 > due.
  const asyncHost = createProductionCadenceHost({ pack: 1, workMs: 0 });
  asyncHost.c.setGameFps(22);
  asyncHost.c.screen = 'game';
  asyncHost.c.frameLoop.nativeTimer = { period: 45, deadline: 1045, busy: false, epoch: 0 };
  asyncHost.deferPaint();
  await asyncHost.poll(1045);
  assert.equal(asyncHost.c.frameLoop.nativeTimer.busy, true);
  asyncHost.setClock(1060);
  asyncHost.c.appHidden = true;
  asyncHost.c.onAppVisible();
  await asyncHost.completePaint(1100);
  assert.equal(asyncHost.c.frameLoop.nativeTimer.deadline, 1130);
  await asyncHost.poll(1120);
  assert.deepEqual(asyncHost.stamps, [1045]);
  await asyncHost.poll(1121);
  assert.deepEqual(asyncHost.stamps, [1045, 1121]);
});

test('ROP1-B111: late polls admit one frame without catch-up burst, keep 30 ms work floor, and leave packs 2-6 unchanged', async () => {
  for (const fps of [18, 22]) {
    const h = createProductionCadenceHost({ pack: 1, workMs: 2 });
    h.c.setGameFps(fps);
    const period = h.c.gameTickMs;
    h.c.screen = 'game';
    h.c.frameLoop.nativeTimer = { period, deadline: period, busy: false, epoch: 0 };

    // A 500 ms stall runs ONE callback and clamps the next reservation to armNow + 30.
    await h.poll(550);
    assert.deepEqual(h.stamps, [550]);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 582);
    await h.poll(581);
    assert.deepEqual(h.stamps, [550]);
    await h.poll(582);
    assert.deepEqual(h.stamps, [550, 582]);
  }

  // Heavy callback work (> period - 30) still enforces the 30 ms post-completion floor.
  const heavy = createProductionCadenceHost({ pack: 1, workMs: 40 });
  heavy.c.setGameFps(22);
  heavy.c.screen = 'game';
  heavy.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
  await heavy.poll(1000);
  assert.equal(heavy.c.frameLoop.nativeTimer.deadline, 1070);

  // Packs 2-6 retain their existing non-nativeTimer rAF cadence unchanged.
  for (let pack = 2; pack <= 6; pack += 1) {
    const other = createProductionCadenceHost({ pack, workMs: 0 });
    other.c.setGameFps(22);
    other.c.screen = 'game';
    other.c.lastTick = 1000;
    await other.poll(1044);
    assert.deepEqual(other.stamps, [], `pack ${pack} waits before 45 ms`);
    await other.poll(1045);
    assert.deepEqual(other.stamps, [1045], `pack ${pack} steps at 45 ms`);
    assert.equal(other.c.frameLoop.nativeTimer, undefined);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b112-loader-hide-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b112-loader-hide-playtime", async () => {
// Approved ROP1-B112 (S01-V01, round 10): Hide/Show while an in-game LoadFrame
// is pending pauses a running playtime clock and excludes the hidden interval,
// while preserving LoadFrame MainFrame_Null gas-timer continuity (round-9 S21),
// Approved ROP1-B108 for EventMgr frames, the already-paused happy-end clock,
// pre-game splash/boot-loading/title screens, and packs 2-6.
//
// Native ground truth (libroomofprey1.arm32):
// - EventMgr_onFunctions (0x388a0 -> opcode 25 at 0x38928 -> 0x38af0..0x38b1c)
//   stores the target map byte into _mapToLoad (0x8bd8d) and returns 0.
// - EventMgr_tickEvent (0x39510): once EventMgr_tick (0x39380) drains at
//   0x3960c..0x39614, a nonnegative _mapToLoad (0x39618..0x39628) calls
//   EventMgr_endEvent(0) (0x3800c at 0x3962c) and LoadFrame_setLoadWhat(7)
//   (0x4d548 at 0x39630..0x39634).
// - LoadFrame_setLoadWhat (0x4d548 -> LoadFrame_SetElementFunc 0x4d4ec ->
//   MainFrame_ElementAt 0x4da70 at 0x4d528) installs MainFrame_Null (0x4d974,
//   `bx lr`) for both nBASE_ShowNotify (0x8f5a0, [sp+4] at 0x4d520) and
//   nBASE_HideNotify (0x8f578, [sp] at 0x4d524).
// - GameFrame_PlaytimePause (0x3d6d8) tracks the pause flag at [G+0x30] and
//   running anchor at [G+0x28], banking `now - anchor` into _lPlayTime only on
//   PlaytimePause(1) (0x3d714..0x3d738, called in GameFrame_HideNotify 0x3d768
//   -> 0x3d774). Under MainFrame_Null, the APK leaves [G+0x30] == 0 and the
//   running anchor unchanged across Hide/Show while LoadFrame is pending,
//   charging hidden background time to the run's playtime.
// - Approved ROP1-B112 keeps pauseTimerForAppHide / resumeTimerAfterAppShow
//   pausing and re-anchoring a running in-game playtime clock across pending
//   LoadFrame Hide/Show, and clarifies ROP1-B80's exclusion to pre-game
//   splash, boot-loading (`screen === 'loading'`) and title screens.


const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function drainToRoom(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 500) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.chooseSelect(0);
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'expected room idle after draining event');
  session.drainEffects();
}

function prepareShippedMap7OpenedStairDoor() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  // Chapter 2 hall progression: after the five cell events (bits 0x2a..0x2e),
  // map 7 C0 runs F4 (spawning event 11), event 11 sets bit 48, door 4 enters
  // map 9 where event 7 runs shipped F17 to acquire key 24, and using key 24
  // on map 7 event 8 runs F17 (setting event bit 50 and entering map 13).
  // Returning via map 13 edge 2 leaves the player in map 7 with bit 50 == 1.
  for (const bit of [0x2a, 0x2b, 0x2c, 0x2d, 0x2e]) setSwitchEvent(session.game, bit, 1);
  session.loadMap(7);
  drainToRoom(session);

  assert.equal(session.inspect(11), true);
  drainToRoom(session);
  assert.equal(getSwitchEvent(session.game, 0x30), 1);

  assert.equal(session.inspect(4), true);
  drainToRoom(session);
  assert.equal(session.mapId, 9);

  assert.equal(session.inspect(7), true);
  drainToRoom(session);
  assert.deepEqual([...session.game.itemSlots], [24]);

  assert.equal(session.moveEdge(2), true);
  drainToRoom(session);
  assert.equal(session.mapId, 7);

  session.selectUseSlot(0);
  session.setUseCursorIndex(24);
  assert.equal(session.inspect(8), true);
  drainToRoom(session);
  assert.equal(session.mapId, 13);
  assert.equal(getSwitchEvent(session.game, 50), 1);

  assert.equal(session.moveEdge(2), true);
  drainToRoom(session);
  assert.equal(session.mapId, 7);
  assert.equal(getSwitchEvent(session.game, 50), 1);
  return session;
}

function createProductionLifecycleHost(session, { packId = 1, startMs = 1000 } = {}) {
  let now = startMs;
  session.gamePack = { ...session.gamePack, id: packId };
  const gate = { token: 1, issue() { this.token += 1; return this.token; }, isCurrent(token) { return token === this.token; } };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    INSPECT: false,
    GAME_TICK_MS: 55,
    MENU_CADENCE_MS: 50,
    TITLE_CADENCE_MS: 50,
    SPLASH_CADENCE_MS: 200,
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    lastMapId: session.mapId,
    lastPlacedMapId: session.mapId,
    lastDialogueKey: null,
    lastPanelSig: null,
    choiceOwner: null,
    miniLoaderOwner: null,
    pagesCache: { key: null, pages: [] },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    menuTickCount: 0,
    lastTick: startMs,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    lastSplashTick: 0,
    lastPlaytimeTick: startMs,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: startMs,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    quickSaveState: null,
    quickSaveGen: 0,
    nativeFramePrepareAtStart: null,
    gameTickMs: 55,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    gate,
    nativeMenu: {
      isOpen: () => false,
      snapshot: () => ({ open: false, tab: 0, leaf: false, choiceRef: false }),
    },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    pendingQuickSaveIsCurrent: () => false,
    frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    revalidateMenuOwnership() {},
    clearNativeFrameLoad() {},
    nativeFrameLoadBarrier: () => null,
    awaitNativeFrameLoad: () => null,
    isRoomIdle: snap => snap?.wait === null,
    paintOwner: { busy: () => false },
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    audioOwner: {
      snapshot: () => ({ ok: true, held: false, bgmKey: 'bgm:5' }),
      pauseBgm() {},
      deferBgmToRender: () => ({ id: 'loader-bgm' }),
      finishBgmRender: () => true,
      markNativeRoomReturn() {},
      markRoomTransition() {},
      nativeBgmPrepareProgress: () => null,
    },
    pack1HostBoundary: { flush() {} },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:5',
    ensureTrack() {},
    trackKeyFor: () => 'bgm:5',
    nativeMapBgmKey: () => 'bgm:5',
    dialogueKeyOf: snap => (snap?.dialogue ? `${snap.mapId}:${snap.dialogue.textId}` : null),
    mapTitleText: id => `map:${id}`,
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    syncChrome() {},
    renderGame: async () => {
      if (session.wait !== 'loader') session.didRender();
      return 'painted';
    },
    pauseWithBoundary(err) { throw err; },
    wrapHalt: err => err,
    reportError(err) { throw err; },
    document: { hidden: false },
  });
  disableFrameDelivery(c);

  return {
    c,
    session,
    get now() { return now; },
    at(ms) { now = ms; },
    advance(deltaMs) { now += deltaMs; return now; },
    async stepFrame(deltaMs) {
      now += deltaMs;
      c.frameLoop(now);
      await settle();
      return now;
    },
    hide() {
      if (c.document) c.document.hidden = true;
      c.api.appHidden();
    },
    show() {
      if (c.document) c.document.hidden = false;
      c.api.appVisible();
    },
  };
}

test('Approved ROP1-B112 (S01-V01): shipped map 7 event 8 F16 -> opcode 25 pending loader7 Hide (60 s) / Show excludes hidden playtime', async () => {
  const session = prepareShippedMap7OpenedStairDoor();
  const h = createProductionLifecycleHost(session, { startMs: 1000 });
  const { c } = h;

  // Inspecting opened stair door (map 7 event 8) selects F16: 2f 01 05 19 0d
  // (opcode 47 fade(1, 5) at dispatch, opcode 25(13) at tick 8, loader7 at tick 9).
  assert.equal(session.inspect(8), true);
  c.lastSnap = session.snapshot();
  assert.equal(session.wait, 'fade');
  assert.equal(session.funcQueue[0]?.id, 16);

  for (let tick = 1; tick <= 7; tick += 1) {
    await h.stepFrame(55);
    assert.equal(session.wait, 'fade', `fade tick ${tick}`);
    assert.equal(session.pendingLoader, null);
  }
  await h.stepFrame(55);
  assert.equal(session.wait, 'yield', 'tick 8 executes opcode 25(13)');
  assert.equal(session.pendingLoader, null);

  await h.stepFrame(55);
  assert.equal(session.wait, 'loader', 'tick 9 retires EventMgr and leaves loader7 pending');
  assert.deepEqual(session.pendingLoader, {
    kind: 7,
    reason: 'event-map',
    originMapId: 7,
    targetMapId: 13,
  });
  assert.equal(c.playtimeMs, 495);
  assert.equal(c.retainedNativePlaytimePaused, false);

  // Switch away 10 ms after the retiring event frame, while loader7 is pending.
  h.advance(10); // t = 1505
  h.hide();
  assert.equal(c.appHidden, true);
  assert.equal(c.retainedNativePlaytimePaused, true, 'Hide pauses running playtime on pending LoadFrame');
  assert.equal(c.playtimeMs, 505, 'Hide banks only the 10 ms visible span before backgrounding');
  assert.equal(c.lastPlaytimeTick, 1505);
  assert.equal(c.pendingAppTimerResume?.pausedPlaytime, true);
  assert.equal(c.pendingAppTimerResume?.pausedGas, false);

  // Remain hidden for 60 s (even if stray rAFs fire while hidden).
  h.advance(30000);
  c.frameLoop(h.now);
  h.advance(30000); // t = 61505 (60,000 ms hidden)
  assert.equal(c.playtimeMs, 505, 'hidden rAFs do not advance paused LoadFrame playtime');

  h.show();
  assert.equal(c.appHidden, false);
  assert.equal(c.retainedNativePlaytimePaused, false, 'Show resumes the playtime clock this Hide paused');
  assert.equal(c.playtimeMs, 505, '60 s hidden LoadFrame interval is excluded on Show');
  assert.equal(c.lastPlaytimeTick, 61505);
  assert.equal(c.retainedNativePlaytimeAnchor, 61505);
  assert.equal(c.frameLoop.nativeTimer.deadline, 61535);

  // Next scheduled Process (+30 ms after Show) consumes loader7 into map 13.
  await h.stepFrame(30); // t = 61535
  assert.equal(session.mapId, 13);
  assert.equal(session.pendingLoader, null);
  assert.equal(c.playtimeMs, 535, 'post-Show loader7 Process adds only the 30 ms visible span');

  // Drain map 13 entry to room idle and run one visible room frame (+55 ms).
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 40) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    await h.stepFrame(55);
  }
  assert.equal(session.wait, null);
  const beforeIdleFrame = c.playtimeMs;
  await h.stepFrame(55);
  assert.equal(c.playtimeMs, beforeIdleFrame + 55);
  assert.equal(c.playtimeMs, h.now - 1000 - 60000, 'playtime equals total elapsed minus the 60000 ms hidden LoadFrame interval');
});

test('Approved ROP1-B112 + round-9 S21: pending loader7 Hide/Show pauses playtime while keeping LoadFrame MainFrame_Null gas timer running', async () => {
  for (const [hiddenMs, expectExpired] of [[60000, false], [300000, true]]) {
    const session = prepareShippedMap7OpenedStairDoor();
    const h = createProductionLifecycleHost(session, { startMs: 1000 });
    const { c } = h;

    // Arm a running 5-minute (300,000 ms) gas countdown before entering F16.
    session.game.timer = { minutes: 5, running: true };
    c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);
    const armedTimer = c.timerRun;
    assert.equal(armedTimer.running, true);
    assert.equal(armedTimer.endsAt, 301000);

    assert.equal(session.inspect(8), true);
    c.lastSnap = session.snapshot();
    for (let tick = 1; tick <= 9; tick += 1) {
      await h.stepFrame(55);
    }
    assert.equal(session.wait, 'loader');
    assert.equal(session.pendingLoader?.kind, 7);
    assert.equal(c.playtimeMs, 495);

    // Hide at t = 1500 across hiddenMs while loader7 is pending.
    h.advance(5); // t = 1500
    h.hide();
    assert.equal(c.retainedNativePlaytimePaused, true, 'ROP1-B112 pauses playtime on pending LoadFrame');
    assert.equal(c.playtimeMs, 500);
    assert.equal(c.timerRun, armedTimer, 'LoadFrame Null Hide keeps gas timer identity');
    assert.equal(c.timerRun.running, true, 'LoadFrame Null Hide keeps gas timer running');
    assert.equal(c.pendingAppTimerResume?.pausedGas, false);

    h.advance(hiddenMs);
    h.show();
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.playtimeMs, 500, `hidden ${hiddenMs} ms excluded from playtime`);
    assert.equal(c.timerRun, armedTimer, 'LoadFrame Null Show keeps running gas timer anchor');
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 301000);

    if (!expectExpired) {
      assert.equal(c.timerRemainingMs(), 301000 - 61500);
    } else {
      assert.equal(c.timerRemainingMs(), 0);
      assert.ok(c.timerRemainingMs(true) < 0);
    }

    // Consume loader7 into map 13 and reach the first destination room paint.
    await h.stepFrame(30);
    let guard = 0;
    while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 40) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      await h.stepFrame(55);
    }
    assert.equal(session.mapId, 13);
    assert.equal(c.isRoomIdle(c.lastSnap), true);

    const receipt = {
      session,
      request: c.request,
      timer: c.timerRun,
      mapId: 13,
      remainingMs: c.timerRemainingMs(),
      expiryRemainingMs: c.timerRemainingMs(true),
      consumed: false,
    };
    assert.equal(c.finishNativeRoomTimerPaint(receipt), expectExpired);
    assert.equal(getSwitchEvent(session.game, 110), expectExpired ? 1 : 0);
  }
});

test('Approved ROP1-B108 + ROP1-B112: EventMgr fade frames before loader7 pause both gas and playtime, while happy-end, pre-game screens and packs 2-6 keep their rules', async () => {
  // 1. EventMgr fade frame during map 7 event 8 F16 (before tick 9 loader7):
  //    Approved ROP1-B108 pauses the running EventMgr gas timer AND ROP1-B77/B80 pauses playtime.
  {
    const session = prepareShippedMap7OpenedStairDoor();
    const h = createProductionLifecycleHost(session, { startMs: 1000 });
    const { c } = h;
    session.game.timer = { minutes: 5, running: true };
    c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);

    assert.equal(session.inspect(8), true);
    c.lastSnap = session.snapshot();
    for (let tick = 1; tick <= 4; tick += 1) {
      await h.stepFrame(55);
    }
    assert.equal(session.wait, 'fade');
    assert.equal(session.pendingLoader, null);

    h.advance(10); // t = 1230
    h.hide();
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.playtimeMs, 230);
    assert.equal(c.timerRun.running, false, 'Approved ROP1-B108 pauses EventMgr gas on Hide');
    assert.equal(c.pendingAppTimerResume?.pausedGas, true);

    h.advance(60000); // t = 61230
    h.show();
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.playtimeMs, 230);
    assert.equal(c.timerRun.running, true, 'Approved ROP1-B108 resumes EventMgr gas on Show');
    assert.equal(c.timerRun.endsAt, 61230 + (300000 - 230));
  }

  // 2. Already-paused happy-end clock (Network_AfterHappyEnd 0x573e8) stays paused
  //    across pending LoadFrame Hide/Show (loader10 gameover-credits, loader5 credits-menu).
  for (const pendingLoader of [
    { kind: 10, reason: 'gameover-credits', gameOverId: 2 },
    { kind: 5, reason: 'credits-menu', gameOverId: 2 },
  ]) {
    const session = prepareShippedMap7OpenedStairDoor();
    const h = createProductionLifecycleHost(session, { startMs: 1000 });
    const { c } = h;
    c.playtimeMs = 12345;
    c.retainedNativePlaytimePaused = true;
    c.retainedNativePlaytimeAnchor = 900;
    session.pendingLoader = pendingLoader;
    session.wait = 'loader';
    c.lastSnap = session.snapshot();

    h.at(2000);
    h.hide();
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.pendingAppTimerResume?.playtimeWasPaused, true);
    assert.equal(c.pendingAppTimerResume?.pausedPlaytime, false);
    assert.equal(c.playtimeMs, 12345);

    h.at(62000);
    h.show();
    assert.equal(c.retainedNativePlaytimePaused, true, `happy-end ${pendingLoader.reason} stays paused after Show`);
    assert.equal(c.playtimeMs, 12345);
  }

  // 3. Pre-game splash, boot-loading (`screen === 'loading'`) and title screens
  //    remain untouched by ROP1-B80 / ROP1-B112.
  for (const screenName of ['splash', 'loading', 'title']) {
    const session = prepareShippedMap7OpenedStairDoor();
    const h = createProductionLifecycleHost(session, { startMs: 1000 });
    const { c } = h;
    c.screen = screenName;
    h.at(5000);
    h.hide();
    h.at(65000);
    h.show();
    assert.equal(c.retainedNativePlaytimePaused, false, `${screenName} leaves pause bit untouched`);
    assert.equal(c.lastPlaytimeTick, 1000, `${screenName} leaves playtime tick untouched`);
    assert.equal(c.playtimeMs, 0, `${screenName} banks no playtime`);
  }

  // 4. Packs 2-6 keep shared pauseTimer() / resumeTimer() unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const session = prepareShippedMap7OpenedStairDoor();
    const h = createProductionLifecycleHost(session, { packId, startMs: 1000 });
    const { c } = h;
    c.startTimer(5, c.request);
    session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 7, targetMapId: 13 };
    session.wait = 'loader';
    c.lastSnap = session.snapshot();

    h.at(3000);
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, false, `pack ${packId} uses shared pauseTimer()`);
    h.at(63000);
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `pack ${packId} uses shared resumeTimer()`);
    assert.equal(c.timerRun.endsAt, 63000 + 298000);
  }
});

test('Approved ROP1-B112 (S01-V01, round 10) marker hygiene and corrected ROP1-B80 boot-loading wording in the Pack-1 host lanes', () => {
  const optionsSaves = readRop1HostFile('src/packs/rop1/adapters/options-saves.js');
  const hideFn = hostFunctionText(optionsSaves, 'appHidePlaytimeWanted');
  const showFn = hostFunctionText(optionsSaves, 'resumeShowPlaytime');

  assert.match(hideFn, /Approved ROP1-B112 \(S01-V01, round 10\):/);
  assert.match(showFn, /Approved ROP1-B112 \(S01-V01, round 10\):/);
  assert.doesNotMatch(readRop1HostSources(), /ORIGINAL-BUG\s+S01-V01/);
  assert.match(hideFn, /Approved ROP1-B80 \(S21-03\):[^\n]*pending LoadFrame[^\n]*boot-loading screen/);
  assert.doesNotMatch(hideFn, /leave splash, loading and title untouched/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b122-gas-monotonic-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b122-gas-monotonic-clock", async () => {
// Approved ROP1-B122 (S18-02): the APK anchors the gas countdown to
// _ZN18MIDASKernelManager11currentTimeEv 0x690b8 (ftime -> CLOCK_REALTIME) at
// GameFrame_TimerOn 0x3d15c and samples it again in GameFrame_drawTimer
// 0x3d660/0x3d688, so an automatic system-clock correction is charged as play.
// The approved port correction keeps the native banked remaining-ms format but
// samples a monotonic elapsed clock for start/resume/pause/draw and for the
// TimerOn/TimerPause strip-load interval (0x3d15c -> 0x3d110).

const WALL = 1_700_000_000_000;

function gasFixture() {
  let mono = 100000;
  let wall = WALL;
  let fired = 0;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, paused: false, halt: null, mg: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null, mapId: 17 }),
      fireTimerExpiry: () => { fired += 1; } },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false, secondary: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    // Two independent clocks: the wall clock is what the APK's ftime sees.
    Date: { now: () => wall }, performance: { now: () => mono },
    gameTouchClock: () => mono,
  });
  return { c, fired: () => fired,
    mono(value) { mono = value; }, wall(value) { wall = value; }, wallBy(ms) { wall += ms; } };
}

test('ROP1-B122: a +600000 ms wall correction does not expire a 10-minute gas clock', () => {
  const h = gasFixture(), c = h.c;
  c.startTimer(10, 1);
  assert.equal(c.timerRun.endsAt, 100000 + 600000, 'TimerOn anchors on the monotonic clock');
  assert.equal(c.timerRun.remainingMs, 600000);

  h.mono(110000);
  h.wall(WALL + 600000); // automatic network-time correction, 10 real seconds played
  assert.equal(c.timerRemainingMs(), 590000, 'the APK would report -10000 after ftime jumps');
  assert.equal(c.timerRemainingMs(true), 590000, 'drawTimer samples the same remaining span');
  c.tickTimer(1);
  assert.equal(c.timerExpired, false, 'the paint expiry test must not fire on the corrected wall clock');
  assert.equal(h.fired(), 0);
  assert.match(c.timerStatusText(), /9:50$/, 'the HUD counts 9:50 left, not an expired strip');

  // TimerPause 0x3d10c banks 10 real seconds; TimerPause(0) re-anchors them on
  // the monotonic clock even after another wall correction.
  c.pauseTimer();
  assert.equal(c.timerRun.remainingMs, 590000);
  assert.equal(c.timerRun.bankedElapsedMs, 10000);
  h.mono(115000);
  h.wallBy(600000);
  c.resumeTimer();
  assert.equal(c.timerRun.endsAt, 115000 + 590000, 'resume ignores the corrected wall clock');
  h.mono(120000);
  assert.equal(c.timerRemainingMs(), 585000, 'only 5 real seconds elapsed after resume');
});

function loadFixture() {
  let mono = 100000;
  let wall = WALL;
  const map = {
    id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
    strings: { entries: [] },
  };
  const mapsJson = { maps: [map] };
  const spritesJson = { sprites: [] };
  const imageDimensions = { 0: { w: 240, h: 206 } };
  const savedSession = new GameSession({ mapsJson, spritesJson, imageDimensions });
  savedSession.loadMap(0);
  savedSession.drainEffects();
  const data = new Map();
  const storage = {
    getItem(key) { mono += 5; wall += 5; return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
  saveGame(storage, 'manual:0', savedSession, {
    fingerprint: 'test', timerRemainingMs: 120000, playtimeMs: 60001,
  });
  const gate = { token: 1, issue() { this.token += 1; return this.token; }, isCurrent(token) { return token === this.token; } };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title',
    session: savedSession, request: 1,
    profile: { version: 1, options: [0, 1, 1, 4, 1], endings: [0, 0, 0] },
    Date: { now: () => wall }, performance: { now: () => mono }, gameTouchClock: () => mono,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    storage, mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions,
    characterData: { profileOfRow: () => 1, profileName: () => 'fixture profile' },
    fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0,
    retainedNativePlaytimePaused: false,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    pendingCheckpointPlaytimeResume: null,
    gate, notify() {}, renderGame() {}, buildInspector() {},
    minigameTimerStrip() { mono += 7; wall += 600000; return {}; },
  });
  return c;
}

test('ROP1-B122: the timer-strip load interval uses the monotonic clock, not ftime', () => {
  const c = loadFixture();
  c.loadFromSlot('manual:0');
  assert.equal(c.timerRun.bankedElapsedMs, 7,
    'TimerOn 0x3d15c / TimerPause 0x3d110 bank only the 7 ms strip decode');
  assert.equal(c.timerRun.remainingMs, 120000 - 7,
    'the +600000 ms wall correction inside the decode is not charged to gas');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b123-direction-monotonic-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b123-direction-monotonic-clock", async () => {
// Approved ROP1-B123 (S18-03): the APK stamps accepted direction downs and
// samples holds with _ZN18MIDASKernelManager11currentTimeEv 0x690b8 (ftime ->
// CLOCK_REALTIME): GameFrame_KeyPressed 0x3dc84/0x3dc9c/0x3dce8..0x3dd44 admits
// a matching DOWN when the signed gap is <=199 (including a negative gap after a
// backward correction), and Cursor_MoveAndCheck 0x31878/0x31a44/0x31a74 uses a
// 500 ms hold threshold on the same wall clock. The approved port correction
// stamps every accepted DOWN, the direction hold and the '#' history entry from
// one monotonic clock and requires 0 <= gap <= 199.

function makeSession() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context, { gamePack: ROP1_PACK });
  session.loadMap(0);
  session.drainEffects();
  return session;
}

function make() {
  let mono = 100000;
  let wall = 100000;
  const session = makeSession();
  const gate = { token: 7, issue() { this.token += 1; return this.token; }, isCurrent(token) { return token === this.token; } };
  const c = createRop1HostContext({
    session, screen: 'game', request: 7, nativeCursorOwner: null, GAME_PACK: { id: 1 },
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, lastSnap: session.snapshot(),
    Date: { now: () => wall },
    gameTouchClock: () => mono,
    performance: { now: () => mono },
    gate,
    nativeMenu: {
      isOpen: () => false,
      snapshot: () => ({ open: false, tab: 0, leaf: false, choiceRef: false }),
    },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, pack1InputLive: () => true,
  });
  return {
    c, session,
    at(m, w) { mono = m; wall = w; },
    cursorX: () => session.snapshot().cursor.x,
  };
}

test('ROP1-B123: a backward wall correction does not turn a 300 ms gap into a double tap', () => {
  const h = make(), c = h.c;
  const startX = h.cursorX();
  h.at(100000, 100000);
  c.moveSessionCursor(1, 0, false);
  c.releaseNativeRoomKey('right');
  // 300 real milliseconds later the OS corrects the wall clock backward 1 s.
  h.at(100300, 99300);
  c.moveSessionCursor(1, 0, false);
  c.processNativeCursorInput();
  // The APK would accept gap -700 as a double (GameFrame_KeyPressed 0x3dd34
  // accepts any negative high word) and move 40px; the approved port keeps 6.
  assert.equal(h.cursorX() - startX, 6, 'monotonic gap 300 is not a 199 ms double tap');
  assert.equal(h.session.nativeCursorInput.directionKeys.pendingDouble, false);
});

test('ROP1-B123: a forward wall correction does not accelerate a 100 ms hold to 9px', () => {
  const h = make(), c = h.c;
  const startX = h.cursorX();
  h.at(100000, 100000);
  c.moveSessionCursor(1, 0, false);
  // 100 real milliseconds of holding, spanning a +1 s automatic correction.
  h.at(100100, 101100);
  c.processNativeCursorInput();
  // Cursor_MoveAndCheck 0x31878/0x31a44 would see a 1100 ms wall hold and
  // install motion2/step 9; the approved port still sees 100 ms and moves 6.
  assert.equal(h.cursorX() - startX, 6, 'monotonic hold 100 <= 500 keeps the slow 6px step');
  assert.equal(h.session.nativeCursorInput.directionKeys.fastMotionSet, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b125-keyword-category-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b125-keyword-category-frame", async () => {
// Approved ROP1-B125 (S12-01, round 14): a keyboard category change takes effect
// at once for keys in the same frame, rather than deferring the rebuild to drawBg.
// Native APK: KeywordMenu_KeyPressedInTab 0x4c870..0x4c8a4 stored raw _keyWordType
// and left count/selection untouched until KeywordMenu_drawBg 0x4cdc4..0x4cdd0;
// KeywordDscMenu_OnMsgOpen 0x4bdb0 opened _enAbledKeywordIdx of the stale category.

const root = resolve(__TESTS_DIR, '..');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const noop = () => {};
const categoryIds = category => Array.from({ length: 80 }, (_, id) => id)
  .filter(id => getKeywordCategory(catalogs, id) === category);

function make({ focus = 'category', category = 0, allKeywords = false } = {}) {
  const owner = createMenuOwner('keyword-unit');
  const states = new Array(80).fill(0);
  for (const id of [...categoryIds(0).slice(0, 1), ...categoryIds(1).slice(0, 4), ...categoryIds(2).slice(0, 2)]) states[id] = 3;
  if (allKeywords) states.fill(2);
  const packed = new Array(20).fill(0);
  states.forEach((state, id) => { packed[id >> 2] |= state << (6 - 2 * (id & 3)); });
  const session = { gamePack: { id: 1 }, snapshot: () => ({ switches: { keywords: packed } }) };
  const leaf = createKeywordMenu({ keywordStates: states, catalogs, category, focus, owner });
  const target = { kind: 'keyword', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(2);
  const adapter = createRecordingAdapter();
  const gate = { token: 1, issue() { this.token += 1; return this.token; }, isCurrent(token) { return token === this.token; } };
  const c = createRop1HostContext({
    secondary: target, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: 1 }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null,
    gate, nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, notify: message => { throw new Error(message); },
    itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    adapter, renderer: { present: noop },
  });
  return { c, target, owner };
}

test('Approved ROP1-B125 (S12-01): Right then confirm then confirm in same frame opens newly selected category keyword', () => {
  const h = make();
  // Starts in category 0 with count 1.
  assert.equal(h.target.leaf.category, 0);
  assert.equal(h.target.leaf.focus, 'category');

  // Input sequence all within one frame before any Render/paint:
  h.c.secondaryKey('right'); // switches category 0 -> 1
  h.c.secondaryKey('confirm'); // enters grid
  h.c.secondaryKey('confirm'); // opens detail

  assert.ok(h.target.detail, 'keyword detail must be open');
  assert.equal(h.target.detail.kind, 'keyword-detail');
  const openedCategory = getKeywordCategory(catalogs, h.target.detail.id);
  assert.equal(openedCategory, 1, 'opened keyword must belong to newly selected category 1, not stale category 0');
});

test('Approved ROP1-B125 (S12-01): Right then Down enters grid of newly selected category immediately', () => {
  const h = make();
  assert.equal(h.target.leaf.category, 0);

  h.c.secondaryKey('right');
  h.c.secondaryKey('down');

  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.target.leaf.count, 4);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b126-keyword-64-grant.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b126-keyword-64-grant", async () => {
// Approved ROP1-B126 (S12-V01, round 14): grant keyword 64 ("지애의 비밀")
// right after keyword 33 in map 12 chunks 20 and 21 (Muyeol deduction dialogue).
// Native APK: setSwitchKeyword 0x3b7b4 was called only by EventMgr_setSwitch 0x380fc
// (opcode 56 at 0x381d0) and GameOver_initGame 0x3e308; keyword 64 was omitted
// from all shipped map scripts, leaving it forever unacquirable (0/80 never 80/80).

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drainToRoomIdle(session, limit = 1000) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
}

function runChunkAndCollectPopups(session, chunkId, limit = 1000) {
  const map12 = mapsJson.maps.find(m => m.id === 12);
  const instructions = session.decodeFunction(map12, chunkId);
  session.funcQueue.push({ id: chunkId, pc: 0, instructions });
  const popups = [];
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.wait === 'popup') {
      popups.push({ ...v.popup });
      session.dismissPopup();
    } else if (v.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (v.wait === 'select') {
      session.respondSelect(0);
    } else if (v.status !== 'waiting') {
      break;
    } else {
      session.tick();
    }
  }
  return popups;
}

test('Approved ROP1-B126 (S12-V01): map 12 chunks 20 and 21 grant keyword 33 then keyword 64 in order', () => {
  for (const chunkId of [20, 21]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
    session.loadMap(12);
    drainToRoomIdle(session);

    assert.equal(getSwitchKeyword(session.game, 33), 0);
    assert.equal(getSwitchKeyword(session.game, 64), 0);

    const popups = runChunkAndCollectPopups(session, chunkId);
    assert.equal(popups.length, 2, `chunk ${chunkId} must produce exactly 2 popups`);
    assert.equal(popups[0].type, 2);
    assert.equal(popups[0].keywordId, 33, 'first popup must be keyword 33');
    assert.equal(popups[1].type, 2);
    assert.equal(popups[1].keywordId, 64, 'second popup must be keyword 64');

    assert.equal(getSwitchKeyword(session.game, 33), 2, 'keyword 33 must be set to 2');
    assert.equal(getSwitchKeyword(session.game, 64), 2, 'keyword 64 must be set to 2');
  }
});

test('Approved ROP1-B126 (S12-V01): map 12 chunk 22 grants only keyword 33 and leaves keyword 64 unchanged', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  assert.equal(getSwitchKeyword(session.game, 33), 0);
  assert.equal(getSwitchKeyword(session.game, 64), 0);

  const popups = runChunkAndCollectPopups(session, 22);
  assert.equal(popups.length, 1);
  assert.equal(popups[0].keywordId, 33);
  assert.equal(getSwitchKeyword(session.game, 33), 2);
  assert.equal(getSwitchKeyword(session.game, 64), 0, 'chunk 22 must not grant keyword 64');
});

test('Approved ROP1-B126 (S12-V01): repeat grant respects old <= 1 opcode-56 gate', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  // Pre-acquire both keywords (e.g. from previous playthrough/cycle)
  setSwitchKeyword(session.game, 33, 2);
  setSwitchKeyword(session.game, 64, 2);

  const popups = runChunkAndCollectPopups(session, 20);
  assert.equal(popups.length, 0, 'already acquired keywords must not trigger popups');
  assert.equal(getSwitchKeyword(session.game, 33), 2);
  assert.equal(getSwitchKeyword(session.game, 64), 2);
});

test('Approved ROP1-B126 (S12-V01): keyword 64 round-trips in serialize/deserialize and checkpoints', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  setSwitchKeyword(session.game, 64, 2);
  assert.equal(getSwitchKeyword(session.game, 64), 2);

  const serialized = session.serialize();
  const restored = GameSession.deserialize(serialized, { mapsJson, spritesJson, imageDimensions });
  assert.equal(getSwitchKeyword(restored.game, 64), 2);

  const cp = session.exportCheckpoint();
  const restoredCp = GameSession.importCheckpoint(cp, { mapsJson, spritesJson, imageDimensions });
  assert.equal(getSwitchKeyword(restoredCp.game, 64), 2);
});

test('Approved ROP1-B126 (S12-V01): notebook category 1 includes keyword 64 metadata and correct pageCount', () => {
  assert.equal(getKeywordCategory(catalogs, 64), 1);
  assert.equal(getKeywordSubject(catalogs, 64), '지애의 비밀');
  // Approved ROP1-B318 (S20-04) serves '알코올중독' (standard loanword).
  assert.match(getKeywordDsc(catalogs, 64), /알코올중독/);

  // Notebook enabled list with all 80 keywords acquired
  const allStates = Array(80).fill(2);
  const cat1Enabled = buildKeywordEnabledIds(allStates, 1, catalogs);
  assert.ok(cat1Enabled.includes(64), 'keyword 64 must appear in category 1 enabled list');
  assert.equal(cat1Enabled.length, 43, 'category 1 holds 43 total keywords');
  assert.equal(keywordPageCount(cat1Enabled), 2, '25-per-page grid needs exactly 2 pages');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b127-popup-key-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b127-popup-key-repeat", async () => {
// Approved ROP1-B127 (S13-V01, round 14):
// The APK MiniGame_KeyPressed 0x53ff0 latched any ACTION_DOWN where _iKeyCode==-9999,
// ignoring repeat count (MainActivity.dispatchKeyEvent getRepeatCount() > 0 ignored by
// onHandleEvent 0x56964). MiniGame_KeyProc 0x542ac acknowledges intro popup (popup 0)
// at 0x542f8..0x54390 and result popups (popups 2/3) at 0x54360..0x5438c on OK (-5/0x35)
// or CLR (-16). In Break (ID 0) and Dry (ID 1), holding OK to break the wall or heat the
// last cell caused the subsequent auto-repeat key-down to acknowledge the success popup
// one frame after opening, dismissing it unseen.
// Approved ROP1-B127 correction: auto-repeat acknowledge keys (Enter/Space/Digit5/Escape,
// KeyboardEvent.repeat === true) never acknowledge a minigame popup; only a fresh press
// or touch does. MiniGame_KeyPressed still latches every other key into the first-key
// slot (0x54010..0x5402c) and KeyProc 0x5430c / 0x54384..0x5438c leaves a non-ack key
// latched while it is down, so a fresh OK is not admitted until that key is released.
// The latch object stays {key, code}: repeat is decided on the raw event in routeKeyEvent.

const makeScheduler = () => {
  let nextId = 1;
  const pending = new Map();
  return {
    requestFrame: (cb) => {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      pending.delete(id);
    },
    flush: (t) => {
      const jobs = [...pending.values()];
      pending.clear();
      for (const job of jobs) job(t);
    },
  };
};

describe('Approved ROP1-B127: auto-repeating keys never acknowledge minigame popups', () => {
  it('Break (ID 0): held repeating OK does not acknowledge intro or result popup; fresh press acknowledges', () => {
    const session = createMiniGame(0);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // 1. Intro popup (popup === 0): auto-repeat Enter must not dismiss
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'repeat Enter must not acknowledge intro popup');

    // Fresh press of Enter dismisses intro popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter acknowledges intro popup');

    // 2. Play Break: 1 hit left to break wall
    session.counters = [14, 15, 15, 15, 15, 15];
    session.selected = 0;

    // Hit the wall
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'breaking wall opens success popup 2');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // 3. User holds OK: auto-repeat keydown arrives with repeat: true
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeat Enter must not acknowledge result popup 2');
    assert.equal(ctl.finished, false, 'controller must not finish on repeat Enter');
    assert.equal(exited, null);

    // Another repeat event in next frame
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeatedly held Enter must leave result popup open');
    assert.equal(ctl.finished, false);

    // 4. Release key and fresh press acknowledges and exits
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges result popup and finishes');
    assert.equal(exited?.outcome, 'success');
  });

  it('Dry (ID 1): held repeating OK heats gameplay cell but never acknowledges intro or result popup', () => {
    const session = createMiniGame(1);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeDryerInput: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // 1. Intro popup: repeat Enter must not dismiss
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'repeat Enter must not dismiss Dry intro popup');

    // Fresh press dismisses intro popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter dismisses Dry intro popup');

    // 2. Setup 3 regions complete, 4th region heating
    session.stages = [2, 2, 2, 1];
    session.heat = [3000, 3000, 3000, 2700];
    session.selected = 3;

    // Start heating with held OK; a later auto-repeat DOWN while popup === -1
    // must keep heating (MiniGame_KeyPressed 0x53ff0, slot already occupied).
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 2900, 'held OK heats cell in gameplay');
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'all regions stage 2 opens success popup 2');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // 3. User was holding OK through the win: auto-repeat keydown arrives
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeat Enter must not acknowledge result popup 2');
    assert.equal(ctl.finished, false, 'controller must not finish on repeat Enter');
    assert.equal(exited, null);

    // 4. Release and fresh press acknowledges and exits
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges result popup and finishes');
    assert.equal(exited?.outcome, 'success');
  });

  it('Lock (ID 4): auto-repeating OK does not acknowledge failure popup 3; fresh press does', () => {
    const session = createMiniGame(4);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // Dismiss intro with fresh Enter
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);

    // Confirm wrong lock combination -> failure popup 3 opens
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 3, 'wrong combination opens failure popup 3');
    assert.equal(ctl.finished, false);

    // Repeated OK must not acknowledge failure popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 3, 'repeat Enter must not acknowledge failure popup');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // Fresh Enter acknowledges failure popup
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges failure popup and finishes');
    assert.equal(exited?.outcome, 'failure');
  });

  it('Touch continues to acknowledge popups immediately', () => {
    // Touch on Dry intro popup
    const sDry = createMiniGame(1);
    const ctlDry = createMiniGameController(sDry, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    assert.equal(sDry.snapshot().popup, 0);
    ctlDry.queueNativeDryerPoint({ x: 50, y: 50 });
    ctlDry.step();
    assert.equal(sDry.snapshot().popup, -1, 'touch acknowledges Dry intro popup');

    // Touch on Break result popup
    const sBreak = createMiniGame(0);
    let breakExited = null;
    const ctlBreak = createMiniGameController(sBreak, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { breakExited = r; },
    });
    ctlBreak.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctlBreak.step();
    sBreak.counters = [14, 15, 15, 15, 15, 15];
    sBreak.selected = 0;
    ctlBreak.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctlBreak.step();
    assert.equal(sBreak.snapshot().popup, 2);

    ctlBreak.queueNativeWallPoint({ x: 50, y: 50 });
    ctlBreak.step();
    assert.equal(ctlBreak.finished, true, 'touch acknowledges Break result popup');
    assert.equal(breakExited?.outcome, 'success');
  });

  it('fresh and repeating keys latch as {key, code} without a repeat field', () => {
    // MiniGame_KeyPressed 0x53ff0 stores only the raw key code; the port latch
    // is {key, code}. routeKeyEvent decides KeyboardEvent.repeat on the raw event.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(Object.hasOwn(ctl._pendingNativeKey, 'repeat'), false);
    ctl.routeKeyUp({ key: 'ArrowUp', code: 'ArrowUp' });
    ctl.step();
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
    assert.equal(Object.hasOwn(ctl._pendingNativeKey, 'repeat'), false);
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Break intro slot so a fresh OK does not acknowledge', () => {
    // KeyProc 0x542f8..0x54310: popup 0 returns at 0x5430c for any key other
    // than OK (-5), '5' (0x35) or CLR (-16), leaving _iKeyCode latched.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'repeating ArrowRight latches under intro popup 0');
    ctl.step();
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'fresh Enter is not latched while ArrowRight occupies the slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'intro stays open while the non-ack key is down');
    ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter acknowledges after the slot is freed');
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Break result slot so a fresh OK does not acknowledge', () => {
    const session = createMiniGame(0);
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    session.counters = [14, 15, 15, 15, 15, 15];
    session.selected = 0;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 2);
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' });
    ctl.step();
    assert.equal(session.snapshot().popup, 2);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'fresh Enter is not latched while ArrowRight occupies the result slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'result popup stays open while the non-ack key is down');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);
    ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true);
    assert.equal(exited?.outcome, 'success');
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Dry intro slot so a fresh OK does not acknowledge', () => {
    const session = createMiniGame(1);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowLeft', code: 'ArrowLeft' });
    ctl.step();
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowLeft', code: 'ArrowLeft' },
      'fresh Enter is not latched while ArrowLeft occupies the Dry intro slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    ctl.destroy();
  });

  it('Break (ID 0): repeating OK during gameplay (popup -1) still hits the wall', () => {
    // After KeyProc 0x54440..0x5444c stores -9999, the next ACTION_DOWN (including
    // an OS auto-repeat) latches at MiniGame_KeyPressed 0x53ff0 and hits again.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    session.counters = [10, 15, 15, 15, 15, 15];
    session.selected = 0;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().counters[0], 11);
    assert.equal(session.snapshot().popup, -1);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().counters[0], 12, 'repeat Enter during play still hits');
    assert.equal(session.snapshot().popup, -1);
    ctl.destroy();
  });

  it('Dry (ID 1): repeating OK during gameplay (popup -1) keeps heating the cell', () => {
    const session = createMiniGame(1);
    let nowMs = 1000;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    session.stages = [2, 2, 2, 1];
    session.heat = [3000, 3000, 3000, 2700];
    session.selected = 3;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 2900);
    assert.equal(session.snapshot().popup, -1);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 3100, 'repeat Enter during play still heats');
    assert.equal(session.snapshot().popup, 2);
    assert.equal(ctl.finished, false);
    ctl.destroy();
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b132-minimap-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b132-minimap-playtime", async () => {
// Approved ROP1-B132 (S18-01, round 14): key 42 ('*', minimap) pauses playtime
// (GameFrame_PlaytimePause(1), as notebook -16/7/9 and quick-save 0 arms do)
// when the minimap opens, and the matching resume happens in GameFrame_Process
// when returning to the room, so minimap dwell is not counted as play time and
// the saved total (GameData_SaveGame 0x3be64, clamp 359,999,000 ms) excludes it.
// Preserves inherited pause state across Hide/Show while minimap is open
// (consistent with Approved ROP1-B77 / ROP1-B80).
//
// Native ground truth (libroomofprey1.arm32):
// - GameFrame_KeyProcess (0x3d784 -> jump table 0x3d7cc, index keycode + 0x10):
//   The slot for key 42 ('*') at 0x3d8b4 branches to 0x3da00:
//     0x3da00: mov r0, #1
//     0x3da04: bl  #0x3d0cc <GameFrame_TimerPause>
//     0x3da08: bl  #0x56504 <MiniMap_OnMsgMiniMap>
//     0x3da0c: ldr r3, [r4, r5]
//     0x3da10: ldr r0, [r3]
//     0x3da14: b   #0x3d938
//   No call to GameFrame_PlaytimePause (0x3d6d8).
//   By contrast, notebook arm 0x3d8f4 (keys -16, 55, 57) and quick-save arm
//   0x3da18 (key 48) call both TimerPause(1) and PlaytimePause(1) (0x3d900 / 0x3da24)
//   before GMenuFrame_OnMsgGameMenu / QuikSave_OnMsgOpen.
// - GameFrame_PlaytimePause (0x3d6d8):
//   Tracks the pause flag at byte [G+0x30] and running anchor at [G+0x28].
//   PlaytimePause(1) (0x3d714..0x3d738) banks `now - anchor` into _lPlayTime
//   (GOT 0x3b0) and sets [G+0x30] = 1; PlaytimePause(0) (0x3d6e8..0x3d710)
//   re-anchors [G+0x28] and clears [G+0x30] = 0.
// - MiniMap_OnMsgMiniMap (0x56504):
//   Installs MainFrame_Null (0x4d974) as Process, so GameFrame_Process does not
//   resume playtime while minimap is open.
// - GameData_SaveGame (0x3be64):
//   Stores ForRank(_lPlayTime) (0x3bf84, GOT 0x3b0) clamped to 359,999,000 ms.
// - Approved ROP1-B132:
//   The port corrects the APK's omission: opening the minimap invokes
//   PlaytimePause(1), pausing the playtime clock and excluding minimap dwell.


const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function drainToRoom(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 500) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.chooseSelect(0);
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'expected room idle after draining event');
  session.drainEffects();
}

function createProductionMinimapHost({ packId = 1, startMs = 1000, mapId = 7 } = {}) {
  let now = startMs;
  const listeners = new Map();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.gamePack = { ...session.gamePack, id: packId };
  session.loadMap(mapId);
  drainToRoom(session);
  const gate = { token: 1, issue() { this.token += 1; return this.token; }, isCurrent(token) { return token === this.token; } };

  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    INSPECT: false,
    GAME_TICK_MS: 55,
    MENU_CADENCE_MS: 50,
    TITLE_CADENCE_MS: 50,
    SPLASH_CADENCE_MS: 200,
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    lastMapId: session.mapId,
    lastPlacedMapId: session.mapId,
    lastDialogueKey: null,
    lastPanelSig: null,
    choiceOwner: null,
    miniLoaderOwner: null,
    pagesCache: { key: null, pages: [] },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    menuTickCount: 0,
    lastTick: startMs,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    lastSplashTick: 0,
    lastPlaytimeTick: startMs,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: startMs,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    quickSaveState: null,
    quickSaveGen: 0,
    nativeFramePrepareAtStart: null,
    gameTickMs: 55,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    gate,
    nativeMenu: {
      isOpen: () => false,
      snapshot: () => ({ open: false, tab: 0, leaf: false, choiceRef: false }),
    },
    quickSaveOwnsInput: () => false,
    pendingQuickSaveIsCurrent: () => false,
    frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    revalidateMenuOwnership() {},
    clearNativeFrameLoad() {},
    nativeFrameLoadBarrier: () => null,
    awaitNativeFrameLoad: () => null,
    isRoomIdle: snap => snap?.wait === null,
    paintOwner: { busy: () => false },
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    audioOwner: {
      snapshot: () => ({ ok: true, held: false, bgmKey: 'bgm:5' }),
      pauseBgm() {},
      deferBgmToRender: () => ({ id: 'loader-bgm' }),
      finishBgmRender: () => true,
      markNativeRoomReturn() {},
      markRoomTransition() {},
      nativeBgmPrepareProgress: () => null,
    },
    pack1HostBoundary: { flush() {} },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:5',
    ensureTrack() {},
    trackKeyFor: () => 'bgm:5',
    nativeMapBgmKey: () => 'bgm:5',
    tickDialogueReveal: () => false,
    pendingScriptBgm: null,
    dialogueKeyOf: snap => (snap?.dialogue ? `${snap.mapId}:${snap.dialogue.textId}` : null),
    mapTitleText: id => `map:${id}`,
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    syncChrome() {},
    renderGame: async () => 'painted',
    pauseWithBoundary(err) { throw err; },
    wrapHalt: err => err,
    reportError(err) { throw err; },
    document: { hidden: false },
  });
  disableFrameDelivery(c);

  c.minimapController = c.createMinimapController({
    getSession: () => c.session,
    getSnapshot: s => s.snapshot(),
    buildPlan: () => ({ available: true, titles: ['Map 0'] }),
    getToken: () => c.request,
    isCurrent: token => token === c.request,
    timerRunning: () => c.timerRun.running,
    isSceneBusy: () => false,
    onPauseTimer: () => c.pauseTimer(),
    onResumeTimer: () => {
      if (c.session?.gamePack?.id !== 1) c.resumeTimer();
    },
    onRestoreFrameRate: () => {},
    syncChrome: () => {},
    focusClose: () => {},
    focusGame: () => {},
    repaintScene: () => {},
    notify: (msg) => { throw new Error(msg); },
    paint: () => Promise.resolve('painted'),
  });
  // The frame loop resolves the minimap owner through runtime/ports/api. Keep
  // the fixture controller as the single live cell for all three lookups.
  c.ports.minimapController = c.minimapController;
  c.api.minimapController = c.minimapController;

  return {
    c,
    session,
    get now() { return now; },
    at(ms) { now = ms; },
    advance(deltaMs) { now += deltaMs; return now; },
    async stepFrame(deltaMs) {
      now += deltaMs;
      c.frameLoop(now);
      await settle();
      return now;
    },
    hide() {
      if (c.document) c.document.hidden = true;
      c.api.appHidden();
    },
    show() {
      if (c.document) c.document.hidden = false;
      c.api.appVisible();
    },
  };
}

test('Approved ROP1-B132 (S18-01): key 42 / minimap open pauses playtime and excludes minimap dwell', async () => {
  const h = createProductionMinimapHost({ startMs: 1000 });
  const { c } = h;

  // Initial room idle: advance 1100 ms of gameplay.
  for (let elapsed = 0; elapsed < 1100; elapsed += 55) {
    await h.stepFrame(55);
  }
  assert.equal(c.playtimeMs, 1100, 'initial room idle advances playtime');
  assert.equal(c.retainedNativePlaytimePaused, false);

  // Queue key 42 / minimap open (GameFrame_KeyProcess jump table slot 0x3d8b4 -> 0x3da00).
  c.pendingNativeMenuOpen = {
    session: c.session,
    request: c.request,
    timer: c.timerRun,
    mapId: c.session.mapId,
    kind: 'minimap',
    keyboard: true,
  };

  // Process the frame where KeyProcess admits the minimap opening.
  await h.stepFrame(55);
  assert.equal(c.minimapController.isOpen(), true, 'minimap modal must be open');
  // Approved ROP1-B132: playtime must be paused upon minimap opening.
  assert.equal(c.retainedNativePlaytimePaused, true, 'minimap open must pause playtime');

  const playtimeAtOpen = c.playtimeMs;
  assert.equal(playtimeAtOpen, 1155, 'banked room playtime at open');

  // Spend 5000 ms inside the minimap.
  for (let elapsed = 0; elapsed < 5000; elapsed += 55) {
    await h.stepFrame(55);
  }
  assert.equal(c.minimapController.isOpen(), true);
  // Playtime must NOT increase while inside minimap.
  assert.equal(c.playtimeMs, playtimeAtOpen, 'minimap dwell must not be added to playtime');

  // Close minimap modal (MiniMap_KeyPressed 0x566d4 -> closeModal).
  assert.equal(c.minimapController.close(), true);
  assert.equal(c.minimapController.isOpen(), false);

  // Next room idle Process resumes playtime (GameFrame_Process 0x3dd78..0x3dddc).
  await h.stepFrame(55);
  assert.equal(c.retainedNativePlaytimePaused, false, 'returning to room must resume playtime');

  // Advance 1100 ms of room gameplay after minimap close.
  for (let elapsed = 0; elapsed < 1100; elapsed += 55) {
    await h.stepFrame(55);
  }

  // Total playtime must only be the room times (1155 ms before + 1100 ms after = 2255 ms),
  // completely excluding the 5000 ms minimap dwell!
  assert.equal(c.playtimeMs, playtimeAtOpen + 1100, 'minimap dwell must remain excluded after return to room');
});

test('Approved ROP1-B132 / ROP1-B77 / ROP1-B80: Hide/Show while minimap is open retains playtime pause', async () => {
  const h = createProductionMinimapHost({ startMs: 1000 });
  const { c } = h;

  // Run 1100 ms in room.
  for (let elapsed = 0; elapsed < 1100; elapsed += 55) {
    await h.stepFrame(55);
  }
  const initialRoomTime = c.playtimeMs;
  assert.equal(initialRoomTime, 1100);

  // Open minimap.
  c.pendingNativeMenuOpen = {
    session: c.session,
    request: c.request,
    timer: c.timerRun,
    mapId: c.session.mapId,
    kind: 'minimap',
  };
  await h.stepFrame(55);
  assert.equal(c.minimapController.isOpen(), true);
  assert.equal(c.retainedNativePlaytimePaused, true);
  const playtimeAtOpen = c.playtimeMs;

  // App is hidden while minimap is open.
  h.hide();
  assert.equal(c.retainedNativePlaytimePaused, true);

  // Hidden interval passes (10 seconds in background).
  h.advance(10000);

  // App is shown while minimap is still open.
  h.show();
  // Approved ROP1-B77 / ROP1-B80: inherited pause must stay paused on Show!
  assert.equal(c.retainedNativePlaytimePaused, true, 'Show must retain inherited minimap playtime pause');

  // Dwell in minimap for another 2000 ms after show.
  for (let elapsed = 0; elapsed < 2000; elapsed += 55) {
    await h.stepFrame(55);
  }
  assert.equal(c.playtimeMs, playtimeAtOpen, 'neither hidden duration nor minimap dwell added');

  // Close minimap.
  assert.equal(c.minimapController.close(), true);

  // Next room process resumes playtime.
  await h.stepFrame(55);
  assert.equal(c.retainedNativePlaytimePaused, false);

  // 1100 ms more in room.
  for (let elapsed = 0; elapsed < 1100; elapsed += 55) {
    await h.stepFrame(55);
  }
  assert.equal(c.playtimeMs, playtimeAtOpen + 1100);
});

test('Approved ROP1-B132: Pack 2 minimap does not touch Pack 1 playtime pause state', async () => {
  const h = createProductionMinimapHost({ packId: 2, startMs: 1000 });
  const { c } = h;

  assert.equal(c.retainedNativePlaytimePaused, false);
  c.pendingNativeMenuOpen = {
    session: c.session,
    request: c.request,
    timer: c.timerRun,
    mapId: c.session.mapId,
    kind: 'minimap',
  };
  await h.stepFrame(55);
  // For pack 2, retainedNativePlaytimePaused is not set.
  assert.equal(c.retainedNativePlaytimePaused, false, 'pack 2 must not touch pack 1 playtime pause');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b150-out-of-range-object-writes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b150-out-of-range-object-writes", async () => {
/** Approved ROP1-B150 (S01-V01): shipped scripts address object slots the map never loaded.
 *
 * Native: loadEvtObj 0x3a470 stores the authored door count in _iIDMap[0x17]
 * (0x3a4a4), the placed-sprite count in _iIDMap[0x18] (0x3a6a8) and zeroes
 * the zone count _iIDMap[0x19] (0x3a778); only condition 3's
 * EvtObject_makeZoneObj 0x3a3dc appends zones. EventMgr_setObjScript 0x384ac
 * dispatches op30 to AniObject_SetMotion 0x39a58 (store [record+0x24]) plus
 * setSwitchNpc 0x3baf8, op32 to EvtObject_SetDoorState 0x3a1f4 (store
 * [record+0x10]) plus Cursor_CheckObject, and op33 kind 6 to Objects_setShow
 * 0x5a604 (store [record+0x10]) with no bounds check, so the APK only dirties
 * unused slots of its 30-entry static arrays. The approved port correction
 * skips those out-of-range stores for pack 1 while keeping every in-range
 * write and the opcode's pc/timing.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

const fresh = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

function drive(session, { stop = null, limit = 300000 } = {}) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.error) throw new Error(`drive halted: ${v.error.message}`);
    if (stop !== null && stop(v)) return v;
    if (v.wait === null && v.queue.length === 0) return v;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

/** Fresh NEW GAME driven through the real 105->106->0 opening to room idle. */
function opening() {
  const session = fresh();
  session.startNewGame();
  drive(session);
  session.drainEffects();
  return session;
}

test('map 22 op32 door slot 1 is skipped while door 0 in the same chunk still writes', () => {
  const session = opening();
  // Entry condition chunk 0 selects function 2 when event bit 98 is set and
  // bits 103/108 are clear; function 2 is 20 64 | 20 65 (op32 door 0, door 1).
  setSwitchEvent(session.game, 108, 0);
  setSwitchEvent(session.game, 103, 0);
  setSwitchEvent(session.game, 98, 1);
  session.loadMap(22);
  const end = drive(session);
  assert.equal(end.mapId, 22);
  assert.equal(end.wait, null);
  assert.equal(session.game.doors.length, 1);
  assert.equal(session.game.doors[0].state, 0, 'in-range op32[100] still stores door 0');
  assert.equal(session.game.doors[1], undefined, 'out-of-range op32[101] leaves slot 1 untouched');
  assert.equal(end.doors.length, 1);
  const fx = session.drainEffects();
  assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
  assert.ok(fx.some((e) => e.type === 'door' && e.index === 1 && e.state === 0), 'op32 still runs');
});

test('map 22 in-range op30 sprite writes still reach live motion and the NPC bank', () => {
  // Approved ROP1-B172 merges Map 22's two entry tables: switch 108 now
  // selects fn 0 alone, while the switch-108-clear path selects fn 4. Drive
  // both production branches; each carries one in-range op30 sprite write.
  const viaFn0 = opening();
  setSwitchEvent(viaFn0.game, 108, 1);
  setSwitchEvent(viaFn0.game, 103, 0);
  setSwitchEvent(viaFn0.game, 98, 0);
  viaFn0.loadMap(22);
  const end0 = drive(viaFn0);
  assert.equal(end0.mapId, 22);
  assert.equal(viaFn0.game.spriteMotions[0], 1);
  assert.deepEqual(viaFn0.game.npcSwitches[22], { 0: 1 });

  const viaFn4 = opening();
  setSwitchEvent(viaFn4.game, 108, 0);
  setSwitchEvent(viaFn4.game, 103, 0);
  setSwitchEvent(viaFn4.game, 98, 0);
  viaFn4.loadMap(22);
  const end4 = drive(viaFn4);
  assert.equal(end4.mapId, 22);
  assert.equal(viaFn4.game.spriteMotions[2], 1);
  assert.deepEqual(viaFn4.game.npcSwitches[22], { 2: 1 });
});

test('map 102 op32 door slot 5 is skipped while sprites 0/1 in the same chunk still write', () => {
  // Function 3 (clearCount 0) and function 1 (clearCount >= 1) both begin
  // 1e00 01 | 1e01 01 | 29 05 | 20 05 (op30 0, op30 1, blind 5, op32 door 5).
  for (const [clearCount, funcId] of [[0, 3], [1, 1]]) {
    const session = opening();
    session.game.clearCount = clearCount;
    setSwitchEvent(session.game, 157, 0);
    setSwitchEvent(session.game, 158, 0);
    session.loadMap(102);
    const at = drive(session, { stop: (v) => v.wait === 'dialogue' });
    assert.equal(at.mapId, 102);
    assert.equal(at.funcId, funcId);
    assert.equal(at.pc, 5);
    assert.equal(at.dialogue.textId, 22);
    assert.deepEqual(session.game.doors, [], 'out-of-range door 5 is not fabricated');
    assert.deepEqual({ ...session.game.spriteMotions }, { 0: 1, 1: 1 });
    assert.deepEqual({ ...session.game.npcSwitches[102] }, { 0: 1, 1: 1 });
    const fx = session.drainEffects();
    assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
    assert.ok(fx.some((e) => e.type === 'door' && e.index === 5 && e.state === 1), 'op32 still runs');
  }
});

for (const mapId of [35, 36, 37, 38, 39, 40, 41, 42]) {
  test(`map ${mapId} op30 sprite indices beyond the placed count are skipped`, () => {
    const map = mapsById.get(mapId);
    const session = opening();
    session.loadMap(mapId);
    const end = drive(session);
    assert.equal(end.mapId, mapId);
    assert.equal(end.wait, null);
    const placed = map.sprites.length;
    assert.ok(placed <= 2);
    // The map-entry function 0 always runs 1e00 01 | 1e01 01 | 1e02 01.
    for (let i = 0; i < placed; i++) {
      assert.equal(session.game.spriteMotions[i], 1, `in-range sprite ${i} still writes`);
      assert.equal(session.game.npcSwitches[String(mapId)]?.[i], 1, `in-range bank ${i} still writes`);
    }
    for (let i = placed; i < 3; i++) {
      assert.equal(i in session.game.spriteMotions, false, `sprite ${i} slot untouched`);
      assert.equal(session.game.npcSwitches[String(mapId)]?.[i], undefined, `bank ${i} untouched`);
    }
    const fx = session.drainEffects();
    assert.equal(fx.filter((e) => e.type === 'spriteMotion' && e.mapId === mapId).length, 3, 'all three op30 still run');
  });
}

for (const [quest, funcId] of [[21, 1], [20, 2]]) {
  test(`map 113 op33 kind-6 zones 5..7 are skipped in function ${funcId}`, () => {
    const session = opening();
    setSwitchQuest(session.game, 20, 0);
    setSwitchQuest(session.game, 21, 0);
    setSwitchQuest(session.game, quest, 1);
    session.loadMap(113);
    // Function 0 ends with op20[2] (event 2 -> condition chunk 2 -> function
    // 1/2 by quest 21/20); the function's op33[6,5..7] run before op25[15].
    const at = drive(session, { stop: (v) => v.pendingMapId === 15 || v.mapId !== 113 });
    assert.equal(at.mapId, 113);
    assert.equal(at.pendingMapId, 15);
    assert.equal(at.funcId, funcId);
    assert.equal(session.game.zones.length, 0);
    for (const index of [5, 6, 7]) {
      assert.equal(`6:${index}` in session.game.objShow, false, `zone ${index} show flag untouched`);
    }
    // In-range writes from the same chunk still happen: op30[0,1] on the two
    // placed sprites, and the op33 diagnostics still report each skipped store.
    assert.equal(session.game.spriteMotions[0], 1);
    assert.deepEqual({ ...session.game.npcSwitches[113] }, { 0: 1 });
    const fx = session.drainEffects();
    assert.equal(fx.filter((e) => e.type === 'objectShow' && e.mapId === 113 && e.kind === 6).length, 3);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b155-title-badge-right-edge.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b155-title-badge-right-edge", async () => {
/**
 * Approved ROP1-B155 (S04-V01, round 18): the room-title floor badge is
 * right-anchored at x=60.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EvetMgr_drawMapTitle 0x35dd0 draws the floor image through
 *   GM_DrawEffect at 0x35f44 with x = lcdG+0x4c >> 1 = 60 (0x35f28/0x35f38),
 *   y = bandY + 2 (0x35f40), anchor 0x21 (right+top, 0x35ef8/0x35f00),
 *   mode 5 and alpha 0xff.
 * - GM_CalcAnchorR 0x3fb08 turns that anchor into a centre point:
 *   *x = 60 - (w >> 1) (asr #1 at 0x3fb44), *y = y + (h >> 1) (0x3fc08).
 * - GM_DrawImageRotateClip 0x3fcf4 calls GM_CalcAnchorR (0x3fd8c) and then
 *   blits with anchor 0x12 (0x3fdfc/0x3fe00); GM_CalcAnchor 0x3faa4
 *   subtracts (w >> 1) again (0x3fabc) and (h >> 1) (0x3fafc), so the APK's
 *   left edge is 60 - 2*(w>>1): the 25px badges (p/RMFL2/3/4) end at x=61.
 * - The approved correction places every badge with its right edge at x=60
 *   (left = 60 - w), matching the evident right anchor. The APK deviation is
 *   the arithmetic halving at 0x3fb44.
 */

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function createRecordingCanvas() {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([30, 60, 90, 255], p);
  const draws = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    drawImage(source, x, y) {
      draws.push({ width: source.width, height: source.height, x, y });
      for (let row = 0; row < source.height; row += 1) {
        for (let col = 0; col < source.width; col += 1) {
          const dx = x + col, dy = y + row;
          if (dx < 0 || dy < 0 || dx >= LOGICAL_WIDTH || dy >= LOGICAL_HEIGHT) continue;
          pixels.set([255, 255, 255, 255], (dy * LOGICAL_WIDTH + dx) * 4);
        }
      }
    },
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(LOGICAL_HEIGHT, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(LOGICAL_WIDTH, x + w); col += 1) {
          pixels.set([0, 0, 0, 255], (row * LOGICAL_WIDTH + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const source = ((y + row) * LOGICAL_WIDTH + x) * 4;
        data.set(pixels.subarray(source, source + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const source = row * image.width * 4;
        pixels.set(image.data.subarray(source, source + image.width * 4),
          ((y + row) * LOGICAL_WIDTH + x) * 4);
      }
    },
  };
  const canvas = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT, getContext: () => ctx };
  return { canvas, ctx, draws, pixel: (x, y) => [...pixels.slice((y * LOGICAL_WIDTH + x) * 4, (y * LOGICAL_WIDTH + x) * 4 + 3)] };
}

// Sizes from public/assets/manifest.json: p/RMFL0/1 22x16, p/RMFL2 25x16,
// p/RMFL3/4 25x18, p/RMFL5 26x16.
const FLOOR_BADGES = [
  { floor: 0, width: 22, height: 16 },
  { floor: 1, width: 22, height: 16 },
  { floor: 2, width: 25, height: 16 },
  { floor: 3, width: 25, height: 18 },
  { floor: 4, width: 25, height: 18 },
  { floor: 5, width: 26, height: 16 },
];

test('Approved ROP1-B155: every room-title floor badge ends at x=60', async () => {
  for (const { floor, width, height } of FLOOR_BADGES) {
    // Decor phase counter 10: bandY = (400>>1) - 31 - 8 = 161, badge top 163.
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    const status = await renderer.render({
      screen: 'scene',
      map: null,
      title: {
        counter: 10, nativeRgb565: true, showW: 240, showBottom: 348,
        floor, badgeImage: { width, height },
      },
    });
    assert.equal(status.status, 'painted');
    const left = 60 - width;
    assert.deepEqual(view.draws, [{ width, height, x: left, y: 163 }],
      `p/RMFL${floor} (${width}px) must be right-anchored at x=60`);
    assert.equal(left + width - 1, 59);
    assert.deepEqual(view.pixel(left, 163), [255, 255, 255], 'badge leftmost pixel');
    assert.deepEqual(view.pixel(59, 163), [255, 255, 255], 'badge rightmost pixel at x=59');
    assert.notDeepEqual(view.pixel(60, 163), [255, 255, 255], 'nothing painted at x=60');
  }
});

test('Approved ROP1-B155: odd-width badges no longer shift one pixel right', async () => {
  for (const counter of [3, 21]) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    await renderer.render({
      screen: 'scene', map: null,
      title: {
        counter, nativeRgb565: true, showW: 240, showBottom: 348,
        floor: 2, badgeImage: { width: 25, height: 16 },
      },
    });
    assert.deepEqual(view.draws, [{ width: 25, height: 16, x: 35, y: 163 }],
      `counter ${counter} badge left edge must be 60-25`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b156-cover-proportional-span.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b156-cover-proportional-span", async () => {
/**
 * Approved ROP1-B156 (S04-V02, round 18): cover wipes spread their opaque body
 * over the whole span.
 *
 * Native evidence (libroomofprey1.arm32):
 * - Map_SetEffCoverIn 0x4e834 stores counter = type in camera+0x47
 *   (0x4e894) and step = span / type in camera+0x46 (idiv 0x6a30c at
 *   0x4e8a4..0x4e8c0; span = camera+0x18 showH for speeds 1/2 at 0x4e89c,
 *   camera+0x1c showW otherwise).
 * - Map_SetEffCoverOut 0x4e8d4 does the same at 0x4e93c / 0x4e950..0x4e968.
 * - drawMap 0x4f71c paints state 6 (in) with step * counter (cam[0x47]) and
 *   state 5 (out) with step * cam[0x49] (0x4fe18/0x4fe1c), then three
 *   alpha-200/140/80 bands of showH/15 past the frontier; the covered flag
 *   (camera+0x4c) only blacks the room on the following frame.
 * - floor(span/type) truncates, so after `type` paints the body is
 *   type*floor(span/type) < span: every shipped wipe leaves a 1-6 px dim
 *   sliver on its last effect frame (and a cover-in starts with one).
 *   Approved ROP1-B156 spreads the body proportionally (floor(span*k/type))
 *   so the final out frame and the first in frame cover the full span,
 *   keeping the native timing, counters and soft bands.
 */

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function synthMap(functionsHex) {
  return {
    id: 900,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: functionsHex }] },
    strings: { entries: [] },
  };
}

/** 240x400 raster recording fillRect bodies and native-alpha band writebacks. */
function createRasterContext(base = [200, 80, 32]) {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([base[0], base[1], base[2], 255], p);
  const bodies = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    fillRect(x, y, w, h) {
      bodies.push([x, y, w, h]);
      for (let row = Math.max(0, y); row < Math.min(LOGICAL_HEIGHT, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(LOGICAL_WIDTH, x + w); col += 1) {
          pixels.set([0, 0, 0, 255], (row * LOGICAL_WIDTH + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const source = ((y + row) * LOGICAL_WIDTH + x) * 4;
        data.set(pixels.subarray(source, source + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const source = row * image.width * 4;
        pixels.set(image.data.subarray(source, source + image.width * 4),
          ((y + row) * LOGICAL_WIDTH + x) * 4);
      }
    },
  };
  return {
    ctx,
    bodies,
    pixel: (x, y) => [...pixels.slice((y * LOGICAL_WIDTH + x) * 4, (y * LOGICAL_WIDTH + x) * 4 + 3)],
    blackIn: (x, y, w, h) => {
      let black = 0;
      for (let row = y; row < y + h; row += 1) {
        for (let col = x; col < x + w; col += 1) {
          if (pixels[(row * LOGICAL_WIDTH + col) * 4] === 0
            && pixels[(row * LOGICAL_WIDTH + col) * 4 + 1] === 0
            && pixels[(row * LOGICAL_WIDTH + col) * 4 + 2] === 0) black += 1;
        }
      }
      return black;
    },
  };
}

/** Drive a real Pack-1 session and paint each map-effect frame through the host painter. */
function paintEffectFrames(functionsHex, dims) {
  const session = new GameSession({
    mapsJson: { maps: [synthMap(functionsHex)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: dims },
    gamePack: ROP1_PACK,
  });
  session.enterMap(900);
  const frames = [];
  for (let guard = 0; guard < 64; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait !== 'mapEffect' || snap.mapEffect === null) break;
    const fx = snap.mapEffect;
    const view = createRasterContext();
    const host = Object.create(Renderer.prototype);
    host.ctx = view.ctx;
    host.paintMapEffect(fx);
    frames.push({
      counter: fx.counter, drawCount: fx.drawCount, covered: snap.covered,
      body: view.bodies[0] ?? null, view,
    });
    session.didRender();
    session.tick();
  }
  return { frames, session };
}

// 45(110,0) = 2d 6e 00: packed 110 -> coverOut type 10, speed byte 0 -> top.
// 45(10,0)  = 2d 0a 00: packed 10  -> coverIn  type 10, speed 1 -> top.
// 45(110,2) = 2d 6e 02: coverOut type 10, speed byte 2 -> speed 3 left.
test('Approved ROP1-B156: a 10-count top cover-out ends with the whole 206-row room opaque', () => {
  const { frames, session } = paintEffectFrames('2d6e00', { w: 206, h: 206 });
  assert.deepEqual(frames.map((f) => f.drawCount), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(frames.map((f) => f.counter), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(frames.map((f) => (f.body ? f.body[3] : null)),
    [null, 20, 41, 61, 82, 103, 123, 144, 164, 185, 206],
    'body height grows proportionally to floor(206*drawCount/10)');
  const last = frames.at(-1);
  assert.deepEqual(last.body, [17, 97, 206, 206], 'last effect frame covers all 206 rows');
  assert.equal(last.covered, false, 'native covered flag is set one frame later');
  assert.equal(last.view.blackIn(17, 97, 206, 206), 206 * 206,
    'no non-black room row remains on the last effect frame');
  assert.deepEqual(last.view.pixel(100, 302), [0, 0, 0], 'bottom room row is black');
  assert.equal(session.snapshot().covered, true, 'the completion tick blacks the room through covered');
});

test('Approved ROP1-B156: a 10-count top cover-in starts with the whole 206-row room opaque', () => {
  const { frames } = paintEffectFrames('2d0a00', { w: 206, h: 206 });
  assert.deepEqual(frames.map((f) => f.counter), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(frames.map((f) => (f.body ? f.body[3] : null)),
    [206, 185, 164, 144, 123, 103, 82, 61, 41, 20, null],
    'body height shrinks proportionally to floor(206*counter/10)');
  assert.equal(frames[0].view.blackIn(17, 97, 206, 206), 206 * 206,
    'first cover-in frame covers all 206 rows');
});

test('Approved ROP1-B156: a 10-count left cover-out ends at the 174-column room edge', () => {
  const { frames } = paintEffectFrames('2d6e02', { w: 174, h: 206 });
  assert.deepEqual(frames.map((f) => (f.body ? f.body[2] : null)),
    [null, 17, 34, 52, 69, 87, 104, 121, 139, 156, 174],
    'body width grows proportionally to floor(174*drawCount/10)');
  const last = frames.at(-1);
  assert.deepEqual(last.body, [33, 97, 174, 206], 'last effect frame spans x=33..206');
  assert.deepEqual(last.view.pixel(206, 200), [0, 0, 0], 'rightmost room column is black');
  assert.notDeepEqual(last.view.pixel(207, 200), [0, 0, 0], 'the first soft band starts past the room edge');
});

test('Approved ROP1-B156: packs 2-6 keep the native truncated step*k body', () => {
  const view = createRasterContext();
  const host = Object.create(Renderer.prototype);
  host.ctx = view.ctx;
  const shape = { type: 10, total: 10, showX: 17, showY: 97, showW: 206, showH: 206, speed: 1, step: 20 };
  host.paintMapEffect({ kind: 'coverOut', ...shape, counter: 0, drawCount: 5 }, undefined, false);
  assert.deepEqual(view.bodies[0], [17, 97, 206, 100], 'other packs retain step(20)*drawCount(5)');
  const second = createRasterContext();
  host.ctx = second.ctx;
  host.paintMapEffect({ kind: 'coverIn', ...shape, counter: 5 }, undefined, false);
  assert.deepEqual(second.bodies[0], [17, 97, 206, 100], 'other packs retain step(20)*counter(5)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b161-opaque-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b161-opaque-fade", async () => {
// Approved ROP1-B161 (S04-01): a held opaque fade is the exact RGB565 colour.
// EventMgr_drawMap 0x3786c fills with DM_FillRectRGB 0x34674 when _screenAlpha
// is 0 (truncation (R>>3)<<11). EventMgr_drawAlpha 0x35844 then calls
// DM_FillRectAlphaRGB 0x32b0c at alpha 255, whose >>8 mix darkens a non-zero
// multiple of 8 by one RGB565 step: (160,0,0) -> 152, (120,0,0) -> 112.
// The port fills the held colour exactly and keeps the mix for stored 1..254.

const root = resolve(__TESTS_DIR, '..');

function pixel(ctx, x, y) {
  return [...ctx.getImageData(x, y, 1, 1).data];
}

test('Approved ROP1-B161 (S04-01): held op-44 colours paint the exact RGB565 value through paintComposedScene', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const paint = async (alpha, rgb) => {
      const overlay = overlayForSnapshot(
        { alpha, screenColor: { r: rgb[0], g: rgb[1], b: rgb[2] } },
        { nativeRgb565: true },
      );
      const resolved = await renderer.resolveSceneAssets({ screen: 'scene', map: null, overlay });
      assert.equal(renderer.paintComposedScene(resolved).status, 'painted');
      const samples = [[0, 0], [120, 200], [239, 399]].map(([x, y]) => pixel(renderer.ctx, x, y));
      assert.deepEqual(samples[1], samples[0]);
      assert.deepEqual(samples[2], samples[0]);
      return samples[0];
    };
    // Base mixes alpha 255: (160*255>>11)<<3 = 152 and (120*255>>11)<<3 = 112.
    assert.deepEqual(await paint(0, [160, 0, 0]), [160, 0, 0, 255]);
    assert.deepEqual(await paint(0, [120, 0, 0]), [120, 0, 0, 255]);
    // White and black are the same under truncation and under the alpha-255 mix.
    assert.deepEqual(await paint(0, [255, 255, 255]), [248, 252, 248, 255]);
    assert.deepEqual(await paint(0, [0, 0, 0]), [0, 0, 0, 255]);
    // Stored 128 is paint alpha 127 over the black clear: (160*127>>11)<<3 = 72.
    assert.deepEqual(await paint(128, [160, 0, 0]), [72, 0, 0, 255]);
    // Black-box twin on the new planner (scene-plan): a held colour plans an
    // exact fillRect565 op (160 -> word 40960, white -> 65535, whose display
    // values are the exact pixels asserted above), stored alpha 128 keeps
    // the alpha-127 mix path, and disabling ROP1-B161 restores the APK
    // alpha-255 blend instead of the exact fill.
    const planOverlay = (alpha, rgb, policy) => planSceneDrawList(
      {
        overlay: overlayForSnapshot(
          { alpha, screenColor: { r: rgb[0], g: rgb[1], b: rgb[2] } },
          { nativeRgb565: true },
        ),
      },
      policy ? { policy } : {},
    ).ops.filter((op) => op.op !== 'clear');
    assert.deepEqual(planOverlay(0, [160, 0, 0]), [
      { op: 'fillRect565', x: 0, y: 0, w: 240, h: 400, word: 40960 },
    ]);
    assert.deepEqual(planOverlay(0, [255, 255, 255]), [
      { op: 'fillRect565', x: 0, y: 0, w: 240, h: 400, word: 65535 },
    ]);
    assert.deepEqual(planOverlay(128, [160, 0, 0]), [
      { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 127, color: [160, 0, 0] },
    ]);
    assert.deepEqual(planOverlay(0, [160, 0, 0], { isEnabled: (id) => id !== 'ROP1-B161' }), [
      { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 255, color: [160, 0, 0] },
    ]);
  } finally {
    env.restore();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b162-fade-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b162-fade-skip", async () => {
// Approved ROP1-B162 (S04-02): SKIP finishes a running fade in the same tick.
// EventMgr_movieSkip 0x37a5c table 0x37a80: idx 44 at 0x37b30 and idx 47 at
// 0x37b3c both branch to 0x37b8c (mov r0,#0). Every other timed wait finishes
// at once. The port used to keep tickAlpha 0x352dc pace (47(0,5) steps
// 13,31,58,98,158,218,255 and resumes at tick 8). Pack 1 now jumps to the
// un-skipped end state and resumes in the skip tick. Packs 2-6 stay paced.

function session(hex, pack = 1) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const live = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  if (pack !== 1) live.gamePack = { ...live.gamePack, id: pack };
  live.loadMap(900);
  live.drainEffects();
  return live;
}

function fadeEnd(s) {
  const fade = s.fade;
  const screen = s.game.screenAlpha;
  return {
    wait: s.wait,
    alpha: s.alpha,
    skipping: s.skipping,
    black: s.black,
    screenColor: s.screenColor,
    quest: getSwitchQuest(s.game, 1),
    fade: fade === null ? null : {
      alpha: fade.alpha, phase: fade.phase, step: fade.step, dx: fade.dx,
      kind: fade.kind, color: fade.color,
    },
    screenAlpha: screen === null ? null : {
      alpha: screen.alpha, phase: screen.phase, dx: screen.dx, floor: screen.floor,
      r: screen.r, g: screen.g, b: screen.b,
    },
  };
}

function runUnskipped(hex) {
  const s = session(hex);
  let guard = 0;
  while ((s.wait === 'fade' || s.wait === 'fade44') && guard++ < 40) s.tick();
  return fadeEnd(s);
}

test('Approved ROP1-B162 (S04-02): 47(0,5) SKIP at tick 1 reaches the un-skipped end and resumes', () => {
  // 47(0,5) then quest 1 = 1. Dispatch parks the fade at alpha 1.
  const hex = '2f00053a0101';
  const running = session(hex);
  assert.equal(running.wait, 'fade');
  assert.equal(running.alpha, 1);
  running.setSkipEvent(true);
  running.tick();
  const skipped = fadeEnd(running);
  assert.equal(skipped.wait, null, 'the script resumes in the skip tick');
  assert.equal(skipped.alpha, 255);
  assert.equal(skipped.quest, 1);
  assert.equal(skipped.skipping, false);
  assert.deepEqual(skipped, runUnskipped(hex));
  // Base keeps stepping: the first skip tick is alpha 13 and still waiting.
  assert.notEqual(skipped.alpha, 13);
});

test('Approved ROP1-B162 (S04-02): a running op-44 fade finishes at its floor on SKIP', () => {
  // 47(0,1) reaches alpha 255, then 44(0,160,0,0,0) parks at 254, then quest 1.
  const hex = '2f00012c00a00000003a0101';
  const running = session(hex);
  let guard = 0;
  while (running.wait !== 'fade44' && guard++ < 40) running.tick();
  assert.equal(running.wait, 'fade44');
  assert.equal(running.alpha, 254);
  assert.equal(running.screenColor.r, 160);
  const unskipped = runUnskipped(hex);
  running.setSkipEvent(true);
  running.tick();
  const skipped = fadeEnd(running);
  assert.equal(skipped.wait, null);
  assert.equal(skipped.alpha, 0);
  assert.equal(skipped.screenAlpha.phase, 'done');
  assert.equal(skipped.screenAlpha.alpha, 0);
  assert.equal(skipped.screenAlpha.dx, 0);
  assert.deepEqual(skipped.screenColor, { r: 160, g: 0, b: 0 });
  assert.equal(skipped.quest, 1);
  assert.deepEqual(skipped, unskipped);
});

test('Approved ROP1-B162 (S04-02): pack 2 still takes one fade step per skip tick', () => {
  const s = session('2f0005', 2);
  assert.equal(s.gamePack.id, 2);
  assert.equal(ROP2_PACK.id, 2);
  assert.equal(s.wait, 'fade');
  assert.equal(s.alpha, 1);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'fade');
  assert.equal(s.alpha, 13);
  assert.equal(s.skipping, true);
});

test('Approved ROP1-B162 (S04-02): the pack-1 marker replaced the paced-fade comment', () => {
  const src = readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  const markers = src.match(/\/\/ Approved ROP1-B162 \(S04-02\):/g) ?? [];
  assert.equal(markers.length, 1);
  assert.doesNotMatch(src, /ORIGINAL-BUG\s+S04-02/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b167-map32-lever-chip-precondition.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b167-map32-lever-chip-precondition", async () => {
/**
 * Approved ROP1-B167 (S02-01): Map 32 (1층 / 배전반의방) event 7 (main lever
 * switch) — the APK's Muyeol (profile 8) and Seonho (profile 2) transferred
 * screwdriver branches omit the three-chips-inserted precondition
 * COND 11(18,19,20).
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 iterates branch
 * alternatives in file order (loop 0x39228..0x3925c) and stops at the first
 * one whose EventMgr_doInterpreteEvent 0x390b4 call enqueues a function.
 * VFS mf/_FILE_M_32 condition chunk 7 (payload 0x51483, chunk @ 0x5165a,
 * byte-equal to public/assets/maps.json) has sub[3] c6(1) c9(8) c14(52) fn37
 * and sub[4] c6(1) c9(2) c14(52) fn38 without f3 12 13 14 (COND 11 switches
 * 18,19,20 all on), while sibling sub[1]/sub[2]/sub[5] require it.
 *
 * The port normalizes the parsed chunk for pack 1 at load time (vm.js
 * PACK1_CONDITION_PATCHES) so the two transferred branches fall through to
 * sub[6] -> fn 40 (switch 21) or sub[7] -> fn 2 when the panels are closed.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ profile, item = 52, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({
    mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile],
  });
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B167 (S02-01): transferred screwdriver needs all three chips before Ending 14', () => {
  // Before the panels are unscrewed/filled: Muyeol and Seonho no longer reach
  // fn 37 / fn 38; they hit the normal no-reaction fallback fn 2.
  assert.deepEqual(queueFor({ profile: 8 }), [2]);
  assert.deepEqual(queueFor({ profile: 2 }), [2]);
  // A removed chip (switch 21) reaches the "insert the chips first" line fn 40.
  assert.deepEqual(queueFor({ profile: 8, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ profile: 2, switches: [21] }), [40]);

  // With all three chips inserted the transferred branches stay reachable
  // exactly as shipped (Muyeol -> fn 37, Seonho -> fn 38).
  assert.deepEqual(queueFor({ profile: 8, switches: [18, 19, 20] }), [37]);
  assert.deepEqual(queueFor({ profile: 2, switches: [18, 19, 20] }), [38]);

  // Controls: the Seung-ah branches, the empty-hand examine branch and the
  // bare screwdriver branch keep their shipped targets.
  assert.deepEqual(queueFor({ profile: 5 }), [2]);
  assert.deepEqual(queueFor({ profile: 5, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ profile: 5, switches: [18, 19, 20] }), [36]);
  assert.deepEqual(queueFor({ profile: 8, cursorType: 0 }), [44]);
  assert.deepEqual(queueFor({ profile: 0 }), [2]);
});

test('Approved ROP1-B167 (S02-01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  // The real pack-2..6 grammars cannot parse RoP1 map data at all, so pin the
  // loader's pack-1 guard with the same RoP1 grammar under another pack id and
  // the exact non-matching-table guard with one edited function id.
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 7);
    const table = nodes.find((node) => node.kind === 'branch' && node.branches.length === 12);
    assert.ok(table, `pack ${id} parses Map 32 chunk 7`);
    assert.equal(table.branches[3].length, 4, `pack ${id} leaves sub[3] unpatched`);
    assert.equal(table.branches[4].length, 4, `pack ${id} leaves sub[4] unpatched`);
  }

  // A different asset (sub[3] targeting fn 36 instead of fn 37) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf0, 0x34, 0x25];
  const at = edited.findIndex((byte, index) => byte === needle[0]
    && edited[index + 1] === needle[1] && edited[index + 2] === needle[2]);
  assert.ok(at > 0, 'sub[3] fn 37 bytes present');
  edited[at + 2] = 0x24;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const editedNodes = p1.loadConditionChunk(map, edited, 7);
  const editedTable = editedNodes.find((node) => node.kind === 'branch' && node.branches.length === 12);
  assert.equal(editedTable.branches[3].length, 4, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B167 \(S02-01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-01/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b168-map31-sensor-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b168-map31-sensor-wrong-item", async () => {
/**
 * Approved ROP1-B168 (S02-02): Map 31 (1층 / 계단의방) event 7 (shutter
 * sensor) — after Seung-ah repairs the sensor (switch 3 = 1, kept by fn 12),
 * the APK's sub[2] is `f3 03 ff ff 0d` (COND 11(3) -> fn 13) without the
 * item-cursor guard f8 01 (COND 6(1)). It therefore intercepts every
 * wrong-item use with the examine line and permanently shadows sub[10]
 * (COND 11(4) -> fn 11) and sub[11] (COND 11(3) -> fn 11).
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch whose EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_31 condition chunk 7 (payload 0x4fceb,
 * chunk @ 0x4fdad, byte-equal to public/assets/maps.json) lists sub[2] above
 * item-use branches sub[3..8] and wrong-item fallback sub[9] (f8 01 03 ->
 * fn 3). The port normalizes sub[2] for pack 1 to COND 6(1), COND 11(3) ->
 * fn 3; examine (cursorType 0) now reaches sub[10]/sub[11] -> fn 11.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 5, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(31);
  session.mapId = 31;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B168 (S02-02): repaired sensor plays fn 3 for wrong items and fn 11 for examine', () => {
  // Wrong-item uses after the mandatory repair: fn 3, not the examine line 13.
  assert.deepEqual(queueFor({ item: 52, switches: [3] }), [3]);
  assert.deepEqual(queueFor({ item: 51, switches: [3] }), [3]);
  assert.deepEqual(queueFor({ item: 1, switches: [3] }), [3]);
  // Bare-hand examine reaches the real examine branches (fn 11), before or
  // after the shutter is opened (switch 4).
  assert.deepEqual(queueFor({ cursorType: 0, switches: [3] }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [3, 4] }), [11]);

  // Controls: remote item 50 keeps fn 12; the item-specific repair/electrocution
  // branches and the unrepaired sensor branch keep their shipped targets.
  assert.deepEqual(queueFor({ item: 50, switches: [3] }), [12]);
  assert.deepEqual(queueFor({ item: 50, switches: [3, 4] }), [11]);
  assert.deepEqual(queueFor({ item: 53, switches: [1, 2] }), [14]);
  assert.deepEqual(queueFor({ item: 52, switches: [1, 2] }), [16]);
  assert.deepEqual(queueFor({ item: 52, switches: [] }), [3]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [] }), [19]);
});

test('Approved ROP1-B168 (S02-02): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 31);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 7)
      .find((node) => node.kind === 'branch' && node.branches.length === 14);
    assert.equal(table.branches[2].length, 2, `pack ${id} leaves sub[2] unpatched`);
    assert.equal(table.branches[2][1].id, 13, `pack ${id} keeps fn 13 target`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x03
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x0d);
  assert.ok(at > 0, 'sub[2] COND 11(3) -> fn 13 bytes present');
  edited[at + 4] = 0x0b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 7)
    .find((node) => node.kind === 'branch' && node.branches.length === 14);
  assert.equal(table.branches[2].length, 2, 'non-matching table is left untouched');
  assert.equal(table.branches[2][1].id, 11);

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B168 \(S02-02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-02/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b169-map19-mirror-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b169-map19-mirror-wrong-item", async () => {
/**
 * Approved ROP1-B169 (S02-03): Map 19 (3층 / 거울의방) event 6 (bathroom
 * mirror) — after the steam minigame sets switch 80 = 1, the APK's sub[1] is
 * `f3 50 ff ff 10` (COND 11(80) -> fn 16) without f8 01 (COND 6(1)). It
 * catches every non-memo item use and plays the three-page dirty-mirror
 * examine monologue instead of the wrong-item chunk 7.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_19 condition chunk 6 (payload 0x4677b, chunk
 * @ 0x4688f, byte-equal to public/assets/maps.json) puts sub[1] above the
 * hairdryer branches sub[2..4] and the wrong-item fallback sub[5]
 * (f8 01 07 -> fn 7), while sub[6] (fn 16) already handles examine.
 * The port normalizes sub[1] for pack 1 to COND 6(1), COND 11(80) -> fn 7.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 5, cursorType = 1, switches = [], inventory = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(19);
  session.mapId = 19;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  for (const packed of inventory) insertItem(session.game, packed);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  return session.evaluateAndQueue(map, chunk, 6).map((entry) => entry.id);
}

test('Approved ROP1-B169 (S02-03): wrong items on the steamed mirror play fn 7, examine keeps fn 16', () => {
  // Any non-memo item after the steam minigame: wrong-item fallback fn 7.
  assert.deepEqual(queueFor({ item: 32, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 30, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 33, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 1, switches: [80] }), [7]);

  // Controls: memo 35 keeps fn 15, bare-hand examine keeps the monologue
  // fn 16, and the pre-steam hairdryer branch is unchanged.
  assert.deepEqual(queueFor({ item: 35, switches: [80] }), [15]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [80] }), [16]);
  assert.deepEqual(queueFor({ item: 32, switches: [] }), [18]);
  assert.deepEqual(queueFor({ item: 30, switches: [] }), [18]);
  assert.deepEqual(queueFor({ item: 32, switches: [79], inventory: [32] }), [17]);
});

test('Approved ROP1-B169 (S02-03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 19);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 6)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches[1].length, 2, `pack ${id} leaves sub[1] unpatched`);
    assert.equal(table.branches[1][1].id, 16, `pack ${id} keeps fn 16 target`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x50
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x10);
  assert.ok(at > 0, 'sub[1] COND 11(80) -> fn 16 bytes present');
  edited[at + 4] = 0x11;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 6)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches[1].length, 2, 'non-matching table is left untouched');
  assert.equal(table.branches[1][1].id, 17);

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B169 \(S02-03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-03/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b170-map4-lever-branch-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b170-map4-lever-branch-order", async () => {
/**
 * Approved ROP1-B170 (S02-04): Map 4 (5층 / 창고) event 16 (lever switch
 * zone 7) — after Kang-min inserts the iron rod (switch 25 = 1), the APK's
 * sub[3] is `f3 19 ff ff 19` (COND 11(25) -> fn 25) without COND 6(1) and
 * precedes the item-use branches sub[4..5] and the wrong-item fallback
 * sub[6] (`f8 01 0a` -> fn 10). Confirming any wrong item on the lever
 * therefore replays the three-page examine monologue.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). Companion sprite event 9 on the same lever orders
 * COND 6(1) -> fn 10 before fn 25. VFS mf/_FILE_M_04 condition chunk 16
 * (payload 0x2973f, chunk @ 0x298a2, byte-equal to public/assets/maps.json)
 * has sub[3] before sub[6]. The port moves sub[3] immediately after sub[6]
 * (before the unconditional fn 33) for pack 1. Approved ROP1-B188 later inserts
 * the COND 11(26) & COND 6(1) -> fn 10 item guard at index 0.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(4);
  session.mapId = 4;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B170 (S02-04): wrong items on the lever play fn 10, examine keeps fn 25', () => {
  // After the rod is inserted: wrong-item confirmation uses fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [25] }), [10]);
  assert.deepEqual(queueFor({ item: 12, switches: [25] }), [10]);
  // Bare-hand examine still plays the examine monologue fn 25.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [25] }), [25]);

  // Controls: the rod branch (fn 24), the open-door branch (fn 22) and the
  // rod-removal branches (fn 31/fn 32) keep their shipped order and targets.
  assert.deepEqual(queueFor({ item: 16, switches: [25] }), [24]);
  assert.deepEqual(queueFor({ item: 15, profile: 7, switches: [25] }), [31]);
  assert.deepEqual(queueFor({ item: 15, profile: 0, switches: [25] }), [32]);
  // Approved ROP1-B188 adds the COND 11(26) & COND 6(1) -> fn 10 item guard
  // ahead of the opened-door branch, so a held item plays fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [26] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [26] }), [22]);
  assert.deepEqual(queueFor({ item: 1, switches: [] }), [10]);
});

test('Approved ROP1-B170 (S02-04): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 16)
      .find((node) => node.kind === 'branch' && node.branches.length === 8);
    assert.equal(table.branches[3].at(-1).id, 25, `pack ${id} keeps sub[3] at index 3`);
    assert.equal(table.branches[6].at(-1).id, 10, `pack ${id} keeps sub[6] at index 6`);
  }

  // The reorder guard needs the exact shipped branch order; swapping two
  // function ids makes the table non-matching and leaves it untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x1a
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x16);
  assert.ok(at > 0, 'sub[0] COND 11(26) -> fn 22 bytes present');
  edited[at + 4] = 0x17;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 16)
    .find((node) => node.kind === 'branch' && node.branches.length === 8);
  assert.equal(table.branches[3].at(-1).id, 25, 'non-matching table keeps sub[3] in place');
  assert.equal(table.branches[0].at(-1).id, 23);

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B170 \(S02-04\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-04/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b171-map19-cycle2-entry-arm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b171-map19-cycle2-entry-arm", async () => {
/**
 * Approved ROP1-B171 (S02-V01): Map 19 (3층 / 거울의방) event 0 (room entry
 * after Minigame 1) — the APK's entry table omitted the cycle >= 1 arm that
 * the orphaned legacy event 10 carries: sub[0] COND 7(1) -> fn 28 (VFS
 * 0x46bb4, Muyeol str[58] "일단 어디다 적어 둬!"), with sub[1] fn 2 for
 * cycle 0. Event 0 at VFS mf/_FILE_M_19 +0x53 (0x467ce) instead goes straight
 * from CONST 11(80) -> fn 1 to CONST 11(76,105,255) -> fn 2, so fn 28 and
 * str[58] were unreachable on every cycle.
 *
 * Native evidence: MiniGame_ExitMiniGame 0x54234 sets MINIGAME_SUC_SWITCH[1]
 * (switch 105) and reloads the room, which dispatches event 0
 * (EventMgr_onMsgMapEvent 0x39380); EventMgr_doInterpreteSubEvent 0x391a0
 * picks the first branch that enqueues (loop 0x39228..0x3925c). The port
 * inserts COND 7(1) & COND 11(76,105,255) -> fn 28 before sub[2] for pack 1.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ clearCount = 0, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(19);
  session.mapId = 19;
  session.game.triggerType = 255;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  return session.evaluateAndQueue(map, chunk, 0).map((entry) => entry.id);
}

test('Approved ROP1-B171 (S02-V01): Map 19 entry plays fn 28 on cycle >= 1 and fn 2 on cycle 0', () => {
  assert.deepEqual(queueFor({ clearCount: 1, switches: [76, 105] }), [28]);
  assert.deepEqual(queueFor({ clearCount: 2, switches: [76, 105] }), [28]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [76, 105] }), [2]);

  // Controls: the other entry arms keep their shipped order and targets.
  assert.deepEqual(queueFor({ clearCount: 1, switches: [84] }), [0]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [80] }), [1]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [75] }), [3]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [] }), [4]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [] }), [5]);
});

test('Approved ROP1-B171 (S02-V01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 19);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 0)
      .find((node) => node.kind === 'branch' && node.branches.length === 6);
    assert.equal(table.branches[2].at(-1).id, 2, `pack ${id} keeps sub[2] first`);
    assert.equal(table.branches.length, 6, `pack ${id} has no inserted cycle arm`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x54
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x00);
  assert.ok(at > 0, 'sub[0] COND 11(84) -> fn 0 bytes present');
  edited[at + 4] = 0x06;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 0)
    .find((node) => node.kind === 'branch' && node.branches.length === 6);
  assert.equal(table.branches.length, 6, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B171 \(S02-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V01/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b172-exact-asset-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b172-exact-asset-guard", async () => {
/**
 * Approved ROP1-B172 (S02-V02) review: every pack-1 correction of round 21
 * must apply only to the exact shipped asset chunk it was derived from.
 *
 * Map 22 functions 0 (VFS 0x49f9a, 50 bytes) and 25 (VFS 0x4a194, 64 bytes)
 * end with opcode 32 operand 0; prepending a valid zero-operand opcode (0x1d)
 * or editing an in-range operand changes the asset, so decodeFunction must
 * leave the trailing op 32(0) untouched. The same rule holds for the 14
 * condition chunks corrected on this branch: loadConditionChunk returns the
 * unmodified parse when the chunk is not byte-identical to the shipped VFS
 * chunk.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function mapsWithFunctionChunk(funcId, mutate) {
  const maps = JSON.parse(JSON.stringify(mapsJson));
  const map = maps.maps.find((entry) => entry.id === 22);
  const chunk = map.functions.chunks.find((entry) => entry.id === funcId);
  chunk.hex = mutate(Buffer.from(chunk.hex, 'hex')).toString('hex');
  return maps;
}

test('Approved ROP1-B172: Map 22 fn 0/25 op 32 rewrite needs the exact shipped chunk', () => {
  const shipped = new GameSession({ mapsJson, spritesJson });
  const shippedMap = shipped.mapsById.get(22);
  for (const funcId of [0, 25]) {
    const instructions = shipped.decodeFunction(shippedMap, funcId);
    assert.deepEqual(Array.from(instructions.at(-1).operands), [100],
      `shipped fn ${funcId} is rewritten to op 32(100)`);
  }

  for (const funcId of [0, 25]) {
    // Two different byte edits that still decode to a function ending in
    // opcode 32 operand 0: prepend the valid zero-operand opcode 0x1d, and
    // change the operand of the interior opcode 12 (fn 0 byte 41, fn 25 byte
    // 55) from 43 to 44.
    const mutations = [
      ['prepended 0x1d', (bytes) => Buffer.concat([Buffer.from([0x1d]), bytes])],
      ['interior opcode 12 operand', (bytes) => {
        const edited = Buffer.from(bytes);
        const at = funcId === 0 ? 41 : 55;
        assert.equal(edited[at], 43, `fn ${funcId} interior op 12 operand`);
        edited[at] = 44;
        return edited;
      }],
    ];
    for (const [label, mutate] of mutations) {
      const session = new GameSession({ mapsJson: mapsWithFunctionChunk(funcId, mutate), spritesJson });
      const map = session.mapsById.get(22);
      const instructions = session.decodeFunction(map, funcId);
      const last = instructions.at(-1);
      assert.equal(last.opcode, 32, `fn ${funcId} ${label}: trailing opcode stays 32`);
      assert.deepEqual(Array.from(last.operands), [0],
        `fn ${funcId} ${label}: a different asset keeps the shipped op 32(0)`);
    }
  }
});

test('Approved ROP1-B172: condition corrections need the complete shipped chunk', () => {
  // The 14 corrected chunks of Approved ROP1-B167..B178 and their VFS
  // addresses: map32/7 0x5165a, map31/7 0x4fdad, map19/6 0x4688f,
  // map4/16 0x298a2, map19/0 0x467ce, map22/0 0x49e27, map32/4 0x51546,
  // map32/5 0x515a2, map32/6 0x515fe, map0/2 0x240ab, map1/3 0x25a49,
  // map2/3 0x2745c, map5/16 0x2b1a9, map22/2 0x49e92.
  const patched = [
    [32, 7], [31, 7], [19, 6], [4, 16], [19, 0], [22, 0], [32, 4],
    [32, 5], [32, 6], [0, 2], [1, 3], [2, 3], [5, 16], [22, 2],
  ];
  const session = new GameSession({ mapsJson, spritesJson });
  for (const [mapId, chunkId] of patched) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const shipped = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const rawParse = (bytes) => parseConditionChunk(bytes, map.functions.chunks.length, { mapId, chunkId });

    assert.notDeepEqual(session.loadConditionChunk(map, Uint8Array.from(shipped), chunkId),
      rawParse(Uint8Array.from(shipped)),
      `map ${mapId} chunk ${chunkId}: shipped asset is corrected`);

    for (const [label, bytes] of [
      ['leading func 0', Buffer.concat([Buffer.from([0]), Buffer.from(shipped)])],
      ['trailing func 0', Buffer.concat([Buffer.from(shipped), Buffer.from([0])])],
    ]) {
      const edited = Uint8Array.from(bytes);
      assert.deepEqual(session.loadConditionChunk(map, edited, chunkId), rawParse(edited),
        `map ${mapId} chunk ${chunkId}: ${label} chunk is left untouched`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b172-map22-entry-table-merge.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b172-map22-entry-table-merge", async () => {
/**
 * Approved ROP1-B172 (S02-V02): Map 22 (3층 / 계단) event 0 (room entry after
 * Minigame 4) — the APK encodes two consecutive top-level 0xFF tables:
 * table 0 `ff 01 05 f3 6c ff ff 00` (COND 11(108) -> fn 0) and table 1
 * `ff 04 ... f3 67 ff ff 01 f3 62 ff ff 02 f7 01 03 04`. Event 0 therefore
 * queues [fn 0, fn 2] on every cycle: the cycle >= 1 arm COND 7(1) -> fn 25
 * (orphaned event 10, VFS 0x4a194) is unreachable, and fn 2 adds a second
 * fadeStart and a room-title banner. Both fn 0 and fn 25 also end with
 * opcode 32 operand 0 (door[0].state = 1, EventMgr_setObjScript 0x38510 ->
 * EvtObject_SetDoorState 0x3a1f4), masked only by fn 2's op 32(100).
 *
 * The port merges the two tables into one branch table headed by
 * COND 7(1) & COND 11(108) -> fn 25 and COND 11(108) -> fn 0, and normalizes
 * the trailing op 32 operand to 100 in Map 22 functions 0 and 25.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function queueFor({ clearCount = 0, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(22);
  session.mapId = 22;
  session.game.triggerType = 255;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  return session.evaluateAndQueue(map, chunk, 0).map((entry) => entry.id);
}

test('Approved ROP1-B172 (S02-V02): Map 22 entry queues one cycle arm, not [fn 0, fn 2]', () => {
  assert.deepEqual(queueFor({ clearCount: 1, switches: [108, 98] }), [25]);
  assert.deepEqual(queueFor({ clearCount: 2, switches: [108, 98] }), [25]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [108, 98] }), [0]);

  // Controls: the remaining arms keep the shipped 103/98/7/4 order.
  assert.deepEqual(queueFor({ clearCount: 0, switches: [103] }), [1]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [98] }), [2]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [] }), [3]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [] }), [4]);
});

test('Approved ROP1-B172 (S02-V02): Map 22 functions 0 and 25 write door[0].state = 0', () => {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(22);
  for (const funcId of [0, 25]) {
    const instructions = session.decodeFunction(map, funcId);
    const last = instructions.at(-1);
    assert.equal(last.opcode, 32);
    assert.deepEqual(Array.from(last.operands), [100], `fn ${funcId} trailing op 32 writes state 0`);
  }
  // Other functions and other packs keep their shipped opcode 32 operands.
  assert.deepEqual(Array.from(session.decodeFunction(map, 1).at(-1).operands), []);
  assert.equal(session.decodeFunction(map, 1).at(-1).opcode, 28);
  for (const id of [2, 3, 4, 5, 6]) {
    const other = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const otherMap = other.mapsById.get(22);
    assert.deepEqual(Array.from(other.decodeFunction(otherMap, 0).at(-1).operands), [0], `pack ${id} keeps fn 0 raw`);
    assert.deepEqual(Array.from(other.decodeFunction(otherMap, 25).at(-1).operands), [0], `pack ${id} keeps fn 25 raw`);
  }
});

test('Approved ROP1-B172 (S02-V02): packs 2-6 and a non-matching table keep the shipped entry', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 22);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 0);
    const tables = nodes.filter((node) => node.kind === 'branch');
    assert.equal(tables.length, 2, `pack ${id} keeps both shipped tables`);
    assert.equal(tables[0].branches[0].at(-1).id, 0);
    assert.equal(tables[1].branches.length, 4);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x6c
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x00);
  assert.ok(at > 0, 'table 0 COND 11(108) -> fn 0 bytes present');
  edited[at + 4] = 0x01;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const nodes = p1.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.filter((node) => node.kind === 'branch').length, 2, 'non-matching tables are left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B172 \(S02-V02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V02/);
});

function drain(session, limit = 2000) {
  for (let n = 0; n < limit; n++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else if (snap.wait === 'animation' || snap.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drain exceeded limit');
}

test('Approved ROP1-B172 (S02-V02): corrected entry ends in the APK [fn 0, fn 2] room state', () => {
  function roomState(session) {
    const s = session.snapshot();
    return {
      eventBytes: Array.from(session.game.eventBytes),
      underBytes: Array.from(session.game.underBytes),
      charBytes: Array.from(session.game.charBytes),
      doors: session.game.doors.map((door) => ({ state: door.state, w: door.w, h: door.h })),
      objPos: { ...session.game.objPos },
      objShow: { ...session.game.objShow },
      spriteMotions: { ...session.game.spriteMotions },
      bgm: s.bgm,
      cursor: s.cursor,
      zones: s.zones,
      inventory: Array.from(session.game.itemSlots),
    };
  }

  // Both sides drive the production loadMap -> enterMap -> chunk-0 path with
  // the same pre-entry state. The reference side replaces only the pack-1
  // condition loader with the raw shipped table, which queues the APK's
  // [fn 0, fn 2] pair; the corrected side uses the merged table.
  function enter(clearCount, raw) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    if (raw) {
      session.loadConditionChunk = (map, bytes, chunkId) => parseConditionChunk(bytes,
        map.functions.chunks.length, { mapId: map.id, chunkId }, session.scriptGeometry);
    }
    setSwitchEvent(session.game, 98, 1);
    setSwitchEvent(session.game, 108, 1);
    session.loadMap(22);
    drain(session);
    return session;
  }

  for (const clearCount of [0, 1]) {
    const base = enter(clearCount, true);
    const corrected = enter(clearCount, false);
    assert.deepEqual(roomState(corrected), roomState(base), `cycle ${clearCount} durable room state matches`);
    const baseFades = base.effects.filter((effect) => effect.type === 'fadeStart');
    const correctedFades = corrected.effects.filter((effect) => effect.type === 'fadeStart');
    assert.equal(correctedFades.length, baseFades.length - 1, 'only the unintended second fade is gone');
    const baseTitles = base.effects.filter((effect) => effect.type === 'title');
    const correctedTitles = corrected.effects.filter((effect) => effect.type === 'title');
    assert.equal(baseTitles.length, 1, 'the APK entry shows the room-title banner');
    assert.equal(correctedTitles.length, 0, 'the port entry has no unintended room-title banner');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b173-map32-panel-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b173-map32-panel-wrong-item", async () => {
/**
 * Approved ROP1-B173 (S02-V03): Map 32 (1층 / 배전반의방) events 4, 5 and 6
 * (the three distribution panels) — each chunk starts with two sequential
 * 0xFF tables. Table 0 checks COND 11(22) -> fn 2 and then the occupied-panel
 * extraction branches COND 11(sw,13/12/9) -> chip-extraction functions
 * without COND 6(1), while table 1 starts with COND 11(sw) -> the empty fn 9.
 * Confirming any armed item on an occupied panel therefore extracts the chip
 * instead of playing the wrong-item response fn 2.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 evaluates both root
 * tables and EventMgr_doInterpreteSubEvent 0x391a0 stops at the first branch
 * that enqueues (loop 0x39228..0x3925c). VFS mf/_FILE_M_32 condition chunks 4
 * (@ 0x51546), 5 (@ 0x515a2) and 6 (@ 0x515fe) are byte-equal to
 * public/assets/maps.json. The port inserts COND 6(1), COND 11(18/19/20) ->
 * fn 2 at index 1 of table 0; cursorType 0 keeps extracting the chip.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor(chunkId, { item = 0, profile = 5, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B173 (S02-V03): item use on an occupied panel plays fn 2, examine still extracts', () => {
  // Panel 0 (switch 18): screwdriver 52 and a spare chip 60 no longer extract
  // the inserted chip; the wrong-item line fn 2 is queued instead.
  assert.deepEqual(queueFor(4, { item: 52, switches: [18, 13] }), [2, 9]);
  assert.deepEqual(queueFor(4, { item: 60, switches: [18, 9] }), [2, 9]);
  // Bare-hand examine keeps extracting the chip exactly as shipped
  // (table 0 extraction fn 6 + table 1 empty fn 9).
  assert.deepEqual(queueFor(4, { cursorType: 0, switches: [18, 13] }), [6, 9]);

  // Panels 1 and 2 behave the same way.
  assert.deepEqual(queueFor(5, { item: 60, switches: [19, 15] }), [2, 9]);
  assert.deepEqual(queueFor(5, { cursorType: 0, switches: [19, 15] }), [16, 9]);
  assert.deepEqual(queueFor(6, { item: 67, switches: [20, 17] }), [2, 9]);
  assert.deepEqual(queueFor(6, { cursorType: 0, switches: [20, 17] }), [25, 9]);

  // Controls: the empty-panel screwdriver line fn 13, the sw[22] line fn 2 and
  // the unoccupied-panel wrong-item branches keep their shipped queues.
  assert.deepEqual(queueFor(4, { item: 52 }), [13]);
  assert.deepEqual(queueFor(4, { item: 52, switches: [22] }), [2, 13]);
  assert.deepEqual(queueFor(4, { item: 52, switches: [6] }), [2]);
  assert.deepEqual(queueFor(4, { item: 60, switches: [13] }), [2]);
});

test('Approved ROP1-B173 (S02-V03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  for (const chunkId of [4, 5, 6]) {
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const table = session.loadConditionChunk(map, bytes, chunkId)
        .find((node) => node.kind === 'branch' && node.branches.length === 4);
      assert.equal(table.branches[1].at(-1).id, [6, 16, 25][chunkId - 4], `pack ${id} keeps chunk ${chunkId} table 0`);
    }

    const edited = Uint8Array.from(bytes);
    const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x16
      && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x02);
    assert.ok(at > 0, `chunk ${chunkId} COND 11(22) -> fn 2 bytes present`);
    edited[at + 4] = 0x03;
    const p1 = new GameSession({ mapsJson, spritesJson });
    const table = p1.loadConditionChunk(map, edited, chunkId)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.equal(table.branches.length, 4, 'non-matching table is left untouched');
  }

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B173 \(S02-V03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V03/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b174-map0-door-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b174-map0-door-wrong-item", async () => {
/**
 * Approved ROP1-B174 (S02-V04): Map 0 (5층 / 시작의 관) event 2 (locked room
 * door) — the APK lists sub[0] COND 11(4) -> fn 4, the hairpin item-use
 * branches sub[1..3] (COND 11(1,2,3) & COND 6(1) & COND 14(0)) -> fn 5..7,
 * then straight to bare-examine sub[4] (COND 11(2) -> fn 8), sub[5]
 * (COND 7(1) -> fn 9) and sub[6] fn 10, omitting the COND 6(1) -> fn 11
 * wrong-item fallback that all ten sibling object events (3..7 and 9..13)
 * carry. Using item 13 (주환의 DNA) on the door therefore replays the examine
 * line instead of the no-reaction line.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_00 event 2 (payload 0x24005, chunk
 * @ 0x240ab, byte-equal to public/assets/maps.json) lacks f8 01 0b. The port
 * inserts COND 6(1) -> fn 11 before the bare-examine sub[4] for pack 1;
 * Approved ROP1-B180 later inserts the item-cursor guard at index 0.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(0);
  session.mapId = 0;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B174 (S02-V04): item 13 on the locked door plays the fn 11 wrong-item line', () => {
  // After the door was examined (switch 2) and before the hairpin is used.
  assert.deepEqual(queueFor({ item: 13, switches: [2] }), [11]);
  assert.deepEqual(queueFor({ item: 1, switches: [2] }), [11]);
  // Bare-hand examine keeps the locked-door line fn 8.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [2] }), [8]);

  // Controls: the hairpin branches and the other cycles keep their targets.
  assert.deepEqual(queueFor({ item: 0, profile: 1, switches: [1, 2, 3] }), [5]);
  assert.deepEqual(queueFor({ item: 0, profile: 0, switches: [1, 2, 3] }), [7]);
  assert.deepEqual(queueFor({ item: 0, profile: 1, switches: [1, 2, 3], clearCount: 1 }), [5]);
  assert.deepEqual(queueFor({ cursorType: 0, profile: 1, clearCount: 1, switches: [] }), [9]);
  // Approved ROP1-B180 adds the COND 11(4) & COND 6(1) -> fn 11 item guard
  // ahead of this branch, so a held item on the open door plays fn 11.
  assert.deepEqual(queueFor({ item: 4, switches: [4] }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [4] }), [4]);
  assert.deepEqual(queueFor({ cursorType: 0, profile: 1, switches: [] }), [10]);
});

test('Approved ROP1-B174 (S02-V04): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 0);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches.length, 7, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[4].at(-1).id, 8, `pack ${id} keeps sub[4] at index 4`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x02
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x08);
  assert.ok(at > 0, 'sub[4] COND 11(2) -> fn 8 bytes present');
  edited[at + 4] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches.length, 7, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B174 \(S02-V04\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V04/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b175-map1-door-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b175-map1-door-wrong-item", async () => {
/**
 * Approved ROP1-B175 (S02-V05): Map 1 (5층 / 사무실) event 3 (barricaded
 * office door) — the APK lists three branches: COND 11(9,10,11) -> fn 7,
 * COND 6(1) & COND 14(7) -> fn 8 (assembled handsaw) and fn 9, omitting the
 * COND 6(1) -> fn 10 wrong-item fallback used by ten sibling object events
 * (4, 5, 8, 9, 11..15, 17). Any other held item replays the four-line
 * examine dialogue instead of the no-reaction line.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_01 event 3 (payload 0x25974, chunk
 * @ 0x25a49, 16 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 0a. The port inserts COND 6(1) -> fn 10 before the examine fallback
 * for pack 1; Approved ROP1-B181 later inserts the item-cursor guard at index 0.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B175 (S02-V05): wrong items on the barricaded door play fn 10', () => {
  assert.deepEqual(queueFor({ item: 1 }), [10]);
  assert.deepEqual(queueFor({ item: 2 }), [10]);
  assert.deepEqual(queueFor({ item: 5 }), [10]);
  assert.deepEqual(queueFor({ item: 6 }), [10]);
  // Bare-hand examine keeps the four-line dialogue fn 9.
  assert.deepEqual(queueFor({ cursorType: 0 }), [9]);
  // Controls: the assembled handsaw branch and the opened-door branch.
  assert.deepEqual(queueFor({ item: 7 }), [8]);
  // Approved ROP1-B181 adds the COND 11(9,10,11) & COND 6(1) -> fn 10 item
  // guard ahead of the opened-door branch, so a held item plays fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [9, 10, 11] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [9, 10, 11] }), [7]);
});

test('Approved ROP1-B175 (S02-V05): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 3);
    assert.equal(table.branches.length, 3, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[2].at(-1).id, 9, `pack ${id} keeps fn 9 fallback`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf8 && edited[index + 1] === 0x01
    && edited[index + 2] === 0xf0 && edited[index + 3] === 0x07 && edited[index + 4] === 0x08);
  assert.ok(at > 0, 'handsaw branch bytes present');
  edited[at + 4] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 3);
  assert.equal(table.branches.length, 3, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B175 \(S02-V05\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V05/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b176-map2-door-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b176-map2-door-wrong-item", async () => {
/**
 * Approved ROP1-B176 (S02-V06): Map 2 (5층 / 복도) event 3 (door 0) — the
 * APK lists COND 11(16) -> fn 7, the glass-key branches COND 6(1) & COND 7
 * & COND 14(8) -> fn 8, COND 6(1) & COND 14(8) -> fn 9 and bare-examine
 * fn 10, omitting the COND 6(1) -> fn 20 wrong-item fallback that sibling
 * door 1 (event 8, VFS 0x27494) includes right after its key branch. A wrong
 * item therefore runs the camera pan / screen shake / examine line of fn 10.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_02 event 3 (payload 0x273de, chunk
 * @ 0x2745c, 24 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 14. The port inserts COND 6(1) -> fn 20 before the bare-examine fn 10
 * for pack 1; Approved ROP1-B183 later inserts the item-cursor guard at index 0.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(2);
  session.mapId = 2;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B176 (S02-V06): wrong items on door 0 play fn 20', () => {
  assert.deepEqual(queueFor({ item: 1 }), [20]);
  assert.deepEqual(queueFor({ item: 5 }), [20]);
  // Bare-hand examine keeps the camera/shake line fn 10.
  assert.deepEqual(queueFor({ cursorType: 0 }), [10]);
  // Controls: the glass-key branches and the opened-door branch.
  assert.deepEqual(queueFor({ item: 8 }), [9]);
  assert.deepEqual(queueFor({ item: 8, clearCount: 1 }), [8]);
  // Approved ROP1-B183 adds the COND 11(16) & COND 6(1) -> fn 20 item guard
  // ahead of the opened-door branch, so a held item plays fn 20.
  assert.deepEqual(queueFor({ item: 1, switches: [16] }), [20]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [16] }), [7]);
});

test('Approved ROP1-B176 (S02-V06): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 2);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.equal(table.branches.length, 4, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[3].at(-1).id, 10, `pack ${id} keeps bare-examine fn 10`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf8 && edited[index + 1] === 0x01
    && edited[index + 2] === 0xf0 && edited[index + 3] === 0x08 && edited[index + 4] === 0x09);
  assert.ok(at > 0, 'COND 6(1) & COND 14(8) -> fn 9 bytes present');
  edited[at + 4] = 0x0a;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches.length, 4, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B176 \(S02-V06\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V06/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b177-map5-antenna-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b177-map5-antenna-wrong-item", async () => {
/**
 * Approved ROP1-B177 (S02-V07): Map 5 (5층 / 창고안쪽) event 16 (cassette
 * player antenna sprite 2) — the APK has only two branches: COND 6(1) &
 * COND 13(1) & COND 14(12) -> fn 35 (spanner) and COND 13(1) -> fn 36 (the
 * antenna examine line), omitting the COND 13(1) & COND 6(1) -> fn 7
 * wrong-item fallback present on all 13 sibling object/prop events.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_05 event 16 (payload 0x2afe1, chunk
 * @ 0x2b1a9, 14 bytes, byte-equal to public/assets/maps.json) is
 * ff 02 07 03 f8 01 f1 01 f0 0c 23 f1 01 24. The port inserts
 * COND 6(1), COND 13(1) -> fn 7 at index 1 for pack 1.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, triggerType = 1 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B177 (S02-V07): wrong items on the antenna play fn 7', () => {
  assert.deepEqual(queueFor({ item: 1 }), [7]);
  assert.deepEqual(queueFor({ item: 16 }), [7]);
  assert.deepEqual(queueFor({ item: 39 }), [7]);
  // Bare-hand examine keeps the antenna description fn 36.
  assert.deepEqual(queueFor({ cursorType: 0 }), [36]);
  // Controls: the spanner branch and the non-OK trigger keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [35]);
  assert.deepEqual(queueFor({ item: 1, triggerType: 0 }), []);
  assert.deepEqual(queueFor({ cursorType: 0, triggerType: 0 }), []);
});

test('Approved ROP1-B177 (S02-V07): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 16)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[1].at(-1).id, 36, `pack ${id} keeps fn 36 examine`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf1 && edited[index + 1] === 0x01
    && edited[index + 2] === 0x24);
  assert.ok(at > 0, 'COND 13(1) -> fn 36 bytes present');
  edited[at + 2] = 0x25;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 16)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B177 \(S02-V07\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V07/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b178-map22-shutter-wrong-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b178-map22-shutter-wrong-item", async () => {
/**
 * Approved ROP1-B178 (S02-V08): Map 22 (3층 / 계단) event 2 (stairwell
 * shutter door 0) — the APK lists the lit-flashlight branches sub[0..2]
 * (COND 6(1) & COND 11(129 or 103) & COND 14(41) -> fn 5..7), the unlit
 * flashlight branch sub[3] (COND 6(1) & COND 14(39) -> fn 8) and then the
 * bare-examine branches sub[4..6] (COND 7(1) & COND 11(103) -> fn 9,
 * COND 11(103) -> fn 10, fn 11), omitting the COND 6(1) -> fn 13 wrong-item
 * fallback present on all 11 other interactive object events on Map 22.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_22 event 2 (payload 0x49de0, chunk
 * @ 0x49e92, 56 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 0d. The port inserts COND 6(1) -> fn 13 at index 4 for pack 1.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(22);
  session.mapId = 22;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B178 (S02-V08): wrong items on the shutter play fn 13', () => {
  // Before and after the shutter opens, a non-flashlight item gets the
  // no-reaction line fn 13 instead of the dark/examine lines.
  assert.deepEqual(queueFor({ item: 42 }), [13]);
  assert.deepEqual(queueFor({ item: 40 }), [13]);
  assert.deepEqual(queueFor({ item: 43 }), [13]);
  assert.deepEqual(queueFor({ item: 42, switches: [103] }), [13]);

  // Controls: the flashlight branches and the bare-examine branches keep the
  // shipped order and targets.
  assert.deepEqual(queueFor({ item: 41, switches: [103] }), [7]);
  assert.deepEqual(queueFor({ item: 41, switches: [129] }), [5]);
  assert.deepEqual(queueFor({ item: 39 }), [8]);
  assert.deepEqual(queueFor({ cursorType: 0 }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [103] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [103], clearCount: 1 }), [9]);
});

test('Approved ROP1-B178 (S02-V08): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 22);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches.length, 7, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[4].at(-1).id, 9, `pack ${id} keeps sub[4] at index 4`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf0 && edited[index + 1] === 0x27
    && edited[index + 2] === 0x08);
  assert.ok(at > 0, 'COND 6(1) & COND 14(39) -> fn 8 bytes present');
  edited[at + 2] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches.length, 7, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B178 \(S02-V08\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V08/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b180-map0-event2-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b180-map0-event2-item-guard", async () => {
/**
 * Approved ROP1-B180 (S02-W01): Map 0 event 2 (locked-room door) —
 * the opened-door branch sub[0] COND 11(4) -> fn 4 has no COND 6(1) cursor guard, so with any item armed through the menu the branch answers before item handling and the player walks through the open door. The port inserts COND 11(4) & COND 6(1) -> fn 11 before it, so a held item plays the wrong-item line while the bare hand keeps fn 4.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(0);
  session.mapId = 0;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B180 (S02-W01): a held item in the completed state plays the fn 11 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 13, switches: [4] }), [11]);
  // Bare hand in the same completed state keeps the shipped fn 4.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [4] }), [4]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 13, switches: [2] }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [2] }), [8]);
  assert.deepEqual(queueFor({ item: 0, profile: 1, switches: [1, 2, 3] }), [5]);
  assert.deepEqual(queueFor({ item: 0, switches: [1, 2, 3] }), [7]);
});

test('Approved ROP1-B180 (S02-W01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 0);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.ok(table, `pack ${id} parses Map 0 chunk 2`);
    assert.equal(table.branches[0].at(-1).id, 4, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x04, 0xff, 0xff, 0x04];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x05;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches[0].at(-1).id, 5, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B180 \(S02-W01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W01/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b181-map1-event3-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b181-map1-event3-item-guard", async () => {
/**
 * Approved ROP1-B181 (S02-W02): Map 1 event 3 (barricaded office door) —
 * the opened-door branch sub[0] COND 11(9,10,11) -> fn 7 has no COND 6(1), so any held item walks through the open door. The port inserts COND 11(9,10,11) & COND 6(1) -> fn 10 before it, so a held item plays the wrong-item line while the bare hand keeps fn 7.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B181 (S02-W02): a held item in the completed state plays the fn 10 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 1, switches: [9, 10, 11] }), [10]);
  // Bare hand in the same completed state keeps the shipped fn 7.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [9, 10, 11] }), [7]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 7 }), [8]);
  assert.deepEqual(queueFor({ cursorType: 0 }), [9]);
  assert.deepEqual(queueFor({ item: 5 }), [10]);
});

test('Approved ROP1-B181 (S02-W02): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 3);
    assert.ok(table, `pack ${id} parses Map 1 chunk 3`);
    assert.equal(table.branches[0].at(-1).id, 7, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x09, 0x0a, 0x0b, 0x07];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x08;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 3);
  assert.equal(table.branches[0].at(-1).id, 8, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B181 \(S02-W02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W02/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b182-map1-event9-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b182-map1-event9-item-guard", async () => {
/**
 * Approved ROP1-B182 (S02-W03): Map 1 event 9 (completed-state object) —
 * the completed-state branch sub[0] COND 11(10) -> fn 16 has no COND 6(1), so any held item plays the examine line. The port inserts COND 11(10) & COND 6(1) -> fn 10 before it, so a held item plays the wrong-item line while the bare hand keeps fn 16.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  return session.evaluateAndQueue(map, chunk, 9).map((entry) => entry.id);
}

test('Approved ROP1-B182 (S02-W03): a held item in the completed state plays the fn 10 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 7, switches: [10] }), [10]);
  // Bare hand in the completed state keeps the shipped examine line; under
  // Approved ROP1-B277 (S02-02) that line is the synthetic cabinet function
  // 90 (APK shipped function 16 with the bookshelf camera target).
  assert.deepEqual(queueFor({ cursorType: 0, switches: [10] }), [90]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 6 }), [19]);
  assert.deepEqual(queueFor({ item: 7 }), [10]);
});

test('Approved ROP1-B182 (S02-W03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 9)
      .find((node) => node.kind === 'branch' && node.branches.length === 9);
    assert.ok(table, `pack ${id} parses Map 1 chunk 9`);
    assert.equal(table.branches[0].at(-1).id, 16, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x0a, 0xff, 0xff, 0x10];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x11;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 9)
    .find((node) => node.kind === 'branch' && node.branches.length === 9);
  assert.equal(table.branches[0].at(-1).id, 17, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B182 \(S02-W03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W03/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b183-map2-event3-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b183-map2-event3-item-guard", async () => {
/**
 * Approved ROP1-B183 (S02-W04): Map 2 event 3 (corridor door) —
 * the opened-door branch sub[0] COND 11(16) -> fn 7 has no COND 6(1), so any held item walks through the open door. The port inserts COND 11(16) & COND 6(1) -> fn 20 before it, so a held item plays the wrong-item line while the bare hand keeps fn 7.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(2);
  session.mapId = 2;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B183 (S02-W04): a held item in the completed state plays the fn 20 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 1, switches: [16] }), [20]);
  // Bare hand in the same completed state keeps the shipped fn 7.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [16] }), [7]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 8 }), [9]);
  assert.deepEqual(queueFor({ cursorType: 0 }), [10]);
  assert.deepEqual(queueFor({ item: 1 }), [20]);
});

test('Approved ROP1-B183 (S02-W04): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 2);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 2 chunk 3`);
    assert.equal(table.branches[0].at(-1).id, 7, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x10, 0xff, 0xff, 0x07];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x08;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 8, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B183 \(S02-W04\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W04/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b184-map3-event6-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b184-map3-event6-item-guard", async () => {
/**
 * Approved ROP1-B184 (S02-W05): Map 3 event 6 (flushed sink) —
 * the flushed-sink branch sub[0] COND 11(18) -> fn 10 has no COND 6(1), so any held item plays the number-4 examine line. The port inserts COND 11(18) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 10.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  return session.evaluateAndQueue(map, chunk, 6).map((entry) => entry.id);
}

test('Approved ROP1-B184 (S02-W05): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [18] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 10.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18] }), [10]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [13]);
});

test('Approved ROP1-B184 (S02-W05): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 6)
      .find((node) => node.kind === 'branch' && node.branches.length === 6);
    assert.ok(table, `pack ${id} parses Map 3 chunk 6`);
    assert.equal(table.branches[0].at(-1).id, 10, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x12, 0xff, 0xff, 0x0a];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x0b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 6)
    .find((node) => node.kind === 'branch' && node.branches.length === 6);
  assert.equal(table.branches[0].at(-1).id, 11, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B184 \(S02-W05\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W05/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b185-map3-event17-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b185-map3-event17-item-guard", async () => {
/**
 * Approved ROP1-B185 (S02-W06): Map 3 event 17 (wall writing) —
 * the wall-writing branch sub[0] COND 11(17) -> fn 26 has no COND 6(1), so any held item plays the riddle line. The port inserts COND 11(17) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 26.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 17);
  return session.evaluateAndQueue(map, chunk, 17).map((entry) => entry.id);
}

test('Approved ROP1-B185 (S02-W06): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [17] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 26.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [17] }), [26]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [7]);
});

test('Approved ROP1-B185 (S02-W06): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 17);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 17)
      .find((node) => node.kind === 'branch' && node.branches.length === 5);
    assert.ok(table, `pack ${id} parses Map 3 chunk 17`);
    assert.equal(table.branches[0].at(-1).id, 26, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x11, 0xff, 0xff, 0x1a];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x1b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 17)
    .find((node) => node.kind === 'branch' && node.branches.length === 5);
  assert.equal(table.branches[0].at(-1).id, 27, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B185 \(S02-W06\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W06/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b186-map3-event18-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b186-map3-event18-item-guard", async () => {
/**
 * Approved ROP1-B186 (S02-W07): Map 3 event 18 (pressed button) —
 * the pressed-button branch sub[0] COND 13(1) & COND 11(18,19) -> fn 30 has no COND 6(1), so any held item replays the no-reaction line. The port inserts COND 13(1) & COND 11(18,19) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 30.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 18);
  return session.evaluateAndQueue(map, chunk, 18).map((entry) => entry.id);
}

test('Approved ROP1-B186 (S02-W07): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [18, 19] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 30.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18, 19] }), [30]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ switches: [18] }), [7]);
});

test('Approved ROP1-B186 (S02-W07): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 18);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 18)
      .find((node) => node.kind === 'branch' && node.branches.length === 3);
    assert.ok(table, `pack ${id} parses Map 3 chunk 18`);
    assert.equal(table.branches[0].at(-1).id, 30, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf1, 0x01, 0xf3, 0x12, 0x13, 0xff, 0x1e];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x1f;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 18)
    .find((node) => node.kind === 'branch' && node.branches.length === 3);
  assert.equal(table.branches[0].at(-1).id, 31, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B186 \(S02-W07\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W07/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b187-map4-event9-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b187-map4-event9-item-guard", async () => {
/**
 * Approved ROP1-B187 (S02-W08): Map 4 event 9 (completed-state object) —
 * the completed-state branch sub[0] COND 11(26) -> fn 22 has no COND 6(1), so any held item plays the examine line. The port inserts COND 11(26) & COND 6(1) -> fn 10 before it, so a held item plays the wrong-item line while the bare hand keeps fn 22.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(4);
  session.mapId = 4;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  return session.evaluateAndQueue(map, chunk, 9).map((entry) => entry.id);
}

test('Approved ROP1-B187 (S02-W08): a held item in the completed state plays the fn 10 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [26] }), [10]);
  // Bare hand in the same completed state keeps the shipped fn 22.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [26] }), [22]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 16, switches: [25] }), [24]);
  assert.deepEqual(queueFor({ item: 12 }), [10]);
});

test('Approved ROP1-B187 (S02-W08): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 9)
      .find((node) => node.kind === 'branch' && node.branches.length === 5);
    assert.ok(table, `pack ${id} parses Map 4 chunk 9`);
    assert.equal(table.branches[0].at(-1).id, 22, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x1a, 0xff, 0xff, 0x16];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x17;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 9)
    .find((node) => node.kind === 'branch' && node.branches.length === 5);
  assert.equal(table.branches[0].at(-1).id, 23, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B187 \(S02-W08\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W08/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b188-map4-event16-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b188-map4-event16-item-guard", async () => {
/**
 * Approved ROP1-B188 (S02-W09): Map 4 event 16 (lever switch) —
 * the opened-door branch sub[0] COND 11(26) -> fn 22 has no COND 6(1), so any held item walks through the open door. The port inserts COND 11(26) & COND 6(1) -> fn 10 before it on top of Approved ROP1-B170, so a held item plays the wrong-item line while the bare hand keeps fn 22.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(4);
  session.mapId = 4;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B188 (S02-W09): a held item in the completed state plays the fn 10 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 1, switches: [26] }), [10]);
  // Bare hand in the same completed state keeps the shipped fn 22.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [26] }), [22]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 1, switches: [25] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [25] }), [25]);
  assert.deepEqual(queueFor({ item: 16, switches: [25] }), [24]);
  assert.deepEqual(queueFor({ item: 15, profile: 7, switches: [25] }), [31]);
});

test('Approved ROP1-B188 (S02-W09): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 16)
      .find((node) => node.kind === 'branch' && node.branches.length === 8);
    assert.ok(table, `pack ${id} parses Map 4 chunk 16`);
    assert.equal(table.branches[0].at(-1).id, 22, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x1a, 0xff, 0xff, 0x16];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x17;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 16)
    .find((node) => node.kind === 'branch' && node.branches.length === 8);
  assert.equal(table.branches[0].at(-1).id, 23, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B188 \(S02-W09\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W09/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b189-map5-event12-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b189-map5-event12-item-guard", async () => {
/**
 * Approved ROP1-B189 (S02-W10): Map 5 event 12 (gap) —
 * the opened-gap branch sub[0] COND 11(36) -> fn 27 has no COND 6(1), so any held item plays the empty-gap line. The port inserts COND 11(36) & COND 6(1) -> fn 7 before it, so a held item plays the wrong-item line while the bare hand keeps fn 27.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 12);
  return session.evaluateAndQueue(map, chunk, 12).map((entry) => entry.id);
}

test('Approved ROP1-B189 (S02-W10): a held item in the completed state plays the fn 7 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [36] }), [7]);
  // Bare hand in the same completed state keeps the shipped fn 27.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [36] }), [27]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [7]);
});

test('Approved ROP1-B189 (S02-W10): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 12);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 12)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 5 chunk 12`);
    assert.equal(table.branches[0].at(-1).id, 27, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x24, 0xff, 0xff, 0x1b];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x1c;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 12)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 28, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B189 \(S02-W10\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W10/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b190-map7-event10-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b190-map7-event10-item-guard", async () => {
/**
 * Approved ROP1-B190 (S02-W11): Map 7 event 10 (open cabinet) —
 * the re-examined cabinet branch sub[0] COND 11(41) -> fn 21 has no COND 6(1), so any held item plays the empty-cabinet line. The port inserts COND 11(41) & COND 6(1) -> fn 18 before it, so a held item plays the wrong-item line while the bare hand keeps fn 21.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(7);
  session.mapId = 7;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 10);
  return session.evaluateAndQueue(map, chunk, 10).map((entry) => entry.id);
}

test('Approved ROP1-B190 (S02-W11): a held item in the completed state plays the fn 18 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 21, switches: [41] }), [18]);
  // Bare hand in the same completed state keeps the shipped fn 21.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [41] }), [21]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 21 }), [18]);
});

test('Approved ROP1-B190 (S02-W11): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 7);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 10);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 10)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 7 chunk 10`);
    assert.equal(table.branches[0].at(-1).id, 21, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x29, 0xff, 0xff, 0x15];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x16;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 10)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 22, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B190 \(S02-W11\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W11/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b191-map8-event4-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b191-map8-event4-item-guard", async () => {
/**
 * Approved ROP1-B191 (S02-W12): Map 8 event 4 (stuck rod table) —
 * the stuck-rod branch sub[0] COND 11(42) -> fn 8 has no COND 6(1), so any held item replays the stuck-rod examine line. The port inserts COND 11(42) & COND 6(1) -> fn 5 before it, so a held item plays the wrong-item line while the bare hand keeps fn 8.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(8);
  session.mapId = 8;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  return session.evaluateAndQueue(map, chunk, 4).map((entry) => entry.id);
}

test('Approved ROP1-B191 (S02-W12): a held item in the completed state plays the fn 5 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 12, switches: [42] }), [5]);
  // Bare hand in the same completed state keeps the shipped fn 8.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [42] }), [8]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [9]);
});

test('Approved ROP1-B191 (S02-W12): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 8);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 4)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 8 chunk 4`);
    assert.equal(table.branches[0].at(-1).id, 8, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x2a, 0xff, 0xff, 0x08];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 4)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 9, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B191 \(S02-W12\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W12/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b192-map9-event4-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b192-map9-event4-item-guard", async () => {
/**
 * Approved ROP1-B192 (S02-W13): Map 9 event 4 (stuck rod table) —
 * the stuck-rod branch sub[0] COND 11(43) -> fn 10 has no COND 6(1), so any held item replays the stuck-rod examine line. The port inserts COND 11(43) & COND 6(1) -> fn 8 before it, so a held item plays the wrong-item line while the bare hand keeps fn 10.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(9);
  session.mapId = 9;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  return session.evaluateAndQueue(map, chunk, 4).map((entry) => entry.id);
}

test('Approved ROP1-B192 (S02-W13): a held item in the completed state plays the fn 8 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 22, switches: [43] }), [8]);
  // Bare hand in the same completed state keeps the shipped fn 10.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [43] }), [10]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 22 }), [11]);
});

test('Approved ROP1-B192 (S02-W13): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 9);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 4);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 4)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.ok(table, `pack ${id} parses Map 9 chunk 4`);
    assert.equal(table.branches[0].at(-1).id, 10, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x2b, 0xff, 0xff, 0x0a];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x0b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 4)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches[0].at(-1).id, 11, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B192 \(S02-W13\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W13/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
