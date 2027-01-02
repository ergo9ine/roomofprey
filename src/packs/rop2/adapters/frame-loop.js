// @ts-check
/**
 * Pack-2 host frame loop.
 *
 * The one rAF pump (`rop2Pump`), the admitted native timerCB
 * (`rop2FrameOwnerOnce` -> `rop2GameSlice`), the scheduled paint owners
 * (`rop2PaintFrame` / `paintRop2Overlays` / the chapter timer HUD) and the
 * hide/show lifecycle pair. Extracted from `src/packs/rop2/index.js` lines
 * 3431-5664; every ARM `@ 0x...` provenance comment, `canvas.dataset.rop2*`
 * key and `roomofprey2.*` storage touchpoint is preserved. All shared mutable
 * state lives on `c.state.<group>.<field>` (see `./state.js`) and every
 * cross-lane method is called dynamically through `c.<fn>(...)`.
 */


export { rop2InputLive, rop2ResumeInputFrameDone, rop2ApplyNetworkCadence } from './frame-loop/shared.js';
export { rop2RepaintAfterTap, rop2RepaintScheduled } from './frame-loop/repaint.js';
export { rop2PaintFrame, paintRop2Overlays, ensureRop2TimerArt, paintRop2RoomTimerHud, paintRop2WorldSavePopupHud } from './frame-loop/paint.js';
export { paintRop2SceneRetryPopup } from './frame-loop/scene-retry.js';
export { rop2FoldSelectTimerWall, accrueRop2HiddenMiniClockAtShow, accrueRop2HiddenEventClockAtShow, accrueHiddenEventClockAtShow } from './frame-loop/show.js';
export { rop2FrameOwnerOnce } from './frame-loop/admitted.js';
export { rop2Pump } from './frame-loop/pump.js';
export { rop2OnAppHide } from './frame-loop/hide.js';
export { rop2OnAppShow, rop2VisibilityRoute } from './frame-loop/show-lifecycle.js';
export { installRop2LifecycleListeners } from './frame-loop/lifecycle.js';
export { createRop2FrameLoopHost } from './frame-loop/host.js';
