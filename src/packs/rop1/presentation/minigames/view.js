// @ts-check
/**
 * Native-surface DOM view/controller for one minigame session (IDs 0..6).
 * Every family renders onto a persistent 240x400 canvas in the same CSS
 * box as canvas#game, with transparent hit cells over the picture. The
 * view creates a controller that owns the monotonic active clock and the
 * single paint loop; the host must not tick the session while mounted.
 * Implementation modules live in ./view/*.js; this facade is the public
 * entrypoint that wires the controller factory and the steam alpha
 * painter into the mount composition.
 */
import { createMiniGameController } from './controller.js';
import {
  paintSteamImageAlpha,
} from '../../domain/minigames/steam.js';
import { mountMiniGameImpl } from './view/mount.js';

export { paintOuterBands } from './view/outer-bands.js';
export { miniSurfaceFbOf, miniSurfaceLastDrawListOf } from './view/fb-surface.js';
export { loadPngImage } from './view/image-loaders.js';

/**
 * Mount a minigame view. Returns { controller, destroy }.
 * deps: { session|id, assets?, onExit(result), onTimerPause(paused),
 * onEffects(effects), timerRemainingMs(), onTimerPaint(receipt)? }.
 * onTimerPaint runs synchronously only after the real decoded timer-strip
 * painter returns successfully. Its receipt keeps the actual remainingMs,
 * strip, ctx.canvas (null if absent), session and already-painted snapshot.
 * Returning true consumes the current paint/update; the host owns teardown.
 * Fallbacks, missing images/painter and failed draws never emit this receipt.
 * onTimerPause(true) = host must pause countdown. timerRemainingMs feeds
 * the per-paint timer readout (MiniGame_Render 0x55038 GameFrame_drawTimer(1)).
 * @param {any} container
 * @param {any} deps
 * @returns {any}
 */
export function mountMiniGame(container, deps = {}) {
  return mountMiniGameImpl(container, deps, createMiniGameController, paintSteamImageAlpha);
}
