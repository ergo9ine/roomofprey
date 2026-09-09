// Native evidence (libroomofprey1.arm32 & classes.dex):
// - GameFrame_HideNotify 0x3d768 calls SM_StopSound 0x5c648 at 0x3d76c before
//   PlaytimePause(1) at 0x3d774 and TimerPause(1) at 0x3d780; GameFrame_ShowNotify
//   0x3d748 calls SM_PlayBg(1) 0x5c76c at 0x3d750 before unpausing clocks.
// - MainFrame_HideNotify 0x4e294 calls Hide at 0x4e2c0, unsets the timer at
//   0x4e2c4, and tail-calls Stop 0x5c644 (-> StopBgmSound 0x5c5e4, which calls
//   MC_mdaStop at 0x5c604 without freeing _pBgmClip 0x87054) at 0x4e2e0.
//   MainFrame_ShowNotify 0x4e234 calls Show at 0x4e260 before rearming the timer
//   at 0x4e264 and tail-calling ResumeSound 0x5c3c8 at 0x4e280.
// - AudioBridge.stopMusic (classes.dex 0x3bf1c) stops at 0x3bf42 and releases
//   the MediaPlayer at 0x3bf48; AudioBridge.playMusic (0x3bbd4) synchronously
//   prepares/starts a new player at 0x3bc84/0x3bc8a, while its existing-player
//   branch at 0x3bc24..0x3bc34 calls start without seeking.
// - Approved ROP1-B95 (S16-02) replaces the APK's Hide/Show restart bug with
//   pause/resume at the same playback position.
//
// S16-V01: When the browser suspends an in-place B95 resume play() across a
// second Hide while the Show/timer frame is busy, the S21-01 replacement player
// created on the next visibility wake must restore that attempt-scoped resume
// position instead of resetting currentTime to 0, while preserving stale-settlement
// and single-replacement guards and still starting fresh loads and room reloads at 0.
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

function createResumeVisibilityFixture({
  screen = 'game',
  handlerMode = 'both', // 'both' | 'installed'
  initialCurrentTimeOnCreate = 0,
  throwSeekBeforeMetadata = false,
} = {}) {
  let clock = 1000;
  const listeners = {};
  const plays = [];
  const players = [];
  let savedOptions = [5, 0, 0, 3, 0];
  const noop = () => {};
  const addEventListener = (type, fn) => {
    (listeners[type] ??= []).push(fn);
  };
  const frame = createBusyFrame();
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
    bgmAudio: (_manifest, id) => ({ src: `snd/_S_BG_0${id}.ogg` }),
    muted: false,
    bgmEnabled: true,
    sfxEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    notify: noop,
    reportError(error) { throw error; },
    requestAnimationFrame: noop,
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { matchMedia: () => ({ matches: false }), addEventListener },
    pack1HostBoundary: { flush: noop },
    appHidden: false,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    menuPaintIdentity: { seq: 1 },
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    processNativeTitleReturn: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    gameFrame: 0,
    paintOwner: { busy: () => false, begin: () => true, finish: noop },
    paintTitleMenuOverlay: async () => 'painted',
    renderGame: async () => 'painted',
    revalidateMenuOwnership: noop,
    minimapController: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    nativeMenu: { isOpen: () => false, close: noop },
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
      return { ok: true };
    },
    setGameFps: noop,
    textRevealMode: 'basic',
    previewMenuSound: noop,
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    toggleFullscreen: noop,
  });

  vm.runInContext(EXTRACTED_FUNCTIONS_SRC, c);
  vm.runInContext(NATIVE_TITLE_OWNER_SRC, c);

  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      let time = initialCurrentTimeOnCreate;
      const mediaListeners = {};
      const player = {
        src,
        readyState: throwSeekBeforeMetadata ? 0 : 4,
        paused: true,
        removed: false,
        loop: false,
        get currentTime() {
          return time;
        },
        set currentTime(next) {
          if (throwSeekBeforeMetadata && player.readyState === 0 && next > 0) {
            throw new Error('InvalidStateError: HAVE_NOTHING');
          }
          time = next;
        },
        addEventListener(type, fn, opts) {
          (mediaListeners[type] ??= []).push({ fn, once: Boolean(opts?.once) });
        },
        emitLoadedMetadata() {
          player.readyState = 4;
          const entries = [...(mediaListeners.loadedmetadata ?? [])];
          mediaListeners.loadedmetadata = entries.filter(e => !e.once);
          for (const e of entries) e.fn();
        },
        play() {
          this.paused = false;
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          plays.push({ player, promise, resolve, reject });
          return promise;
        },
        pause() {
          this.paused = true;
        },
        removeAttribute() {
          this.removed = true;
          this.src = '';
          time = 0;
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  c.frameLoop.nativeTimer = { epoch: 0, period: 55, deadline: 1055, busy: false };
  vm.runInContext(LIFECYCLE_BLOCK_SRC, c);
  if (handlerMode === 'both') {
    vm.runInContext(EXPORT_LIFECYCLE_BLOCK_SRC, c);
  }
  c.installFirstGestureHooks(c.audioOwner);

  const fire = (type, hidden) => {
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
    setClock(t) { clock = t; },
    hide(t) {
      clock = t;
      c.document.hidden = true;
      fire('visibilitychange', true);
      fire('pagehide');
    },
    show(t) {
      clock = t;
      c.document.hidden = false;
      fire('visibilitychange', false);
      fire('pageshow');
      frame.retry();
    },
    gesture(t) {
      clock = t;
      fire('pointerup');
      fire('click');
    },
  };
}

for (const handlerMode of ['both', 'installed']) {
  test(`S16-V01 (${handlerMode}): replacing a Hide-suspended room BGM resume preserves the B95 playback position instead of restarting at 0`, async () => {
    // GameFrame_HideNotify 0x3d768 / GameFrame_ShowNotify 0x3d748 + Approved ROP1-B95:
    // Hide pauses at 5.25s; first Show resumes in place at 5.25s while holding the
    // busy frame; second Hide suspends that resume and queues behind Show; second
    // Show replaces the suspended attempt and must restore 5.25s on Player 2.
    const h = createResumeVisibilityFixture({ screen: 'game', handlerMode });

    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
    assert.equal(h.plays.length, 1);
    h.plays[0].resolve();
    await settle();
    h.players[0].currentTime = 5.25;

    // First Hide/Show: resumes Player 1 in place at 5.25s; room Show holds busy frame.
    h.hide(6250);
    h.show(6500);
    await settle();
    assert.equal(h.players.length, 1);
    assert.equal(h.plays.length, 2);
    assert.equal(h.players[0].currentTime, 5.25);
    assert.equal(h.frame.busy, true);

    // Second Hide while Play 2 is still pending -> marks Play 2 suspended and queues Hide.
    h.hide(6520);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);

    // Second Show -> replaces suspended Play 2 once with Player 2 at 5.25s.
    h.show(6540);
    await settle();
    assert.equal(h.players.length, 2, 'suspended resume replaced once');
    assert.equal(h.plays.length, 3);
    assert.equal(h.players[0].removed, true, 'abandoned Player 1 released');
    assert.equal(h.players[1].currentTime, 5.25, 'replacement restores held 5.25s position');

    // Single-replacement guard: extra gesture while replacement is pending coalesces.
    h.gesture(6550);
    await settle();
    assert.equal(h.players.length, 2, 'gesture coalesces onto active replacement');
    assert.equal(h.plays.length, 3);

    // Stale-settlement guard: late settlement of abandoned Player 1 is ignored.
    h.plays[1].resolve();
    await settle();
    h.frame.retry();
    await settle();
    assert.equal(h.frame.busy, true, 'stale settlement does not unlock Show barrier');
    assert.equal(h.players[1].currentTime, 5.25);

    // Settle active replacement and queued Hide 2 / Show 2 callbacks.
    for (let round = 0; round < 3; round += 1) {
      for (let i = 2; i < h.plays.length; i += 1) h.plays[i].resolve();
      await settle();
      h.frame.retry();
      await settle();
    }

    assert.equal(h.players.length, 2);
    assert.equal(h.players[1].currentTime, 5.25, 'final room position stays at 5.25s');
    assert.equal(h.frame.busy, false);
    assert.equal(h.c.frameLoop.nativeTimer.busy, false);
    assert.equal(h.c.audioOwner.snapshot().ok, true);

    // Control: main-menu Null-Show owner preserves 5.25s on Player 1 through the same notifications.
    const menu = createResumeVisibilityFixture({ screen: 'title', handlerMode });
    menu.c.ensureTrack('bgm:8', 7);
    menu.plays[0].resolve();
    await settle();
    menu.players[0].currentTime = 5.25;
    menu.hide(6250);
    menu.show(6500);
    await settle();
    menu.hide(6520);
    menu.show(6540);
    await settle();
    for (const p of menu.plays.slice(1)) p.resolve();
    await settle();
    menu.frame.retry();
    await settle();
    assert.equal(menu.players.length, 1);
    assert.equal(menu.players[0].currentTime, 5.25);
    assert.equal(menu.c.audioOwner.snapshot().ok, true);
  });
}

test('S16-V01: chained suspension of a replacement and HAVE_NOTHING loadedmetadata fallback both preserve the B95 resume offset', async () => {
  const h = createResumeVisibilityFixture({
    screen: 'game',
    handlerMode: 'both',
    throwSeekBeforeMetadata: true,
  });

  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
  h.players[0].emitLoadedMetadata();
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 5.25;

  // Hide 1 -> Show 1 (in-place resume on Player 1 at 5.25) -> Hide 2 -> Show 2 (Player 2).
  h.hide(2000);
  h.show(2100);
  await settle();
  h.hide(2120);
  h.show(2140);
  await settle();
  assert.equal(h.players.length, 2);
  // Player 2 threw on seek while readyState === 0; before metadata arrives currentTime is 0.
  assert.equal(h.players[1].currentTime, 0);

  // Hide 3 -> Show 3 while Player 2 is STILL pending: Player 3 replaces Player 2
  // and still carries the 5.25s B95 resume offset!
  h.hide(2160);
  h.show(2180);
  await settle();
  assert.equal(h.players.length, 3);
  h.players[2].emitLoadedMetadata();
  assert.equal(h.players[2].currentTime, 5.25, 'loadedmetadata applies preserved 5.25s offset on Player 3');

  for (let round = 0; round < 4; round += 1) {
    for (let i = 3; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players.length, 3);
  assert.equal(h.players[2].currentTime, 5.25);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
});

test('S16-V01 + S16-01: Options wakes a suspended B95 resume when a timer frame is busy and preserves its playback position', async () => {
  const h = createResumeVisibilityFixture({ screen: 'title', handlerMode: 'both' });

  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 5.25;
  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);

  // Hide 1 -> Show 1: Null-Show Options resumes Player 1 in place at 5.25s (Play 2 pending).
  h.hide(2000);
  h.show(2050);
  await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.plays.length, 2);
  assert.equal(h.players[0].currentTime, 5.25);

  // Hold pack1FrameDelivery busy during an async Options paint when Hide 2 arrives.
  let finishPaint;
  h.c.paintTitleMenuOverlay = () => new Promise((r) => { finishPaint = r; });
  h.setClock(2080);
  h.c.frameLoop(2080);
  await settle();
  assert.equal(h.frame.busy, true);

  // Hide 2 suspends Play 2; Show 2 wakes replacement Player 2 at 5.25s even in Options.
  h.hide(2100);
  assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);
  h.show(2120);
  await settle();
  assert.equal(h.players.length, 2, 'Options wakes suspended B95 resume');
  assert.equal(h.players[1].currentTime, 5.25, 'Options replacement preserves 5.25s position');

  finishPaint('painted');
  await settle();
  for (let round = 0; round < 3; round += 1) {
    for (let i = 2; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players[1].currentTime, 5.25);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
});

test('S16-V01: fresh track loads, cold suspended preparations, and approved room reloads still start at 0', async () => {
  // Even if createPlayer yields a non-zero initial currentTime, any fresh load,
  // cold suspended replacement, track switch, or markRoomTransition reload must seek to 0.
  const h = createResumeVisibilityFixture({
    screen: 'game',
    handlerMode: 'both',
    initialCurrentTimeOnCreate: 3.75,
  });

  // 1. Cold room load suspended across Hide/Show -> replacement starts at 0, not 3.75.
  h.frame.input('key', () => {
    const prepareBefore = h.c.audioOwner.nativeBgmPrepareProgress();
    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
    h.c.queueNativeBgmPrepare(7, prepareBefore, true);
  });
  await settle();
  assert.equal(h.players[0].currentTime, 0, 'fresh map load seeks to 0');
  h.hide(1100);
  h.show(1150);
  await settle();
  assert.equal(h.players.length, 2);
  assert.equal(h.players[1].currentTime, 0, 'cold suspended replacement starts at 0');
  for (let round = 0; round < 3; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players[1].currentTime, 0);

  // 2. Progress room BGM to 5.25s, then reload same key on room transition (Approved ROP1-B58/B75): starts at 0.
  h.players[1].currentTime = 5.25;
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
  assert.equal(h.players.length, 3);
  assert.equal(h.players[2].currentTime, 0, 'same-key room transition reload starts at 0');
  h.plays[h.plays.length - 1].resolve();
  await settle();

  // 3. Switch to a different track after progressing to 5.25s: starts at 0.
  h.players[2].currentTime = 5.25;
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
  h.c.ensureTrack('bgm:3', 7, { nativeMapLoad: true });
  assert.equal(h.players.length, 4);
  assert.equal(h.players[3].currentTime, 0, 'track switch starts at 0');
});
