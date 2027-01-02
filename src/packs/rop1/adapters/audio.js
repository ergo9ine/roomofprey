// @ts-check
/**
 * Pack-1 (`검은방`) host audio lane.
 *
 * Wave 4 Option A Stage 4B-1 extraction of the bounded audio owner and the
 * host audio decisions that used to live in `src/app.js` (L870-2069,
 * L8579-8994, L10225-10252, L18957-19128):
 * - `createAudioOwner`: one current BGM, coalesced same-track pending
 *   requests, intent-identity settlement, independent SFX ownership
 *   (legacy keyed handles, or Pack-1 preloaded samples plus eight streams),
 *   released stopped/replaced/ended/failed players, real media-element
 *   error handlers, exactly one failure settlement per attempt, freshness-
 *   guarded failure notices, gesture retry after a genuine autoplay block,
 *   and the native synchronous-clip preparation seam.
 * - Host seams: `ensureTrack`, `serviceNativeMapBgm`, `playEffectSound`,
 *   `preloadNativeEffectSounds`, `preloadNativeTitleBgm`,
 *   `desiredTrackKey`, `syncTitleDestinationMusic`, `nativeMapBgmKey`,
 *   `unlockAudio`, `installFirstGestureHooks`, `queueNativeBgmPrepare`,
 *   `releaseNativeInputHold`.
 *
 * Every audio `ROP1-B*` patch assigned to this lane is gated through the
 * Pack-1 `PatchPolicy` at extraction time:
 * - B23 (double volume scaling), B51 (SFX option gate), B58/B75/B245
 *   (same-index room continuity), B59 (selected track while BGM is off),
 *   B60 (volume on every stream), B94/B109 (live BG08 on title dismissal),
 *   B95 (hide hold/resume), B96 (live clip across Options),
 *   B110 (inherited room clip on minigame entry), B146 (Options keep),
 *   B159 (release every replaced clip), B246 (minigame live clip).
 * `'patched'` (default) reproduces `src/app.js` exactly; under
 * `'strict-original'` the native ARM32 behavior runs instead and zero
 * `patchFired` events are emitted.
 *
 * Standalone factories (`createAudioOwner`, `createAudioGuard`,
 * `trackKeyFor`, `titleTrackKeyForView`, `isAutoplayBlockError`,
 * `releaseAudioElement`, `mediaErrorOf`) never require a mounted host; the
 * optional `policy`/`c` seam resolves `getActivePatchPolicy()` when omitted.
 */

/**
 * Decomposition: implementation lives in `./audio/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export {
  isAutoplayBlockError,
  releaseAudioElement,
  mediaErrorOf,
  createAudioGuard,
  trackKeyFor,
  titleTrackKeyForView,
} from './audio/shared.js';
export { createAudioOwner } from './audio/host-tracks.js';
export { installRop1AudioLane } from './audio/lane.js';
