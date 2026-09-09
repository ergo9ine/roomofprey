// MainActivity$GameSurface.pauseGuestForActivity (classes.dex:0x3d1a4) runs
// cancelActiveTouches at 0x3d1b4, sets activityPauseRequested=1 at 0x3d1bc,
// and queues the pause lambda at 0x3d1ca. lambda$queueKey$2 (classes.dex:0x3cea8)
// reads activityPauseRequested at 0x3ced0 and returns immediately without
// dispatching NativeBridge.key (0x3ceda). When an audio-start key callback
// (such as NetMenu_KeyPressed 0x5939c -> MenuFrame_SetElementFunc 0x51ee4
// preparing BG08 at 0x51f24/0x51f30 via AudioBridge.playMusic MediaPlayer.prepare
// 0x3bc84) holds the bridge mutex, any waiting key runnable queued behind it
// must observe activityPauseRequested=1 and be discarded before HideNotify runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { fnSource } from './helpers/host-input-source.js';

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

test('S21-02: onAppHidden sets pause request and queues hide before releasing audio input hold', () => {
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

  ctx.onAppHidden(() => { executed.push('hide'); });

  // Native DEX 0x3d1bc / S21-01: activityPauseRequested is set, but guest Hide
  // is deferred while nativeInputHold is active (audio prepare in progress).
  assert.deepEqual(executed, []);
  assert.equal(frame.pauseRequested, true);
  assert.equal(frame.guestPaused, false);
  assert.notEqual(frameLoop.nativeInputHold, null);

  // When audio prepare finishes: queued key sees pauseRequested=true and is dropped;
  // hide then executes.
  frame.finish(holdOwner);
  ctx.releaseNativeInputHold();
  assert.deepEqual(executed, ['hide']);
  assert.equal(frame.guestPaused, true);
  assert.equal(frameLoop.nativeInputHold, null);
});

test('S21-02: pagehide listener drops queued audio-blocked keys before delivering hide', () => {
  const frame = createBusyFrame();
  const holdOwner = frame.begin();
  const frameLoop = Object.assign(() => {}, {
    nativeInputHold: { frame, owner: holdOwner },
    nativeTimer: null,
  });

  const executed = [];
  frame.input('key', () => { executed.push('key'); });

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
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm: () => {} },
    document: doc,
    window: win,
    frameLoop,
    pauseTimerForAppHide: () => {},
    resumeTimerAfterAppShow: () => {},
    desiredTrackKey: () => null,
    ensureTrack: () => {},
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => null,
  });

  vm.runInContext(fnSource('releaseNativeInputHold'), ctx);
  vm.runInContext(lifecycleBlockSource(), ctx);

  assert.ok(Array.isArray(listeners.pagehide) && listeners.pagehide.length > 0);
  for (const fn of listeners.pagehide) fn();

  // Native DEX 0x3d1bc / S21-01: activityPauseRequested is set, but guest Hide
  // is deferred while nativeInputHold is active.
  assert.deepEqual(executed, []);
  assert.equal(frame.pauseRequested, true);
  assert.equal(frame.guestPaused, false);
  assert.notEqual(frameLoop.nativeInputHold, null);

  // When audio prepare finishes: queued key runnable observes activityPauseRequested=1
  // and drops without executing. Hide is then delivered.
  frame.finish(holdOwner);
  ctx.releaseNativeInputHold();
  assert.deepEqual(executed, []);
  assert.equal(frame.pauseRequested, true);
  assert.equal(frame.guestPaused, true);
  assert.equal(frameLoop.nativeInputHold, null);
});

test('S21-02: title-menu selection does not advance to exit when pagehide interrupts audio prepare', () => {
  const menu = createNativeTitleMenu({
    createdAt: 0, now: () => 1000, hasCheckpoint: false, endings: [],
    deferTitleDismiss: true, getProcessFrame: () => 0,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.completeTitleDismiss();

  // Move selection to ranking row (3)
  menu.pressKey('down');
  menu.pressKey('down');
  menu.pressKey('down');
  assert.equal(menu.state.mainSelected, 3, 'initial selection at ranking row');

  const frame = createBusyFrame();
  const holdOwner = frame.begin();
  const frameLoop = Object.assign(() => {}, {
    nativeInputHold: { frame, owner: holdOwner },
    nativeTimer: null,
  });

  // Player presses DOWN while audio prepare holds the input lock
  frame.input('key', () => {
    menu.pressKey('down');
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
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm: () => {} },
    document: doc,
    window: win,
    frameLoop,
    pauseTimerForAppHide: () => {},
    resumeTimerAfterAppShow: () => {},
    desiredTrackKey: () => null,
    ensureTrack: () => {},
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => null,
  });

  vm.runInContext(fnSource('releaseNativeInputHold'), ctx);
  vm.runInContext(lifecycleBlockSource(), ctx);

  for (const fn of listeners.pagehide) fn();

  // At base commit, releaseNativeInputHold ran first, so the queued DOWN key
  // executed before hide and advanced mainSelected from 3 to 4 (exit row).
  // Native rule drops the key: selection remains 3.
  assert.equal(menu.state.mainSelected, 3, 'selection stays at ranking row (3), not exit row (4)');

  // Finish hold to complete lifecycle: key was dropped, selection remains 3.
  frame.finish(holdOwner);
  ctx.releaseNativeInputHold();
  assert.equal(menu.state.mainSelected, 3, 'selection stays at ranking row (3) after hold finishes');
});
