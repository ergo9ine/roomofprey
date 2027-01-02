// @ts-check
/**
 * Canvas pointer routing for the notebook menu.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  NATIVE_MENU,
  inCancel,
  inOverviewContent,
  overviewTabAt,
  popupAt,
  slotAt,
} from '../../presentation/ui/native-menu.js';
import {
  scrollBarHalfRects,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  docOf,
  menuBucket,
  screenOf,
  acquireBucket,
  minimapOf,
  requestOf,
  nativeMenuOf,
  firePatch,
  patchOn,
  packIdOf,
  secondaryBucket,
  OVERVIEW_TAB_ROWS,
  CHOICE_REF_TAB_ROWS,
  requestMenuPaintLane,
  menusSecondaryInternal,
} from './shared.js';
import {
  menuRecipients,
} from './snapshot.js';
import {
  secondaryTouchAt,
  leafTabAt,
  transferRowZone,
} from './secondary-routing.js';
import {
  itemMenuOwnsPoint,
} from './menu-points.js';

/**
 * @param {any} event
 * @returns {boolean}
 */
function plainEnterKey(event) {
  if (!event || event.defaultPrevented) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
  return event.key === 'Enter' || event.code === 'Enter';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function focusedNoticeOkTarget(c, event) {
  if (c?.api?.isEditableKeyTarget?.(event.target)) return false;
  const target = event.target;
  if (!target || target.isConnected !== true || target.disabled) return false;
  const doc = docOf(c);
  if (!doc || target !== doc.activeElement) return false;
  const noticeOk = menuBucket(c).nativeMenuLayer?.querySelector?.('button[data-menu-action="notice-ok"]');
  return target === noticeOk;
}

/**
 * @param {any} c
 * @param {string} noticeKind
 * @returns {boolean}
 */
function ackNoticeContextAllows(c, noticeKind) {
  if (screenOf(c) !== 'game' || !itemMenuOwnsPoint(c)) return false;
  if (acquireBucket(c).menuAcquireQueue.length > 0 || minimapOf(c)?.isOpen()) return false;
  if (!c?.gate?.isCurrent(requestOf(c))) return false;
  return nativeMenuOf(c).snapshot().noticeKind === noticeKind;
}

/**
 * ItemMenu_KeyPressed clears a general notice immediately; Render paints later.
 * @param {any} c
 * @param {any} event
 * @param {string} noticeKind
 * @returns {boolean}
 */
function ackFocusedNoticeEnter(c, event, noticeKind) {
  if (!plainEnterKey(event)) return false;
  if (!ackNoticeContextAllows(c, noticeKind) || !focusedNoticeOkTarget(c, event)) return false;
  // Stop native button activation from converting this key into a queued
  // point. The ordinary onNoticeOk pointer callback stays Render-owned.
  event.preventDefault();
  menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function ackFocusedItemNoticeEnter(c, event) {
  const ack = ackFocusedNoticeEnter(c, event, 'general');
  if (ack) firePatch(c, 'ROP1-B128', 'ackFocusedItemNoticeEnter.general', null);
  return ack;
}

/** Approved ROP1-B128 (S11-01, round 14): focused Enter on the combine
 * instruction only acknowledges/dismisses the popup once; the merge
 * selector remains armed on slot 0 without selecting.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function ackFocusedCombineInstructionEnter(c, event) {
  const ack = ackFocusedNoticeEnter(c, event, 'combine-instruction');
  if (ack) firePatch(c, 'ROP1-B128', 'ackFocusedCombineInstructionEnter.notice', null);
  return ack;
}

/**
 * @param {any} c
 * @param {any} out
 * @param {any} renderContext
 * @returns {void}
 */
function menuEffectForPointer(c, out, renderContext) {
  if (renderContext != null && renderContext === menuBucket(c).admittedCharSelRender) {
    if (out?.effect === 'transfer-confirm') renderContext.confirmMenu = nativeMenuOf(c).snapshot();
    if (out?.effect === 'transfer-cancel' || out?.effect === 'switch-tab') renderContext.reinitializedCharMenu = true;
  }
  menusSecondaryInternal.handleMenuEffect(c, out, renderContext);
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleNoticePointer(c, x, y, menuEffect) {
  // Pending common notices are modal above every leaf, each with its
  // native rule (native-common-notice-contract.md): saving consumes
  // every touch; completed/general notices acknowledge exactly once on
  // ANY delivered game-frame touch (forced -5 before coordinates, no
  // popup-rectangle hit test); per Approved ROP1-B128 (narrowed round 27
  // S11-V01, round 3) the combine instruction closes, then the same touch
  // continues like the APK: cancel soft key cancels, a tab icon switches,
  // another bag cell moves the cursor; only the confirming input (current
  // cell tap) is spent after closing.
  const snap = nativeMenuOf(c).snapshot();
  const noticeKind = snap.noticeKind;
  if (noticeKind === 'save-saving') {
    // Approved ROP1-B25 (S08-V01): the APK queues touch in save step2 and dismisses DONE before render presents it; the port ignores touch during save-saving so DONE requires a new input.
    if (patchOn(c, 'ROP1-B25')) firePatch(c, 'ROP1-B25', 'handleNativeMenuPointer.saveSaving', { x, y });
    return true;
  }
  if (noticeKind === 'save-done' || noticeKind === 'general') {
    // QuitMenu_Render 0x5bbe0 checks latched point in drawBg, calls
    // checkTouchPoint 0x5ba74 -> KeyPressForSave 0x5ba1c -> Select(1) 0x5b958
    // to dismiss completed step1 DONE in Render, not eagerly on tap.
    if (packIdOf(c) === 1 && secondaryBucket(c).secondary?.kind === 'quit' && noticeKind === 'save-done') {
      secondaryTouchAt(c, x, y);
      return true;
    }
    menuEffect(nativeMenuOf(c).confirm());
    return true;
  }
  if (noticeKind !== 'combine-instruction') return false;
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 and
  // round 27 round 3): the correction now covers only the bug's own
  // condition — a confirming input (keyboard OK, or a tap on the
  // already-selected cell slot 0, which Menu_ProcessTouchTable 0x51e88
  // turns into -5 in the APK) closes the instruction and nothing else.
  // Every other tap continues like the APK
  // (ItemMenu_checkTouchPoint 0x4ab74: keyPressPopupMsg(-5) at 0x4abbc,
  // state 2 at 0x4abd4 then MainFrame_checkPointCancel 0x4abfc,
  // GMenuFrame_checkPointGameMenuIcon 0x4ac1c, Menu_ProcessTouchTable
  // 0x4ac44): the cancel soft key cancels the combine in the same tap
  // (-16 -> keyPressed_SelectMerger 0x4b5d8 -> RTGM15 조합 취소! +
  // closeItemPopupList, like one CLR), a tab icon switches the tab, an
  // other bag cell moves the cursor there (merge kept; state 2 arrows
  // already close and move on the keyboard path).
  menuEffect(nativeMenuOf(c).confirm());
  if (inCancel(x, y)) {
    menuEffect(nativeMenuOf(c).cancel());
    return true;
  }
  const atSlot = slotAt(x, y);
  const pack1Solo = packIdOf(c) === 1;
  // The bug's own condition: a tap on the already-selected cell only
  // closes (the APK sent -5 and combined at once). Dead-space taps also
  // just close; their fall-through below finds no control and returns.
  // Pack 1 only: packs 2-6 keep dismiss-only here.
  if (!pack1Solo) return true;
  if (patchOn(c, 'ROP1-B128') && (atSlot < 0 || atSlot === nativeMenuOf(c).snapshot().bagSel)) {
    firePatch(c, 'ROP1-B128', 'handleNativeMenuPointer.combineAck', { atSlot });
    return true;
  }
  return false;
}

/**
 * Inclusive/exclusive point-in-rect test. The APK's MainFrame_isPointInZone
 * 0x4db3c edges are inclusive; Approved ROP1-B136 (S08-01) uses strict upper
 * bounds so a shared row/column belongs to the next zone.
 * @param {number} x
 * @param {number} y
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {boolean} exclusive
 * @returns {boolean}
 */
function pointInRect(x, y, rect, exclusive) {
  const inX = exclusive ? x >= rect.x && x < rect.x + rect.w : x >= rect.x && x <= rect.x + rect.w;
  const inY = exclusive ? y >= rect.y && y < rect.y + rect.h : y >= rect.y && y <= rect.y + rect.h;
  return inX && inY;
}

/**
 * First hit in a native tab strip (`x`/`w` fixed, `y0 + step * row` rows).
 * @param {number} x
 * @param {number} y
 * @param {{x: number, w: number, y0: number, step: number, h: number}} strip
 * @param {readonly number[]} rows
 * @param {boolean} exclusive
 * @returns {number}
 */
function tabStripHit(x, y, strip, rows, exclusive) {
  for (let k = 0; k < rows.length; k += 1) {
    const row = rows[k];
    const rect = { x: strip.x, y: strip.y0 + strip.step * row, w: strip.w, h: strip.h };
    if (pointInRect(x, y, rect, exclusive)) return row;
  }
  return -1;
}

/**
 * Overview tab-icon hit. Approved ROP1-B136 selects the edge ownership;
 * Approved ROP1-B165 (S10-03, Pack 1 only) lets the choice-reference overview
 * use the ordinary 30x22 zones for tabs 1/2 instead of the APK 15x15 leaf
 * strip (`GMenuFrame_checkTouchPoint` 0x3b39c..0x3b3e0 ->
 * `MainFrame_checkPointSelectList` 0x4dd04 13,95,15,15,22,5).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {boolean} choiceRef
 * @param {number} packId
 * @returns {number}
 */
function overviewTabHit(c, x, y, choiceRef, packId) {
  const exclusive = patchOn(c, 'ROP1-B136');
  const grownChoiceTabs = patchOn(c, 'ROP1-B165') && packId === 1;
  if (!choiceRef) {
    if (exclusive) return overviewTabAt(x, y, false, packId);
    return tabStripHit(x, y, NATIVE_MENU.overviewTabTouch, OVERVIEW_TAB_ROWS, false);
  }
  if (grownChoiceTabs && exclusive) return overviewTabAt(x, y, true, packId);
  const strip = grownChoiceTabs ? NATIVE_MENU.overviewTabTouch : NATIVE_MENU.leafTabTouch;
  return tabStripHit(x, y, strip, CHOICE_REF_TAB_ROWS, exclusive);
}

/**
 * Overview preview/note hit. Approved ROP1-B136 selects strict upper bounds;
 * otherwise the native inclusive 130x130 `GMenuFrame_checkPointGameMenuNote`
 * 0x3a914 target (or the Approved ROP1-B216 per-tab union) is tested.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {number|null} previewTab
 * @returns {boolean}
 */
function overviewBodyHit(c, x, y, previewTab) {
  if (patchOn(c, 'ROP1-B136')) return inOverviewContent(x, y, /** @type {any} */ (previewTab));
  const rect = (Number.isInteger(previewTab) && (/** @type {any} */ (previewTab)) >= 0 && NATIVE_MENU.overviewContentRects[(/** @type {any} */ (previewTab))])
    || NATIVE_MENU.overviewContent;
  return pointInRect(x, y, rect, false);
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {any} snap
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleOverviewPointer(c, x, y, snap, menuEffect) {
  const packId = packIdOf(c);
  const tab = overviewTabHit(c, x, y, snap.choiceRef === true, packId);
  if (tab >= 0) {
    menuEffect(nativeMenuOf(c).touchTab(tab));
    return true;
  }
  // Approved ROP1-B216 (S05-T09): Pack 1 passes the visible preview tab so
  // the target includes the drawn bag/character/keyword edge; packs 2-6 and
  // the choice-reference branch keep the native note rectangle.
  const previewTab = patchOn(c, 'ROP1-B216') && packId === 1 ? snap.tab : null;
  const choiceRefAllowed = snap.choiceRef !== true || (patchOn(c, 'ROP1-B165') && packId === 1);
  if (choiceRefAllowed && overviewBodyHit(c, x, y, previewTab)) {
    // Approved ROP1-B165 (S10-03, Pack 1 only): the APK's choice-reference
    // branch never tests the 130x130 preview page (GMenuFrame_checkTouchPoint
    // 0x3b39c..0x3b3e0 skips GMenuFrame_checkPointGameMenuNote 0x3a914),
    // so a page tap is dead there; the improved Pack-1 port accepts it for
    // the enabled tabs 1/2 exactly like OK (confirm() keeps 0/3/4 inert).
    // Packs 2-6 keep the APK's inert page.
    // Approved ROP1-B147 (S08-01): the APK's note hit returns without MainFrame_initTouchPoint, so the same tap is handled again by the char tab's scroll halves and moves the tab highlight; the port handles the tap once.
    menuEffect(nativeMenuOf(c).confirm());
    if (patchOn(c, 'ROP1-B147')) {
      firePatch(c, 'ROP1-B147', 'handleNativeMenuPointer.noteOnce', { x, y });
      return true;
    }
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleLeafTabPointer(c, x, y, menuEffect) {
  const snap = nativeMenuOf(c).snapshot();
  // Leaf tab-icon strip switches tabs back to overview — never while
  // the action popup owns input (ItemMenu_checkTouchPoint 0x4ab74
  // routes substate 1 straight to ItemPopupList_checkTouchPoint 0x4b93c).
  // Approved ROP1-B136 (S08-01): strict upper bounds on the icon list.
  // Approved ROP1-B209 (S05-T01): Pack 1 accepts the grown Keywords/Options
  // leaf zones.
  if (snap.popupOpen) return false;
  const tab = leafTabAt(c, x, y);
  if (tab < 0) return false;
  menuEffect(nativeMenuOf(c).touchTab(tab));
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {any} snap
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handleTransferPointer(c, x, y, snap, menuEffect) {
  const pack1 = packIdOf(c) === 1;
  const zone = transferRowZone(c);
  // Approved ROP1-B136 (S08-01): strict upper bounds on the native rows.
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 uses the
  // composite CharMenu row (x68..170, rowY-4..rowY+15) ahead of the
  // scrollbar halves; packs 2-6 keep the 92x11 row.
  // Approved ROP1-B221 (S12-V01, round 22): Menu_ProcessTouchListPage
  // 0x51b8c..0x51c04 installs a zone only for the rows that exist on the
  // current page (getLinePerPage); an empty slot on the last page has no
  // row zone, so a press beside it falls through to MainFrame_checkScrollBar
  // (CharMenu_checkTouchPoint 0x2f654 -> 0x2f67c). Pack 1 tests only the
  // drawn recipients (the same list touchTransfer validates); packs 2-6
  // keep the native all-five-slot loop.
  const exclusive = patchOn(c, 'ROP1-B136');
  const inX = exclusive ? x >= zone.x && x < zone.x + zone.w : x >= zone.x && x <= zone.x + zone.w;
  const rowSlots = pack1 && patchOn(c, 'ROP1-B221') && typeof nativeMenuOf(c).transferRowsOnPage === 'function'
    ? nativeMenuOf(c).transferRowsOnPage()
    : 5;
  if (inX) {
    for (let r = 0; r < rowSlots; r += 1) {
      const top = 120 + 21 * r + zone.dy;
      const inY = exclusive ? y >= top && y < top + zone.h : y >= top && y <= top + zone.h;
      if (inY) {
        menuEffect(nativeMenuOf(c).touchTransfer(snap.transferPage * 5 + r));
        return true;
      }
    }
  }
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port requires pageCount > 1.
  const transferPages = typeof nativeMenuOf(c).transferPageCount === 'function'
    ? nativeMenuOf(c).transferPageCount()
    : Math.max(1, Math.ceil(menuRecipients(c).length / 5));
  if (patchOn(c, 'ROP1-B105') && transferPages <= 1) return true;
  // Approved ROP1-B210 (S05-T03): Pack 1 extends the lower half over the
  // drawn down arrow; packs 2-6 keep the native half.
  const halves = scrollBarHalfRects(175, 117, 88, /** @type {any} */ (pack1 && patchOn(c, 'ROP1-B210') ? 117 : null));
  /**
   * @param {any} half
   * @returns {boolean}
   */
  const inHalf = (half) => {
    const hitX = exclusive ? x >= half.x && x < half.x + half.w : x >= half.x && x <= half.x + half.w;
    const hitY = exclusive ? y >= half.y && y < half.y + half.h : y >= half.y && y <= half.y + half.h;
    return hitX && hitY;
  };
  // Approved ROP1-B136 (S08-01): strict upper bounds; the shared edge is DOWN.
  if (inHalf(halves.up)) {
    nativeMenuOf(c).move('up');
    requestMenuPaintLane(c, requestOf(c));
    return true;
  }
  if (inHalf(halves.down)) {
    nativeMenuOf(c).move('down');
    requestMenuPaintLane(c, requestOf(c));
    return true;
  }
  return true;
}

/**
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {(out: any) => void} menuEffect
 * @returns {boolean}
 */
function handlePopupPointer(c, x, y, menuEffect) {
  // Approved ROP1-B217 (S05-T10): Pack 1 uses the label/underline union;
  // packs 2-6 keep the native 26x11 label rectangle.
  const idx = popupAt(x, y, /** @type {any} */ (patchOn(c, 'ROP1-B217') ? packIdOf(c) : null));
  if (idx >= 0) {
    menuEffect(nativeMenuOf(c).touchPopup(idx));
    return true;
  }
  return true;
}

/**
 * Canvas pointer routing while the notebook owns input. Hit order:
 * cancel -> overview tabs/content -> leaf tab icons -> transfer rows ->
 * popup labels -> bag slots. Consumes the event.
 * @param {any} c
 * @param {any} logical
 * @param {any} [renderContext]
 * @returns {boolean}
 */
export function handleNativeMenuPointer(c, logical, renderContext = null) {
  const menuEffect = /** @param {any} out @returns {any} */ (out) => menuEffectForPointer(c, out, renderContext);
  const x = logical.x;
  const y = logical.y;
  // Menu-owned acquisition queue: native ItemMenu_checkTouchPoint forces
  // OK before any slot/cancel coordinate check, so ANY delivered logical
  // game-canvas touch acknowledges exactly one current output.
  if (acquireBucket(c).menuAcquireQueue.length > 0) {
    c?.api?.ackMenuAcquire?.();
    return true;
  }
  if (handleNoticePointer(c, x, y, menuEffect)) return true;
  if (secondaryBucket(c).secondary) {
    secondaryTouchAt(c, x, y);
    return true;
  }
  if (inCancel(x, y)) {
    menuEffect(nativeMenuOf(c).cancel());
    return true;
  }
  const snap = nativeMenuOf(c).snapshot();
  if (!snap.leaf) {
    handleOverviewPointer(c, x, y, snap, menuEffect);
    return true;
  }
  if (handleLeafTabPointer(c, x, y, menuEffect)) return true;
  if (menuBucket(c).transferDraft !== null) return handleTransferPointer(c, x, y, snap, menuEffect);
  if (snap.popupOpen) return handlePopupPointer(c, x, y, menuEffect);
  const slot = slotAt(x, y);
  if (slot >= 0) menuEffect(nativeMenuOf(c).touchSlot(slot));
  return true;
}

// Late-bound hub registrations (see shared.js).
menusSecondaryInternal.handleNativeMenuPointer = handleNativeMenuPointer;

