import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  OPTION_DEFAULTS,
  OPTION_FPS,
  createOptionsMenu,
  optionsKey,
} from '../src/ui/native-secondary-menu.js';
import { SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../src/ui/native-startup-splash.js';
import { hostContext, settle } from './helpers/s07-host.js';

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

const root = resolve(import.meta.dirname, '..');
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

test('S19-V01: 60 Hz work 0/10/15/20/25 ms through shipped opening sequence keeps native start-to-start at speeds 3 and 4 and leaves speeds 0-2 unchanged', async () => {
  const vsyncMs = 1000 / 60;
  const works = [0, 10, 15, 20, 25];

  for (const phase of [0, 0.35]) {
    const results = new Map();
    for (let speedIdx = 0; speedIdx < OPTION_FPS.length; speedIdx += 1) {
      const byWork = new Map();
      for (const workMs of works) {
        const h = createOpeningCadenceHost({ pack: 1 });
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

test('S19-V01: non-50 floor-clamped re-arms preserve armNow + 30 floor and strict now + 10 > due while non-floor late polls keep B111 due boundary', async () => {
  // 1. A non-floor late poll keeps the Approved ROP1-B111 due boundary.
  //    At period = 55 ms, prevDeadline = 1055, poll at 1067 (12 ms late) with work = 10 ms:
  //    rawDelay = 55 - (1077 - 1055) = 33 >= 30, so the due boundary remains
  //    1055 + 55 = 1110, floorDeadline stays null, and gameplay waits until 1110.
  {
    const h = createOpeningCadenceHost({ pack: 1 });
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
    const h = createOpeningCadenceHost({ pack: 1 });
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
    const h = createOpeningCadenceHost({ pack: 1, readCost: 0.5 });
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
    const h = createOpeningCadenceHost({ pack: 1, readCost: 0.5 });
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

test('S19-V01: floor-clamped game-period deadline stays early-admitted at strict now + 10 > due when commitNativeMenuOpen or backToTitle switches period to 50', async () => {
  // GMenuFrame_Initialize 0x3b260 -> MyTimer_setFrameRateMenu 0x56760 -> MyTimer_setFrameRate 0x566e8
  // writes _mTimer+8 = 50 without touching the armed kernel timer due ([_mTimer+0x18]), and
  // MIDASKernelManager::timerLoop 0x6913c..0x69224 admits any armed timer at strict now + 10 > due.
  for (let speedIdx = 0; speedIdx < OPTION_FPS.length; speedIdx += 1) {
    const period = OPTION_FPS_PERIODS[speedIdx];
    for (const transition of ['commitNativeMenuOpen', 'backToTitle']) {
      const h = createOpeningCadenceHost({ pack: 1 });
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

  const probeSource = `
globalThis.s19CadenceProbe = (() => {
  let extraWorkMs = 0;
  const origRenderGame = renderGame;
  renderGame = function patchedRenderGame(...args) {
    if (screen === 'game' && session && !session.pendingLoader) {
      globalThis.s19Stamps.push(Math.trunc(globalThis.s19Time));
      if (extraWorkMs > 0) {
        globalThis.s19Time += extraWorkMs;
        globalThis.s19Wall += extraWorkMs;
      }
    }
    return origRenderGame.apply(this, args);
  };
  const isBusy = () => Boolean(
    (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
    || frameLoop?.nativeTimer?.busy
    || paintOwner?.busy?.()
    || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
  );
  return {
    setExtraWork(ms) { extraWorkMs = ms; },
    prepareMainMenuAtSpeed(idx) {
      if (screen !== 'title' || titleMenu?.state?.view !== 'main') {
        backToTitle({ mainMenu: true });
      }
      return setGameFps(OPTION_FPS[idx]);
    },
    resetStamps() { globalThis.s19Stamps.length = 0; },
    getStamps() { return [...globalThis.s19Stamps]; },
    state: () => ({
      screen,
      busy: isBusy(),
      live: typeof pack1InputLive === 'function' ? pack1InputLive() : true,
      titleGateOpen: Boolean(titleMenu?.isTitleInputOpen?.()),
      titleView: titleMenu?.state?.view ?? null,
      pendingLoader: session?.pendingLoader ? { ...session.pendingLoader } : null,
      mapId: session?.mapId ?? null,
      period: frameLoop?.nativeTimer?.period ?? null,
      halt: halt ? String(halt.message ?? halt) : null,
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
})();
`;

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

  await page.route('http://s19-cadence.test/**', async route => {
    const urlPath = new URL(route.request().url()).pathname;
    const file = urlPath === '/'
      ? resolve(root, 'public/index.html')
      : resolve(root, urlPath.startsWith('/src/') ? `.${urlPath}` : `public${urlPath}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    let body = readFileSync(file);
    if (urlPath === '/src/app.js') {
      body = Buffer.from(body.toString('utf8') + '\n' + probeSource);
    }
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
  await page.waitForFunction(() => Boolean(globalThis.s19CadenceProbe), undefined, { polling: 10 });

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
