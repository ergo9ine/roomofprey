import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { OPTION_FPS } from '../src/ui/native-secondary-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

// Native evidence (libroomofprey1.arm32):
// - timerCB 0x56874: 0x5687c bl MC_knlCurrentTime 0x620bc -> 0x56890 strd start;
//   0x56894 MainFrame_Process, 0x56898 MainFrame_Render, 0x568c4 flush,
//   0x568d0 bl MyTimer_setTimerAfterPaint 0x56778.
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion again;
//   0x56798..0x567a8 rawDelay = period - (completion - start); 0x567b0/0x567dc
//   cmp r6,#0x1e / 0x567e4 mov r6,#0x1e clamps delay to >= 30 only when that
//   own delay is < 30; 0x567d0 calls MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: 0x62104 samples armNow, 0x62114/0x6211c add the
//   delay, 0x62128 stores due = armNow + delay.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now,
//   0x69144..0x69224 admits iff now + 10 > due (strict; equality waits).
//
// S18-W01: the non-50 ms due-boundary correction of frameLoop never lowers
// the re-arm delay below the native 30 ms completion floor for a true floor
// (own period - work < 30). S18-R32-04: an own delay >= 30 is not a native
// floor, so the frame keeps the next pace boundary instead.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createHost({ workMs }) {
  let clock = 0;
  const stamps = [];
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
    OPTION_FPS_PERIODS,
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
      stamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
  });
  c.screen = 'game';
  return {
    c, stamps,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

// Start at 1012 (12 ms after the due boundary 1000) and complete the callback
// `workMs` later, exactly the samples the native re-arm uses.
async function runFirstFrame({ fps, period, workMs }) {
  const h = createHost({ workMs });
  if (fps !== null) h.c.setGameFps(fps);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1012);
  assert.deepEqual(h.stamps, [1012]);
  return h;
}

async function assertNoFrameUntil(h, waitAt, admitAt) {
  const before = h.stamps.length;
  await h.poll(waitAt);
  assert.deepEqual(h.stamps.slice(before), [], `poll ${waitAt} must wait`);
  await h.poll(admitAt);
  assert.deepEqual(h.stamps.slice(before), [admitAt], `poll ${admitAt} must admit`);
}

test('S18-W01/S18-R32-04: 18 fps boundary re-arm (own 30) keeps the pace boundary 1055', async () => {
  // period 55, start 1012, completion 1037: the own delay is 55-25 = 30,
  // which is not a native floor (the clamp fires only below 30), so the
  // frame keeps the next pace boundary 1000 + 55 = 1055 and admits there.
  const h = await runFirstFrame({ fps: 18, period: 55, workMs: 25 });
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1055, 'the boundary re-arm keeps the pace boundary 1000 + 55');
  assert.equal(timer.floorDeadline, null, 'no completion-floor reservation for a boundary-only clamp');
  await assertNoFrameUntil(h, 1054, 1055);
});

test('S18-W01/S18-R32-04: 22 fps true floor keeps the native floor; boundary re-arm keeps the pace boundary', async () => {
  // period 45, start 1012, completion 1037: the own delay is 45-25 = 20 < 30,
  // so the completion floor binds: due 1067, timerLoop first fires at 1058.
  {
    const h = await runFirstFrame({ fps: 22, period: 45, workMs: 25 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067);
    assert.equal(timer.floorDeadline, 1067);
    await assertNoFrameUntil(h, 1057, 1058);
  }
  // period 45, start 1012, completion 1027 (15 ms work): the own delay is
  // 45-15 = 30, not a native floor, so the boundary keeps 1000 + 45 = 1045
  // and admits there; the old completion+30 floor was the defect.
  {
    const h = await runFirstFrame({ fps: 22, period: 45, workMs: 15 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1045);
    assert.equal(timer.floorDeadline, null);
    await assertNoFrameUntil(h, 1044, 1045);
  }
});

test('S18-W01: short work keeps the approved due-boundary pace and period 50 keeps its floor', async () => {
  // Control: 2 ms work leaves 53 ms, above the floor, so the approved
  // ROP1-B111/B133 due-boundary re-arm still targets 1000 + 55 = 1055 and
  // non-floor gameplay admits at the deadline.
  {
    const h = await runFirstFrame({ fps: 18, period: 55, workMs: 2 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1055);
    assert.equal(timer.floorDeadline, null);
    const before = h.stamps.length;
    await h.poll(1054);
    assert.deepEqual(h.stamps.slice(before), []);
    await h.poll(1055);
    assert.deepEqual(h.stamps.slice(before), [1055]);
  }
  // Control: the 20 fps (50 ms) path is unchanged: completion 1037 + 30 =
  // 1067 with the strict now + 10 > due admission at 1058.
  {
    const h = await runFirstFrame({ fps: null, period: 50, workMs: 25 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067);
    assert.equal(timer.floorDeadline, 1067);
    await assertNoFrameUntil(h, 1057, 1058);
  }
});
