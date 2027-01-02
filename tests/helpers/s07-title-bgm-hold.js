// Shared fixtures for the pack-1 title keyboard-return BGM hold tests.
//
// The fixtures run the real modular Pack-1 host stack (audio owner, frame
// loop, title/secondary lanes) over the real secondary menu and title-menu
// controllers. The browser player is only the transport boundary: its play()
// promise stands for MediaPlayer.prepare()+start() returning, so a test can
// observe whether the next title Render waits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRop1HostContext, settle } from './rop1-host-test-harness.js';
import { menuDocument } from './s07-dom.js';
import { createNativeTitleMenu } from '../../src/packs/rop1/presentation/ui/native-title-menu.js';
import {
  createHelpMenu, createMenuOwner, createOptionsMenu, restampState, mountHelpMenu,
} from '../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { Renderer } from './legacy-canvas2d-renderer.js';
import { createBusyFrame } from '../../src/packs/rop1/presentation/ui/busy-frame.js';
import { loadManifest, bgmAudio } from '../../src/resources/assets.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

export const flush = () => settle(24);

/**
 * Drop the frame-delivery mirrors the frame-loop lane publishes on
 * `c.runtime`/`c.ports` so `c.pack1FrameDelivery` (the API alias) stays the
 * single live gate the frame loop holds.
 * @param {any} c
 * @returns {void}
 */
function useApiFrameDelivery(c) {
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) {
      delete holder.pack1FrameDelivery;
    }
  }
}

/**
 * Transport-only player spy: play() stays pending until the test releases it.
 * @param {any} state
 * @returns {(src: string) => any}
 */
function createPlayerSpy(state) {
  return (src) => {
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
  };
}

/**
 * Preserve the former host singleton's `queueNativeBgmPrepare` early return: a host-only media
 * request (unlock / mute toggle) outside a guest callback or an open timer
 * frame must not register a title frame-load barrier. Key/touch callbacks and
 * in-frame loads still join the barrier.
 * @param {any} c
 * @returns {void}
 */
function pinHostOnlyMediaBarrier(c) {
  const queueNativeFrameLoad = c.api.queueNativeFrameLoad;
  if (typeof queueNativeFrameLoad !== 'function') return;
  c.queueNativeFrameLoad = (owner, token, task, options) => {
    const loop = c.frameLoop;
    const delivery = c.pack1FrameDelivery;
    const guest = loop?.nativeTimer?.busy === true || Boolean(loop?.nativeInputHold)
      || loop?.nativeKeyCallback === true || delivery?.delivering === 'key'
      || delivery?.delivering === 'touch';
    if (options?.media === true && !guest) return task;
    return queueNativeFrameLoad(owner, token, task, options);
  };
}

/**
 * Host option bag shared by the title/secondary fixtures.
 * @param {any} menu
 * @param {any} state
 * @param {any} busyFrame
 * @param {any} frameWrap
 * @returns {any}
 */
function titleBindings(menu, state, busyFrame, frameWrap) {
  return {
    GAME_PACK: { id: 1, audio: null }, session: null,
    screen: 'title', request: 7, titleMenu: menu,
    secondary: null, rankingOverlay: null, exitOverlay: null, titleMount: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 99950, lastPlaytimeTick: 100000, lastMenuTick: 0, lastQuickRetry: 0,
    appHidden: false, titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'stop', bgmPlayOk: true, muted: false, bgmEnabled: true,
    isOptionsAudioHeld: () => false,
    gate: { issue: () => 7, isCurrent: token => token === 7 },
    renderer: { generation: 0, invalidate: Renderer.prototype.invalidate, present() {} },
    Date: { now: () => state.now },
    performance: { now: () => state.now },
    gameTouchClock: () => state.now,
    requestAnimationFrame() {}, notify() {}, reportError: error => state.errors.push(error),
    pack1InputLive: () => true, syncChrome() {}, refreshTitleMount() {}, tickTimer() {},
    requestTitlePaint() {}, requestMenuPaint() {}, focusTitleSelection() {}, handleTitleIntent() {},
    drawTitle: async () => { state.log.push('title-paint'); },
    paintRankingOverlay: async () => 'painted',
    paintTitleMenuOverlay: async () => { state.log.push('paint'); return 'painted'; },
    nativeFrameLoad: null,
    dom: { frameWrap, soundBtn: { textContent: '', setAttribute() {} } },
    ports: { createPlayer: createPlayerSpy(state), pack1FrameDelivery: busyFrame },
  };
}

/** A title menu with a real frame loop; `view` starts at main or new. */
export function titleHost(view, { menuOptions = {} } = {}) {
  const state = { now: 100000, log: [], errors: [], plays: [], calls: [], players: [] };
  const doc = menuDocument(), frameWrap = doc.createElement('div');
  globalThis.document = doc;
  const menu = createNativeTitleMenu({ createdAt: 90000, now: () => state.now,
    hasCheckpoint: false, endings: [], deferTitleDismiss: false, getProcessFrame: () => c.gameFrame,
    ...menuOptions });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main
  if (view === 'new') menu.pressKey('ok'); // main row 0 -> New-game submenu
  const busyFrame = createBusyFrame({ ready: () => true });
  const c = createRop1HostContext({
    ...titleBindings(menu, state, busyFrame, frameWrap),
    doc,
  });
  useApiFrameDelivery(c);
  c.pack1FrameDelivery = busyFrame;
  c.state.assets.manifest = manifest;
  pinHostOnlyMediaBarrier(c);
  const audioOwner = c.api.getAudioOwner?.();
  if (audioOwner) c.audioOwner = audioOwner;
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
  const doc = menuDocument(), frameWrap = doc.createElement('div');
  globalThis.document = doc;
  const layer = doc.createElement('div');
  const busyFrame = createBusyFrame({ ready: () => true });
  const c = createRop1HostContext({
    ...titleBindings(menu, state, busyFrame, frameWrap),
    doc,
    secondaryMount: null, secondaryMountSig: null, lastTitleSuspended: false,
    nativeTitleReturnOwnsInput: () => false,
    minimapController: { isOpen: () => false }, nativeMenu: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false }, quickSaveState: null, mg: null, lastSnap: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, paused: false, halt: null, gameTickMs: 55,
  });
  useApiFrameDelivery(c);
  c.pack1FrameDelivery = busyFrame;
  c.state.assets.manifest = manifest;
  pinHostOnlyMediaBarrier(c);
  const audioOwner = c.api.getAudioOwner?.();
  if (audioOwner) c.audioOwner = audioOwner;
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
