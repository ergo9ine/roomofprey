// @ts-check
/**
 * Pack-1 (`검은방`) minimap-hud lane — minimap/HUD lane registration on the shared host context.
 *
 * Extracted from `../minimap-hud.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import { minimapControllerOf, minimapIsOpen } from './shared.js';
import {
  createMinimapController,
  minimapDeps,
  paintNativeMinimap,
} from './minimap-controller.js';
import {
  hasRetainedUseTuple,
  escapeCancelDecision,
  escapeArming,
  dispatchHudAction,
  resetActorAction,
  cycleItemAction,
  moveSessionCursor,
} from './hud-actions.js';
import { installKeyboardAndToolbarListeners } from './toolbar.js';

/**
 * Install the minimap/HUD lane on the shared host context `c`.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1MinimapHudLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { patchPolicy } : {});
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (c.state.chrome?.minimapHudLaneInstalled === true) return c.api;
  const controller = createMinimapController(minimapDeps(c));
  c.api.minimapController = controller;
  c.ports.minimapController = controller;
  registerRop1LaneApi(c, {
    createMinimapController,
    minimapController: controller,
    paintNativeMinimap: (/** @type {any} */ plan, /** @type {any} */ options) => paintNativeMinimap(c, plan, options),
    minimapIsOpen: () => minimapIsOpen(c),
    closeMinimap: () => minimapControllerOf(c)?.close?.() === true,
    minimapPlan: () => minimapControllerOf(c)?.getPlan?.() ?? null,
    hasRetainedUseTuple,
    escapeCancelDecision,
    escapeArming: (/** @type {any} */ keyEvent) => escapeArming(c, keyEvent),
    dispatchHudAction: (/** @type {any} */ action) => dispatchHudAction(c, action),
    resetActorAction: (/** @type {any} */ fromProcess, /** @type {any} */ keyEvent) => resetActorAction(c, fromProcess, keyEvent),
    cycleItemAction: (/** @type {any} */ fromProcess, /** @type {any} */ keyEvent) => cycleItemAction(c, fromProcess, keyEvent),
    moveSessionCursor: (/** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ fast, /** @type {any} */ nativeKey, /** @type {any} */ keyEvent) => moveSessionCursor(c, dirX, dirY, fast, nativeKey, keyEvent),
    installKeyboardAndToolbarListeners: () => installKeyboardAndToolbarListeners(c),
  });
  installKeyboardAndToolbarListeners(c);
  if (c.state.chrome) c.state.chrome.minimapHudLaneInstalled = true;
  return c.api;
}
