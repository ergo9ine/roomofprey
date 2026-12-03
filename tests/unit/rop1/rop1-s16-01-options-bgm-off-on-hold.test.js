// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-s16-01-options-bgm-off-on-hold.test.js
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { secondaryTabIconDecision } from '../../../src/render/native-menu-overview.js';
import { bgmAudio, loadManifest } from '../../../src/resources/assets.js';
import { createProfile, loadProfile, storeProfile } from '../../../src/storage/profile.js';
import { createBusyFrame } from '../../../src/ui/busy-frame.js';
import { advanceOwner, createHelpMenu, createMenuOwner, createOptionsMenu, optionRowZone, optionsKey, optionsTouch, restampState } from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// S16-01 (round 16): BGM row OFF->ON inside an open Options page (and Approved
// ROP1-B104 cancel after BGM OFF while the notebook is open) stays silent until
// Options / the notebook closes, then resumes through the ordinary return path.
//
// Native ground truth (libroomofprey1.arm32):
// - OptionMenu_OnMsgOpen 0x5a908 calls res_freeBGMSound 0x5c62c at 0x5a930:
//   StopBgmSound 0x5c5e4 clears _bBgmPlaying via timeBgmInit 0x5c608 and writes
//   _currentBgmClipIdx = 0xff (0x5c610..0x5c618); FreeBGMSound 0x5c568 frees
//   _pBgmClip and writes _pBgmClip = 0 at 0x5c590.
// - OptionMenu_KeyPressed 0x5b160 LR tail 0x5b2d4 calls OptionMenu_keyLR ->
//   OptionMenu_SetValue(1, v) (0x5afa4..0x5afac) -> SM_SetPlayBGM 0x5c2c0
//   (only strb r0 -> _bOnOffBg at 0x5c2d0). For row 1, _iOptionSel[1] == 1
//   calls SM_StopSound at 0x5b358; _iOptionSel[1] == 0 calls SM_PlayMenu(0)
//   at 0x5b314 (EFF04 only).
// - timerCB 0x56874 calls CheckPlayBGM at 0x568c8 -> CheckAndPlayBGM 0x5c9f0:
//   with !_bBgmPlaying && !_pBgmClip, 0x5ca68..0x5ca78 reads _currentBgmClipIdx
//   (0xff) and returns ('cmp r3, #0xff; beq return'), starting nothing inside
//   OptionMenu or GMenuFrame.
// - Leaving OptionMenu (0x5b31c..0x5b348):
//   * Title (_isGameMode == 0): MenuFrame_SetElementFunc 0x51ee4 reloads clip 8
//     at 0x51f28 and plays it from 0:00 at 0x51f30.
//   * In game (_isGameMode != 0): GMenuFrame_SetElementFunc 0x3af28 returns to
//     the notebook overview without loading BGM; music resumes only after the
//     notebook closes (GMenuFrame_Finalize 0x3b140) and GameFrame_Process runs
//     CheckPlayBGM 0x3dd94 + firstDraw SM_PlayBg(1) 0x3ddb0.

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const astNodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));

function actual(name) {
  const node = astNodes.find(n => n?.id?.name === name
    || n?.declarations?.some(decl => decl.id.name === name));
  assert.ok(node, `missing production declaration: ${name}`);
  return appSource.slice(node.start, node.end);
}

// The real page lifecycle block (document/window listeners) holds the local
// onAppHidden/onAppVisible owners; run it so Hide/Show drives production code.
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
const LIFECYCLE_BLOCK_SRC = lifecycleBlockSource();

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

const settle = async () => {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
};

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
  };
}

function createHostFixture({
  pack = 1,
  phase = 'nogame',
  bgmEnabled = true,
  sfxEnabled = true,
  webAudio = false,
  roomBgmId = 2,
  notebookOpen = phase === 'ingame',
} = {}) {
  const players = [];
  const events = [];
  const ctxCalls = [];
  const listeners = {};
  let now = 1000;
  let menuOpen = phase === 'ingame' && notebookOpen;
  let outerTab = 3;
  const localStorage = memoryStorage();
  const initialOptions = [5, bgmEnabled ? 0 : 1, sfxEnabled ? 0 : 1, 3, 0];
  let profile = storeProfile(localStorage, createProfile({
    options: initialOptions,
    endings: [0, 0, 0],
    didAgreeSmsCnt: 0,
  }));
  const noop = () => {};
  const addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const audioCtx = {
    state: 'running',
    destination: {},
    resume() {
      ctxCalls.push('resume');
      this.state = 'running';
      return Promise.resolve();
    },
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    },
    createMediaElementSource() {
      return { connect() {} };
    },
  };
  const titleMenu = phase === 'nogame'
    ? createNativeTitleMenu({ createdAt: 0, now: () => now, endings: [0, 0, 0], deferTitleDismiss: pack === 1 })
    : null;
  if (titleMenu) {
    titleMenu.skipTitleGate();
    titleMenu.completeTitleDismiss();
  }

  const snap = {
    mapId: 17,
    status: 'done',
    wait: null,
    error: null,
    queue: [],
    cursorCameraTarget: null,
    bgm: { id: roomBgmId, enabled: 1 },
  };
  const sessionProfile = { options: [...initialOptions], endings: [0, 0, 0], didAgreeSmsCnt: 0 };
  const session = phase === 'ingame'
    ? {
        gamePack: { id: pack },
        wait: null,
        nativeCursorInput: { point: null, takeKey: noop },
        nativeCursorNeedsCheck: false,
        getProfile: () => sessionProfile,
        snapshot: () => snap,
      }
    : null;

  const c = vm.createContext({
    GAME_PACK: { id: pack, audio: manifest.audio },
    OPTION_FPS: [6, 10, 14, 18, 22],
    OPTION_FPS_PERIODS: [166, 100, 71, 55, 45],
    GAME_TICK_MS: 55,
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS: 50,
    TITLE_FRAME_COUNT: 41,
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    localStorage,
    profile,
    storeProfile,
    isRoomIdle,
    session,
    lastSnap: session ? snap : null,
    mg: null,
    paused: false,
    halt: false,
    appHidden: false,
    muted: false,
    bgmEnabled,
    sfxEnabled,
    textRevealMode: 'basic',
    gameTickMs: 55,
    playingBgmKey: null,
    bgmPlayOk: true,
    manifest,
    bgmAudio,
    titleMenu,
    titleMount: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titlePaintBusy: false,
    titlePaintWanted: false,
    lastPanelSig: null,
    rankingOverlay: null,
    exitOverlay: null,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleContinue: null,
    pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeQuitSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingAppTimerResume: null,
    transferDraft: null,
    armedCombineSlot: null,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 0,
    playtimeMs: 0,
    lastPlaytimeTick: 1000,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastSplashTick: 0,
    lastQuickRetry: 0,
    gameFrame: 12,
    titleFrame: 0,
    menuTickCount: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { seq: 0 },
    quickSaveState: null,
    timerRun: { running: false, remainingMs: 0 },
    catalogs: {},
    sprites: new Map(),
    gate: { isCurrent: token => token === c.request },
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    pack1FrameDelivery: pack === 1 ? createBusyFrame({ ready: () => true }) : null,
    pack1HostBoundary: { flush() { events.push(['flush', now]); } },
    document: { hidden: false, addEventListener },
    window: { matchMedia: () => ({ matches: false }), addEventListener },
    nativeTitleFrameLoadOwner: Object.freeze({ title: true }),
    nativeFrameLoad: null,
    nativeMenu: {
      isOpen: () => menuOpen,
      snapshot: () => ({ epoch: 1, rev: 1, tab: outerTab, noticeKind: null, choiceRef: false }),
      close: () => { menuOpen = false; },
      syncExternal: noop,
      touchTab: tab => {
        outerTab = tab;
        return null;
      },
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose: noop },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: {
      inFlight: false,
      busy() { return this.inFlight; },
      begin() { this.inFlight = true; return true; },
      finish() { this.inFlight = false; },
    },
    renderer: {
      font: { drawGlyph: noop },
      invalidate: noop,
      present() { events.push(['present', now]); },
    },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    createHelpMenu,
    optionsKey,
    optionsTouch,
    secondaryTabIconDecision,
    currentProfileSafe: () => loadProfile(localStorage),
    secondarySourceIngame: () => loadProfile(localStorage),
    ensureSecondaryLayer: () => null,
    ensureNativeMenuLayer: () => null,
    clearMenuDrafts: noop,
    resetOverviewPresentation: noop,
    handleMenuEffect: noop,
    tickTimer: noop,
    resumeTimer: noop,
    focusCanvas: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    revalidateMenuOwnership: noop,
    refreshTitleMount: noop,
    syncChrome: noop,
    notify: message => { throw new Error(`unexpected notify: ${message}`); },
    reportError: error => { throw error; },
    requestAnimationFrame: noop,
    installFirstGestureHooks: noop,
    nativeTitleReturnOwnsInput: () => false,
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    choiceTabAvailable: (_menuSnap, tab) => tab >= 0 && tab <= 4,
    handleTitleIntent: noop,
    buildTitleMenuPlan: state => ({
      owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [],
    }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: noop,
    paintSecondaryOverlay: async () => ({ status: 'painted', point: c.secondaryRenderPoint() }),
    gameStep: token => {
      c.serviceNativeMapBgm(token, isRoomIdle(snap));
      return c.renderGame(token);
    },
    renderGame: async () => {
      if (c.nativeMenu.isOpen()) {
        const point = c.secondaryRenderPoint();
        c.stageAcceptedOptionsTouch(point);
        c.renderer.present();
        c.commitSecondaryRenderPoint(point, false);
        c.menuPaintIdentity.seq += 1;
        return 'painted';
      }
      c.renderer.present();
      return 'painted';
    },
  });

  vm.runInContext([
    'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION',
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'sfxEntry', 'playEffectSound', 'previewMenuSound',
    'sanitizeOptionValues', 'applyOptionsLive', 'volumeLevelFromPercent',
    'unionEndingBytes', 'liveVmEndingBytes', 'commitOptionsTransaction',
    'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback', 'setGameFps',
    'runOptionIntents', 'openSecondary', 'closeSecondary', 'resolveSecondaryReturn',
    'secondaryCloseReason', 'secondaryCancel', 'secondaryOptionsCommit',
    'secondaryTabIconTo', 'secondaryKeyCode', 'secondaryKey', 'secondaryTouchAt',
    'secondaryRenderPoint', 'stageAcceptedOptionsTouch', 'commitSecondaryRenderPoint',
    'runSecondaryEffect', 'closeNativeMenu',
    'trackKeyFor', 'ensureTrack', 'serviceNativeMapBgm', 'unlockAudio',
    'titleTrackKeyForView', 'desiredTrackKey', 'syncTitleDestinationMusic',
    'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'requestTitlePaint', 'requestMenuPaint', 'paintTitleMenuOverlay',
    'nativeFrameLoadOwner', 'queueNativeFrameLoad', 'nativeFrameLoadBarrier',
    'clearNativeFrameLoad', 'dropStaleNativeFrameLoad', 'awaitNativeFrameLoad',
    'queueNativeBgmPrepare', 'nextTickAnchor', 'frameLoop',
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'pauseTimer', 'resumeTimer',
    'shouldResumeTimer', 'shouldSkipVisibleBlurForFocusLoss', 'shouldSkipKeyReleaseOnBlur',
  ].map(actual).join('\n'), c);

  const eff4Src = c.sfxEntry(4)?.src;
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: pack === 1,
    createAudioContext: webAudio ? () => audioCtx : undefined,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const isEff = src === eff4Src;
      const player = {
        src,
        originalSrc: src,
        isEff,
        readyState: 4,
        currentTime: 0,
        paused: true,
        removed: false,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          events.push([isEff ? 'sfx-play' : 'bgm-play', src, this.currentTime, now]);
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          events.push([isEff ? 'sfx-pause' : 'bgm-pause', src, now]);
        },
        removeAttribute(attr) {
          if (attr === 'src') {
            this.removed = true;
            this.src = '';
            events.push([isEff ? 'sfx-release' : 'bgm-release', src, now]);
          }
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  if (pack === 1) {
    c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  }
  vm.runInContext(LIFECYCLE_BLOCK_SRC, c);
  const fire = (type, hidden) => {
    if (hidden !== undefined) c.document.hidden = hidden;
    for (const fn of listeners[type] ?? []) fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
  };

  return {
    c,
    players,
    events,
    ctxCalls,
    audioCtx,
    localStorage,
    bgmPlayers: () => players.filter(p => !p.isEff),
    sfxPlayers: () => players.filter(p => p.isEff),
    getOuterTab: () => outerTab,
    async stepFrame(deltaMs = 60) {
      now += deltaMs;
      c.frameLoop(now);
      await settle();
    },
    hide(at) {
      now = at;
      fire('visibilitychange', true);
      fire('pagehide');
    },
    show(at) {
      now = at;
      fire('visibilitychange', false);
      fire('pageshow');
      c.pack1FrameDelivery?.retry();
    },
  };
}

test('S16-01: title Options BGM OFF->ON (keyboard & touch) and B104 cancel stay silent inside Options and resume BG08 from 0:00 on close', async () => {
  // 1. Keyboard OFF -> ON across multiple exits (OK confirm & Cancel).
  for (const exitKey of ['confirm', 'cancel']) {
    const h = createHostFixture({ pack: 1, phase: 'nogame', bgmEnabled: true, webAudio: true });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    h.bgmPlayers()[0].currentTime = 7.18;

    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(h.c.isOptionsAudioHeld(), true);
    assert.equal(h.bgmPlayers()[0].paused, false, 'Approved ROP1-B96 keeps live BG08 on Options entry');

    // Select row 1 (BGM); S08-V01 keeps the live clip playing at 7.18s.
    h.c.secondaryKey('down');
    await h.stepFrame(60);
    assert.equal(h.bgmPlayers().length, 1);
    assert.equal(h.bgmPlayers()[0].currentTime, 7.18);

    // Toggle BGM OFF: frees the kept clip (OptionMenu_OnMsgOpen 0x5a930 / StopBgmSound 0x5c5e4).
    h.c.secondaryKey('right');
    await settle();
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
    assert.equal(h.bgmPlayers()[0].removed, true);

    // Toggle BGM ON (OptionMenu_KeyPressed 0x5b314 SM_PlayMenu(0) = EFF04 only).
    h.audioCtx.state = 'suspended';
    h.ctxCalls.length = 0;
    h.events.length = 0;
    h.c.secondaryKey('right');
    await settle();
    assert.equal(h.c.bgmEnabled, true);
    assert.deepEqual(h.ctxCalls, ['resume']);
    assert.equal(h.events.some(e => e[0] === 'sfx-play'), true, 'EFF04 plays on BGM ON');
    assert.equal(h.bgmPlayers().length, 1, 'no BGM player created in key callback');

    // Multiple timerCB ticks + generic user gesture while Options remains open stay silent.
    await h.stepFrame(60);
    await h.stepFrame(60);
    await h.stepFrame(60);
    h.c.unlockAudio();
    await settle();
    assert.equal(h.c.isOptionsAudioHeld(), true);
    assert.equal(h.bgmPlayers().length, 1, `exit=${exitKey}: open Options stays silent across timerCB ticks`);
    assert.equal(h.events.some(e => e[0] === 'bgm-play'), false);
    assert.equal(h.c.audioOwner.snapshot().nativeRetainedKey, undefined);

    // Closing Options installs MenuFrame (0x51f28/0x51f30) and starts BG08 from 0:00.
    h.c.secondaryKey(exitKey);
    await settle();
    assert.equal(h.c.secondary, null);
    assert.equal(h.bgmPlayers().length, 2, `exit=${exitKey}: closing Options reloads BG08`);
    assert.equal(h.bgmPlayers()[1].paused, false);
    assert.equal(h.bgmPlayers()[1].currentTime, 0);
  }

  // 2. Touch OFF -> ON inside title Options stays silent until touch Cancel (230, 390).
  const touchHost = createHostFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
  touchHost.c.ensureTrack('bgm:8', touchHost.c.request);
  await settle();
  touchHost.bgmPlayers()[0].currentTime = 11.2;
  assert.equal(touchHost.c.openSecondary('options', { phase: 'nogame' }), true);
  const bgmZone = optionRowZone('nogame', 1);
  const tapBgm = () => touchHost.c.secondaryTouchAt(bgmZone.x + 10, bgmZone.y + 4);

  tapBgm(); // select row 1
  await touchHost.stepFrame(60);
  assert.equal(touchHost.bgmPlayers().length, 1);
  assert.equal(touchHost.bgmPlayers()[0].currentTime, 11.2);

  tapBgm(); // BGM OFF
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, false);
  assert.equal(touchHost.c.audioOwner.snapshot().nativeRetainedKey, undefined);

  touchHost.events.length = 0;
  tapBgm(); // BGM ON -> EFF04 only, NO BG08 replay inside Options
  await touchHost.stepFrame(60);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, true);
  assert.equal(touchHost.events.some(e => e[0] === 'sfx-play'), true);
  assert.equal(touchHost.bgmPlayers().length, 1, 'touch OFF->ON stays silent while Options is open');
  assert.equal(touchHost.events.some(e => e[0] === 'bgm-play'), false);

  // Touch Cancel (230, 390) closes Options: MenuFrame_SetElementFunc 0x51f24..0x51f30 starts BG08 before flush.
  touchHost.events.length = 0;
  touchHost.c.secondaryTouchAt(230, 390);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.secondary, null);
  assert.equal(touchHost.bgmPlayers().length, 2);
  assert.equal(touchHost.bgmPlayers()[1].paused, false);
  assert.equal(touchHost.bgmPlayers()[1].currentTime, 0);
  const bgmAt = touchHost.events.findIndex(e => e[0] === 'bgm-play');
  const flushAt = touchHost.events.findIndex(e => e[0] === 'present');
  assert.ok(bgmAt >= 0 && bgmAt < flushAt, 'MenuFrame starts BG08 before retiring frame flush');

  // 3. Title BGM OFF -> the Approved ROP1-B104 cancel KEY restores ON and
  // starts BG08 on close; the cancel-icon touch commits the edited OFF as the
  // APK does (S24-V01: 0x4dc94 -> key -16 -> 0x5b31c saves the live values).
  for (const viaTouch of [false, true]) {
    const cancelHost = createHostFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
    cancelHost.c.ensureTrack('bgm:8', cancelHost.c.request);
    await settle();
    assert.equal(cancelHost.c.openSecondary('options', { phase: 'nogame' }), true);
    cancelHost.c.secondaryKey('down');
    cancelHost.c.secondaryKey('right'); // BGM OFF
    await cancelHost.stepFrame(60);
    assert.equal(cancelHost.c.bgmEnabled, false);
    assert.equal(cancelHost.bgmPlayers().length, 1);

    if (viaTouch) {
      cancelHost.c.secondaryTouchAt(230, 390);
      await cancelHost.stepFrame(60);
    } else {
      cancelHost.c.secondaryKey('cancel');
      await settle();
    }
    assert.equal(cancelHost.c.secondary, null);
    if (viaTouch) {
      assert.equal(cancelHost.c.bgmEnabled, false, 'S24-V01: the cancel-icon touch commits the edited BGM OFF');
      assert.deepEqual(loadProfile(cancelHost.localStorage).options, [5, 1, 0, 3, 0]);
      assert.equal(cancelHost.bgmPlayers().length, 1, 'viaTouch=true: BGM OFF stays silent on close');
    } else {
      assert.equal(cancelHost.c.bgmEnabled, true, 'ROP1-B104 restores entry BGM ON');
      assert.deepEqual(loadProfile(cancelHost.localStorage).options, [5, 0, 0, 3, 0]);
      assert.equal(cancelHost.bgmPlayers().length, 2, `viaTouch=${viaTouch}: B104 cancel restarts BG08 on close`);
      assert.equal(cancelHost.bgmPlayers()[1].paused, false);
      assert.equal(cancelHost.bgmPlayers()[1].currentTime, 0);
    }
  }
});

test('S16-01: in-game notebook Options BGM OFF->ON (key & touch) stays silent across Options and notebook overview, resuming on notebook close', async () => {
  for (const exitMode of ['key-ok', 'key-cancel', 'touch-cancel', 'tab-icon']) {
    const h = createHostFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    h.bgmPlayers()[0].currentTime = 19.4;

    assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
    assert.equal(h.c.isOptionsAudioHeld(), true);
    assert.equal(h.bgmPlayers()[0].paused, false, 'Approved ROP1-B96 keeps live room BGM on Options entry');

    if (exitMode === 'touch-cancel') {
      const zone = optionRowZone('ingame', 1);
      h.c.secondaryTouchAt(zone.x + 10, zone.y + 4); // select row 1
      await h.stepFrame(60);
      assert.equal(h.bgmPlayers()[0].currentTime, 19.4);
      h.c.secondaryTouchAt(zone.x + 10, zone.y + 4); // BGM OFF
      await h.stepFrame(60);
      assert.equal(h.c.bgmEnabled, false);
      h.events.length = 0;
      h.c.secondaryTouchAt(zone.x + 10, zone.y + 4); // BGM ON
      await h.stepFrame(60);
    } else {
      h.c.secondaryKey('down'); // select row 1
      await h.stepFrame(60);
      assert.equal(h.bgmPlayers()[0].currentTime, 19.4);
      h.c.secondaryKey('right'); // BGM OFF
      await settle();
      assert.equal(h.c.bgmEnabled, false);
      h.events.length = 0;
      h.c.secondaryKey('right'); // BGM ON
      await settle();
    }

    assert.equal(h.c.bgmEnabled, true);
    assert.equal(h.events.some(e => e[0] === 'sfx-play'), true, `${exitMode}: EFF04 plays on BGM ON`);

    // Stay inside open Options across multiple menu timerCB ticks + generic gesture: silent.
    await h.stepFrame(60);
    await h.stepFrame(60);
    h.c.unlockAudio();
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${exitMode}: open Options stays silent across completeAfterPaint ticks`);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');

    // Exit Options back to the open notebook overview (GMenuFrame_SetElementFunc 0x3af28).
    if (exitMode === 'key-ok') {
      h.c.secondaryKey('confirm');
      await settle();
    } else if (exitMode === 'key-cancel') {
      h.c.secondaryKey('cancel');
      await settle();
    } else if (exitMode === 'touch-cancel') {
      h.c.secondaryTouchAt(230, 390);
      await h.stepFrame(60);
    } else {
      // Touch notebook tab icon 1 (Char tab at x=20, y=95+22*1+5=122).
      h.c.secondaryTouchAt(20, 122);
      await h.stepFrame(60);
      assert.equal(h.getOuterTab(), 1);
    }

    assert.equal(h.c.secondary, null);
    assert.equal(h.c.nativeMenu.isOpen(), true, 'notebook overview remains open');

    // Notebook overview must also stay silent across timerCB ticks + generic gestures.
    await h.stepFrame(60);
    await h.stepFrame(60);
    h.c.unlockAudio();
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${exitMode}: open notebook overview stays silent`);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');

    // Close the notebook (GMenuFrame_Finalize 0x3b140 -> GameFrame):
    // Tick 1: GameFrame_Process firstDraw SM_PlayBg(1) 0x3ddb0 reserves ('requested'),
    //         and timerCB CheckPlayBGM 0x568c8 loads the clip ('loaded').
    // Tick 2: GameFrame_Process CheckPlayBGM 0x3dd94 plays the loaded room clip from 0:00.
    assert.equal(h.c.closeNativeMenu(), true);
    assert.equal(h.bgmPlayers().length, 1, `${exitMode}: close callback itself starts nothing`);

    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
    assert.equal(h.bgmPlayers().length, 2, `${exitMode}: CheckPlayBGM tail reloads room clip`);
    assert.equal(h.bgmPlayers()[1].paused, true, `${exitMode}: loaded clip waits for next Process`);

    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:2');
    assert.equal(h.bgmPlayers().length, 2);
    assert.equal(h.bgmPlayers()[1].paused, false, `${exitMode}: room clip plays on next GameFrame_Process`);
    assert.equal(h.bgmPlayers()[1].currentTime, 0);
  }
});

test('S16-01 (scen_cancel_ingame): in-game BGM OFF then Approved ROP1-B104 cancel stays silent on open notebook and resumes on notebook close', async () => {
  for (const cancelRoute of ['key-escape', 'secondary-cancel', 'touch-cancel']) {
    const h = createHostFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    h.bgmPlayers()[0].currentTime = 8.75;

    // Enter Options over live B96-kept room clip, then switch BGM OFF.
    assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
    h.c.secondaryKey('down'); // row 1 (BGM)
    h.c.secondaryKey('right'); // BGM OFF
    await settle();
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.bgmPlayers()[0].removed, true);

    // Cancel Options: the Approved ROP1-B104 keys restore before[1]=0 (BGM ON)
    // and save; S24-V01: the cancel-icon touch commits the edited OFF.
    h.events.length = 0;
    if (cancelRoute === 'key-escape') {
      h.c.secondaryKey('cancel');
      await settle();
    } else if (cancelRoute === 'secondary-cancel') {
      h.c.secondaryCancel();
      await settle();
    } else {
      h.c.secondaryTouchAt(230, 390);
      await h.stepFrame(60);
    }

    assert.equal(h.c.secondary, null);
    assert.equal(h.c.nativeMenu.isOpen(), true);
    const touchCommit = cancelRoute === 'touch-cancel';
    assert.equal(h.c.bgmEnabled, !touchCommit, `${cancelRoute}: ${touchCommit ? 'S24-V01 touch commits BGM OFF' : 'ROP1-B104 restores BGM ON'}`);
    assert.deepEqual(loadProfile(h.localStorage).options, touchCommit ? [5, 1, 0, 3, 0] : [5, 0, 0, 3, 0]);

    // While the notebook overview stays open, timerCB ticks and gestures must NOT start BGM.
    await h.stepFrame(60);
    await h.stepFrame(60);
    await h.stepFrame(60);
    h.c.unlockAudio();
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${cancelRoute}: notebook overview stays silent after the options exit`);
    assert.equal(h.events.some(e => e[0] === 'bgm-play'), false);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');

    if (touchCommit) {
      // BGM OFF was committed: closing the notebook must not start room BGM.
      assert.equal(h.c.closeNativeMenu(), true);
      await h.stepFrame(60);
      await h.stepFrame(60);
      assert.equal(h.bgmPlayers().length, 1, `${cancelRoute}: BGM OFF survives the notebook close`);
      assert.equal(h.events.some(e => e[0] === 'bgm-play'), false);
      continue;
    }

    // Closing the notebook resumes room BGM through GameFrame firstDraw + CheckPlayBGM.
    assert.equal(h.c.closeNativeMenu(), true);
    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
    assert.equal(h.bgmPlayers().length, 2);
    assert.equal(h.bgmPlayers()[1].paused, true);

    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:2');
    assert.equal(h.bgmPlayers()[1].paused, false);
    assert.equal(h.bgmPlayers()[1].currentTime, 0);
  }
});

test('S16-01: B96 untouched live clip and Packs 2-6 Options behaviour remain unchanged', async () => {
  // 1. Pack 1 B96 kept clip without BGM OFF keeps playing at its position across Options and notebook close.
  const kept = createHostFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
  kept.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  kept.c.ensureTrack('bgm:2', kept.c.request, { nativeMapLoad: true });
  await settle();
  const clip = kept.bgmPlayers()[0];
  clip.currentTime = 24.5;

  assert.equal(kept.c.openSecondary('options', { phase: 'ingame' }), true);
  kept.c.secondaryKey('left'); // adjust volume to 4 (80%)
  kept.c.secondaryKey('down'); // navigate rows (S08-V01 keeps clip)
  await kept.stepFrame(60);
  kept.c.secondaryKey('cancel'); // ROP1-B104 restores volume 5; clip was never stopped
  await settle();
  await kept.stepFrame(60);
  assert.equal(kept.c.closeNativeMenu(), true);
  await kept.stepFrame(60);
  await kept.stepFrame(60);
  assert.equal(kept.bgmPlayers().length, 1, 'live B96 clip was never replaced');
  assert.equal(clip.paused, false);
  assert.equal(clip.currentTime, 24.5);

  // 2. Packs 2-6 keep their non-Pack-1 Options entry stop behaviour unchanged.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createHostFixture({ pack, phase: 'nogame', bgmEnabled: true });
    other.c.ensureTrack('bgm:8', other.c.request);
    await settle();
    assert.equal(other.bgmPlayers().length, 1);
    assert.equal(other.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(other.c.audioOwner.snapshot().bgmKey, 'stop');
    await other.stepFrame(60);
    assert.equal(other.bgmPlayers().length, 1, `pack ${pack} stays unchanged`);
  }
});

// Round 17 (S16-01 / Approved ROP1-B146): MainFrame_ShowNotify 0x4e234
// dispatches the current frame's Show slot. GMenuFrame_SetElementFunc 0x3af28
// installs MainFrame_ShowNotifySM 0x4e228 (`mov r0,#1; b SM_PlayBg 0x5c76c`)
// for the notebook and its leaves, so Hide/Show inside the open notebook runs
// SM_PlayBg(1) -> PlayBgmSound 0x5c6c4. OptionMenu_OnMsgOpen 0x5a930 already
// ran res_freeBGMSound 0x5c62c (StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568,
// _currentBgmClipIdx = 0xff), so the APK reloads a freshly freed clip and
// restarts it at 0:00 behind the notebook. Owner decision 2026-10-28 improves
// that original bug: the Options silence must survive Hide/Show and the track
// resumes only through the ordinary notebook-close return (GameFrame
// 0x3d748 / CheckAndPlayBGM 0x5c9f0).
test('ROP1-B146 (S16-01): Hide/Show inside a notebook whose BGM was silenced by Options keeps it silent until the notebook closes', async () => {
  for (const exit of ['ok', 'b104-cancel']) {
    const h = createHostFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    h.bgmPlayers()[0].currentTime = 19.4;

    // Open Options over the notebook and silence the BGM.
    assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
    h.c.secondaryKey('down');
    h.c.secondaryKey('right');
    await settle();
    assert.equal(h.c.bgmEnabled, false);
    if (exit === 'ok') {
      h.c.secondaryKey('right'); // OFF->ON inside Options stays silent
      await settle();
      assert.equal(h.c.bgmEnabled, true);
      h.c.secondaryKey('confirm');
      await settle();
    } else {
      h.c.secondaryKey('cancel'); // Approved ROP1-B104 restores ON, stays silent
      await settle();
      assert.equal(h.c.bgmEnabled, true);
    }
    assert.equal(h.c.secondary, null);
    assert.equal(h.c.nativeMenu.isOpen(), true);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');

    // The open notebook stays silent across timer frames and a generic gesture.
    await h.stepFrame(60);
    await h.stepFrame(60);
    h.c.unlockAudio();
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${exit}: notebook stays silent before Hide`);

    // App Hide + Show with the notebook still open must not revive the clip.
    h.events.length = 0;
    h.hide(2000);
    h.show(2020);
    await settle();
    await h.stepFrame(60);
    await h.stepFrame(60);
    assert.equal(h.bgmPlayers().length, 1,
      `${exit}: ShowNotifySM 0x4e228 must not revive the Options-freed clip in the notebook`);
    assert.equal(h.events.some(e => e[0] === 'bgm-play'), false,
      `${exit}: no track starts while the notebook stays open`);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
    assert.equal(h.c.audioOwner.snapshot().nativeRoomOptionsFreed, true);

    // Closing the notebook resumes through the ordinary GameFrame return path.
    assert.equal(h.c.closeNativeMenu(), true);
    assert.equal(h.bgmPlayers().length, 1, `${exit}: close callback itself starts nothing`);
    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
    assert.equal(h.bgmPlayers().length, 2);
    assert.equal(h.bgmPlayers()[1].paused, true);
    await h.stepFrame(60);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:2');
    assert.equal(h.c.audioOwner.snapshot().nativeRoomOptionsFreed, undefined);
    assert.equal(h.bgmPlayers()[1].paused, false, `${exit}: room BGM plays on the next Process`);
    assert.equal(h.bgmPlayers()[1].currentTime, 0);
  }
});

test('ROP1-B146 (S16-01): Show rules outside an Options-silenced notebook stay unchanged', async () => {
  // 1. Notebook open without an Options visit: Approved ROP1-B95 resumes the
  //    live clip in place, never restarting it.
  const notebook = createHostFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
  notebook.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  notebook.c.ensureTrack('bgm:2', notebook.c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(notebook.bgmPlayers().length, 1);
  const notebookClip = notebook.bgmPlayers()[0];
  notebookClip.currentTime = 12.5;
  notebook.hide(2000);
  notebook.show(2020);
  await settle();
  await notebook.stepFrame(60);
  assert.equal(notebook.bgmPlayers().length, 1, 'B95 resumes the kept element, no restart');
  assert.equal(notebookClip.paused, false);
  assert.equal(notebookClip.currentTime, 12.5);

  // 2. Room (GameFrame) Show: the live room clip resumes in place as before.
  const room = createHostFixture({ pack: 1, phase: 'ingame', notebookOpen: false, bgmEnabled: true, roomBgmId: 2 });
  room.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  room.c.ensureTrack('bgm:2', room.c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(room.bgmPlayers().length, 1);
  const roomClip = room.bgmPlayers()[0];
  roomClip.currentTime = 7.25;
  room.hide(2000);
  room.show(2020);
  await settle();
  await room.stepFrame(60);
  assert.equal(room.bgmPlayers().length, 1, 'GameFrame_ShowNotify 0x3d748 resumes the same room element');
  assert.equal(roomClip.paused, false);
  assert.equal(roomClip.currentTime, 7.25);

  // 3. Options entry without a BGM OFF/ON toggle and without Hide/Show still
  //    keeps the B96 clip untouched (already covered above); a Packs 2-6
  //    Hide/Show keeps its own path.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createHostFixture({ pack, phase: 'ingame', bgmEnabled: true, roomBgmId: 2 });
    other.c.ensureTrack('bgm:8', other.c.request);
    await settle();
    assert.equal(other.bgmPlayers().length, 1);
    other.hide(2000);
    other.show(2020);
    await settle();
    assert.equal(other.c.audioOwner.snapshot().nativeRoomOptionsFreed, undefined, `pack ${pack} has no B146 state`);
  }
});
