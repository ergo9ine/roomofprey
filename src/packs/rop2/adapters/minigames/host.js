// @ts-check
/**
 * Pack-2 host minigame lane — Minigames host installation on the shared context.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ensureRop2MiniArt, mountRop2Minigame } from './mini-art.js';
import { paintRop2MiniFrame } from './mini-paint.js';
import { publishRop2MiniState } from './mini-state.js';
import { rop2MiniStep, resolveRop2Minigame, abortRop2Minigame } from './mini-step.js';

/**
 * Install the minigame lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2MinigamesHost(c) {
  const api = {
    mountRop2Minigame: () => mountRop2Minigame(c),
    publishRop2MiniState: () => publishRop2MiniState(c),
    ensureRop2MiniArt: /** @param {any} slot @param {any} pending */ (slot, pending) => ensureRop2MiniArt(c, slot, pending),
    rop2MiniStep: /** @param {any} input */ (input) => rop2MiniStep(c, input),
    resolveRop2Minigame: /** @param {any} s */ (s) => resolveRop2Minigame(c, s),
    abortRop2Minigame: /** @param {any} via @param {any} options */ (via, options) => abortRop2Minigame(c, via, options),
    paintRop2MiniFrame: () => paintRop2MiniFrame(c),
  };
  Object.assign(c, api);
  return api;
}
