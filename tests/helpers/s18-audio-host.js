import { hostContext, settle } from './s07-host.js';
import { createBusyFrame } from '../../src/ui/busy-frame.js';

// Real frameLoop + audio owner/service. Media and paint costs are explicit
// clock inputs, not measurements of a physical device or decoded audio.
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
  const session = { gamePack: { id: pack }, wait: owner === 'choice' ? 'select' : null,
    snapshot() { return { wait: this.wait }; } };
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'serviceNativeMapBgm',
    'createAudioOwner', 'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf'], {
    GAME_PACK: { id: pack }, screen: owner === 'title' ? 'title' : 'game', session, request: 1,
    gate: { isCurrent: token => token === 1 }, Date: { now() { time.dateReads.push(time.wall); return time.wall; } },
    // ROP1-B66 (S18-02): pack-1 frame reservations sample the monotonic clock;
    // `reads` records those timer samples in call order.
    gameTouchClock: () => { time.reads.push(time.wall); return time.wall; }, requestAnimationFrame() {},
    appHidden: false, paused: false, halt: null, mg: owner === 'minigame' ? {} : null,
    lastTick: 945, lastMenuTick: 950, lastPlaytimeTick: 1000, lastQuickRetry: 0,
    gameTickMs: period, gameFrame: 0, playtimeMs: 0, retainedNativePlaytimePaused: false,
    pendingRoomTimerResume: null, quickSaveState: null, lastSnap: { wait: session.wait },
    nativeMenu: { isOpen: () => owner === 'menu' }, minimapController: { isOpen: () => false },
    paintOwner: { busy: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, pack1FrameDelivery: busyFrame, menuTickCount: 0,
    revalidateMenuOwnership() {}, tickTimer() {}, checkMiniRoomExpiry() {},
    gameStep: paint, renderGame: paint, reportError(error) { throw error; },
    titleFrame: 0, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50,
    titleMenu: null, titleMount: null, rankingOverlay: null,
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    processNativeTitleReturn: () => false, drawTitle: paint,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    NATIVE_EFFECT_HANDLES: 11,
  });
  c.audioOwner = c.createAudioOwner({ createPlayer(src) {
    calls.push('load'); time.wall += time.createMs;
    return { src, currentTime: 0, play() {
      calls.push('play'); time.wall += time.playMs; return Promise.resolve();
    }, pause() {}, removeAttribute() { this.src = ''; }, load() {} };
  } });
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
