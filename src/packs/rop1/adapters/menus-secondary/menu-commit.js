// @ts-check
/**
 * Synchronous composed menu commit and surface paint.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  choiceTabAvailable,
} from '../../presentation/ui/native-menu.js';
import {
  describeNativeMenuDraw,
  paintNativeMenu,
} from '../../presentation/render/native-menu.js';
import {
  describeCommonNoticeDraw,
  paintCommonNotice,
} from '../../presentation/render/native-common-notice.js';
import {
  acquisitionFramePhase,
  paintAcquisition,
} from '../../presentation/render/native-acquisition.js';
import {
  isLiveFor,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  paintPlan,
} from '../../presentation/render/native-secondary-menu.js';
import {
  captureKeywordLeafForOverview,
  overviewCommitValid,
  paintOverviewPreview,
} from '../../presentation/render/native-menu-overview.js';
import {
  acquisitionToDrawList,
  commonNoticeToDrawList,
  notebookPlanToDrawList,
} from '../../presentation/render/index.js';
import {
  menuBucket,
  nativeMenuOf,
  stateOf,
  sessionOf,
  lastSnapOf,
  catalogsOf,
  packIdOf,
  secondaryBucket,
  notifyLane,
  acquireBucket,
  nativeTitleReturnOwnsInputLane,
} from './shared.js';
import {
  menuTransferDisabled,
} from './snapshot.js';
import {
  secondaryRenderPoint,
  buildSecondaryPlan,
  commitSecondaryRenderPoint,
  stageAcceptedOptionsTouch,
} from './render-point.js';
import {
  secondaryCanvasAdapter,
  assertSecondaryArtReady,
} from './overlay-prepare.js';
import {
  itemMenuOwnsPoint,
  itemMenuAcquireAfterPoint,
  charSelOwnsPoint,
  invalidateMenuReceipt,
  itemMenuRenderPoint,
  charSelRenderPoint,
} from './menu-points.js';
import {
  handleNativeMenuPointer,
} from './menu-pointer.js';

// ---------------------------------------------------------------------------
// Synchronous composed commit
// ---------------------------------------------------------------------------

/**
 * Notebook paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} ops
 * @param {any} assets
 * @param {any} catalogs
 * @param {any} extra
 * @returns {void}
 */
function paintNotebookSurface(renderer, ops, assets, catalogs, extra) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(notebookPlanToDrawList(ops, assets, catalogs, extra, renderer.font));
    return;
  }
  paintNativeMenu(renderer, ops, assets, catalogs, extra);
}

/**
 * Acquisition paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} model
 * @param {any} assets
 * @param {any} framePhase
 * @returns {void}
 */
function paintAcquireSurface(renderer, model, assets, framePhase) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(acquisitionToDrawList(model, assets, framePhase, renderer.font));
    return;
  }
  paintAcquisition(renderer, model, assets, framePhase);
}

/**
 * Common-notice paint via the Draw-List IR on fb565, legacy canvas fallback otherwise.
 * @param {any} renderer
 * @param {any} notice
 * @returns {void}
 */
function paintNoticeSurface(renderer, notice) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(commonNoticeToDrawList(notice, renderer.font));
    return;
  }
  paintCommonNotice(renderer, notice);
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} itemPoint
 * @returns {any}
 */
function paintItemMenuPoint(c, prepared, itemPoint) {
  // ItemMenu_Render@4b0bc: drawBack, then drawBg/checkTouchPoint,
  // then the still-entered callback draws its current bag/cancel/popup.
  paintNotebookSurface(c.renderer, prepared.ops, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'back' });
  menuBucket(c).pendingItemMenuPoint = null;
  menuBucket(c).admittedItemMenuRender = itemPoint;
  try {
    handleNativeMenuPointer(c, itemPoint.point, itemPoint);
  } finally {
    menuBucket(c).admittedItemMenuRender = null;
  }
  const itemPointMenu = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  itemPoint.sameOwner = itemMenuOwnsPoint(c) && itemPointMenu.epoch === itemPoint.epoch;
  // Presentation ownership is the entered callback, even when its
  // effect installed GameFrame, GMenu or CharSelMenu for the NEXT call.
  const body = describeNativeMenuDraw({
    ...itemPointMenu,
    open: itemPoint.entered.open,
    tab: itemPoint.entered.tab,
    leaf: itemPoint.entered.leaf,
    // Only the TRANSFER action retains ItemMenu state1/popup in
    // this old callback. CharSelMenu owns the NEXT Process/Render.
    popupOpen: itemPoint.openedTransfer ? itemPoint.entered.popupOpen : itemPointMenu.popupOpen,
    popupSel: itemPoint.openedTransfer ? itemPoint.entered.popupSel : itemPointMenu.popupSel,
  }, lastSnapOf(c), catalogsOf(c), {
    mergeFirst: menuBucket(c).armedCombineSlot,
    transferOpen: false,
    transferDisabled: menuTransferDisabled(c),
    transferList: [],
  });
  paintNotebookSurface(c.renderer, body, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'item' });
  return { itemPoint, itemPointMenu, acquire: itemMenuAcquireAfterPoint(c, prepared) };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} charPoint
 * @returns {any}
 */
function paintCharSelPoint(c, prepared, charPoint) {
  // CharSel_Render@2fb68: back, checkTouchPoint inside drawBg,
  // then the still-entered CharMenu rows/underline/scrollbar/cancel.
  paintNotebookSurface(c.renderer, prepared.ops, prepared.assets, prepared.texts, { nativeAlpha: true, part: 'back' });
  menuBucket(c).pendingCharSelPoint = null;
  menuBucket(c).admittedCharSelRender = charPoint;
  try {
    handleNativeMenuPointer(c, charPoint.point, charPoint);
  } finally {
    menuBucket(c).admittedCharSelRender = null;
  }
  const charPointMenu = nativeMenuOf(c).snapshot();
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  charPoint.sameOwner = charSelOwnsPoint(c) && menuBucket(c).transferDraft === charPoint.draft
    && charPointMenu.epoch === charPoint.epoch;
  // Cancel may install ItemMenu without changing the outer epoch/rev.
  // No body failure can leave its old CharSel receipt certifying ItemMenu.
  if (!charPoint.sameOwner) invalidateMenuReceipt(c);
  // Confirm resets the host transfer selection while installing GameFrame.
  // Native did not re-init CharMenu on this path: paint the selection at
  // its nested -5 call. Other point paths use their actual post-effect state.
  const selected = charPoint.confirmMenu ?? charPointMenu;
  const transferEntries = charPoint.reinitializedCharMenu
    ? prepared.assets.charSelCancelEntries : prepared.assets.transferEntries;
  const body = describeNativeMenuDraw({
    ...charPointMenu,
    open: charPoint.entered.open,
    tab: charPoint.entered.tab,
    leaf: charPoint.entered.leaf,
    transferPage: selected.transferPage,
    transferSel: selected.transferSel,
  }, lastSnapOf(c), catalogsOf(c), {
    transferOpen: true,
    transferList: transferEntries,
    transferDisabled: menuTransferDisabled(c),
  });
  paintNotebookSurface(c.renderer, body, { ...prepared.assets, transferEntries }, prepared.texts,
    { nativeAlpha: true, part: 'item' });
  return { charPoint, charPointMenu };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
function paintPlainBase(c, prepared) {
  const live = nativeMenuOf(c).snapshot();
  // HelpMenu_Render 0x49d70..88 checks PointXY before the notebook back.
  // Approved ROP1-B38 (S12-R2-02): retiring keyword frame keeps its old heading instead of projecting the new tab.
  const helpPoint = packIdOf(c) === 1 && secondaryBucket(c).secondary?.kind === 'help'
    ? secondaryRenderPoint(c) : null;
  const helpTab = helpPoint?.tab;
  const baseOps = helpTab !== undefined && choiceTabAvailable(live, helpTab)
    ? describeNativeMenuDraw({ ...live, tab: helpTab }, lastSnapOf(c), catalogsOf(c),
      { activeSecondary: { kind: secondaryBucket(c).secondary.kind } })
    : prepared.ops;
  paintNotebookSurface(c.renderer, baseOps, prepared.assets, prepared.texts,
    { nativeAlpha: packIdOf(c) === 1 });
  return {};
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @returns {any}
 */
function paintMenuBase(c, prepared, token, scheduledCursorRender) {
  const itemPoint = itemMenuRenderPoint(c, prepared, token, scheduledCursorRender);
  if (itemPoint) return { status: 'painted', ...paintItemMenuPoint(c, prepared, itemPoint) };
  const charPoint = charSelRenderPoint(c, prepared, token, scheduledCursorRender);
  if (charPoint) return { status: 'painted', ...paintCharSelPoint(c, prepared, charPoint) };
  return { status: 'painted', ...paintPlainBase(c, prepared) };
}

/**
 * @param {any} c
 * @param {any} prepared
 * @param {any} live
 * @param {any} overviewRender
 * @returns {string}
 */
function commitOverviewPreview(c, prepared, live, overviewRender) {
  if (!prepared.overview || !(overviewRender || (!prepared.secondary && !secondaryBucket(c).secondary))) return 'ok';
  if (!overviewCommitValid(
    {
      tab: overviewRender?.after.tab ?? prepared.tab,
      epoch: overviewRender?.after.epoch ?? prepared.epoch,
      rev: overviewRender?.after.rev ?? prepared.rev,
    },
    { tab: live.tab, epoch: live.epoch, rev: live.rev },
  )) return 'stale';
  try {
    paintOverviewPreview(secondaryCanvasAdapter(c, prepared.overview.groups, {
      nativeInclusiveLines: packIdOf(c) === 1 && (live.tab === 1 || live.tab === 2),
      nativeAlphaRects: packIdOf(c) === 1,
    }), prepared.overview.preview);
    // KeywordMenu_drawBg 0x4cdc4..0x4cdd0 consumes a raw category once.
    if (packIdOf(c) === 1 && prepared.overview.preview.renderState) {
      const rendered = prepared.overview.preview.renderState;
      const bucket = secondaryBucket(c);
      bucket.overviewPresentation = captureKeywordLeafForOverview(bucket.overviewPresentation, rendered);
      const menu = nativeMenuOf(c);
      menu.keywordEnabledSlots = rendered.enabledSlots;
      menu.keywordCategory = rendered.category;
    }
  } catch (error) {
    notifyLane(c, `수첩 미리보기 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return 'failed';
  }
  return 'ok';
}

/**
 * @param {any} c
 * @param {any} acquire
 * @returns {boolean}
 */
function commitAcquireOverlay(c, acquire) {
  if (!acquire) return true;
  const bucket = acquireBucket(c);
  if (acquire.gen !== bucket.menuAcquireGen) return false;
  if (bucket.menuAcquireQueue.length === 0 || bucket.menuAcquireQueue[0].itemId !== acquire.item) return false;
  paintAcquireSurface(c.renderer, acquire.model, acquire.assets, acquisitionFramePhase(stateOf(c).screen.gameFrame));
  return true;
}

/**
 * @param {any} c
 * @param {any} secondaryPre
 * @returns {any}
 */
function commitSecondaryPrepared(c, secondaryPre) {
  if (!secondaryPre || secondaryPre.status !== 'ready') return { status: 'ok', secondaryPoint: null };
  if (!secondaryBucket(c).secondary || secondaryBucket(c).secondary.owner !== secondaryPre.live || !secondaryPre.live.isLive()) {
    return { status: 'stale' };
  }
  let plan = null;
  let secondaryPoint = null;
  try {
    secondaryPoint = secondaryRenderPoint(c);
    plan = buildSecondaryPlan(c, secondaryPoint);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!plan || !isLiveFor(plan, secondaryPre.live)) return { status: 'stale' };
  try {
    assertSecondaryArtReady(c, plan, secondaryPre.groups);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  try {
    paintPlan(secondaryCanvasAdapter(c, secondaryPre.groups, {
      nativeInclusiveLines: packIdOf(c) === 1,
      nativePens565: packIdOf(c) === 1 && plan.kind === 'help-menu',
      nativeAlphaRects: packIdOf(c) === 1,
    }), plan, secondaryPre.live);
  } catch (error) {
    notifyLane(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  return { status: 'ok', secondaryPoint };
}

/**
 * @param {any} c
 * @param {any} pointMenu
 * @param {any} prepared
 * @returns {void}
 */
function commitMenuNotice(c, pointMenu, prepared) {
  const notice = pointMenu
    ? (pointMenu.notice ? describeCommonNoticeDraw({ text: pointMenu.notice, width: pointMenu.noticeWidth }) : null)
    : prepared.notice;
  if (notice) paintNoticeSurface(c.renderer, notice);
}

/**
 * @param {any} c
 * @param {any} pointMenu
 * @param {any} prepared
 * @param {any} retired
 * @returns {void}
 */
function stampMenuReceipt(c, pointMenu, prepared, retired) {
  const menu = menuBucket(c);
  menu.menuPaintIdentity = retired
    ? { epoch: -1, rev: -1, seq: menu.menuPaintIdentity.seq + 1 }
    : { epoch: pointMenu?.epoch ?? prepared.epoch, rev: pointMenu?.rev ?? prepared.rev, seq: menu.menuPaintIdentity.seq + 1 };
  c?.api?.stampMenuPaintIdentity?.();
}

/**
 * Revalidate menu commit identity immediately before visible writes.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {any} overviewRender
 * @param {any} live
 * @returns {boolean}
 */
function commitMenuIdentityValid(c, prepared, token, overviewRender, live) {
  const expected = overviewRender?.after ?? prepared;
  if ((!live.open && !overviewRender) || live.epoch !== expected.epoch || live.rev !== expected.rev) return false;
  if (overviewRender && (overviewRender.session !== sessionOf(c) || overviewRender.request !== token)) return false;
  // Overview staleness includes the tab: an async tab move must never
  // commit the previous tab's preview under the new tab's receipt.
  if (overviewRender
    ? live.tab !== overviewRender.after.tab
    : prepared.tab !== undefined && live.tab !== prepared.tab) return false;
  const bucket = acquireBucket(c);
  if ((overviewRender ? overviewRender.acquireGen : prepared.acquireGen) !== bucket.menuAcquireGen) return false;
  const head = bucket.menuAcquireQueue.length > 0 ? bucket.menuAcquireQueue[0].itemId : null;
  if (head !== (overviewRender ? overviewRender.acquireHead : prepared.acquireHead)) return false;
  return secondaryBucket(c).secondary === (overviewRender ? overviewRender.secondary : prepared.secondary);
}

/**
 * Overview, acquisition, secondary, notice and receipt tail of a commit.
 * @param {any} c
 * @param {any} prepared
 * @param {any} base
 * @param {any} live
 * @param {any} overviewRender
 * @returns {string}
 */
function commitMenuTail(c, prepared, base, live, overviewRender) {
  const overview = commitOverviewPreview(c, prepared, live, overviewRender);
  if (overview !== 'ok') return overview;
  if (!commitAcquireOverlay(c, base.acquire ?? prepared.acquire)) return 'stale';
  const secondary = commitSecondaryPrepared(c, prepared.secondaryPre);
  if (secondary.status !== 'ok') return secondary.status;
  let secondaryPoint = secondary.secondaryPoint;
  let savedFromPoint = false;
  // QuitMenu_Render checks its point in drawBg, then draws the newly
  // installed SAVING popup in this same Render. Start this one effect
  // after the leaf paint, before composing the common notice.
  if (secondaryPoint?.result.effect?.type === 'quit-save-ack'
    || (secondaryPoint?.result.effect?.type === 'quit-action' && secondaryPoint.result.effect.index === 1)) {
    commitSecondaryRenderPoint(c, secondaryPoint);
    secondaryPoint = null;
    savedFromPoint = true;
  }
  // Common notice paints LAST above its current owner.
  const pointMenu = base.itemPointMenu ?? base.charPointMenu ?? overviewRender?.after
    ?? (savedFromPoint ? nativeMenuOf(c).snapshot() : null);
  commitMenuNotice(c, pointMenu, prepared);
  stageAcceptedOptionsTouch(secondaryPoint, c);
  // Only the complete current owner stamps a receipt.
  c.renderer.present();
  // No retiring overview, ItemMenu or CharSel picture certifies its new owner.
  const retired = Boolean((overviewRender && !overviewRender.sameOwner)
    || (base.itemPoint && !base.itemPoint.sameOwner)
    || (base.charPoint && !base.charPoint.sameOwner));
  stampMenuReceipt(c, retired ? null : pointMenu, prepared, retired);
  commitSecondaryRenderPoint(c, secondaryPoint);
  return 'painted';
}

/**
 * Synchronous composed commit of a preflighted menu frame.
 * @param {any} c
 * @param {any} prepared
 * @param {number} token
 * @param {boolean} [scheduledCursorRender]
 * @returns {string}
 */
export function commitMenuComposition(c, prepared, token, scheduledCursorRender = false) {
  try {
    if (nativeTitleReturnOwnsInputLane(c)) return 'stale';
    // Revalidate immediately before the visible commit: token, opaque
    // menu epoch/revision, acquisition generation + head, secondary identity.
    if (!c?.gate?.isCurrent(token)) return 'stale';
    const live = nativeMenuOf(c).snapshot();
    const overviewRender = prepared.overviewRender;
    if (!commitMenuIdentityValid(c, prepared, token, overviewRender, live)) return 'stale';
    const base = paintMenuBase(c, prepared, token, scheduledCursorRender);
    if (base.status !== 'painted') return base.status;
    return commitMenuTail(c, prepared, base, live, overviewRender);
  } catch (error) {
    // Required-art backstop: clear diagnostic, no painted claim, no
    // receipt; the previous complete frame stands and the next menu
    // transition retries.
    notifyLane(c, `수첩 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return 'failed';
  }
}
