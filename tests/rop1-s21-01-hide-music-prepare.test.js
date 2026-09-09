// Native evidence (libroomofprey1.arm32 & classes.dex):
// - Java_co_kr_eamobile_CletEntry_nativeKeyHandleEvent 0x653d4: mutex lock at 0x653f8
//   encloses handleCletEvent at 0x6540c; unlock occurs only at 0x65418 after the entire
//   guest key callback returns.
// - NetMenu_KeyPressed 0x5939c accepts CLR (-16) at 0x59400/0x59404 and tail-calls
//   MenuFrame_SetElementFunc 0x51ee4 from 0x594c8; MenuFrame_SetElementFunc installs the
//   main-menu owner at 0x51f20, loads BG08 at 0x51f28, and calls SM_PlayBg at 0x51f30.
// - MC_mdaPlay 0x62b5c -> AndroidService::clipPlayMusic at 0x62b9c -> AudioBridge.playMusic
//   (classes.dex 0x3bbd4) -> MediaPlayer.prepare at 0x3bc84.
// - MainActivity$GameSurface.pauseGuestForActivity (classes.dex 0x3d1a4): sets
//   activityPauseRequested at 0x3d1bc and queues pause lambda at 0x3d1ca; pause cannot
//   overtake the active key callback. Resume runs on the GL thread only after key and pause.
// - MainFrame_ShowNotify 0x4e234: calls installed Show at 0x4e260, then MyTimer_setTimer
//   0x56818 at 0x4e264 supplies 30 ms to MC_knlSetTimer 0x56858 (deadline = reservation + 30).
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec: scans strict (now + 10) > deadline;
//   a 30 ms reservation cannot dispatch in integer clock deltas 0..20.
//
// S21-01 defect:
// At base commit, onAppHidden immediately released nativeInputHold, executing guest Hide
// and allowing a rapid Show to reserve its 30 ms timer before audio preparation completed.
// When audio finished, the 30 ms reservation had already expired, admitting the return
// frame immediately without the native post-preparation 20 ms admission gate.
// Fix:
// onAppHidden defers Hide/Show completion and the first Show timer reservation until the
// in-progress input/music callback completes. A play() suspended across Hide never
// settles; Show wakes it as media-only work before queueing (no guest input delivered),
// the original hold stays active until the replacement settles, the cancelled attempt
// is retired from the frame barrier, and its suspension is consumed so a second
// gesture coalesces. Ordinary pending attempts still coalesce.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { parse } from 'acorn';
import { fnSource, exprSource } from './helpers/host-input-source.js';

function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const marker = "addEventListener('pagehide'";
  const at = appSource.indexOf(marker);
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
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
  throw new Error('lifecycle block unbalanced');
}

test('S21-01: onAppHidden preserves nativeInputHold and defers hide until audio preparation finishes', () => {
  const frame = createBusyFrame();
  const holdOwner = frame.begin();
  const frameLoop = Object.assign(() => {}, {
    nativeInputHold: { frame, owner: holdOwner },
    nativeTimer: null,
  });

  const executed = [];
  frame.input('key', () => { executed.push('key'); });

  const ctx = vm.createContext({
    pack1FrameDelivery: frame,
    releaseNativeInputHold: null,
    appHidden: false,
    frameLoop,
    pauseTimerForAppHide: () => {},
  });

  vm.runInContext(fnSource('releaseNativeInputHold'), ctx);
  vm.runInContext(fnSource('onAppHidden'), ctx);

  // App is hidden while audio prepare holds the frame
  ctx.onAppHidden(() => { executed.push('hide'); });

  // Native DEX 0x3d1bc / S21-01: pause is requested, but nativeInputHold is preserved
  // and guest Hide is deferred until preparation completes.
  assert.equal(frame.pauseRequested, true);
  assert.equal(frame.guestPaused, false);
  assert.notEqual(frameLoop.nativeInputHold, null);
  assert.deepEqual(executed, []);

  // When audio prepare completes and releases hold:
  frame.finish(holdOwner);
  ctx.releaseNativeInputHold();

  // Hide is delivered and nativeInputHold is cleared; queued key was dropped.
  assert.equal(frame.guestPaused, true);
  assert.equal(frameLoop.nativeInputHold, null);
  assert.deepEqual(executed, ['hide']);
});

test('S21-01: pagehide and pageshow during audio prepare defer Show reservation until preparation finishes', () => {
  let clock = 1000;
  const frame = createBusyFrame();
  const holdOwner = frame.begin();
  const nativeTimer = { period: 50, deadline: null, busy: false, epoch: 0 };
  const frameLoop = Object.assign((now) => {
    // Production frameLoop admission check (src/app.js lines 14207-14213):
    const earlyAdmit = nativeTimer.showAdmission === true;
    if (nativeTimer.busy || frame.busy) return false;
    if (earlyAdmit ? now + 10 <= nativeTimer.deadline : now < nativeTimer.deadline) return false;
    return true;
  }, {
    nativeInputHold: { frame, owner: holdOwner },
    nativeTimer,
  });

  const listeners = {};
  const doc = {
    hidden: false,
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
  };
  const win = {
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
  };

  const ctx = vm.createContext({
    GAME_PACK: { id: 1 },
    pack1FrameDelivery: frame,
    pack1HostBoundary: { flush: () => {} },
    mg: null,
    rankingOverlay: null,
    audioOwner: {
      snapshot: () => ({ ok: false, pending: true, held: true, bgmKey: 'bgm:8' }),
      pauseBgm: () => {},
    },
    document: doc,
    window: win,
    frameLoop,
    pauseTimerForAppHide: () => {},
    resumeTimerAfterAppShow: () => {},
    desiredTrackKey: () => 'bgm:8',
    ensureTrack: () => {},
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => null,
    gameTouchClock: () => clock,
    screen: 'title',
    session: null,
    titleMenu: { state: { view: 'main' } },
  });

  vm.runInContext(fnSource('releaseNativeInputHold'), ctx);
  vm.runInContext(lifecycleBlockSource(), ctx);

  // At clock = 1050, browser receives pagehide while audio prepare (begun at 1000) is pending
  clock = 1050;
  for (const fn of listeners.pagehide) fn();

  // Native rule: Hide is deferred, hold remains active
  assert.notEqual(frameLoop.nativeInputHold, null);
  assert.equal(frame.guestPaused, false);
  assert.equal(nativeTimer.deadline, null);

  // At clock = 1060, browser receives pageshow while audio prepare is still pending
  clock = 1060;
  for (const fn of listeners.pageshow) fn();

  // Native rule: Show is deferred behind the held frame; deadline is NOT yet reserved
  assert.notEqual(frameLoop.nativeInputHold, null);
  assert.equal(nativeTimer.deadline, null);

  // At clock = 1500 (500 ms after start), audio prepare completes
  clock = 1500;
  frame.finish(holdOwner);
  ctx.releaseNativeInputHold();

  // GL thread pump delivers Show (onDrawFrame -> resumeGuestOnGlThreadIfNeeded DEX 0x3d254)
  frame.retry();

  // Now Hide and Show have delivered, and Show timer is reserved at completion clock (1500)
  assert.equal(frameLoop.nativeInputHold, null);
  assert.equal(nativeTimer.showAdmission, true);
  assert.equal(nativeTimer.deadline, 1530); // 1500 + 30

  // MIDASKernelManager::timerLoop 0x690ec: strictly (now + 10) > deadline.
  // Deltas 0..20 ms after preparation completion must NOT admit.
  assert.equal(frameLoop(1505), false, '5 ms after audio completion must not admit');
  assert.equal(frameLoop(1520), false, '20 ms after audio completion must not admit');
  assert.equal(frameLoop(1521), true, '21 ms after audio completion admits first post-Show frame');
});

function exportLifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = ast.body.find(n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"));
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const settle = async () => { for (let i = 0; i < 24; i += 1) await Promise.resolve(); };

function fixture(opts = {}) {
  let clock = 1000;
  const listeners = {};
  const events = [];
  const plays = [];
  const addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const frame = createBusyFrame();
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    screen: 'title',
    request: 7,
    titleMenu: { state: { view: 'main' } },
    rankingOverlay: null,
    exitOverlay: null,
    session: null,
    mg: null,
    manifest: {},
    bgmAudio: () => ({ src: 'bgm8.ogg' }),
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    gate: { isCurrent: t => t === 7 },
    notify() {},
    requestAnimationFrame() {},
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    isOptionsAudioHeld: () => false,
    document: { hidden: false, addEventListener },
    window: { addEventListener },
    pack1HostBoundary: { flush() {} },
    pack1MinigameTrackKey: () => null,
    appHidden: false,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    TITLE_CADENCE_MS: 50,
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => {},
    gameFrame: 0,
    titleMount: null,
    paintTitleMenuOverlay: () => {},
  });
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'titleTrackKeyForView', 'syncTitleDestinationMusic',
    'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'awaitNativeFrameLoad',
    'nativeFrameLoadOwner', 'queueNativeBgmPrepare', 'frameLoop', 'nextTickAnchor',
    'releaseNativeInputHold', 'unlockAudio', 'desiredTrackKey', 'installFirstGestureHooks',
    'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  ];
  vm.runInContext(names.map(name => fnSource(name)).join('\n'), c);
  const pause = c.pauseTimerForAppHide;
  const resume = c.resumeTimerAfterAppShow;
  c.pauseTimerForAppHide = () => {
    events.push({ op: 'hide', clock, successful: plays.some(p => p.resolved) });
    return pause();
  };
  c.resumeTimerAfterAppShow = () => {
    events.push({ op: 'show', clock });
    return resume();
  };
  vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  c.audioOwner = c.createAudioOwner({
    notify() {},
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src,
        currentTime: 11,
        paused: true,
        loop: false,
        play() {
          if (opts.synchronousRetryFailure && plays.length === 1) {
            events.push({ op: 'play-throw', clock });
            throw new Error('controlled transport play failure');
          }
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const p = { promise, reject, resolved: false, resolve() { p.resolved = true; resolve(); } };
          plays.push(p);
          events.push({ op: 'play', clock });
          return promise;
        },
        pause() {
          this.paused = true;
          events.push({ op: 'pause-media', clock });
        },
        removeAttribute() {},
        load() {},
      };
    },
  });
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  vm.runInContext(lifecycleBlockSource(), c);
  vm.runInContext(exportLifecycleBlockSource(), c);
  c.installFirstGestureHooks(c.audioOwner);
  return {
    c,
    frame,
    plays,
    events,
    setClock(t) { clock = t; },
    fire(type) {
      for (const fn of listeners[type] ?? []) fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    },
    snapshot() {
      return {
        clock,
        busy: frame.busy,
        hold: !!c.frameLoop.nativeInputHold,
        paused: frame.guestPaused,
        prepare: !!c.audioOwner.nativeBgmPrepareProgress(),
        pending: c.audioOwner.snapshot().pending,
        ok: c.audioOwner.snapshot().ok,
        plays: plays.length,
        deadline: c.frameLoop.nativeTimer.deadline,
        events: [...events],
      };
    },
  };
}

test('S21-01: ordinary document click while music prepare is pending retains input hold and blocks queued keys until completion', async () => {
  const h = fixture();
  h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  const executed = [];
  h.frame.input('key', () => { executed.push({ op: 'queued-key', successful: h.plays[0].resolved }); });

  assert.equal(h.plays.length, 1);
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);

  // Shell click at 1060
  h.setClock(1060);
  h.fire('click');
  await settle();

  // Native rule: unlock audio gesture does NOT clear the logical hold or release queued keys before audio prepare settles
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(executed.length, 0, 'queued key must remain held');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  assert.equal(h.c.audioOwner.snapshot().ok, false);
  assert.equal(h.plays.length, 1, 'active preparation must coalesce without duplicate player');

  // Preparation finishes successfully
  h.plays[0].resolve();
  await settle();

  // Active settlement releases hold and delivers queued key
  assert.equal(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.deepEqual(executed, [{ op: 'queued-key', successful: true }]);
});

test('S21-01: suspended prepare across Hide/Show wakes on visibility, coalesces gestures, retires the obsolete promise and completes frames', async () => {
  // Native: nativeKeyHandleEvent 0x653d4 holds midas_mutex 0x653f8..0x65418 across
  // handleCletEvent 0x6540c; AudioBridge.playMusic 0x3bbd4 runs prepare 0x3bc84 and
  // start 0x3bc8a synchronously. The browser play() suspended across Hide never
  // settles: Show must wake it as media-only work, the original hold stays until
  // the replacement settles, the cancelled promise leaves the frame barrier, and
  // its suspension is consumed so pointerup/click coalesce.
  const h = fixture();
  h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  h.setClock(1050);
  h.fire('pagehide');
  h.setClock(1060);
  h.fire('pageshow');
  await settle();
  h.frame.retry();

  // Visibility wake before queueing Show: one replacement (Play 2) at 1060, the
  // original hold retained, suspension consumed, no Hide/Show delivered yet.
  assert.equal(h.plays.length, 2);
  assert.deepEqual(h.events.filter(e => e.clock === 1060).map(e => e.op), ['pause-media', 'play']);
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.c.frameLoop.nativeInputHold.suspended, false);
  assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), false);
  assert.equal(h.events.some(e => e.op === 'hide' || e.op === 'show'), false);

  // Shell gesture at 1510 coalesces onto the woken attempt: no Play 3.
  h.setClock(1510);
  h.fire('click');
  await settle();
  h.frame.retry();
  assert.equal(h.plays.length, 2);
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.events.some(e => e.op === 'hide' || e.op === 'show'), false, 'Hide/Show must not deliver before prepare success');

  // The obsolete Play 1 never settles. Only the active Play 2 resolves.
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  // Show delivery may start its own preparation; settle every active attempt
  // while leaving the obsolete Play 1 pending forever.
  for (let round = 0; round < 3; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
  }

  // Active settlement releases the original hold; Hide and Show deliver.
  assert.equal(h.plays[0].resolved, false);
  assert.equal(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1540); // 1510 + 30
  assert.equal(h.c.frameLoop.nativeTimer.showAdmission, true);
  // The retired obsolete promise cannot block the barrier.
  const barrier = h.c.nativeFrameLoadBarrier();
  if (barrier) await barrier;

  // Strict first-Show ordering (timerLoop 0x6913c strictly now + 10 > deadline).
  h.setClock(1515);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.showAdmission, true, 'early frame before deadline must not admit');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  h.setClock(1530);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.showAdmission, true, '20 ms delta must not admit');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  // First post-Show frame admits at 21 ms and completes despite the obsolete promise.
  h.setClock(1531);
  h.c.frameLoop();
  assert.equal(h.c.frameLoop.nativeTimer.showAdmission, false, '21 ms delta admits first post-Show frame');
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.gameFrame, 1);

  // The subsequent frame also completes.
  h.setClock(1600);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.gameFrame, 2);
});

test('S21-01: visibility-only recovery settles the woken attempt without any gesture', async () => {
  // Native: same mutex 0x653f8..0x65418 and synchronous prepare/start
  // 0x3bc84/0x3bc8a. Becoming visible wakes the suspended attempt; resolving
  // only that attempt (the obsolete Play 1 never settles) must deliver Hide
  // and Show and let frames complete, with no pointerup/click involved.
  const h = fixture();
  h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  h.setClock(1050);
  h.fire('pagehide');
  h.setClock(1060);
  h.fire('pageshow');
  await settle();
  h.frame.retry();
  assert.equal(h.plays.length, 2);
  assert.equal(h.c.frameLoop.nativeInputHold.suspended, false);

  // No gesture: RAFs alone cannot finish while the woken attempt is pending.
  for (let t = 1100; t <= 1400; t += 100) {
    h.setClock(t);
    h.c.frameLoop();
    await settle();
  }
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.events.some(e => e.op === 'hide' || e.op === 'show'), false);

  // Only the woken Play 2 (and Show's own follow-up) settle; Play 1 never does.
  h.setClock(1500);
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  for (let round = 0; round < 3; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
  }
  assert.equal(h.plays[0].resolved, false);
  assert.equal(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1530); // 1500 + 30
  const barrier = h.c.nativeFrameLoadBarrier();
  if (barrier) await barrier;

  h.setClock(1521);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.gameFrame, 1);

  h.setClock(1600);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.gameFrame, 2);
});

test('S21-01: pointerup and click after a suspended Hide/Show coalesce onto one woken attempt', async () => {
  // Native: mutex 0x653f8..0x65418 and prepare/start 0x3bc84/0x3bc8a admit a
  // single logical callback. Suspension is consumed by the visibility wake,
  // so both activation events in one gesture coalesce instead of replacing.
  const h = fixture();
  h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  h.setClock(1050);
  h.fire('pagehide');
  h.setClock(1060);
  h.fire('pageshow');
  await settle();
  h.frame.retry();
  assert.equal(h.plays.length, 2);

  h.setClock(1500);
  h.fire('pointerup');
  await settle();
  assert.equal(h.plays.length, 2);
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.c.frameLoop.nativeInputHold.suspended, false);

  h.fire('click');
  await settle();
  assert.equal(h.plays.length, 2);
  assert.equal(h.frame.busy, true);
  assert.notEqual(h.c.frameLoop.nativeInputHold, null);
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  assert.equal(h.c.audioOwner.snapshot().ok, false);
});

test('S21-01: an admitted timer callback awaiting the barrier completes after the replacement settles', async () => {
  // Native: nativeLoop 0x65354..0x65374 holds midas_mutex around timerLoop
  // 0x65360, whose callback enters at 0x691ec and returns only after
  // AudioBridge.playMusic prepared 0x3bc84 and started 0x3bc8a the clip.
  // The port models that preparation asynchronously; a callback that already
  // subscribed to the barrier before Hide must continue when the active
  // replacement settles instead of waiting forever on the abandoned play().
  const h = fixture();
  h.c.titleMenu.state.view = 'title';
  h.c.titleMenu.completeTitleDismiss = () => { h.c.titleMenu.state.view = 'main'; };
  h.c.refreshTitleMount = () => {};
  h.c.syncChrome = () => {};
  h.c.pendingNativeTitleDismiss = { menu: h.c.titleMenu, request: 7 };
  vm.runInContext(fnSource('nativeTitleDismissOwnsInput') + '\n'
    + fnSource('processNativeTitleDismiss'), h.c);
  h.setClock(1050);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'the timer callback is inside PlayBgmSound');
  assert.equal(h.c.gameFrame, 1);

  // Hide and Show while the cold clip is preparing. Show wakes the suspended
  // attempt as Play 2; the admitted callback still awaits the original Play 1.
  h.setClock(1060);
  h.fire('pagehide');
  h.setClock(1070);
  h.fire('pageshow');
  await settle();
  assert.equal(h.plays.length, 2, 'Show replaces the suspended attempt');
  assert.equal(h.events.some(e => e.op === 'hide' || e.op === 'show'), false);

  // Play 1 never settles. Play 2 and the Show ResumeSound follow-up do.
  h.setClock(1500);
  for (let round = 0; round < 4; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
  }
  assert.equal(h.plays[0].resolved, false, 'the abandoned attempt stays pending');
  assert.ok(!h.c.frameLoop.nativeInputHold);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false,
    'the callback subscribed at 1050 completes after the active replacement');
  assert.equal(h.events.some(e => e.op === 'hide'), true, 'Hide was delivered');
  assert.equal(h.events.some(e => e.op === 'show'), true, 'Show was delivered');

  // Subsequent timer frames complete as well.
  const frameBefore = h.c.gameFrame;
  h.setClock(1560);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.ok(h.c.gameFrame > frameBefore, 'the next Process advances the title frame');
});

test('S21-01: an input callback barrier already subscribed before Hide settles after the replacement', async () => {
  // nativeKeyHandleEvent 0x653f8..0x65418 holds midas_mutex across the whole
  // guest callback, so the callback's own promise cannot outlive the clip it
  // started. The port returns the media attempt's logical task; an already
  // subscribed caller must follow the replacement, not the abandoned play().
  const h = fixture();
  let settled = false;
  const task = h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  task.then(() => { settled = true; }, () => { settled = true; });
  h.setClock(1050);
  h.fire('pagehide');
  h.setClock(1060);
  h.fire('pageshow');
  await settle();
  assert.equal(h.plays.length, 2, 'Show replaces the suspended attempt');

  h.setClock(1500);
  for (let round = 0; round < 3; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
  }
  assert.equal(h.plays[0].resolved, false, 'the abandoned attempt stays pending');
  assert.equal(settled, true, 'the already-subscribed input barrier follows the replacement');
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeInputHold, null);
});

test('S21-01: a synchronous retry failure retires the held obsolete attempt', async () => {
  // Native: PlayBgmSound 0x5c6c4 returns only after AudioBridge.playMusic
  // 0x3bc84/0x3bc8a; a failed start is still a completed attempt, so the
  // input callback's mutex hold (0x653f8..0x65418) cannot stay attached to a
  // play() promise that no longer belongs to the current clip.
  const h = fixture({ synchronousRetryFailure: true });
  h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
  assert.equal(h.plays.length, 1);
  h.setClock(1050);
  h.fire('pagehide');
  h.setClock(1060);
  h.fire('pageshow');
  await settle();
  h.frame.retry();
  h.setClock(1600);
  h.c.frameLoop();
  await settle();

  assert.equal(h.events.some(e => e.op === 'play-throw'), true);
  assert.equal(h.plays.length, 1, 'the synchronous failure created no new preparation');
  assert.equal(h.plays[0].resolved, false);
  assert.equal(h.c.frameLoop.nativeInputHold, null, 'the obsolete hold is retired');
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});

test('S21-01: title NullShow completes while its held resume settles asynchronously', async () => {
  // Native: the main menu installs MainFrame_Null 0x4d974 for the Show slot
  // (MenuFrame_SetElementFunc 0x51f20 passes it as the 6th
  // MainFrame_ElementAt 0x4da70 argument, stored to nBASE_ShowNotify at
  // 0x4dac8 and dispatched at MainFrame_ShowNotify 0x4e260), so owner Show
  // performs no SM_PlayBg; TitleFrame_ShowNotify 0x5dd20 only clears a flag
  // and TitleFrame's Show slot holds it (TitleFrame_SetElementFunc 0x5dd80
  // stores GOT 0x7701c -> 0x5dd20 as Show; Hide holds
  // MainFrame_HideNotifySM 0x4e230, stop-only). Hide stops and releases
  // the player first
  // (MainFrame_HideNotify 0x4e2e0 -> Stop 0x5c644 -> StopBgmSound 0x5c5e4 ->
  // AudioBridge.stopMusic 0x3bf1c), so the trailing ResumeSound 0x5c3c8 finds
  // no live player and returns -1 (AudioBridge.resumeMusic 0x3be9c starts at
  // 0x3bec2 only for a live matching handle). Only GameFrame 0x3d750,
  // EventMgr SM 0x4e22c and MiniGame 1/3/4/5/6 0x53b44 block Show in
  // SM_PlayBg. A B95 held resume started by a title Show therefore plays in
  // place but must not park Show, the timer, the frame or GL input behind
  // its asynchronous settlement.
  const h = fixture();
  h.c.titleMenu.state.view = 'title';
  h.c.titleMenu.completeTitleDismiss = () => { h.c.titleMenu.state.view = 'main'; };
  h.c.refreshTitleMount = () => {};
  h.c.syncChrome = () => {};
  h.c.pendingNativeTitleDismiss = { menu: h.c.titleMenu, request: 7 };
  vm.runInContext(fnSource('nativeTitleDismissOwnsInput') + '\n'
    + fnSource('processNativeTitleDismiss'), h.c);
  h.setClock(1050);
  h.c.frameLoop();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  assert.equal(h.c.gameFrame, 1);
  assert.equal(h.plays.length, 1);

  // Hide and Show while the cold clip prepares; the visibility wake replaces
  // the suspended attempt with Play 2 and Play 1 never settles.
  h.setClock(1060);
  h.fire('pagehide');
  h.setClock(1070);
  h.fire('pageshow');
  await settle();
  assert.equal(h.plays.length, 2);
  assert.equal(h.events.some(e => e.op === 'hide' || e.op === 'show'), false);

  // Only the active Play 2 resolves. The admitted callback completes and the
  // queued Hides deliver, hold-pausing the now-playing clip.
  h.setClock(1500);
  h.plays[1].resolve();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.events.some(e => e.op === 'hide'), true);
  assert.equal(h.c.audioOwner.snapshot().held, true);

  // Show delivery starts the held resume in place (Play 3) yet completes
  // without waiting for it: timer, frame and GL input stay free.
  h.setClock(1521);
  h.c.frameLoop();
  await settle();
  assert.equal(h.plays.length, 3, 'Show resumes the held clip in place');
  assert.equal(h.plays[2].resolved, false, 'the resume has not settled');
  assert.equal(h.events.some(e => e.op === 'show'), true, 'Show was delivered');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false,
    'a Null-audio Show must not park the timer behind its resume');
  assert.equal(h.frame.busy, false,
    'a Null-audio Show must not hold the frame behind its resume');

  // Subsequent frames admit and advance while the resume is still pending.
  const frameBefore = h.c.gameFrame;
  for (let t = 1571; t <= 2021; t += 50) {
    h.setClock(t);
    h.c.frameLoop();
    await settle();
  }
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.ok(h.c.gameFrame > frameBefore, 'later Processes run during the pending resume');
  assert.equal(h.plays[0].resolved, false, 'the abandoned attempt stays pending');

  // The resume still settles asynchronously to a playing clip (B95 kept).
  h.plays[2].resolve();
  await settle();
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.c.audioOwner.snapshot().pending, false);
});
