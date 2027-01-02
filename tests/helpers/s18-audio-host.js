import { createBusyFrame } from '../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createRop1HostContext, settle } from './rop1-host-test-harness.js';

/**
 * Drop the frame-delivery mirrors the frame-loop lane publishes on
 * `c.runtime`/`c.ports` so `c.pack1FrameDelivery` (the API alias) is the one
 * live cell the frame loop resolves.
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
 * Minimal session snapshot the production frame loop can step without a VM.
 * The real GameSession remains replaceable via `c.session` in callers that
 * need a live room.
 * @param {any} owner
 * @param {number} pack
 * @returns {any}
 */
function frameSession(owner, pack) {
  const wait = owner === 'choice' ? 'select' : null;
  return {
    gamePack: { id: pack },
    wait,
    tick() {},
    drainEffects() { return []; },
    snapshot() { return { wait: this.wait, error: null, queue: [], mapId: 0 }; },
  };
}

/**
 * Real frameLoop + audio owner/service. Media and paint costs are explicit
 * clock inputs, not measurements of a physical device or decoded audio.
 *
 * `createPlayer` is installed as the audio port before the real
 * `installRop1AudioLane(c)` builds `c.audioOwner`, so the retained clip is
 * prepared through the same owner/lane the production frame tail services.
 * @param {{ owner?: string, period?: number, paintMs?: number, bgmMs?: number,
 *   phase?: string, pack?: number, deferred?: boolean }} [options]
 * @returns {any}
 */
export function audioFrameHost({ owner = 'minigame', period = 55, paintMs = 0,
  bgmMs = 20, phase = 'loaded', pack = 1, deferred = false } = {}) {
  const time = { wall: 1000, createMs: 0, playMs: 0, reads: [], dateReads: [] };
  const calls = [], paints = [], busyFrame = createBusyFrame();
  let finishPaint;
  const paint = () => {
    calls.push('Render'); paints.push(time.wall); time.wall += paintMs;
    if (deferred) return new Promise(resolve => { finishPaint = resolve; });
    return Promise.resolve('painted');
  };
  const session = frameSession(owner, pack);
  const createPlayer = (src) => {
    calls.push('load'); time.wall += time.createMs;
    return { src, currentTime: 0, play() {
      calls.push('play'); time.wall += time.playMs; return Promise.resolve();
    }, pause() {}, removeAttribute() { this.src = ''; }, load() {} };
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: owner === 'title' ? 'title' : 'game', session, request: 1,
    gate: { issue: () => 1, isCurrent: token => token === 1 },
    // ROP1-B66 (S18-02): pack-1 frame reservations sample the monotonic clock;
    // `reads` records those timer samples in call order. Wall and performance
    // clocks stay on the same fixture timeline.
    Date: { now() { time.dateReads.push(time.wall); return time.wall; } },
    performance: { now: () => time.wall },
    gameTouchClock: () => { time.reads.push(time.wall); return time.wall; },
    requestAnimationFrame() {},
    ports: { createPlayer, pack1FrameDelivery: busyFrame },
    appHidden: false, paused: false, halt: null, mg: owner === 'minigame' ? {} : null,
    lastTick: 945, lastMenuTick: 950, lastPlaytimeTick: 1000, lastQuickRetry: 0,
    gameTickMs: period, gameFrame: 0, playtimeMs: 0, retainedNativePlaytimePaused: false,
    pendingRoomTimerResume: null, quickSaveState: null, lastSnap: { wait: session.wait },
    nativeMenu: { isOpen: () => owner === 'menu' }, minimapController: { isOpen: () => false },
    paintOwner: { busy: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, menuTickCount: 0,
    revalidateMenuOwnership() {}, tickTimer() {}, checkMiniRoomExpiry() {},
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    processNativeTitleReturn: () => false,
    processEffects() {}, consumeNativeChoicePoint() {}, processNativeCursorInput() {},
    syncPlacedBank() {}, dialogueKeyOf: () => null, ensureTrack() {}, syncChrome() {},
    notify() {}, reportError(error) { throw error; },
    drawTitle: paint,
    titleFrame: 0, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50,
    titleMenu: null, titleMount: null, rankingOverlay: null,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    NATIVE_EFFECT_HANDLES: 11,
  });
  // The fixture owns this delivery: `h.c.pack1FrameDelivery` and
  // `h.busyFrame` must be the exact gate the production frame loop holds.
  useApiFrameDelivery(c);
  c.pack1FrameDelivery = busyFrame;
  // The real frame-loop lane steps its production game lane and paints through
  // the `renderGame` seam. Keep the historical fixture hook: callers replace
  // `c.gameStep` to wrap the single Render.
  c.gameStep = paint;
  c.renderGame = (token) => c.gameStep(token);
  const serviceNativeMapBgm = c.api.serviceNativeMapBgm;
  c.serviceNativeMapBgm = (token, roomProcess) => {
    if (roomProcess !== undefined) {
      const audioPhase = c.api.getAudioOwner?.()?.snapshot?.().nativeRoomPhase;
      // The fixture's gameStep is a paint double, so the pre-Render
      // roomProcess service must not start the retained clip; only the
      // single-argument post-paint tail services it. A released clip still
      // reserves here, which is exactly what the room-transition callers
      // assert.
      if (audioPhase !== 'released') return undefined;
    }
    return serviceNativeMapBgm(token, roomProcess);
  };
  const ownerApi = c.api.getAudioOwner?.();
  if (ownerApi) c.audioOwner = ownerApi;
  // Prepare a retained clip through the same public owner calls used by
  // ordinary map entry and MiniGame_LoadRes, without writing phase fields.
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
  c.audioOwner.startBgm('bgm:3', '/bg03.ogg', { nativeRoom: true, nativeMapLoad: true });
  c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  c.audioOwner.markNativeRoomReturn();
  if (phase !== 'released') c.audioOwner.reserveNativeBgm();
  if (phase === 'loaded') c.audioOwner.serviceNativeBgm();
  time.createMs = phase !== 'loaded' ? bgmMs : 0;
  time.playMs = phase === 'loaded' ? bgmMs : 0;
  calls.length = 0; time.reads.length = 0;
  c.frameLoop.nativeTimer = { deadline: 1000, period, busy: false, epoch: 0 };
  if (owner === 'minigame') c.frameLoop.miniFrame = () => {
    calls.push('Render'); paints.push(time.wall); time.wall += paintMs;
  };
  return { c, time, calls, paints, busyFrame,
    async frame() { c.frameLoop(-123); await settle(); },
    async complete(at) { time.wall = at; finishPaint('painted'); await settle(); },
  };
}
