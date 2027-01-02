// @ts-check
/* Extracted from ../quick-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import {
  ITEM_BAG_SLOTS, countAll, getCountDisAsm, getDisAsmIdx, getItemIdxDisAsm, getMixIdx, getMixedOtherIdx, getMixedResultIdx, insertItem, removeItem,
} from '../item-menu.js';
import {
  ROP2_QM_STATE, changeItem, itemAt, itemSlotNum, mergeFallbackRecipes, quickPolicy, s16, s8, setItemCursor,
} from './shared.js';
/**
 * @typedef {Record<string, any>} QuickMenuState
 * @typedef {Record<string, any>} QuickMenuOut
 * @typedef {Record<string, any>} QuickMenuWorld
 * @typedef {Record<string, any>} QuickMenuContent
 * @typedef {{ invenAt: (mark: number) => any, cmdAt: (label: number, type: number) => any }} QuickRenderHelpers
 */

/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @param {number} n
 * @param {any} item
 * @returns {void}
 */
function setNotifyItem(st, out, n, item) { // ItemMenu_setNotifyItem @0x57e08
  st.cntGetItem = s8(n - 1);
  st.notifyItem = item;
  out.sfx = (out.sfx ?? 0) + 1; // SM_PlayEff(0,0) @0x57e40
}

/* ItemPop_setMergedItem(type, 1) @0x57300 (mode 1 skips the item-menu tail). */
/**
 * @param {QuickMenuState} st
 * @param {number} held
 * @returns {void}
 */
function setMergedItem(st, held) {
  let count = 0;
  const seen = new Set();
  for (let i = 0; i < 3; i += 1) {
    const mix = getMixIdx(st.content, held, i);
    if (mix < 0) { st.mergeIdx[i] = -1; continue; } // @0x5734c
    seen.add(mix);
    st.mergeIdx[i] = getMixedOtherIdx(st.content, mix, held);
    st.mergeIdx[3 + i] = getMixedResultIdx(st.content, mix, 0);
    st.mergeIdx[6 + i] = getMixedResultIdx(st.content, mix, 1);
    count += 1;
  }
  if (count < 3) {
    const extra = mergeFallbackRecipes(st.content, held, seen);
    if (extra.length > 0 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'ItemPop_setMergedItem:symmetric-recipe-fallback', { held, recipeId: extra[0].id })) {
      for (const r of extra) {
        if (count >= 3) break;
        const partner = r.in0 === held ? r.in1 : r.in0;
        st.mergeIdx[count] = s16(partner);
        st.mergeIdx[3 + count] = s16(r.result0 ?? -1);
        st.mergeIdx[6 + count] = s16(r.result1 ?? -1);
        count += 1;
      }
    }
  }
  st.pop[1] = count === 0 ? -1 : count; // @0x573ac moveq 0xffff
}

/* QuickMenu_MergeDisasmSuc @0x6f6f0: the bag cursor jumps to the product
 *  and the world cursor arms it. */
/**
 * @param {QuickMenuState} st
 * @param {number} type
 * @returns {void}
 */
function mergeDisasmSuc(st, type) {
  st.q[1] = s8(itemSlotNum(st, type));
  setItemCursor(st, itemAt(st, st.q[1]), st.q[1]);
  changeItem(st, itemAt(st, st.q[1]), st.q[1]);
}

/* ItemPop_processItemMerge(partnerType, 1) @0x57f4c. */
/**
 * @param {QuickMenuState} st
 * @param {number} partner
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function processItemMerge(st, partner, out) {
  let pair = null;
  for (let i = 0; i < 3; i += 1) if (st.mergeIdx[i] === partner) { pair = [st.mergeIdx[3 + i], st.mergeIdx[6 + i]]; break; }
  if (!pair && Array.isArray(st.content?.recipes)) {
    const heldType = s16(st.qh[1]);
    const sym = st.content.recipes.find((/** @type {any} */ r) => r && ((r.in0 === heldType && r.in1 === partner) || (r.in1 === heldType && r.in0 === partner)));
    if (sym && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'ItemPop_processItemMerge:symmetric-recipe-fallback', { held: heldType, partner, recipeId: sym.id })) {
      pair = [s16(sym.result0 ?? -1), s16(sym.result1 ?? -1)];
    }
  }
  if (!pair || (pair[0] === -1 && pair[1] === -1)) { setState(st, ROP2_QM_STATE.errMerge, 0); return; } // @0x57fb4
  const [r0, r1] = pair;
  const before = st.bag.slice();
  const partnerSlot = st.q[0]; // QuickMenu_getMergeCurItemSel @0x580d8
  const held = s16(st.pop[0]);
  removeItem(st.bag, s8(Math.max(partnerSlot, held))); // @0x5803c movge
  removeItem(st.bag, s8(Math.min(partnerSlot, held))); // @0x58058
  if (r0 !== -1) { insertItem(st.bag, r0); setNotifyItem(st, out, 1, r0); } // @0x5807c
  if (r1 !== -1) {
    insertItem(st.bag, r1); // @0x5809c
    if (r0 === -1) setNotifyItem(st, out, 1, r1); // @0x5811c
    else st.mixedItem = r1; // @0x580b0
  }
  out.bag = { verb: 'combine', before, heldSlot: held, partnerSlot, heldType: st.qh[1], partnerType: partner, results: [r0, r1] };
  mergeDisasmSuc(st, r1 !== -1 ? r1 : r0); // @0x580bc moveq r6,r8
  initFrame(st); // @0x580d4
}

/* ItemPop_processItemDisAsm(row, slot, 1) @0x57e4c. */
/**
 * @param {QuickMenuState} st
 * @param {number} row
 * @param {number} slot
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function processItemDisAsm(st, row, slot, out) {
  if (row < 0) { setState(st, ROP2_QM_STATE.errDisasm, 0); return; } // @0x57f10
  const n = s8(getCountDisAsm(st.content, row));
  const freeSlots = ITEM_BAG_SLOTS - countAll(st.bag);
  if (freeSlots < n - 1 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'ItemPop_processItemDisAsm:quick-bag-space-guard', { row, slot, outputs: n, freeSlots })) {
    setState(st, ROP2_QM_STATE.errDisasm, 0);
    return;
  }
  const before = st.bag.slice();
  const type = itemAt(st, slot);
  removeItem(st.bag, slot); // @0x57e80
  let last = 0;
  const outputs = [];
  for (let k = 0; k < n; k += 1) {
    last = getItemIdxDisAsm(st.content, row, k); // ldrsb
    outputs.push(last);
    insertItem(st.bag, last); // @0x57eac (stores the u8)
  }
  out.bag = { verb: 'disassemble', before, slot, itemType: type, row, outputs };
  mergeDisasmSuc(st, s16(last)); // @0x57f3c
  setNotifyItem(st, out, n, getItemIdxDisAsm(st.content, row, 0)); // @0x57ee0
}

/* ItemMenu_checkGetItemList @0x581f4 over `_itemPopupEnable[2]`. */
/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @returns {boolean}
 */
export function checkGetItemList(st, out) {
  if (st.mixedItem >= 0) {
    const item = st.mixedItem;
    setNotifyItem(st, out, 1, item);
    st.mixedItem = -1;
    return true;
  }
  if (st.cntGetItem > 0) {
    const row = s16(st.pop[2]);
    const total = getCountDisAsm(st.content, row);
    setNotifyItem(st, out, st.cntGetItem, getItemIdxDisAsm(st.content, row, total - st.cntGetItem));
    return true;
  }
  return false;
}

/* ------------------------------------------------------------ the element */

/**
 * @param {QuickMenuState} st
 * @returns {void}
 */
export function initFrame(st) { st.frame = 0; st.q[4] = 1; st.mainFrameInit = true; } // QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf94 (shared counter := 0) + [4] := 1

/* QuickMenu_setState(state, mode) @0x6eea4. */
/**
 * @param {QuickMenuState} st
 * @param {number} state
 * @param {number} mode
 * @returns {void}
 */
export function setState(st, state, mode) {
  st.loop = 0; // @0x6eec8
  st.q[5] = s8(state);
  let r7;
  if (mode !== 0) {
    initFrame(st);
    st.q[0] = 0; // @0x6eed8
    r7 = st.cursor.itemType; // Cursor_getCursorItemIdx @0x3052c
  } else {
    r7 = itemAt(st, st.q[1]); // @0x6ef48
  }
  st.q[6] = 0; st.q[7] = 0; // @0x6eef4/@0x6eef8
  const s = st.q[5] & 0xff; // ldrb
  if (s > 2) { if (s === 3) st.q[0] = 0; return; } // @0x6ef38
  if (mode !== 0) st.q[2] = s8(countAll(st.bag)); // @0x6ef60
  if (s === 2) { // @0x6ef6c
    st.q[0] = st.q[1];
    st.q[3] = st.q[1];
    st.qh[1] = s16(itemAt(st, st.q[1]));
    st.qh[2] = -1;
    setMergedItem(st, s16(r7));
    return;
  }
  if (s === 0) {
    // ItemPop_setQuickSelectItemIndex @0x57694: _itemPopupEnable[0] = [1],
    // [2] = the disassembly row of the cursor item.
    st.pop[0] = st.q[1];
    st.pop[2] = getDisAsmIdx(st.content, itemAt(st, st.q[1]));
    st.qh[0] = getDisAsmIdx(st.content, s16(r7)); // @0x6ef30
  }
}

/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function leave(st, out) {
  st.open = false;
  out.left = true;
  // [S05-13] QuickMenu_Close @0x6f958 tails GameFrame_SetElementFunc @0x432f4,
  // which tails MainFrame_ElementPointXY @0x5bec8. Line 0x5becc calls
  // MainFrame_initTouchPoint @0x5be94, clearing the touch point to [-1, -1].
  // Pending quick menu touches are discarded and never forwarded into the room.
  st.touch[0] = -1;
  st.touch[1] = -1;
}

/* QuickMenu_Close @0x6f958. */
/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function close(st, out) {
  changeItem(st, itemAt(st, st.q[1]), st.q[1]);
  st.cursor.shown = 1;
  leave(st, out);
}
