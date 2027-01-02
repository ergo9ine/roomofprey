// @ts-check
/**
 * Pack-1 (`검은방`) host world-input lane.
 *
 * Wave 4 Option A Stage 4B-2a extraction of `src/app.js` L18241-18956 and
 * L19129-19324: the room input owner (`advanceInput` / `confirmAt`), the
 * native cursor owner + Render/Process pipeline (`currentNativeCursorOwner`,
 * `queueNativeWorldPoint`, `consumeNativeWorldPoint`,
 * `processNativeCursorInput`, `syncNativeCursorMovementMode`), the room
 * key-release translator (`releaseNativeRoomKey`), the cursor paint receipt
 * and its completion (`nativeCursorPaintReceipt`,
 * `finishNativeCursorPaint`), and the exported pointer/zone helpers
 * (`eventLogicalPoint`, `eventZoneTapDecision`, `skipEntryAllows`,
 * `shouldPauseTimerOnConfirm`, `eventWorldPoint`).
 *
 * State lives on `c.state.input`, `c.state.session`, `c.state.screen`,
 * `c.state.menu`, `c.state.quicksave`, `c.state.minigame`,
 * `c.state.assets` and `c.state.chrome` (see `./state.js`). Cross-lane work is
 * reached dynamically through `c.api.<fn>(...)` so a partially installed lane
 * set stays inert instead of throwing.
 *
 * PatchPolicy gates at extraction time:
 * - `ROP1-B06` / `ROP1-B14` / `ROP1-B69` / `ROP1-B88` / `ROP1-B89` /
 *   `ROP1-B90` / `ROP1-B92` / `ROP1-B93` / `ROP1-B123` / `ROP1-B231` /
 *   `ROP1-B340` and the shared minigame latch `ROP1-B256`.
 * - The right-softkey zone patch family (`ROP1-B139` / `ROP1-B145` /
 *   `ROP1-B259`) is resolved here for event taps, matching the choice owner's
 *   policy-aware zones. `ROP1-B137`'s save-completion hold is executed here
 *   from the caller's policy-gated flag (the options/save lane owns the gate).
 * Default `'patched'` mode behaves exactly like `src/app.js`;
 * `'strict-original'` runs the native ARM32 branch and emits zero
 * `patchFired` events.
 */

/**
 * Decomposition: implementation lives in `./world-input/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export {
  LEFT_SOFTKEY_ZONE,
  clampTouchToFrame,
  isLeftSoftkeyPoint,
  isPrimaryPointerButton,
} from './world-input/shared.js';
export {
  eventLogicalPoint,
  eventZoneTapDecision,
  skipEntryAllows,
  shouldPauseTimerOnConfirm,
  eventWorldPoint,
} from './world-input/pointer-projection.js';
export { installRop1WorldInputLane } from './world-input/installer.js';
