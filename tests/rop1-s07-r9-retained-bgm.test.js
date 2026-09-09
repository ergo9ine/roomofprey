// Round-9 S07 retained-music parity tests for Pack 1 (B94/B95/B96 owners).
//
// S07-01 native ground truth (libroomofprey1.arm32 + classes.dex):
// - OptionMenu_OnMsgOpen 0x5a908 (0x5a930 bl res_freeBGMSound removed by
//   Approved ROP1-B96) leaves _pBgmClip allocated when Options opens over a
//   live/loaded clip, while cold BGM-OFF launch (LoadBGMSound 0x5c924..0x5c92c)
//   leaves _pBgmClip == 0.
// - OptionMenu_KeyPressed 0x5b160 calls SM_StopSound 0x5c648 on UP/DOWN
//   (-2/-1/'2'/'8' -> 0x5b2b0) and on BGM OFF (row 1, _iOptionSel[1]==1 ->
//   0x5b358). StopBgmSound 0x5c5e4 calls MC_mdaStop(_pBgmClip) (0x5c600 ->
//   AudioBridge.stopMusic 0x3bf1c: stops and releases the MediaPlayer while
//   retaining the handle), clears _bBgmPlaying via timeBgmInit 0x5c608, and
//   sets _currentBgmClipIdx = 0xff at 0x5c618 without calling FreeBGMSound
//   0x5c568, so _pBgmClip survives.
// - timerCB 0x56874 runs MainFrame_Render 0x56898, CUSTOM_grpFlushLcd 0x568c4,
//   then CheckPlayBGM 0x568c8 -> CheckAndPlayBGM 0x5c9f0: when _bBgmPlaying==0
//   and _pBgmClip!=0 (0x5ca00..0x5ca54), PlayBgmSound 0x5c6c4 (gated by
//   _bOnOffBg) calls MC_mdaPlay -> AudioBridge.playMusic 0x3bbd4, building a
//   fresh MediaPlayer and starting from 0:00 after the frame flush.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import {
  createMenuOwner, advanceOwner, restampState, createOptionsMenu, createHelpMenu,
  optionsKey, optionsTouch, optionRowZone,
} from '../src/ui/native-secondary-menu.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const astNodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);

function actual(name) {
  const node = astNodes.find(n => n?.id?.name === name
    || n?.declarations?.some(decl => decl.id.name === name));
  assert.ok(node, `missing production declaration: ${name}`);
  return appSource.slice(node.start, node.end);
}

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

const settle = async () => {
  for (let i = 0; i < 24; i++) await Promise.resolve();
};

function createOptionsFixture({
  pack = 1,
  phase = 'nogame',
  bgmEnabled = true,
  sfxEnabled = true,
  webAudio = false,
} = {}) {
  const players = [];
  const events = [];
  const ctxCalls = [];
  let now = 1000;
  let savedOptions = [5, bgmEnabled ? 0 : 1, sfxEnabled ? 0 : 1, 3, 0];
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
  const noop = () => {};
  const titleMenu = phase === 'nogame'
    ? createNativeTitleMenu({ createdAt: 0, now: () => now, endings: [0, 0, 0], deferTitleDismiss: pack === 1 })
    : null;
  if (titleMenu) {
    titleMenu.skipTitleGate();
    titleMenu.completeTitleDismiss();
  }
  const session = phase === 'ingame'
    ? {
      gamePack: { id: pack },
      wait: null,
      snapshot: () => ({ wait: null, bgm: { id: 4, enabled: 1 } }),
    }
    : null;

  const c = vm.createContext({
    GAME_PACK: { id: pack, audio: manifest.audio },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS: 50,
    TITLE_FRAME_COUNT: 41,
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    session,
    lastSnap: session ? session.snapshot() : null,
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
    pendingOverviewMenuPoint: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 0,
    playtimeMs: 0,
    lastPlaytimeTick: 1000,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastQuickRetry: 0,
    gameFrame: 12,
    titleFrame: 0,
    menuTickCount: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { seq: 0 },
    quickSaveState: null,
    catalogs: {},
    sprites: new Map(),
    gate: { isCurrent: token => token === c.request },
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    pack1FrameDelivery: pack === 1 ? createBusyFrame({ ready: () => true }) : null,
    nativeTitleFrameLoadOwner: Object.freeze({ title: true }),
    nativeFrameLoad: null,
    nativeMenu: {
      isOpen: () => phase === 'ingame',
      snapshot: () => ({ epoch: 1, rev: 1, noticeKind: null, choiceRef: false }),
      close: noop,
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
      present() { events.push(['present']); },
    },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    createHelpMenu,
    optionsKey,
    optionsTouch,
    volumeLevelFromPercent: value => Math.max(0, Math.min(5, Math.round(Number(value) / 20))),
    currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    secondarySourceIngame: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: (a, b) => a ?? b ?? [0, 0, 0],
    commitOptionsTransaction: options => {
      savedOptions = [...options];
      return { ok: true };
    },
    setGameFps: noop,
    ensureSecondaryLayer: () => null,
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
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    handleTitleIntent: noop,
    buildTitleMenuPlan: state => ({
      owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [],
    }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: noop,
    paintSecondaryOverlay: async () => ({ status: 'painted', point: c.secondaryRenderPoint() }),
    renderGame: async () => {
      const point = c.secondaryRenderPoint();
      c.stageAcceptedOptionsTouch(point);
      c.renderer.present();
      c.commitSecondaryRenderPoint(point, false);
      c.menuPaintIdentity.seq += 1;
      return 'painted';
    },
  });

  vm.runInContext([
    'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION',
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'sfxEntry', 'playEffectSound', 'previewMenuSound',
    'isOptionsAudioHeld', 'sanitizeOptionValues', 'setBgmEnabled', 'stopBgmPlayback',
    'runOptionIntents', 'openSecondary', 'closeSecondary', 'resolveSecondaryReturn',
    'secondaryCloseReason', 'secondaryCancel', 'secondaryOptionsCommit',
    'secondaryKeyCode', 'secondaryKey', 'secondaryTouchAt', 'secondaryRenderPoint',
    'stageAcceptedOptionsTouch', 'commitSecondaryRenderPoint', 'runSecondaryEffect',
    'trackKeyFor', 'ensureTrack', 'serviceNativeMapBgm', 'unlockAudio',
    'titleTrackKeyForView', 'desiredTrackKey', 'syncTitleDestinationMusic',
    'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'requestTitlePaint', 'requestMenuPaint', 'paintTitleMenuOverlay',
    'nativeFrameLoadOwner', 'queueNativeFrameLoad', 'nativeFrameLoadBarrier',
    'clearNativeFrameLoad', 'dropStaleNativeFrameLoad', 'awaitNativeFrameLoad',
    'queueNativeBgmPrepare', 'nextTickAnchor', 'frameLoop',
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
          events.push([isEff ? 'sfx-play' : 'bgm-play', src, this.currentTime]);
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          events.push([isEff ? 'sfx-pause' : 'bgm-pause', src]);
        },
        removeAttribute(attr) {
          if (attr === 'src') {
            this.removed = true;
            this.src = '';
            events.push([isEff ? 'sfx-release' : 'bgm-release', src]);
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

  return {
    c,
    players,
    events,
    ctxCalls,
    audioCtx,
    bgmPlayers: () => players.filter(p => !p.isEff),
    async stepFrame(deltaMs = 60) {
      now += deltaMs;
      c.frameLoop(now);
      await settle();
    },
  };
}

test('S08-V01: title Options UP/DOWN keeps the B96-kept BG08 playing at its position', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
  h.c.ensureTrack('bgm:8', h.c.request);
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  const initialPlayer = h.bgmPlayers()[0];
  initialPlayer.currentTime = 14.5;

  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(h.c.isOptionsAudioHeld(), true);
  assert.equal(initialPlayer.paused, false, 'Approved B96 keeps BG08 playing on Options entry');

  h.events.length = 0;
  // OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound -> StopBgmSound 0x5c5e4.
  // S08-V01: with the B96-kept clip alive, the approved port does not stop
  // it on navigation, so there is no CheckPlayBGM 0:00 replay afterwards.
  h.c.secondaryKey('down');
  await settle();
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.removed, false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.bgmPlayers().length, 1, 'navigation never replaces the kept clip');

  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'CheckPlayBGM has nothing to replay');
  assert.equal(h.bgmPlayers()[0], initialPlayer);
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.currentTime, 14.5, 'playhead never resets inside Options');

  // A subsequent UP keeps the same clip and position as well.
  h.events.length = 0;
  h.c.secondaryKey('up');
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0], initialPlayer);
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.removed, false);
  assert.equal(initialPlayer.currentTime, 14.5);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('S07-01 / S16-01: title Options BGM OFF->ON (key and touch) stays silent inside Options and replays BG08 from 0:00 on close', async () => {
  // 1. Keyboard route (even with SFX OFF + suspended WebAudio context).
  const keyHost = createOptionsFixture({
    pack: 1, phase: 'nogame', bgmEnabled: true, sfxEnabled: false, webAudio: true,
  });
  keyHost.c.ensureTrack('bgm:8', keyHost.c.request);
  await settle();
  assert.equal(keyHost.c.openSecondary('options', { phase: 'nogame' }), true);
  keyHost.c.secondaryKey('down'); // select BGM row (row 1)
  await keyHost.stepFrame(60);
  // S08-V01: navigation keeps the B96-kept clip, so the row-1 selection
  // never stops/replays it.
  assert.equal(keyHost.bgmPlayers().length, 1);
  keyHost.bgmPlayers()[0].currentTime = 9.5;

  // Toggle BGM OFF: S16-01 releases the kept clip inside OptionMenu (0x5a930 / 0x5c5e4).
  keyHost.events.length = 0;
  keyHost.c.secondaryKey('right');
  await settle();
  assert.equal(keyHost.c.bgmEnabled, false);
  assert.equal(keyHost.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(keyHost.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  await keyHost.stepFrame(60);
  await keyHost.stepFrame(60);
  assert.equal(keyHost.bgmPlayers().length, 1, 'stays silent across timerCB ticks while BGM is OFF');

  // Toggle BGM ON: key callback resumes AudioContext without starting BGM;
  // S16-01 keeps Options silent across timerCB ticks until MenuFrame returns.
  keyHost.audioCtx.state = 'suspended';
  keyHost.ctxCalls.length = 0;
  keyHost.events.length = 0;
  keyHost.c.secondaryKey('right');
  await settle();
  assert.equal(keyHost.c.bgmEnabled, true);
  assert.deepEqual(keyHost.ctxCalls, ['resume']);
  assert.equal(keyHost.bgmPlayers().length, 1, 'ON key callback starts no BGM');

  await keyHost.stepFrame(60);
  await keyHost.stepFrame(60);
  assert.equal(keyHost.bgmPlayers().length, 1, 'timerCB CheckPlayBGM starts nothing while Options is open');

  keyHost.c.secondaryKey('confirm');
  await settle();
  assert.equal(keyHost.c.secondary, null);
  assert.equal(keyHost.bgmPlayers().length, 2);
  assert.equal(keyHost.bgmPlayers()[1].paused, false);
  assert.equal(keyHost.bgmPlayers()[1].currentTime, 0);

  // 2. Touch route: tap 1 selects row 1 (keeps BGM), tap 2 turns OFF, tap 3 turns ON (EFF04 only), cancel closes and plays BG08.
  const touchHost = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true, sfxEnabled: true });
  touchHost.c.ensureTrack('bgm:8', touchHost.c.request);
  await settle();
  touchHost.bgmPlayers()[0].currentTime = 11.2;
  assert.equal(touchHost.c.openSecondary('options', { phase: 'nogame' }), true);
  const bgmZone = optionRowZone('nogame', 1);
  const tapBgmRow = () => touchHost.c.secondaryTouchAt(bgmZone.x + 10, bgmZone.y + 4);

  // Tap 1: select BGM row -> live BG08 continues uninterrupted.
  tapBgmRow();
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.secondary.leaf.selectedRow, 1);
  assert.equal(touchHost.bgmPlayers().length, 1);
  assert.equal(touchHost.bgmPlayers()[0].paused, false);
  assert.equal(touchHost.bgmPlayers()[0].currentTime, 11.2);

  // Tap 2: BGM OFF -> stops inside OptionMenu_Render and stays silent.
  tapBgmRow();
  await touchHost.stepFrame(60);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, false);
  assert.equal(touchHost.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(touchHost.bgmPlayers().length, 1);

  // Tap 3: BGM ON -> EFF04 preview runs in OptionMenu_Render before present;
  // S16-01 keeps BG08 silent until Options closes.
  touchHost.events.length = 0;
  tapBgmRow();
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, true);
  assert.equal(touchHost.bgmPlayers().length, 1);
  const sfxAt = touchHost.events.findIndex(e => e[0] === 'sfx-play');
  const flushAt = touchHost.events.findIndex(e => e[0] === 'present');
  assert.ok(sfxAt >= 0 && sfxAt < flushAt, 'EFF04 preview precedes LCD flush');
  assert.equal(touchHost.events.some(e => e[0] === 'bgm-play'), false);

  touchHost.events.length = 0;
  touchHost.c.secondaryTouchAt(230, 390);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.secondary, null);
  assert.equal(touchHost.bgmPlayers().length, 2);
  assert.equal(touchHost.bgmPlayers()[1].paused, false);
  assert.equal(touchHost.bgmPlayers()[1].currentTime, 0);
});

test('S07-01: cold BGM-OFF Options has no retained _pBgmClip and waits for Options close', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: false });
  // LoadBGMSound 0x5c924..0x5c92c returns early when _bOnOffBg == 0, so _pBgmClip == 0.
  h.c.ensureTrack('bgm:8', h.c.request);
  await settle();
  assert.equal(h.bgmPlayers().length, 0);

  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
  h.c.secondaryKey('down'); // row 1 (BGM)
  h.c.secondaryKey('right'); // OFF -> ON
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.c.bgmEnabled, true);
  assert.equal(h.bgmPlayers().length, 0, 'without a loaded _pBgmClip, CheckPlayBGM plays nothing inside Options');

  // Closing Options installs MenuFrame (0x51f24..0x51f30), which loads and plays clip 8.
  h.c.secondaryKey('cancel');
  await settle();
  assert.equal(h.c.secondary, null);
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0].paused, false);
});

test('S08-V01: in-game OptionMenu UP/DOWN keeps the B96-kept room BGM at its position', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'ingame', bgmEnabled: true });
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:4' });
  h.c.ensureTrack('bgm:4', h.c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  h.bgmPlayers()[0].currentTime = 21;

  assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(h.bgmPlayers()[0].paused, false);

  // S08-V01: UP/DOWN inside in-game Options leaves the kept room clip alone.
  h.events.length = 0;
  h.c.secondaryKey('down');
  await settle();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:4');
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0].paused, false);
  assert.equal(h.bgmPlayers()[0].currentTime, 21);

  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'CheckPlayBGM has nothing to replay');
  assert.equal(h.bgmPlayers()[0].paused, false);
  assert.equal(h.bgmPlayers()[0].currentTime, 21);

  // S16-01: BGM OFF releases the kept clip; BGM ON stays silent across menu frames
  // while Options and the notebook remain open.
  h.c.secondaryKey('right'); // OFF
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.c.bgmEnabled, false);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.equal(h.bgmPlayers().length, 1);

  h.c.secondaryKey('right'); // ON
  await settle();
  assert.equal(h.c.bgmEnabled, true);
  assert.equal(h.bgmPlayers().length, 1);
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'stays silent while Options is open');
  h.c.secondaryKey('confirm');
  await settle();
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'stays silent while notebook overview is open');
});

test('S07-01: Packs 2-6 keep non-Pack-1 Options stop behaviour unchanged', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = createOptionsFixture({ pack, phase: 'nogame', bgmEnabled: true });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
    assert.equal(h.c.audioOwner.snapshot().nativeRetainedKey, undefined);
    await h.stepFrame(60);
    assert.equal(h.bgmPlayers().length, 1, `pack ${pack} does not auto-replay inside Options`);
  }
});

// S07-02 native ground truth (libroomofprey1.arm32 + classes.dex):
// - MainFrame_ShowNotify 0x4e234 invokes the leaf Show callback (0x4e25c),
//   re-arms MyTimer_setTimer (0x4e264), and unconditionally branches at
//   0x4e280 to ResumeSound 0x5c3c8 -> MC_mdaResume(_pBgmClip) 0x5c3e8 ->
//   AudioBridge.resumeMusic (classes.dex 0x3be9c: player != null &&
//   handle == playingMusicHandle -> MediaPlayer.start 0x3bec2, else -1).
// - With Approved ROP1-B95 hold-pausing the player on Hide and Approved
//   ROP1-B96 keeping _pBgmClip across OptionMenu, Show resumes a held clip
//   inside MainFrame_ShowNotify for every Pack-1 title owner (Options included)
//   and in-game OptionMenu, while keeping post-flush loading for a player that
//   was actually released before Show.
function installVisibilityLifecycle(h) {
  const { c } = h;
  const docListeners = new Map();
  Object.assign(c, {
    document: {
      hidden: false,
      addEventListener(name, fn) { docListeners.set(name, fn); },
    },
    window: { addEventListener() {} },
    pack1HostBoundary: null,
    pauseTimerForAppHide() {},
    resumeTimerAfterAppShow() {},
    pack1MinigameTrackKey: () => null,
    shouldSkipVisibleBlurForFocusLoss: () => true,
  });
  const at = appSource.indexOf("document.addEventListener('visibilitychange'");
  const block = astNodes.find(n => n?.type === 'IfStatement' && n.start < at && n.end > at);
  assert.ok(block, 'visibility lifecycle block found in src/app.js');
  vm.runInContext(appSource.slice(block.start, block.end), c);
  return hidden => {
    c.appHidden = hidden;
    c.document.hidden = hidden;
    docListeners.get('visibilitychange')();
    if (!hidden) c.pack1FrameDelivery?.retry();
  };
}

test('S07-02: visibility Show immediately resumes held BG08 across every Pack-1 title owner (Options included)', async () => {
  const owners = [
    'title', 'main', 'new', 'confirm', 'delete-notice', 'endings', 'ending-detail', 'help', 'options',
  ];
  for (const ownerKind of owners) {
    const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true, webAudio: true });
    const setHidden = installVisibilityLifecycle(h);
    const menu = createNativeTitleMenu({ endings: [1], deferTitleDismiss: false });
    if (ownerKind !== 'title') {
      menu.skipTitleGate();
      menu.pressKey('ok'); // title -> main
    }
    if (['new', 'confirm', 'delete-notice'].includes(ownerKind)) menu.pressKey('ok');
    if (['confirm', 'delete-notice'].includes(ownerKind)) menu.pressKey('ok');
    if (ownerKind === 'delete-notice') menu.showDeleteNotice('삭제완료');
    if (['endings', 'ending-detail'].includes(ownerKind)) {
      menu.pressKey('up');
      menu.pressKey('ok');
    }
    if (ownerKind === 'ending-detail') {
      menu.pressKey('right');
      menu.pressKey('ok');
    }
    h.c.titleMenu = menu;

    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    const clip = h.bgmPlayers()[0];
    clip.currentTime = 18.75;

    if (ownerKind === 'options' || ownerKind === 'help') {
      assert.equal(h.c.openSecondary(ownerKind, { phase: 'nogame' }), true);
    }

    h.audioCtx.state = 'suspended';
    h.ctxCalls.length = 0;
    h.events.length = 0;

    setHidden(true);
    assert.equal(clip.paused, true, `${ownerKind}: Hide hold-pauses BG08`);
    assert.equal(h.c.audioOwner.snapshot().held, true);

    setHidden(false);
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${ownerKind}: same player resumed in Show`);
    assert.equal(clip.paused, false, `${ownerKind}: Show resumes held BG08 before next paint`);
    assert.equal(clip.currentTime, 18.75, `${ownerKind}: playhead preserved across Hide/Show`);
    assert.deepEqual(h.ctxCalls, ['resume'], `${ownerKind}: suspended AudioContext resumed in Show`);
    assert.equal(h.events.some(e => e[0] === 'present'), false, `${ownerKind}: resumed inside Show, not at next flush`);
  }
});

test('S07-02: visibility Show immediately resumes held room BGM inside in-game OptionMenu, while released players wait for flush', async () => {
  // 1. In-game OptionMenu with held room BGM resumes inside Show.
  const ingame = createOptionsFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, webAudio: true });
  const setIngameHidden = installVisibilityLifecycle(ingame);
  ingame.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:4' });
  ingame.c.ensureTrack('bgm:4', ingame.c.request, { nativeMapLoad: true });
  await settle();
  const roomClip = ingame.bgmPlayers()[0];
  roomClip.currentTime = 33.4;
  assert.equal(ingame.c.openSecondary('options', { phase: 'ingame' }), true);

  ingame.audioCtx.state = 'suspended';
  ingame.ctxCalls.length = 0;
  ingame.events.length = 0;
  setIngameHidden(true);
  assert.equal(roomClip.paused, true);
  setIngameHidden(false);
  await settle();
  assert.equal(ingame.bgmPlayers().length, 1);
  assert.equal(roomClip.paused, false, 'in-game Options Show resumes held room BGM immediately');
  assert.equal(roomClip.currentTime, 33.4);
  assert.deepEqual(ingame.ctxCalls, ['resume']);
  assert.equal(ingame.events.some(e => e[0] === 'present'), false);

  // 2. Released player in title Options (stopped by BGM OFF) is NOT resumed
  // inside Show (ResumeSound -> -1) nor inside Options on timerCB; it replays
  // from 0:00 when Options closes back to MenuFrame (0x51f24..0x51f30).
  const released = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
  const setReleasedHidden = installVisibilityLifecycle(released);
  released.c.ensureTrack('bgm:8', released.c.request);
  await settle();
  assert.equal(released.c.openSecondary('options', { phase: 'nogame' }), true);
  released.c.secondaryKey('down'); // selects the BGM row; S08-V01 keeps the clip
  await settle();
  assert.equal(released.bgmPlayers().length, 1);
  assert.equal(released.bgmPlayers()[0].removed, false);
  released.c.secondaryKey('right'); // BGM OFF releases the kept clip
  await settle();
  assert.equal(released.c.bgmEnabled, false);
  assert.equal(released.bgmPlayers().length, 1);
  assert.equal(released.bgmPlayers()[0].removed, true);

  setReleasedHidden(true);
  setReleasedHidden(false);
  await settle();
  assert.equal(released.bgmPlayers().length, 1, 'Show does not recreate a released player inside Options');

  released.events.length = 0;
  released.c.secondaryKey('right'); // BGM ON, still inside Options
  await settle();
  assert.equal(released.c.bgmEnabled, true);
  await released.stepFrame(60);
  assert.equal(released.bgmPlayers().length, 1, 'timerCB CheckPlayBGM starts nothing inside Options');

  released.c.secondaryKey('confirm');
  await settle();
  assert.equal(released.c.secondary, null);
  assert.equal(released.bgmPlayers().length, 2, 'closing Options recreates and plays BG08 from 0:00');
  assert.equal(released.bgmPlayers()[1].paused, false);
  assert.equal(released.bgmPlayers()[1].currentTime, 0);
});

// Approved ROP1-B109 (S16-03, round 9) native ground truth (libroomofprey1.arm32):
// - TitleFrame_KeyPressed 0x5e1e8 admits input when frame counter > 9 (0x5e1f8),
//   calls SM_StopSound 0x5c648 at 0x5e208 (-> StopBgmSound 0x5c5e4), reserves
//   LoadFrame_setLoadWhat(4) at 0x5e228, and tail-calls TitleFrame_Finalize
//   0x5e1bc at 0x5e230 -> SM_ReleaseBgSnd 0x5c63c at 0x5e1dc (-> FreeBGMSound).
// - MenuFrame_SetElementFunc 0x51ee4 then calls SM_loadBgSoundClip(8) at 0x51f28
//   and SM_PlayBg(1) at 0x51f30, restarting the same BG08 from 0:00.
// - Approved ROP1-B109 extends ROP1-B94 to title dismissal: Pack 1 keeps a live
//   BG08 playing uninterrupted across TitleFrame -> loader4 -> MenuFrame while
//   preserving loader4's deferred MenuFrame installation and Packs 2-6 behaviour.
function createTitleScreenFixture({ pack = 1, bgmEnabled = true } = {}) {
  const h = createOptionsFixture({ pack, phase: 'nogame', bgmEnabled });
  const { c } = h;
  c.gameFrame = 11;
  c.pack1InputLive = () => !c.appHidden;
  c.titleMenu = createNativeTitleMenu({
    createdAt: 0,
    now: () => c.Date.now(),
    hasCheckpoint: false,
    endings: [0, 0, 0],
    deferTitleDismiss: pack === 1,
    getProcessFrame: pack === 1 ? () => c.gameFrame : undefined,
  });
  vm.runInContext([
    'nativeTitleContinueOwnsInput',
    'handleTitleIntent',
    'dispatchTitleKey',
    'dispatchTitleTouch',
  ].map(actual).join('\n'), c);
  return h;
}

test('ROP1-B109 (S16-03): Pack-1 title dismissal (key, phone wildcard, and touch) keeps live BG08 playing across loader4 without restarting from 0:00', async () => {
  for (const route of ['key-ok', 'key-wildcard', 'touch']) {
    const h = createTitleScreenFixture({ pack: 1, bgmEnabled: true });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    const clip = h.bgmPlayers()[0];
    clip.currentTime = 23.6;
    h.events.length = 0;

    if (route === 'key-ok') h.c.dispatchTitleKey('ok');
    else if (route === 'key-wildcard') h.c.dispatchTitleKey('any');
    else h.c.dispatchTitleTouch(120, 200);
    await settle();

    // Loader4 is reserved; TitleFrame stays visible until next due Process,
    // and live BG08 continues uninterrupted at 23.6s.
    assert.equal(clip.removed, false, `${route}: title BG08 element is not freed`);
    assert.equal(clip.paused, false, `${route}: title BG08 element is not paused`);
    assert.equal(clip.currentTime, 23.6, `${route}: playhead preserved during callback`);
    assert.equal(h.c.nativeTitleDismissOwnsInput(), true, `${route}: loader4 owns input`);
    assert.equal(h.c.titleMenu.state.view, 'title', `${route}: view remains title before Process`);
    assert.equal(h.c.desiredTrackKey(), 'bgm:8', `${route}: desiredTrackKey stays bgm:8`);
    assert.equal(h.bgmPlayers().length, 1, `${route}: no second player during callback`);
    assert.equal(h.events.some(e => e[0] === 'bgm-pause' || e[0] === 'bgm-release'), false);

    // Next due timerCB runs LoadFrame_Process case 4 -> MenuFrame_SetElementFunc + Render.
    await h.stepFrame(60);
    assert.equal(h.c.pendingNativeTitleDismiss, null, `${route}: loader4 consumed on Process`);
    assert.equal(h.c.titleMenu.state.view, 'main', `${route}: MenuFrame installed`);
    assert.equal(h.bgmPlayers().length, 1, `${route}: MenuFrame keeps existing BG08 handle`);
    assert.equal(clip.removed, false);
    assert.equal(clip.paused, false);
    assert.equal(clip.currentTime, 23.6, `${route}: BG08 never restarted from 0:00`);
    assert.equal(h.events.some(e => e[0] === 'bgm-pause' || e[0] === 'bgm-release' || e[0] === 'bgm-play'), false);
  }
});

test('ROP1-B109 (S16-03): autoplay-blocked title dismissal unlocks/starts BG08, BGM-OFF stays silent, and Packs 2-6 stay unchanged', async () => {
  // 1. Autoplay-blocked TitleFrame: gesture unlock after reserveNativeTitleDismiss
  //    (pointerup/click after pointerdown) and processNativeTitleDismiss both recover BG08.
  for (const viaUnlock of [true, false]) {
    const h = createTitleScreenFixture({ pack: 1, bgmEnabled: true });
    let blockAutoplay = true;
    const origCreate = h.c.audioOwner;
    assert.ok(origCreate);
    // Reject the initial TitleFrame autoplay attempt with NotAllowedError.
    h.c.audioOwner = h.c.createAudioOwner({
      nativeSoundPool: true,
      noticeSeqOf: () => 0,
      createPlayer(src) {
        const player = {
          src,
          originalSrc: src,
          isEff: false,
          readyState: 4,
          currentTime: 0,
          paused: true,
          removed: false,
          loop: false,
          volume: 1,
          play() {
            if (blockAutoplay) {
              const err = new Error('play() failed because the user did not interact');
              err.name = 'NotAllowedError';
              return Promise.reject(err);
            }
            this.paused = false;
            h.events.push(['bgm-play', src, this.currentTime]);
            return Promise.resolve();
          },
          pause() { this.paused = true; },
          removeAttribute(attr) { if (attr === 'src') { this.removed = true; this.src = ''; } },
          load() {},
        };
        h.players.push(player);
        return player;
      },
    });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.c.audioOwner.snapshot().blocked, true);

    blockAutoplay = false;
    h.c.dispatchTitleTouch(120, 200);
    if (viaUnlock) h.c.unlockAudio();
    await settle();
    await h.stepFrame(60);
    assert.equal(h.c.titleMenu.state.view, 'main');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.c.audioOwner.snapshot().ok, true, `viaUnlock=${viaUnlock}: blocked BG08 recovers`);
    assert.equal(h.players.at(-1).paused, false);
  }

  // 2. BGM OFF stays silent across title dismissal and remembers bgm:8 for later enable (ROP1-B59).
  const off = createTitleScreenFixture({ pack: 1, bgmEnabled: false });
  off.c.ensureTrack('bgm:8', off.c.request);
  await settle();
  off.c.dispatchTitleKey('ok');
  await off.stepFrame(60);
  assert.equal(off.c.titleMenu.state.view, 'main');
  assert.equal(off.bgmPlayers().length, 0);
  assert.equal(off.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  off.c.setBgmEnabled(true);
  await settle();
  assert.equal(off.bgmPlayers().length, 1);

  // 3. Packs 2-6 keep immediate title dismissal and restart behaviour unchanged.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createTitleScreenFixture({ pack, bgmEnabled: true });
    other.c.ensureTrack('bgm:8', other.c.request);
    await settle();
    assert.equal(other.bgmPlayers().length, 1);
    other.bgmPlayers()[0].currentTime = 17.4;

    other.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(other.c.titleMenu.state.view, 'main');
    assert.equal(other.bgmPlayers().length, 2, `pack ${pack}: non-Pack-1 restarts BG08 on title->main`);
    assert.equal(other.bgmPlayers()[1].currentTime, 0);
  }
});


