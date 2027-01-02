// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: secondary menus and notebook host.
 *
 * Extracted program slices (former `src/app.js`):
 * - L4876-L5843  secondary native leaves (char/keyword/options/quit/help)
 * - L6351-L6717  help mount steps, cancel/return routing, bounded loaders
 * - L7850-L8046  retained render points and the secondary plan builder
 * - L8350-L8448  minimap toggle decision + hotspot item-use predicate
 * - L11739-L14346 notebook/bag/item/combine/transfer host, menu preflight,
 *   synchronous composition commit, and the accessible menu layer
 *
 * Contract:
 * - `installRop1MenusSecondaryLane(c)` binds every stateful seam onto
 *   `c.api`; cross-lane calls go through `c.api.<fn>` with optional
 *   chaining so a partially installed lane set stays inert, never throws.
 * - `c.state.secondary` owns the live leaf/mount; `c.state.menu` owns the
 *   notebook layer, pending points and arming; `c.state.acquire` owns the
 *   menu result queue. Every temporary keeps its original app.js name.
 * - PatchPolicy is resolved with `rop1PatchEnabled(c, id)`; telemetry is
 *   emitted with `rop1FirePatch(c, id, site, detail, visual)` only while
 *   the exact canonical id is enabled. Under `strict-original` no
 *   `patchFired` event is emitted and the native ARM32 branch runs.
 *
 * Implementation split into `./menus-secondary/` submodules; this facade
 * is the canonical public entrypoint and re-exports every original name.
 */
export { MENU_IMAGE_LOAD_CONCURRENCY } from './state.js';
export {
  composeMenuFrame,
  loadMenuImagesBounded,
  minimapToggleDecision,
  resolveSecondaryReturn,
  secondaryKeyCode,
  tapUsesItem,
} from './menus-secondary/pure-decisions.js';
export { stageAcceptedOptionsTouch } from './menus-secondary/render-point.js';
export { installRop1MenusSecondaryLane } from './menus-secondary/installer.js';
