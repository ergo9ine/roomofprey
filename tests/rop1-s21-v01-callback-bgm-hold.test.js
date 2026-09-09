// The pack-1 guest callback (timerCB 0x56874) runs Process 0x56894, Render
// 0x56898, the BGM check 0x568c8 (CheckPlayBGM 0x5c9f0 -> PlayBgmSound
// 0x5c6c4) and only then MyTimer_setTimerAfterPaint 0x56778/0x56780. A new
// clip's MediaPlayer.prepare (AudioBridge.playMusic, classes.dex 0x3bc84)
// therefore blocks the whole callback: no Render can precede it and the timer
// cannot re-arm before it returns. The fake paint and player below are the
// controlled render/transport boundaries; the frame loop, the title dismiss
// Process, ensureTrack, the audio owner and the load barrier are the real
// production owners.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { exprSource, fnSource } from './helpers/host-input-source.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { Renderer } from '../src/render/renderer.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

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
