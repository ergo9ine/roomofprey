// @ts-check
/**
 * Pack-1 (`검은방`) host input-router lane (Wave 4 Option A, Stage 4B-2a).
 *
 * Extracted from `src/app.js` L19998-20941:
 * - phone BACK -> native CLR decision/route (`backGestureDecision`,
 *   `dispatchBackGestureClr`, `installBackGestureClr`),
 * - the wrapper margin clamp and its canonical `setMarginTapHandler` seam
 *   (`installMarginTouchClamp`) plus the shared canvas/margin routing
 *   (`routeCanvasPointer`),
 * - native single-dispatch parity for browser compatibility clicks
 *   (`shouldSwallowGhostClick`, `gameTouchClock`,
 *   `noteGameTouchForGhostClick`, `installGhostClickFilter`),
 * - the key mapping/context helpers (`isEditableKeyTarget`, `keyActionFor`,
 *   `keyContextAllows`, `minimapModalPreventDefault`,
 *   `itemNoticeKeyDecision`, `combineInstructionHashKeyRoute`).
 *
 * Behavioural patches gated here (each resolves through the shared
 * PatchPolicy and emits `patchFired` only while enabled):
 * - `ROP1-B20`  ? keep a pending event point at X=0.
 * - `ROP1-B92`  ? let the bottom-left softkey tap fall through to OK.
 * - `ROP1-B128` ? combine-instruction key acknowledgment classification.
 * - `ROP1-B136` ? strict minimap-cancel upper bounds.
 * - `ROP1-B145` ? strict bottom-band/softkey upper bounds.
 * - `ROP1-B259` ? grown phase-9 choice MENU softkey zone.
 *
 * State lives in `c.state.input` (`backGestureInstalled`,
 * `backGestureScreen`, `marginTouchClampInstalled`, `marginTapHandler`,
 * `ghostTouchRecord`, `ghostClickFilterInstalled`). DOM listeners installed
 * here are registered on `c.addCleanup`. Cross-lane seams are reached only
 * through `c.api` / `c.runtime` / `c.ports`; missing seams degrade to no-ops
 * so headless host harnesses can install the lane without booting the DOM.
 */

/**
 * Decomposition: implementation lives in `./input-router/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */
export {
  GHOST_CLICK_SLOP_PX,
  GHOST_CLICK_WINDOW_MS,
  backGestureDecision,
  shouldSwallowGhostClick,
  gameTouchClock,
  isEditableKeyTarget,
} from './input-router/shared.js';
export {
  keyActionFor,
  keyContextAllows,
  minimapModalPreventDefault,
  itemNoticeKeyDecision,
  combineInstructionHashKeyRoute,
} from './input-router/key-mapping.js';
export { installRop1InputRouterLane } from './input-router/installer.js';
