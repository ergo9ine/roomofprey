// @ts-check
/** Mount composition and the public handle factory for the minigame view. */
import {
  isPrimaryPointerEvent,
  inputLive,
  holdPointerId,
} from './shared.js';
import { noteFrameDown } from './pointer-events.js';
import { disposeMiniFbSurface } from './fb-surface.js';
import {
  createViewRuntime,
  buildViewDom,
  createViewController,
} from './runtime.js';
import { createFramePointAdapter } from './frame-adapter.js';
import { createSteamView } from './steam-view.js';
import { createSlateView } from './slate-view.js';
import { createLockView } from './lock-view.js';
import { wireViewEvents } from './keyboard-events.js';
import {
  loadOuterArt,
  loadArrowArt,
  loadSharedArt,
  bootstrapNativeArt,
} from './art-bootstrap.js';
import { update } from './labels-sync.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function createViewHandle(rt) {
  const session = rt.session;
  return {
    controller: rt.ctl,
    // Loader8 and its first MiniGame_Render are one host callback
    // (LoadFrame_Process 0x4d7ec, timerCB 0x56898..0x568d0).
    firstPaint: rt.firstPaint,
    get session() {
      return session;
    },
    currentCanvas() {
      return session.id === 0 ? rt.wall?.canvas ?? null : rt.frame;
    },
    // MiniGame_checkTouchPoint 0x53064..0x53088 accepts clamped letterbox
    // points too. Keep the same gesture gate and per-frame raw-point queues.
    pointerDown(/** @type {any} */ point, /** @type {any} */ event) {
      if (!isPrimaryPointerEvent(event) || !rt.pack1NativeTouchCoordinates || !inputLive(rt) || !noteFrameDown(rt, event, point)) return false;
      event?.preventDefault?.();
      // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
      if (rt.ctl.nativeDryerInput) return rt.ctl.queueNativeDryerPoint(point, holdPointerId(rt, event));
      if (session.id === 0) return rt.ctl.queueNativeWallPoint(point);
      if (session.id === 2) return rt.ctl.queueNativePuzzlePoint(point);
      if (session.id === 3) return rt.ctl.queueNativeSlatePoint(point);
      return rt.ctl.queueNativeLockPoint(point, holdPointerId(rt, event));
    },
    destroy() {
      // Late art promises check this generation + abort signal and must
      // produce zero writes after destroy.
      if (rt.wall) rt.wall.gen += 1;
      if (rt.steam) rt.steam.gen += 1;
      disposeMiniFbSurface(rt.frame);
      disposeMiniFbSurface(rt.wall?.canvas);
      rt.wall = null;
      rt.steam = null;
      rt.abort.abort();
      rt.completeFirstPaint?.('stale');
      rt.ctl.destroy();
      rt.container.innerHTML = '';
    },
  };
}

/**
 * Mount a minigame view. Returns { controller, destroy }.
 * deps: { session|id, assets?, onExit(result), onTimerPause(paused),
 * onEffects(effects), timerRemainingMs(), onTimerPaint(receipt)? }.
 * onTimerPaint runs synchronously only after the real decoded timer-strip
 * painter returns successfully. Its receipt keeps the actual remainingMs,
 * strip, ctx.canvas (null if absent), session and already-painted snapshot.
 * Returning true consumes the current paint/update; the host owns teardown.
 * Fallbacks, missing images/painter and failed draws never emit this receipt.
 * onTimerPause(true) = host
 * must pause countdown. timerRemainingMs feeds the per-paint timer
 * readout (MiniGame_Render 0x55038 GameFrame_drawTimer(1)).
 */
/**
 * @param {any} container
 * @param {any} deps
 * @param {any} controllerFactory
 * @param {any} steamPainter
 * @returns {any}
 */
export function mountMiniGameImpl(container, deps, controllerFactory, steamPainter) {
  const rt = createViewRuntime(container, deps);
  rt._createController = controllerFactory;
  rt._paintSteamImageAlpha = steamPainter;
  buildViewDom(rt);
  rt.ctl = createViewController(rt);
  // The host opts into these native input modes only for Pack 1. Keep the
  // legacy coordinate path used by packs 2..6 unchanged.
  rt.pack1NativeTouchCoordinates = rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput;
  const pointAdapter = createFramePointAdapter(rt.frame, rt.pack1NativeTouchCoordinates);
  rt.pointFromFrameEvent = pointAdapter.pointFromFrameEvent;
  rt.nativeLogicalCoordinate = pointAdapter.nativeLogicalCoordinate;
  rt.steamView = createSteamView(rt);
  rt.slateView = createSlateView(rt);
  rt.lockView = createLockView(rt);
  wireViewEvents(rt);
  loadOuterArt(rt);
  // Every family uses the original popup arrow, including ID0.
  loadArrowArt(rt);
  // IDs 1..6 shared art (slate dimmed-bg fallback).
  if (rt.session.id >= 1) {
    loadSharedArt(rt);
  }
  bootstrapNativeArt(rt);
  update(rt, rt.session.snapshot());
  return createViewHandle(rt);
}
