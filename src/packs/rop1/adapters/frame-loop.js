// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: host frame loop, pacing engine and
 * app-visibility lifecycle.
 *
 * Extracted program slices (former `src/app.js` L15165-L17151):
 * - `nextTickAnchor`, `shouldSkipVisibleBlurForFocusLoss`,
 *   `hostKeyDeliveryAllowed`,
 * - the pack-1 gesture/frame-delivery gates (`pack1Gesture`,
 *   `pack1FrameDelivery`, `pack1InputLive`, `bindPackHostInput`) and the
 *   visible-blur key release (`releasePack1KeysOnVisibleBlur`,
 *   `shouldSkipKeyReleaseOnBlur`),
 * - `onAppHidden` / `onAppVisible` / `isAppHidden` (MainFrame_HideNotify /
 *   ShowNotify with their audio, playtime and timer ordering),
 * - `frameLoop(now)` (timerLoop admission, MIDAS timer re-arm, splash/title/
 *   game/minimap/menu cadences) and `gameStep(token)` (one Process/Render
 *   tick).
 *
 * `frameLoop` stays a callable function object carrying `.nativeTimer`,
 * `.nativeKeyCallback`, `.nativeBgmResume`, `.nativeInputHold` and
 * `.miniFrame`, exactly like the former app.js singleton. The lane registers
 * it on `c.api` AND `c.ports`/`c.runtime`, so `hostHandle(c, 'frameLoop')`
 * (`audio.js`, `minigames.js`) and `frameLoopOf(c)` (`chrome-frame.js`,
 * `menus-secondary.js`, `options-saves.js`, `choice-terminal.js`) resolve the
 * same object.
 *
 * PatchPolicy: every gated branch resolves `rop1PatchEnabled(c, 'ROP1-Bxx')`
 * and reports through `rop1FirePatch(c, 'ROP1-Bxx', site, detail, visual)`.
 * On `'patched'` the lane is behaviour-identical to app.js; under
 * `'strict-original'` (or an explicit override) the native ARM32 branch runs
 * and zero `patchFired` events are emitted.
 */

/**
 * Decomposition: implementation lives in `./frame-loop/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export { nextTickAnchor } from './frame-loop/shared.js';
export {
  hostKeyDeliveryAllowed,
  shouldSkipVisibleBlurForFocusLoss,
  shouldSkipKeyReleaseOnBlur,
  pack1InputLive,
  releasePack1KeysOnVisibleBlur,
  bindPackHostInput,
} from './frame-loop/input-gates.js';
export { onAppHidden, onAppVisible, isAppHidden } from './frame-loop/visibility.js';
export { frameLoop, gameStep, installRop1FrameLoopLane } from './frame-loop/frame-tail.js';
