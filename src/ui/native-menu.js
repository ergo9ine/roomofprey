/**
 * Original modal in-game notebook menu owner (first slice, repaired).
 *
 * Contract: `.analysis/opencode/native-menu-contract.md` (240x400 logical
 * px) with the action-confirm/useData corrections from
 * `native-menu-functional-review.md` (ItemPopupList_select 0x4b784 calls
 * GameData_initUseData 0x3c298 before the action jump table; transfer-open
 * stores type/slot with actor -1 via ItemPopupList_setUseItem 0x4b3bc).
 *
 * Flow: modal notebook OVERVIEW (all tabs, including item tab0) ->
 * 15-slot item bag -> 2x2 action popup -> transfer character chooser ->
 * same room. Opening or switching tabs never enters a leaf; only OK
 * confirms into one. The owner holds presentation/menu state, geometry
 * and input routing only; VM mutation happens in host facade adapters.
 *
 * Browser-safe: no DOM at import time; DOM work stays in
 * mountNativeMenuLayer with an injected document.
 */
import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';
import { scrollBarHalfRects } from './native-secondary-menu.js';
import { logicalPointForEvent } from './native-overlay-scale.js';

// A menu Render replaces its buttons while a physical press can still be held.
const menuPressedPoints = new WeakMap();

export const NATIVE_MENU = {
  logical: { w: 240, h: 400 },
  note: { sprite: 's/RCNO', images: 's/RMNO', seq: 0, frame: 0, direction: 1, originX: 82, originY: 166 },
  dimmer: { alpha: 200 / 255 },
  tabs: { count: 5, iconX: 19, iconY0: 101, iconStep: 22, markerX: 17, markerY0: 97, titleX: 179, titleY: 89 },
  overviewTabTouch: { x: 4, w: 30, y0: 91, step: 22, h: 22 },
  leafTabTouch: { x: 13, w: 15, y0: 95, step: 22, h: 15 },
  /** Native leaf-strip rectangles (GMenuFrame_checkPointGameMenuIcon 0x3b2c8). */
  leafTabZones: [
    { x: 13, y: 95, w: 15, h: 15 },
    { x: 13, y: 117, w: 15, h: 15 },
    { x: 13, y: 139, w: 15, h: 15 },
    { x: 13, y: 161, w: 15, h: 15 },
    { x: 13, y: 183, w: 15, h: 15 },
  ],
  /** Approved ROP1-B209 (S05-T01): Pack 1 unions the drawn icon art (tabs 2/3). */
  leafTabZonesPack1: [
    { x: 13, y: 95, w: 15, h: 15 },
    { x: 13, y: 117, w: 15, h: 15 },
    { x: 13, y: 138, w: 15, h: 16 },
    { x: 12, y: 161, w: 16, h: 15 },
    { x: 13, y: 183, w: 15, h: 15 },
  ],
  overviewContent: { x: 67, y: 120, w: 130, h: 130 },
  /** Approved ROP1-B216 (S05-T09): per-preview union of the native 130x130
   * note target (GMenuFrame_checkPointGameMenuNote 0x3a914) and the drawn
   * preview edges; null keeps the native rectangle. */
  overviewContentRects: [
    { x: 63, y: 120, w: 134, h: 130 },
    { x: 67, y: 116, w: 130, h: 134 },
    { x: 64, y: 116, w: 133, h: 134 },
    null,
    null,
  ],
  cancelIcon: { record: 'c/RPT1', child: 9, x: 240, y: 400, w: 20, h: 20 },
  cancelTouch: { x: 188, y: 368, w: 50, h: 30 },
  bag: { cols: 5, rows: 3, count: 15, x0: 63, y0: 124, step: 22, touch: 19, nameX: 66, nameY: 209, nameCX: 117, nameCY: 214 },
  descFrame: { x: 1, y: 323, w: 238, h: 57 },
  descText: { x: 11, y: 332, w: 218 },
  popup: { x: 76, y: 177, w: 88, h: 46, cols: 2, rows: 2, shadowFrom: 77, shadowTo: 162, shadowY: 223 },
  // Approved ROP1-B217 (S05-T10): ItemPopupList_checkTouchPoint 0x4ba14
  // tests 26x11 at (85+44c,185+19r), but drawItemPopupList 0x4bc40..0x4bc5c
  // paints the selected p/RMGM[3] 36x6 underline at (98+44c,196+19r) anchor
  // 0x11, i.e. x 80+44c..115+44c, y 196+19r..201+19r. Pack 1 uses the union
  // of the label target and the complete underline; the four popup actions
  // never overlap each other. Packs 2-6 keep the native label rectangles.
  popupLabels: [
    { textId: 7, cx: 98, top: 185, rect: { x: 80, y: 185, w: 36, h: 17 }, nativeRect: { x: 85, y: 185, w: 26, h: 11 } },
    { textId: 8, cx: 142, top: 185, rect: { x: 124, y: 185, w: 36, h: 17 }, nativeRect: { x: 129, y: 185, w: 26, h: 11 } },
    { textId: 9, cx: 98, top: 204, rect: { x: 80, y: 204, w: 36, h: 17 }, nativeRect: { x: 85, y: 204, w: 26, h: 11 } },
    { textId: 10, cx: 142, top: 204, rect: { x: 124, y: 204, w: 36, h: 17 }, nativeRect: { x: 129, y: 204, w: 26, h: 11 } },
  ],
  transfer: { x: 68, y0: 120, step: 21, rowsPerPage: 5, nameX: 68, skillX: 128, sexX: 108, sexDY: 5, underlineX: 86, underlineDY: 10, touchW: 92, touchH: 11, scrollX: 175, scrollY: 117, scrollLen: 88 },
  quit: { x: 67, y0: 120, step: 20, rows: 4, textIds: [0, 1, 2, 3], underlineDY: 10, touchW: 50, touchH: 18 },
  /** Linked-text IDs reused by first-slice notices (t/RTGM bank 0). */
  textIds: {
    emptySlot: 5, bagName: 6,
    disasmOk: 11, combineOk: 12, combineFail: 13,
    combinePick: 14, combineCancel: 15, combineImpossible: 16, disasmImpossible: 17,
  },
};

export function slotPos(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) throw new RangeError(`native-menu: bad slot ${String(slot)}`);
  return { x: NATIVE_MENU.bag.x0 + 22 * (slot % 5), y: NATIVE_MENU.bag.y0 + 22 * Math.floor(slot / 5) };
}

// Approved ROP1-B136 (S08-01): native MainFrame_isPointInZone 0x4db3c
// accepts both edges; the port uses strict upper bounds so menu zones
// match their drawn art.
export function slotAt(x, y) {
  for (let s = 0; s < 15; s++) {
    const p = slotPos(s);
    if (x >= p.x && x < p.x + NATIVE_MENU.bag.touch && y >= p.y && y < p.y + NATIVE_MENU.bag.touch) return s;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds (MainFrame_isPointInZone 0x4db3c).
// Approved ROP1-B217 (S05-T10): Pack 1 uses the composite label/underline
// rectangle; packs 2-6 keep the native 26x11 label rectangle.
export function popupAt(x, y, packId = null) {
  for (let i = 0; i < 4; i++) {
    const r = packId === 1 ? NATIVE_MENU.popupLabels[i].rect : NATIVE_MENU.popupLabels[i].nativeRect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds (MainFrame_isPointInZone 0x4db3c).
export function transferRowAt(y, packId = null) {
  for (let r = 0; r < 5; r++) {
    const zone = transferRowZone(r, packId);
    if (y >= zone.y && y < zone.y + zone.h) return r;
  }
  return -1;
}

/**
 * Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): the transfer chooser
 * uses the same CharMenu_drawChar/CharMenu_drawBg composite as the ordinary
 * character list (sex 5x9 at 108,rowY+5; selected 36x6 underline x68..103 at
 * rowY+10..+15; job label ink to x170). Pack 1: x68..170 (103) by
 * rowY-4..rowY+15 (20). Packs 2-6 keep the native 92x11 row.
 */
export function transferRowZone(r, packId = null) {
  if (!Number.isInteger(r) || r < 0 || r >= 5) throw new RangeError(`native-menu: bad transfer row ${String(r)}`);
  const y = NATIVE_MENU.transfer.y0 + NATIVE_MENU.transfer.step * r;
  if (packId === 1) return Object.freeze({ x: NATIVE_MENU.transfer.x, y: y - 4, w: 103, h: 20 });
  return Object.freeze({ x: NATIVE_MENU.transfer.x, y, w: NATIVE_MENU.transfer.touchW, h: NATIVE_MENU.transfer.touchH });
}

// Approved ROP1-B209 (S05-T01): the leaf strip keeps the native 15x15 zones
// at x13,y95+22t (GMenuFrame_checkPointGameMenuIcon 0x3b2c8 ->
// MainFrame_checkPointSelectList 0x4dd04 13,iconY-6,15,15,22,5), but
// GMenuFrame_drawNoteBg 0x3ade0 centres p/RMNI child2 (10x14) at 19,145 and
// child3 (14x13) at 19,167: the drawn top row y138 of the Keywords icon and
// the drawn left column x12 of the Options icon fall outside. Pack 1 grows
// exactly those two zones to the union with the drawn art (never shrinks);
// tabs 0/1/4 and packs 2-6 keep the native 15x15 strip.
export function leafTabZone(tab, packId = 1) {
  if (!Number.isInteger(tab) || tab < 0 || tab >= 5) throw new RangeError(`native-menu: bad leaf tab ${String(tab)}`);
  const zones = packId === 1 ? NATIVE_MENU.leafTabZonesPack1 : NATIVE_MENU.leafTabZones;
  return zones[tab];
}

// Approved ROP1-B136 (S08-01): strict upper bounds on the leaf strip.
// Shared row remains first-hit; Approved ROP1-B209 (S05-T01) grows the two
// leaf zones named above for Pack 1 only.
export function leafTabAt(x, y, packId = 1) {
  for (let i = 0; i < 5; i++) {
    const t = leafTabZone(i, packId);
    if (x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; the shared row of two
// adjacent icons now belongs to the next icon (GMenuFrame_checkTouchPoint
// 0x3b368 -> Menu_ProcessTouchMenuList 0x51c64, first hit wins).
// Approved ROP1-B165 (S10-03, Pack 1 only): the choice-reference overview
// paints the ordinary 30x22 icon list and 130x130 preview (GMenuFrame_Render
// 0x3b484) but the APK only tests the 15x15 leaf strip
// (GMenuFrame_checkTouchPoint 0x3b39c..0x3b3e0 -> MainFrame_checkPointSelectList
// 0x4dd04 13,95,15,15,22,5); the improved Pack-1 port accepts the ordinary
// overview tab zones for tabs 1/2. Packs 2-6 keep the old leaf strip.
export function overviewTabAt(x, y, choiceRef = false, packId = 1) {
  for (let i = 0; i < 5; i++) {
    // GMenuFrame_checkTouchPoint 0x3b39c..0x3b3e0 accepts only rows 1/2
    // during a choice (bag0/options3/quit4 stay locked either way).
    if (choiceRef && i !== 1 && i !== 2) continue;
    const t = choiceRef && packId !== 1 ? NATIVE_MENU.leafTabTouch : NATIVE_MENU.overviewTabTouch;
    if (x >= t.x && x < t.x + t.w && y >= t.y0 + 22 * i && y < t.y0 + 22 * i + t.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; MainFrame_checkPointCancel
// 0x4dc94 declares the native 50x30 zone (188,368).
export function inCancel(x, y) {
  const c = NATIVE_MENU.cancelTouch;
  return x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; GMenuFrame_checkPointGameMenuNote
// 0x3a914 declares the native 0x82 x 0x82 note zone.
// Approved ROP1-B147 (S08-01): the APK's unreset note-hit point is handled again by the char tab's scroll halves and moves the tab highlight; the port handles the note hit once.
// Approved ROP1-B216 (S05-T09): the app draws the bag / character / keyword
// previews from origins that reach left of / above the native note target
// (ItemMenu_drawBg 0x4afb0 boxes at 63,124; CharMenu_drawChar sex at 103,116;
// KeywordMenu_drawTab icons at 98,116 and base icons at 66,138). Pack 1
// passes the visible tab and uses the union with those drawn edges; the
// no-argument default keeps the native rectangle for packs 2-6 and for
// callers that do not know the preview tab.
export function overviewContentRect(tab = null) {
  if (Number.isInteger(tab) && tab >= 0 && tab < NATIVE_MENU.overviewContentRects.length) {
    return NATIVE_MENU.overviewContentRects[tab] ?? NATIVE_MENU.overviewContent;
  }
  return NATIVE_MENU.overviewContent;
}

export function inOverviewContent(x, y, tab = null) {
  const c = overviewContentRect(tab);
  return x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h;
}

/** Native empty slot: trailing -1 sentinels as well as host null holes. */
export function isEmptyType(type) {
  return type === null || type === undefined || type === -1;
}

/** Valid common-notice acknowledgment kinds (see showNotice). */
export const NOTICE_KINDS = Object.freeze(['general', 'save-saving', 'save-done', 'combine-instruction']);
function assertNoticeKind(kind) {
  if (!NOTICE_KINDS.includes(kind)) throw new RangeError(`native-menu: bad notice kind ${String(kind)}`);
}
/**
 * Proven caller widths for a notice (bank/id/kind intent, never guessed
 * from text): save/delete family 80, combine instruction 116. Bank0/id14
 * (combine instruction, 116) and bank1/id14 (fresh-delete notice, 80)
 * collide by id alone, so the width rides the kind intent explicitly.
 */
export const NOTICE_WIDTHS = Object.freeze([80, 116]);
function assertNoticeWidth(width) {
  if (width !== 80 && width !== 116) {
    throw new RangeError(`native-menu: proven notice width 80/116 required, got ${String(width)}`);
  }
}

/**
 * Pure adapter planner: maps one owner intent to the exact facade call,
 * tuple clears, notice IDs and merge exits the host must execute.
 *
 * Source basis (functional review, native ARM):
 * - Every confirmed action first clears the whole tuple
 *   (`ItemPopupList_select` 0x4b784 -> `GameData_initUseData` 0x3c298).
 * - Combine arm enters merge with the RTGM14 instruction; failure shows
 *   RTGM16 and exits merge (`onMsgFailMerge` 0x4b494, `closeItemPopupList`
 *   0x4b48c); cancel shows RTGM15 and exits merge (0x4b620..634).
 * - Disassemble clears before AND after processing, including failure;
 *   failure shows RTGM17.
 * - Transfer open stores type/slot with actor -1
 *   (`ItemPopupList_setUseItem` 0x4b3bc); cancel retains [type,slot,-1].
 *
 * Returns a descriptor; the host executor performs the calls. Pure and
 * fully unit-testable without a session.
 */
export function resolveMenuAction(result, ctx = {}) {
  const T = NATIVE_MENU.textIds;
  if (!result || typeof result.effect !== 'string') return { op: 'none' };
  switch (result.effect) {
    case 'use':
      return { op: 'facade', facade: 'pickUseSlot', args: [result.slot], closeMenu: true };
    case 'combine-arm':
      return {
        op: 'facade', facade: 'armCombineSlot', args: [result.slot],
        mergeFirst: result.slot, selectSlot: 0, noticeId: T.combinePick,
      };
    case 'combine-confirm': {
      const first = ctx.combineFirst ?? null;
      if (first === null || first === undefined) return { op: 'none' };
      return {
        op: 'facade', facade: 'combineItems', args: [first, result.secondSlot],
        clearAfter: true, exitMerge: true, selectLast: true,
        okHeadingId: T.combineOk, failNoticeId: T.combineImpossible,
      };
    }
    case 'combine-cancel':
      return { op: 'notice-exit-merge', noticeId: T.combineCancel };
    case 'disassemble':
      return {
        op: 'facade', facade: 'disassembleItem', args: [result.slot],
        clearBefore: true, clearAfter: true, selectLast: true,
        okHeadingId: T.disasmOk, failNoticeId: T.disasmImpossible, queueOutputs: true,
      };
    case 'transfer-open':
      return { op: 'facade', facade: 'openTransferSlot', args: [result.slot], draftSlot: result.slot };
    case 'transfer-cancel':
      // CharSelMenu cancel path (0x2fbb8..d4): the APK adds no initUseData
      // and keeps the [type,slot,-1] tuple from transfer-open. Approved
      // ROP1-B166 (S12-02) restores the pre-전달 tuple instead.
      return { op: 'retain' };
    case 'transfer-confirm':
      return { op: 'facade', facade: 'transferItemTo', useDraftSlot: true, row: result.row, closeMenu: true };
    case 'transfer-disabled':
      return { op: 'notify-transfer-empty' };
    case 'open-chars-fallback':
      return { op: 'fallback-panel', panel: 'chars' };
    case 'open-keywords-fallback':
      return { op: 'fallback-panel', panel: 'keywords' };
    case 'open-saves-fallback':
      return { op: 'fallback-panel', panel: 'saves' };
    case 'tab-option-info':
      return { op: 'option-info' };
    default:
      // enter-bag/open-popup/close-popup/to-overview/close-menu/select-*
      // /dismiss-notice/none: the owner already mutated; host just syncs.
      return { op: 'sync' };
  }
}

/**
 * Queued menu-intent ownership gate (same-session close/reopen and
 * selection races). Entries captured {session, epoch, rev} at confirm
 * time commit only while the session identity, menu epoch AND revision
 * are unchanged: a close/reopen cycle, a selection move or a cancel
 * invalidates the stale intent so it can neither mutate nor close a new
 * menu owner, while an unchanged current action commits exactly once.
 * Non-menu entries always pass. Pure.
 */
export function menuQueueEntryValid(entry, session, epoch, rev) {
  if (!entry || !entry.menuOwned) return true;
  if (entry.session !== session) return false;
  if (entry.epoch !== epoch) return false;
  return entry.rev === rev;
}

/**
 * Exclusive menu owner. Host supplies snapshot/catalog accessors plus
 * facade intents; the owner never touches the VM directly.
 *
 * State: closed | overview(tab) | bag(grid/popup/merge/transfer/notice).
 * Overview always comes first and persists across tab selection until OK.
 * select-then-confirm everywhere; wrap modulo; nested cancel chain:
 * notice -> prior leaf -> popup cancel -> grid -> overview -> room.
 * `rev` bumps on every selection-affecting mutation so a delayed paint
 * can stage the latest revision; `epoch` marks open/close generations.
 */
function createMenuState() {
  return {
    open: false,
    tab: 0,
    leaf: false,
    bagSel: 0,
    popupOpen: false,
    popupSel: 0,
    mergeFirst: null,
    transferPage: 0,
    transferSel: 0,
    choiceRef: false,
    notice: null,
    noticeQueue: [],
    noticeReturn: null,
    noticeKind: null,
    noticeWidth: null,
    timerWasRunning: false,
    epoch: 0,
    rev: 0,
  };
}

function menuSnapshot(state) {
  return { ...state, noticeQueue: [...state.noticeQueue] };
}

function menuRecipients(host) {
  try {
    return host.getTransferRecipients?.() ?? [];
  } catch { return []; }
}

function menuPack1(host) {
  return host.isPack1?.() === true;
}

// Approved ROP1-B29 (S11-01): the APK latches transfer disabled on a
// zero-recipient popup open and has no arm that clears it; the port
// recomputes the latch on every popup open under the active policy.
function menuApplyTransferLatch(ctx) {
  if (!menuPack1(ctx.host)) return;
  const count = menuRecipients(ctx.host).length;
  if (!ctx.patchPolicy.isEnabled('ROP1-B29')) {
    if (count === 0) ctx.transferLatch = true;
    return;
  }
  if (ctx.transferLatch && count > 0) {
    ctx.patchPolicy.patchFired({
      id: 'ROP1-B29',
      site: 'native-menu.confirm.itemPopupOpen',
      detail: { recipients: count, clearedLatch: true },
    });
  }
  ctx.transferLatch = count === 0;
}

function menuLatchActive(ctx) {
  return ctx.transferLatch === true && menuPack1(ctx.host);
}

function menuTransferPageCount(ctx) {
  return Math.max(1, Math.ceil(menuRecipients(ctx.host).length / 5));
}

// Approved ROP1-B221 (S12-V01, round 22): CharMenu_checkTouchPoint
// 0x2f654 -> Menu_ProcessTouchListPage 0x51b8c installs row zones only for
// getLinePerPage(menu, curPage) recipients; empty slots on the last page
// have no zone and the press falls through to MainFrame_checkScrollBar.
function menuTransferRowsOnPage(ctx) {
  const start = ctx.state.transferPage * 5;
  return Math.max(0, Math.min(5, menuRecipients(ctx.host).length - start));
}

function menuInventorySlots(host) {
  const snap = typeof host.getSnapshot === 'function' ? host.getSnapshot() : null;
  return Array.isArray(snap?.inventory) ? snap.inventory : [];
}

function menuOccupied(host, slot) {
  const slots = menuInventorySlots(host);
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) return false;
  // Trailing slots past the compact host array are native -1 empties.
  if (slot >= slots.length) return false;
  return !isEmptyType(slots[slot]);
}

function menuBump(state) {
  state.rev += 1;
}

function menuOpen(ctx, tab = 0, { timerRunning = false, choiceRef = false } = {}) {
  const state = ctx.state;
  if (state.open) return menuSnapshot(state);
  state.open = true;
  state.epoch += 1;
  state.choiceRef = choiceRef === true;
  if (state.choiceRef) {
    // Original choice reference entry: only character1/keyword2 exist.
    // CLR/7 arrive on tab 1, 9 on tab 2; anything else coerces to 1.
    state.tab = tab === 2 ? 2 : 1;
  } else {
    state.tab = Number.isInteger(tab) && tab >= 0 && tab < 5 ? tab : 0;
  }
  // Native GMenuFrame_OnMsgGameMenu installs the OVERVIEW callback;
  // no tab enters its leaf until OK confirms it.
  state.leaf = false;
  state.bagSel = 0;
  state.popupOpen = false;
  state.popupSel = 0;
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine ingredient on menu initialize; the port clears it.
  state.mergeFirst = null;
  state.transferPage = 0;
  state.transferSel = 0;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  state.timerWasRunning = timerRunning === true;
  menuBump(state);
  ctx.host.onOpen?.({ ...state });
  return menuSnapshot(state);
}

function menuClose(ctx, restore = true) {
  const state = ctx.state;
  if (!state.open) return menuSnapshot(state);
  state.open = false;
  state.choiceRef = false;
  state.leaf = false;
  state.popupOpen = false;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine ingredient on menu finalize; the port clears it.
  state.mergeFirst = null;
  state.epoch += 1;
  menuBump(state);
  if (restore) ctx.host.onClose?.({ ...state });
  return menuSnapshot(state);
}

/**
 * Side-effect-free tab-availability query for host pre-checks (final D
 * integration gate): in choice reference mode only icons 1/2 may open —
 * forbidden tabs 0/3/4 must be rejected BEFORE any secondary
 * teardown/reset. Outside an open reference menu everything is allowed.
 */
function menuTabAvailable(ctx, tab) {
  const state = ctx.state;
  if (state.open !== true || state.choiceRef !== true) return true;
  return tab === 1 || tab === 2;
}

function menuSelectTab(ctx, tab) {
  const state = ctx.state;
  if (state.choiceRef === true && tab !== 1 && tab !== 2) return menuSnapshot(state);
  state.tab = ((tab % 5) + 5) % 5;
  // Switching a tab returns to its overview; leaf detail for the old
  // tab is left behind, never double-activated with the new one.
  state.leaf = false;
  state.popupOpen = false;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  // Keyboard selectTab keeps pack 1's armed ingredient. Packs 2-6 clear it here.
  // Pointer tab changes clear pack 1 in touchTab (Approved ROP1-B32).
  if (!menuPack1(ctx.host)) state.mergeFirst = null;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveBag(ctx, delta) {
  const state = ctx.state;
  state.bagSel = (((state.bagSel + delta) % 15) + 15) % 15;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMovePopup(ctx, delta) {
  const state = ctx.state;
  state.popupSel = (((state.popupSel + delta) % 4) + 4) % 4;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveTransfer(ctx, delta) {
  const state = ctx.state;
  const list = menuRecipients(ctx.host);
  if (list.length === 0) return menuSnapshot(state);
  const abs = state.transferPage * 5 + state.transferSel + delta;
  const wrapped = ((abs % list.length) + list.length) % list.length;
  state.transferPage = Math.floor(wrapped / 5);
  state.transferSel = wrapped % 5;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveOverview(ctx, dir) {
  const state = ctx.state;
  if (menuPack1(ctx.host) && state.tab === 0 && (dir === 'up' || dir === 'down')) {
    // GMenuFrame_KeyPressed 0x3b184..0x3b188 initializes the OLD
    // tab; ItemMenu_InitTemp 0x4ab1c clears its active merge state.
    state.mergeFirst = null;
    ctx.host.onItemInitTemp?.();
  }
  // Overview tab list is vertical: up/down move the tab selection.
  // Choice reference overview toggles only 1<->2 (EventMgr_isSelectPopup
  // gate in GMenuFrame_KeyPressed 0x3b18c..1a8); bag0/options3/quit4
  // are unreachable there.
  if (state.choiceRef === true) {
    if (dir === 'up' || dir === 'down') menuSelectTab(ctx, state.tab === 1 ? 2 : 1);
    return;
  }
  if (dir === 'up') menuSelectTab(ctx, state.tab - 1);
  else if (dir === 'down') menuSelectTab(ctx, state.tab + 1);
}

function menuMovePopupDir(ctx, dir) {
  if (dir === 'left') menuMovePopup(ctx, -1);
  else if (dir === 'right') menuMovePopup(ctx, 1);
  else if (dir === 'up') menuMovePopup(ctx, -2);
  else if (dir === 'down') menuMovePopup(ctx, 2);
}

function menuMoveTransferDir(ctx, dir) {
  if (dir === 'up') menuMoveTransfer(ctx, -1);
  else if (dir === 'down') menuMoveTransfer(ctx, 1);
}

function menuMoveBagDir(ctx, dir) {
  if (dir === 'left') menuMoveBag(ctx, -1);
  else if (dir === 'right') menuMoveBag(ctx, 1);
  else if (dir === 'up') menuMoveBag(ctx, -5);
  else if (dir === 'down') menuMoveBag(ctx, 5);
}

function menuMove(ctx, dir) {
  const state = ctx.state;
  if (!state.open) return menuSnapshot(state);
  if (state.notice) return menuSnapshot(state);
  if (!state.leaf) menuMoveOverview(ctx, dir);
  else if (state.popupOpen) menuMovePopupDir(ctx, dir);
  else if (menuIsTransfer(ctx)) menuMoveTransferDir(ctx, dir);
  else menuMoveBagDir(ctx, dir);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

function menuIsTransfer(ctx) {
  const state = ctx.state;
  return state.tab === 0 && state.leaf && ctx.host.transferDraft?.() != null;
}

function menuInMerge(ctx) {
  const state = ctx.state;
  return state.tab === 0 && state.leaf && state.mergeFirst !== null;
}

function menuConfirm(ctx) {
  const state = ctx.state;
  if (!state.open) return { effect: 'none', ...menuSnapshot(state) };
  if (state.notice) return menuConfirmNotice(ctx);
  if (!state.leaf) return menuConfirmOverview(ctx);
  if (menuIsTransfer(ctx)) return menuConfirmTransfer(ctx);
  if (menuInMerge(ctx)) return menuConfirmMerge(ctx);
  if (state.popupOpen) return menuConfirmPopup(ctx);
  return menuConfirmSlot(ctx);
}

function menuConfirmNotice(ctx) {
  const state = ctx.state;
  // Save states 3/2 consume every input: the real write must finish
  // (and replace this with the completed notice) before anything
  // can acknowledge.
  if (state.noticeKind === 'save-saving') return { effect: 'none', ...menuSnapshot(state) };
  menuAckNotice(ctx);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'dismiss-notice', ...menuSnapshot(state) };
}

function menuConfirmOverview(ctx) {
  const state = ctx.state;
  // Overview: OK enters the selected tab's handler. Item tab enters
  // its leaf; other tabs use existing functional fallbacks until the
  // secondary native bundle replaces their visuals. Choice reference
  // overviews never confirm bag0/options3/quit4 (unreachable tabs).
  if (state.choiceRef === true && state.tab !== 1 && state.tab !== 2) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  if (state.tab === 0) {
    // GMenuFrame_select 0x3b0dc -> ItemMenu_OnMsgOpen(1) ->
    // ItemMenu_init 0x4b2e4: every bag entry re-initializes
    // (selection 0, substate 0, popup reset), never resumes a stale
    // cursor or action popup.
    state.leaf = true;
    state.bagSel = 0;
    state.popupOpen = false;
    state.popupSel = 0;
    if (menuPack1(ctx.host)) state.mergeFirst = null;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'enter-bag', ...menuSnapshot(state) };
  }
  if (state.tab === 1) return { effect: 'open-chars-fallback', tab: 1, ...menuSnapshot(state) };
  if (state.tab === 2) return { effect: 'open-keywords-fallback', tab: 2, ...menuSnapshot(state) };
  if (state.tab === 3) return { effect: 'tab-option-info', tab: 3, ...menuSnapshot(state) };
  return { effect: 'open-saves-fallback', tab: 4, ...menuSnapshot(state) };
}

function menuConfirmTransfer(ctx) {
  const state = ctx.state;
  const list = menuRecipients(ctx.host);
  const abs = state.transferPage * 5 + state.transferSel;
  const entry = list[abs] ?? null;
  if (!entry) return { effect: 'none', ...menuSnapshot(state) };
  // Never pass row as profile: host maps row -> profile.
  return { effect: 'transfer-confirm', row: entry.row, ...menuSnapshot(state) };
}

function menuConfirmMerge(ctx) {
  const state = ctx.state;
  // keyPressed_SelectMerger ignores the already selected ingredient.
  if (state.bagSel === state.mergeFirst) return { effect: 'none', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  return { effect: 'combine-confirm', secondSlot: state.bagSel, ...menuSnapshot(state) };
}

function menuPopupAction(ctx, effect) {
  const state = ctx.state;
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = false;
  menuBump(state);
  return { effect, slot: state.bagSel, ...menuSnapshot(state) };
}

function menuConfirmPopup(ctx) {
  const state = ctx.state;
  if (state.popupSel === 0) return menuPopupAction(ctx, 'use');
  if (state.popupSel === 1) return menuPopupAction(ctx, 'combine-arm');
  if (state.popupSel === 2) return menuPopupAction(ctx, 'disassemble');
  const list = menuRecipients(ctx.host);
  if (menuLatchActive(ctx) || list.length === 0) return { effect: 'transfer-disabled', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = false;
  menuBump(state);
  return { effect: 'transfer-open', slot: state.bagSel, ...menuSnapshot(state) };
}

function menuConfirmSlot(ctx) {
  const state = ctx.state;
  // Empty slot confirm does nothing (ItemMenu_existItem).
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = true;
  state.popupSel = 0;
  // Native setSelectItemIndex runs on every popup open (initItemPopupList
  // r0=1): a zero recipient count latched transfer disabled in APK (INV-002),
  // improved to recompute latch dynamically per ROP1-B29.
  // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
  menuApplyTransferLatch(ctx);
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'open-popup', ...menuSnapshot(state) };
}

function menuCancel(ctx) {
  const state = ctx.state;
  if (!state.open) return { effect: 'none', ...menuSnapshot(state) };
  if (state.notice) {
    if (state.noticeKind === 'save-saving') return { effect: 'none', ...menuSnapshot(state) };
    menuAckNotice(ctx);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'dismiss-notice', ...menuSnapshot(state) };
  }
  if (menuIsTransfer(ctx)) return { effect: 'transfer-cancel', ...menuSnapshot(state) };
  if (menuInMerge(ctx)) return { effect: 'combine-cancel', ...menuSnapshot(state) };
  if (state.popupOpen) {
    state.popupOpen = false;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'close-popup', ...menuSnapshot(state) };
  }
  if (state.leaf) {
    state.leaf = false;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'to-overview', ...menuSnapshot(state) };
  }
  return { effect: 'close-menu', ...menuSnapshot(state) };
}

function menuSelectSlot(ctx, slot) {
  const state = ctx.state;
  state.bagSel = slot;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'select-slot', slot, ...menuSnapshot(state) };
}

function menuTouchMergeSlot(ctx, slot) {
  const state = ctx.state;
  // Preserve other packs' existing rejection unless the host opts in
  // to Pack1's generic touch-table selection of the armed ingredient.
  if (slot === state.mergeFirst && ctx.host.allowIngredientReselect?.() !== true) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  if (slot !== state.bagSel) return menuSelectSlot(ctx, slot);
  if (slot === state.mergeFirst) return { effect: 'none', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, slot)) return { effect: 'none', ...menuSnapshot(state) };
  return { effect: 'combine-confirm', secondSlot: slot, ...menuSnapshot(state) };
}

function menuTouchSlot(ctx, slot) {
  const state = ctx.state;
  if (!state.open || !state.leaf || menuIsTransfer(ctx) || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) return { effect: 'none', ...menuSnapshot(state) };
  if (state.popupOpen) return { effect: 'none', ...menuSnapshot(state) };
  if (menuInMerge(ctx)) return menuTouchMergeSlot(ctx, slot);
  if (slot !== state.bagSel) return menuSelectSlot(ctx, slot);
  return menuConfirm(ctx);
}

function menuTouchPopup(ctx, index) {
  const state = ctx.state;
  if (!state.open || !state.popupOpen || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(index) || index < 0 || index >= 4) return { effect: 'none', ...menuSnapshot(state) };
  if (index !== state.popupSel) {
    state.popupSel = index;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'select-popup', index, ...menuSnapshot(state) };
  }
  return menuConfirm(ctx);
}

function menuTouchTransfer(ctx, absIndex) {
  const state = ctx.state;
  if (!state.open || !menuIsTransfer(ctx) || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  const list = menuRecipients(ctx.host);
  if (!Number.isInteger(absIndex) || absIndex < 0 || absIndex >= list.length) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  const cur = state.transferPage * 5 + state.transferSel;
  if (absIndex !== cur) {
    state.transferPage = Math.floor(absIndex / 5);
    state.transferSel = absIndex % 5;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'select-transfer', index: absIndex, ...menuSnapshot(state) };
  }
  return menuConfirm(ctx);
}

function menuTouchTab(ctx, tab) {
  const state = ctx.state;
  if (!state.open || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(tab) || tab < 0 || tab >= 5) return { effect: 'none', ...menuSnapshot(state) };
  // Choice reference gate (GMenuFrame_checkPointGameMenuIcon 0x3b324..338):
  // only icon 1/2 while a select popup exists; bag0/options3/quit4 inert.
  if (state.choiceRef === true && tab !== 1 && tab !== 2) return { effect: 'none', ...menuSnapshot(state) };
  // Approved ROP1-B32 (S11-R3-02): the APK retains the armed combine ingredient on pointer tab changes; the port clears it.
  if (tab !== state.tab) state.mergeFirst = null;
  if (!state.leaf) {
    if (tab !== state.tab) {
      menuSelectTab(ctx, tab);
      ctx.host.onChange?.(menuSnapshot(state));
      return { effect: 'select-tab', tab, ...menuSnapshot(state) };
    }
    return menuConfirm(ctx);
  }
  // In a leaf, tab-icon taps switch tabs back to overview — except
  // while the action popup owns input: ItemMenu_checkTouchPoint
  // 0x4ab74 routes substate 1 straight to
  // ItemPopupList_checkTouchPoint 0x4b93c (label zones only), so tab
  // icons are inert until the popup closes.
  if (state.popupOpen) return { effect: 'none', ...menuSnapshot(state) };
  if (tab !== state.tab) {
    menuSelectTab(ctx, tab);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'switch-tab', tab, ...menuSnapshot(state) };
  }
  return { effect: 'none', ...menuSnapshot(state) };
}

/**
 * Current notice text with one acknowledgment per queued output.
 *
 * `kind` selects the native acknowledgment rule (see
 * native-common-notice-contract.md); it never changes the shared
 * painter, only input ownership:
 * - 'general': item general notice. Keyboard OK-only closes; any
 *   delivered game-frame touch closes (forced -5 before coordinates).
 * - 'save-saving': save states 3/2 while the real write runs. Every
 *   input is consumed; nothing acknowledges (completion replaces it
 *   only after actual storage success, never before the write).
 * - 'save-done': completed save state 1. The ONE subsequent native
 *   key or game-frame touch acknowledges (never two user acks).
 * - 'combine-instruction': Approved ROP1-B128 (S11-01, round 14,
 *   narrowed round 27 S11-V01 round 3): only a confirming input (OK /
 *   current-cell tap) dismisses it alone; tab-icon and other-cell taps
 *   continue to tab/cursor routing after the close, cancel cancels.
 */
function menuShowNotice(ctx, text, ret = 'leaf', kind = 'general', width = null) {
  const state = ctx.state;
  assertNoticeKind(kind);
  assertNoticeWidth(width);
  state.noticeQueue = [];
  state.notice = String(text ?? '');
  state.noticeReturn = ret;
  state.noticeKind = kind;
  state.noticeWidth = width;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

/** Ordered output notices: each confirm/OK acknowledges exactly one. */
function menuShowNoticeQueue(ctx, texts, ret = 'leaf', kind = 'general', width = null) {
  const state = ctx.state;
  assertNoticeKind(kind);
  assertNoticeWidth(width);
  const queue = (Array.isArray(texts) ? texts : []).map((t) => String(t ?? ''));
  state.notice = queue.length > 0 ? queue[0] : null;
  state.noticeQueue = queue.slice(1);
  state.noticeReturn = ret;
  state.noticeKind = queue.length > 0 ? kind : null;
  state.noticeWidth = queue.length > 0 ? width : null;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

function menuAckNotice(ctx) {
  const state = ctx.state;
  if (state.noticeQueue.length > 0) {
    state.notice = state.noticeQueue[0];
    state.noticeQueue = state.noticeQueue.slice(1);
  } else {
    state.notice = null;
    state.noticeReturn = null;
    state.noticeKind = null;
    state.noticeWidth = null;
  }
  menuBump(state);
  return menuSnapshot(state);
}

function menuSetBagSel(ctx, slot) {
  const state = ctx.state;
  if (Number.isInteger(slot) && slot >= 0 && slot < 15) {
    state.bagSel = slot;
    menuBump(state);
  }
  return menuSnapshot(state);
}

function menuSyncExternal(ctx, { mergeFirst = null, transferOpen = false } = {}) {
  const state = ctx.state;
  const before = state.mergeFirst;
  state.mergeFirst = mergeFirst;
  if (before !== mergeFirst) menuBump(state);
  if (!transferOpen) {
    if (state.transferPage !== 0 || state.transferSel !== 0) menuBump(state);
    state.transferPage = 0;
    state.transferSel = 0;
  }
  return menuSnapshot(state);
}

function createMenuContext(host) {
  return {
    state: createMenuState(),
    host,
    // Native _itemPopupEnable[3] (INV-002): setSelectItemIndex writes -2 on a
    // zero enable-char count with no else arm; cleared only at boot. Kept
    // outside `state` so snapshots are untouched; the single host instance
    // makes it process-lifetime. Pack 1 only: other packs never set/consult.
    // Approved ROP1-B29 (S11-01): the APK latches transfer disabled when opening popup with 0 recipients; the port recomputes latch on every popup open.
    transferLatch: false,
    patchPolicy: host.patchPolicy ?? getActivePatchPolicy(),
  };
}

export function createNativeMenu(host = {}) {
  const ctx = createMenuContext(host);
  const state = ctx.state;
  return {
    state,
    snapshot: () => menuSnapshot(state),
    isOpen: () => state.open,
    open: (tab = 0, opts = {}) => menuOpen(ctx, tab, opts),
    close: (restore = true) => menuClose(ctx, restore),
    selectTab: (tab) => menuSelectTab(ctx, tab),
    move: (dir) => menuMove(ctx, dir),
    moveBag: (delta) => menuMoveBag(ctx, delta),
    movePopup: (delta) => menuMovePopup(ctx, delta),
    moveTransfer: (delta) => menuMoveTransfer(ctx, delta),
    confirm: () => menuConfirm(ctx),
    cancel: () => menuCancel(ctx),
    touchSlot: (slot) => menuTouchSlot(ctx, slot),
    touchPopup: (index) => menuTouchPopup(ctx, index),
    touchTransfer: (absIndex) => menuTouchTransfer(ctx, absIndex),
    touchTab: (tab) => menuTouchTab(ctx, tab),
    showNotice: (text, ret = 'leaf', kind = 'general', width = null) => menuShowNotice(ctx, text, ret, kind, width),
    showNoticeQueue: (texts, ret = 'leaf', kind = 'general', width = null) => menuShowNoticeQueue(ctx, texts, ret, kind, width),
    ackNotice: () => menuAckNotice(ctx),
    setBagSel: (slot) => menuSetBagSel(ctx, slot),
    syncExternal: (opts = {}) => menuSyncExternal(ctx, opts),
    isTransfer: () => menuIsTransfer(ctx),
    inMerge: () => menuInMerge(ctx),
    isTransferLatched: () => menuLatchActive(ctx),
    transferPageCount: () => menuTransferPageCount(ctx),
    transferRowsOnPage: () => menuTransferRowsOnPage(ctx),
    slotPos, slotAt, popupAt, transferRowAt,
    tabAvailable: (tab) => menuTabAvailable(ctx, tab),
  };
}

/**
 * Side-effect-free tab-availability query over a menu snapshot (same
 * choice-reference rule as the owner above, for host checks that only
 * hold a snapshot): forbidden tabs 0/3/4 in an open reference menu.
 */
export function choiceTabAvailable(menuSnap, tab) {
  if (!menuSnap || menuSnap.open !== true) return true;
  if (menuSnap.choiceRef !== true) return true;
  return tab === 1 || tab === 2;
}

/**
 * Pure render plan: exact asset child/anchor/label vectors for the
 * first slice. Never touches canvas/DOM; the painter consumes it.
 * `extra` carries host-resolved { transferList, transferDisabled,
 * transferOpen, mergeFirst } so the plan stays snapshot-pure.
 */
export function buildNativeMenuPlan(menuSnap, snap, catalogs, extra = {}) {
  if (!menuSnap?.open) return null;
  const slots = Array.isArray(snap?.inventory) ? snap.inventory : [];
  const transferOpen = extra.transferOpen === true;
  const list = Array.isArray(extra.transferList) ? extra.transferList : [];
  const plan = {
    tab: menuSnap.tab,
    leaf: menuSnap.leaf,
    overview: menuSnap.leaf !== true,
    bagSel: menuSnap.bagSel,
    popupOpen: menuSnap.popupOpen === true && !transferOpen,
    popupSel: menuSnap.popupSel,
    mergeFirst: extra.mergeFirst ?? null,
    transferPage: menuSnap.transferPage,
    transferSel: menuSnap.transferSel,
    transferOpen,
    transferDisabled: extra.transferDisabled === true,
    transferTotal: list.length,
    transferPages: Math.max(1, Math.ceil(list.length / 5)),
    notice: menuSnap.notice,
    slots: [],
    transfer: null,
    quit: menuSnap.tab === 4 && menuSnap.leaf !== true
      ? { rows: NATIVE_MENU.quit.textIds.map((textId, index) => ({ index, textId })) }
      : null,
  };
  if (menuSnap.tab === 0 && !transferOpen) {
    for (let s = 0; s < 15; s++) {
      const type = s < slots.length ? slots[s] : -1;
      plan.slots.push({
        slot: s, ...slotPos(s),
        type: isEmptyType(type) ? null : type,
        occupied: !isEmptyType(type),
      });
    }
  }
  if (transferOpen) {
    plan.transfer = {
      page: menuSnap.transferPage,
      sel: menuSnap.transferSel,
      rows: list.slice(menuSnap.transferPage * 5, menuSnap.transferPage * 5 + 5).map((entry, r) => ({
        row: entry.row,
        profile: entry.profile,
        index: menuSnap.transferPage * 5 + r,
        rowY: NATIVE_MENU.transfer.y0 + 21 * r,
        selected: (menuSnap.transferPage * 5 + r) === (menuSnap.transferPage * 5 + menuSnap.transferSel),
      })),
    };
  }
  return plan;
}

const menuPressClicks = new WeakMap();
const coveredInertContainers = new WeakSet();

export function menuPressClickGuard(doc) {
  let gesture = menuPressClicks.get(doc);
  if (gesture) return gesture;
  gesture = { armed: false, pointerId: null };
  menuPressClicks.set(doc, gesture);
  // ElementPointXY 0x4df7c -> PointElementAt 0x4da00 installs
  // NullPoint 0x4d97c on release, including after CharSel CLR 0x2fbb8
  // replaced the owner. The browser click can target a new bag/overview
  // button, so keep this guard on the document across all remounts.
  doc.addEventListener?.('pointerdown', () => { gesture.armed = false; }, true);
  doc.addEventListener?.('pointercancel', (ev) => {
    if (ev.pointerId === gesture.pointerId) gesture.armed = false;
  }, true);
  doc.addEventListener?.('click', (ev) => {
    if (!gesture.armed || !(ev.detail > 0 || ev.pointerType)) return;
    if (ev.pointerId >= 0 && gesture.pointerId >= 0 && ev.pointerId !== gesture.pointerId) return;
    gesture.armed = false;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
  return gesture;
}

/**
 * Positioned accessible interaction layer over the rendered affordances.
 *
 * Controls are visually transparent: they never cover original art with
 * HTML text or fills. Accurate accessible names ride on aria-labels tied
 * to the visible original item/action/recipient art; keyboard focus is a
 * transparent outline ring. Inactive pages are hidden/inert, the frame
 * container itself is pointer-transparent so only real affordance hit
 * rectangles intercept, and no offscreen duplicates exist.
 */
export function mountNativeMenuLayer(doc, container, menu, snap, catalogs, handlers = {}) {
  if (!doc || !container) throw new TypeError('native-menu: document/container required');
  const covered = handlers?.covered === true;
  const frameErrorEl = doc.getElementById?.('frame-error') ?? null;
  const frameErrorVisible = Boolean(
    frameErrorEl && frameErrorEl.hidden === false
    && ('inert' in container || frameErrorEl.querySelector?.('[data-frame-error-retry]')),
  );
  if (covered && doc.activeElement && container.contains?.(doc.activeElement) === true) {
    const prevActive = doc.activeElement;
    try { prevActive.blur?.(); } catch { /* best-effort */ }
    if (doc.activeElement === prevActive) {
      try { doc.activeElement = doc.body ?? null; } catch { /* real Document getter-only */ }
    }
  }
  while (container.firstChild) container.removeChild(container.firstChild);
  if (!menu?.open) {
    container.hidden = true;
    if (coveredInertContainers.delete(container) && !frameErrorVisible) {
      try { if (container.inert) container.inert = false; } catch { /* best-effort */ }
    }
    container.setAttribute('aria-hidden', 'true');
    return { focused: null };
  }
  if (covered) {
    container.hidden = true;
    coveredInertContainers.add(container);
    try { container.inert = true; } catch { /* best-effort */ }
    container.setAttribute('aria-hidden', 'true');
  } else {
    container.hidden = false;
    if (coveredInertContainers.delete(container) && !frameErrorVisible) {
      try { if (container.inert) container.inert = false; } catch { /* best-effort */ }
    }
    container.removeAttribute('aria-hidden');
  }
  // Approved ROP1-B165 (S10-03, Pack 1 only): the host states whether this
  // menu is Pack 1; direct component mounts default to the improved Pack-1
  // surface. Packs 2-6 keep the APK's leaf strip mount.
  const pack1Mount = typeof handlers.pack1 === 'function' ? handlers.pack1() === true : true;
  container.setAttribute('data-menu', 'native-notebook');
  container.setAttribute('role', 'dialog');
  // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0), so the Pack-1 dialog carries no port-only name (packs 2-6 unchanged).
  if (pack1Mount) container.removeAttribute('aria-label');
  else container.setAttribute('aria-label', '원작 수첩 메뉴');
  const pct = (v, base) => `${(v / base) * 100}%`;
  const place = (el, rect) => {
    el.style.position = 'absolute';
    el.style.left = pct(rect.x, 240);
    el.style.top = pct(rect.y, 400);
    el.style.width = pct(rect.w, 240);
    el.style.height = pct(rect.h, 400);
  };
  // Screen-reader-only note: the canvas already owns the visible content.
  // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0); Pack 1 drops the port-only heading (packs 2-6 unchanged).
  if (!pack1Mount) {
    const scaleNote = doc.createElement('p');
    scaleNote.textContent = menu.leaf ? '원작 수첩 메뉴: 아이템 가방.' : '원작 수첩 메뉴: 개요.';
    scaleNote.setAttribute('data-menu', 'menu-heading');
    scaleNote.setAttribute('class', 'visually-hidden');
    container.append(scaleNote);
  }

  const h = handlers;
  const pressedPoints = menuPressedPoints.get(container) ?? new Set();
  menuPressedPoints.set(container, pressedPoints);
  const pressClick = h.pressOnPointerDown === true ? menuPressClickGuard(doc) : null;
  const slots = typeof h.listSlots === 'function' ? h.listSlots() ?? [] : [];
  const slotName = (s) => {
    const entry = slots.find((e) => e && e.slot === s) ?? null;
    if (entry && typeof entry.name === 'string' && entry.name.length > 0) return entry.name;
    return null;
  };
  const btn = (attrs, label, onClick) => {
    const b = doc.createElement('button');
    b.type = 'button';
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined) continue;
      b.setAttribute(k, String(v));
    }
    // Transparent control: accessible name only, never visible text.
    b.textContent = '';
    if (label) b.setAttribute('aria-label', label);
    // MainFrame_ElementPointXY 0x4df7c delivers the reference press too.
    const nativePress = h.pressOnPointerDown === true;
    b.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0 || b.disabled) return;
      const id = ev.pointerId ?? 1;
      pressedPoints.delete(id);
      // Approved ROP1-B85 (S10-R3-02): the APK hits CharSel and notebook buttons with a fractional margin past a truncated draw; the port uses the shared float point.
      const point = typeof h.onPointDown === 'function' || nativePress
        ? h.pointForEvent ? h.pointForEvent(ev) : logicalPointForEvent(ev, container) : null;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      const accepted = h.onPointDown?.(point) === true;
      if (!accepted && nativePress) h.onPoint?.(point);
      if (!accepted && !nativePress) return;
      pressedPoints.add(id);
      ev.preventDefault();
      ev.stopPropagation();
      if (pressClick) {
        pressClick.armed = true;
        pressClick.pointerId = ev.pointerId;
      }
    });
    b.addEventListener('pointercancel', (ev) => { pressedPoints.delete(ev.pointerId ?? 1); });
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const pointerId = ev.pointerId ?? pressedPoints.values().next().value;
      if ((ev.detail > 0 || ev.pointerType) && pressedPoints.delete(pointerId)) return;
      if (nativePress) {
        ev.preventDefault();
        // Null release must not turn into a second point, including after
        // a Render remounted the control while the finger was still held.
        if (ev.detail > 0 || ev.pointerType) return;
        const action = attrs['data-menu-action'];
        h.onKey?.(action === 'cancel' ? 'cancel' : action === 'transfer-scroll-up' ? 'up'
          : action === 'transfer-scroll-down' ? 'down' : 'confirm');
        return;
      }
      const point = typeof h.onPoint === 'function' ? logicalPointForEvent(ev, container) : null;
      if (point && h.onPoint(point) === true) return;
      onClick?.(ev);
    });
    return b;
  };
  // Focus policy: the active native selection owns focus. A disabled
  // 전달 entry stays focused and activatable: it carries aria-disabled
  // so Enter/Space takes the single owner path (confirm -> transfer-
  // disabled no-op) instead of diverting to another action or moving
  // the native selection. The visible disabled cue is the grey canvas
  // label; the DOM control itself stays transparent.
  const popupFocusIndex = menu.popupOpen ? menu.popupSel : null;
  const focusSel = menu.notice
    ? 'button[data-menu-action="notice-ok"]'
    : h.isTransfer?.()
      ? `button[data-menu-action="transfer-row"][data-index="${menu.transferPage * 5 + menu.transferSel}"]`
      : menu.popupOpen && popupFocusIndex !== null
        ? `button[data-menu-action="popup"][data-index="${popupFocusIndex}"]`
        : !menu.leaf
          ? `button[data-menu-action="tab"][data-tab="${menu.tab}"]`
          : `button[data-menu-action="slot"][data-slot="${menu.bagSel}"]`;

  const TAB_TOUCH = NATIVE_MENU.overviewTabTouch;
  const LEAF_TAB = NATIVE_MENU.leafTabTouch;
  const tabName = (t) => ['아이템 가방', '인물 파일', '키워드 파일', '환경설정', '게임 메뉴'][t] ?? `탭 ${t}`;
  // Overview tab rows are always present (native tab touch list); leaf
  // tab icons use the smaller leaf hit zones. Exactly one set mounts so
  // the full overlay never swallows native tab clicks twice.
  if (!menu.leaf) {
    for (let t = 0; t < 5; t++) {
      // Choice reference overview: icons outside 1/2 mount inert
      // (disabled + aria-disabled) so pointer/DOM cannot reach bag0,
      // options3 or quit4; focus policy skips disabled controls.
      const refLocked = menu.choiceRef === true && t !== 1 && t !== 2;
      const b = btn({ 'data-menu-action': 'tab', 'data-tab': String(t), 'aria-pressed': String(t === menu.tab), ...(refLocked ? { 'aria-disabled': 'true' } : {}) }, tabName(t), () => h.onTab?.(t));
      if (refLocked) b.disabled = true;
      // Approved ROP1-B165 (S10-03, Pack 1 only): the choice-reference
      // overview paints the ordinary 30x22 icon list (GMenuFrame_Render
      // 0x3b484), so Pack-1 tabs 1/2 now mount that ordinary hit zone instead
      // of the 15x15 leaf strip; packs 2-6 keep the leaf strip.
      const touch = menu.choiceRef === true && !pack1Mount ? LEAF_TAB : TAB_TOUCH;
      place(b, { x: touch.x, y: touch.y0 + 22 * t, w: touch.w, h: touch.h });
      container.append(b);
    }
    // Approved ROP1-B165 (S10-03, Pack 1 only): the APK's choice branch never
    // tests the 130x130 preview page (GMenuFrame_checkTouchPoint
    // 0x3b39c..0x3b3e0 skips GMenuFrame_checkPointGameMenuNote), so a page tap
    // is dead; the improved Pack-1 port mounts the ordinary overview-confirm
    // target for tabs 1/2 too.
    if (menu.choiceRef !== true || pack1Mount) {
      // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0); the Pack-1 overview confirm target is named with the selected tab (packs 2-6 unchanged).
      const go = btn({ 'data-menu-action': 'overview-confirm' }, pack1Mount ? tabName(menu.tab) : '선택 탭 열기', () => h.onConfirm?.());
      // Approved ROP1-B216 (S05-T09): Pack 1 mounts the preview's composite
      // target; packs 2-6 keep the native 130x130 note rectangle.
      place(go, pack1Mount ? overviewContentRect(menu.tab) : NATIVE_MENU.overviewContent);
      container.append(go);
    }
  } else {
    // Leaf tab icons stay mounted only while no action popup owns input:
    // ItemMenu_checkTouchPoint 0x4ab74 routes substate 1 straight to
    // ItemPopupList_checkTouchPoint 0x4b93c, so tab taps are inert until
    // the popup closes (slot buttons mount disabled alongside).
    if (!menu.popupOpen) {
      for (let t = 0; t < 5; t++) {
        const refLocked = menu.choiceRef === true && t !== 1 && t !== 2;
        const b = btn({ 'data-menu-action': 'tab', 'data-tab': String(t), 'aria-pressed': String(t === menu.tab), ...(refLocked ? { 'aria-disabled': 'true' } : {}) }, tabName(t), () => h.onTab?.(t));
        if (refLocked) b.disabled = true;
        // Approved ROP1-B209 (S05-T01): Pack 1 mounts the grown Keywords and
        // Options leaf zones; packs 2-6 keep the native 15x15 strip.
        place(b, leafTabZone(t, pack1Mount ? 1 : 2));
        container.append(b);
      }
    }
  }
  if (menu.leaf && h.isTransfer?.()) {
    const list = h.listRecipients?.() ?? [];
    const page = list.slice(menu.transferPage * 5, menu.transferPage * 5 + 5);
    for (let r = 0; r < page.length; r++) {
      const entry = page[r];
      const b = btn({ 'data-menu-action': 'transfer-row', 'data-row': String(entry.row), 'data-index': String(menu.transferPage * 5 + r) }, `${entry.name}`, () => h.onTransferRow?.(menu.transferPage * 5 + r, { x: 114, y: 125 + 21 * r }));
      place(b, transferRowZone(r, pack1Mount ? 1 : 2));
      container.append(b);
    }
    // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port mounts and dispatches them only when pageCount > 1.
    if (Math.max(1, Math.ceil(list.length / 5)) > 1) {
      const cur = menu.transferPage * 5 + menu.transferSel;
      // Approved ROP1-B210 (S05-T03): the mounted transfer halves must be the
      // same geometry as the canvas router (app.js transferTouchAt) and the
      // drawn bar: CharMenu_getScrollBarY 0x2f5e0 returns _lcdG[0x50]-0x53
      // (117 at 240x400) and CharMenu_drawBg 0x2f8ec..0x2f90c paints
      // drawScrollBar(175,117,pages,page,88), whose drawArrow direction-2 box
      // extends to y222. Pack 1 passes the drawn origin so the lower half
      // covers the complete painted arrow; packs 2-6 keep the native half.
      const halves = scrollBarHalfRects(NATIVE_MENU.transfer.scrollX, NATIVE_MENU.transfer.scrollY,
        NATIVE_MENU.transfer.scrollLen, pack1Mount ? NATIVE_MENU.transfer.scrollY : null);
      const up = btn({ 'data-menu-action': 'transfer-scroll-up' }, '이전 받는 사람', () => h.onTransferRow?.((cur - 1 + list.length) % list.length, { x: halves.up.x + Math.floor(halves.up.w / 2), y: halves.up.y + Math.floor(halves.up.h / 2) }));
      place(up, halves.up);
      container.append(up);
      const down = btn({ 'data-menu-action': 'transfer-scroll-down' }, '다음 받는 사람', () => h.onTransferRow?.((cur + 1) % list.length, { x: halves.down.x + Math.floor(halves.down.w / 2), y: halves.down.y + Math.floor(halves.down.h / 2) }));
      place(down, halves.down);
      container.append(down);
    }
  } else if (menu.leaf && !h.isTransfer?.()) {
    for (let s = 0; s < 15; s++) {
      const name = slotName(s);
      // S08-01: ItemMenu_drawBg 0x4af40 draws only the slot icon (ItemData_DrawItemIcon)
      // and the selected item name — never a slot number or an empty-slot sentence.
      // Pack 1 names a filled slot with the drawn item name only and gives an
      // empty slot no accessible name; packs 2-6 keep the indexed labels.
      const label = pack1Mount
        ? name
        : (name === null ? `빈슬롯 ${s}` : `슬롯 ${s}: ${name}`);
      const b = btn({ 'data-menu-action': 'slot', 'data-slot': String(s), 'aria-pressed': String(s === menu.bagSel) }, label, () => h.onSlot?.(s));
      if (menu.popupOpen) b.disabled = true;
      const p = slotPos(s);
      place(b, { x: p.x, y: p.y, w: 19, h: 19 });
      container.append(b);
    }
    if (menu.popupOpen) {
      const labels = ['사용', '조합', '분해', '전달'];
      for (let i = 0; i < 4; i++) {
        const attrs = { 'data-menu-action': 'popup', 'data-index': String(i) };
        if (i === 3 && (h.transferDisabled?.() === true)) attrs['aria-disabled'] = 'true';
        const b = btn(attrs, labels[i], () => h.onPopup?.(i));
        // Approved ROP1-B217 (S05-T10): the mounted Pack-1 action button is the
        // same label/underline union; packs 2-6 keep the native label rect.
        place(b, pack1Mount ? NATIVE_MENU.popupLabels[i].rect : NATIVE_MENU.popupLabels[i].nativeRect);
        container.append(b);
      }
    }
  }
  if (menu.notice) {
    // Genuine topmost semantic control over the exact common frame
    // (host supplies noticeFrame; fallback is the save 80x27 frame).
    // It acknowledges only while a notice is pending: a stale detached
    // click after the notice cleared stays inert instead of confirming
    // the newly uncovered selection.
    const frame = menu.noticeFrame ?? { x: 80, y: 186, w: 80, h: 27 };
    const ok = btn({ 'data-menu-action': 'notice-ok' }, '확인', () => {
      if (typeof h.onNoticeOk === 'function') h.onNoticeOk();
      else h.onConfirm?.();
    });
    place(ok, frame);
    container.append(ok);
    const p = doc.createElement('p');
    p.setAttribute('data-menu', 'notice');
    p.setAttribute('class', 'visually-hidden');
    p.textContent = menu.notice;
    container.append(p);
  }
  if (menu.open) {
    const cancel = btn({ 'data-menu-action': 'cancel' }, '취소', () => h.onCancel?.());
    place(cancel, { x: 188, y: 368, w: 50, h: 30 });
    container.append(cancel);
  }
  // Truthful focus report: only claim restoration when the active
  // element really is the intended control.
  let focused = null;
  if (!covered && !frameErrorVisible && container.inert !== true && h.autoFocus !== false) {
    try {
      const el = container.querySelector(focusSel);
      if (el && typeof el.focus === 'function' && !el.disabled) {
        el.focus({ preventScroll: true });
        const active = doc.activeElement ?? (typeof document !== 'undefined' ? document.activeElement : null);
        if (!active || active === el) focused = focusSel;
      }
    } catch { focused = null; }
  }
  return { focused };
}
