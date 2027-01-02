// @ts-check
/**
 * Pack-2 host minigame lane (facade).
 *
 * Split from the original module; behaviour preserved verbatim.
 * Implementation lives under `./minigames/`; this facade re-exports
 * the original public names unchanged.
 */

export { mountRop2Minigame } from './minigames/mini-art.js';
export { rop2MiniStep, resolveRop2Minigame, abortRop2Minigame } from './minigames/mini-step.js';
export { paintRop2MiniFrame } from './minigames/mini-paint.js';
export { createRop2MinigamesHost } from './minigames/host.js';
