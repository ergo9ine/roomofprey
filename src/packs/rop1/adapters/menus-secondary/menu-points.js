// @ts-check
/**
 * Canvas pointer ownership predicates and retained render points.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  getItemName,
  getUiText,
} from '../../../../resources/catalogs.js';
import {
  inCancel,
  overviewTabAt,
} from '../../presentation/ui/native-menu.js';
import {
  describeNativeMenuDraw,
  validateNativeMenuAssets,
} from '../../presentation/render/native-menu.js';
import {
  describeAcquisitionDraw,
} from '../../presentation/ui/native-acquisition.js';
import {
  buildCharacterRows,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  validateOverviewArt,
} from '../../presentation/render/native-menu-overview.js';
import {
  nativeMenuOf,
  sessionOf,
  secondaryBucket,
  menuBucket,
  patchOn,
  requestOf,
  firePatch,
  catalogsOf,
  paintOwnerOf,
  stateOf,
  acquireBucket,
  lastSnapOf,
  menusSecondaryInternal,
} from './shared.js';
import {
  decodePacked2,
  sanitizeProfileOptions,
  currentProfileLane,
  secondaryRtcm,
  menuTransferDisabled,
} from './snapshot.js';

// ---------------------------------------------------------------------------
// Canvas pointer routing and retained render points
// ---------------------------------------------------------------------------

/** GMenuFrame only; ItemMenu and secondary leaves keep their own points.
 * @param {any} c
 * @returns {boolean}
 */
export function overviewMenuOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && !menu?.leaf
    && secondaryBucket(c).secondary === null;
}

/** Actual Pack1 ItemMenu callback, excluding GMenu and CharSelMenu.
 * @param {any} c
 * @returns {boolean}
 */
export function itemMenuOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && menu?.tab === 0 && menu?.leaf === true
    && secondaryBucket(c).secondary === null && menuBucket(c).transferDraft === null;
}

/** Actual Pack1 CharSel callback; draft identity separates owner replacements.
 * @param {any} c
 * @returns {boolean}
 */
export function charSelOwnsPoint(c) {
  const menu = nativeMenuOf(c)?.snapshot();
  return sessionOf(c)?.gamePack?.id === 1 && menu?.open === true && menu?.tab === 0 && menu?.leaf === true
    && secondaryBucket(c).secondary === null && menuBucket(c).transferDraft !== null;
}

/**
 * Native ElementPointXY keeps the first stored X>0; B20 also keeps X=0.
 * @param {any} c
 * @returns {number}
 */
function retainedPointMinimum(c) {
  return patchOn(c, 'ROP1-B20') ? 0 : 1;
}

/**
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
export function queueOverviewMenuPoint(c, logical) {
  if (!overviewMenuOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = { session: sessionOf(c), request: requestOf(c), epoch: menu.epoch, x: Math.trunc(logical.x), y: Math.trunc(logical.y) };
  if (menuState.pendingOverviewMenuPoint && (menuState.pendingOverviewMenuPoint.session !== next.session
    || menuState.pendingOverviewMenuPoint.request !== next.request
    || menuState.pendingOverviewMenuPoint.epoch !== next.epoch)) menuState.pendingOverviewMenuPoint = null;
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingOverviewMenuPoint?.x ?? -1) >= minimum)) {
    menuState.pendingOverviewMenuPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueOverviewMenuPoint.keepZero', null);
  }
  return true;
}

/**
 * ElementPointXY@4df7c: release is inert. The APK keeps the first stored X>0.
 * Approved ROP1-B20 (S06-07): the port also keeps pending X=0.
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
export function queueItemMenuPoint(c, logical) {
  if (!itemMenuOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = { session: sessionOf(c), request: requestOf(c), epoch: menu.epoch, x: Math.trunc(logical.x), y: Math.trunc(logical.y) };
  if (menuState.pendingItemMenuPoint && (menuState.pendingItemMenuPoint.session !== next.session
    || menuState.pendingItemMenuPoint.request !== next.request
    || menuState.pendingItemMenuPoint.epoch !== next.epoch)) menuState.pendingItemMenuPoint = null;
  // ElementPointXY@4df7c: release is inert. The APK keeps the first stored X>0.
  // Approved ROP1-B20 (S06-07): the port also keeps pending X=0.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingItemMenuPoint?.x ?? -1) >= minimum)) {
    menuState.pendingItemMenuPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueItemMenuPoint.keepZero', null);
  }
  return true;
}

/**
 * Same native raw slot as ItemMenu, independent from ItemMenu's slot.
 * Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
 * @param {any} c
 * @param {any} logical
 * @returns {boolean}
 */
export function queueCharSelPoint(c, logical) {
  if (!charSelOwnsPoint(c)) return false;
  const menu = nativeMenuOf(c).snapshot();
  const menuState = menuBucket(c);
  const next = {
    session: sessionOf(c), request: requestOf(c), epoch: menu.epoch,
    draft: menuState.transferDraft, x: Math.trunc(logical.x), y: Math.trunc(logical.y),
  };
  if (menuState.pendingCharSelPoint && (menuState.pendingCharSelPoint.session !== next.session
    || menuState.pendingCharSelPoint.request !== next.request
    || menuState.pendingCharSelPoint.epoch !== next.epoch
    || menuState.pendingCharSelPoint.draft !== next.draft)) menuState.pendingCharSelPoint = null;
  // Same native raw slot as ItemMenu, independent from ItemMenu's slot.
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  const minimum = retainedPointMinimum(c);
  if (!((menuState.pendingCharSelPoint?.x ?? -1) >= minimum)) {
    menuState.pendingCharSelPoint = next;
    if (next.x === 0) firePatch(c, 'ROP1-B20', 'queueCharSelPoint.keepZero', null);
  }
  return true;
}

/**
 * Resolve required preview art before a synchronous point changes its tab.
 * @param {any} c
 * @param {any} menu
 * @param {any} point
 * @returns {number}
 */
export function overviewPointPaintTab(c, menu, point) {
  if (!overviewMenuOwnsPoint(c) || !point || point.x < 0 || point.session !== sessionOf(c)
    || point.request !== requestOf(c) || point.epoch !== menu.epoch || inCancel(point.x, point.y)) return menu.tab;
  const tab = overviewTabAt(point.x, point.y, menu.choiceRef === true);
  return tab >= 0 && nativeMenuOf(c).tabAvailable(tab) ? tab : menu.tab;
}

/**
 * @param {any} c
 * @param {number} tab
 * @param {any} snap
 * @returns {any}
 */
export function currentOverviewPreview(c, tab, snap) {
  const sec = secondaryBucket(c).secondary;
  const overview = secondaryBucket(c).overviewPresentation;
  if (tab === 1) {
    // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
    const rows = buildCharacterRows(decodePacked2(snap?.switches?.char, 25), catalogsOf(c));
    return buildCharacterOverviewOps(/** @type {any} */ ({
      rows,
      selectedIndex: sec?.kind === 'char' ? sec.leaf.selectedIndex : overview.char.selectedIndex,
    }));
  }
  if (tab === 2) {
    return buildKeywordOverviewOps(/** @type {any} */ ({
      keywordStates: decodePacked2(snap?.switches?.keywords, 80),
      catalogs: catalogsOf(c),
      category: sec?.kind === 'keyword' ? sec.leaf.category : overview.keyword.category,
      selectedIndex: sec?.kind === 'keyword' ? sec.leaf.selectedIndex : overview.keyword.selectedIndex,
      enabledIds: sec?.kind === 'keyword' ? sec.leaf.enabledIds : overview.keyword.enabledIds,
      pendingCategory: sec?.kind === 'keyword' ? sec.leaf.pendingCategory : overview.keyword.pendingCategory,
      enabledSlots: sec?.kind === 'keyword' ? sec.leaf.enabledSlots : overview.keyword.enabledSlots,
    }));
  }
  return buildOptionsOverviewOps(/** @type {any} */ ({
    values: sanitizeProfileOptions(c, currentProfileLane(c)?.options),
    rtcmTexts: secondaryRtcm(),
    phase: 'ingame',
  }));
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} point
 * @param {number} token
 * @param {any} entered
 * @returns {boolean}
 */
function overviewPointMatches(c, prepared, point, token, entered) {
  if (point.session !== sessionOf(c) || point.request !== token || point.request !== requestOf(c)) return false;
  if (point.epoch !== prepared.epoch || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent(token)) return false;
  if (!entered.open || entered.epoch !== prepared.epoch || entered.rev !== prepared.rev) return false;
  return entered.tab === prepared.tab && secondaryBucket(c).secondary === prepared.secondary;
}

/**
 * GMenu_Render checks the point BEFORE drawMap, unlike ItemMenu_Render.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {boolean}
 */
export function beginOverviewMenuRender(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingOverviewMenuPoint;
  const entered = nativeMenuOf(c).snapshot();
  if (!scheduledCursorRender || !overviewMenuOwnsPoint(c)) return true;
  if (point !== prepared.overviewPoint) return false; // retain new point for the next owned attempt
  if (!point || point.x < 0) return true;
  if (!overviewPointMatches(c, prepared, point, token, entered)) return false;
  menuState.pendingOverviewMenuPoint = null;
  menusSecondaryInternal.handleNativeMenuPointer(c, point); // GMenu callbacks have no ItemMenu facade admission
  const after = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  if (after.tab !== prepared.overviewPaintTab) throw new Error('GMenu preflighted tab changed');
  prepared.overviewRender = {
    session: sessionOf(c),
    request: token,
    entered,
    after,
    secondary: secondaryBucket(c).secondary,
    acquireGen: acquireBucket(c).menuAcquireGen,
    acquireHead: acquireBucket(c).menuAcquireQueue[0]?.itemId ?? null,
    sameOwner: overviewMenuOwnsPoint(c) && after.epoch === entered.epoch,
  };
  // Secondary OnMsgOpen may retain the outer epoch/rev. Invalidate its
  // previous receipt before the renderer await, without advancing the sequence.
  if (!prepared.overviewRender.sameOwner) invalidateMenuReceipt(c);
  // The entered GMenu callback finishes its preview even if OnMsgOpen installed a leaf.
  prepared.ops = describeNativeMenuDraw({ ...after, open: true, leaf: false, popupOpen: false }, lastSnapOf(c), catalogsOf(c),
    {
      transferOpen: false,
      transferList: [],
      transferDisabled: menuTransferDisabled(c),
      mergeFirst: after.mergeFirst,
      activeSecondary: null,
    });
  validateNativeMenuAssets(prepared.ops, prepared.assets);
  if (prepared.overview) {
    prepared.overview.preview = currentOverviewPreview(c, after.tab, lastSnapOf(c));
    validateOverviewArt(prepared.overview.preview, prepared.overview.groups, { hasFont: Boolean(c.renderer?.font) });
  }
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function invalidateMenuReceipt(c) {
  const menu = menuBucket(c);
  menu.menuPaintIdentity = { epoch: -1, rev: -1, seq: menu.menuPaintIdentity.seq };
  c?.api?.stampMenuPaintIdentity?.();
}

/**
 * Prepare a Render receipt only after the entire old commit is validated.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
export function itemMenuRenderPoint(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingItemMenuPoint;
  if (!scheduledCursorRender || !itemMenuOwnsPoint(c) || !point) return null;
  if (point.request !== token || point.request !== requestOf(c) || point.session !== sessionOf(c)
    || point.epoch !== prepared.epoch || !paintOwnerOf(c)?.isOwner?.(token)) {
    menuState.pendingItemMenuPoint = null;
    return null;
  }
  // MainFrame_isTouchState tests X>=0; a negative point is not consumed.
  if (point.x < 0) return null;
  return {
    request: token,
    session: sessionOf(c),
    epoch: prepared.epoch,
    entered: nativeMenuOf(c).snapshot(),
    point,
    sameOwner: false,
  };
}

/**
 * Called only by a validated, scheduled CharSel canvas commit.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
export function charSelRenderPoint(c, prepared, token, scheduledCursorRender) {
  const menuState = menuBucket(c);
  const point = menuState.pendingCharSelPoint;
  if (!scheduledCursorRender || !charSelOwnsPoint(c) || !point) return null;
  if (point.request !== token || point.request !== requestOf(c) || point.session !== sessionOf(c)
    || point.epoch !== prepared.epoch || point.draft !== menuState.transferDraft
    || !paintOwnerOf(c)?.isOwner?.(token)) {
    menuState.pendingCharSelPoint = null;
    return null;
  }
  if (point.x < 0) return null; // native isTouchState X>=0; leave negative slot
  return {
    request: token,
    session: sessionOf(c),
    epoch: prepared.epoch,
    draft: menuState.transferDraft,
    entered: nativeMenuOf(c).snapshot(),
    point,
    sameOwner: false,
    confirmMenu: null,
    reinitializedCharMenu: false,
  };
}

/**
 * Cached type-0 acquisition art was already resolved by this menu preflight.
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
export function itemMenuAcquireAfterPoint(c, prepared) {
  const acquire = acquireBucket(c);
  if (acquire.menuAcquireQueue.length === 0) return null;
  const item = acquire.menuAcquireQueue[0].itemId;
  return {
    model: describeAcquisitionDraw({
      type: 0,
      itemId: item,
      name: getItemName(catalogsOf(c), item),
      common: getUiText(catalogsOf(c), 26),
    }),
    assets: { rmi: prepared.assets.rmi, rmgc: prepared.assets.rmgc },
    gen: acquire.menuAcquireGen,
    item,
  };
}
