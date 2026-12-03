// Consolidated unit suite (15 source files): tests/unit/rop1/rop1-host-input-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { minimapAddress } from '../../../src/game/minimap.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/game/native-choice-host.js';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { cycleUseItem, discardPopupArmedTuple, dismissAcquisition, inspectAt, inspectItem, isRoomIdle, movePlayerCursor, openTransferSlot, restorePopupArmedTuple, savePopupArmedTuple, transferItemTo, unlockedCharacters } from '../../../src/game/player-actions.js';
import { createProfile, importProfile } from '../../../src/game/profile.js';
import * as registry from '../../../src/game/registry.js';
import { insertItem, setSwitchChar, setSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { createMiniGame, createMiniGameController } from '../../../src/minigames/index.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { describeCommonNoticeDraw, paintCommonNotice } from '../../../src/render/native-common-notice.js';
import * as cursorModule from '../../../src/render/native-cursor.js';
import { hitTestHudBottom, planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { Renderer } from '../../../src/render/renderer.js';
import * as rendererModule from '../../../src/render/renderer.js';
import { overlayForSnapshot } from '../../../src/render/scene.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { bgmAudio, groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import * as catalogModule from '../../../src/resources/catalogs.js';
import { INITIAL_BG_RESOLUTION, resolveInitialBg } from '../../../src/resources/maps.js';
import { directionParts, loadSprites } from '../../../src/resources/sprites.js';
import { canSaveAt, fingerprintOf, peekSave, QUICK_SLOT, saveGame, slotKey } from '../../../src/storage/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary } from '../../../src/ui/gesture-gate.js';
import { acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid } from '../../../src/ui/native-acquisition.js';
import { createNativeMenu, inCancel, inOverviewContent, mountNativeMenuLayer, overviewTabAt, popupAt, resolveMenuAction, slotAt } from '../../../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import { quickSaveHashKeyRoute, quickSaveKeyDecision } from '../../../src/ui/native-quicksave.js';
import * as quick from '../../../src/ui/native-quicksave.js';
import { scrollBarHalfRects } from '../../../src/ui/native-secondary-menu.js';
import * as secondaryModel from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu, isEditingTarget, isNativeActivatableTarget, keyForEvent } from '../../../src/ui/native-title-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadDialogueChoiceModules } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { catalogCharacterData, extractRoomHost, makeRecordingRenderer, makeRoomHost as __imp_0_makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { exprSource, fnSource, hostContext, installHostInputState, listenerSource, loadFunctions } from '../../helpers/host-input-source.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { settle as __imp_1_settle } from '../../helpers/s07-host.js';
import { followupBrowser } from '../../helpers/s08-followup-browser.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s21-01-hide-music-prepare.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-01-hide-music-prepare", async () => {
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

function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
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
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-01-show-replacement.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-01-show-replacement", async () => {
// Native evidence (libroomofprey1.arm32 & classes.dex):
// - MainFrame_ShowNotify 0x4e234 calls the installed owner Show at 0x4e260,
//   then MyTimer_setTimer 0x56818 at 0x4e264, then tail-calls ResumeSound
//   0x5c3c8 at 0x4e280.
// - GameFrame_ShowNotify 0x3d748 calls SM_PlayBg(1) at 0x3d750, then
//   PlaytimePause(0) at 0x3d758 and TimerPause(0) at 0x3d764.
// - MiniGame_ShowNotify 0x53b08 returns immediately for IDs 0/2 (bxne lr at
//   0x53b3c) and calls SM_PlayBg at 0x53b44 for IDs 1/3/4/5/6.
// - TitleFrame_ShowNotify 0x5dd20 only clears a flag (no SM_PlayBg);
//   TitleFrame_SetElementFunc 0x5dd80 stores GOT 0x7701c -> 0x5dd20 as Show,
//   MainFrame_HideNotifySM 0x4e230 (stop) as Hide.
// - AudioBridge.playMusic (classes.dex 0x3bbd4) runs MediaPlayer.prepare at
//   0x3bc84 and start at 0x3bc8a synchronously before returning at 0x3bc90.
//   The owner Show completes after that current call, never behind an
//   abandoned browser promise.
//
// S21-01 defect (second Hide/Show while a non-Null Show is delivering):
// The inner Show subscribed to its own raw play() promise. A later
// visibility wake replaced that suspended attempt, but the already-waiting
// Show kept awaiting the obsolete promise: audio ok/pending settled while
// frame.busy and nativeTimer.busy stayed true, queued Hide/Show never
// delivered and input/frames stalled. Resolving the obsolete promise first
// instead delivered too early while the replacement was still pending.
// Fix: the Show queues its own media for a replacement-aware logical task,
// so it follows the active attempt (success, async failure and sync throw)
// while a stale settlement stays ignored. Non-Null owners keep waiting;
// Null/mini0/mini2 stay exempt.

function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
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

function exportLifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = ast.body.find(n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"));
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const settle = async () => { for (let i = 0; i < 48; i += 1) await Promise.resolve(); };

function roomFixture({ view = 'main', screen = 'game', wait = null, failAttempt = 0 } = {}) {
  let clock = 1000;
  const listeners = {};
  const events = [];
  const plays = [];
  const players = [];
  const addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const frame = createBusyFrame();
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    screen,
    request: 7,
    titleMenu: { state: { view } },
    rankingOverlay: null,
    exitOverlay: null,
    session: screen === 'game' ? { wait, gamePack: { id: 1 }, snapshot() { return { wait: this.wait }; } } : null,
    secondary: null,
    mg: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    manifest: {},
    bgmAudio: () => ({ src: 'bgm8.ogg' }),
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    gate: { isCurrent: t => t === 7 },
    notify(message) { events.push({ op: 'notice', message }); },
    reportError(error) { throw error; },
    requestAnimationFrame() {},
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { addEventListener },
    pack1HostBoundary: { flush() { events.push({ op: 'flush' }); } },
    pack1MinigameTrackKey: () => null,
    appHidden: false,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    nativeTitleDismissOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    gameFrame: 0,
    titleMount: null,
    paintTitleMenuOverlay: () => {},
    refreshTitleMount() {},
    syncChrome() {},
    nativeMenu: { isOpen: () => false },
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
  });
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'titleTrackKeyForView', 'desiredTrackKey',
    'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'awaitNativeFrameLoad',
    'nativeFrameLoadOwner', 'queueNativeBgmPrepare', 'frameLoop', 'nextTickAnchor',
    'releaseNativeInputHold', 'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide',
    'resumeTimerAfterAppShow', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  ];
  vm.runInContext(names.map(name => fnSource(name)).join('\n'), c);
  const pause = c.pauseTimerForAppHide;
  const resume = c.resumeTimerAfterAppShow;
  c.pauseTimerForAppHide = () => { events.push({ op: 'hide', clock }); return pause(); };
  c.resumeTimerAfterAppShow = () => { events.push({ op: 'show', clock }); return resume(); };
  vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  c.audioOwner = c.createAudioOwner({
    notify(message) { events.push({ op: 'notice', message }); },
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 17,
        readyState: 4,
        paused: true,
        loop: false,
        play() {
          const n = plays.length + 1;
          if (n === failAttempt) {
            events.push({ op: 'play-throw', clock });
            throw new Error('controlled sync failure');
          }
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const p = { promise, reject, resolved: false, rejected: false, resolve() { p.resolved = true; resolve(); } };
          plays.push(p);
          players.push(player);
          events.push({ op: 'play', clock, n });
          return promise;
        },
        pause() { this.paused = true; events.push({ op: 'pause-media', clock }); },
        removeAttribute() {},
        load() {},
      };
      return player;
    },
  });
  c.frameLoop.nativeTimer = { epoch: 0, period: 50, deadline: 1050, busy: false };
  vm.runInContext(lifecycleBlockSource(), c);
  vm.runInContext(exportLifecycleBlockSource(), c);
  return {
    c,
    frame,
    plays,
    events,
    setClock(t) { clock = t; },
    fire(type) {
      for (const fn of listeners[type] ?? []) fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    },
    hide(t) { clock = t; this.fire('pagehide'); },
    show(t) { clock = t; this.fire('pageshow'); frame.retry(); },
    snapshot() {
      return {
        clock,
        busy: frame.busy,
        timerBusy: c.frameLoop.nativeTimer.busy,
        guestPaused: frame.guestPaused,
        deadline: c.frameLoop.nativeTimer.deadline,
        frames: c.gameFrame,
        ok: c.audioOwner.snapshot().ok,
        pending: c.audioOwner.snapshot().pending,
        plays: plays.length,
      };
    },
  };
}

async function startRoomSecondShow(h) {
  // Play1 succeeds; room Hide1800/Show2000 starts retained Play2 and holds
  // Show; Hide2010/Show2020 replaces suspended Play2 with Play3.
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.hide(1800);
  h.show(2000);
  await settle();
  assert.equal(h.plays.length, 2);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  h.hide(2010);
  h.show(2020);
  await settle();
  return h.snapshot();
}

test('S21-01: already-delivering room Show completes when its replacement succeeds, then the queued Show follows its own Play4', async () => {
  // Native: GameFrame_ShowNotify 0x3d750 runs SM_PlayBg synchronously and
  // MainFrame_ShowNotify 0x4e260 completes after it at 0x4e264. The browser
  // Play2 suspended across Hide never settles; the already-waiting Show must
  // follow the active Play3, then the queued Hide/Show delivers and its own
  // Play4 settles. Play2 stays pending forever.
  const h = roomFixture();
  await startRoomSecondShow(h);
  assert.equal(h.plays.length, 3);

  h.setClock(2500);
  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  // Show1 followed Play3: its Hides/Shows delivered and the queued second
  // Show started its own Play4 and waits for it.
  assert.equal(h.plays.length, 4);
  assert.equal(h.events.filter(e => e.op === 'show').length >= 2, true);
  assert.equal(h.events.filter(e => e.op === 'hide').length >= 4, true);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);

  h.setClock(2600);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false, 'obsolete Play2 never settles');
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1, 'queued GL input delivers after both Shows complete');
});

test('S21-01: stale obsolete success does not advance an already-delivering Show', async () => {
  // Native: the owner Show at 0x4e260 blocks on its current synchronous
  // playMusic call (prepare 0x3bc84/start 0x3bc8a), not on an abandoned
  // attempt. Resolving Play2 while Play3 is pending must not deliver
  // Hide/Show, must not start Play4 and must keep the timer held.
  const h = roomFixture();
  await startRoomSecondShow(h);
  h.setClock(2500);
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 3, 'no Play4 while the active replacement is pending');
  assert.equal(h.events.some(e => e.op === 'show' && e.clock === 2500), false);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  assert.equal(h.c.audioOwner.snapshot().pending, true);

  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 4);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});

test('S21-01: already-delivering Show completes when its replacement fails asynchronously', async () => {
  // Native: a failed playMusic start still returns to the owner Show at
  // 0x4e260, which completes at 0x4e264. The port surfaces the failure with
  // a notice and releases the timer/frame; the failed clip is not live, so
  // the queued second Show completes without starting Play4.
  const h = roomFixture();
  await startRoomSecondShow(h);
  h.setClock(2500);
  h.plays[2].reject(new Error('controlled async failure'));
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.plays.length, 3, 'failed audio is not live: no Play4');
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.events.some(e => e.op === 'show'), true);
  assert.equal(h.events.some(e => e.op === 'hide'), true);
  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1);
});

test('S21-01: already-delivering Show completes when its replacement throws synchronously', async () => {
  // Native: playMusic prepare/start 0x3bc84/0x3bc8a run inside the JNI call;
  // a synchronous throw still completes the attempt, so the waiting Show at
  // 0x4e260 must retire its obsolete subscription instead of hanging on it.
  const h = roomFixture({ failAttempt: 3 });
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.hide(1800);
  h.show(2000);
  await settle();
  assert.equal(h.plays.length, 2);
  h.hide(2010);
  h.show(2020);
  await settle();
  assert.equal(h.events.some(e => e.op === 'play-throw'), true);
  assert.equal(h.plays.length, 2, 'the sync throw creates no new preparation');
  h.setClock(2500);
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1);
});

test('S21-01: ending-gallery Show follows its replacement across a second Hide/Show', async () => {
  // Native: KeywordMenu_OnMsgOpen 0x4cec4 installs MainFrame_ShowNotifySM
  // 0x4e228, which starts SM_PlayBg(1); its timer arms at 0x4e264 only after
  // the owner callback completes. Same suspended-replacement rule as the
  // room owner, plus later title frames advance.
  const h = roomFixture({ screen: 'title', view: 'endings' });
  await startRoomSecondShow(h);
  assert.equal(h.plays.length, 3);
  h.setClock(2500);
  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 4);
  h.setClock(2600);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  const frames = h.c.gameFrame;
  for (let t = 2650; t <= 2850; t += 50) {
    h.setClock(t);
    h.c.frameLoop();
    await settle();
  }
  assert.ok(h.c.gameFrame > frames, 'later title Processes run after both Shows complete');
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-02-hide-input-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-02-hide-input-hold", async () => {
// MainActivity$GameSurface.pauseGuestForActivity (classes.dex:0x3d1a4) runs
// cancelActiveTouches at 0x3d1b4, sets activityPauseRequested=1 at 0x3d1bc,
// and queues the pause lambda at 0x3d1ca. lambda$queueKey$2 (classes.dex:0x3cea8)
// reads activityPauseRequested at 0x3ced0 and returns immediately without
// dispatching NativeBridge.key (0x3ceda). When an audio-start key callback
// (such as NetMenu_KeyPressed 0x5939c -> MenuFrame_SetElementFunc 0x51ee4
// preparing BG08 at 0x51f24/0x51f30 via AudioBridge.playMusic MediaPlayer.prepare
// 0x3bc84) holds the bridge mutex, any waiting key runnable queued behind it
// must observe activityPauseRequested=1 and be discarded before HideNotify runs.

function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-05-c0-bg-bgm-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-05-c0-bg-bgm-order", async () => {
// S21-05: Native LoadFrame_Finalize 0x4d5fc (0x4d690 -> onMsgMapLoaded 0x3c004)
// invokes EventMgr_onMsgMapEvent 0x397c4, which executes EventMgr_checkAndDoEvent
// at 0x397d0 synchronously BEFORE 0x397f4 SM_CheckReloadBg, 0x3980c
// SM_loadBgSoundClip, and 0x39814 SM_PlayBg. Inside C0, EventMgr_onConditions
// 0x38cc8 condition 4 (0x38e3c getSwitchEvent -> 0x38fd0..0x38fd4
// Map_changeMapImg 0x4eff0 -> 0x4f014 DM_DestroyImage, 0x4f058 DM_LoadImage)
// and C0's initial EventMgr_onFunctions 0x388a0 tick (opcode 26 at 0x38ae4 ->
// Map_changeMapImg 0x4eff0; opcodes 17/36 -> EventMgr_loadImage 0x369e4 ->
// 0x36a2c DM_LoadImage; opcode 15 -> EventMgr_setEffectImage 0x36b60 ->
// EventMgr_loadSprite 0x3676c -> SS_LoadSprite 0x5dacc: id 0 at 0x5db50..0x5db74
// Gbm_CreateGbmData 0x3f4dc for s/RMES0, nonzero id at 0x5db64 -> 0x5db30..0x5db38
// -> SS_LoadSpriteImage 0x5d5fc -> MI_LoadImageAll 0x52400 for s/RMES<id>;
// opcode 35 -> EventMgr_loadFace 0x36800 -> 0x36880
// SS_LoadSprite) complete all synchronous image loads before destination BGM
// is loaded and started.

const manifestJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'),
);
const spritesJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'),
);
const manifest = loadManifest(manifestJson, { base: '/' });

function buildImageDimensions() {
  const dims = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) dims[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[initialId] === undefined && dims[rule.raw] !== undefined) {
      dims[initialId] = { ...dims[rule.raw] };
    }
  }
  return dims;
}

function advanceSessionToIdle(session, maxSteps = 200) {
  for (let i = 0; i < maxSteps; i++) {
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (isRoomIdle(snap)) return snap;
    if (snap.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (snap.wait === 'popup') {
      session.dismissPopup(snap.popup?.type ?? 0);
    } else {
      session.didRender();
      session.tick();
    }
    session.drainEffects();
  }
  throw new Error(`session did not reach idle: wait=${session.wait}`);
}

function buildShippedCorridorCheckpoint() {
  const imageDimensions = buildImageDimensions();
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson,
    spritesJson,
    imageDimensions,
  });
  session.enterMap(2);
  session.drainEffects();
  advanceSessionToIdle(session);
  // Shipped map 2 C0 installs zone 4 at (160, 126, 12, 18) -> event 4;
  // C4 selects F13 when event 14 and event 13 are clear, setting bgImage 6,
  // event 14 = 1 (F13 opcode 55), and event 13 = 1 before retiring to idle.
  const hit = inspectAt(session, { x: 166, y: 135 }, session.snapshot(), session.mapsById.get(2));
  assert.equal(hit.dispatched, true);
  assert.equal(hit.hit?.eventId, 4);
  session.drainEffects();
  const snap = advanceSessionToIdle(session);
  assert.equal(snap.mapId, 2);
  assert.equal(snap.bgImageId, 6, 'shipped C4 -> F13 swaps map 2 background to 6');
  const storage = new Map();
  const fakeStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, val) => storage.set(key, String(val)),
    removeItem: key => storage.delete(key),
  };
  saveGame(fakeStorage, QUICK_SLOT, session, {
    fingerprint: fingerprintOf(manifestJson),
    timerRemainingMs: 0,
    playtimeMs: 12000,
    mapTitle: '5층 복도',
  });
  const key = slotKey(QUICK_SLOT);
  const raw = fakeStorage.getItem(key);
  assert.ok(raw, 'checkpoint stored');
  return { key, raw };
}

const c0Probe = `
globalThis.s21C0Events = [];
{
  const origPlay = globalThis.HTMLMediaElement.prototype.play;
  globalThis.HTMLMediaElement.prototype.play = function playPatched(...args) {
    const src = this.currentSrc || this.src || '';
    globalThis.s21C0Events.push({ kind: 'bgm-play', src });
    return origPlay.apply(this, args);
  };
}
globalThis.s21C0State = () => ({
  ...globalThis.s21App.snapshot(),
  titleView: titleMenu?.state?.view ?? null,
  processFrame: gameFrame,
  mapId: session?.snapshot?.()?.mapId ?? null,
  bgImageId: session?.snapshot?.()?.bgImageId ?? null,
  playingBgmKey,
  events: globalThis.s21C0Events.slice(),
});
`;

test('S21-05: cold Continue into shipped map 2 (복도) waits for C0 condition-4 background 6 before starting BGM 2', async t => {
  const checkpoint = buildShippedCorridorCheckpoint();
  const bg2Path = new URL(singleImage(manifest, 'mt/_IMG_M_02').src, 'http://s21-app.test').pathname;
  const bg6Path = new URL(singleImage(manifest, 'mt/_IMG_M_06').src, 'http://s21-app.test').pathname;
  const bgm2File = bgmAudio(manifest, 2).src.split('/').pop();

  const h = await appBrowser(t, { holdBoot: true, extraProbe: c0Probe });
  const page = h.page;
  await page.evaluate(([k, v]) => globalThis.localStorage.setItem(k, v), [checkpoint.key, checkpoint.raw]);

  let releaseBg6;
  const bg6Gate = new Promise(resolve => { releaseBg6 = resolve; });
  t.after(() => releaseBg6());
  let bg6Held = false;
  await page.route('http://s21-app.test/assets/images/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    await page.evaluate(p => globalThis.s21C0Events.push({ kind: 'img-req', path: p }), pathname);
    if (pathname === bg6Path) {
      bg6Held = true;
      await bg6Gate;
    }
    await route.fallback();
  });

  h.releaseBoot();
  // Advance through splash and the first 11 title frames so TitleFrame_KeyPressed opens.
  let st;
  do {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21C0State());
    assert.equal(st.halt, false);
  } while (st.screen === 'splash' || st.processFrame <= 10);
  assert.equal(st.screen, 'title');
  assert.equal(st.titleView, 'title');

  // Genuine Enter keys through title -> main -> new (이어하기) -> confirm -> Continue.
  await page.keyboard.press('Enter');
  await h.pump(2);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'main');

  await page.keyboard.press('Enter');
  await h.pump(1);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'new');

  await page.keyboard.press('Enter');
  await h.pump(1);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'confirm');

  await page.evaluate(() => { globalThis.s21C0Events.length = 0; });
  await page.keyboard.press('Enter');
  // Pump one due frame to run processNativeTitleContinue -> loadFromSlot -> gameStep,
  // without waiting for busy to clear yet because mt/_IMG_M_06 is held in flight.
  await page.evaluate(() => globalThis.s21App.pump());
  await page.waitForFunction(() => {
    const evs = globalThis.s21C0Events ?? [];
    return evs.some(e => e.kind === 'img-req') || evs.some(e => e.kind === 'bgm-play');
  }, undefined, { polling: 10 });
  // Give async header-image decode and microtasks time to settle while bg6 remains held.
  await page.waitForTimeout(120);

  const duringHold = await page.evaluate(() => globalThis.s21C0State());
  const bgmPlaysDuringHold = duringHold.events.filter(
    e => e.kind === 'bgm-play' && e.src.includes(bgm2File),
  );
  const reqPathsDuringHold = duringHold.events
    .filter(e => e.kind === 'img-req')
    .map(e => e.path);

  assert.equal(bg6Held, true, 'C0 condition 4 must request mt/_IMG_M_06 during the Continue loader barrier');
  assert.ok(reqPathsDuringHold.includes(bg2Path), 'header mt/_IMG_M_02 requested first');
  assert.ok(reqPathsDuringHold.includes(bg6Path), 'C0 condition-4 mt/_IMG_M_06 requested before BGM 2');
  assert.deepEqual(bgmPlaysDuringHold, [],
    'BGM 2 cannot start while C0 condition-4 mt/_IMG_M_06 is still loading');
  assert.equal(duringHold.busy, true, 'loader frame stays busy until C0 background load finishes');

  releaseBg6();
  await page.waitForFunction(() => !globalThis.s21C0State().busy, undefined, { polling: 10 });
  await h.pump(2);
  const after = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(after.halt, false);
  assert.equal(after.mapId, 2);
  assert.equal(after.bgImageId, 6);
  const bg6ReqIdx = after.events.findIndex(e => e.kind === 'img-req' && e.path === bg6Path);
  const bgm2PlayIdx = after.events.findIndex(e => e.kind === 'bgm-play' && e.src.includes(bgm2File));
  assert.ok(bg6ReqIdx >= 0 && bgm2PlayIdx > bg6ReqIdx,
    'BGM 2 play occurs strictly after C0 condition-4 mt/_IMG_M_06 load');
  assert.deepEqual(h.errors, []);
});

test('S21-05: C0 condition 4 and initial-tick image/sprite opcodes hold entry BGM in Pack 1 while leaving Pack 2 unchanged', async () => {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey',
    'bgRecordName', 'roomFloorForMap',
  ];
  const functions = extractHostFunctions(source, names).source;

  // Map 2 (same floor 5 as map 0): condition 4 swaps bg to 6 when event 14 == 1;
  // C0 function 1 also runs opcode 26 (1a 07 -> mt/_IMG_M_07) and opcode 36 closeup 0 (24 00 00 -> u/RPU0).
  const testMaps = [
    {
      id: 0, musicId: 0, imageId: 0, floor: '5층', name: 'start',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 37 0e 01 = opcode 55 setting event 14 = 1
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '370e01' }] },
      strings: { entries: [] },
    },
    {
      id: 2, musicId: 2, imageId: 2, floor: '5층', name: 'corridor-c0',
      sprites: [], doors: [], spriteResources: [],
      // fa 0e 06 = condition 4 (event 14 -> bg 6), then select function 1 (01)
      conditions: { chunks: [{ id: 0, hex: 'fa0e0601' }] },
      // 1a 07 = opcode 26 mapImage 7; 24 00 00 = opcode 36 closeup 0 text 0
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1a07240000' }] },
      strings: { entries: [{ id: 0, text: '복도 단서' }] },
    },
  ];
  const maps = new Map(testMaps.map(m => [m.id, m]));
  const imageDimensions = { 0: { w: 240, h: 206 }, 2: { w: 240, h: 206 }, 6: { w: 240, h: 206 }, 7: { w: 240, h: 206 } };
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: { maps: testMaps },
    spritesJson,
    imageDimensions,
  });
  let now = 100000;
  const calls = [];
  const pending = [];
  const noop = () => {};
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, isRoomIdle, minimapAddress, nativeMinimapFloor: 5,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: noop,
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderer: {
      loadImage(url, format, options) {
        calls.push({ op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['preflightNativeMapLoad', 'queueNativeFrameLoad', 'nativeFrameLoadBarrier',
    'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    vm.runInContext(fnSource(name), c);
  }
  c.audioOwner = c.createAudioOwner({
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() { this.paused = false; calls.push({ op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseMatching = async predicate => {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (predicate(pending[i].url)) {
        const [{ resolve }] = pending.splice(i, 1);
        resolve({ width: 1, height: 1 });
      }
    }
    await flush();
  };

  session.enterMap(0);
  c.processEffects(session.drainEffects(), 1);
  await releaseMatching(() => true);
  calls.length = 0;

  session.enterMap(2);
  c.processEffects(session.drainEffects(), 1);
  assert.equal(session.error, null);

  const bg2 = singleImage(manifest, 'mt/_IMG_M_02').src;
  const bg6 = singleImage(manifest, 'mt/_IMG_M_06').src;
  const bg7 = singleImage(manifest, 'mt/_IMG_M_07').src;
  const rpu0 = singleImage(manifest, 'u/RPU0').src;
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg2, bg6, bg7, rpu0],
    'header bg2, condition-4 bg6, opcode-26 bg7, and C0 closeup u/RPU0 all join the pre-BGM barrier',
  );

  // Release header bg2 only: BGM 2 must still NOT start while C0 loads remain pending!
  await releaseMatching(url => url === bg2);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'header-only completion cannot release entry BGM before C0 loads finish');

  // Release C0 condition-4 bg6 and opcode-26 bg7, keeping closeup pending: still held.
  await releaseMatching(url => url === bg6 || url === bg7);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM waits for C0 initial-tick image load as well');

  // Release final C0 load: BGM 2 now starts.
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 2).src]);

  // Pack 2 non-interference: processEffects queues no Pack-1 frame load.
  calls.length = 0;
  c.session = { gamePack: { id: 2 } };
  c.GAME_PACK = { id: 2, audio: null };
  c.pendingScriptBgm = 'bgm:2';
  c.processEffects([{ type: 'mapEnter', mapId: 2 }, { type: 'bgImage', mapId: 2, imageId: 6, resource: 'mt/_IMG_M_06' }], 1);
  await flush();
  assert.deepEqual(calls.filter(x => x.op === 'image'), [], 'Pack 2 does not preflight Pack-1 C0 records');
  assert.equal(calls.filter(x => x.op === 'play').length, 1, 'Pack 2 plays script BGM immediately');
});

test('S21-05: C0 opcode 15 loadSprite queues all 13 s/RMES1 images and s/RMES0 before entry BGM while selecting each effect sprite bank (ROP1-B12 / ROP1-B74)', async () => {
  // EventMgr_setEffectImage 0x36b60 -> EventMgr_loadSprite 0x3676c ->
  // SS_LoadSprite 0x5dacc: spriteId 0 calls Gbm_CreateGbmData(_imgEffect, "s/RMES0")
  // at 0x5db50..0x5db74 (0x3f4dc); nonzero spriteId takes 0x5db64 bne #0x5db30 ->
  // 0x5db38 SS_LoadSpriteImage 0x5d5fc -> MI_LoadImageAll 0x52400, synchronously
  // loading all 13 images of s/RMES1 before returning to EventMgr_onMsgMapEvent
  // 0x3980c/0x39814. Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) selects each
  // effect sprite's own image bank (spriteId) for GBM rendering.
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey',
    'bgRecordName', 'roomFloorForMap',
  ];
  const functions = extractHostFunctions(source, names).source;
  const sprites = loadSprites(spritesJson);

  const testMaps = [
    {
      id: 0, musicId: 0, imageId: 0, floor: '5층', name: 'boot',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '00' }] },
      functions: { chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    },
    {
      id: 2, musicId: 2, imageId: 2, floor: '5층', name: 'c0-sprite1',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 01 00 = opcode 15 loadSprite(spriteId=1, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f0100' }] },
      strings: { entries: [] },
    },
    {
      id: 3, musicId: 3, imageId: 3, floor: '5층', name: 'c0-sprite0',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 00 00 = opcode 15 loadSprite(spriteId=0, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f0000' }] },
      strings: { entries: [] },
    },
    {
      id: 4, musicId: 4, imageId: 4, floor: '5층', name: 'c0-sprite0-then-1',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 00 01 = loadSprite(0, mode=1 concurrent), then 0f 01 00 = loadSprite(1, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f00010f0100' }] },
      strings: { entries: [] },
    },
  ];
  const maps = new Map(testMaps.map(m => [m.id, m]));
  const imageDimensions = {
    0: { w: 240, h: 206 }, 2: { w: 240, h: 206 }, 3: { w: 240, h: 206 }, 4: { w: 240, h: 206 },
  };
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: { maps: testMaps },
    spritesJson,
    imageDimensions,
  });
  let now = 200000;
  const calls = [];
  const pending = [];
  const noop = () => {};
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, imageDimensions, isRoomIdle, minimapAddress, nativeMinimapFloor: 5,
    sprites, directionParts, viewportGeometry, overlayForSnapshot, planHudForSnapshot, ROP1_HUD_DESCRIPTOR,
    resolveSceneLayout: () => ({ zones: [], doors: [], sprites: [] }),
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }),
    dialogueLayout: () => null, cursorForSnapshot: () => null, invertCountForSnapshot: () => 0,
    choiceOwner: null, INSPECT: false, iconItems: null,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: noop,
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderer: {
      loadImage(url, format, options) {
        calls.push({ op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['childItems', 'buildSceneState', 'preflightNativeMapLoad', 'queueNativeFrameLoad',
    'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    vm.runInContext(fnSource(name), c);
  }
  c.audioOwner = c.createAudioOwner({
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() { this.paused = false; calls.push({ op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseMatching = async predicate => {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (predicate(pending[i].url)) {
        const [{ resolve }] = pending.splice(i, 1);
        resolve({ width: 1, height: 1 });
      }
    }
    await flush();
  };

  const bg2 = singleImage(manifest, 'mt/_IMG_M_02').src;
  const bg3 = singleImage(manifest, 'mt/_IMG_M_03').src;
  const bg4 = singleImage(manifest, 'mt/_IMG_M_04').src;
  const rmes0Urls = groupChildren(manifest, 's/RMES0').map(img => img.src);
  const rmes1Urls = groupChildren(manifest, 's/RMES1').map(img => img.src);
  assert.equal(rmes0Urls.length, 3);
  assert.equal(rmes1Urls.length, 13);

  session.enterMap(0);
  c.processEffects(session.drainEffects(), 1);
  await releaseMatching(() => true);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 1. Fresh C0 loadSprite(1): header bg2 + all 13 s/RMES1 images join the barrier before bgm:2,
  // and Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) selects sprite 1's own s/RMES1 bank.
  session.enterMap(2);
  c.processEffects(session.drainEffects(), 1);
  assert.equal(session.error, null);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg2, ...rmes1Urls],
    'header bg2 and all 13 s/RMES1 images join the pre-BGM barrier on C0 loadSprite(1)',
  );
  const freshSnap = session.snapshot();
  assert.equal(freshSnap.effectSprite?.id, 1);
  assert.equal(freshSnap.effectSprite?.imageBankId, 1);
  const freshScene = c.buildSceneState({ ...freshSnap, titleCounter: null });
  assert.equal(freshScene.effectSprite?.nativeGbm, true);
  assert.deepEqual(Array.from(freshScene.effectSprite?.images ?? [], i => i.url), rmes1Urls,
    'Approved ROP1-B12 / ROP1-B74 selects s/RMES1 for sprite 1 rendering');

  await releaseMatching(url => url === bg2);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 2 must not start after header bg2 while s/RMES1 images remain pending');

  const lastRmes1 = rmes1Urls[rmes1Urls.length - 1];
  await releaseMatching(url => url !== lastRmes1);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 2 stays held while the 13th s/RMES1 image is still loading');

  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 2).src]);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 2. C0 loadSprite(0): header bg3 + all 3 s/RMES0 images join the barrier and populate GBM bank 0.
  session.enterMap(3);
  c.processEffects(session.drainEffects(), 1);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg3, ...rmes0Urls],
    'header bg3 and all 3 s/RMES0 images join the pre-BGM barrier on C0 loadSprite(0)',
  );
  await releaseMatching(url => url === bg3);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 3 waits for s/RMES0 images as well');
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 3).src]);
  const bank0Scene = c.buildSceneState({ ...session.snapshot(), titleCounter: null });
  assert.deepEqual(Array.from(bank0Scene.effectSprite?.images ?? [], i => i.url), rmes0Urls);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 3. C0 loadSprite(0, mode=1) followed by loadSprite(1, mode=0): queues both s/RMES0 (3)
  // and s/RMES1 (13) into the loader barrier, and Approved ROP1-B12 / ROP1-B74 selects s/RMES1 for sprite 1.
  session.enterMap(4);
  c.processEffects(session.drainEffects(), 1);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg4, ...rmes0Urls, ...rmes1Urls],
    'C0 loadSprite(0,1) -> loadSprite(1,0) queues header bg4, s/RMES0, and all 13 s/RMES1 images before BGM 4',
  );
  const retainedSnap = session.snapshot();
  assert.equal(retainedSnap.effectSprite?.id, 1);
  assert.equal(retainedSnap.effectSprite?.imageBankId, 1);
  const retainedScene = c.buildSceneState({ ...retainedSnap, titleCounter: null });
  assert.equal(retainedScene.effectSprite?.nativeGbm, true);
  assert.deepEqual(Array.from(retainedScene.effectSprite?.images ?? [], i => i.url), rmes1Urls,
    'Approved ROP1-B12 / ROP1-B74 selects s/RMES1 after loadSprite(0,1) -> loadSprite(1,0)');
  await releaseMatching(url => url === bg4 || rmes0Urls.includes(url));
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 4 stays held after bg4 and s/RMES0 finish while s/RMES1 images remain pending');
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 4).src]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b273-quit-save-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b273-quit-save-hold", async () => {
      const makeRoomHost = __imp_0_makeRoomHost;
// Approved ROP1-B273 (S21-V01, round 25): the notebook Quit-tab save must not be
// lost when a room confirmation completes inside QuitMenu_Render.
//
// Native ground truth (libroomofprey1.arm32):
// - QuitMenu_Select 0x5b958: confirming row 1 when _saveStep is 0/1 stores 3
//   (0x5b9d0 mov r3,#3; 0x5b9dc strb) and tail-calls setPopupMsg 0x516d8 with
//   RTGM 29 (저장중, width 80) at 0x5b9d4..0x5b9e4, without writing yet.
// - QuitMenu_Render 0x5bbe0 calls QuitMenu_ProcessSave 0x5b8d4 first (0x5bbe4),
//   then GMenuFrame_drawBack 0x3b07c -> drawMap -> Cursor_drawCursor 0x30a98 ->
//   Cursor_doingOkKey 0x309e4, then Menu_Draw and drawPopupMsg 0x51ab0.
// - QuitMenu_ProcessSave 0x5b8d4: step 3 -> 2 at 0x5b900..0x5b908 performs no
//   I/O; step 2 at 0x5b90c calls GameData_SaveGame 0x3be64, arms RTGM 30
//   (저장완료) at 0x5b914..0x5b91c, and sets _saveStep = 1 at 0x5b920.
// - QuitMenu_OnMsgMenu 0x5b80c stores 0 into _saveStep at 0x5b840 without
//   clearing _popMsg; a completion inside Render #1 replaces QuitMenu before
//   Render #2 ever writes.
//
// Approved ROP1-B273 extends the ROP1-B137 one-frame completion hold to the
// notebook Quit-tab save: while pendingNativeQuitSave is in phase 3 or 2 the
// owner-replacing room completion is held until GameData_SaveGame writes.

async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  m.bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/font.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.fingerprint = fingerprintOf(rawManifest);
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadTrackedRoomModules(root);
const roomHost = extractRoomHost(source);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydownNode = ast.body.find((n) => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression'
  && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document'
  && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.ok(keydownNode, 'top-level gameplay keydown listener exists');
const keydownSource = source.slice(keydownNode.expression.arguments[1].start, keydownNode.expression.arguments[1].end);

const extraHostSource = extractHostFunctions(source, [
  'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
  'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
  'processNativeCursorInput', 'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt',
  'finishNativeCursorPaint', 'confirmAt', 'consumeEntryEffects', 'moveSessionCursor',
  'tapUsesItem', 'shouldPauseTimerOnConfirm', 'advanceInput',
  'releaseNativeRoomKey', 'resetActorAction', 'cycleItemAction',
  'frameLoop', 'nextTickAnchor', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
  'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint',
  'gameTouchClock', 'requestQuickSave', 'processQuickSaveOpen', 'processQuickSaveRender',
  'quickSaveIsCurrent', 'pendingQuickSaveIsCurrent', 'failQuickSave', 'quickSaveOwnsInput',
  'quickSavePhase', 'requestQuickSavePaint', 'ackQuickSave', 'stampQuickSavePaint',
  'quickSaveRetryDue', 'saveToSlot', 'keyContextAllows', 'openReferenceShortcut',
  'openNativeMenu', 'commitNativeMenuOpen', 'closeNativeMenuSilent', 'nativeMenuArtAvailable',
  'quitMenuSave', 'processNativeQuitSaveRender', 'composeMenuFrame',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
  'pack1InputLive', 'dispatchHudAction', 'routeCanvasPointer', 'mapTitleText', 'menuUiText',
]).source;

const noop = () => {};

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function drainOpeningToIdle(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'map reached room idle');
}

function makeHost({ mapId = 0 } = {}) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const { ctx: c } = makeRoomHost(roomHost, modules, dims.w, dims.h);
  const session = new GameSession({ ...modules.originalContext });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];
  const menu = createNativeMenu();
  const noticePaints = [];

  Object.assign(c, modules.actions, quick, {
    GAME_PACK: session.gamePack,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    catalogs: modules.catalogs,
    getUiText: catalogModule.getUiText,
    imageDimensions: modules.originalContext.imageDimensions,
    fingerprint: modules.fingerprint,
    QUICK_SLOT,
    localStorage,
    saveGame,
    canSaveAt,
    describeCommonNoticeDraw,
    paintCommonNotice: (target, notice) => {
      paintCommonNotice(target, notice);
      noticePaints.push({ clock: now, text: notice.text, kind: menu.snapshot().noticeKind });
    },
    hitTestHudBottom,
    isUnconfirmedChoiceSnapshot,
    shortMenuLeafFor,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false,
    lastSnap: session.snapshot(),
    lastMapId: mapId,
    request: 1,
    screen: 'game',
    splash: null,
    titleMenu: null,
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    quitSaveGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 2500,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    profile: createProfile(),
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: noop,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000, runningRemainingMs: 600000, bankedElapsedMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; return 1; },
    gate: { isCurrent: (token) => token === c.request },
    frameErrorOwnsGameplay: () => false,
    isFrameErrorVisible: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    nativeMenu: menu,
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => notices.push(msg),
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: (msg) => notices.push(msg),
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    INSPECT: false,
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    acquireModelForPopup: () => null,
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: (prepared) => {
      c.menuPaintIdentity = {
        epoch: prepared?.epoch ?? menu.snapshot().epoch,
        rev: prepared?.rev ?? menu.snapshot().rev,
        seq: c.menuPaintIdentity.seq + 1,
      };
      return 'painted';
    },
    resetOverviewPresentation: noop,
    closeSecondary: () => { c.secondary = null; },
    clearMenuDrafts: noop,
    ensureNativeMenuLayer: () => null,
    mountNativeMenuLayer: noop,
    syncNativeMenuLayer: Object.assign(() => {}, { coveredInert: new Set() }),
  });

  installHostInputState(c);
  vm.runInContext(extraHostSource, c);
  c.auditKeydown = vm.runInContext(`(${keydownSource})`, c);
  if (typeof c.createPortraitTracker === 'function') {
    c.portraits = c.createPortraitTracker({ nativePack1: true });
  }

  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules);
  const composeRec = makeRecordingRenderer(modules);
  rec.renderer.setFont(modules.bitmapFont);
  rec.renderer.composeCanvas = composeRec.renderer.canvas;
  rec.renderer.compositionFrame = () => rec.renderer.composeCanvas;
  c.renderer = rec.renderer;

  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = origRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);

  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return { c, session, menu, notices, noticePaints, frame, flush, tapCanvas, setTime: (time) => { now = time; } };
}

function worldTap(session, mapId, wx, wy) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[mapEntry.imageId].w,
    modules.originalContext.imageDimensions[mapEntry.imageId].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  return modules.viewport.worldToScreen(wx, wy, geom);
}

test('Approved ROP1-B273 (S21-V01): 4-frame Map 0 door completion held on the Quit save first frame still writes and then runs the event', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 0, 80, 105));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 1);

  // Open the notebook while the 4-frame OK motion runs.
  h.setTime(1130);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  assert.ok(c.pendingNativeMenuOpen, 'the menu key is admitted behind the running OK');
  await h.frame(1165); // commits the notebook; its Render paints examine 2/4
  assert.equal(menu.isOpen(), true, 'notebook is open under the running OK');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 2);
  assert.equal(session.wait, null);
  await h.frame(1220); // notebook Render paints examine 3/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(menu.isOpen(), true);

  // Confirm Quit row 1 so the pending Quit save is staged before the final frame.
  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-4f' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave, 'Quit save staged');
  assert.equal(c.pendingNativeQuitSave.phase, 3);
  assert.equal(menu.snapshot().noticeKind, 'save-saving');
  assert.equal(peekSave(c.localStorage ?? h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

  // Save Render #1 (3 -> 2): presents saving only, holds the 4/4 completion.
  await h.frame(1275);
  assert.equal(c.pendingNativeQuitSave?.phase, 2, 'processNativeQuitSaveRender advanced 3 -> 2 without writing');
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null,
    'first QuitMenu_Render performs no I/O');
  assert.equal(session.wait, null, 'room event has not replaced the notebook before GameData_SaveGame');
  assert.equal(menu.isOpen(), true, 'held completion keeps the notebook open');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3, 'final confirmation frame is held');

  // Save Render #2 (2 -> 1): writes the pre-event checkpoint, then dispatches.
  await h.frame(1330);
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'checkpoint file must be written to QUICK_SLOT');
  assert.equal(saved.envelope.checkpoint.mapId, 0, 'saved checkpoint is Map 0 before the event');
  assert.equal(menu.snapshot().noticeKind, null, 'save-done notice retired with the notebook');
  assert.equal(menu.isOpen(), false, 'dispatched event replaced the notebook after the write');
  assert.notEqual(session.wait, null, 'door event 2 dispatched after checkpoint write');
  assert.equal(c.pendingNativeQuitSave, null, 'Quit save retired after the write');

  // The room event still runs afterwards.
  let t = 1330;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue', 'Map 0 door event runs normally after the Quit save');
});

test('Approved ROP1-B273 (S21-V01): 8-frame Map 1 foot confirmation held on the Quit save first frame still writes and then transitions', async () => {
  const h = makeHost({ mapId: 1 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 1, 120, 202));
  await h.frame(1055); // consumes point and queues OK
  for (let i = 1; i <= 6; i += 1) {
    await h.frame(1055 + i * 55); // advances foot 1/8..6/8
  }
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'foot');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
  assert.equal(session.mapId, 1);
  assert.equal(session.wait, null);

  h.setTime(1400);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1440); // commits the notebook; its Render paints foot 7/8
  assert.equal(menu.isOpen(), true);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
  assert.equal(session.wait, null);

  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-8f' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave);
  assert.equal(c.pendingNativeQuitSave.phase, 3);

  await h.frame(1495); // save Render #1 (3 -> 2), holds foot 8/8
  assert.equal(c.pendingNativeQuitSave?.phase, 2);
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  assert.equal(session.wait, null);
  assert.equal(menu.isOpen(), true);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7, 'final foot frame is held');

  await h.frame(1550); // save Render #2 (2 -> 1, write) then dispatches the edge
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'Map 1 checkpoint written before edge transition');
  assert.equal(saved.envelope.checkpoint.mapId, 1);
  assert.equal(menu.isOpen(), false);
  assert.equal(session.wait, 'mapEffect', 'edge transition event started after checkpoint write');

  let t = 1550;
  let guard = 0;
  while (session.mapId === 1 && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.mapId, 0, 'edge transition reaches Map 0 after the Quit save');
});

test('Approved ROP1-B273 (S21-V01) control: Quit save without a running confirmation saves as now', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, menu } = h;
  h.setTime(1050);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1105); // commits the notebook
  assert.equal(menu.isOpen(), true);
  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-control' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave);
  assert.equal(c.pendingNativeQuitSave.phase, 3);
  await h.frame(1155); // save Render #1 (3 -> 2)
  assert.equal(c.pendingNativeQuitSave?.phase, 2);
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  await h.frame(1210); // save Render #2 (2 -> 1, write)
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'control Quit save writes without a running confirmation');
  assert.equal(saved.envelope.checkpoint.mapId, 0);
  assert.equal(c.pendingNativeQuitSave, null);
});

test('Approved ROP1-B273 (S21-V01) negative (round 25 review): Quit save interrupted by closeNativeMenuSilent in phase 3 leaves the room confirmation unheld', async () => {
  // QuitMenu_ProcessSave 0x5b8d4 holds _saveStep 3 -> 2 on Render #1 without
  // writing; the port must not let a stale phase 3/2 hold survive a menu close.
  const h = makeHost({ mapId: 0 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 0, 80, 105));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 1);

  h.setTime(1130);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1165); // commits the notebook; its Render paints examine 2/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 2);
  await h.frame(1220); // notebook Render paints examine 3/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(menu.isOpen(), true);

  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-negative' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave, 'Quit save staged');
  assert.equal(c.pendingNativeQuitSave.phase, 3);

  // Interrupt before Render #1 through the production silent close.
  assert.equal(c.closeNativeMenuSilent(), true);
  assert.equal(menu.isOpen(), false);
  assert.equal(c.pendingNativeQuitSave, null, 'closed QuitMenu must clear pendingNativeQuitSave');

  // The final confirmation frame now dispatches through the ordinary idle render.
  await h.frame(1275);
  assert.notEqual(session.wait, null, 'room confirmation dispatches after the QuitMenu was closed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-quitmenu-up-enter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-quitmenu-up-enter", async () => {
// S21-V01: A quick UP then Enter in QuitMenu must confirm row 3 on the live
// QuitMenu owner instead of focusing/activating the covered notebook tab 4.
//
// Native ARM (libroomofprey1.arm32):
// - QuitMenu_OnMsgMenu 0x5b80c: setMenu(_quitMenu, 4, 1, 4) at 0x5b8a8 resets
//   selection to row 0, 0x5b878 loads QuitMenu_KeyPressed 0x5bc00 and 0x5b884
//   installs it via MainFrame_ElementAt 0x4da70; covered GMenuFrame controls
//   no longer own keys.
// - QuitMenu_KeyPressed 0x5bc00: 0x5bc08 QuitMenu_KeyPressForSave 0x5ba1c,
//   0x5bc24 GMenuFrame_isBackGameMenuTab 0x3afbc, 0x5bc34 isOkKey 0x51628.
//   UP (-1) branches at 0x5bc50 to key_UpDown 0x515f0 -> shiftCurSel 0x51570,
//   wrapping [_quitMenu+3] from 0 to 3. OK (-5 / '5') reads [_quitMenu+3] at
//   0x5bc5c and tail-calls QuitMenu_Select 0x5b958 at 0x5bc64.
// - QuitMenu_Select 0x5b958: row 3 jump-table entry 0x5b97c -> 0x5b9a0 calls
//   MX_FSADSetCB 0x696ac (0x5b9ac) and MX_FSADRequest 0x69740 (0x5b9b0), moves
//   5 into r0 at 0x5b9b4, and tail-calls LoadFrame_setLoadWhat 0x4d548 at
//   0x5b9bc (LoadFrame_SetElementFunc 0x4d4ec installs MainFrame_NullKey).


const EXTRA_FNS_SOURCE = [
  'openSecondary',
  'closeSecondary',
  'secondarySignature',
  'syncSecondaryLayer',
  'secondaryKeyCode',
  'secondaryKey',
  'runSecondaryEffect',
  'secondaryCloseReason',
  'secondaryQuitAction',
  'secondaryTouchAt',
  'syncNativeMenuLayer',
  'syncFrameErrorOwnership',
  'handleNativeMenuPointer',
].map((name) => fnSource(name)).join('\n');

function createQuitHost({ pack = 1 } = {}) {
  const h = inventoryHost({ pack });
  const { doc } = menuDocument();
  const createEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = createEl(tag);
    el.inert = false;
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter((cb) => cb !== fn);
    };
    el.querySelector = (selector) => {
      const attributes = [...selector.matchAll(/\[([^=]+)="([^"]+)"\]/g)];
      const visit = (node) => {
        for (const child of node.children ?? []) {
          if (child.tagName === 'BUTTON'
            && attributes.every(([, key, value]) => child.attrs[key] === value)) {
            return child;
          }
          const nested = visit(child);
          if (nested) return nested;
        }
        return null;
      };
      return visit(el);
    };
    return el;
  };
  const frameWrap = doc.createElement('div');
  const frameError = doc.createElement('div');
  frameError.hidden = true;
  const nativeLayer = doc.createElement('div');
  const secLayer = doc.createElement('div');
  secLayer.hidden = true;
  doc.body = doc.createElement('body');
  doc.activeElement = doc.body;
  doc.getElementById = (id) => {
    if (id === 'frame-error') return frameError;
    if (id === 'native-menu-layer') return nativeLayer;
    if (id === 'secondary-menu-layer') return secLayer;
    return null;
  };

  h.menu.close();
  h.menu.open(4);

  let backToTitleCalls = 0;
  Object.assign(h.c, {
    ...secondaryModel,
    document: doc,
    frameWrap,
    nativeMenuLayer: nativeLayer,
    secondaryLayer: secLayer,
    secondaryMount: null,
    secondaryMountSig: null,
    pendingNativeTitleReturn: null,
    lastTick: 1000,
    bgmEnabled: false,
    muted: true,
    ensureNativeMenuLayer: () => nativeLayer,
    ensureSecondaryLayer: () => secLayer,
    mountNativeMenuLayer,
    menuRecipients: () => [],
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    // Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
    quitRowLabels: () => ['게임 복귀', '저장하기', '도움말', '게임 종료'],
    secondarySourceIngame: () => ({
      charStates: new Array(25).fill(0),
      keywordStates: new Array(80).fill(0),
      options: [5, 0, 0, 3, 0],
      endings: [0, 0, 0],
    }),
    stopBgmPlayback() {},
    requestTitlePaint() {},
    focusSecondaryLeaf() {},
    closeNativeMenuSilent() { h.menu.close(); },
    backToTitle() { backToTitleCalls += 1; },
    nativeTitleReturnOwnsInput: () => h.c.pendingNativeTitleReturn !== null,
    syncChrome() {
      h.c.syncNativeMenuLayer();
      h.c.syncSecondaryLayer();
    },
    console,
  });

  vm.runInContext(EXTRA_FNS_SOURCE, h.c);
  h.c.syncChrome();

  const pressKey = (key, extra = {}) => {
    const target = extra.target ?? doc.activeElement ?? doc.body;
    const event = h.send(key, false, { target, ...extra });
    if (!event.defaultPrevented && target && typeof target.fire === 'function'
      && (key === 'Enter' || key === ' ') && target.tagName === 'BUTTON' && !target.disabled) {
      target.fire('click', { detail: 0 });
    }
    return event;
  };

  return {
    ...h,
    doc,
    nativeLayer,
    secLayer,
    pressKey,
    backToTitleCalls: () => backToTitleCalls,
  };
}

for (const key of ['Enter', ' ']) {
  test(`S21-V01: QuitMenu UP then immediate ${JSON.stringify(key)} confirms row 3 instead of reopening covered tab 4`, () => {
    const h = createQuitHost({ pack: 1 });
    const tab4Before = h.nativeLayer.querySelector('button[data-tab="4"]');
    assert.ok(tab4Before, 'overview tab 4 button is mounted while overview owns input');
    assert.equal(h.doc.activeElement, tab4Before, 'overview initially focuses tab 4');

    assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
    const initialOwner = h.c.secondary.owner;
    const initialOwnerId = initialOwner.id;
    assert.equal(h.c.secondary.kind, 'quit');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.nativeLayer.hidden, true, 'covered overview layer is hidden');
    assert.equal(h.nativeLayer.inert, true, 'covered overview layer is inert');
    assert.equal(h.nativeLayer.contains(h.doc.activeElement), false,
      'covered overview layer does not retain or claim focus when QuitMenu opens');

    h.pressKey('ArrowUp');
    assert.equal(h.c.secondary.owner.id, initialOwnerId, 'UP keeps the same QuitMenu owner');
    assert.equal(h.c.secondary.leaf.selectedIndex, 3, 'UP wraps row 0 to row 3');
    assert.equal(h.nativeLayer.hidden, true);
    assert.equal(h.nativeLayer.inert, true);
    assert.equal(h.nativeLayer.contains(h.doc.activeElement), false,
      'remounting covered overview during UP never auto-focuses tab 4');

    const ev = h.pressKey(key);
    assert.equal(ev.defaultPrevented, true, 'QuitMenu consumes confirm key');
    assert.ok(h.c.pendingNativeTitleReturn, 'row 3 reserves native title return (loadWhat=5)');
    assert.equal(h.c.pendingNativeTitleReturn.secondary.owner.id, initialOwnerId,
      'same QuitMenu owner confirmed row 3 without being recreated at row 0');
  });

  test(`S21-V01: pre-paint covered tab button or secondary button focus still routes ${JSON.stringify(key)} to QuitMenu row 3`, () => {
    for (const which of ['covered-tab', 'secondary-row']) {
      const h = createQuitHost({ pack: 1 });
      assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
      const initialOwnerId = h.c.secondary.owner.id;
      h.pressKey('ArrowUp');
      assert.equal(h.c.secondary.leaf.selectedIndex, 3);

      const forcedFocus = which === 'covered-tab'
        ? h.nativeLayer.querySelector('button[data-tab="4"]')
        : h.secLayer.querySelector('button[data-row="0"]');
      assert.ok(forcedFocus, `located ${which} button`);
      h.doc.activeElement = forcedFocus;

      const ev = h.pressKey(key, { target: forcedFocus });
      assert.equal(ev.defaultPrevented, true, `${which}: raw ${JSON.stringify(key)} prevented default click`);
      assert.ok(h.c.pendingNativeTitleReturn, `${which}: QuitMenu row 3 confirmed`);
      assert.equal(h.c.pendingNativeTitleReturn.secondary.owner.id, initialOwnerId,
        `${which}: QuitMenu was not reopened as a new owner at row 0`);
    }
  });
}

test('S21-V01: QuitMenu save-done notice still mounts visible/non-inert notice-ok focus, and outside chrome focus is preserved', () => {
  const h = createQuitHost({ pack: 1 });
  assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
  assert.equal(h.nativeLayer.inert, true);

  h.menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  h.c.syncChrome();
  const okBtn = h.nativeLayer.querySelector('button[data-menu-action="notice-ok"]');
  assert.ok(okBtn, 'notice-ok mounted while save-done notice holds input');
  assert.equal(h.nativeLayer.hidden, false, 'notice layer is visible');
  assert.equal(h.nativeLayer.inert, false, 'notice layer is interactive');
  assert.equal(h.doc.activeElement, okBtn, 'notice-ok receives focus');

  // Outside host chrome button (not in nativeMenuLayer or secondaryLayer) keeps native button activation.
  h.menu.confirm();
  h.c.syncChrome();
  h.pressKey('ArrowUp');
  const chromeBtn = h.doc.createElement('button');
  let chromeClicks = 0;
  chromeBtn.addEventListener('click', () => { chromeClicks += 1; });
  h.doc.activeElement = chromeBtn;
  const ev = h.pressKey('Enter', { target: chromeBtn });
  assert.notEqual(ev.defaultPrevented, true, 'outside chrome button is not hijacked');
  assert.equal(chromeClicks, 1);
  assert.equal(h.c.pendingNativeTitleReturn, null);
});

test('S21-V01: packs 2-6 keep existing syncNativeMenuLayer handlers and key routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = createQuitHost({ pack });
    assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
    assert.notEqual(h.nativeLayer.inert, true, `pack ${pack}: inert is pack-1 only`);
    const tab4 = h.nativeLayer.querySelector('button[data-tab="4"]');
    assert.equal(h.doc.activeElement, tab4, `pack ${pack}: mount behavior unchanged`);
  }
});

const browserProbe = `
  globalThis.s21QuitClicks = { nativeMenu: 0, secondary: 0 };
  globalThis.s21AfterUp = null;
  globalThis.document.addEventListener('click', (event) => {
    const nLayer = globalThis.document.getElementById('native-menu-layer');
    const sLayer = globalThis.document.getElementById('secondary-menu-layer');
    if (nLayer && event.target && nLayer.contains(event.target)) globalThis.s21QuitClicks.nativeMenu += 1;
    if (sLayer && event.target && sLayer.contains(event.target)) globalThis.s21QuitClicks.secondary += 1;
  }, true);
  globalThis.window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' && secondary?.kind === 'quit') {
      globalThis.s21AfterUp = globalThis.s21Quit.state();
    }
  });
  globalThis.s21Quit = {
    state: () => {
      const active = globalThis.document.activeElement;
      const nLayer = globalThis.document.getElementById('native-menu-layer');
      const sLayer = globalThis.document.getElementById('secondary-menu-layer');
      return {
        screen,
        request,
        busy: Boolean(pack1FrameDelivery?.busy || paintOwner?.busy?.()),
        titleView: titleMenu?.state?.view ?? null,
        room: session?.snapshot() ?? null,
        menuOpen: nativeMenu?.isOpen?.() ?? false,
        menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
        secondaryKind: secondary?.kind ?? null,
        ownerId: secondary?.owner?.id ?? null,
        selectedRow: secondary?.leaf?.selectedIndex ?? null,
        pendingTitleReturn: pendingNativeTitleReturn !== null,
        nativeHidden: nLayer?.hidden ?? null,
        nativeInert: Boolean(nLayer?.inert),
        clicks: { ...globalThis.s21QuitClicks },
        afterUp: globalThis.s21AfterUp,
        active: active ? {
          tag: active.tagName,
          ariaLabel: active.getAttribute?.('aria-label') ?? null,
          inNativeMenu: nLayer?.contains?.(active) === true,
          inSecondaryMenu: sLayer?.contains?.(active) === true,
        } : null,
      };
    },
  };
`;

test('S21-V01 browser: shipped opening -> map 0 -> notebook QuitMenu quick UP then Enter returns to title main menu', async () => {
  await followupBrowser(async (page, errors) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const s = await page.evaluate(() => globalThis.s21Quit.state());
      if (s.screen === 'game') break;
      await page.keyboard.press('5');
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => globalThis.s21Quit.state().screen === 'game');
    await page.waitForLoadState('networkidle');

    // Reach ordinary map 0 idle room using native '#' (Shift+Digit3) skip across prologue maps 105 and 106.
    for (let i = 0; i < 160; i += 1) {
      const room = await page.evaluate(() => globalThis.s21Quit.state().room);
      if (room?.mapId === 0 && room.status === 'done' && room.wait === null) break;
      await page.keyboard.press('Shift+Digit3');
      await page.waitForTimeout(80);
    }
    assert.equal(await page.evaluate(() => globalThis.s21Quit.state().room?.mapId), 0);
    assert.equal(await page.evaluate(() => globalThis.s21Quit.state().room?.wait), null);

    // Escape opens notebook; ArrowUp wraps to tab 4 (게임 메뉴); Enter opens QuitMenu.
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.menuOpen === true && !s.busy;
    });
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.menuTab === 4 && !s.busy;
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.secondaryKind === 'quit' && !s.busy;
    });

    const opened = await page.evaluate(() => globalThis.s21Quit.state());
    assert.equal(opened.selectedRow, 0);
    assert.equal(opened.nativeHidden, true);
    assert.equal(opened.nativeInert, true);
    assert.equal(opened.active?.inNativeMenu, false,
      'covered notebook button does not hold focus when QuitMenu opens');

    // Deliver real browser ArrowUp then immediate Enter with no 180 ms wait.
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');

    await page.waitForFunction(() => globalThis.s21Quit.state().screen === 'title');
    const returned = await page.evaluate(() => globalThis.s21Quit.state());
    assert.equal(returned.afterUp?.ownerId, opened.ownerId, 'UP keeps the initial QuitMenu owner');
    assert.equal(returned.afterUp?.selectedRow, 3, 'UP selects row 3 (게임종료)');
    assert.equal(returned.afterUp?.active?.inNativeMenu, false,
      'UP remount never focuses the covered notebook button before paint');
    assert.equal(returned.clicks.nativeMenu, opened.clicks.nativeMenu,
      'covered notebook button is never clicked by Enter');
    assert.equal(returned.titleView, 'main', 'QuitMenu row 3 returns to the 5-row title main menu');
    assert.equal(returned.secondaryKind, null);
    assert.equal(returned.request, opened.request + 1);
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-r6-map-load-bgm-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-r6-map-load-bgm-boundary", async () => {
// Real host effects + AudioOwner + GameSession transition regression.
// A fake renderer is a controlled successful decode transport; the
// assertions are about the native load/BGM order, not decode latency.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

// Native: LoadFrame_Process 0x4d6d4 calls onMsgLoadMap 0x50c08/0x50c20
// (releaseMap, then Map_LoadResource -> loadMapImage 0x50494 /
// loadObject 0x512a8) and only then LoadFrame_Finalize 0x4d750 ->
// EventMgr_onMsgMapEvent, whose 0x3980c/0x39814 load and play the changed
// BGM. The destination track therefore cannot start before the destination
// map art finished loading.
test('S21-R6-02: destination map art loads before the room music starts', async () => {
  const map = (id, musicId, imageId, spriteResources = []) => ({ id, musicId, imageId,
    sprites: [], doors: [], spriteResources,
    conditions: { chunks: [{ id: 0, hex: '00' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } });
  const mapsArr = [map(0, 0, 0), map(1, 2, 1, [2, 3, 4, 5])];
  const maps = new Map(mapsArr.map(entry => [entry.id, entry]));
  const session = new GameSession({ gamePack: registry.ROP1_PACK, mapsJson: { maps: mapsArr },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 }, 1: { w: 249, h: 206 } } });
  let now = 100000;
  const calls = [], pending = [], notices = [];
  const noop = () => {};
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const names = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey', 'bgRecordName',
    'roomFloorForMap'];
  const functions = extractHostFunctions(source, names).source;
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, isRoomIdle, minimapAddress, nativeMinimapFloor: 0,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { notices.push({ clock: now, message }); },
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderer: {
      loadImage(url, format, options) {
        calls.push({ clock: now, op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c); installHostInputState(c);
  vm.runInContext(functions, c);
  // The synchronous-load owners exist only after the fix; at the base commit
  // the unchanged processEffects/ensureTrack run without them and the
  // ordering assertion fails on the real host behaviour.
  for (const name of ['preflightNativeMapLoad', 'queueNativeFrameLoad', 'nativeFrameLoadBarrier',
    'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    try { vm.runInContext(fnSource(name), c); } catch { /* absent before the fix */ }
  }
  c.audioOwner = c.createAudioOwner({ notify: c.notify, noticeSeqOf: () => 0,
    createPlayer(src) {
      let resolve, reject;
      const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false, resolve, reject,
        play() { this.paused = false; calls.push({ clock: now, op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; calls.push({ clock: now, op: 'stop', src }); },
        removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; calls.push({ clock: now, op: 'free', src }); },
        load() {} };
    } });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseImages = async (match = () => true) => {
    for (const entry of pending.splice(0)) if (match(entry.url)) entry.resolve({ width: 1, height: 1 });
    await flush();
  };
  const enter = async (id, time) => {
    now = time;
    session.enterMap(id);
    c.processEffects(session.drainEffects(), c.request);
    assert.equal(session.error, null);
  };

  // Map 0 (music 0) is the departing room. Its own load resolves first.
  await enter(0, 100000);
  await releaseImages();
  assert.equal(session.mapId, 0);
  const before = calls.length;

  // The real map transition releases the old clip at native releaseMap time
  // and requests only the destination's map records before any BGM call.
  await enter(1, 136000);
  const bgSrc = singleImage(manifest, 'mt/_IMG_M_01').src;
  const spriteSrcs = [2, 3, 4, 5].flatMap(id =>
    groupChildren(manifest, `o/_IMG_ANI_${String(id).padStart(2, '0')}`).map(image => image.src));
  assert.deepEqual(calls.slice(before).filter(call => call.op === 'image').map(call => call.url),
    [bgSrc, ...spriteSrcs], 'Map_LoadResource loads the destination background and object banks');
  assert.deepEqual(calls.slice(before).filter(call => call.op === 'play'), [],
    'the destination track waits for the successful map load');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // A successful load then dispatches C0's BGM selection (0x3980c/0x39814).
  await releaseImages();
  const after = calls.slice(before).filter(call => call.op === 'play');
  assert.equal(after.length, 1);
  assert.equal(after[0].clock, 136000);
  assert.equal(after[0].src, bgmAudio(manifest, 2).src);
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-r6-pause-touch-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-r6-pause-touch-release", async () => {
      const settle = __imp_1_settle;
// Real busy-frame transport + real gesture gate. No VM call: the defect is
// in the host touch FIFO around an app pause, and the target records the
// synthetic UP the guest owner receives.

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

function surface(frame) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN';
  owner.defaultView = { PointerEvent: InputEvent };
  const target = new EventTarget();
  target.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  const gesture = createGestureGate();
  installBusyFrameInput({ owner, frame, isGuestKey: () => true, pointerTarget: () => target, gesture });
  return { owner, target, gesture };
}

// DEX GameSurface.pauseGuestForActivity 0x3d1a4 calls cancelActiveTouches
// 0x3cad0 BEFORE activityPauseRequested=1 (0x3d1bc) and queueEvent(pause)
// (0x3d1ca). cancelActiveTouches 0x3cb1e queues touch20 (UP) per tracked id
// with its stored [x,y] (0x3cb0c..0x3cb1e), then clears the SparseArray
// (0x3cb2a). lambda$queueTouch$3 0x3cef8..0x3cf22 tests started/failed and
// guestPaused only, so the queued UP is delivered before the pause lambda
// even though activityPauseRequested is set. onTouchEvent 0x3c894..0x3c8b2
// rejects every later MotionEvent, including ACTION_CANCEL, so an OS cancel
// or lift arriving during the load cannot erase that queued UP.
for (const late of ['pointercancel', 'pointerup']) {
  test(`S21-V01: a late ${late} cannot erase the pause's queued ID1 touch UP`, () => {
    const frame = createBusyFrame(), { owner, target, gesture } = surface(frame);
    const seen = [];
    target.addEventListener('pointerdown', event => seen.push(['down', event.clientX, event.clientY]));
    target.addEventListener('pointerup', event => seen.push(['up', event.clientX, event.clientY,
      event.rop1UpOutcome]));
    const token = frame.begin();
    owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 3, button: 0, clientX: 50, clientY: 60,
      pointerType: 'touch', isPrimary: true }));
    assert.deepEqual(gesture.trackedIds, [3]);
    // App hide ingress while the guest callback is still running.
    frame.notify(true, () => seen.push(['hide']));
    const trackedAtIngress = gesture.trackedIds;
    // The OS lifts/cancels the finger after the pause request: onTouchEvent
    // rejects it before the action switch, so nothing may remove the release.
    owner.dispatchEvent(new InputEvent(late, { pointerId: 3, clientX: 50, clientY: 60,
      pointerType: 'touch', isPrimary: true }));
    assert.equal(frame.pauseRequested, true);
    frame.finish(token);
    // cancelActiveTouches queued the stored UP before Hide; the DOWN and its
    // release are delivered in FIFO order and the late lift adds nothing.
    assert.deepEqual(seen, [['down', 50, 60],
      ['up', 50, 60, { deliver: true, x: 50, y: 60 }], ['hide']]);
    assert.deepEqual(trackedAtIngress, [], 'cancelActiveTouches clears tracking at ingress');
    assert.deepEqual(gesture.contactIds, []);
  });
}

// Same pause gate: a new contact after activityPauseRequested is rejected by
// onTouchEvent before activeTouches/queueTouch, so it can never add a second
// release or disturb the one already queued by cancelActiveTouches.
test('S21-V01: a contact after the pause request is rejected before admission', () => {
  const frame = createBusyFrame(), { owner, target, gesture } = surface(frame);
  const seen = [];
  target.addEventListener('pointerup', event => seen.push(['up', event.clientX]));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20,
    pointerType: 'touch', isPrimary: true }));
  frame.notify(true, () => seen.push(['hide']));
  const late = new InputEvent('pointerdown', { pointerId: 2, button: 0, clientX: 30, clientY: 40,
    pointerType: 'touch', isPrimary: true, cancelable: true });
  owner.dispatchEvent(late);
  frame.finish(token);
  assert.deepEqual(seen, [['up', 10], ['hide']]);
  assert.equal(late.defaultPrevented, true);
  assert.deepEqual(gesture.trackedIds, [], 'no new activeTouches entry after the pause request');
  assert.deepEqual(gesture.contactIds, []);
});

// End-to-end ID1 shape: MiniGame_HideNotify 0x53b50 does not clear the raw
// key, so the release must arrive before the pause. Approved ROP1-B45
// (S14-05): KeyReleased 0x53f5c used to drop that instruction tap. The
// queued UP keeps it, and the first resumed Render acknowledges it.
test('S21-V01: ID1 resume acknowledges an instruction tap released before pause', async t => {
  const h = await miniHost(t, 1);
  const frame = createBusyFrame();
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  const token = frame.begin();
  const loading = h.c.mountMinigame(1);
  const ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));
  installBusyFrameInput({ owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture });
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: event => ({ x: event.clientX, y: event.clientY }),
    release: entry => ctl.deliverTouchUp(entry.id),
  });
  const down = new InputEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151,
    button: 0, buttons: 1, isPrimary: true, pointerType: 'touch' });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);
  // App hide while MiniGame_LoadRes is still in flight. The queued UP is an
  // unconsumed popup key-up, so the instruction OK stays for the resumed Render.
  frame.notify(true, () => {
    boundary.flush();
    ctl.setActive(false, { appNotification: true });
  });
  const cancel = new InputEvent('pointercancel', { pointerId: 1, clientX: 90, clientY: 151,
    button: 0, buttons: 0, isPrimary: true, pointerType: 'touch' });
  globalThis.document.dispatchEvent(cancel);
  await h.release(); await loading; await settle();
  const waiting = h.c.mg.session.snapshot();
  assert.equal(waiting.popup, 0);
  assert.equal(waiting.holding, null);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.deepEqual(waiting.decayDelay, [0, 0, 0, 0, 0, 0]);
  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

// Activity hide/show (not the removed host pause button) is the pack-1 pause.
// DEX pauseGuestForActivity 0x3d1a4 queues cancelActiveTouches 0x3cad0's
// UP(20)s first (0x3d1b4), then sets activityPauseRequested (0x3d1bc) and
// queues the pause lambda (0x3d1ca). The production visibility listener in
// src/app.js is that path: notify() flushes the queued UP before HideNotify.
function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const marker = "document.addEventListener('visibilitychange'";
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

async function pauseButtonHost(t) {
  const h = await miniHost(t, 1);
  const frame = createBusyFrame();
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  const loading = h.c.mountMinigame(1);
  const ctl = h.c.mg.controller;
  await h.release(); await loading; await settle();
  const target = h.c.mg?.view?.currentCanvas?.() ?? h.container;
  installBusyFrameInput({ owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => target, gesture });
  const vis = [];
  const doc = {
    hidden: false,
    addEventListener(type, fn) {
      if (type === 'visibilitychange') vis.push(fn);
    },
  };
  const ctx = hostContext(1, {
    pack1FrameDelivery: frame, pack1Gesture: gesture, pack1HostBoundary: null, document: doc,
    screen: 'game', paused: false, halt: null, appHidden: false, mg: h.c.mg,
    session: h.c.mg.session, request: 1, lastTick: 0, lastPanelSig: null, lastSnap: { wait: 'minigame' },
    // ROP1-B66 (S18-02): onAppVisible arms the pack-1 frame deadline from gameTouchClock.
    gameTouchClock: () => 1000, gameTickMs: 55,
    resumeTimerAfterAppShow() {},
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    notify() {}, syncChrome() {}, pauseTimerForAppHide() {},
    ensureTrack() {}, desiredTrackKey: () => 'bgm:3', isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:3',
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm() {}, deferBgmToRender() { return {}; }, nativeBgmPrepareProgress: () => null },
    frameLoop: Object.assign(() => {}, { nativeTimer: null }),
  });
  vm.runInContext(fnSource('onAppHidden'), ctx);
  vm.runInContext(fnSource('onAppVisible'), ctx);
  vm.runInContext(lifecycleBlockSource(), ctx);
  const released = [];
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame,
    isLive: () => ctx.pack1InputLive(),
    point: event => ({ x: event.clientX, y: event.clientY }),
    release: entry => { released.push(entry.id); ctl.deliverTouchUp(entry.id); },
  });
  const press = id => globalThis.document.dispatchEvent(new InputEvent('pointerdown', {
    pointerId: id, clientX: 90, clientY: 151, button: 0, buttons: 1, isPrimary: true,
    pointerType: 'touch' }));
  const fire = (hidden) => {
    doc.hidden = hidden;
    for (const fn of vis) fn();
    if (hidden) ctx.onAppHidden();
    else ctx.onAppVisible();
  };
  return { h, frame, gesture, ctl, ctx, boundary, released, press, fire };
}

test('S21-V01: Activity hide releases a busy ID1 touch before HideNotify', async t => {
  const s = await pauseButtonHost(t);
  const { h, frame, gesture, ctl, ctx, released, press } = s;
  // The guest's own callback is still painting when the player pauses: the
  // DOWN(19) is already in the GL queue and its OK hold is latched.
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });

  // Second busy callback: the pause now runs mid-frame (real click body).
  const busy = frame.begin();
  s.fire(true);
  assert.equal(ctx.paused, false, 'pack 1 has no host pause flag');
  assert.equal(frame.pauseRequested, true, 'Activity hide is requested');
  assert.deepEqual(gesture.trackedIds, [], 'cancelActiveTouches clears tracking at ingress');
  assert.equal(ctl.active, true, 'MiniGame_HideNotify waits for the delivered pause');
  frame.finish(busy);
  await settle();
  // The queued UP(20) is delivered before the pause lambda's HideNotify.
  // Approved ROP1-B45 (S14-05): that UP keeps the unconsumed instruction OK.
  assert.deepEqual(released, [1], 'the reserved pause release reaches the guest');
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.equal(h.c.mg.session.snapshot().holding, null);
  assert.equal(frame.guestPaused, true);
  assert.equal(ctl.active, false);

  // Ordinary input while paused is still rejected (no admitted marker).
  const before = released.length;
  press(2);
  globalThis.document.dispatchEvent(new InputEvent('pointerup', { pointerId: 2, clientX: 90,
    clientY: 151, button: 0, buttons: 0, isPrimary: true, pointerType: 'touch' }));
  s.boundary.flush();
  await settle();
  assert.deepEqual(released.slice(before), []);

  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

test('S21-V01: Activity hide releases a touch when no frame is pending', async t => {
  const s = await pauseButtonHost(t);
  const { h, frame, gesture, ctl, ctx, released, press } = s;
  // The press was delivered by the guest callback that has already finished;
  // the pause itself arrives while no callback is in flight.
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  s.fire(true);
  await settle();
  assert.deepEqual(released, [1]);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.equal(h.c.mg.session.snapshot().holding, null);
  assert.equal(frame.guestPaused, true);
  assert.equal(ctl.active, false);
  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

test('R6-S21-V01: hide then show during one busy callback preserves controller activation', async t => {
  const s = await pauseButtonHost(t);
  const { frame, gesture, ctl, ctx, press } = s;
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();

  // Rapid hide then show during the same busy callback.
  const busy = frame.begin();
  s.fire(true);
  assert.equal(frame.pauseRequested, true);
  s.fire(false);
  assert.equal(ctx.paused, false);
  frame.finish(busy);
  await settle();
  frame.retry();
  await settle();
  assert.equal(ctx.paused, false);
  assert.equal(ctx.appHidden, false);
  assert.equal(frame.guestPaused, false);
  assert.equal(ctl.active, true, 'ID1 controller is active after delivered Show');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-r6-timer-resource-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-r6-timer-resource-boundary", async () => {
// Real GameSession + real processEffects/gameStep/startTimer host owners.
// The image transport is a controlled successful decode (fake renderer), so
// the assertions are about host ordering, not measured device latency.

const manifest = loadManifest(JSON.parse(
  readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

// Native: EventMgr_setParam1 0x38860..0x3887c (opcode 22) multiplies minutes
// by 60000 and tail-calls GameFrame_TimerOn 0x3d144. TimerOn stores the limit
// at 0x3d154, samples the running anchor at 0x3d15c..0x3d160, resumes at
// 0x3d168, and only then tail-calls DM_LoadImage 0x34b70 for i/_IMG_TN at
// 0x3d184. The guest cannot execute the following textbox opcodes (or any
// later frame/input) until that load returns.
// Approved ROP1-B267 (S18-02, round 25): the armed gas clock is paused
// while the event owns the frame, so the strip load holds the continuation
// but the decode interval is not charged to the paused clock.
test('S21-R6-01/ROP1-B267: opcode 22 anchors the clock and holds the continuation until i/_IMG_TN settles', async () => {
  // Script chunk: 16 0a (opcode 22, 10 minutes) then 25 00 01 (opcode 37
  // textbox, profile 0, string 1). Conditions chunk 0 = function 1.
  const h = makeS05Host({ w: 240, h: 206, pack: 1,
    script: '160a250001', strings: [{ id: 1, text: '시간 제한' }] });
  const c = h.c, session = h.session;
  let clock = 100000;
  const loads = [], pending = [];
  const renderer = {
    loadImage(url, format, options) {
      loads.push({ url, format, options });
      return new Promise(resolve => pending.push(resolve));
    },
  };
  Object.assign(c, {
    GAME_PACK: { id: 1 }, manifest, renderer, singleImage, resolveInitialBg,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    Date: { now: () => clock },
    gameTouchClock: () => clock,
    startTimer: null, stopTimer: null,
    preflightNativeTimerStrip: null, queueNativeFrameLoad: null,
    nativeFrameLoadBarrier: null, clearNativeFrameLoad: null,
    dropStaleNativeFrameLoad: null, nativeFrameLoad: null,
    tickDialogueReveal: () => false,
    // Map-entry branch of the same real drain: no track, no placed sprites.
    audioOwner: { markRoomTransition() {}, stopBgm() {} },
    ensureTrack: () => {}, placedSprites: { reset() {} },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
  });
  loadFunctions(c, ['startTimer', 'stopTimer', 'processEffects', 'nativeMapBgmKey']);
  // The opcode-22 load barrier is the production code under test. On the
  // base commit these owners do not exist yet, so the unchanged
  // processEffects/gameStep run without a barrier and the ordering
  // assertions below fail. Loading each name separately keeps that base
  // comparison behavioural instead of an extraction error.
  for (const name of ['preflightNativeTimerStrip', 'queueNativeFrameLoad',
    'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    try { loadFunctions(c, [name]); } catch { /* absent before the fix */ }
  }

  // Re-enter the room so the same real VM pushes the timer + textbox effect
  // pair into the real host drain (the helper already consumed its boot run).
  session.enterMap(900);
  const effects = session.drainEffects();
  assert.deepEqual(effects.filter(effect => effect.type === 'timer'),
    [{ type: 'timer', mapId: 900, minutes: 10, running: true }]);
  assert.equal(effects.some(effect => effect.type === 'textbox'), true);

  const strip = singleImage(manifest, 'i/_IMG_TN');
  clock = 100000;
  c.processEffects(effects, c.request);
  // The load is requested inside the same guest callback, after the anchor.
  assert.deepEqual(loads, [{ url: strip.src, format: strip.format, options: undefined }]);
  // Approved ROP1-B267: armed paused because the textbox event owns the frame.
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 100000 + 600000);
  assert.equal(c.timerRun.remainingMs, 600000);
  assert.deepEqual(h.paints, [], 'the continuation is not presented during the load');

  // The next production frame waits for the same load before rendering.
  const step = c.gameStep(c.request);
  assert.equal(typeof step?.then, 'function');
  assert.deepEqual(h.paints, []);
  // A 2000 ms decode while the clock is paused is not charged.
  clock = 102000;
  pending.forEach(resolve => resolve({ width: 107, height: 11 }));
  await step;
  assert.equal(h.paints.length, 1, 'the continuation paints once after the load');
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 600000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v01-bgm-frame-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v01-bgm-frame-hold", async () => {
// Real host ensureTrack + AudioOwner + the pack-1 synchronous-load barrier.
// The fake player is only the browser transport boundary: its play() promise
// is the equivalent of MediaPlayer.prepare()+start() returning, so the test
// observes whether the owning guest frame stays busy during that preparation.
//
// Native: LoadFrame_Finalize 0x4d690 calls onMsgMapLoaded 0x3c004 ->
// EventMgr_onMsgMapEvent 0x397c4, which loads the selected clip at 0x3980c and
// calls SM_PlayBg 0x39814 before returning. SM_PlayBg 0x5c76c -> PlayBgmSound
// 0x5c6c4 -> MC_mdaPlay 0x62b5c (music branch 0x62b9c) -> AndroidService
// clipPlayMusic 0x65ef4 -> _JNIEnv::CallStaticIntMethod 0x65920 ->
// AudioBridge.call (classes.dex 0x3b6a0) -> playMusic 0x3bbd4, whose new-clip
// branch runs MediaPlayer.prepare at 0x3bc84 and start at 0x3bc8a before it
// returns, so the guest callback cannot finish that frame earlier.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const noop = () => {};

function fixture() {
  const calls = [];
  const plays = [];
  const functions = extractHostFunctions(source, ['createAudioGuard', 'isAutoplayBlockError',
    'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'ensureTrack']).source;
  const session = { wait: null };
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio,
    screen: 'game', muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    request: 1, gate: { isCurrent: token => token === 1 }, notify: noop,
    nativeFrameLoad: null,
    // The owning guest callback is running (timerCB 0x56874, MyTimer busy).
    frameLoop: Object.assign(() => {}, { nativeTimer: { busy: true, period: 55, deadline: 0, epoch: 0 } }),
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
    'dropStaleNativeFrameLoad', 'awaitNativeFrameLoad', 'nativeFrameLoadOwner',
    'queueNativeBgmPrepare', 'serviceNativeMapBgm']) {
    try { vm.runInContext(fnSource(name), c); } catch { /* absent before the fix */ }
  }
  c.audioOwner = c.createAudioOwner({ notify: noop, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          calls.push({ op: 'play', src });
          let release;
          const promise = new Promise(resolve => { release = resolve; });
          plays.push({ src, promise, release });
          return promise;
        },
        pause() { calls.push({ op: 'pause', src }); },
        removeAttribute(name) { calls.push({ op: 'free', name, src }); this.src = ''; },
        load() {} };
    } });
  return { c, session, calls, plays, startPlay: (index = plays.length - 1) => plays[index].release() };
}

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

test('S21-V01: a cold map-entry clip keeps the owning frame busy until it starts', async () => {
  const h = fixture();
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  assert.deepEqual(h.calls.map(call => call.op), ['play'], 'the destination track is dispatched');
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the preparing clip joins the destination frame load');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false,
    'the guest callback stays occupied through the clip preparation, like the blocking prepare');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  h.startPlay();
  await flush();
  assert.equal(settled, true, 'the same frame continues once the clip has started');
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  h.c.clearNativeFrameLoad(h.session, h.c.request);
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null);
});

test('S21-V01: a repeated live track is not prepared again and holds no frame', async () => {
  const h = fixture();
  // A first cold request owns the preparation.
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier);
  h.startPlay();
  await flush();
  h.c.clearNativeFrameLoad(h.session, h.c.request);
  // PlayBgmSound 0x5c6f0..0x5c720: the live same-index clip only restarts and
  // returns without entering the new-clip prepare branch.
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  assert.equal(h.calls.filter(call => call.op === 'play').length, 1);
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null,
    'a coalesced live track adds no preparation to the frame');
});

// MenuFrame_SetElementFunc 0x51ee4: 0x51f24 mov r0,#8 -> 0x51f28
// SM_loadBgSoundClip 0x5c9d0, then 0x51f2c mov r0,#1 -> 0x51f30 SM_PlayBg
// 0x5c76c, i.e. an ordinary (non map-entry) Process installs and starts the
// clip synchronously. TitleFrame_Render 0x5e124 also plays through the same
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> AudioBridge.playMusic
// (classes.dex 0x3bc84/0x3bc8a) chain.
test('S21-V01: every pack1 cold clip holds its owning callback, not only map entry', async () => {
  const h = fixture();
  h.c.ensureTrack('bgm:3', h.c.request);
  assert.deepEqual(h.calls.map(call => call.op), ['play']);
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the ordinary menu/title clip joins the frame load');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false, 'the guest callback stays inside MediaPlayer.prepare');
  h.startPlay();
  await flush();
  assert.equal(settled, true);
});

// GameFrame_Process 0x3dd94 -> SM_checkAndPlayBgm 0x5cab8 -> CheckAndPlayBGM
// 0x5c9f0 -> PlayBgmSound 0x5c6c4 runs inside Process; the loaded->ready
// start is issued by the sound manager itself, i.e. it never passes through
// ensureTrack. It still prepares a new MediaPlayer inside the same callback.
test('S21-V01: an internal CheckAndPlayBGM start holds the same frame', async () => {
  const h = fixture();
  // PlayBgmSound 0x5c718 records the clip index/loop for a later owner call.
  h.c.audioOwner.startBgm('bgm:1', '/audio/room.ogg');
  h.startPlay(); // settle the initial play so only the service start is cold
  await flush();
  // The inherited release stands in for releaseMap freeing the clip while
  // _iBgIdx keeps bgm:1; ROP1-B58 reloads equal-index map entries instead.
  h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  assert.equal(h.c.audioOwner.reserveNativeBgm(), true);
  h.c.serviceNativeMapBgm(h.c.request);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null,
    'the load-only owner call prepares the element without starting it');
  h.c.serviceNativeMapBgm(h.c.request);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the internal start prepares inside the same Process');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false);
  h.startPlay();
  await flush();
  assert.equal(settled, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v01-callback-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v01-callback-bgm-hold", async () => {
// The pack-1 guest callback (timerCB 0x56874) runs Process 0x56894, Render
// 0x56898, the BGM check 0x568c8 (CheckPlayBGM 0x5c9f0 -> PlayBgmSound
// 0x5c6c4) and only then MyTimer_setTimerAfterPaint 0x56778/0x56780. A new
// clip's MediaPlayer.prepare (AudioBridge.playMusic, classes.dex 0x3bc84)
// therefore blocks the whole callback: no Render can precede it and the timer
// cannot re-arm before it returns. The fake paint and player below are the
// controlled render/transport boundaries; the frame loop, the title dismiss
// Process, ensureTrack, the audio owner and the load barrier are the real
// production owners.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

const EXTRACTED = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'frameLoop', 'nextTickAnchor',
  'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
  'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
  'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'backToTitle', 'syncTitleDestinationMusic'];
// Barrier/owner helpers added by this fix; absent at the base commit.
const HELPERS = ['queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'dropStaleNativeFrameLoad', 'awaitNativeFrameLoad', 'nativeFrameLoadOwner',
  'queueNativeBgmPrepare'];

const noop = () => {};
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };

function installHelpers(c) {
  vm.runInContext(extractHostFunctions(source, EXTRACTED).source, c);
  for (const name of HELPERS) {
    try { vm.runInContext(fnSource(name), c); } catch { /* absent before the fix */ }
  }
  try {
    vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  } catch { /* absent before the fix */ }
}

function createAudio(c, plays, calls) {
  return c.createAudioOwner({ notify: noop, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          calls.push({ op: 'play', src });
          let release;
          const promise = new Promise(resolve => { release = resolve; });
          plays.push({ src, promise, release });
          return promise;
        },
        pause() {},
        removeAttribute() { this.src = ''; },
        load() {} };
    } });
}

// TitleFrame_KeyPressed 0x5e224 reserves loader4 (0x4d548) and Finalize
// 0x5e1dc releases the old clip; the loader's Process installs MenuFrame,
// whose SetElementFunc 0x51ee4 loads clip 8 (0x51f28) and plays it
// (0x51f30) before the menu Render.
function titleFixture() {
  let now = 100000;
  const log = [], errors = [], plays = [], calls = [];
  const menu = createNativeTitleMenu({ createdAt: 90000, now: () => now, hasCheckpoint: false,
    endings: [], deferTitleDismiss: true, getProcessFrame: () => c.gameFrame });
  const frame = createBusyFrame({ ready: () => true });
  const c = {
    GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, session: null,
    screen: 'title', request: 7, titleMenu: menu, pendingNativeTitleDismiss: null,
    pendingNativeTitleContinue: null, gameFrame: 11, titleFrame: 11, titleMount: null,
    TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50, lastTick: 100000, lastPlaytimeTick: 100000,
    appHidden: false, rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'bgm:8', bgmPlayOk: true, muted: false, bgmEnabled: true,
    gate: { isCurrent: token => token === c.request },
    renderer: { generation: 0, invalidate: Renderer.prototype.invalidate },
    pack1FrameDelivery: frame,
    syncChrome() {}, refreshTitleMount() {}, tickTimer() {},
    requestAnimationFrame() {}, notify() {}, reportError: error => errors.push(error),
    buildTitleMenuPlan: state => ({ owner: state.owner, revision: state.revision,
      view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    prepareAndPaintMenu: async (_renderer, _art, plan) => {
      log.push(['paint', now, plan.view]); return 'painted';
    },
    drawTitle: async () => { log.push(['title-paint', now]); },
    paintRankingOverlay: async () => 'painted',
    paintTitleMenuOverlay: async () => {
      log.push(['paint', now, c.titleMenu?.state?.view]); return 'painted';
    },
    Date: { now: () => now },
    // ROP1-B66 (S18-02): frameLoop samples the pack-1 frame clock.
    gameTouchClock: () => now,
    nativeFrameLoad: null,
  };
  vm.createContext(c);
  installHelpers(c);
  c.audioOwner = createAudio(c, plays, calls);
  c.frameLoop.nativeTimer = { period: 50, deadline: 100050, busy: false, epoch: 0 };
  return { c, frame, menu, log, plays, calls, errors,
    setNow(value) { now = value; } };
}

test('S21-V01: loader4 main-menu Render waits for the clip8 prepare', async () => {
  const h = titleFixture();
  h.c.reserveNativeTitleDismiss();
  assert.equal(h.c.nativeTitleDismissOwnsInput(), true);
  h.setNow(100060);
  h.c.frameLoop(100060);
  await flush();
  // MenuFrame_SetElementFunc loads+plays clip 8 inside this Process; the
  // MediaPlayer.prepare is still pending, so no Render/timer re-arm may run.
  assert.deepEqual(h.log.filter(entry => entry[0] === 'paint'), [],
    'the main-menu paint cannot precede the clip preparation');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'timerCB 0x56874 stays busy');
  assert.equal(h.frame.busy, true, 'the guest input lock stays held');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100050, 'no re-arm while preparing');
  assert.deepEqual(h.errors, []);

  h.plays[0].release();
  await flush();
  assert.deepEqual(h.log.filter(entry => entry[0] === 'paint').map(entry => entry.slice(0, 3)),
    [['paint', 100060, 'main']], 'the same callback paints once the clip has started');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.ok(h.c.frameLoop.nativeTimer.deadline > 100060);
  assert.deepEqual(h.errors, []);
});

// GameFrame_Process 0x3dd94 -> SM_checkAndPlayBgm 0x5cab8 -> CheckAndPlayBGM
// 0x5c9f0: a retained clip that is loaded but not playing is started by the
// timer tail (timerCB 0x568c8), still before the re-arm at 0x568d0.
function gameTailFixture() {
  let now = 100000;
  const log = [], errors = [], plays = [], calls = [];
  const frame = createBusyFrame({ ready: () => true });
  const session = { gamePack: { id: 1 }, wait: null, pendingLoader: null,
    snapshot: () => ({ wait: null, mapId: 0 }) };
  const c = {
    GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio,
    screen: 'game', request: 9, session, halt: null, paused: false, appHidden: false,
    gate: { isCurrent: token => token === c.request },
    minimapController: { isOpen: () => false }, nativeMenu: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false }, quickSaveState: null, mg: null, lastSnap: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 100000, playtimeMs: 0,
    lastTick: 100000, gameTickMs: 55, TITLE_CADENCE_MS: 50, lastMenuTick: 0, lastQuickRetry: 0,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    requestAnimationFrame: noop, notify: noop, syncChrome: noop,
    reportError: error => errors.push(error),
    processNativeTitleReturn: () => false,
    tickTimer: () => {},
    pack1FrameDelivery: frame,
    Date: { now: () => now },
    // ROP1-B66 (S18-02): frameLoop samples the pack-1 frame clock.
    gameTouchClock: () => now,
    nativeFrameLoad: null,
  };
  c.gameStep = () => {
    // The Process-side owner call only prepares the retained clip
    // (0x3dd94 loads; 0x3ddb0's firstDraw play is the next tail case).
    c.audioOwner.serviceNativeBgm();
    log.push(['process', now]);
    return Promise.resolve('painted');
  };
  vm.createContext(c);
  installHelpers(c);
  c.audioOwner = createAudio(c, plays, calls);
  c.frameLoop.nativeTimer = { period: 55, deadline: 100055, busy: false, epoch: 0 };
  return { c, frame, session, log, plays, calls, errors,
    setNow(value) { now = value; } };
}

test('S21-V01: the timer-tail clip start holds completion and the re-arm', async () => {
  const h = gameTailFixture();
  const src = '/audio/room.ogg';
  // Ground state: a released room clip whose index/src the sound manager
  // retained (releaseMap -> SM_ReleaseBgSnd keeps _iBgIdx).
  h.c.audioOwner.startBgm('bgm:1', src);
  h.plays[0].release();
  await flush();
  // The inherited release stands in for releaseMap freeing the clip while
  // _iBgIdx keeps bgm:1; ROP1-B58 reloads equal-index map entries instead.
  h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  assert.equal(h.c.audioOwner.reserveNativeBgm(), true);

  h.setNow(100060);
  h.c.frameLoop(100060);
  await flush();
  // CheckPlayBGM 0x568c8 started the loaded clip inside the tail; its
  // prepare is pending, so MyTimer_setTimerAfterPaint 0x56780 cannot run.
  assert.equal(h.calls.filter(call => call.op === 'play').length, 2,
    'the timer-tail service started the retained clip');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'timerCB 0x56874 stays busy');
  assert.equal(h.frame.busy, true, 'the guest input lock stays held');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100055, 'no re-arm while preparing');
  assert.deepEqual(h.errors, []);

  h.plays[1].release();
  await flush();
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  // Approved ROP1-B111 (S18-02): non-20fps game period (55ms) schedules from due boundary (100055 + 55 = 100110) after prepare settles.
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100110,
    'the re-arm samples after the preparation while preserving the 55ms phase');
  assert.deepEqual(h.errors, []);
});

// Native LoadFrame_Process dispatch (0x4d6f4..0x4d70c) sends loadWhat 5 to
// 0x4d768, which falls through to Finalize; Finalize calls
// MenuFrame_SetElementFunc at 0x4d688,
// which loads/plays clip8 at 0x51f28/0x51f30. DEX prepare 0x3bc84/start
// 0x3bc8a returns only at 0x3bc90, before timerCB Render 0x56898 and
// rearm 0x568d0.
function loader5Fixture() {
  let now = 100000;
  const log = [], errors = [], plays = [], calls = [];
  const frame = createBusyFrame({ ready: () => true });
  const pendingLoader = { kind: 5, reason: 'gameover-menu', gameOverId: 3 };
  const lastSnap = { wait: 'loader', pendingLoader, mapId: 0 };
  const session = {
    gamePack: { id: 1 },
    wait: 'loader',
    pendingLoader,
    snapshot: () => lastSnap,
    tick: () => {},
  };
  const c = {
    GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio,
    screen: 'game', request: 9, session, halt: null, paused: false, appHidden: false,
    gate: {
      isCurrent: token => token === c.request,
      issue: () => ++c.request,
    },
    minimapController: { isOpen: () => false, forceClose: () => {} },
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0 }) },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset: () => {} },
    quickSaveState: null, mg: null, lastSnap,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 100000, playtimeMs: 0,
    lastTick: 100000, gameTickMs: 55, TITLE_CADENCE_MS: 50, lastMenuTick: 0, lastQuickRetry: 0,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    requestAnimationFrame: noop, notify: noop, syncChrome: noop,
    reportError: error => errors.push(error),
    processNativeTitleReturn: () => false,
    consumeEntryEffects: () => {},
    pauseWithBoundary: error => errors.push(error),
    tickTimer: () => {},
    pack1FrameDelivery: frame,
    Date: { now: () => now },
    // ROP1-B66 (S18-02): frameLoop samples the pack-1 frame clock.
    gameTouchClock: () => now,
    nativeFrameLoad: null,
    titleMenu: null,
    titleBtn: { hidden: false },
    startBtn: { hidden: false },
    nextBtn: { hidden: false },
    pauseBtn: { hidden: false },
    liveEl: { textContent: '' },
    portraits: { reset: () => {} },
    placedSprites: { reset: () => {} },
    detachChoiceOwner: () => {},
    hideFrameError: () => {},
    stopTimer: () => {},
    destroyMinigame: () => {},
    closeNativeMenuSilent: () => {},
    buildTitleMenu: () => {
      c.titleMenu = createNativeTitleMenu({
        createdAt: 90000, now: () => now, hasCheckpoint: false, endings: [],
        deferTitleDismiss: true, getProcessFrame: () => c.gameFrame,
      });
    },
    refreshTitleMount: () => {},
    requestTitlePaint: () => {},
    paintTitleMenuOverlay: async () => {
      log.push(['paint', now, c.titleMenu?.state?.view]);
      return 'painted';
    },
    drawTitle: async () => { log.push(['title-paint', now]); },
    gameFrame: 0,
    quickSaveGen: 0,
    INSPECT: false,
  };
  vm.createContext(c);
  installHelpers(c);
  c.audioOwner = createAudio(c, plays, calls);
  c.frameLoop.nativeTimer = { period: 55, deadline: 100055, busy: false, epoch: 0 };
  return { c, frame, session, log, plays, calls, errors, setNow(v) { now = v; } };
}

test('S21-V01: loader5 main-menu Render waits for the clip8 prepare', async () => {
  const h = loader5Fixture();
  h.setNow(100060);
  h.c.frameLoop(100060);
  await flush();
  assert.deepEqual(h.log.filter(entry => entry[0] === 'paint'), [],
    'the main-menu paint cannot precede the clip preparation');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'timerCB 0x56874 stays busy');
  assert.equal(h.frame.busy, true, 'the guest input lock stays held');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100055, 'no re-arm while preparing');
  assert.deepEqual(h.errors, []);

  h.plays[0].release();
  await flush();
  assert.deepEqual(h.log.filter(entry => entry[0] === 'paint').map(entry => entry.slice(0, 3)),
    [['paint', 100060, 'main']], 'the same callback paints once the clip has started');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.frame.busy, false);
  assert.ok(h.c.frameLoop.nativeTimer.deadline > 100060);
  assert.deepEqual(h.errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v02-instant-frame-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v02-instant-frame-reset", async () => {
      const makeRoomHost = __imp_0_makeRoomHost;
// S21-V02: a same-Render 0-opcode hotspot event resets MainFrame._iFrame.
//
// Native ground truth (libroomofprey1.arm32):
// - Cursor_doingOkKey 0x309e4: at 0x30a1c..0x30a20 calls EventMgr_OnEventMsgOkKey
//   0x394e8, which queues the matched function and calls EventMgr_tickEvent 0x39510.
// - EventMgr_tickEvent 0x39510: at 0x3960c calls EventMgr_tick 0x39380; when the
//   function has no yielding opcode the tick returns 0 and 0x39654 calls
//   EventMgr_endEvent 0x3800c plus GameFrame_SetElementFunc in the same Render.
// - EventMgr_endEvent 0x3800c -> EventMgr_initTemp 0x37f64 -> EventMgr_initTextBox
//   0x36000, which at 0x36088 calls MainFrame_Get 0x5693c and at 0x360b4 stores 0
//   into MainFrame._iFrame. That shifts EventMgr_drawDnArrow 0x36114 (%6) and
//   portrait lip-sync (%3) in the room.
// The port now applies the same reset (gameFrame, flashlightPhase, lastDialogueKey,
// portraits) when finishNativeCursorPaint dispatches an instant event that is idle
// again in the same room. The tick began idle, so gameStep's retiredEvent branch
// never runs for this case.

async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  m.bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/font.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.fingerprint = fingerprintOf(rawManifest);
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadTrackedRoomModules(root);
const roomHost = extractRoomHost(source);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydownNode = ast.body.find((n) => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression'
  && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document'
  && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.ok(keydownNode, 'top-level gameplay keydown listener exists');
const keydownSource = source.slice(keydownNode.expression.arguments[1].start, keydownNode.expression.arguments[1].end);

const extraHostSource = extractHostFunctions(source, [
  'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
  'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
  'processNativeCursorInput', 'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt',
  'finishNativeCursorPaint', 'confirmAt', 'consumeEntryEffects', 'moveSessionCursor',
  'tapUsesItem', 'shouldPauseTimerOnConfirm', 'advanceInput',
  'releaseNativeRoomKey', 'resetActorAction', 'cycleItemAction',
  'frameLoop', 'nextTickAnchor', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
  'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint',
  'gameTouchClock', 'requestQuickSave', 'processQuickSaveOpen', 'processQuickSaveRender',
  'quickSaveIsCurrent', 'pendingQuickSaveIsCurrent', 'failQuickSave', 'quickSaveOwnsInput',
  'quickSavePhase', 'requestQuickSavePaint', 'ackQuickSave', 'stampQuickSavePaint',
  'quickSaveRetryDue', 'saveToSlot', 'keyContextAllows', 'openReferenceShortcut',
  'openNativeMenu', 'commitNativeMenuOpen', 'closeNativeMenuSilent', 'nativeMenuArtAvailable',
  'composeMenuFrame',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
  'pack1InputLive', 'dispatchHudAction', 'routeCanvasPointer', 'mapTitleText', 'menuUiText',
]).source;

const noop = () => {};

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function drainOpeningToIdle(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'map reached room idle');
}

function makeMenuDouble() {
  let state = { open: false, epoch: 0, rev: 0, tab: 0, leaf: false, notice: null, choiceRef: false };
  return {
    isOpen: () => state.open,
    snapshot: () => ({ ...state }),
    open(tab = 0) {
      state = { ...state, open: true, tab, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    close() {
      state = { ...state, open: false, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    syncExternal() {},
    setBagSel() {},
  };
}

function makeHost({ mapId = 0 } = {}) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const { ctx: c } = makeRoomHost(roomHost, modules, dims.w, dims.h);
  const session = new GameSession({ ...modules.originalContext });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];
  const menu = makeMenuDouble();

  Object.assign(c, modules.actions, quick, {
    GAME_PACK: session.gamePack,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    catalogs: modules.catalogs,
    getUiText: catalogModule.getUiText,
    imageDimensions: modules.originalContext.imageDimensions,
    fingerprint: modules.fingerprint,
    QUICK_SLOT,
    localStorage,
    saveGame,
    canSaveAt,
    describeCommonNoticeDraw,
    paintCommonNotice,
    hitTestHudBottom,
    isUnconfirmedChoiceSnapshot,
    shortMenuLeafFor,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false,
    lastSnap: session.snapshot(),
    lastMapId: mapId,
    request: 1,
    screen: 'game',
    splash: null,
    titleMenu: null,
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    menuAcquireQueue: [],
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 2500,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: noop,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000, runningRemainingMs: 600000, bankedElapsedMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; return 1; },
    gate: { isCurrent: (token) => token === c.request },
    frameErrorOwnsGameplay: () => false,
    isFrameErrorVisible: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    nativeMenu: menu,
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => notices.push(msg),
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: (msg) => notices.push(msg),
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    INSPECT: false,
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: () => 'painted',
    processNativeQuitSaveRender: () => true,
    acquireModelForPopup: () => null,
    resetOverviewPresentation: noop,
    closeSecondary: () => { c.secondary = null; },
    clearMenuDrafts: noop,
    ensureNativeMenuLayer: () => null,
    mountNativeMenuLayer: noop,
    syncNativeMenuLayer: Object.assign(() => {}, { coveredInert: new Set() }),
  });

  installHostInputState(c);
  vm.runInContext(extraHostSource, c);
  c.auditKeydown = vm.runInContext(`(${keydownSource})`, c);
  if (typeof c.createPortraitTracker === 'function') {
    c.portraits = c.createPortraitTracker({ nativePack1: true });
  }

  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules);
  const composeRec = makeRecordingRenderer(modules);
  rec.renderer.setFont(modules.bitmapFont);
  rec.renderer.composeCanvas = composeRec.renderer.canvas;
  rec.renderer.compositionFrame = () => rec.renderer.composeCanvas;
  c.renderer = rec.renderer;

  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = origRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);

  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return { c, session, menu, notices, frame, flush, tapCanvas, setTime: (time) => { now = time; } };
}

function worldTap(session, mapId, wx, wy) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[mapEntry.imageId].w,
    modules.originalContext.imageDimensions[mapEntry.imageId].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  return modules.viewport.worldToScreen(wx, wy, geom);
}

test('S21-V02: Map 5 zone event 3 (function 8, 0-opcode) zeroes gameFrame in the dispatching Render', async () => {
  const h = makeHost({ mapId: 5 });
  setSwitchEvent(h.session.game, 37, 1);
  h.session.drainEffects();
  // Tap world (13, 25) hits Map 5 zone event 3 (zone box 6..21, 18..32).
  h.tapCanvas(worldTap(h.session, 5, 13, 25));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  await h.frame(1165); // paints examine 2/4
  await h.frame(1220); // paints examine 3/4
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(h.session.wait, null);
  assert.equal(isRoomIdle(h.session.snapshot()), true);

  // Seed the per-event phases the native initTextBox zeroes.
  let portraitResets = 0;
  const origReset = h.c.portraits.reset;
  h.c.portraits.reset = () => { portraitResets += 1; return origReset.call(h.c.portraits); };
  h.c.gameFrame = 8;
  h.c.flashlightPhase = 2;
  h.c.lastDialogueKey = '5:0:0:0:sentinel';

  await h.frame(1275); // paints examine 4/4 and dispatches function 8 (0-opcode, ends at once)
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'function 8 ended inside the same dispatch');
  assert.equal(h.c.gameFrame, 0, 'EventMgr_initTextBox 0x360b4 zeroes MainFrame._iFrame in the dispatching Render');
  assert.equal(h.c.flashlightPhase, 0, 'Approved ROP1-B234 phase resets with the counter');
  assert.equal(h.c.lastDialogueKey, null, 'dialogue key resets with the counter');
  assert.equal(portraitResets, 2, 'gameStep sentinel + same-Render instant reset both call portraits.reset');

  // The next dialogue starts from phase 0: one more Process makes gameFrame 1
  // (EventMgr_drawDnArrow 0x36114 bounces when _iFrame % 6 == 1 on its first frame).
  await h.frame(1330);
  assert.equal(h.c.gameFrame, 1, 'next dialogue first arrow bounce falls on its first frame');
});

test('S21-V02 control: an ordinary Map 0 door event does not reset at dispatch, only at retire', async () => {
  const h = makeHost({ mapId: 0 });
  h.tapCanvas(worldTap(h.session, 0, 80, 105));
  await h.frame(1055);
  await h.frame(1110);
  await h.frame(1165);
  await h.frame(1220);
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  h.c.gameFrame = 8;
  h.c.flashlightPhase = 2;

  await h.frame(1275); // dispatches door event 2 (not instant, stays busy)
  assert.notEqual(h.session.wait, null, 'ordinary door event stays busy after dispatch');
  assert.notEqual(h.c.gameFrame, 0, 'no same-Render reset for a yielding function');
  const afterDispatch = h.c.gameFrame;
  // While the yielding event is busy, the counter keeps advancing (never zeroed
  // at dispatch); the existing retiredEvent path still zeroes it when the
  // event later finishes.
  await h.frame(1330);
  await h.frame(1385);
  assert.notEqual(h.c.gameFrame, 0, 'yielding event does not zero at dispatch or while busy');
  assert.ok(h.c.gameFrame > afterDispatch, 'MainFrame keeps counting while the ordinary event runs');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-b221-empty-transfer-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-b221-empty-transfer-slot", async () => {
/**
 * Approved ROP1-B221 (S12-V01, round 22): the transfer picker owns row
 * zones only for the recipients drawn on the current page.
 *
 * CharMenu_checkTouchPoint 0x2f644..0x2f654 tests
 * Menu_ProcessTouchListPage(_charMenu, 68, y0); that function installs zones
 * only for getLinePerPage(menu, curPage) rows (0x51b8c, loop 0x51be8..0x51c04,
 * 0x51c3c returns 0) so an empty slot on the last page has no zone. When the
 * row test misses, CharMenu_checkTouchPoint 0x2f66c..0x2f67c calls
 * MainFrame_checkScrollBar(175, CharMenu_getScrollBarY()=117, 88) 0x4de3c:
 * upper (165-10, 117-10, 35, 54) sends -1 at 0x4dee0, lower
 * (165-10, 117+44, 35, 54) sends -2 at 0x4dec4; CharSelMenu_KeyPressed
 * 0x2fb80 tail-calls key_UpDown 0x515f0, moving (and wrapping) the selection.
 *
 * The round-21 grown Pack-1 row target (x68..170, rowY-4..rowY+15;
 * Approved ROP1-B215 / ROP1-B221) applies to a PAINTED row. The tests drive
 * the production host router handleNativeMenuPointer through the same
 * notebook/bag/전달 setup used by the shipped game (real menu owner, real
 * snapshot, real recipient list); only rendering and audio are stubbed.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const noop = () => {};

/**
 * Real host: notebook -> bag slot 0 -> action popup row 3 (전달) -> second
 * confirm opens the recipient picker. `rows` are the state-1 character rows
 * the room unlocked; `pack` selects the shared menu for the pack 2-6 control.
 */
function makePickerHost(rows, pack = 1) {
  const base = makeS05TouchHost({ pack });
  const { c, session } = base;
  for (const row of rows) setSwitchChar(session.game, row, 1);
  insertItem(session.game, 13);
  Object.assign(c, {
    catalogs,
    lastSnap: session.snapshot(),
    createNativeMenu,
    resolveMenuAction,
    unlockedCharacters,
    openTransferSlot,
    transferItemTo,
    inspectItem,
    getProfileName,
    savePopupArmedTuple,
    restorePopupArmedTuple,
    discardPopupArmedTuple,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    armedUseSlot: null,
    useCursorArmed: false,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    MENU_ACTION_ALLOW: new Set(['transfer']),
    syncChrome: () => { c.lastSnap = session.snapshot(); },
    notify: noop,
    renderer: { invalidate: noop, present: noop },
    audioOwner: { markNativeRoomReturn: noop },
    focusCanvas: noop,
    closeSecondary: () => { c.secondary = null; },
    retireAcquireMount: noop,
    menuUiText: (_id, fallback) => fallback,
  });
  loadFunctions(c, [
    'menuRecipients', 'menuTransferDisabled', 'handleNativeMenuPointer',
    'handleMenuEffect', 'closeNativeMenu', 'clearMenuDrafts',
    'runItemMenuEffectAction', 'itemMenuOwnsPoint', 'charSelOwnsPoint',
  ]);
  c.nativeMenu = vm.runInContext(exprSource('nativeMenu'), c);
  c.nativeMenu.open(0);
  c.nativeMenu.confirm();
  c.handleMenuEffect(c.nativeMenu.touchSlot(0));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  assert.notEqual(c.transferDraft, null, '전달 picker is open');
  return { c, session };
}

const selectedAbs = (h) => {
  const s = h.c.nativeMenu.snapshot();
  return s.transferPage * 5 + s.transferSel;
};
const tap = (h, x, y) => h.c.handleNativeMenuPointer({ x, y });
/** Put the picker on `abs` without going through the router. */
function park(h, abs) {
  if (selectedAbs(h) !== abs) h.c.nativeMenu.touchTransfer(abs);
  assert.equal(selectedAbs(h), abs, `selection parked on ${abs}`);
}
/** Row slot geometry used by the Pack-1 transfer chooser. */
const rowTop = (r) => 120 + 21 * r - 4;
const ROW_BOTTOM = (r) => rowTop(r) + 19; // rowY-4..rowY+15

test('ROP1-B221: 7 recipients, page 2 — every pixel beside an empty slot scrolls like the APK', () => {
  // map 0 event 2 unlocks rows 0,2,6,8,13,15,19 (7 recipients: page 2 has
  // rows 5 and 6, empty slots r=2, r=3, r=4).
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19]);
  assert.equal(h.c.menuRecipients().length, 7);
  park(h, 5);
  assert.deepEqual([h.c.nativeMenu.snapshot().transferPage, h.c.nativeMenu.snapshot().transferSel], [1, 0]);

  // Empty slot y ranges: 158..177 (r=2), 179..198 (r=3), 200..219 (r=4).
  // Upper half (port strict bounds, Approved ROP1-B136): 107..160 -> -1.
  for (let y = 158; y <= 160; y++) {
    for (let x = 165; x <= 170; x++) {
      park(h, 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), 4, `(${x},${y}) is the upper scroll half (APK -1, wraps 5 -> 4)`);
    }
  }
  // Lower half: 161..215 -> -2. y=161 is the B136 shared edge (down).
  const emptyRanges = [[161, 177], [179, 198], [200, 215]];
  for (const [from, to] of emptyRanges) {
    for (let y = from; y <= to; y++) {
      for (let x = 165; x <= 170; x++) {
        park(h, 5);
        tap(h, x, y);
        assert.equal(selectedAbs(h), 6, `(${x},${y}) is the lower scroll half (APK -2, 5 -> 6)`);
      }
    }
  }
  // x<=164 beside an empty slot is outside both the row zone (no recipient)
  // and MainFrame_checkScrollBar's 165..200 strip: inert.
  for (const [x, y] of [[164, 185], [100, 185], [68, 200], [67, 170]]) {
    park(h, 5);
    tap(h, x, y);
    assert.equal(selectedAbs(h), 5, `(${x},${y}) beside an empty slot stays inert`);
  }
  // x171..199 is outside the row union and stays the native scroll strip.
  for (const x of [171, 180, 199]) {
    park(h, 5);
    tap(h, x, 185);
    assert.equal(selectedAbs(h), 6, `(${x},185) keeps the native lower half`);
  }
});

test('ROP1-B221: 8 recipients, page 2 — empty slots still pass to the scrollbar; drawn rows win', () => {
  // map 0 function 9 unlocks rows 0,2,6,8,13,15,19,23 (8 recipients: page 2
  // has rows 5,6,7; empty slots r=3, r=4).
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23]);
  assert.equal(h.c.menuRecipients().length, 8);
  park(h, 5);

  // Every pixel of the drawn rows still selects that recipient, even the
  // x165..170 columns that overlap the scrollbar halves (Approved B215/B221).
  for (const [r, abs] of [[0, 5], [1, 6]]) {
    for (let y = rowTop(r); y <= ROW_BOTTOM(r); y++) {
      for (let x = 68; x <= 170; x++) {
        park(h, 7);
        tap(h, x, y);
        assert.equal(selectedAbs(h), abs, `drawn row ${r} pixel (${x},${y}) selects ${abs}`);
      }
    }
  }
  // Drawn row r=2 (abs 7, y158..177) keeps every pixel, including the
  // x165..170 columns that overlap the upper half at y158..160.
  for (let y = rowTop(2); y <= ROW_BOTTOM(2); y++) {
    for (let x = 68; x <= 170; x++) {
      park(h, 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), 7, `drawn row 2 pixel (${x},${y}) selects 7, not the scroll half`);
    }
  }

  // Empty slots r=3 (179..198) and r=4 (200..219): the lower half moves 5 -> 6.
  for (const [from, to] of [[179, 198], [200, 215]]) {
    for (let y = from; y <= to; y++) {
      for (let x = 165; x <= 170; x++) {
        park(h, 5);
        tap(h, x, y);
        assert.equal(selectedAbs(h), 6, `empty-slot pixel (${x},${y}) is the lower scroll half`);
      }
    }
  }
  for (const [x, y] of [[164, 185], [100, 200], [67, 190]]) {
    park(h, 5);
    tap(h, x, y);
    assert.equal(selectedAbs(h), 5, `(${x},${y}) beside an empty slot stays inert`);
  }
});

test('ROP1-B221: tapping the selected drawn row confirms the transfer', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23]);
  park(h, 7);
  const profile = h.c.menuRecipients()[7].profile;
  tap(h, 100, 165); // drawn row r=2, abs 7
  assert.equal(h.c.nativeMenu.isOpen(), false, 'selected drawn row confirms and closes the picker');
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.session.game.useData[2], profile, 'the chosen recipient profile is applied');
});

test('ROP1-B221: the full first page keeps every row target', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19]);
  // Page 1 has five recipients: all five row slots exist, including the
  // x165..170 columns that overlap the scrollbar halves.
  park(h, 4);
  for (const [r, abs] of [[0, 0], [1, 1], [2, 2], [3, 3]]) {
    for (const [x, y] of [[68, rowTop(r)], [100, rowTop(r) + 10], [165, rowTop(r)], [170, ROW_BOTTOM(r)]]) {
      park(h, (abs + 1) % 5);
      tap(h, x, y);
      assert.equal(selectedAbs(h), abs, `first-page row ${r} pixel (${x},${y}) selects ${abs}`);
    }
  }
  // Row 4's upper edge y200..204 lies in the lower scroll half only for
  // x171+; the drawn row still owns x68..170.
  for (const [x, y] of [[68, 200], [100, 210], [165, 200], [170, 219]]) {
    park(h, 3); // leave row 4 before the tap so it selects, not confirms
    tap(h, x, y);
    assert.equal(selectedAbs(h), 4, `first-page row 4 pixel (${x},${y}) selects 4`);
  }
});

test('ROP1-B221: packs 2-6 keep the native 92x11 row and scrollbar routing', () => {
  const h = makePickerHost([0, 2, 6, 8, 13, 15, 19, 23], 2);
  assert.equal(h.c.menuRecipients().length, 8);
  park(h, 5);
  // Native 92x11 row: x165..170 is already the scrollbar strip, x100 beside
  // the empty slot is the unchanged inert cell (the row loop still runs all
  // five slots for packs 2-6).
  tap(h, 100, 185);
  assert.equal(selectedAbs(h), 5, 'pack 2 x100 beside an empty slot stays inert');
  tap(h, 165, 185);
  assert.equal(selectedAbs(h), 6, 'pack 2 x165 keeps the lower scroll half');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-confirm-render-phone-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-confirm-render-phone-keys", async () => {
// S22-06 follow-up: the Pack-1 confirm-render FIFO must carry only keys the
// Android host forwards.
//
// MainActivity.dispatchKeyEvent (classes.dex code_off 0x3d574) calls
// MainActivity.toWipiKey (0x3d634) and queues the key through
// GameSurface.queueKey only for a nonzero result (pc0x11..0x19 =
// 0x3d5a6..0x3d5b4, queue at pc0x20..0x2f = 0x3d5c4..0x3d5e2). toWipiKey
// maps KEYCODE_BACK, KEYCODE_ENTER, KEYCODE_0..9, KEYCODE_STAR,
// KEYCODE_POUND and KEYCODE_DPAD_*/-CENTER; every other code returns 0 and
// falls through to Activity.dispatchKeyEvent (0x3d5b6). The confirm render's
// own FIFO is the Android GL event queue: keys pressed while
// NewGameSub_Render 0x599cc/0x59c58 is running are replayed after that
// Render, and NewGameSub_keyPressDelete 0x596fc consumes the next delivered
// key without inspecting it. A browser-only key must therefore never enter
// the FIFO, or it acknowledges the freshly painted delete notice.

/**
 * Whole production keydown listener with a real title controller already in
 * the native confirm render (NewGameSub_Render in flight). The pending
 * confirmation point is the real beginConfirmRender entry: it consumes the
 * point, installs the FIFO and returns the start-fresh loader intent.
 */
function confirmRenderFixture() {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  menu.pressKey('any'); // title -> main (TitleFrame_KeyPressed 0x5e1e8)
  menu.pressKey('ok'); // main row 0 -> new
  menu.pressKey('up'); // new row -> 새 게임
  menu.pressKey('ok'); // new -> fresh confirmation
  menu.pressKey('left'); // 아니오 -> 예
  menu.touch(90, 260); // MainFrame_setTouchPoint latches the OK point
  const begin = menu.beginConfirmRender();
  assert.equal(begin?.intent?.type, 'start-fresh', 'fixture enters the fresh confirm render');
  assert.equal(begin.intent.replacesCheckpoint, true);
  assert.equal(menu.isConfirmRenderActive, true);

  const intents = [];
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent, isNativeActivatableTarget, isEditingTarget, isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent(intent) { intents.push(intent?.type ?? null); return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
  const fire = (key, code) => {
    const event = {
      key, code, target: { tagName: 'BODY' }, cancelable: true,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      defaultPrevented: false, repeat: false,
      preventDefault() { this.prevented = true; }, stopPropagation() {},
    };
    handle(event);
    return event;
  };
  return { menu, intents, fire };
}

test('S22-06 confirm-render FIFO never queues browser-only keys', () => {
  const h = confirmRenderFixture();
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    const event = h.fire(key, code);
    assert.equal(event.prevented, undefined, `${key} is not consumed`);
    assert.equal(h.menu.isConfirmRenderActive, true, `${key} leaves the render active`);
  }
  assert.deepEqual(h.menu.endConfirmRender(), [],
    'browser-only keys never enter the confirm-render replay');
});

test('S22-06 confirm-render FIFO keeps forwarded phone keys', () => {
  const h = confirmRenderFixture();
  const forwarded = [['ArrowUp', 'ArrowUp'], ['5', 'Digit5'], ['Enter', 'Enter'],
    [' ', 'Space'], ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3']];
  for (const [key, code] of forwarded) {
    const event = h.fire(key, code);
    assert.equal(event.prevented, true, `${key} is consumed`);
  }
  const queued = h.menu.endConfirmRender().map(entry => entry.key);
  assert.deepEqual(queued, ['up', 'ok', 'ok', 'ok', 'back', 'any', 'any']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-k01-symbol-first-keydown.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k01-symbol-first-keydown", async () => {
/**
 * S22-K01 rule (orchestrator ruling, follow-up round 2): the literal '#'
 * and '*' characters are the phone's # and * keys on key-down in every
 * pack-1 owner, however the keyboard layout produces them (Shift+3 and
 * Shift+8 on the common layouts), while the plain Digit3/Digit8 keys keep
 * their native digits and every OTHER shifted digit-row key is its digit.
 *
 * Native:
 * - MainActivity.toWipiKey (classes.dex code_off 0x3d634) maps Android
 *   KEYCODE_3/8 (10/15) to WIPI 51/56 ('3'/'8'), KEYCODE_STAR/POUND
 *   (17/18) to 42/35 ('*'/'#'), and never reads Shift (getMetaState is not
 *   called from dispatchKeyEvent 0x3d574). A PC keyboard has no separate
 *   #/* key, so the browser adapter keeps the literal characters as those
 *   phone keys; plain 3/8 still produce the native digits.
 * - EventMgr_KeyPressed 0x378fc accepts only isOkKey, raw DPAD_DOWN (-2,
 *   0x379a4) and '#' (0x379ac); MiniGame_KeyProc ID2 0x548bc..0x548c4
 *   (sub #0x31 / cmp #8 -> MiniGame_Puz_MovCheck 0x52f38) treats 0x31..0x39
 *   as cells; ID3 table 0x5446c (+0x10 index) sends '*' 42 to 0x54b88
 *   (layer 0), '0' 48 to 0x54bc0 (layer 1), '#' 35 to 0x54c38 (layer 2);
 *   the lock table 0x547b0 routes its digit pairs through key_UpDown
 *   0x515f0. Symbols are unused in ID2/ID4-6.
 * - GameFrame_KeyReleased 0x3cfe4 clears the held key on ANY key-up, and
 *   the forwarded UP code never changes with Shift: a key-up ends the hold
 *   the same physical key started (S22-K04).
 *
 * The tests drive production paths: the real src/app.js keydown listener
 * and real GameSession for the host owners, the real S05 host with the real
 * cursor/minimap owners for the room, and createMiniGameController for the
 * puzzle, slate and lock minigames.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const BODY = { tagName: 'BODY' };

// ---------------------------------------------------------------- host owners

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

/**
 * Real app.js keydown listener over a real GameSession for the dialogue,
 * delay, acquisition-popup, quicksave and in-game menu owners (same shape as
 * tests/rop1-s22-k02/k03/k05). The downstream presentation owners are not
 * under test here; their entry points are spied so an owner action is
 * observable.
 */
function makeGameHost(command, { quickSave = false, menu = false } = {}) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  const out = { acks: 0, minimapToggles: 0, menuCalls: [] };
  const menuStub = {
    isOpen: () => menu,
    snapshot: () => ({ noticeKind: null }),
    move: (direction) => out.menuCalls.push(['move', direction]),
    confirm: () => { out.menuCalls.push(['confirm']); return []; },
    cancel: () => { out.menuCalls.push(['cancel']); return []; },
    touchTab: (tab) => { out.menuCalls.push(['touchTab', tab]); return []; },
  };
  const c = {
    document: { activeElement: null },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: menuStub,
    minimapController: {
      isOpen: () => false,
      toggle: () => { out.minimapToggles += 1; },
    },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => quickSave,
    quickSavePhase: () => (quickSave ? 1 : null),
    ackQuickSave: () => { out.acks += 1; },
    quickSaveHashKeyRoute,
    quickSaveKeyDecision,
    isPhoneKeyEvent,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent,
    isRoomIdle,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => action(1),
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify: () => {},
    lastPanelSig: null,
    syncChrome: () => {},
    requestMenuPaint: () => {},
    handleMenuEffect: () => {},
    unlockAudio: () => {},
    toggleSoundMuted: () => {},
    toggleFullscreen: () => {},
    pageIndex: 0,
    revealShown: 0,
    pagesCache: { key: '', pages: [] },
    tickDialogueReveal: () => {},
  };
  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
    fnSource('keyContextAllows'),
    fnSource('skipEntryAllows'),
  ].join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return {
    session,
    out,
    press(key, code) {
      keydown({
        type: 'keydown', key, code, repeat: false,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        shiftKey: false, target: BODY, activeElement: null,
        defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
      });
    },
  };
}

// ------------------------------------------------------------------- the room

const roomHelperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

/** Real room owner: real GameSession cursor/minimap/notebook owners. */
function makeRoomHost() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let now = 1000;
  let minimapOpen = false;
  const minimapToggles = [];
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    catalogs,
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    minimapController: {
      isOpen: () => minimapOpen,
      toggle: () => { minimapOpen = !minimapOpen; minimapToggles.push(minimapOpen); },
    },
    toggleSoundMuted: () => {},
    toggleFullscreen: () => {},
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
    runAction: (_label, action) => action(1),
    cycleUseItem,
    isPhoneKeyEvent,
  });
  roomHelperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  const keyup = keyupScript.runInContext(c);
  return {
    ...h,
    c,
    minimapToggles,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      keydown({
        type: 'keydown', key, code, repeat: false, shiftKey: false,
        target: BODY, activeElement: null, preventDefault() {}, ...extra,
      });
    },
    up(key, code, extra = {}) {
      keyup({
        type: 'keyup', key, code, repeat: false, shiftKey: false,
        target: BODY, preventDefault() {}, ...extra,
      });
    },
    /** Run the real GameFrame_KeyProcess equivalent once. */
    process(t = 1010) {
      now = t;
      c.processNativeCursorInput();
    },
  };
}

const heldKey = h => h.session.nativeCursorInput?.key ?? null;
const cursorOf = h => h.session.snapshot().cursor;

// ---------------------------------------------------------------- minigames

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

function miniHarness({ id, board = null } = {}) {
  const time = clock(), session = createMiniGame(id);
  // Close the instruction popup; the tests exercise the active family map.
  session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board];
  session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
  });
  return { time, session, controller };
}

/** ID2 board whose blank is adjacent to `cell`, so that cell is movable. */
function puzzleBoardFor(cell) {
  const col = cell % 3;
  const neighbor = col < 2 ? cell + 1 : cell - 1;
  const board = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  board[neighbor] = 99;
  return { board, blank: neighbor };
}

function swapCells(board, cell) {
  const next = [...board];
  const blank = next.indexOf(99);
  next[blank] = next[cell];
  next[cell] = 99;
  return next;
}

function pressPuzzle(key, code, cell) {
  const { board } = puzzleBoardFor(cell);
  const h = miniHarness({ id: 2, board });
  try {
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    return h.session.snapshot().board;
  } finally { h.controller.destroy(); }
}

function pressSlate(key, code, { before = [] } = {}) {
  const h = miniHarness({ id: 3 });
  try {
    h.time.frame();
    for (const [priorKey, priorCode] of before) {
      h.controller.routeKeyEvent({ key: priorKey, code: priorCode });
      h.time.frame();
      h.controller.routeKeyUp({ key: priorKey, code: priorCode });
      h.time.frame();
    }
    const from = h.session.snapshot();
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    const to = h.session.snapshot();
    h.controller.routeKeyUp({ key, code });
    return { from, to };
  } finally { h.controller.destroy(); }
}

function pressLock(key, code, { before = [] } = {}) {
  const h = miniHarness({ id: 4 });
  try {
    h.time.frame();
    for (const [priorKey, priorCode] of before) {
      h.controller.routeKeyEvent({ key: priorKey, code: priorCode });
      h.time.frame();
      h.controller.routeKeyUp({ key: priorKey, code: priorCode });
      h.time.frame();
    }
    const from = h.session.snapshot();
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    const to = h.session.snapshot();
    h.controller.routeKeyUp({ key, code });
    return { from, to };
  } finally { h.controller.destroy(); }
}

// ------------------------------------------------------------ shared fixtures

const PHONE_HASH = [
  ['literal # / Digit3', '#', 'Digit3'],
  ['NumpadSubtract', '-', 'NumpadSubtract'],
];
const PHONE_STAR = [
  ['literal * / Digit8', '*', 'Digit8'],
  ['NumpadMultiply', '*', 'NumpadMultiply'],
];

// --------------------------------------------------------------- owner tests

describe('S22-K01 phone # key: #/Digit3 equals NumpadSubtract in every owner', () => {
  it('room: both records native ASCII35 history and starts no cursor/key action', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      h.process();
      assert.equal(h.session.nativeCursorInput.directionKeys.previousRawKey, 35, label);
      assert.equal(heldKey(h), null, label);
      assert.equal(h.c.pendingNativeMenuOpen, null, label);
      assert.deepEqual(cursorOf(h), before, label);
    }
  });

  it('dialogue: both set the native _bSkipEvent', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([34, 7, 34, 8]);
      h.press(key, code);
      assert.equal(h.session.snapshot().skipping, true, label);
    }
  });

  it('script delay: both set the native _bSkipEvent', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4]);
      h.press(key, code);
      assert.equal(h.session.snapshot().skipping, true, label);
    }
  });

  it('acquisition popup types 0/1/2: both close it like native #', () => {
    for (const command of [[23, 0], [53, 0, 1], [56, 0, 2]]) {
      for (const [label, key, code] of PHONE_HASH) {
        const h = makeGameHost(command);
        h.press(key, code);
        assert.equal(h.session.snapshot().popup, null, `${command}: ${label}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), true, `${command}: ${label}`);
      }
    }
  });

  it('quicksave completed notice: both acknowledge once', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4], { quickSave: true });
      h.press(key, code);
      assert.equal(h.out.acks, 1, label);
    }
  });

  it('menus: both are native skip keys and leave the notebook untouched', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [], label);
    }
  });

  it('puzzle ID2: both are unused symbols and move no tile', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { board } = puzzleBoardFor(2);
      assert.deepEqual(pressPuzzle(key, code, 2), board, label);
    }
  });

  it('slate ID3: both select layer 2', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { from, to } = pressSlate(key, code);
      assert.equal(from.selectedLayer, 0, label);
      assert.equal(to.selectedLayer, 2, label);
    }
  });

  it('lock ID4: both are unused symbols and change nothing', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { from, to } = pressLock(key, code);
      assert.deepEqual(to.digits, from.digits, label);
      assert.equal(to.selectedDigit, from.selectedDigit, label);
    }
  });
});

describe('S22-K01 phone * key: */Digit8 equals NumpadMultiply in every owner', () => {
  it('room: both queue the native minimap command (WIPI 42) with no cursor move', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      h.process();
      assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', label);
      assert.equal(h.session.nativeCursorInput.directionKeys.previousRawKey, 42, label);
      assert.deepEqual(cursorOf(h), before, label);
      assert.equal(h.minimapToggles.length, 0, label);
    }
  });

  it('dialogue, delay and acquisition popup: both do nothing there', () => {
    for (const command of [[34, 7, 34, 8], [14, 4], [23, 0]]) {
      for (const [label, key, code] of PHONE_STAR) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${label}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${label}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${label}`);
        assert.equal(h.out.minimapToggles, 0, `${command}: ${label}`);
      }
    }
  });

  it('quicksave completed notice: both acknowledge once like any delivered phone key', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeGameHost([14, 4], { quickSave: true });
      h.press(key, code);
      assert.equal(h.out.acks, 1, label);
    }
  });

  it('menus: both are ignored by the notebook owner', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [], label);
    }
  });

  it('puzzle ID2: both are unused symbols and move no tile', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { board } = puzzleBoardFor(2);
      assert.deepEqual(pressPuzzle(key, code, 2), board, label);
    }
  });

  it('slate ID3: both select layer 0', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { from, to } = pressSlate(key, code, { before: [['#', 'Digit3']] });
      assert.equal(from.selectedLayer, 2, label);
      assert.equal(to.selectedLayer, 0, label);
    }
  });

  it('lock ID4: both are unused symbols and change nothing', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { from, to } = pressLock(key, code);
      assert.deepEqual(to.digits, from.digits, label);
      assert.equal(to.selectedDigit, from.selectedDigit, label);
    }
  });
});

describe('S22-K01 plain Digit3/Digit8 stay the native digits', () => {
  it('room: 3 queues native cycle (51), 8 is the UP direction (WIPI 50)', () => {
    const three = makeRoomHost();
    const before = cursorOf(three);
    three.down('3', 'Digit3');
    three.process();
    assert.equal(three.session.nativeCursorInput.directionKeys.previousRawKey, 51);
    assert.deepEqual(cursorOf(three), before);

    const eight = makeRoomHost();
    const y0 = cursorOf(eight).y;
    eight.down('8', 'Digit8');
    assert.equal(heldKey(eight)?.nativeKey, 50);
    eight.process();
    assert.ok(cursorOf(eight).y < y0, 'the digit 8 moves UP');
  });

  it('dialogue, delay and popup: neither digit 3 nor digit 8 skips or acknowledges', () => {
    for (const command of [[34, 7, 34, 8], [14, 4], [23, 0]]) {
      for (const [key, code] of [['3', 'Digit3'], ['8', 'Digit8']]) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${code}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${code}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${code}`);
      }
    }
  });

  it('menus: 3 is not a menu key, 8 moves the selection up', () => {
    const three = makeGameHost([14, 4], { menu: true });
    three.press('3', 'Digit3');
    assert.deepEqual(three.out.menuCalls, []);

    const eight = makeGameHost([14, 4], { menu: true });
    eight.press('8', 'Digit8');
    assert.deepEqual(eight.out.menuCalls, [['move', 'up']]);
  });

  it('puzzle ID2: 3 is cell 8, 8 is cell 1 (PC-numpad positions)', () => {
    const { board: board3 } = puzzleBoardFor(8);
    assert.deepEqual(pressPuzzle('3', 'Digit3', 8), swapCells(board3, 8));
    const { board: board8 } = puzzleBoardFor(1);
    assert.deepEqual(pressPuzzle('8', 'Digit8', 1), swapCells(board8, 1));
  });

  it('slate ID3: 3 has no action, 8 moves the layer cursor up', () => {
    const three = pressSlate('3', 'Digit3');
    assert.equal(three.to.selectedLayer, three.from.selectedLayer);
    assert.deepEqual(three.to.positions, three.from.positions);

    const eight = pressSlate('8', 'Digit8');
    assert.ok(eight.to.positions[0].y < eight.from.positions[0].y, 'digit 8 moves up');
  });

  it('lock ID4: 3 has no action, 8 steps the selected digit up one', () => {
    const three = pressLock('3', 'Digit3');
    assert.deepEqual(three.to.digits, three.from.digits);
    assert.equal(three.to.selectedDigit, three.from.selectedDigit);

    const eight = pressLock('8', 'Digit8');
    assert.equal(eight.to.digits[eight.from.selectedDigit], (eight.from.digits[eight.from.selectedDigit] + 1) % 10);
  });
});

describe('S22-K01 shifted digit-row keys are their digits', () => {
  // Shift+2/4/6 on the common layouts report '@'/'$'/'^' with the same
  // physical Digit2/4/6 code; the physical code is the phone digit.
  it('room: @ is DOWN (56), $ is LEFT (52), ^ is RIGHT (54)', () => {
    for (const [key, code, direction, nativeKey] of [
      ['@', 'Digit2', 'dy', 56],
      ['$', 'Digit4', 'dx', 52],
      ['^', 'Digit6', 'dx', 54],
    ]) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      assert.equal(heldKey(h)?.nativeKey, nativeKey, code);
      h.process();
      const after = cursorOf(h);
      if (direction === 'dy') assert.ok(after.y > before.y, `${key} moves DOWN`);
      else if (nativeKey === 52) assert.ok(after.x < before.x, `${key} moves LEFT`);
      else assert.ok(after.x > before.x, `${key} moves RIGHT`);
    }
  });

  it('dialogue/delay/popup: @ is the approved DOWN digit and acknowledges; $ ^ do not', () => {
    for (const [command, isDelay] of [[[34, 7, 34, 8], false], [[14, 4], true], [[23, 0], false]]) {
      const at = makeGameHost(command);
      at.press('@', 'Digit2');
      if (isDelay) assert.equal(at.session.delayTicks, 0, `${command}: @ cuts the delay`);
      else assert.equal(at.session.hasPendingNativeWaitAck(), true, `${command}: @ acknowledges`);

      for (const [key, code] of [['$', 'Digit4'], ['^', 'Digit6']]) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${code}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${code}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${code}`);
      }
    }
  });

  it('menus: @ = down, $ = left, ^ = right', () => {
    for (const [key, code, action] of [['@', 'Digit2', 'down'], ['$', 'Digit4', 'left'], ['^', 'Digit6', 'right']]) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [['move', action]], code);
    }
  });

  it('puzzle ID2: @ = cell 7, $ = cell 3, ^ = cell 5', () => {
    for (const [key, code, cell] of [['@', 'Digit2', 7], ['$', 'Digit4', 3], ['^', 'Digit6', 5]]) {
      const { board } = puzzleBoardFor(cell);
      assert.deepEqual(pressPuzzle(key, code, cell), swapCells(board, cell), code);
    }
  });

  it('slate ID3: @ = down, $ = left, ^ = right', () => {
    const down = pressSlate('@', 'Digit2', { before: [['8', 'Digit8']] });
    assert.ok(down.to.positions[0].y > down.from.positions[0].y, '@ moves down');

    const left = pressSlate('$', 'Digit4');
    assert.ok(left.to.positions[0].x < left.from.positions[0].x, '$ moves left');

    const right = pressSlate('^', 'Digit6', { before: [['4', 'Digit4']] });
    assert.ok(right.to.positions[0].x > right.from.positions[0].x, '^ moves right');
  });

  it('lock ID4: @ = digit down, $ = select left, ^ = select right', () => {
    const down = pressLock('@', 'Digit2');
    assert.equal(down.to.digits[down.from.selectedDigit], (down.from.digits[down.from.selectedDigit] + 9) % 10);

    const left = pressLock('$', 'Digit4', { before: [['6', 'Digit6']] });
    assert.equal(left.from.selectedDigit, 1);
    assert.equal(left.to.selectedDigit, 0);

    const right = pressLock('^', 'Digit6');
    assert.equal(right.from.selectedDigit, 0);
    assert.equal(right.to.selectedDigit, 1);
  });
});

describe('S22-K01 a key-up ends the hold the same physical key started', () => {
  it('room: 8 held, Shift pressed, key released as * still ends the UP hold', () => {
    const h = makeRoomHost();
    const y0 = cursorOf(h).y;
    h.setNow(1000);
    h.down('8', 'Digit8');
    h.process(1010);
    assert.equal(heldKey(h)?.nativeKey, 50);
    const y1 = cursorOf(h).y;
    assert.ok(y1 < y0, 'the held 8 moved the cursor up');
    // Shift went down after the key; the browser reports the UP as '*'.
    h.setNow(1020);
    h.up('*', 'Digit8', { shiftKey: true });
    h.process(1030);
    assert.equal(heldKey(h), null, 'the physical Digit8 UP ends the hold');
    const y2 = cursorOf(h).y;
    h.process(1200);
    h.process(1400);
    assert.equal(cursorOf(h).y, y2, 'a released direction never keeps moving');
  });

  it('slate ID3: * (Shift+8) held, Shift released, key released as 8 ends the * latch', () => {
    const h = miniHarness({ id: 3 });
    try {
      h.time.frame();
      // The key went down as the literal '*' (Shift+8); the same physical
      // Digit8 comes up after Shift is released.
      h.controller.routeKeyEvent({ key: '*', code: 'Digit8', shiftKey: true });
      assert.equal(h.controller._pendingNativeKey?.key, '*');
      assert.equal(h.controller.routeKeyUp({ key: '8', code: 'Digit8' }), true,
        'the physical Digit8 key-up is the held key');
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 0, 'the held * action still runs');
      h.controller.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 1, 'the latch released; key 0 acts');
    } finally { h.controller.destroy(); }
  });

  it('slate ID3: 8 held, Shift pressed, key released as * still ends the UP hold', () => {
    const h = miniHarness({ id: 3 });
    try {
      h.time.frame();
      const y0 = h.session.snapshot().positions[0].y;
      h.controller.routeKeyEvent({ key: '8', code: 'Digit8' });
      h.time.frame();
      assert.ok(h.session.snapshot().positions[0].y < y0, 'held 8 moves up');
      assert.equal(h.controller.routeKeyUp({ key: '*', code: 'Digit8', shiftKey: true }), true,
        'the physical Digit8 key-up releases the held 8');
      h.time.frame();
      h.time.frame();
      const y1 = h.session.snapshot().positions[0].y;
      h.time.frame();
      assert.equal(h.session.snapshot().positions[0].y, y1, 'the released direction never keeps moving');
    } finally { h.controller.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
