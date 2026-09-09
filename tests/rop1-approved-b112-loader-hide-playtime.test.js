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

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { appSource, hostContext, hostFunctions, settle } from './helpers/s07-host.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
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
  const listeners = new Map();
  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'tickTimer', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'onAppHidden', 'onAppVisible', 'processEffects', 'finishNativeRoomTimerPaint',
    'nextTickAnchor', 'frameLoop', 'gameStep',
  ], {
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
    gate: { isCurrent: t => t === c.request },
    nativeMenu: { isOpen: () => false },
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
    document: {
      hidden: false,
      addEventListener(type, fn) { listeners.set(type, fn); },
    },
  });

  const point = appSource.indexOf('let bgmHiddenLive = false;');
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && n.start < point && n.end > point);
  vm.runInContext(appSource.slice(block.start, block.end), c);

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
      c.document.hidden = true;
      listeners.get('visibilitychange')();
      c.onAppHidden();
    },
    show() {
      c.document.hidden = false;
      listeners.get('visibilitychange')();
      c.onAppVisible();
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

test('Approved ROP1-B112 (S01-V01, round 10) marker hygiene and corrected ROP1-B80 boot-loading wording in src/app.js', () => {
  const hideFn = hostFunctions(['pauseTimerForAppHide']);
  const showFn = hostFunctions(['resumeTimerAfterAppShow']);

  assert.match(hideFn, /Approved ROP1-B112 \(S01-V01, round 10\):/);
  assert.match(showFn, /Approved ROP1-B112 \(S01-V01, round 10\):/);
  assert.doesNotMatch(appSource, /ORIGINAL-BUG\s+S01-V01/);
  assert.match(hideFn, /Approved ROP1-B80 \(S21-03\):[^\n]*pending LoadFrame[^\n]*boot-loading screen/);
  assert.doesNotMatch(hideFn, /leave splash, loading and title untouched/);
});
