// @ts-check
/* Rop2 collection-hub adapter — adapter module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { clientPointer } from '../../../../../platform/shell/surface-contract.js';
import { liveCounts } from './shared.js';
import { clearHubTouchLatch, closeCollectionHub } from './actions.js';
import { handleHubKey } from './key-handlers.js';
import { handleHubPointer } from './pointer-handlers.js';
import { paintCollectionHub } from './paint.js';
import { createCollectionHubRuntime, mountCollectionHub, tickCollectionHub, hubStatus, dismissCollectionHub } from './lifecycle.js';

/**
 * @typedef {any} Rop2CollectionHubCtx
 */

/**
 * @param {Rop2CollectionHubCtx} [ctx]
 * @returns {any}
 */
export function createRoP2CollectionHubAdapter(ctx = {}) {
  const hub = createCollectionHubRuntime(ctx);
  return Object.freeze({
    surface: 'collection-hub',
    /** @returns {boolean} */
    mount: () => mountCollectionHub(hub),
    /** @param {number} dtMs @param {any} [globalFrame] @param {any} [opts] @returns {any} */
    tick: (dtMs, globalFrame, opts) => tickCollectionHub(hub, dtMs, globalFrame, opts),
    /** @param {any} [opts] @returns {any} */
    paint: (opts) => paintCollectionHub(hub, opts),
    /** @param {number} lx @param {number} ly @returns {string | null} */
    handlePointer: (lx, ly) => handleHubPointer(hub, lx, ly),
    /** @returns {any} */
    handleClientPointer: clientPointer(ctx, /** @param {number} lx @param {number} ly */ (lx, ly) => handleHubPointer(hub, lx, ly)),
    /** @param {string} key @param {any} [opts] @returns {string | null} */
    handleKey: (key, opts) => handleHubKey(hub, key, opts),
    hfPen: hub.hfPen,
    /** @returns {void} */
    clearTouchLatch: () => clearHubTouchLatch(hub),
    /** @returns {boolean} */
    dismiss: () => dismissCollectionHub(hub),
    /** @returns {boolean} */
    unmount: () => closeCollectionHub(hub),
    /** @returns {any} */
    status: () => hubStatus(hub),
    /** @returns {any} */
    liveCounts: () => liveCounts(hub.ctx.session),
  });
}
