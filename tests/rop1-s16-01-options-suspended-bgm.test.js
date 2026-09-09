// Native evidence (libroomofprey1.arm32 & classes.dex):
// - OptionMenu_KeyPressed 0x5b160: UP/DOWN calls SM_StopSound 0x5c648 at
//   0x5b2b0 (-> Stop 0x5c644 -> StopBgmSound 0x5c5e4..0x5c61c), moves selection
//   at 0x5b2c4, and tail-calls OptionMenu_SaveFile 0x5b0bc at 0x5b2d0.
//   StopBgmSound stops playback at 0x5c604 without freeing _pBgmClip (0x87054).
// - timerCB 0x56874: after MainFrame_Process (0x56894), MainFrame_Render
//   (0x56898), and MC_grpFlushLcd (0x568c4), CheckPlayBGM 0x5cabc (->
//   CheckAndPlayBGM 0x5c9f0 -> PlayBgmSound 0x5c6c4) runs unconditionally at
//   0x568c8 before timer rearm at 0x568d0 — there is no OptionMenu exclusion.
// - OptionMenu_OnMsgOpen 0x5a908 loads MainFrame_Null 0x4d974 at 0x5a940 (GOT
//   0x767f8) for Hide and Show via MainFrame_ElementAt 0x4da70 at 0x5a978;
//   MainFrame_ShowNotify 0x4e234 calls Show at 0x4e260, rearms the timer at
//   0x4e264, and tail-calls ResumeSound 0x5c3c8 at 0x4e280.
// - AudioBridge.playMusic (classes.dex 0x3bbd4) runs MediaPlayer.prepare at
//   0x3bc84 and start at 0x3bc8a synchronously before returning at 0x3bc90.
//
// S16-01: When the browser suspends an in-flight BGM preparation across Hide
// while Options is open (e.g. timerCB's CheckPlayBGM replay after UP/DOWN),
// both visibility wake handlers must allow replacing that suspended attempt
// before queueing Show, while keeping normal Options rules (generic gestures
// never initiate a new track, Options volume is preserved, and B95 held clips
// resume in place without restarting).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import {
  createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
} from '../src/ui/native-secondary-menu.js';
import { fnSource, exprSource } from './helpers/host-input-source.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function lifecycleBlockSource() {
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
  const node = ast.body.find(
    n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"),
  );
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const LIFECYCLE_BLOCK_SRC = lifecycleBlockSource();
const EXPORT_LIFECYCLE_BLOCK_SRC = exportLifecycleBlockSource();
const NATIVE_TITLE_OWNER_SRC = `nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`;
const EXTRACTED_FUNCTIONS_SRC = [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioOwner', 'pack1MinigameTrackKey', 'volumeLevelFromPercent',
  'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback', 'sanitizeOptionValues',
  'openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
  'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit',
  'titleTrackKeyForView', 'desiredTrackKey', 'syncTitleDestinationMusic',
  'ensureTrack', 'serviceNativeMapBgm', 'unlockAudio', 'installFirstGestureHooks',
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'awaitNativeFrameLoad', 'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
  'releaseNativeInputHold', 'nextTickAnchor', 'frameLoop',
  'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'shouldSkipVisibleBlurForFocusLoss',
  'shouldSkipKeyReleaseOnBlur',
].map(name => fnSource(name)).join('\n');

const settle = async () => {
  for (let i = 0; i < 32; i += 1) await Promise.resolve();
};

function createOptionsVisibilityFixture({
  screen = 'title',
  handlerMode = 'both', // 'both' | 'installed' | 'exported'
  webAudio = true,
} = {}) {
  let clock = 1000;
  const listeners = {};
  const events = [];
  const plays = [];
  const players = [];
  const gains = [];
  let savedOptions = [5, 0, 0, 3, 0];
  let menuOpen = screen === 'game';
  const noop = () => {};
  const addEventListener = (type, fn) => {
    (listeners[type] ??= []).push(fn);
  };
  const frame = createBusyFrame();
  const audioCtx = {
    state: 'running',
    destination: {},
    createMediaElementSource: () => ({ connect: noop }),
    createGain: () => {
      const node = { gain: { value: -1 }, connect: noop };
      gains.push(node);
      return node;
    },
    resume() {
      audioCtx.state = 'running';
      return Promise.resolve();
    },
  };
  const sessionObj = screen === 'game'
    ? {
        wait: null,
        gamePack: { id: 1 },
        snapshot: () => ({ wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } }),
      }
    : null;
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    NATIVE_EFFECT_HANDLES: 11,
    SFX_GATED_BY_SFX_OPTION: true,
    screen,
    request: 7,
    gate: { isCurrent: t => t === 7 },
    titleMenu: screen === 'title'
      ? {
          state: { view: 'main', anim: 1 },
          isCurrentPlan: () => true,
          paintIdentity: () => ({}),
          consumePaintIntent: () => null,
          commitPaint: () => c.titleMenu.state,
        }
      : null,
    rankingOverlay: null,
    exitOverlay: null,
    session: sessionObj,
    lastSnap: screen === 'game' ? { wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } } : null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    catalogs: {},
    titlePaintBusy: false,
    titlePaintWanted: false,
    lastPanelSig: null,
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    mg: null,
    charSelOwnsPoint: () => false,
    manifest: {},
    bgmAudio: (_manifest, id) => ({ src: `bgm${id}.ogg` }),
    muted: false,
    bgmEnabled: true,
    sfxEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    notify(message) { events.push({ op: 'notice', message }); },
    reportError(error) { throw error; },
    requestAnimationFrame: noop,
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { matchMedia: () => ({ matches: false }), addEventListener },
    pack1HostBoundary: { flush() { events.push({ op: 'flush', clock }); } },
    appHidden: false,
    lastTick: 950,
    lastMenuTick: 950,
    lastPlaytimeTick: 950,
    playtimeMs: 0,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 950,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    menuPaintIdentity: { seq: 1 },
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: noop,
    processNativeTitleReturn: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    gameFrame: 12,
    paintOwner: { busy: () => false, begin: () => true, finish: noop },
    paintTitleMenuOverlay: async () => {
      events.push({ op: 'paint-title-options', clock });
      return 'painted';
    },
    renderGame: async () => {
      c.menuPaintIdentity.seq += 1;
      events.push({ op: 'paint-game-options', clock });
      return 'painted';
    },
    revalidateMenuOwnership: noop,
    minimapController: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    nativeMenu: {
      isOpen: () => menuOpen,
      close: () => { menuOpen = false; },
    },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    optionsKey,
    optionsTouch,
    currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    secondarySourceIngame: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    requestTitlePaint: noop,
    requestMenuPaint: noop,
    refreshTitleMount: noop,
    syncChrome: noop,
    commitOptionsTransaction: (options) => {
      savedOptions = [...options];
      events.push({ op: 'save-options', options: [...options], clock });
      return { ok: true };
    },
    setGameFps: noop,
    textRevealMode: 'basic',
    previewMenuSound: () => { events.push({ op: 'preview-sfx', clock }); },
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    toggleFullscreen: noop,
  });

  vm.runInContext(EXTRACTED_FUNCTIONS_SRC, c);
  vm.runInContext(NATIVE_TITLE_OWNER_SRC, c);

  const origPause = c.pauseTimerForAppHide;
  const origResume = c.resumeTimerAfterAppShow;
  c.pauseTimerForAppHide = () => {
    events.push({ op: 'hide', clock });
    return origPause();
  };
  c.resumeTimerAfterAppShow = () => {
    events.push({ op: 'show', clock });
    return origResume();
  };

  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    ...(webAudio ? { createAudioContext: () => audioCtx } : {}),
    notify(message) { events.push({ op: 'notice', message }); },
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        volume: 1,
        readyState: 4,
        paused: true,
        removed: false,
        loop: false,
        play() {
          this.paused = false;
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const entry = {
            player,
            promise,
            resolved: false,
            rejected: false,
            resolve() {
              entry.resolved = true;
              resolve();
            },
            reject(err) {
              entry.rejected = true;
              reject(err);
            },
          };
          plays.push(entry);
          events.push({ op: 'play', src, clock, n: plays.length });
          return promise;
        },
        pause() {
          this.paused = true;
          events.push({ op: 'pause-media', src, clock });
        },
        removeAttribute() {
          this.removed = true;
          this.src = '';
          events.push({ op: 'free-media', src, clock });
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  c.frameLoop.nativeTimer = { epoch: 0, period: 50, deadline: 1000, busy: false };
  if (handlerMode === 'both' || handlerMode === 'installed') {
    vm.runInContext(LIFECYCLE_BLOCK_SRC, c);
  }
  if (handlerMode === 'both' || handlerMode === 'exported') {
    vm.runInContext(EXPORT_LIFECYCLE_BLOCK_SRC, c);
  }
  c.installFirstGestureHooks(c.audioOwner);

  const fire = (_target, type, hidden) => {
    if (hidden !== undefined) c.document.hidden = hidden;
    for (const fn of listeners[type] ?? []) {
      fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    }
  };

  return {
    c,
    frame,
    plays,
    players,
    gains,
    events,
    setClock(t) { clock = t; },
    hide(t) {
      clock = t;
      c.document.hidden = true;
      fire('document', 'visibilitychange', true);
      fire('window', 'pagehide');
    },
    show(t) {
      clock = t;
      c.document.hidden = false;
      fire('document', 'visibilitychange', false);
      fire('window', 'pageshow');
      frame.retry();
    },
    gesture(t) {
      clock = t;
      fire('document', 'pointerup');
      fire('document', 'click');
    },
  };
}

for (const handlerMode of ['both', 'installed', 'exported']) {
  test(`S16-01 (${handlerMode}): title Options wakes a Hide-suspended B96-kept BGM preparation, preserves Options volume, and unlocks guest input`, async () => {
    // Approved ROP1-B96 keeps an in-flight BGM preparation across Options entry
    // (openSecondary keepOptionsClip: bgm.pending === true). When the browser
    // suspends that play() across Hide while Options owns audio, visibility wake
    // must replace it once, preserve Options volume, keep generic gestures inert,
    // and release the held guest frame once settled.
    const h = createOptionsVisibilityFixture({ screen: 'title', handlerMode });

    // Start main-menu BG08 as a guest-input preparation and open Options while
    // Player 1's play() is in flight (kept per Approved ROP1-B96).
    h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
    assert.equal(h.players.length, 1);
    assert.equal(h.plays.length, 1);
    assert.equal(h.frame.busy, true, 'frame waits for guest-input BGM preparation');
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(h.c.isOptionsAudioHeld(), true);

    // Adjust Sound row inside Options to level 4 (80%) and navigate DOWN to row 1;
    // S08-V01 keeps the B96 clip untouched on navigation.
    h.c.secondaryKey('left');
    const expectedLevel = h.c.secondary.leaf.values[0];
    assert.equal(h.gains[0].gain.value, expectedLevel / 5);
    h.c.secondaryKey('down');
    assert.equal(h.c.secondary.leaf.selectedRow, 1);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');

    // Browser hides and wakes while Player 1's play() is suspended.
    h.hide(1070);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);
    h.show(1090);
    await settle();

    // Suspended Player 1 was replaced once with Player 2; suspension consumed.
    assert.equal(h.players.length, 2, 'visibility wake replaces suspended Player 1 once');
    assert.equal(h.plays.length, 2);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), false);
    assert.equal(h.gains[1].gain.value, expectedLevel / 5, 'replacement honors Options volume');
    assert.equal(h.frame.busy, true, 'frame stays held until replacement settles');

    // Generic user gestures inside Options coalesce / stay inert: no Player 3.
    h.gesture(1110);
    await settle();
    assert.equal(h.players.length, 2, 'generic gesture inside Options creates no extra player');
    assert.equal(h.plays.length, 2);

    // Late settlement of abandoned Player 1 is stale and must not unlock early.
    h.plays[0].resolve();
    await settle();
    h.frame.retry();
    await settle();
    assert.equal(h.frame.busy, true, 'stale settlement of Player 1 is ignored');

    // Settle active Player 2 (and any B95 in-place Show resume on the same Player 2).
    h.setClock(1150);
    h.plays[1].resolve();
    await settle();
    h.frame.retry();
    await settle();
    for (let i = 2; i < h.plays.length; i += 1) {
      h.plays[i].resolve();
    }
    await settle();
    h.frame.retry();
    await settle();

    assert.equal(h.players.length, 2, 'queued Hide/Show resumes Player 2 in place without Player 3');
    assert.equal(h.c.audioOwner.snapshot().ok, true);
    assert.equal(h.c.audioOwner.snapshot().pending, false);
    assert.equal(h.frame.busy, false, 'guest busy frame unlocks');
    assert.equal(h.c.frameLoop.nativeTimer.busy, false, 'nativeTimer unlocks');

    // Queued/subsequent guest input now delivers and closes Options cleanly.
    let closedViaGuestKey = false;
    h.frame.input('key', () => {
      h.c.secondaryKey('confirm');
      closedViaGuestKey = h.c.secondary === null;
    });
    await settle();
    assert.equal(closedViaGuestKey, true, 'Options closes through guest input');
  });
}

test('S16-01: in-game notebook Options wakes a Hide-suspended B96-kept room BGM preparation and unlocks the frame', async () => {
  const h = createOptionsVisibilityFixture({ screen: 'game', handlerMode: 'both' });

  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true, nativeGuestInput: true });
  assert.equal(h.players.length, 1);
  assert.equal(h.plays.length, 1);
  assert.equal(h.frame.busy, true);

  assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(h.c.isOptionsAudioHeld(), true);
  h.c.secondaryKey('down');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Suspend Player 1 across Hide/Show while Options owns audio.
  h.hide(1070);
  h.show(1090);
  await settle();
  assert.equal(h.players.length, 2, 'in-game Options replaces suspended room preparation');
  assert.equal(h.plays.length, 2);

  h.setClock(1150);
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  await settle();
  for (let i = 2; i < h.plays.length; i += 1) {
    h.plays[i].resolve();
  }
  await settle();
  h.frame.retry();
  await settle();

  assert.equal(h.players.length, 2);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  let closed = false;
  h.frame.input('key', () => {
    h.c.secondaryKey('cancel');
    closed = h.c.secondary === null;
  });
  await settle();
  assert.equal(closed, true);
});

test('S16-01: Options still suppresses new track initiation when no prepare is suspended and preserves B95 in-place resume', async () => {
  const h = createOptionsVisibilityFixture({ screen: 'title', handlerMode: 'both' });

  // 1. Live BG08 kept on Options entry (B96) -> normal Hide/Show (no suspended prepare)
  //    resumes the same element at 6.5s (B95), never restarting at 0.
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 6.5;
  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);

  h.hide(1100);
  h.show(1120);
  await settle();
  assert.equal(h.players.length, 1, 'B95 resumes the kept element in place without creating Player 2');
  assert.equal(h.plays.length, 2);
  h.plays[1].resolve();
  await settle();
  assert.equal(h.players[0].currentTime, 6.5);
  assert.equal(h.c.audioOwner.snapshot().ok, true);

  // 2. Stop BGM inside Options via DOWN (select BGM row; S08-V01 keeps the
  //    clip) then BGM OFF, and even BGM ON again: Hide/Show, timerCB ticks and
  //    generic gestures must NOT start a track while Options remains open.
  h.c.secondaryKey('down');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  h.c.secondaryKey('right'); // BGM OFF releases the kept clip
  assert.equal(h.c.bgmEnabled, false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(h.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  h.hide(1200);
  h.show(1220);
  h.gesture(1230);
  await settle();
  assert.equal(h.players.length, 1, 'no new player started while BGM is OFF');

  h.c.secondaryKey('right'); // BGM ON inside open Options
  assert.equal(h.c.bgmEnabled, true);
  h.setClock(1290);
  h.c.frameLoop(1290);
  h.gesture(1300);
  await settle();
  assert.equal(h.players.length, 1, 'BGM OFF->ON stays silent while Options remains open');
});
