// @ts-check
/**
 * Pack-1 (`검은방`) host room paint, scene-model and frame-render lane.
 *
 * Wave 4 Option A Stage 4B-2a lifts `src/app.js` slices L2436-2504,
 * L8555-8579, L9654-10174, L10183-10224, L10253-10800 and L17152-17999 into a
 * single installer lane: the paint owner, the native load barrier and its
 * preflights, the room scene builder (`buildSceneState`), the cursor/popup
 * resolvers, the drain-effects host (`processEffects`) and the serialized
 * frame renderer (`renderGame`).
 *
 * Mutable host fields keep their original app.js names under `c.state`
 * (`screen`, `session`, `quicksave`, `timers`, `menu`, `choice`, ...); the
 * former module-level const trackers live in `c.runtime` (`portraits`,
 * `placedSprites`, `paintOwner`). Cross-lane work is reached through
 * `c.api.<fn>(...)` (with `c.ports`/`c.runtime` fallbacks) and never through a
 * module-level app singleton.
 *
 * PatchPolicy is gated at this extraction boundary: `'patched'` reproduces the
 * shipped app.js behaviour exactly, while `'strict-original'` follows the APK
 * arms recorded by the `ROP1-Bxx` catalog (`nativeBehavior`) and emits no
 * `patchFired` telemetry. Approved ROP1-B* comments are preserved verbatim at
 * their extraction sites.
 */

/**
 * Decomposition: implementation lives in `./room-paint/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export { nativeUseDataForSession, cursorForSnapshot, popupForSnapshot } from './room-paint/shared.js';
export { pauseWithBoundary } from './room-paint/frame-load.js';
export { buildSceneState } from './room-paint/paint-entry.js';
export { installRop1RoomPaintLane } from './room-paint/render-lane.js';
