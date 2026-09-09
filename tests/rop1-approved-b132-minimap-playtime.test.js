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

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { appSource, hostContext, settle } from './helpers/s07-host.js';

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

function createProductionMinimapHost({ packId = 1, startMs = 1000, mapId = 7 } = {}) {
  let now = startMs;
  const listeners = new Map();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.gamePack = { ...session.gamePack, id: packId };
  session.loadMap(mapId);
  drainToRoom(session);

  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'tickTimer', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'onAppHidden', 'onAppVisible', 'processEffects', 'finishNativeRoomTimerPaint',
    'nextTickAnchor', 'frameLoop', 'gameStep', 'createMinimapController',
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
    document: {
      hidden: false,
      addEventListener(type, fn) { listeners.set(type, fn); },
    },
  });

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
