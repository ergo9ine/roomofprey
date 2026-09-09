/**
 * Surface S21 round-15 regression: S21-V02 — Window focus loss (`blur` while
 * `document.hidden === false`) in Pack 1 releases held guest keys via the
 * `GameSurface.queueKey` FIFO without pausing or hiding.
 *
 * Native reference (`classes.dex` + `libroomofprey1.arm32`):
 * - `MainActivity.onWindowFocusChanged` (`classes.dex` `0x3dacc`): calls
 *   `super.onWindowFocusChanged` and `enterImmersiveMode()` on focus gain;
 *   focus loss itself pauses nothing and synthesizes no hide event.
 * - `MainActivity.dispatchKeyEvent` (`classes.dex` `0x3d574`): maps keycodes
 *   with `toWipiKey` (`pc 0x0015`) and checks `getAction()` (`pc 0x0020`):
 *   `ACTION_DOWN` (`0`) -> `type = 2`, every other action (including Android
 *   `InputDispatcher`'s focus-loss `ACTION_UP | FLAG_CANCELED`) -> `type = 3`,
 *   then calls `GameSurface.queueKey(type, wipiKey, repeatCount)` (`pc 0x002f`).
 * - `MainActivity$GameSurface.lambda$queueKey$2` (`classes.dex` `0x3cea8`):
 *   delivers `NativeBridge.key(3, wipiKey, param)` on the GL queue unless
 *   `!started`, `failed`, `guestPaused`, or `activityPauseRequested`.
 * - `onHandleEvent` (`0x5697c..0x56988`) -> `MainFrame_KeyReleased` (`0x4d94c`):
 *   dispatches `GameFrame_KeyReleased` (`0x3cfe4`, clearing `_bFastMotionSet`
 *   at `0x3d018`, `_lMouseCTime` at `0x3d024`, motion 2 at `0x3d06c`/`0x3d050`,
 *   and `_iKeyCode = -9999` at `0x3d048`/`0x3d064`) or `MiniGame_KeyReleased`
 *   (`0x53f20`, clearing `_lMouseCTime`/`_iKeyCode` at `0x53f5c..0x53f60` and
 *   stamping ID1 OK release grace at `0x53f6c..0x53fd8`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate } from '../src/ui/gesture-gate.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { appSource, hostFunctions, settle } from './helpers/s07-host.js';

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

function extractJ2WindowBlock() {
  const marker = "window.addEventListener('focus', () => onAppVisible())";
  const at = appSource.indexOf(marker);
  assert.ok(at > 0, 'J2 window blur/focus block present in src/app.js');
  const guard = 'if (typeof window !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'J2 window guard present');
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
  throw new Error('J2 window block unbalanced');
}

function createRoomHostFixture({ packId = 1 } = {}) {
  let clock = 1000;
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0,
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
    imageDimensions: { 0: { w: 320, h: 206 } },
  });
  session.loadMap(0);
  session.drainEffects();
  session.gamePack = { id: packId };
  session.moveCursorImmediate(80, 100, 'test');
  session.nativeCursorInput = new NativeCursorInput(session.nativeDirectionKeys);

  const docListeners = {};
  const winListeners = {};
  const calls = { pauseBgm: 0, showRetries: 0, paints: 0 };
  const frame = packId === 1 ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt }) : null;
  const gesture = packId === 1 ? createGestureGate() : null;
  const nativeMenu = createNativeMenu();

  const fns = [
    'shouldSkipVisibleBlurForFocusLoss',
    'shouldSkipKeyReleaseOnBlur',
    'hostKeyDeliveryAllowed',
    'pack1InputLive',
    'releaseNativeInputHold',
    'pauseTimer',
    'resumeTimer',
    'shouldResumeTimer',
    'timerRemainingMs',
    'pauseTimerForAppHide',
    'resumeTimerAfterAppShow',
    'onAppHidden',
    'onAppVisible',
    'currentNativeCursorOwner',
    'syncNativeCursorMovementMode',
    'processNativeCursorInput',
    'releaseNativeRoomKey',
    'moveSessionCursor',
    'nextTickAnchor',
    'gameStep',
    'frameLoop',
  ];
  // Include releasePack1KeysOnVisibleBlur when present in src/app.js so the
  // test fails cleanly on assertion at base rather than throwing on lookup.
  const hasBlurHelper = appSource.includes('function releasePack1KeysOnVisibleBlur');
  if (hasBlurHelper) fns.push('releasePack1KeysOnVisibleBlur');

  const c = vm.createContext({
    GAME_PACK: { id: packId },
    session,
    nativeMenu,
    NativeCursorInput,
    isRoomIdle,
    movePlayerCursor,
    resolveSceneLayout,
    describeCursor,
    maps: session.mapsById,
    sprites: new Map(),
    imageDimensions: { 0: { w: 320, h: 206 } },
    screen: 'game',
    request: 1,
    gate: { isCurrent: (tok) => tok === c.request },
    lastSnap: session.snapshot(),
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    appHidden: false,
    nativeCursorOwner: null,
    choiceOwner: null,
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    pack1FrameDelivery: frame,
    pack1Gesture: gesture,
    pack1HostBoundary: { flush: () => {} },
    rankingOverlay: null,
    audioOwner: {
      snapshot: () => ({ ok: true, pending: false, held: false, bgmKey: 'bgm:1' }),
      pauseBgm: () => { calls.pauseBgm += 1; },
      deferBgmToRender: () => ({}),
    },
    ensureTrack: (_key, _tok, opts) => { if (opts?.retry) calls.showRetries += 1; },
    desiredTrackKey: () => 'bgm:1',
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:3',
    minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingQuickSaveIsCurrent: () => false,
    quickSaveState: null,
    timerRun: { running: true, minutes: 5, remainingMs: 300000, endsAt: 301000 },
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    playtimeMs: 0,
    lastPlaytimeTick: 1000,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    gameFrame: 0,
    lastMapId: 0,
    lastDialogueKey: null,
    dialogueKeyOf: () => null,
    portraits: { reset() {} },
    syncPlacedBank() {},
    trackKeyFor: () => 'bgm:1',
    armedCombineSlot: null,
    transferDraft: null,
    resetOverviewPresentation() {},
    syncChrome() {},
    hideFrameError() {},
    processNativeTitleReturn: () => false,
    tickTimer() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    notify(err) { throw new Error(String(err)); },
    pauseWithBoundary(err) { throw err; },
    reportError(err) { throw err; },
    renderGame: async () => { calls.paints += 1; },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    document: {
      hidden: false,
      addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    },
    window: {
      addEventListener: (type, fn) => { (winListeners[type] ??= []).push(fn); },
    },
  });

  vm.runInContext(hostFunctions(fns), c);
  vm.runInContext(extractLifecycleBlock(1), c);
  vm.runInContext(extractLifecycleBlock(2), c);
  vm.runInContext(extractJ2WindowBlock(), c);
  c.frameLoop.nativeTimer = { period: 55, deadline: 1055, busy: false, epoch: 0 };

  return {
    c,
    session,
    frame,
    gesture,
    calls,
    docListeners,
    winListeners,
    setClock(ms) { clock = ms; },
    getClock() { return clock; },
    fireWindow(type, event = { type }) {
      for (const fn of winListeners[type] ?? []) fn(event);
    },
    fireDocument(type, hidden) {
      if (hidden !== undefined) c.document.hidden = hidden;
      for (const fn of docListeners[type] ?? []) fn({ type });
    },
    async stepFrame(ms) {
      clock = ms;
      c.frameLoop(ms);
      await settle();
    },
  };
}

test('S21-V02: visible window blur in Pack 1 releases held room movement key without pausing clocks or BGM', async () => {
  for (const nativeKey of [null, 54]) {
    const h = createRoomHostFixture({ packId: 1 });
    const { c, session, calls } = h;
    const input = session.nativeCursorInput;
    const expectedRaw = nativeKey ?? -4;

    // Hold right direction (ArrowRight = -4 or Digit6 = 54) across >500ms so
    // Cursor_MoveAndCheck (0x3162c) enters fast motion (_bFastMotionSet = 1).
    c.moveSessionCursor(1, 0, false, nativeKey);
    assert.equal(input.directionKeys.currentRawKey, expectedRaw);

    await h.stepFrame(1060);
    await h.stepFrame(1600);
    const xBeforeBlur = session.snapshot().cursor.x;
    assert.ok(xBeforeBlur > 80, 'held direction moved cursor right before blur');
    assert.equal(input.directionKeys.fastMotionSet, true, 'fast motion engaged past 500ms');

    // Window loses focus while page stays visible (Alt+Tab / clicking another window):
    // MainActivity.onWindowFocusChanged (0x3dacc) pauses nothing; InputDispatcher's
    // cancelled UP enters MainActivity.dispatchKeyEvent (0x3d574) -> type 3 ->
    // GameFrame_KeyReleased (0x3cfe4).
    h.setClock(1620);
    h.fireWindow('blur', { type: 'blur' });

    assert.equal(c.appHidden, false, 'visible blur must not mark appHidden');
    assert.equal(c.timerRun.running, true, 'visible blur must not pause gas timer');
    assert.equal(c.retainedNativePlaytimePaused, false, 'visible blur must not pause playtime');
    assert.equal(calls.pauseBgm, 0, 'visible blur must not pause BGM');
    assert.equal(input.directionKeys.currentRawKey, null, 'NativeDirectionKeyState currentRawKey cleared');
    assert.equal(input.key, null, 'GameFrame_KeyReleased clears _iKeyCode');
    assert.equal(input.directionKeys.currentDownTime, 0, '_lMouseCTime cleared');
    assert.equal(input.directionKeys.fastMotionSet, false, '_bFastMotionSet cleared');

    // Game continues running while unfocused: cursor must stay still, never
    // marching to the map edge while the player releases the key outside.
    await h.stepFrame(1680);
    await h.stepFrame(1750);
    h.fireWindow('focus', { type: 'focus' });
    await h.stepFrame(1820);
    assert.equal(session.snapshot().cursor.x, xBeforeBlur, 'cursor stays stopped after visible blur');
    assert.equal(calls.showRetries, 0, 'focus gain after visible blur does not replay Show BGM');
  }

  // Also verify dialogue direction release (Approved ROP1-B06) on visible blur,
  // while completed B90 short taps (pendingRelease=true) survive untouched.
  const hDialogue = createRoomHostFixture({ packId: 1 });
  hDialogue.c.moveSessionCursor(-1, 0, false, null);
  hDialogue.session.wait = 'dialogue';
  hDialogue.fireWindow('blur', { type: 'blur' });
  assert.equal(hDialogue.session.nativeCursorInput.directionKeys.currentRawKey, null,
    'dialogue-held direction also releases on visible blur');

  const hTap = createRoomHostFixture({ packId: 1 });
  hTap.c.moveSessionCursor(1, 0, false, null);
  hTap.c.releaseNativeRoomKey('right');
  assert.equal(hTap.session.nativeCursorInput.pendingRelease, true, 'B90 tap already lifted before blur');
  const xBeforeTapStep = hTap.session.snapshot().cursor.x;
  hTap.fireWindow('blur', { type: 'blur' });
  assert.equal(hTap.session.nativeCursorInput.pendingRelease, true, 'already-lifted B90 tap is not cancelled');
  await hTap.stepFrame(1060);
  assert.equal(hTap.session.snapshot().cursor.x, xBeforeTapStep + 6, 'B90 tap steps once');
  assert.equal(hTap.session.nativeCursorInput.directionKeys.currentRawKey, null, 'and ends hold');
});

test('S21-V02: visible window blur releases Pack 1 minigame held keys without deactivating or breaking B113/touch holds', () => {
  // 1. ID3 slate held direction stops on visible blur while minigame stays active.
  const hSlate = createRoomHostFixture({ packId: 1 });
  let slateClock = 2000;
  const slateSession = new MiniGameSession({ id: 3 });
  slateSession.dispatch({ type: 'confirm' });
  const slateCtl = createMiniGameController(slateSession, {
    nativeKeyRender: true,
    now: () => slateClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hSlate.c.mg = { id: 3, controller: slateCtl };
  slateCtl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
  slateClock = 2060;
  slateCtl.step();
  assert.equal(slateCtl._nativeSlateKeyHeld, true);
  const slateBefore = slateSession.snapshot().offsetX;

  hSlate.fireWindow('blur', { type: 'blur' });
  assert.equal(slateCtl.active, true, 'visible blur keeps minigame active');
  assert.equal(slateCtl._nativeSlateKeyHeld, false, 'ID3 slate direction hold cleared');
  assert.equal(slateCtl._pendingNativeKey, null, 'consumed ID3 direction latch cleared');
  slateClock = 2120;
  slateCtl.step();
  assert.equal(slateSession.snapshot().offsetX, slateBefore, 'slate stops moving on subsequent frames');
  slateCtl.destroy();

  // 2. ID1 dryer keyboard hold releases with warm cooldown grace on visible blur,
  //    while a touch-owned ID1 dryer hold is NOT cancelled by visible blur, and
  //    Approved ROP1-B113 Hide/Show rules remain intact.
  const hDryer = createRoomHostFixture({ packId: 1 });
  let dryerClock = 5000;
  const dryerSession = new MiniGameSession({ id: 1 });
  dryerSession.dispatch({ type: 'confirm' });
  const dryerCtl = createMiniGameController(dryerSession, {
    nativeDryerInput: true,
    gesture: hDryer.gesture,
    now: () => dryerClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hDryer.c.mg = { id: 1, controller: dryerCtl };

  dryerCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  dryerClock = 5600;
  dryerCtl.step();
  assert.notEqual(dryerSession.snapshot().holding, null, 'keyboard Enter holds dryer heat');

  dryerClock = 5650;
  hDryer.fireWindow('blur', { type: 'blur' });
  assert.equal(dryerCtl.active, true, 'visible blur does not deactivate ID1 dryer');
  assert.equal(dryerSession.snapshot().holding, null, 'keyboard dryer hold released on visible blur');
  assert.equal(dryerCtl._pendingNativeKey, null);

  // Touch-owned dryer hold (pointerdown tracked in gesture gate, no keyboard Enter):
  dryerClock = 6000;
  dryerCtl.notePointerDown(1, { x: 40, y: 120, isPrimary: true });
  dryerCtl.press(0);
  assert.notEqual(dryerSession.snapshot().holding, null, 'touch hold active');
  dryerClock = 6200;
  hDryer.fireWindow('blur', { type: 'blur' });
  assert.notEqual(dryerSession.snapshot().holding, null, 'visible blur does not cancel touch-owned dryer hold');

  // Real Hide (visibilitychange -> hidden) still flushes touch + runs B113:
  dryerClock = 6400;
  hDryer.fireDocument('visibilitychange', true);
  assert.equal(dryerCtl.active, false, 'real Hide deactivates minigame');
  assert.equal(dryerSession.snapshot().holding, null, 'Hide flushes/releases hold per v6/B113');
  dryerCtl.destroy();
});

test('S21-V02: visible blur honors S21-01 nativeInputHold busy-frame FIFO and drops queued release if Hide arrives first', async () => {
  // Case A: visible blur during S21-01 nativeInputHold waits behind hold, then releases key.
  const hHold = createRoomHostFixture({ packId: 1 });
  const inputA = hHold.session.nativeCursorInput;
  hHold.c.moveSessionCursor(1, 0, false, null);
  await hHold.stepFrame(1060);
  assert.equal(inputA.directionKeys.currentRawKey, -4);

  const holdOwnerA = hHold.frame.begin();
  hHold.c.frameLoop.nativeInputHold = { frame: hHold.frame, owner: holdOwnerA };

  hHold.fireWindow('blur', { type: 'blur' });
  assert.equal(hHold.frame.busy, true, 'S21-01 input hold remains active');
  assert.equal(inputA.directionKeys.currentRawKey, -4,
    'queued key release waits behind midas_mutex / busy frame instead of mutating mid-callback');

  hHold.frame.finish(holdOwnerA);
  hHold.c.releaseNativeInputHold();
  assert.equal(inputA.directionKeys.currentRawKey, null,
    'queued cancelled key-up delivers as soon as S21-01 input hold finishes');
  assert.equal(hHold.c.appHidden, false);

  // Case B: visible blur followed by Hide while S21-01 hold is still active:
  // pauseRequested drops queued key-up (DEX lambda$queueKey$2 0x3ced0) so B113/B81
  // Hide owns the state transition cleanly (admitted non-direction room key survives!).
  const hHideWins = createRoomHostFixture({ packId: 1 });
  const inputB = hHideWins.session.nativeCursorInput;
  assert.equal(inputB.queueKey({ kind: 'reset', nativeKey: 49, startedAt: 1000 }), true);

  const holdOwnerB = hHideWins.frame.begin();
  hHideWins.c.frameLoop.nativeInputHold = { frame: hHideWins.frame, owner: holdOwnerB };

  hHideWins.fireWindow('blur', { type: 'blur' });
  hHideWins.fireDocument('visibilitychange', true);
  assert.equal(hHideWins.frame.pauseRequested, true);
  assert.equal(hHideWins.frame.guestPaused, false, 'Hide still deferred behind S21-01 hold');

  hHideWins.frame.finish(holdOwnerB);
  hHideWins.c.releaseNativeInputHold();
  assert.equal(hHideWins.frame.guestPaused, true, 'Hide delivered once hold finishes');
  assert.equal(inputB.directionKeys.currentRawKey, 49, 'L23-INT-01 non-direction key preserved across Hide');
  assert.equal(inputB.pendingRelease, false, 'queued blur key-up was dropped by pauseRequested before Hide');
});

test('S21-V02: Packs 2-6 behaviour stays unchanged', () => {
  for (const packId of [2, 3, 4]) {
    const h = createRoomHostFixture({ packId });
    h.session.nativeCursorInput.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(h.c.appHidden, false, `Pack ${packId} visible blur still skips Hide`);
    assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, -4,
      `Pack ${packId} is untouched by Pack 1 S21-V02 fix`);
  }
  for (const packId of [5, 6]) {
    const h = createRoomHostFixture({ packId });
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(h.c.appHidden, true, `Pack ${packId} keeps legacy blur-hide`);
  }
});

class TestInputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [name, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(name)) {
        Object.defineProperty(this, name, { value });
      }
    }
  }
}

// Production pack-1 ingress: the busy-frame capture FIFO runs before
// bindPackHostInput's capture listener, and the minigame view routes
// replayed key events to the real controller. Window focus loss goes through
// the shipped lifecycle listeners and releasePack1KeysOnVisibleBlur.
function createBlurInputHarness() {
  const h = createRoomHostFixture({ packId: 1 });
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(session, {
    nativeDryerInput: true, gesture: h.gesture, now: () => 5000,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  h.c.mg = { id: 1, controller: ctl };
  const document = new EventTarget();
  document.hidden = false;
  document.defaultView = { KeyboardEvent: TestInputEvent };
  h.c.document = document;
  installBusyFrameInput({ owner: document, frame: h.frame, isGuestKey: () => true,
    pointerTarget: () => null });
  h.c.installHostGestureBoundary = () => ({ flush() {} });
  h.c.observeHostLayout = () => ({ sample() {} });
  h.c.canvas = null;
  h.c.keyActionFor = () => ({ action: 'confirm' });
  vm.runInContext(hostFunctions(['bindPackHostInput']), h.c);
  h.c.bindPackHostInput(h.gesture, h.c.pack1InputLive, () => null, () => {});
  document.addEventListener('keydown', e => ctl.routeKeyEvent(e));
  document.addEventListener('keyup', e => ctl.routeKeyUp(e));
  return { h, session, ctl, document };
}

test('S21-V02: an Enter DOWN captured behind a busy frame releases on visible blur despite a tracked pointer', () => {
  const { h, session, ctl, document } = createBlurInputHarness();
  // An unrelated finger is still down; it must not turn the keyboard hold
  // into a touch-owned hold (dispatchKeyEvent 0x3d574 queues the raw key;
  // MiniGame_KeyReleased 0x53f20 clears the held key regardless of touch).
  ctl.notePointerDown(1, { x: 0, y: 0, isPrimary: true });
  assert.equal(session.snapshot().holding, null);
  const owner = h.frame.begin();
  document.dispatchEvent(new TestInputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  assert.equal(ctl._pendingNativeKey, null, 'busy-frame capture defers the DOWN');
  h.fireWindow('blur', { type: 'blur' });
  h.frame.finish(owner);
  assert.equal(session.snapshot().holding, null,
    'the replayed keyboard DOWN is keyboard identity, so the cancelled UP releases its hold');
  assert.equal(ctl._pendingNativeKey, null);
  ctl.destroy();
});

test('S22-01: visible blur cancels a held minigame key queued behind a released tap', () => {
  // InputDispatcher cancels EVERY physically held key on window-focus loss
  // (ACTION_UP | FLAG_CANCELED); MainActivity.dispatchKeyEvent (classes.dex
  // 0x3d574 pc 0x0020..0x0033) maps each to guest event 3, and
  // MiniGame_KeyReleased (0x53f20, clearing _iKeyCode at 0x53f5c..0x53f60)
  // ends the hold. Approved ROP1-B45 keeps a sub-frame tap latched with
  // _pendingNativeKeyReleased=true, and ROP1-B130 queues a second key while
  // that tap is retained; the blur must release the queued hold as well.
  const hSlate = createRoomHostFixture({ packId: 1 });
  let slateClock = 2000;
  const slateSession = new MiniGameSession({ id: 3 });
  const slateCtl = createMiniGameController(slateSession, {
    nativeKeyRender: true, autoStart: false, now: () => slateClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hSlate.c.mg = { id: 3, controller: slateCtl };
  assert.equal(slateSession.snapshot().popup, 0, 'slate instructions popup open');
  slateCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  slateCtl.step();
  assert.equal(slateSession.snapshot().popup, -1, 'slate interaction active');
  // Layer tap '0' inside the frame (released, retained by B45) and ArrowLeft
  // held in the same frame (queued by B130).
  slateCtl.routeKeyEvent({ key: '0', code: 'Digit0' });
  slateCtl.routeKeyUp({ key: '0', code: 'Digit0' });
  assert.equal(slateCtl._pendingNativeKeyReleased, true, 'sub-frame tap retained');
  slateCtl.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
  const slateTail = slateCtl._queuedNativeKeys[slateCtl._queuedNativeKeys.length - 1];
  assert.equal(slateTail.released, false, 'ArrowLeft queued while still down');
  const slateStart = slateSession.snapshot().positions[1].x;
  hSlate.fireWindow('blur', { type: 'blur' });
  assert.equal(slateTail.released, true, 'visible blur cancels the queued hold');
  assert.equal(slateTail.slateKeyHeld, false, 'queued slate hold ends');
  slateClock = 2060;
  slateCtl.step();
  assert.equal(slateCtl._nativeSlateKeyHeld, false, 'promoted key is not held');
  assert.equal(slateSession.snapshot().positions[1].x, slateStart,
    'promotion frame does not move the slate');
  slateClock = 2120;
  slateCtl.step();
  assert.equal(slateSession.snapshot().positions[1].x, slateStart - 1,
    'cancelled key moves the slate at most one step');
  slateClock = 2180;
  slateCtl.step();
  assert.equal(slateSession.snapshot().positions[1].x, slateStart - 1,
    'no unattended sliding after the cancelled release');
  slateCtl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  slateCtl.step();
  assert.equal(slateCtl.finished, true, 'Escape exits the slate');
  assert.equal(slateSession.snapshot().result?.outcome, 'return');
  slateCtl.destroy();

  // Doorlock ID4: wrong-attempt Enter tap + held ArrowUp, then visible blur.
  // The failure popup 3 must acknowledge on Escape instead of wedging.
  const hLock = createRoomHostFixture({ packId: 1 });
  let lockClock = 3000;
  const lockSession = new MiniGameSession({ id: 4 });
  const lockCtl = createMiniGameController(lockSession, {
    nativeKeyRender: true, autoStart: false, now: () => lockClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hLock.c.mg = { id: 4, controller: lockCtl };
  lockCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  lockCtl.step();
  lockCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  lockCtl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(lockCtl._pendingNativeKeyReleased, true, 'wrong-attempt tap retained');
  lockCtl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
  const lockTail = lockCtl._queuedNativeKeys[lockCtl._queuedNativeKeys.length - 1];
  assert.equal(lockTail.released, false, 'ArrowUp queued while still down');
  hLock.fireWindow('blur', { type: 'blur' });
  assert.equal(lockTail.released, true, 'visible blur cancels the queued ArrowUp');
  lockClock = 3060;
  lockCtl.step();
  assert.equal(lockSession.snapshot().popup, 3, 'wrong attempt shows failure popup 3');
  lockCtl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  lockCtl.step();
  assert.equal(lockCtl.finished, true, 'Escape acknowledges the failure popup');
  assert.equal(lockSession.snapshot().result?.outcome, 'failure');
  lockCtl.destroy();
});

test('S22-02: visible blur releases room directions on every non-idle wait and latches unseen idle taps', async () => {
  // Android's focus-loss ACTION_UP | FLAG_CANCELED becomes guest event 3 on
  // the same host-to-guest path as an in-window key lift:
  // MainActivity.dispatchKeyEvent (classes.dex 0x3d574 pc 0x0020..0x0033) ->
  // GameFrame_KeyReleased (0x3cfe4). This path must follow releaseNativeRoomKey
  // (Approved ROP1-B06: drop a held direction on ANY non-idle wait) and the
  // idle B90/B123 latch, instead of only handling dialogue.
  for (const wait of ['camera', 'cursor', 'delay', 'popup', 'fade', 'shake',
    'effect', 'select', 'yield', 'loader']) {
    const h = createRoomHostFixture({ packId: 1 });
    h.c.moveSessionCursor(1, 0, false, null);
    const input = h.session.nativeCursorInput;
    assert.equal(input.directionKeys.currentRawKey, -4, `${wait}: direction held before blur`);
    h.session.wait = wait;
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(input.directionKeys.currentRawKey, null,
      `${wait}: visible blur releases the held direction`);
    assert.equal(input.key, null, `${wait}: GameFrame_KeyReleased clears _iKeyCode`);
  }

  // An idle press no Process has seen is latched for the next tick
  // (Approved ROP1-B90) instead of being force-dropped.
  const hTap = createRoomHostFixture({ packId: 1 });
  hTap.c.moveSessionCursor(1, 0, false, null);
  const input = hTap.session.nativeCursorInput;
  assert.equal(input.keySeenByProcess, false, 'press not yet seen by Process');
  const xBefore = hTap.session.snapshot().cursor.x;
  hTap.fireWindow('blur', { type: 'blur' });
  assert.equal(input.pendingRelease, true, 'unseen idle direction latches its release');
  assert.equal(input.directionKeys.currentRawKey, -4, 'latched hold keeps the raw key until Process');
  await hTap.stepFrame(1060);
  assert.equal(hTap.session.snapshot().cursor.x, xBefore + 6, 'latched tap steps once');
  assert.equal(input.directionKeys.currentRawKey, null, 'and ends the hold');
  assert.equal(input.pendingRelease, false);

  // A hidden document is a real Hide, not a visible-blur cancellation.
  const hHidden = createRoomHostFixture({ packId: 1 });
  hHidden.c.moveSessionCursor(1, 0, false, null);
  hHidden.session.wait = 'camera';
  hHidden.c.document.hidden = true;
  hHidden.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(hHidden.session.nativeCursorInput.directionKeys.currentRawKey, -4,
    'a hidden document skips the visible-blur release');
});

test('S21-V02: Hide retires physical-key state so a later touch-only dryer hold survives visible blur', () => {
  const { h, session, ctl, document } = createBlurInputHarness();
  document.dispatchEvent(new TestInputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  assert.notEqual(session.snapshot().holding, null, 'keyboard Enter holds dryer heat');
  h.fireDocument('visibilitychange', true);
  assert.equal(session.snapshot().holding, null, 'Hide releases the keyboard hold (B113)');
  // The key-up happens in another window while the page is hidden: the
  // native queue drops it (lambda$queueKey$2 0x3cea8 checks guestPaused),
  // so no later release may be inferred from a stale physical-key set.
  document.dispatchEvent(new TestInputEvent('keyup', { key: 'Enter', code: 'Enter' }));
  h.fireDocument('visibilitychange', false);
  // GameSurface.onDrawFrame (DEX 0x3cfac) delivers the queued Show only on
  // the next GL frame; the guest stays paused until then.
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false, 'Show delivered');
  assert.equal(ctl.active, true, 'minigame resumed');
  ctl.notePointerDown(2, { x: 40, y: 120, isPrimary: true });
  ctl.press(0);
  assert.notEqual(session.snapshot().holding, null, 'new touch hold is active');
  h.fireWindow('blur', { type: 'blur' });
  assert.notEqual(session.snapshot().holding, null,
    'visible blur has no held keyboard key to cancel, so the touch-only hold survives');
  ctl.destroy();
});
