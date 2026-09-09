import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import {
  OPTION_DEFAULTS,
  OPTION_FPS,
  createOptionsMenu,
  optionsKey,
} from '../src/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../src/ui/native-startup-splash.js';
import { hostContext, settle } from './helpers/s07-host.js';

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

  const c = hostContext([
    'sanitizeOptionValues',
    'applyOptionsLive',
    'setGameFps',
    'runOptionIntents',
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
