// @ts-check
/* Extracted from ../item-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { checkGetItemList, itemLeafInit, itemPopClose, itemPopSelect, openItemPop, processItemMerge } from './actions.js';
import {
  ITEM_BAG_SLOTS, charElem, cmod, inZone, isOk, itemElem, itemGet, itemPolicy, keyLeftRight, keyUpDown, keyUpDownRow, popupElem, s16, s8, shiftCurSel3,
} from './shared.js';
/**
 * @typedef {Record<string, any>} ItemLeafState
 * @typedef {Record<string, any>} ItemLeafCtx
 * @typedef {Record<string, any>} ItemLeafOut
 * @typedef {Record<string, any>} ItemContent
 * @typedef {{ sel: number, total: number, cols: number }} ItemMenuElem
 */

/* ItemMenu_KeyPressed @0x58a4c for the item element. Returns
 *  { verdict, intent?, leave?, sfx?, initUseData? }: leave = 'root'
 *  (GameMenu_SetElementFunc), 'close' (GameMenu_Close), {tab} (GameMenu_select). */
/**
 * @param {ItemLeafState} st
 * @param {number} code
 * @param {ItemLeafCtx} ctx
 * @returns {ItemLeafOut}
 */
export function itemLeafKey(st, code, ctx) {
  const out = { verdict: 'consume' };
  if (st.transferMode) return charSelKey(st, code, ctx, out);
  // (MenuFrame_keyPressPopupMsg @0x58a54: no item-menu path arms _popMsg.)
  if (st.notifyItem !== null && st.notifyItem !== undefined) { // EventMgr_isNtPopup @0x58a88
    if (!isOk(code)) { out.verdict = 'notify-hold'; return out; } // @0x58afc
    if (checkGetItemList(st, ctx, out)) { st.sel = s8((st.sel & 0xff) + 1); out.verdict = 'notify-next'; return out; } // @0x58b18
    st.warningText = -1; // @0x58b30
    st.notifyItem = null; // EventMgr_closeEvtPopup @0x58b38
    out.verdict = 'notify-close';
    return out;
  }
  switch (st.itemState) {
    case 0: return selectItemKey(st, code, ctx, out);
    case 1: return itemPopKey(st, code, ctx, out);
    case 2: return mergerKey(st, code, ctx, out);
    case 3:
    case 4: itemPopClose(st, 0); out.verdict = 'band-close'; return out; // @0x58ac0: ANY key
    default: return out;
  }
}

/* ItemMenu_keyPressed_SelectItem @0x57c84 (table 0x57ca8, key+5). */
/**
 * @param {ItemLeafState} st
 * @param {number} code
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {ItemLeafOut}
 */
function selectItemKey(st, code, ctx, out) {
  if (code === -16) { out.verdict = 'to-root'; out.leave = 'root'; return out; } // GameMenu_isBackGameMenuTab @0x47414
  if (isOk(code)) {
    if (itemGet(st, ctx.bag(), st.sel) !== -1) { openItemPop(st, ctx); out.verdict = 'popup-open'; out.intent = { type: 'open-popup', slot: st.sel }; } // @0x57da8 existItem
    return out;
  }
  if (code === 0x31 || code === 0x33) { // @0x57db8 GameMenu_LeftRight ('1' → -3, '3' → -4)
    const tab = shiftCurSel3(ctx.gameTab(), 6, code === 0x31 ? -3 : -4);
    out.verdict = 'tab'; out.leave = { tab };
    return out;
  }
  if (code === -1 || code === -2 || code === 0x32 || code === 0x38) { keyUpDown(itemElem(st), code); out.verdict = 'move'; return out; } // @0x57dd8
  keyLeftRight(itemElem(st), code); // @0x57dc4 (default arm)
  out.verdict = 'move';
  return out;
}

/* ItemPop_keyPressed @0x589a8. */
/**
 * @param {ItemLeafState} st
 * @param {number} code
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {ItemLeafOut}
 */
function itemPopKey(st, code, ctx, out) {
  const isLr = code === -3 || code === 0x34 || code === -4 || code === 0x36;
  const shift = () => {
    if (st.transferFlag === -2) {
      if (!isLr && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_keyPressed:transfer-disabled-ignore-non-lr', { code })) {
        return out;
      }
      st.popupSel = shiftCurSel3(st.popupSel, 4 - 1, code); // @0x58a20 shiftCurSel2(total-1)
    } else keyLeftRight(popupElem(st), code); // @0x589ec
    out.verdict = 'popup-move';
    return out;
  };
  if (code >= 0) {
    if (code === 0x35) { itemPopSelect(st, ctx, out); return out; } // @0x589bc
    if (code === 0x38 || code === 0x32) { keyUpDown(popupElem(st), code); return out; } // @0x589f8: one row → inert
    return shift();
  }
  if (code >= -2) { keyUpDown(popupElem(st), code); return out; } // @0x589f0
  if (code === -16) { st.itemState = 0; out.verdict = 'popup-close'; return out; } // @0x58a18 setState(0)
  if (code === -5) { itemPopSelect(st, ctx, out); return out; }
  return shift();
}

/* ItemPop_keyPressed_SelectMerger @0x58144. */
/**
 * @param {ItemLeafState} st
 * @param {number} code
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {ItemLeafOut}
 */
function mergerKey(st, code, ctx, out) {
  if (isOk(code)) {
    const bag = ctx.bag();
    if (itemGet(st, bag, st.sel) === -1) return out; // existItem @0x58198
    if (st.itemState === 2 && s16(st.popupSlot) === st.sel) return out; // isSelectedMergeItem @0x581b0
    processItemMerge(st, ctx, itemGet(st, bag, st.sel), out); // @0x581d4
    return out;
  }
  if (code === -16) { itemPopClose(st, 0); out.verdict = 'merge-cancel'; return out; } // @0x5818c
  if (!keyUpDownRow(itemElem(st), code)) keyLeftRight(itemElem(st), code); // @0x5817c / @0x581e4
  out.verdict = 'move';
  return out;
}

/* CharSelMenu_KeyPressed @0x2ff7c (the transfer picker). */
/**
 * @param {ItemLeafState} st
 * @param {number} code
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {ItemLeafOut}
 */
function charSelKey(st, code, ctx, out) {
  if (isOk(code)) { // @0x2ffdc: setUseChar(_enAbledCharIdx[sel]) + ItemPop_setUseItemMode
    const roster = ctx.roster();
    const charId = roster[st.sel] ?? null;
    const slot = s16(st.popupSlot);
    const itemType = itemGet(st, ctx.bag(), slot);
    itemLeafInit(st); // setUseItemMode → ItemPop_close(0) + ItemMenu_init
    out.verdict = 'transfer-pick';
    out.intent = { type: 'transfer-char', charId, slot, itemType };
    out.leave = 'game'; // GameFrame_SetElementFunc @0x588ac (no GameMenu_Close)
    return out;
  }
  if (code === -16) { // @0x2ffbc: CharMenu_init(1,0) + ItemMenu_setState(0) + ItemMenu_OnMsgOpen(0)
    st.transferMode = false;
    st.charRoster = null;
    st.charSel = 0;
    st.sel = st.transferItemSel ?? st.sel; // the item leaf comes back WITHOUT ItemMenu_init
    st.itemState = 0;
    out.verdict = 'transfer-cancel';
    out.intent = { type: 'cancel-transfer' };
    return out;
  }
  keyUpDown(charElem(st), code); // @0x2ffb8
  out.verdict = 'move';
  return out;
}

/* ------------------------------------------------------------------ touch */

/* MenuFrame_selectClear @0x61c28: (0,H-9,W,9) and (W-50,H-30,50,30). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function selectClear(x, y) { return inZone(x, y, 0, 391, 240, 9) || inZone(x, y, 190, 370, 50, 30); }

/* GameMenu_selectSubTitle @0x45d58: (0, CY-0x5e, W, 16). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function subTitle(x, y) { return inZone(x, y, 0, 106, 240, 16); }

/* GameMenu_selectUpSel @0x47110: -1 while _isQuickIn / out of game, else the
 *  first of the six (CX-0x4f+27i, 0, 23, 24) zones. */
/**
 * @param {number} x
 * @param {number} y
 * @param {ItemLeafCtx} ctx
 * @returns {number}
 */
function selectUpSel(x, y, ctx) {
  if (ctx.quick?.() || ctx.inGame?.() === false) return -1;
  for (let i = 0; i < 6; i += 1) if (inZone(x, y, 41 + 27 * i, 0, 23, 24)) return i;
  return -1;
}

/* MenuFrame_ProcessTouchTable @0x618d8 over the item element: (53,129)
 *  pitch 24/24, cell 21x21 (setTouchZone @0x58b84), paged by [4]=12. */
/**
 * @param {ItemLeafState} st
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
function itemTouchCell(st, x, y) {
  const perPage = ITEM_BAG_SLOTS; // [4] (setMenu r3)
  const cols = 6;
  const pageCount = 1; // [5] (setSelMenu @0x61368 strb #1)
  const page = Math.trunc(s8(st.sel) / perPage) + 1; // getCurPage @0x6152c
  const onPage = pageCount > page ? perPage : cmod(ITEM_BAG_SLOTS - 1, perPage) + 1; // getLinePerPage @0x6155c n
  const lines = Math.trunc((cols - 1 + onPage) / cols);
  if (!inZone(x, y, 53, 129, 24 * cols, lines * 24)) return -1;
  let col = -1;
  for (let c = 0; c < cols; c += 1) if (x >= 53 + 24 * c && x <= 53 + 24 * c + 21) { col = c; break; }
  if (col < 0) return -1;
  let row = -1;
  for (let r = 0; r < lines; r += 1) if (y >= 129 + 24 * r && y <= 129 + 24 * r + 21) { row = r; break; }
  if (row < 0) return -1;
  const start = (page - 1) * perPage;
  const idx = s8(start + col + cols * row);
  const n = 6 * 2; // getCountItemPerCurPage @0x6179c: cols [3] x rows [2]
  const perCur = page === 1 || pageCount !== page ? n : cmod(ITEM_BAG_SLOTS, n); // @0x617a4 / @0x617b4
  if (idx >= start + perCur || ITEM_BAG_SLOTS <= idx) return -1; // @0x61aac / @0x61ab8
  return idx;
}

/* ItemMenu_checkTouchPoint @0x57a64 (+ CharMenu_checkTouchPoint @0x2f664
 *  while the transfer picker owns the element). Posted keys run through
 *  itemLeafKey exactly like MainFrame_KeyPressed → nBASE_KeyPressed. */
/**
 * @param {ItemLeafState} st
 * @param {number} x
 * @param {number} y
 * @param {ItemLeafCtx} ctx
 * @returns {ItemLeafOut}
 */
export function itemLeafTouch(st, x, y, ctx) {
  if (st.transferMode) return charSelTouch(st, x, y, ctx);
  if (st.notifyItem !== null && st.notifyItem !== undefined) { const r = itemLeafKey(st, -5, ctx); r.touch = 'notify'; return r; } // @0x57a98
  if (selectClear(x, y)) { const r = itemLeafKey(st, -16, ctx); r.touch = 'cancel'; return r; } // @0x57a80
  if (subTitle(x, y)) { const r = itemLeafKey(st, -16, ctx); r.touch = 'subtitle'; return r; } // @0x57aac
  const pill = selectUpSel(x, y, ctx);
  if (pill >= 0) { // @0x57ad4: 0 (own leaf) does nothing, any other installs at once
    const gated = st.itemState !== 0 && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemMenu_checkTouchPoint:gate-pills-to-state0', { itemState: st.itemState, pill });
    if (!gated) {
      if (pill === 0) return { verdict: 'consume', touch: 'pill' };
      return { verdict: 'tab', touch: 'pill', leave: { tab: pill } };
    }
  }
  switch (st.itemState) {
    case 0:
    case 2: { // @0x57c10 ProcessTouchTable
      const idx = itemTouchCell(st, x, y);
      if (idx < 0) return { verdict: 'consume', touch: 'grid' };
      if (st.sel !== idx) { st.sel = idx; return { verdict: 'move', touch: 'grid', slot: idx }; } // @0x61ac8
      const r = itemLeafKey(st, -5, ctx); r.touch = 'grid'; r.slot = idx; return r; // @0x61adc nBASE_KeyPressed(-5)
    }
    case 1: { // @0x57b34: four (x+29i, y+3, 26, 16) columns
      /** @type {ItemLeafOut} */
      let res = { verdict: 'consume', touch: 'popup' };
      for (let i = 0; i < 4; i += 1) {
        if (!inZone(x, y, 63 + 29 * i, 260, 0x1a, 0x10)) continue;
        if (st.transferFlag === -2 && i === 3) continue; // @0x57bcc
        if (st.popupSel !== i) { st.popupSel = i; res = { verdict: 'popup-move', touch: 'popup', row: i }; continue; } // @0x57be4
        res = itemLeafKey(st, -5, ctx); res.touch = 'popup'; res.row = i; // @0x57c54
      }
      return res;
    }
    case 3:
    case 4: { const r = itemLeafKey(st, -5, ctx); r.touch = 'band'; return r; } // @0x57b28
    default: return { verdict: 'consume' };
  }
}

/* CharMenu_checkTouchPoint @0x2f664 with _isCharMenu == 0 (the picker). */
/**
 * @param {ItemLeafState} st
 * @param {number} x
 * @param {number} y
 * @param {ItemLeafCtx} ctx
 * @returns {ItemLeafOut}
 */
function charSelTouch(st, x, y, ctx) {
  if (selectClear(x, y)) { const r = itemLeafKey(st, -16, ctx); r.touch = 'cancel'; return r; } // @0x2f66c
  if (subTitle(x, y)) { const r = itemLeafKey(st, -16, ctx); r.touch = 'subtitle'; return r; } // @0x2f6f4
  if (selectUpSel(x, y, ctx) >= 0) return { verdict: 'consume', touch: 'pill' }; // @0x2f6b8: dead while _isCharMenu == 0
  const perPage = 9; // CharMenu_init setPage(9) @0x2fee4
  const total = st.charTotal;
  if (total <= 0) return { verdict: 'consume', touch: 'rows' };
  const page = Math.trunc(st.sel / perPage) + 1;
  const pages = Math.trunc((total - 1) / perPage) + 1;
  const onPage = pages > page ? perPage : cmod(total - 1, perPage) + 1;
  const start = (page - 1) * perPage;
  /** @type {ItemLeafOut} */
  let res = { verdict: 'consume', touch: 'rows' };
  for (let r = 0; r < onPage; r += 1) {
    const idx = start + r;
    const cur = st.sel === idx;
    if (!inZone(x, y, 120 - (cur ? 0x4d : 0x46), 150 + 19 * r, cur ? 0x9a : 0x8d, 0xf)) continue; // @0x2f7ec..0x2f824
    if (st.sel !== idx) { st.sel = idx; res = { verdict: 'move', touch: 'rows', row: idx }; continue; } // @0x2f844
    res = itemLeafKey(st, -5, ctx); res.touch = 'rows'; res.row = idx; // @0x2f850
  }
  return res;
}
