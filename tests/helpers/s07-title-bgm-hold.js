// Shared fixtures for the pack-1 title keyboard-return BGM hold tests.
//
// The fixtures run the extracted src/app.js owners (audio owner, frame loop,
// load barrier, secondary/title key routes) against the real secondary menu
// and title-menu controllers. The browser player is only the transport
// boundary: its play() promise stands for MediaPlayer.prepare()+start()
// returning, so a test can observe whether the next title Render waits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { hostContext } from './s07-host.js';
import { menuDocument } from './s07-dom.js';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../../src/ui/native-title-menu.js';
import {
  createHelpMenu, createMenuOwner, createOptionsMenu, restampState, helpKey, helpTouch,
  helpRenderCached, mountHelpMenu, optionsKey,
} from '../../src/ui/native-secondary-menu.js';
import { Renderer } from '../../src/render/renderer.js';
import { createBusyFrame } from '../../src/ui/busy-frame.js';
import { loadManifest, bgmAudio } from '../../src/resources/assets.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

const AUDIO = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioOwner', 'trackKeyFor', 'ensureTrack'];
const FRAME = ['frameLoop', 'nextTickAnchor', 'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss',
  'processNativeTitleDismiss', 'nativeTitleContinueOwnsInput', 'processNativeTitleContinue',
  'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm', 'nativeFrameLoadOwner',
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'dropStaleNativeFrameLoad',
  'awaitNativeFrameLoad', 'queueNativeBgmPrepare'];

export const flush = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };

function titleBindings(menu, state) {
  return {
    GAME_PACK: { id: 1, audio: null }, session: null, manifest, bgmAudio,
    screen: 'title', request: 7, titleMenu: menu,
    secondary: null, rankingOverlay: null, exitOverlay: null, titleMount: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 99950, lastPlaytimeTick: 100000, lastMenuTick: 0, lastQuickRetry: 0,
    appHidden: false, titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'stop', bgmPlayOk: true, muted: false, bgmEnabled: true,
    soundBtn: { textContent: '', setAttribute() {} },
    isOptionsAudioHeld: () => false,
    gate: { isCurrent: token => token === 7 },
    renderer: { generation: 0, invalidate: Renderer.prototype.invalidate, present() {} },
    pack1FrameDelivery: createBusyFrame({ ready: () => true }),
    Date: { now: () => state.now },
    gameTouchClock: () => state.now,
    requestAnimationFrame() {}, notify() {}, reportError: error => state.errors.push(error),
    pack1InputLive: () => true, syncChrome() {}, refreshTitleMount() {}, tickTimer() {},
    requestTitlePaint() {}, requestMenuPaint() {}, focusTitleSelection() {}, handleTitleIntent() {},
    drawTitle: async () => { state.log.push('title-paint'); },
    paintRankingOverlay: async () => 'painted',
    paintTitleMenuOverlay: async () => { state.log.push('paint'); return 'painted'; },
    nativeFrameLoad: null,
  };
}

function makeAudio(c, state) {
  return c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true, loop: false,
      play() {
        state.calls.push({ op: 'play', src });
        let release;
        const promise = new Promise(resolve => { release = resolve; });
        state.plays.push({ src, promise, release });
        return promise;
      },
      pause() {},
      removeAttribute() { this.src = ''; },
      load() {} };
    state.players.push(player);
    return player;
  } });
}

/** A title menu with a real frame loop; `view` starts at main or new. */
export function titleHost(view, { menuOptions = {} } = {}) {
  const state = { now: 100000, log: [], errors: [], plays: [], calls: [], players: [] };
  const doc = menuDocument(), frameWrap = doc.createElement('div');
  const menu = createNativeTitleMenu({ createdAt: 90000, now: () => state.now,
    hasCheckpoint: false, endings: [], deferTitleDismiss: false, getProcessFrame: () => c.gameFrame,
    ...menuOptions });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main
  if (view === 'new') menu.pressKey('ok'); // main row 0 -> New-game submenu
  const c = hostContext([
    ...AUDIO, ...FRAME, 'syncTitleDestinationMusic', 'dispatchTitleKey',
    'unlockAudio', 'toggleSoundMuted', 'ensureTitleLayer', 'titleSignature', 'syncTitleLayer',
  ], {
    ...titleBindings(menu, state),
    document: doc, frameWrap, titleLayer: null, titleMountSig: null, lastTitleSuspended: false,
    mountNativeTitleMenu, eventLogicalPoint: () => null,
  });
  try { vm.runInContext('nativeTitleFrameLoadOwner = Object.freeze({ title: true });', c); } catch { /* helper */ }
  c.audioOwner = makeAudio(c, state);
  c.frameLoop.nativeTimer = { period: 50, deadline: 100050, busy: false, epoch: 0 };
  return {
    c, menu, state, doc, frameWrap,
    setNow(value) { state.now = value; },
    release(index = state.plays.length - 1) { state.plays[index].release(); },
    nextFrame(now = 100130) { state.now = now; c.frameLoop(now); },
  };
}

/** A title menu over a real nogame Help or Options secondary owner. */
export function secondaryHost(kind) {
  const state = { now: 100000, log: [], errors: [], plays: [], calls: [], players: [] };
  const menu = createNativeTitleMenu({ endings: [], deferTitleDismiss: false });
  menu.skipTitleGate(); menu.pressKey('ok');
  const doc = menuDocument(), layer = doc.createElement('div');
  const c = hostContext([...AUDIO, ...FRAME, 'syncTitleDestinationMusic', 'unlockAudio',
    'toggleSoundMuted', 'secondaryKey', 'secondaryKeyCode', 'runSecondaryEffect', 'secondaryCloseReason',
    'resolveSecondaryReturn', 'closeSecondary', 'secondaryCancel', 'secondaryOptionsCommit'], {
    ...titleBindings(menu, state),
    secondaryMount: null, secondaryMountSig: null, lastTitleSuspended: false,
    nativeTitleReturnOwnsInput: () => false,
    createHelpMenu, advanceOwner: owner => owner, restampState, helpKey, helpTouch,
    helpRenderCached, optionsKey, createOptionsMenu,
    commitOptionsTransaction: () => ({ ok: true }), isOptionsAudioHeld: () => false,
    sprites: new Map(), resolveTitleArt: async () => ({}),
    buildTitleMenuPlan: value => ({ ...value, ops: [] }),
    prepareAndPaintMenu: async () => { state.log.push('paint'); return 'painted'; },
    nogameNotebookOps: () => [], paintMenuPlan() {},
    paintSecondaryOverlay: async () => ({ status: 'painted', point: null }),
    ensureSecondaryLayer: () => layer,
    minimapController: { isOpen: () => false }, nativeMenu: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false }, quickSaveState: null, mg: null, lastSnap: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, paused: false, halt: null, gameTickMs: 55,
  });
  try { vm.runInContext('nativeTitleFrameLoadOwner = Object.freeze({ title: true });', c); } catch { /* helper */ }
  c.audioOwner = makeAudio(c, state);
  c.frameLoop.nativeTimer = { period: 50, deadline: 100050, busy: false, epoch: 0 };
  if (kind === 'help') {
    const owner = createMenuOwner('help');
    c.secondary = { kind, phase: 'nogame', owner, detail: null, renderPoint: null,
      returnTo: { type: 'title-main' },
      leaf: restampState(createHelpMenu({ phase: 'nogame', renderCached: true }), owner) };
    c.secondaryMount = mountHelpMenu(doc, layer, c.secondary.leaf, {
      nativePointerPress: true, onTouch: () => {}, onClose: () => c.secondaryCancel(),
    }, owner);
  } else {
    const owner = createMenuOwner('options');
    c.secondary = { kind, phase: 'nogame', owner, detail: null, renderPoint: null,
      returnTo: { type: 'title-main' },
      leaf: restampState(createOptionsMenu({
        options: [1, 0, 1, 0, 1], endings: [0, 0, 0], phase: 'nogame',
      }), owner) };
  }
  return {
    c, menu, state,
    setNow(value) { state.now = value; },
    release(index = state.plays.length - 1) { state.plays[index].release(); },
    nextFrame(now = 100130) { state.now = now; c.frameLoop(now); },
  };
}

/** Assert the next title frame is held until the replacement clip starts. */
export async function expectHeldUntilPrepared(h) {
  assert.equal(h.menu.state.view, 'main', 'the key route returned to the main menu');
  assert.equal(h.c.audioOwner.snapshot().pending, true, 'the replacement clip 8 is preparing');
  const owner = h.c.nativeFrameLoadOwner();
  assert.ok(h.c.nativeFrameLoadBarrier(owner, h.c.request),
    'the key-started preparation owns the next title frame');
  assert.equal(h.c.pack1FrameDelivery.busy, true,
    'S16-V01: nativeKeyHandleEvent 0x653f8 holds midas_mutex while PlayBgmSound prepares');
  h.nextFrame();
  await flush();
  assert.deepEqual(h.state.log, [],
    'no title Render/present may precede the MediaPlayer prepare/start (0x3bbd4 pc0050/0053)');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false,
    'S16-V01: timerCB 0x56874 waits behind the held guest input callback');
  assert.equal(h.c.pack1FrameDelivery.busy, true, 'the guest input lock stays held');
  h.release();
  await flush();
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  h.nextFrame(100180);
  await flush();
  assert.deepEqual(h.state.log, ['paint'], 'the next frame paints once the clip has started');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  assert.deepEqual(h.state.errors, []);
}
