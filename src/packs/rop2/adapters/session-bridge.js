// @ts-check
/**
 * Pack-2 host session bridge.
 *
 * Builds the single host-side session seam (`rop2Session`), the adapter
 * host-context bag (`hostCtx`), the adapter set (`rop2Host`) and the pre-game
 * collection-hub singleton, then publishes the bridge API on the shared host
 * context `c`. Extracted from `src/packs/rop2/index.js` lines 416-811/905 and
 * preserves every ARM `@ 0x...` provenance comment and dataset key.
 */


export { rop2InstalledElementOwner, rop2HubKwImage, openRop2CollectionHub, publishRop2WaitState } from './session-bridge/shared.js';
export { createRop2SessionSeam } from './session-bridge/seams.js';
export { createRop2SessionBridgeHost } from './session-bridge/bridge.js';
