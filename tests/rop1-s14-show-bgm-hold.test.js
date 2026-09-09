// S14-V01: Show is one synchronous guest callback. MainFrame_ShowNotify
// 0x4e25c..0x4e260 invokes the installed frame's ShowNotify and only after it
// returns runs MyTimer_setTimer 0x4e264 (MC_knlSetTimer 0x62104 -> now + 30,
// period 50) and ResumeSound 0x4e280. While a minigame is mounted,
// MiniGame_ShowNotify 0x53b08 (0x53b1c..0x53b44) selects IDs 1/3/4/5/6, sets
// r0=1 at 0x53b40 and tail-calls SM_PlayBg 0x5c76c -> PlayBgmSound 0x5c6c4
// (0x5c714 -> MC_mdaPlay 0x62b5c, music branch 0x62b9c -> clipPlayMusic
// 0x65ef4) -> AudioBridge.playMusic (classes.dex 0x3bbd4). Because Hide ran
// AudioBridge.stopMusic (classes.dex 0x3bf1c -> releaseMusicPlayer), Show
// enters playMusic's new-player branch: prepare at 0x3bc84 and start at
// 0x3bc8a inside the JNI call. GameSurface.onDrawFrame (classes.dex 0x3cf40)
// calls resumeGuestOnGlThreadIfNeeded (0x3cfac -> 0x3d254 -> NativeBridge.resume
// 0x3d29a) before NativeBridge.frame (0x3cfb2), so queued GL key/touch
// runnables cannot execute or render during that preparation. A key DOWN and
// key UP both received while the clip prepares wait in FIFO order until after
// Show completes and clear each other via MiniGame_KeyReleased 0x53f20
// (0x53f5c) before the next +30ms MiniGame_Render.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { appSource, hostFunctions, settle } from './helpers/s07-host.js';
import { miniHost } from './helpers/s21-mini-host.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../src/ui/gesture-gate.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

const HOST_FNS = [
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioGuard', 'createAudioOwner', 'ensureTrack',
  'queueNativeBgmPrepare', 'nativeFrameLoadOwner', 'pack1MinigameTrackKey',
  'hostKeyDeliveryAllowed', 'pack1InputLive', 'bindPackHostInput',
  'isEditableKeyTarget', 'keyActionFor',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'onAppHidden', 'onAppVisible', 'frameLoop',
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

async function createMiniResumeHarness(t, id, { packId = 1, gasArmed = false } = {}) {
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
  const pendingPlays = [];
  const players = [];
  const expiryChecks = [];
  const errors = [];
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
    screen: 'game',
    request: 1,
    session: {
      gamePack: { id: packId },
      wait: 'minigame',
      nativeRandom: null,
      snapshot: () => ({ wait: 'minigame', mapId: 22 }),
    },
    lastSnap: { wait: 'minigame', mapId: 22 },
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
    desiredTrackKey: () => 'bgm:2',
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
    timerRun: gasArmed
      ? { running: true, minutes: 5, endsAt: 301000, remainingMs: 300000, bankedElapsedMs: 0 }
      : { running: false, minutes: 0, endsAt: 0, remainingMs: 0, bankedElapsedMs: 0 },
    Date: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    notify() {},
    reportError: err => errors.push(err),
    checkMiniRoomExpiry: () => expiryChecks.push(clock),
    INSPECT: false,
    window: globalThis.window,
  });

  vm.runInContext(hostFunctions(HOST_FNS), c);
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
      players.push(player);
      return player;
    },
  });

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

  // Install BOTH production visibilitychange listeners from src/app.js (R17 + J2).
  vm.runInContext(extractLifecycleBlock(1), c);
  vm.runInContext(extractLifecycleBlock(2), c);

  const loading = c.mountMinigame(id);
  await h.release();
  await loading;
  await settle();

  return {
    c,
    doc,
    frame,
    players,
    pendingPlays,
    expiryChecks,
    errors,
    get session() { return c.mg?.session; },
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

async function enterActiveMiniWithLiveBgm(h, trackKey = 'bgm:2') {
  if (trackKey) {
    h.c.ensureTrack(trackKey, h.c.request, {});
    assert.equal(h.pendingPlays.length, 1, 'initial BGM play started');
    h.pendingPlays.shift().resolve();
    await settle();
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'BGM live before hiding');
  }
  // Dismiss instruction popup (popup 0 -> -1) via real document key + frameLoop.
  h.keyDown('Enter');
  h.pump(1060);
  h.keyUp('Enter');
  assert.equal(h.session.snapshot().popup, -1, 'minigame interaction active');
}

test('S14-V01: Lock4 visibility Show holds activation, frames and queued ArrowUp DOWN+UP until BGM2 prepare settles', async t => {
  const h = await createMiniResumeHarness(t, 4);
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
  h.players[0].currentTime = 6.25;

  // Leave app at t=1500: both R17 and J2 hide callbacks run.
  const preHideDeadline = h.c.frameLoop.nativeTimer.deadline;
  h.setNow(1500);
  h.visibility(true);
  assert.equal(h.controller.active, false, 'HideNotify deactivates Lock4 controller');
  assert.equal(h.c.appHidden, true, 'host marks appHidden');
  assert.equal(h.frame.guestPaused, true, 'GL guest paused');

  // Return to app at t=2000; first rAF retries Show delivery.
  h.setNow(2000);
  h.visibility(false);
  assert.equal(h.frame.guestPaused, true, 'Show waits for onDrawFrame retry');
  h.pump(2000);

  // Approved ROP1-B95 (S16-02): Hide hold-paused the live BGM2 element at its
  // position, and MiniGame_ShowNotify 0x53b08 -> SM_PlayBg(1) resumes that same
  // element whose play() settlement still holds the Show barrier for 220ms.
  assert.equal(h.players.length, 1, 'Approved ROP1-B95 (S16-02) resumes the held BGM2 player in place');
  assert.equal(h.players[0].currentTime, 6.25, 'Approved ROP1-B95 (S16-02) preserves BGM2 position across Hide/Show');
  assert.equal(h.pendingPlays.length, 1, 'resumed BGM2 play is pending');
  assert.equal(h.controller.active, false, 'Lock4 stays inactive while BGM2 prepares');
  assert.equal(h.frame.busy, true, 'Show callback holds the busy-frame barrier');
  assert.equal(h.c.appHidden, true, 'remaining Show step stays held until prepare settles');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, preHideDeadline, 'MyTimer_setTimer 0x4e264 has not run yet');

  // During the 220ms pending BGM2 prepare, a real ArrowUp tap (DOWN at 2020,
  // rAF at 2050, UP at 2080, later rAFs at 2120 and 2200) arrives.
  const routedKeys = [];
  const origDown = h.controller.routeKeyEvent.bind(h.controller);
  const origUp = h.controller.routeKeyUp.bind(h.controller);
  h.controller.routeKeyEvent = event => {
    const res = origDown(event);
    routedKeys.push(['down', event.key, res.handled]);
    return res;
  };
  h.controller.routeKeyUp = (event, opts) => {
    const res = origUp(event, opts);
    routedKeys.push(['up', event.key, res]);
    return res;
  };

  h.setNow(2020);
  h.keyDown('ArrowUp');
  h.pump(2050);
  h.setNow(2080);
  h.keyUp('ArrowUp');
  h.pump(2120);
  h.pump(2200);

  assert.deepEqual(routedKeys, [],
    'queued GL key events do not reach the controller while Show prepares BGM2');
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0],
    'no scheduled frame consumes ArrowUp while BGM2 prepare is still pending');
  assert.equal(h.controller.active, false);
  assert.equal(h.frame.busy, true);

  // At t=2220 Audio.play() settles: Show finishes, MyTimer_setTimer arms 2220+30=2250,
  // both Show listeners complete, and queued DOWN+UP drain in FIFO order.
  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();

  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.controller.active, true, 'Lock4 activates once BGM2 starts');
  assert.equal(h.c.appHidden, false, 'both Show listeners completed before input drain');
  assert.equal(h.frame.busy, false, 'Show callback barrier released');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2250,
    'MyTimer_setTimer 0x4e264 samples now+30 after ShowNotify returns');
  assert.deepEqual(routedKeys, [
    ['down', 'ArrowUp', true],
    ['up', 'ArrowUp', true],
  ], 'queued ArrowUp DOWN and UP deliver in FIFO order after Show completes');
  // Approved ROP1-B45 (S14-05): an unconsumed tap whose UP arrived before
  // Render stays latched for one scheduled Render instead of being dropped.
  assert.deepEqual(h.controller._pendingNativeKey, { key: 'ArrowUp', code: 'ArrowUp' },
    'Approved ROP1-B45 (S14-05) retains the unconsumed queued ArrowUp tap for one Render');
  assert.equal(h.controller._pendingNativeKeyReleased, true);
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0],
    'post-Show FIFO drain does not mutate Lock4 before the +30ms Render');

  // timerLoop 0x6913c waits at equality (2240 + 10 <= 2250), then renders at 2241.
  h.pump(2240);
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
  h.pump(2241);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0],
    'Lock4 consumes the ROP1-B45-retained ArrowUp tap once on the resumed MiniGame_Render');
  assert.equal(h.controller._pendingNativeKey, null);
  h.pump(2300);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0],
    'released ArrowUp tap does not repeat on a later Render');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: Slate visibility Show blocks mid-prepare moves on DOWN+UP and delivers a held key after both Show listeners finish', async t => {
  const h = await createMiniResumeHarness(t, 3);
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');
  const initialPositions = structuredClone(h.session.snapshot().positions);

  // 1) DOWN + rAF + UP during Slate's 220ms BGM2 prepare leaves positions unmoved
  // throughout preparation, then acts once on the post-Show +30ms Render (ROP1-B45).
  h.setNow(1500);
  h.visibility(true);
  h.setNow(2000);
  h.visibility(false);
  h.pump(2000);
  assert.equal(h.controller.active, false);
  assert.equal(h.frame.busy, true);

  h.setNow(2020);
  h.keyDown('ArrowLeft');
  h.pump(2050);
  h.setNow(2080);
  h.keyUp('ArrowLeft');
  h.pump(2150);
  assert.deepEqual(h.session.snapshot().positions, initialPositions,
    'Slate does not render or move during BGM2 preparation');

  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();
  assert.deepEqual(h.session.snapshot().positions, initialPositions,
    'post-Show FIFO drain does not move Slate before the +30ms Render');
  h.pump(2240);
  assert.deepEqual(h.session.snapshot().positions, initialPositions);
  h.pump(2250);
  // Approved ROP1-B45 (S14-05): the unconsumed queued ArrowLeft tap acts once on Render.
  const afterTapPositions = structuredClone(h.session.snapshot().positions);
  assert.equal(afterTapPositions[0].x, initialPositions[0].x - 1,
    'resumed Slate Render consumes the ROP1-B45-retained ArrowLeft tap once');
  h.pump(2310);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'released ArrowLeft tap does not repeat on later Renders');

  // 2) A key pressed during BGM2 prepare and STILL HELD across resume is not
  // swallowed by appHidden: it drains after both Show listeners finish and
  // moves Slate on the first +30ms resumed Render.
  h.setNow(3000);
  h.visibility(true);
  h.setNow(3500);
  h.visibility(false);
  h.pump(3500);
  assert.equal(h.frame.busy, true);

  h.setNow(3530);
  h.keyDown('ArrowLeft');
  h.pump(3600);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'held ArrowLeft still waits while BGM2 prepares');

  h.setNow(3720);
  h.pendingPlays.shift().resolve();
  await settle();
  assert.equal(h.c.appHidden, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3750);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'delivery latches MiniGame_KeyPressed without running an immediate Render');

  // Before the +30ms reservation (3740 + 10 <= 3750), no Render runs.
  h.pump(3740);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions);

  // At 3741 (3741 + 10 > 3750), the resumed MiniGame_Render consumes the held key.
  h.pump(3741);
  assert.notDeepEqual(h.session.snapshot().positions, afterTapPositions,
    'first resumed MiniGame_Render consumes the held ArrowLeft');
  h.keyUp('ArrowLeft');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: armed gas clock stays paused across Hide/Show prepare and stale session replacement ignores late prepare', async t => {
  const h = await createMiniResumeHarness(t, 4, { gasArmed: true });
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');

  // Approved ROP1-B84 (S21-27): minigame Hide pauses the armed gas clock, and
  // Show keeps it paused while BGM2 prepare holds finishShow().
  h.setNow(1500);
  h.visibility(true);
  assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B84 pauses armed gas clock across minigame Hide');
  const pausedRemainingMs = h.c.timerRun.remainingMs;
  assert.equal(pausedRemainingMs, 299560, 'gas remainingMs banked at Hide (440ms active after popup 0 dismissed at 1060)');

  h.setNow(2000);
  h.visibility(false);
  h.pump(2000);
  assert.equal(h.frame.busy, true);
  h.expiryChecks.length = 0;

  // Scheduled rAFs while Show is blocked in BGM2 prepare cannot run frameLoop's
  // checkMiniRoomExpiry() or resume the gas clock ahead of finishShow().
  h.pump(2050);
  h.pump(2100);
  assert.deepEqual(h.expiryChecks, [], 'no minigame expiry poll while Show callback is busy');
  assert.equal(h.c.timerRun.running, false, 'gas stays paused while Show BGM2 prepare is pending');
  assert.equal(h.c.timerRun.remainingMs, pausedRemainingMs);

  // Replace the gameplay request/session while Show's BGM2 prepare is still in flight.
  const oldController = h.controller;
  oldController.destroy();
  h.c.mg = null;
  h.c.request = 2;
  h.c.session = {
    gamePack: { id: 1 },
    wait: null,
    snapshot: () => ({ wait: null, mapId: 1 }),
  };
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 9000, busy: false, epoch: 7 };

  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();

  assert.equal(oldController.active, false, 'destroyed/replaced controller stays inactive');
  assert.equal(h.c.appHidden, false, 'host visibility still unlatches for the new session');
  assert.equal(h.frame.busy, false, 'busy-frame Show barrier releases cleanly');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: ID 2 Puzzle Show resumes synchronously without BGM2 prepare and Pack 5 stays synchronous', async t => {
  // MiniGame_ShowNotify 0x53b1c..0x53b3c returns early for ID 2 (Puzzle): no SM_PlayBg.
  const puz = await createMiniResumeHarness(t, 2);
  await enterActiveMiniWithLiveBgm(puz, null);
  puz.setNow(1500);
  puz.visibility(true);
  assert.equal(puz.controller.active, false);

  puz.setNow(2000);
  puz.visibility(false);
  puz.pump(2000);
  assert.equal(puz.players.length, 0, 'Puzzle Show starts no BGM player');
  assert.equal(puz.frame.busy, false, 'no asynchronous Show barrier when no clip prepares');
  assert.equal(puz.controller.active, true, 'Puzzle activates synchronously on Show');
  assert.equal(puz.c.appHidden, false);
  assert.equal(puz.c.frameLoop.nativeTimer.deadline, 2030);

  // Non-Pack-1 (Pack 5) keeps synchronous minigame Show activation even if BGM play is pending.
  const pack5 = await createMiniResumeHarness(t, 4, { packId: 5 });
  pack5.c.ensureTrack('bgm:2', pack5.c.request, {});
  pack5.pendingPlays.shift().resolve();
  await settle();
  pack5.setNow(1500);
  pack5.visibility(true);
  assert.equal(pack5.controller.active, false);

  pack5.setNow(2000);
  pack5.visibility(false);
  assert.equal(pack5.pendingPlays.length, 1, 'Pack 5 started replacement BGM asynchronously');
  assert.equal(pack5.controller.active, true, 'Pack 5 controller resumes synchronously');
});
