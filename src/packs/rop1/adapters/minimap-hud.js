// @ts-check
/**
 * Pack-1 (`용사의 방`) host minimap modal, HUD controls, and room cursor actions.
 *
 * Extracted program slices (former `src/app.js`):
 * - L8190-L8349   live minimap controller wiring and `paintNativeMinimap`
 * - L19490-L19539 HUD buttons (`startBtn`/`titleBtn`/`newcycleBtn`/`nextBtn`/
 *                 `pauseBtn`/`bagBtn`)
 * - L21138-L21563 `createMinimapController`, retained-use/escape helpers, HUD
 *                 dispatcher, numeric reset/cycle and room cursor movement
 * - L22691-L22740 toolbar buttons (`charsBtn`/`keywordsBtn`/`quicksaveBtn`/
 *                 `minimapBtn`/`soundBtn`/`fullBtn`)
 *
 * Contract:
 * - `installRop1MinimapHudLane(c)` owns the minimap singleton and registers
 *   every seam on `c.api`; the controller object is also placed on
 *   `c.ports.minimapController`.
 * - Cross-lane owners (`nativeMenu`, `paintOwner`, `buildSceneState`,
 *   `keyActionFor`, `toggleMinimap`, ...) are resolved through `c.api`,
 *   `c.ports`, or `c.runtime` with optional chaining, so a partially
 *   installed lane set stays inert instead of throwing.
 * - PatchPolicy is gated at this extraction boundary with
 *   `rop1PatchEnabled(c, id)` / `rop1FirePatch(c, id, site, detail, visual)`.
 *   `'patched'` reproduces the shipped app.js behaviour exactly; under
 *   `strict-original` the native ARM32 branch runs and no `patchFired` event
 *   is emitted.
 * - App visibility only reaches this lane through `pack1InputLive`; the
 *   visibility/blur/focus/pagehide/pageshow owners stay in `chrome-frame.js`.
 * - Document `keydown`/`keyup` registration is owned by `keyboard-router.js`;
 *   this lane installs only the HUD/toolbar click listeners.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 */

/**
 * Decomposition: implementation lives in `./minimap-hud/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export { createMinimapController } from './minimap-hud/minimap-controller.js';
export { hasRetainedUseTuple, escapeCancelDecision } from './minimap-hud/hud-actions.js';
export { installRop1MinimapHudLane } from './minimap-hud/installer.js';
