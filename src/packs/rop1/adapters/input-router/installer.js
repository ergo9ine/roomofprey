// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — lane registration and listener installation.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import {
  backGestureDecision,
  shouldSwallowGhostClick,
  gameTouchClock,
  isEditableKeyTarget,
} from './shared.js';
import {
  keyActionForHost,
  keyContextAllows,
  minimapModalPreventDefault,
  itemNoticeKeyDecision,
  combineInstructionHashKeyRouteHost,
} from './key-mapping.js';
import {
  installBackGestureClr,
  dispatchBackGestureClr,
} from './back-gesture.js';
import {
  setMarginTapHandler,
  noteGameTouchForGhostClick,
  installGhostClickFilter,
} from './margin-ghost.js';
import {
  installMarginTouchClamp,
  routeCanvasPointerFor,
} from './canvas-routing.js';

/** @param {any} c @returns {any} */
export function inputRouterLaneApi(c) {
  return {
    backGestureDecision,
    dispatchBackGestureClr: () => dispatchBackGestureClr(c),
    installBackGestureClr: () => installBackGestureClr(c),
    setMarginTapHandler: /** @param {any} fn @returns {void} */ (fn) => setMarginTapHandler(c, fn),
    installMarginTouchClamp: () => installMarginTouchClamp(c),
    shouldSwallowGhostClick,
    gameTouchClock: () => gameTouchClock(c),
    noteGameTouchForGhostClick: /** @param {any} event @returns {void} */ (event) => noteGameTouchForGhostClick(c, event),
    installGhostClickFilter: () => installGhostClickFilter(c),
    routeCanvasPointer: /** @param {any} point @param {any} event @returns {any} */ (point, event) => routeCanvasPointerFor(c, point, event),
    isEditableKeyTarget,
    keyActionFor: /** @param {any} event @param {any} options @returns {any} */ (event, options) => keyActionForHost(c, event, options),
    keyContextAllows,
    minimapModalPreventDefault,
    itemNoticeKeyDecision: /** @param {any} noticeKind @param {any} mappedAction @returns {any} */ (noticeKind, mappedAction) => itemNoticeKeyDecision(noticeKind, mappedAction, c),
    combineInstructionHashKeyRoute: /** @param {any} event @param {any} options @returns {any} */ (event, options) => combineInstructionHashKeyRouteHost(c, event, options),
  };
}

/**
 * Install the Pack-1 input-router lane on the shared host context.
 * Registers the original app.js seam names on `c.api` and installs the
 * BACK/margin/ghost listeners once, with `c.addCleanup` teardown.
 * @param {any} c
 * @returns {any} the same host context (null when no context was supplied)
 */
export function installRop1InputRouterLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { dom: c.dom, patchPolicy } : { dom: c.dom });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  registerRop1LaneApi(c, inputRouterLaneApi(c));
  installBackGestureClr(c);
  installMarginTouchClamp(c);
  installGhostClickFilter(c);
  return c;
}
