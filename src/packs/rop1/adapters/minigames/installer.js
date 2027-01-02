// @ts-check
/**
 * Minigame lane installer.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { registerRop1LaneApi } from '../state.js';
import { slateLimits } from './shared.js';
import { minigameAssets, minigameTimerStrip } from './assets-audio.js';
import { miniTimerPaintIsCurrent } from './timer-paint.js';
import { retainMiniTimerSurface } from './surface.js';
import { consumeMiniTimerPaint, handleMiniTimerPaint, checkMiniRoomExpiry, miniExitDeliveryIsCurrent, retainMiniExitSurface, onMiniExit } from './exit.js';
import { destroyMinigame } from './teardown.js';
import { afterCoreResume, confirmGameOver, consumeEntryEffects, enterGameChrome, menuFromGame } from './after-core.js';
import { rop1ReplayRoomLatchIfNative } from './latch-present.js';
import { mountMinigame } from './mount.js';

/**
 * Install the minigame lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function installRop1MinigamesLane(c) {
  registerRop1LaneApi(c, {
    enterGameChrome: () => enterGameChrome(c),
    /** @param {any} id */
    mountMinigame: (id) => mountMinigame(c, id),
    destroyMinigame: () => destroyMinigame(c),
    minigameTimerStrip: () => minigameTimerStrip(c),
    minigameAssets: () => minigameAssets(c),
    slateLimits: () => slateLimits(c),
    /** @param {any} owner @param {any} receipt */
    miniTimerPaintIsCurrent: (owner, receipt) => miniTimerPaintIsCurrent(c, owner, receipt),
    /** @param {any} owner @param {any} receipt */
    retainMiniTimerSurface: (owner, receipt) => retainMiniTimerSurface(c, owner, receipt),
    /** @param {any} owner */
    consumeMiniTimerPaint: (owner) => consumeMiniTimerPaint(c, owner),
    /** @param {any} owner @param {any} receipt */
    handleMiniTimerPaint: (owner, receipt) => handleMiniTimerPaint(c, owner, receipt),
    checkMiniRoomExpiry: () => checkMiniRoomExpiry(c),
    /** @param {any} owner */
    miniExitDeliveryIsCurrent: (owner) => miniExitDeliveryIsCurrent(c, owner),
    /** @param {any} delivery */
    retainMiniExitSurface: (delivery) => retainMiniExitSurface(c, delivery),
    /** @param {any} result @param {any} timerPaintOwner @param {any} delivery */
    onMiniExit: (result, timerPaintOwner, delivery) => onMiniExit(c, result, timerPaintOwner, delivery),
    confirmGameOver: () => confirmGameOver(c),
    menuFromGame: () => menuFromGame(c),
    /** @param {any} token */
    consumeEntryEffects: (token) => consumeEntryEffects(c, token),
    afterCoreResume: () => afterCoreResume(c),
    /** @param {any} controller */
    replayMinigameEntryLatch: (controller) => rop1ReplayRoomLatchIfNative(c, controller),
  });
  return c.api;
}
