// Approved ROP1-B121 (S21-V02, round 10): hiding the app during the active
// phase (popup -1) of a Pack-1 minigame pauses an armed gas timer and resumes
// it on Show so hidden wall-clock time is not charged.
//
// Native ground truth (libroomofprey1.arm32):
// - MiniGame_LoadMiniGame (0x538d4) calls GameFrame_TimerPause(1) (0x538e0)
//   and LoadFrame_OnMsgOpen(8) (0x53900 -> 0x4d548).
// - MiniGame_SetPop (0x53860) calls GameFrame_TimerPause(1) at 0x53894 for
//   popup != -1 ({0, 2, 3}); popup == -1 (0x538b4) writes 0xff to [mini+0xc]
//   without unpausing.
// - MiniGame_Render (0x54d88, tail 0x5505c..0x55098) checks [mini+0xc] == 0xff
//   (-1) and GameFrame_getTimerPause() (0x3d0bc) != 0, calls
//   GameFrame_TimerPause(0) (0x55094 -> 0x3d0cc), and tail-calls
//   GameFrame_drawTimer(1) (0x55038 -> 0x3d240).
// - MiniGame_HideNotify (0x53b50) calls only SM_StopSound (0x53b58 -> 0x5c648)
//   and clears IDs 4..6 lock direction (0x53b6c..0x53b88), omitting
//   GameFrame_TimerPause(1); MiniGame_ShowNotify (0x53b08) calls SM_PlayBg(1)
//   for IDs 1/3/4/5/6 (0x53b1c..0x53b44) and returns early for IDs 0/2
//   (0x53b3c), omitting GameFrame_TimerPause(0).
// - GameFrame_TimerPause (0x3d0cc) banks elapsed [G+0x18] on pause; while
//   unpaused, GameFrame_drawTimer (0x3d240) computes bank + (now - anchor), so
//   the APK charges wall-clock time spent hidden during popup -1 and can expire
//   the timer on the first resumed drawTimer(1). GameFrame_ReleaseRes (0x3d224)
//   disarms only on return to title (LoadFrame_Process 0x4d758..0x4d760), so
//   the armed timer spans maps 17..21 (ID0 wall, ID1 dryer, ID2 puzzle).
// - Approved ROP1-B121 extends ROP1-B108 to active-phase minigames using
//   GameFrame_HideNotify (0x3d768: SM_StopSound 0x3d76c -> PlaytimePause(1)
//   0x3d774 -> TimerPause(1) 0x3d780) and GameFrame_ShowNotify (0x3d748:
//   SM_PlayBg(1) 0x3d750 -> PlaytimePause(0) 0x3d758 -> TimerPause(0) 0x3d764)
//   while keeping popup phases, LoadFrame MainFrame_Null (S21-01), EventMgr
//   (ROP1-B108), and packs 2..6 unchanged.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { appSource, hostContext, hostFunctions, settle } from './helpers/s07-host.js';
import { miniHost } from './helpers/s21-mini-host.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../src/ui/gesture-gate.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

const HOST_FNS = [
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioGuard', 'createAudioOwner', 'ensureTrack',
  'queueNativeBgmPrepare', 'nativeFrameLoadOwner', 'pack1MinigameTrackKey',
  'hostKeyDeliveryAllowed', 'pack1InputLive', 'bindPackHostInput',
  'isEditableKeyTarget', 'keyActionFor',
  'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'onAppHidden', 'onAppVisible', 'frameLoop', 'processEffects',
  'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint',
  'handleMiniTimerPaint', 'checkMiniRoomExpiry',
];

function extractLifecycleBlock(occurrence) {
  const marker = "document.addEventListener('visibilitychange'";
  let searchFrom = 0;
  let at = -1;
  for (let n = 0; n < occurrence; n += 1) {
    at = appSource.indexOf(marker, searchFrom);
    assert.ok(at > 0, `lifecycle marker #${n + 1} present in src/app.js`);
    searchFrom = at + marker.length;
  }
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, `lifecycle guard #${occurrence} present`);
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error(`lifecycle block #${occurrence} unbalanced`);
}

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.key = init.key ?? '';
    this.code = init.code ?? this.key;
    this.repeat = init.repeat ?? false;
    this.location = init.location ?? 0;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
    this.shiftKey = init.shiftKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
}

function pumpVmToIdleOrBoundary(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'minigame' || session.wait === 'loader') break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') {
      session.beginSelectConfirm(0);
      session.finishSelectResume();
    } else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function makeShippedGasArmedSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17);
  pumpVmToIdleOrBoundary(session);
  session.drainEffects();
  // Shipped map 17 progression: inspect 5, 5, 2, 2 sets switch 73; talking to
  // character 25 on event 12 executes chunk 27 (grants hammer 29 + op22(5) 5m gas).
  for (const ev of [5, 5, 2, 2]) {
    session.inspect(ev);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
  }
  session.selectUseChar(25, 1);
  session.inspect(12);
  pumpVmToIdleOrBoundary(session);
  const talkEffects = session.drainEffects();
  return { session, talkEffects };
}

async function createShippedMiniHarness(t, id, session, { packId = 1, initialMinutes = 5 } = {}) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  });

  const h = await miniHost(t, id);
  const { c } = h;
  const doc = globalThis.document;
  doc.defaultView = { KeyboardEvent: SyntheticKeyEvent, Event };

  let clock = 1000;
  const orderLog = [];
  const clockSamples = [];
  const pendingPlays = [];
  const exits = [];
  const strip = { width: 107, height: 11 };

  const hostCanvas = doc.createElement('canvas');
  hostCanvas.width = 240;
  hostCanvas.height = 400;

  const baseAssets = c.minigameAssets();
  const fullAssets = {
    ...baseAssets,
    timerStripReady: true,
    timerStrip: () => strip,
    paintTimerReadout: () => {},
  };

  const gesture = createGestureGate();
  const frame = packId === 1
    ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt })
    : undefined;

  Object.assign(c, {
    GAME_PACK: { id: packId, audio: null },
    manifest,
    bgmAudio,
    isPhoneKeyEvent,
    installHostGestureBoundary,
    observeHostLayout,
    minigameAssets: () => fullAssets,
    minigameTimerStrip: () => strip,
    canvas: hostCanvas,
    renderer: {
      ctx: hostCanvas.getContext('2d'),
      invalidate() {},
      present() {},
    },
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    paused: false,
    halt: null,
    appHidden: false,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    pack1HostBoundary: null,
    rankingOverlay: null,
    terminalCredits: null,
    titleMenu: null,
    secondary: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:3',
    shouldSkipVisibleBlurForFocusLoss: () => false,
    menuPaintIdentity: { seq: 0 },
    eventLogicalPoint: e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveState: null,
    processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap?.wait === null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    lastTick: 1000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    timerExpired: false,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: {
      now: () => {
        clockSamples.push(['Date.now', clock]);
        orderLog.push(['clock', clock]);
        return clock;
      },
    },
    performance: {
      now: () => {
        clockSamples.push(['perf.now', clock]);
        orderLog.push(['playtimeClock', clock]);
        return clock;
      },
    },
    gameTouchClock: () => {
      clockSamples.push(['touchClock', clock]);
      orderLog.push(['schedClock', clock]);
      return clock;
    },
    requestAnimationFrame() {},
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    trackKeyFor: () => null,
    syncChrome() {},
    reportError: err => { throw err; },
    onMiniExit: (result) => {
      exits.push({ ...result, at: clock });
      c.mg?.view?.destroy();
      c.mg = null;
      session.resolveMinigame({ id: result.id, outcome: result.outcome });
    },
    INSPECT: false,
    window: globalThis.window,
  });

  vm.runInContext(hostFunctions(HOST_FNS), c);

  const rawAudioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      return {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          orderLog.push(['audioPlay', clock]);
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() {
          this.paused = true;
        },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const origPauseBgm = rawAudioOwner.pauseBgm.bind(rawAudioOwner);
  rawAudioOwner.pauseBgm = (...args) => {
    orderLog.push(['audioPause', clock]);
    return origPauseBgm(...args);
  };
  c.audioOwner = rawAudioOwner;

  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  if (packId === 1) {
    installBusyFrameInput({
      owner: doc,
      frame,
      isGuestKey: () => true,
      pointerTarget: () => c.mg?.view?.currentCanvas?.() ?? h.container,
      gesture,
    });
    c.pack1HostBoundary = c.bindPackHostInput(
      gesture,
      () => c.pack1InputLive(),
      e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
      entry => c.mg?.controller?.deliverTouchUp(entry.id),
    );
  }

  // Install both production visibilitychange listeners from src/app.js (R17 + J2).
  vm.runInContext(extractLifecycleBlock(1), c);
  vm.runInContext(extractLifecycleBlock(2), c);

  if (initialMinutes > 0) {
    c.startTimer(initialMinutes, c.request);
  }
  // MiniGame_LoadMiniGame (0x538e0) pauses gas on entry before LoadFrame(8).
  c.pauseTimer({ preserveKeys: true });

  const loading = c.mountMinigame(id);
  await h.release();
  await loading;
  await settle();
  if (c.mg?.timerPaintOwner) c.mg.timerPaintOwner.presented = true;

  return {
    c,
    doc,
    frame,
    orderLog,
    clockSamples,
    pendingPlays,
    exits,
    get miniSession() { return c.mg?.session; },
    get controller() { return c.mg?.controller; },
    setNow(ms) { clock = ms; },
    pump(ms) {
      clock = ms;
      c.frameLoop(ms);
    },
    visibility(hidden) {
      doc.hidden = hidden;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    keyDown(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keydown', { key, code }));
    },
    keyUp(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keyup', { key, code }));
    },
  };
}

test('Approved ROP1-B121 (S21-V02): shipped Map 17 Wall minigame (ID 0) pauses armed gas across Hide/Show, preserves audio-playtime-gas order, and does not expire on resumed drawTimer(1)', async t => {
  const { session } = makeShippedGasArmedSession();
  assert.deepEqual(session.snapshot().inventory, [29], 'hammer item 29 granted on Map 17');
  assert.equal(session.game.timer.running, true, 'gas timer armed in VM');

  // Enter shipped Wall minigame (f7 @ op19(0)) using hammer 29 on object 2.
  session.setCursorPos(10, 150);
  session.selectUseSlot(0);
  session.setCursorType(1);
  assert.equal(session.inspect(2), true);
  pumpVmToIdleOrBoundary(session);
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 8);
  assert.equal(session.pendingLoader?.miniId, 0);

  // Advance LoadFrame_Process (0x4d6d4, loader 8) to hand off to MiniGame ID 0.
  session.tick();
  session.drainEffects();
  assert.equal(session.wait, 'minigame');
  assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 0 });

  const h = await createShippedMiniHarness(t, 0, session, { initialMinutes: 5 });
  assert.equal(h.miniSession.snapshot().popup, 0, 'starts in instruction popup 0');
  assert.equal(h.c.mg.miniPaused, true);
  assert.equal(h.c.timerRun.running, false, 'paused during popup 0 (MiniGame_SetPop 0x53894)');

  // Dismiss instruction popup (0 -> -1); MiniGame_Render tail (0x55094) unpauses gas.
  h.keyDown('Enter');
  h.pump(1060);
  h.keyUp('Enter');
  assert.equal(h.miniSession.snapshot().popup, -1, 'active phase popup -1');
  assert.equal(h.c.mg.miniPaused, false, 'MiniGame_Render tail cleared miniPaused');
  assert.equal(h.c.timerRun.running, true, 'MiniGame_Render 0x55094 resumed gas timer');
  assert.equal(h.c.timerRun.endsAt, 301060);

  // Spend 1000 ms in visible active play, then background the app at t=2060.
  h.orderLog.length = 0;
  h.setNow(2060);
  h.visibility(true);

  assert.equal(h.controller.active, false);
  assert.equal(h.c.mg.miniPaused, false, 'app hide does not mark active minigame as popup-paused');
  assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B121: active minigame Hide pauses armed gas');
  assert.equal(h.c.timerRemainingMs(), 299000, 'only the 1000 ms visible play was banked');
  assert.equal(h.c.retainedNativePlaytimePaused, true);

  // GameFrame_HideNotify (0x3d768) order: audio pause (0x3d76c) -> PlaytimePause(1) (0x3d774) -> TimerPause(1) (0x3d780).
  const audioPauseIdx = h.orderLog.findIndex(e => e[0] === 'audioPause');
  const playtimePauseIdx = h.orderLog.findIndex(e => e[0] === 'playtimeClock');
  const gasPauseIdx = h.orderLog.findIndex(e => e[0] === 'schedClock');
  assert.ok(audioPauseIdx >= 0 && playtimePauseIdx > audioPauseIdx && gasPauseIdx > playtimePauseIdx,
    `Hide strictly orders audioPause -> playtime -> gas (${JSON.stringify(h.orderLog)})`);

  // Stay hidden for 310,000 ms (> 5-minute gas limit). Zero hidden ms may be charged.
  h.setNow(312060);
  assert.equal(h.c.timerRemainingMs(), 299000, '0 ms consumed while app is hidden during active minigame');

  // Foreground the app at t=312060 and run onDrawFrame Show retry.
  h.orderLog.length = 0;
  h.clockSamples.length = 0;
  h.visibility(false);
  h.frame.retry();

  assert.equal(h.controller.active, true, 'ID 0 activates on Show');
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'PlaytimePause(0) ran on Show');
  assert.equal(h.c.timerRun.running, true, 'Approved ROP1-B121: Show immediately resumes active minigame gas');
  assert.equal(h.c.timerRun.endsAt, 312060 + 299000, 'gas deadline re-anchored at Show with 299,000 ms left');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 312090, 'MyTimer_setTimer 0x4e264 schedules now + 30');
  // Approved ROP1-B122 (S18-02, round 11): the gas TimerPause/Resume samples
  // the monotonic host clock, so Show takes PlaytimePause(0) perf.now, gas
  // TimerPause(0) touchClock and MyTimer_setTimer touchClock samples.
  assert.deepEqual(h.clockSamples, [
    ['perf.now', 312060],
    ['touchClock', 312060],
    ['touchClock', 312060],
  ], 'Show takes exactly 3 clock samples in PlaytimePause(0) -> TimerPause(0) -> MyTimer_setTimer order');

  // Run the resumed +30ms MiniGame_Render -> GameFrame_drawTimer(1) (0x3d240).
  h.pump(312060);
  h.pump(312091);
  assert.deepEqual(h.exits, [], 'resumed MiniGame_Render drawTimer(1) does NOT expire the gas timer');
  assert.equal(session.wait, 'minigame');
  assert.equal(getSwitchEvent(session.game, 110), 0);
  assert.equal(h.c.timerRemainingMs(), 298969);

  // Non-vacuous check: advancing visible active time past endsAt DOES expire on MiniGame_Render drawTimer(1).
  h.pump(312060 + 299000 + 10);
  assert.equal(h.exits.length, 1, 'visible active expiration still fires timeout through handleMiniTimerPaint');
  assert.equal(h.exits[0].outcome, 'timeout');
  assert.equal(getSwitchEvent(session.game, 110), 1, 'shipped timeout sets gas-expiry switch 110 and enters chunk 11');
});

test('Approved ROP1-B121 (S21-V02): shipped Dryer (ID 1, async BGM3 Show prepare) and shipped Map 20 Puzzle (ID 2) preserve armed gas across Hide/Show', async t => {
  // 1) ID 1 Dryer (Map 19): MiniGame_ShowNotify 0x53b1c..0x53b44 -> SM_PlayBg(1) holds finishShow on BGM3 prepare.
  {
    const { session } = makeShippedGasArmedSession();
    session.loadMap(19);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
    session.wait = 'minigame';
    session.pendingRequest = { type: 'minigame', id: 1 };

    const h = await createShippedMiniHarness(t, 1, session, { initialMinutes: 5 });
    // MiniGame_LoadRes 0x56438 starts clip 3 (bgm:3) on ID 1 mount.
    if (h.pendingPlays.length > 0) {
      h.pendingPlays.shift().resolve();
      await settle();
    } else {
      h.c.ensureTrack('bgm:3', h.c.request, {});
      h.pendingPlays.shift().resolve();
      await settle();
    }
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'Dryer BGM3 playing before Hide');

    // Dismiss popup 0 -> -1 and run first active MiniGame_Render (0x55094).
    h.keyDown('Enter');
    h.pump(1060);
    h.keyUp('Enter');
    assert.equal(h.miniSession.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    h.setNow(2060);
    h.visibility(true);
    assert.equal(h.c.timerRun.running, false, 'Dryer Hide pauses armed gas');
    assert.equal(h.c.timerRemainingMs(), 299000);

    // 320,000 ms hidden, then Show starts BGM3 resume prepare (held 240 ms until 322300).
    h.setNow(322060);
    h.visibility(false);
    h.pump(322060);
    assert.equal(h.pendingPlays.length, 1, 'Dryer ShowNotify waits on BGM3 play()');
    assert.equal(h.c.timerRun.running, false, 'gas stays paused while Show BGM3 prepare holds finishShow');
    assert.equal(h.c.timerRemainingMs(), 299000);

    h.setNow(322300);
    h.pendingPlays.shift().resolve();
    await settle();

    assert.equal(h.c.timerRun.running, true, 'Dryer gas resumes once Show BGM3 prepare settles');
    assert.equal(h.c.timerRun.endsAt, 322300 + 299000);
    h.pump(322331);
    assert.deepEqual(h.exits, [], 'Dryer resumed Render does not expire gas');
  }

  // 2) ID 2 Puzzle (Map 20): entered via shipped Map 20 inspect(6) -> f18 op19(2) with persistent Map 17 gas timer.
  {
    const { session } = makeShippedGasArmedSession();
    session.loadMap(20);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
    assert.equal(session.game.timer.running, true, 'armed gas persists into Map 20 (GameFrame_ReleaseRes 0x3d224 only on title)');

    session.setCursorPos(120, 40);
    session.clearUseData();
    session.setCursorType(0);
    assert.equal(session.inspect(6), true, 'Map 20 object 6 triggers f18 op19(2)');
    pumpVmToIdleOrBoundary(session);
    assert.equal(session.wait, 'loader');
    assert.equal(session.pendingLoader?.kind, 8);
    assert.equal(session.pendingLoader?.miniId, 2);

    session.tick();
    session.drainEffects();
    assert.equal(session.wait, 'minigame');
    assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 2 });

    const h = await createShippedMiniHarness(t, 2, session, { initialMinutes: 5 });
    h.keyDown('Enter');
    h.pump(1060);
    h.keyUp('Enter');
    assert.equal(h.miniSession.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    h.setNow(2060);
    h.visibility(true);
    assert.equal(h.c.timerRun.running, false, 'Puzzle Hide pauses armed gas');
    assert.equal(h.c.timerRemainingMs(), 299000);

    h.setNow(315060);
    h.visibility(false);
    h.pump(315060);
    assert.equal(h.c.timerRun.running, true, 'Puzzle Show synchronously resumes armed gas');
    assert.equal(h.c.timerRun.endsAt, 315060 + 299000);

    h.pump(315091);
    assert.deepEqual(h.exits, [], 'Puzzle resumed Render does not expire gas');
    assert.equal(h.c.timerRemainingMs(), 298969);
  }
});

test('Approved ROP1-B121 (S21-V02): direct pauseTimerForAppHide/resumeTimerAfterAppShow with Pack-1 minigame controller preserves active gas, keeps popup phases paused, and leaves LoadFrame S21-01 and Packs 2..6 unchanged', () => {
  // 1) Direct Pack-1 ID0 controller (gas-mini-port shape: controller as mg or { id, controller }).
  for (const wrapController of [false, true]) {
    let now = 1000;
    const miniSession = new MiniGameSession({ id: 0 });
    miniSession.dispatch({ type: 'confirm' }); // popup 0 -> -1
    assert.equal(miniSession.snapshot().popup, -1);
    const ctl = createMiniGameController(miniSession, {
      nativeKeyRender: true,
      autoStart: false,
      now: () => now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      const c = hostContext([
        'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
        'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
      ], {
        GAME_PACK: { id: 1 },
        screen: 'game',
        request: 1,
        paused: false,
        halt: null,
        secondary: null,
        mg: wrapController ? { id: 0, controller: ctl, session: miniSession } : ctl,
        session: { gamePack: { id: 1 }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
        pendingAppTimerResume: null,
        pendingRoomTimerResume: null,
        pendingCheckpointPlaytimeResume: null,
        pendingNativeMenuOpen: null,
        pendingNativeQuickSave: null,
        retainedNativePlaytimePaused: false,
        retainedNativePlaytimeAnchor: 1000,
        lastPlaytimeTick: 1000,
        playtimeMs: 0,
        lastTick: 1000,
        gameTickMs: 55,
        timerExpired: false,
        timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
        Date: { now: () => now },
        performance: { now: () => now },
        gameTouchClock: () => now,
        frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
        nativeMenu: { isOpen: () => false },
        minimapController: { isOpen: () => false },
        quickSaveOwnsInput: () => false,
        isRoomIdle: () => false,
      });

      c.startTimer(5, 1); // 300,000 ms anchored at t=1000
      now = 2000;
      c.pauseTimerForAppHide();
      assert.equal(c.timerRun.running, false, `wrap=${wrapController}: Hide pauses active minigame gas`);
      assert.equal(c.timerRemainingMs(), 299000);

      now = 7000;
      c.resumeTimerAfterAppShow();
      assert.equal(c.timerRun.running, true, `wrap=${wrapController}: Show resumes active minigame gas`);
      assert.equal(c.timerRemainingMs(), 299000, `wrap=${wrapController}: 5000 ms hidden not charged`);
      assert.equal(c.timerRun.endsAt, 306000);
    } finally {
      ctl.destroy();
    }
  }

  // 2) Minigame popup phases (popup 0 instructions, 2 success, 3 failure): gas paused by MiniGame_SetPop (0x53894) stays paused across Hide/Show.
  for (const popup of [0, 2, 3]) {
    let now = 1000;
    const fakeMiniSession = { popup, snapshot: () => ({ id: 0, popup }) };
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: 1 },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: {
        id: 0,
        miniPaused: true,
        session: fakeMiniSession,
        controller: { nativeAppTimer: true, destroyed: false, finished: false, ready: true, session: fakeMiniSession },
      },
      session: { gamePack: { id: 1 }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      retainedNativePlaytimePaused: false,
      retainedNativePlaytimeAnchor: 1000,
      lastPlaytimeTick: 1000,
      playtimeMs: 0,
      lastTick: 1000,
      gameTickMs: 55,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      performance: { now: () => now },
      gameTouchClock: () => now,
      frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
      isRoomIdle: () => false,
    });

    c.startTimer(5, 1);
    now = 2000;
    c.pauseTimer(); // MiniGame_SetPop (0x53894)
    const pausedTimer = c.timerRun;
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.pendingAppTimerResume.pausedGas, false, `popup ${popup}: Hide does not claim gas ownership`);
    now = 15000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun, pausedTimer, `popup ${popup}: paused timer identity untouched`);
    assert.equal(c.timerRun.running, false, `popup ${popup}: stays paused after Show`);
    assert.equal(c.timerRemainingMs(), 299000);
  }

  // 3) LoadFrame MainFrame_Null (round-9 S21-01: kind 8 minigame loader & kind 7 exit loader) keeps a running timer running.
  for (const kind of [7, 8]) {
    let now = 1000;
    const loader = { kind, reason: kind === 8 ? 'event-minigame' : 'minigame-return', originMapId: 17, miniId: 0 };
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: 1 },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: null,
      session: {
        gamePack: { id: 1 },
        wait: 'loader',
        pendingLoader: loader,
        snapshot: () => ({ wait: 'loader', pendingLoader: loader, mapId: 17 }),
      },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      retainedNativePlaytimePaused: false,
      retainedNativePlaytimeAnchor: 1000,
      lastPlaytimeTick: 1000,
      playtimeMs: 0,
      lastTick: 1000,
      gameTickMs: 55,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      performance: { now: () => now },
      gameTouchClock: () => now,
      frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
      isRoomIdle: () => false,
    });

    c.startTimer(5, 1);
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, true, `LoadFrame kind ${kind}: Null Hide keeps running gas running`);
    now = 8000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 301000, `LoadFrame kind ${kind}: anchor unchanged`);
  }

  // 4) Packs 2..6 keep their existing pauseTimer()/resumeTimer() behaviour unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    let now = 1000;
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: packId },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: { id: 0, miniPaused: false },
      session: { gamePack: { id: packId }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
    });

    c.startTimer(5, 1);
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, false, `pack ${packId}: pauseTimer() runs`);
    now = 9000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `pack ${packId}: resumeTimer() runs`);
    assert.equal(c.timerRun.endsAt, 9000 + 298000);
  }
});
