// @ts-check
/**
 * Pack-1 (`용사의 방`) document keyboard router lane.
 *
 * Extracted program slice (former `src/app.js` L21589-L22690):
 * - `document` `keydown`: exclusive splash owner, title frame-error navigation,
 *   title confirm-render FIFO, delete-notice body ack, menu acquisition queue,
 *   focused item/combine notice ack, terminal/credits ownership, quick-save
 *   ownership, gameplay frame-error modal, ordinary popup ack, raw `#` combine
 *   ingress, repeat gates, minimap modal, wait pad-down, native title owner,
 *   notebook owner (notices/secondary tabs/core keys), blocking-choice owner,
 *   key-context filter and the room action switch.
 * - `document` `keyup`: hidden key-up delivery gate, physical-code release
 *   identity, and the held native room key release.
 *
 * Contract:
 * - `installRop1KeyboardRouterLane(c)` attaches the two document listeners
 *   exactly once (guarded by `state.input.keyboardRouterInstalled`) and
 *   registers `handleDocumentKeyDown` / `handleDocumentKeyUp` /
 *   `installKeyboardRouterListeners` on `c.api`.
 * - Cross-lane owners (`keyActionFor`, `nativeMenu`, `minimapController`,
 *   `toggleMinimap`, `advanceInput`, ...) resolve through `c.api`, `c.ports`
 *   or `c.runtime` with optional chaining, so a partially installed lane set
 *   stays inert instead of throwing.
 * - PatchPolicy is gated at the extraction boundary with
 *   `rop1PatchEnabled(c, id)` / `rop1FirePatch(c, id, site, detail)`.
 *   `'patched'` reproduces the shipped app.js behaviour exactly; under
 *   `strict-original` the native ARM32 branch runs and no `patchFired` event
 *   is emitted.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 */

/**
 * Decomposition: implementation lives in `./keyboard-router/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export { installRop1KeyboardRouterLane } from './keyboard-router/installer.js';
