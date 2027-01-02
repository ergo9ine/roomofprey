// @ts-check
/**
 * Lane installer binding every seam onto the host API.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  createRop1HostState,
  registerRop1LaneApi,
} from '../state.js';
import {
  MENU_LANES,
  secondaryBucket,
  lanePolicyOf,
} from './shared.js';
import {
  secondaryKeyCode,
  resolveSecondaryReturn,
  minimapToggleDecision,
  tapUsesItem,
  loadMenuImagesBounded,
  composeMenuFrame,
} from './pure-decisions.js';
import {
  menuUiText,
} from './snapshot.js';
import {
  openSecondary,
  closeSecondary,
  focusTitleSelection,
  secondarySignatureOf,
  resetOverviewPresentation,
  overviewPresentationOnKeyboardTabChange,
} from './leaf-lifecycle.js';
import {
  syncSecondaryLayer,
} from './leaf-mounts.js';
import {
  secondaryKey,
  secondaryTouchAt,
  secondaryHelpTopic,
  secondaryHelpPage,
  secondaryTabIconTo,
} from './secondary-routing.js';
import {
  secondaryCancel,
  runSecondaryEffect,
  openCharacterDetail,
  openKeywordDetail,
  closeSecondaryDetail,
  rebuildKeywordCategory,
  secondaryOptionsCommit,
  secondaryQuitAction,
  secondaryCloseReason,
} from './secondary-effects.js';
import {
  secondaryRenderPoint,
  commitSecondaryRenderPoint,
  buildSecondaryPlan,
  stageAcceptedOptionsTouch,
} from './render-point.js';
import {
  prepareSecondaryOverlay,
  commitSecondaryOverlay,
  paintSecondaryOverlay,
} from './overlay-prepare.js';
import {
  toggleMinimap,
  runAction,
  takeOwnedAction,
  openNativeMenu,
  commitNativeMenuOpen,
  openReferenceShortcut,
} from './notebook-open.js';
import {
  closeNativeMenu,
  closeNativeMenuSilent,
  clearMenuDrafts,
  setMenuAcquireQueue,
  requestMenuPaint,
  applyMenuUseSlot,
  runItemMenuEffectAction,
  runCharSelTransferAction,
} from './notebook-close.js';
import {
  handleMenuEffect,
} from './menu-effects.js';
import {
  overviewMenuOwnsPoint,
  itemMenuOwnsPoint,
  charSelOwnsPoint,
  queueOverviewMenuPoint,
  queueItemMenuPoint,
  queueCharSelPoint,
  overviewPointPaintTab,
  currentOverviewPreview,
  beginOverviewMenuRender,
  itemMenuRenderPoint,
  charSelRenderPoint,
  itemMenuAcquireAfterPoint,
} from './menu-points.js';
import {
  ackFocusedItemNoticeEnter,
  ackFocusedCombineInstructionEnter,
  handleNativeMenuPointer,
} from './menu-pointer.js';
import {
  preflightMenuComposition,
} from './menu-preflight.js';
import {
  commitMenuComposition,
} from './menu-commit.js';
import {
  syncNativeMenuLayer,
} from './menu-layer.js';

// ---------------------------------------------------------------------------
// Lane installer
// ---------------------------------------------------------------------------

/**
 * Bind every secondary-menu/notebook seam onto `c.api`.
 * @param {any} c
 * @returns {any}
 */
export function installRop1MenusSecondaryLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  MENU_LANES.set(c, c);
  registerRop1LaneApi(c, {
    openSecondary: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openSecondary))(c, ...args),
    closeSecondary: () => closeSecondary(c),
    focusTitleSelection: () => focusTitleSelection(c),
    syncSecondaryLayer: () => syncSecondaryLayer(c),
    secondaryKey: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryKey))(c, ...args),
    secondaryKeyCode,
    secondaryTouchAt: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    secondaryHelpTopic: /** @param {any} delta @returns {any} */ (delta) => secondaryHelpTopic(c, delta),
    secondaryHelpPage: /** @param {any} delta @returns {any} */ (delta) => secondaryHelpPage(c, delta),
    secondaryCancel: () => secondaryCancel(c),
    secondaryTabIconTo: /** @param {any} tab @returns {any} */ (tab) => secondaryTabIconTo(c, tab),
    runSecondaryEffect: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runSecondaryEffect))(c, ...args),
    openCharacterDetail: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openCharacterDetail))(c, ...args),
    openKeywordDetail: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openKeywordDetail))(c, ...args),
    closeSecondaryDetail: () => closeSecondaryDetail(c),
    rebuildKeywordCategory: /** @param {any} category @returns {any} */ (category) => rebuildKeywordCategory(c, category),
    secondaryOptionsCommit: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryOptionsCommit))(c, ...args),
    secondaryQuitAction: /** @param {any} index @returns {any} */ (index) => secondaryQuitAction(c, index),
    secondaryCloseReason: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (secondaryCloseReason))(c, ...args),
    secondaryRenderPoint: () => secondaryRenderPoint(c),
    commitSecondaryRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitSecondaryRenderPoint))(c, ...args),
    buildSecondaryPlan: /** @param {any} point @returns {any} */ (point) => buildSecondaryPlan(c, point),
    stageAcceptedOptionsTouch: /** @param {any} point @returns {any} */ (point) => stageAcceptedOptionsTouch(point, c),
    prepareSecondaryOverlay: () => prepareSecondaryOverlay(c),
    commitSecondaryOverlay: /** @param {any} prepared @returns {any} */ (prepared) => commitSecondaryOverlay(c, prepared),
    paintSecondaryOverlay: () => paintSecondaryOverlay(c),
    secondarySignature: () => secondarySignatureOf(secondaryBucket(c).secondary),
    menuUiText: /** @param {any} id @param {any} fallback @returns {any} */ (id, fallback) => menuUiText(c, id, fallback),
    resolveSecondaryReturn,
    resetOverviewPresentation: () => resetOverviewPresentation(c),
    overviewPresentationOnKeyboardTabChange: /** @param {any} oldTab @returns {any} */ (oldTab) => overviewPresentationOnKeyboardTabChange(c, oldTab),
    toggleMinimap: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (toggleMinimap))(c, ...args),
    minimapToggleDecision,
    tapUsesItem,
    runAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runAction))(c, ...args),
    takeOwnedAction: /** @param {any} entry @returns {any} */ (entry) => takeOwnedAction(c, entry),
    openNativeMenu: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openNativeMenu))(c, ...args),
    commitNativeMenuOpen: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitNativeMenuOpen))(c, ...args),
    openReferenceShortcut: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (openReferenceShortcut))(c, ...args),
    closeNativeMenu: () => closeNativeMenu(c),
    closeNativeMenuSilent: () => closeNativeMenuSilent(c),
    clearMenuDrafts: () => clearMenuDrafts(c),
    setMenuAcquireQueue: /** @param {any} entries @returns {any} */ (entries) => setMenuAcquireQueue(c, entries),
    requestMenuPaint: /** @param {any} token @returns {any} */ (token) => requestMenuPaint(c, token),
    applyMenuUseSlot: /** @param {any} slot @returns {any} */ (slot) => applyMenuUseSlot(c, slot),
    runItemMenuEffectAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runItemMenuEffectAction))(c, ...args),
    runCharSelTransferAction: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (runCharSelTransferAction))(c, ...args),
    handleMenuEffect: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (handleMenuEffect))(c, ...args),
    preflightMenuComposition: /** @param {any} token @param {any} menuSnap @returns {any} */ (token, menuSnap) => preflightMenuComposition(c, token, menuSnap),
    commitMenuComposition: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (commitMenuComposition))(c, ...args),
    syncNativeMenuLayer: () => syncNativeMenuLayer(c),
    overviewMenuOwnsPoint: () => overviewMenuOwnsPoint(c),
    itemMenuOwnsPoint: () => itemMenuOwnsPoint(c),
    charSelOwnsPoint: () => charSelOwnsPoint(c),
    queueOverviewMenuPoint: /** @param {any} point @returns {any} */ (point) => queueOverviewMenuPoint(c, point),
    queueItemMenuPoint: /** @param {any} point @returns {any} */ (point) => queueItemMenuPoint(c, point),
    queueCharSelPoint: /** @param {any} point @returns {any} */ (point) => queueCharSelPoint(c, point),
    overviewPointPaintTab: /** @param {any} menu @param {any} point @returns {any} */ (menu, point) => overviewPointPaintTab(c, menu, point),
    currentOverviewPreview: /** @param {any} tab @param {any} snap @returns {any} */ (tab, snap) => currentOverviewPreview(c, tab, snap),
    beginOverviewMenuRender: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (beginOverviewMenuRender))(c, ...args),
    ackFocusedItemNoticeEnter: /** @param {any} event @returns {any} */ (event) => ackFocusedItemNoticeEnter(c, event),
    ackFocusedCombineInstructionEnter: /** @param {any} event @returns {any} */ (event) => ackFocusedCombineInstructionEnter(c, event),
    itemMenuRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (itemMenuRenderPoint))(c, ...args),
    charSelRenderPoint: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (charSelRenderPoint))(c, ...args),
    itemMenuAcquireAfterPoint: /** @param {any} prepared @returns {any} */ (prepared) => itemMenuAcquireAfterPoint(c, prepared),
    handleNativeMenuPointer: /** @param {...any} args @returns {any} */ (...args) => (/** @type {any} */ (handleNativeMenuPointer))(c, ...args),
    loadMenuImagesBounded,
    composeMenuFrame,
    lanePolicy: () => lanePolicyOf(c),
  });
  return c.api;
}
