// @ts-check
/**
 * Minigame view mounting, publishing, presentation, and the mount entry point.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { GameHaltError } from '../../application/vm.js';
import { MiniGameSession } from '../../presentation/minigames/index.js';
import { mountMiniGame } from '../../presentation/minigames/view.js';
import { rop1PolicyOf } from '../state.js';
import { ROP1_MINI_ID_MIN, ROP1_MINI_ID_MAX, rop1AdvanceMinigameFrame, rop1HostHandle, slateLimits } from './shared.js';
import { minigameAssets, minigameResourcesReady, rop1CreateTimerPaintOwner, rop1FinishMinigameAudio, rop1PrepareMinigameAudio } from './assets-audio.js';
import { rop1MinigameEffects, rop1MinigameTimerPause } from './timer-paint.js';
import { handleMiniTimerPaint, onMiniExit } from './exit.js';
import { destroyMinigame } from './teardown.js';
import { commitMinigamePresentation, rop1NoteMinigameEntryLatch } from './latch-present.js';

/**
 * Mount the real minigame view on a typed pending request.
 *
 * The finalized pack owns clock/paint/input through its controller; the
 * host only supplies container, session, assets, and callbacks, and must
 * NOT tick the session while mounted. `onTimerPause(true)` pauses the
 * host-owned room countdown, `false` resumes it. Room-timer expiry is
 * consumed after the actual timer-strip paint, not before painting;
 * menu/pause visibility uses `setActive`.
 * @param {any} c
 * @param {number} id
 * @param {any} miniSession
 * @param {any} owner
 * @param {() => any} resourcesReady
 * @returns {any}
 */
function rop1MountMiniView(c, id, miniSession, owner, resourcesReady) {
  const session = c.state.session.session;
  const pack1 = session.gamePack.id === 1;
  const frameDelivery = rop1HostHandle(c, 'pack1FrameDelivery');
  const gesture = rop1HostHandle(c, 'pack1Gesture');
  const frameLoop = rop1HostHandle(c, 'frameLoop');
  return mountMiniGame(c.state.dom.panelMinigame, {
    session: miniSession,
    // Full PatchPolicy gating (ROP1-B70/B83 wall clock included): the host
    // policy reaches the view/controller and, through it, the session.
    patchPolicy: rop1PolicyOf(c),
    assets: minigameAssets(c),
    nativeRandom: session.nativeRandom,
    nativeKeyRender: pack1 && [0, 2, 3, 4, 5, 6].includes(id),
    nativeDryerInput: pack1 && id === 1,
    gesture: pack1 && gesture ? gesture : undefined,
    frame: pack1 && frameDelivery ? frameDelivery : undefined,
    hostInputLive: pack1 && frameDelivery && typeof c.api?.pack1InputLive === 'function'
      ? () => c.api.pack1InputLive() : undefined,
    onResourcesReady: pack1 ? resourcesReady : undefined,
    nativeRgb565Presentation: pack1,
    // MiniGame_SetElementFunc 0x53b9c changes callbacks, never MyTimer.
    // Queue its Render on the SAME pump, including an outstanding loader paint.
    scheduler: pack1 && frameLoop ? {
      /** @param {any} callback */
      requestFrame(callback) { frameLoop.miniFrame = callback; return callback; },
      /** @param {any} callback */
      cancelFrame(callback) { if (frameLoop.miniFrame === callback) frameLoop.miniFrame = null; },
    } : undefined,
    // MainFrame_Process 0x4e408..424 advances before Render and wraps
    // only when the previous counter is >1000 (1000 -> 1001 -> 0).
    // The room frameLoop returns while this controller owns painting.
    // Approved ROP1-B234 (S18-V03): advance with the counter.
    onFrame: () => rop1AdvanceMinigameFrame(c),
    /** @param {any} result @param {any} receipt */
    onExit: (result, receipt) => onMiniExit(c, result, null, { owner, receipt }),
    // [audit-J2] minigame-spurious-zero-countdown (audit id minigame-*-zero-countdown): native GameFrame_drawTimer
    // (0x3d27c-0x3d294) exits if limit == 0 or strip image null; return null
    // when no timer is active so the minigame paints no countdown.
    timerRemainingMs: () => rop1MiniTimerRemaining(c, owner),
    timerExpiryRemainingMs: rop1MiniExpiryRemaining(c, pack1),
    /** @param {any} receipt */
    onTimerPaint: (receipt) => handleMiniTimerPaint(c, owner, receipt),
    // paused=true means the host must pause the room countdown.
    /** @param {any} paused */
    onTimerPause: (paused) => rop1MinigameTimerPause(c, owner, paused),
    /** @param {any} effects */
    onEffects: (effects) => rop1MinigameEffects(c, effects, owner.token),
  });
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {any}
 */
function rop1MiniTimerRemaining(c, owner) {
  // A paused, armed zero is still drawable/expired; a decoded image
  // left in the shared asset cache does not arm a stopped timer.
  owner.timer = c.state.timers.timerRun;
  return c.state.timers.timerRun.minutes > 0 ? c.api?.timerRemainingMs?.(true) : null;
}

/**
 * @param {any} c
 * @param {boolean} pack1
 * @returns {any}
 */
function rop1MiniExpiryRemaining(c, pack1) {
  if (!pack1) return undefined;
  return () => {
    const timer = c.state.timers.timerRun;
    return timer.minutes > 0 ? c.api?.timerRemainingMs?.(true) : null;
  };
}

/**
 * @param {any} c
 * @param {number} id
 * @param {any} miniSession
 * @param {any} mounted
 * @param {any} owner
 * @returns {void}
 */
function rop1PublishMinigameMount(c, id, miniSession, mounted, owner) {
  c.state.minigame.mg = {
    view: mounted,
    controller: mounted.controller ?? null,
    session: mounted.session ?? miniSession,
    id,
    miniPaused: true,
    timerPaintOwner: owner,
  };
  owner.mounted = true;
  rop1NoteMinigameEntryLatch(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} mounted
 * @param {any} owner
 * @returns {any}
 */
function rop1PresentMinigame(c, token, mounted, owner) {
  const session = c.state.session.session;
  const commitPresentation = () => commitMinigamePresentation(c, token, mounted, owner);
  if (session.gamePack.id === 1 && mounted.firstPaint) {
    // EventMgr_tickEvent 0x395d8..0x395f0 and LoadFrame_Process 0x4d7ec..0x4d69c:
    // keep the retiring room canvas visible during synchronous resource work;
    // publish nothing until the first completely composed MiniGame frame.
    mounted.firstPaint.then(commitPresentation, () => {});
    return mounted.firstPaint;
  }
  commitPresentation();
  if (session.gamePack.id === 1) return mounted.firstPaint;
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {any}
 */
export function mountMinigame(c, id) {
  const token = c.state.session.request;
  if (!Number.isInteger(id) || id < ROP1_MINI_ID_MIN || id > ROP1_MINI_ID_MAX) {
    c.api?.pauseWithBoundary?.(new GameHaltError({ message: `미니게임 ${String(id)}번은 지원 범위 0..6이 아닙니다.` }), token);
    return undefined;
  }
  destroyMinigame(c);
  c.api?.closeNativeMenuSilent?.();
  c.api?.pauseTimer?.(); // instructions start paused; interaction resumes it
  let miniSession;
  try {
    miniSession = new MiniGameSession((/** @type {any} */ ({ id, slateLimits: slateLimits(c), patchPolicy: rop1PolicyOf(c) })));
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return undefined;
  }
  const owner = rop1CreateTimerPaintOwner(c, id, miniSession, token);
  const resourcesReady = () => minigameResourcesReady(c, owner);
  rop1PrepareMinigameAudio(c, id);
  let mounted;
  try {
    mounted = rop1MountMiniView(c, id, miniSession, owner, resourcesReady);
    rop1PublishMinigameMount(c, id, miniSession, mounted, owner);
    rop1FinishMinigameAudio(c, id, owner, mounted, resourcesReady);
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return undefined;
  }
  return rop1PresentMinigame(c, token, mounted, owner);
}
