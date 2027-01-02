// @ts-check
import { rop2FrameOwnerOnce } from './admitted.js';
import { rop2OnAppHide } from './hide.js';
import { runRop2PreKeyFirstDrawRescan } from './idle.js';
import { installRop2LifecycleListeners } from './lifecycle.js';
import { rop2PaintFrame, paintRop2Overlays, ensureRop2TimerArt, paintRop2RoomTimerHud, paintRop2WorldSavePopupHud } from './paint.js';
import { rop2Pump } from './pump.js';
import { rop2RepaintAfterTap, rop2RepaintScheduled } from './repaint.js';
import { paintRop2SceneRetryPopup } from './scene-retry.js';
import { rop2InputLive, rop2ResumeInputFrameDone, rop2ApplyNetworkCadence } from './shared.js';
import { rop2OnAppShow, rop2VisibilityRoute } from './show-lifecycle.js';
import { rop2FoldSelectTimerWall } from './show.js';
import { runRop2GameSlice } from './slice.js';
import { syncRop2SurfaceTransitions } from './surfaces.js';

/**
 * Install the frame-loop lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2FrameLoopHost(c) {
  const api = {
    rop2InputLive: () => rop2InputLive(c),
    rop2ResumeInputFrameDone: () => rop2ResumeInputFrameDone(c),
    rop2RepaintAfterTap: () => rop2RepaintAfterTap(c),
    rop2RepaintScheduled: () => rop2RepaintScheduled(c),
    rop2ApplyNetworkCadence: /** @param {any} on */ (on) => rop2ApplyNetworkCadence(on),
    rop2GameSlice: /** @param {any} frameElapsedMs */ (frameElapsedMs) => runRop2GameSlice(c, frameElapsedMs),
    syncRop2SurfaceTransitions: () => syncRop2SurfaceTransitions(c),
    rop2PaintFrame: /** @param {any} opts */ (opts) => rop2PaintFrame(c, opts),
    paintRop2Overlays: () => paintRop2Overlays(c),
    paintRop2SceneRetryPopup: /** @param {any} opts */ (opts) => paintRop2SceneRetryPopup(c, opts),
    ensureRop2TimerArt: () => ensureRop2TimerArt(c),
    paintRop2RoomTimerHud: /** @param {any} gameFrameOwnerOverride */ (gameFrameOwnerOverride) => paintRop2RoomTimerHud(c, gameFrameOwnerOverride),
    paintRop2WorldSavePopupHud: () => paintRop2WorldSavePopupHud(c),
    rop2FoldSelectTimerWall: /** @param {any} via */ (via) => rop2FoldSelectTimerWall(c, via),
    rop2FrameOwnerOnce: /** @param {any} nowMs */ (nowMs) => rop2FrameOwnerOnce(c, nowMs),
    rop2Pump: () => rop2Pump(c),
    rop2OnAppHide: () => rop2OnAppHide(c),
    rop2OnAppShow: () => rop2OnAppShow(c),
    rop2VisibilityRoute: () => rop2VisibilityRoute(c),
    installRop2LifecycleListeners: () => installRop2LifecycleListeners(c),
    rop2RunPreKeyFirstDrawRescan: /** @param {any} animSnap @param {any} eventFrameDrained */ (animSnap, eventFrameDrained) => runRop2PreKeyFirstDrawRescan(c, animSnap, eventFrameDrained),
  };
  Object.assign(c, api);
  return api;
}
