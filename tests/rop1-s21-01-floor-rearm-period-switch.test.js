import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { resolveMenuAction } from '../src/ui/native-menu.js';
import { isUnconfirmedChoiceSnapshot } from '../src/game/native-choice-host.js';
import { SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../src/ui/native-startup-splash.js';
import { hostContext, settle } from './helpers/s07-host.js';
import { listenerSource } from './helpers/host-input-source.js';

// Native evidence (libroomofprey1.arm32):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec: 0x69114 ldrb active [r8+0x18],
//   0x69130..0x69138 now > alarm, 0x6913c adds 10 / 0x69144..0x69224 admits iff
//   (now + 10) > alarm (strict; equality waits). No period is read: an armed
//   MCTimer keeps its alarm across any owner-rate change.
// - MyTimer_setFrameRate 0x566e8: 0x5670c 1000/fps, 0x56710 strd r0,r1,[_mTimer+8];
//   MyTimer_setFrameRateDefault 0x56740: 0x56750 ldrd [_mTimer+0x10], 0x56754 tail-b
//   0x566e8. Neither touches the armed MCTimer at _mTimer+0x18 (MC_knlSetTimer
//   0x620cc only arms from 0x62104/0x62128).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56798..0x567a8 rawDelay = period - elapsed;
//   0x567dc cmp r6,#0x1e / 0x567e4 mov r6,#0x1e -> delay = max(30, rawDelay).
// - Notebook cancel: GMenuFrame_KeyPressed 0x3b144, 0x3b1b0 cmn r4,#0x10 (key -16)
//   -> 0x3b1e4 bl 0x35534 == 0 -> 0x3b1fc b GMenuFrame_Finalize 0x3b140 ->
//   GameFrame_SetElementFunc 0x3dbbc, 0x3dbcc bl MyTimer_setFrameRateDefault 0x56740.
//   Input is dispatched between nativeLoop calls, so the alarm armed by the last
//   notebook callback survives the period switch and still fires at now + 10 > due.
// - The bag icon is a web host control (ADAPTATION) that calls the same ordinary
//   close (closeNativeMenu) as the cancel key.
const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);
const BAG_CLICK_SOURCE = listenerSource('click', 'isUnconfirmedChoiceSnapshot(session.snapshot())');

function createHarness({ fps = 18, readCost = 0 } = {}) {
  let clock = 0;
  let menuOpen = false;
  let busyUntil = -Infinity;
  let pendingResolve = null;
  let workMs = 2;
  const menuStamps = [];
  const gameStamps = [];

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

  const recordPaint = (bucket) => {
    bucket.push(clock);
    busyUntil = clock + workMs;
    return new Promise((resolve) => {
      pendingResolve = resolve;
    });
  };

  const c = hostContext([
    'setGameFps',
    'commitNativeMenuOpen',
    'closeNativeMenu',
    'handleMenuEffect',
    'frameLoop',
    'nextTickAnchor',
    'gameStep',
  ], {
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS,
    SPLASH_COUNTER_LIMIT,
    TITLE_FRAME_COUNT: 41,
    splashTickDue,
    resolveMenuAction,
    isUnconfirmedChoiceSnapshot,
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
    nativeMenu: {
      isOpen: () => menuOpen,
      open() { menuOpen = true; return true; },
      close() { menuOpen = false; return true; },
      // Native GMenuFrame_KeyPressed key -16 at top level returns close-menu;
      // the host executor (handleMenuEffect) performs closeNativeMenu.
      cancel() { return { effect: menuOpen ? 'close-menu' : 'none' }; },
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
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    unlockAudio() {},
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
    drawTitle: () => recordPaint(menuStamps),
    paintTitleMenuOverlay: () => recordPaint(menuStamps),
    renderGame: () => recordPaint(menuOpen ? menuStamps : gameStamps),
  });

  c.setGameFps(fps);

  // The real DOM bag-button listener (src/app.js) drives the ordinary close.
  const bagBtn = new EventTarget();
  bagBtn.addEventListener('click', vm.runInContext(`(${BAG_CLICK_SOURCE})`, c));

  return {
    c,
    session,
    menuStamps,
    gameStamps,
    setWork(w) { workMs = w; },
    clickBag() { bagBtn.dispatchEvent(new Event('click')); },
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
      await this.flushUpTo(t);
    },
  };
}

// One notebook callback that starts at 1000 and paints for `workMs`; the
// floor-clamped re-arm lands at 1000 + workMs + 30.
async function openNotebookFrame(h, { period, workMs }) {
  h.setWork(workMs);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  h.c.commitNativeMenuOpen('options', false);
  await h.poll(1000);
  await h.flushUpTo(1000 + workMs);
  return h.c.frameLoop.nativeTimer;
}

// One ordinary game callback under `period`, same start/paint/work-floor rule.
async function openGameFrame(h, { period, workMs }) {
  h.setWork(workMs);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  await h.flushUpTo(1000 + workMs);
  return h.c.frameLoop.nativeTimer;
}

function closeBy(h, kind) {
  if (kind === 'key') h.c.handleMenuEffect(h.c.nativeMenu.cancel());
  else h.clickBag();
}

test('S21-01: a floor-clamped notebook deadline keeps the native now+10>due admission after the cancel key or bag button switches the owner period to 55/45/71', async () => {
  for (const { fps, period } of [{ fps: 18, period: 55 }, { fps: 22, period: 45 }, { fps: 14, period: 71 }]) {
    for (const kind of ['key', 'bag']) {
      const h = createHarness({ fps });
      const timer = await openNotebookFrame(h, { period, workMs: 26 });
      assert.equal(timer.deadline, 1056, `${kind}/${period}: armNow 1026 + floor 30`);
      assert.equal(timer.floorDeadline, 1056, `${kind}/${period}: floor-clamped reservation`);
      assert.equal(timer.floorPeriod, 50, `${kind}/${period}: armed under the notebook period`);
      closeBy(h, kind);
      assert.equal(timer.period, period, `${kind}/${period}: GameFrame_SetElementFunc restores the game period`);
      // MIDASKernelManager::timerLoop 0x69144..0x69224: equality still waits.
      await h.poll(timer.deadline - 10);
      assert.deepEqual(h.gameStamps, [], `${kind}/${period}: now + 10 === due waits`);
      // Native fires at the first sample with now + 10 > due, regardless of the
      // period stored after the alarm was armed.
      await h.poll(timer.deadline - 9);
      assert.deepEqual(h.gameStamps, [timer.deadline - 9], `${kind}/${period}: now + 10 > due admits`);
    }
  }
});

test('S21-01: a non-floor notebook deadline after the same close still waits for now >= deadline (Approved ROP1-B111)', async () => {
  for (const { fps, period } of [{ fps: 18, period: 55 }, { fps: 22, period: 45 }, { fps: 14, period: 71 }]) {
    for (const kind of ['key', 'bag']) {
      const h = createHarness({ fps });
      const timer = await openNotebookFrame(h, { period, workMs: 2 });
      assert.equal(timer.deadline, 1050, `${kind}/${period}: 1002 + 48`);
      assert.equal(timer.floorDeadline, null, `${kind}/${period}: no work floor`);
      closeBy(h, kind);
      assert.equal(timer.period, period);
      await h.poll(timer.deadline - 1);
      assert.deepEqual(h.gameStamps, [], `${kind}/${period}: non-floor gameplay deadline waits at due - 1`);
      await h.poll(timer.deadline);
      assert.deepEqual(h.gameStamps, [timer.deadline], `${kind}/${period}: admitted at the deadline`);
    }
  }
});

test('S21-01/ROP1-B266: steady period-50 floor re-arms wait for the pace boundary; 55->50 keeps the native due-9 rule', async () => {
  for (const hz of [60, 90, 120, 144]) {
    const vsyncMs = 1000 / hz;
    const h = createHarness({ fps: 18 });
    const timer = await openNotebookFrame(h, { period: 55, workMs: 26 });
    assert.equal(timer.deadline, 1056);
    // Approved ROP1-B266: pace 1000 + max(50,56) = 1056, and every period-50 successor waits for it without look-ahead, so admission happens at the first rAF on or after the pace boundary.
    assert.equal(timer.paceDeadline, 1056);
    const held = h.menuStamps.length;
    const expected = Math.trunc(1000 + Math.ceil((1056 - 1000) / vsyncMs) * vsyncMs);
    for (let k = 1; k < 80; k += 1) {
      const t = Math.trunc(1000 + k * vsyncMs);
      if (t < 1026) continue;
      await h.poll(t);
      if (h.menuStamps.length > held) break;
    }
    assert.deepEqual(h.menuStamps.slice(held), [expected], `${hz} Hz: steady notebook floor admits at the first rAF on or after the pace boundary (1056)`);
  }

  // 55 -> 50 (notebook open): the same armed alarm keeps the due-9 rule.
  {
    const h = createHarness({ fps: 18 });
    const timer = await openGameFrame(h, { period: 55, workMs: 26 });
    assert.equal(timer.floorPeriod, 55, 'game-owner floor deadline');
    h.c.commitNativeMenuOpen('options', false);
    assert.equal(timer.period, 50);
    await h.poll(timer.deadline - 10);
    assert.deepEqual(h.menuStamps, [], '55 -> 50: equality waits');
    await h.poll(timer.deadline - 9);
    assert.deepEqual(h.menuStamps, [timer.deadline - 9], '55 -> 50: due - 9 admits');
  }

  // Same-period reassignment (quicksave ack 6067 / minimap restore 8000 style).
  // Approved ROP1-B266: the true floor now waits for its pace boundary instead of due - 9.
  {
    const h = createHarness({ fps: 18 });
    const timer = await openGameFrame(h, { period: 55, workMs: 26 });
    h.c.frameLoop.nativeTimer.period = h.c.gameTickMs;
    assert.equal(timer.period, 55);
    await h.poll(timer.deadline - 10);
    assert.deepEqual(h.gameStamps, [1000], 'same period: equality waits');
    await h.poll(timer.deadline - 9);
    assert.deepEqual(h.gameStamps, [1000], 'ROP1-B266: due - 9 waits for the pace boundary');
    await h.poll(timer.deadline);
    assert.deepEqual(h.gameStamps, [1000, timer.deadline], 'ROP1-B266: the pace boundary admits');
  }
});
