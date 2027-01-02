// @ts-check
/* Extracted from ../item-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import {
  ITEM_BAG_SLOTS, countAll, getCountDisAsm, getDisAsmIdx, getItemIdxDisAsm, getMixIdx, getMixedOtherIdx, getMixedResultIdx, insertItem, itemGet, itemPolicy, removeItem, s16, s8,
} from './shared.js';
/**
 * @typedef {Record<string, any>} ItemLeafState
 * @typedef {Record<string, any>} ItemLeafCtx
 * @typedef {Record<string, any>} ItemLeafOut
 * @typedef {Record<string, any>} ItemContent
 * @typedef {{ sel: number, total: number, cols: number }} ItemMenuElem
 */

/* ItemMenu_extern_init @0x58bf0 / ItemMenu_init @0x58850 fields. */
/**
 * @param {ItemLeafState} st
 * @param {{ fresh?: boolean }} [options]
 * @returns {void}
 */
export function itemLeafInit(st, { fresh = false } = {}) {
  st.sel = 0; // setMenu @0x58870 (MenuFrame_setSelMenu [0] := 0)
  st.itemState = 0; // ItemMenu_InitTemp @0x56d9c
  st.popupSlot = 0; st.mergeCount = 0; st.popupDisAsm = 0; st.transferFlag = 0; // @0x56da0..0x56dac
  st.mergeIdx = new Array(9).fill(-1); // @0x56db0 loop
  st.popupSel = 0; // initItemPopupList(0) @0x57780
  st.mixedItem = -1; // @0x577a4
  if (fresh || st.warningText === undefined) { st.warningText = -1; st.cntGetItem = 0; st.notifyItem = null; } // extern_init @0x58c6c..0x58c88
  st.charSel = 0; st.charTotal = 0;
  st.charRoster = null;
  st.transferMode = false;
}

/* EventMgr_setEvtPopup(0, 0, item) + SM_PlayEff via ItemMenu_setNotifyItem
 *  @0x57e08: _cntGetItem = n - 1. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafOut} out
 * @param {number} n
 * @param {number} item
 * @returns {void}
 */
export function setNotifyItem(st, out, n, item) {
  st.cntGetItem = s8(n - 1);
  st.notifyItem = item;
  out.sfx = (out.sfx ?? 0) + 1;
}

/* ItemPop_close @0x572c8: state := arg, cursor := the ItemPop slot byte. */
/**
 * @param {ItemLeafState} st
 * @param {number} [state]
 * @returns {void}
 */
export function itemPopClose(st, state = 0) {
  st.itemState = state;
  st.sel = s8(st.popupSlot);
}

/* ItemPop_initItemPopupList(1) @0x57760 + setSelectItemIndex @0x576d8. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @returns {void}
 */
export function openItemPop(st, ctx) {
  st.popupSel = 0; // @0x57780
  const bag = ctx.bag();
  st.popupSlot = st.sel; // strh [_itemMenu] (sign-extended byte)
  st.popupDisAsm = getDisAsmIdx(ctx.content, itemGet(st, bag, st.sel)); // @0x57708
  const chars = ctx.enableChars(); // GameData_getCountEnableChar(0) @0x57714
  if (chars <= 0) st.transferFlag = -2; // @0x57744 strhle
  st.mixedItem = -1; // @0x577a4
  st.itemState = 1; // ItemMenu_setState(1) @0x57dfc
}

/**
 * @param {ItemContent} content
 * @param {number} held
 * @param {Set<number>} seen
 * @returns {any[]}
 */
function mergeFallbackRecipes(content, held, seen) {
  if (!Array.isArray(content?.recipes)) return [];
  return content.recipes.filter((/** @type {any} */ r) => r && !seen.has(r.id) && (r.in0 === held || r.in1 === held));
}

/* ItemPop_setMergedItem(type, 0) @0x57300. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @param {number} held
 * @returns {void}
 */
export function setMergedItem(st, ctx, held) {
  let count = 0;
  const seen = new Set();
  for (let i = 0; i < 3; i += 1) {
    const mix = getMixIdx(ctx.content, held, i);
    if (mix < 0) { st.mergeIdx[i] = -1; continue; } // @0x5734c strhmi (only the partner cell)
    seen.add(mix);
    st.mergeIdx[i] = getMixedOtherIdx(ctx.content, mix, held);
    st.mergeIdx[3 + i] = getMixedResultIdx(ctx.content, mix, 0);
    st.mergeIdx[6 + i] = getMixedResultIdx(ctx.content, mix, 1);
    count += 1;
  }
  if (count < 3) {
    const extra = mergeFallbackRecipes(ctx.content, held, seen);
    if (extra.length > 0 && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_setMergedItem:symmetric-recipe-fallback', { held, recipeId: extra[0].id })) {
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
  st.mergeCount = count === 0 ? -1 : count; // @0x573ac moveq 0xffff
  st.sel = 0; // @0x573cc strb sb(=0),[_itemMenu]
  st.itemState = 2;
}

/* ItemPop_processItemMerge(partnerType, 0) @0x57f4c. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @param {number} partner
 * @param {ItemLeafOut} out
 * @returns {void}
 */
export function processItemMerge(st, ctx, partner, out) {
  const held = itemGet(st, ctx.bag(), st.popupSlot);
  let pair = null;
  for (let i = 0; i < 3; i += 1) if (st.mergeIdx[i] === partner) { pair = [st.mergeIdx[3 + i], st.mergeIdx[6 + i]]; break; }
  if (!pair && Array.isArray(ctx.content?.recipes)) {
    const sym = ctx.content.recipes.find((/** @type {any} */ r) => r && ((r.in0 === held && r.in1 === partner) || (r.in1 === held && r.in0 === partner)));
    if (sym && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_processItemMerge:symmetric-recipe-fallback', { held, partner, recipeId: sym.id })) {
      pair = [s16(sym.result0 ?? -1), s16(sym.result1 ?? -1)];
    }
  }
  if (!pair || (pair[0] === -1 && pair[1] === -1)) { st.itemState = 3; out.verdict = 'merge-failed'; return; } // @0x57fa4 / @0x58004
  const [r0, r1] = pair;
  const bag = ctx.bag().slice();
  const partnerSlot = st.sel;
  const hi = Math.max(st.sel, s16(st.popupSlot)); // @0x58038 movge
  const lo = Math.min(st.sel, s16(st.popupSlot)); // @0x58058
  removeItem(bag, s8(hi));
  removeItem(bag, s8(lo));
  const inserted = [];
  if (r0 !== -1) { if (insertItem(bag, r0)) inserted.push(r0); setNotifyItem(st, out, 1, r0); } // @0x5807c/@0x58088
  if (r1 !== -1) {
    if (insertItem(bag, r1)) inserted.push(r1); // @0x5809c
    if (r0 === -1) setNotifyItem(st, out, 1, r1); // @0x580a0 cmn r8 → @0x5811c
    else st.mixedItem = r1; // @0x580b0
  }
  // ORIGINAL-BUG P2-S11-04: Two-result combinations set selection to countAll-1, which increments to countAll (empty slot) on notice ack
  const twoResults = r0 !== -1 && r1 !== -1;
  if (twoResults && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_processItemMerge:two-result-sel', { countAll: countAll(bag) })) {
    st.sel = s8(Math.max(0, countAll(bag) - 2));
  } else {
    st.sel = s8(countAll(bag) - 1); // @0x580f0
  }
  st.warningText = 6; // @0x5810c
  st.itemState = 0; // @0x58118
  out.verdict = 'merged';
  out.intent = { type: 'combine', held: s16(st.popupSlot), partner: partnerSlot, heldType: held, partnerType: partner, results: [r0, r1], inserted, bag };
}

/* ItemPop_processItemDisAsm(row, slot, 0) @0x57e4c. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @param {number} row
 * @param {number} slot
 * @param {ItemLeafOut} out
 * @returns {void}
 */
export function processItemDisAsm(st, ctx, row, slot, out) {
  if (row < 0) { st.itemState = 4; out.verdict = 'disasm-refused'; return; } // @0x57f24
  const bag = ctx.bag().slice();
  const n = getCountDisAsm(ctx.content, row);
  const freeSlots = ITEM_BAG_SLOTS - countAll(bag);
  if (freeSlots < n - 1 && applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_processItemDisAsm:bag-space-guard', { row, slot, outputs: n, freeSlots })) {
    st.itemState = 4;
    out.verdict = 'disasm-refused';
    return;
  }
  const type = itemGet(st, bag, slot);
  removeItem(bag, slot); // @0x57e80
  const outputs = [];
  const inserted = [];
  for (let k = 0; k < n; k += 1) {
    const t = getItemIdxDisAsm(ctx.content, row, k);
    outputs.push(t);
    if (insertItem(bag, t)) inserted.push(t & 0xff); // @0x57eac (a full bag drops the rest)
  }
  setNotifyItem(st, out, n, getItemIdxDisAsm(ctx.content, row, 0)); // @0x57ee0
  itemPopClose(st, 0); // @0x57ee8
  st.sel = s8(countAll(bag) - n); // @0x57ef4 rsb
  out.verdict = 'disassembled';
  out.intent = { type: 'disassemble', slot, itemType: type, row, outputs, inserted, bag };
}

/* ItemMenu_checkGetItemList @0x581f4 (runs on OK while the notify stands). */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {boolean}
 */
export function checkGetItemList(st, ctx, out) {
  if (st.mixedItem >= 0) { // @0x58210
    const item = st.mixedItem;
    setNotifyItem(st, out, 1, item);
    st.mixedItem = -1; // @0x58280
    return true;
  }
  if (st.cntGetItem > 0) { // @0x58224
    const total = getCountDisAsm(ctx.content, st.popupDisAsm);
    const item = getItemIdxDisAsm(ctx.content, st.popupDisAsm, total - st.cntGetItem); // @0x58244
    setNotifyItem(st, out, st.cntGetItem, item);
    return true;
  }
  return false;
}

/* ItemPop_select @0x588d0 (GameData_initUseData @0x588e8 runs FIRST, on
 *  every row — the host disarms the item cursor for each confirm). */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @param {ItemLeafOut} out
 * @returns {void}
 */
export function itemPopSelect(st, ctx, out) {
  out.initUseData = true;
  const bag = ctx.bag();
  switch (st.popupSel) {
    case 0: { // @0x5896c: setUseItem → setUseChar(_iCurPlayerIdx) → setUseItemMode → GameMenu_Close
      const slot = s16(st.popupSlot);
      const type = itemGet(st, bag, slot);
      itemLeafInit(st); // setUseItemMode @0x588c4 → ItemMenu_init
      out.verdict = 'use';
      out.intent = { type: 'use', slot, itemType: type };
      out.leave = 'close';
      return;
    }
    case 1: // @0x58944 setMergedItem(bag[slot], 0)
      setMergedItem(st, ctx, itemGet(st, bag, st.popupSlot));
      out.verdict = 'merge-arm';
      out.intent = { type: 'combine-arm', slot: s16(st.popupSlot), itemType: itemGet(st, bag, st.popupSlot) };
      return;
    case 2: // @0x58928 processItemDisAsm(_itemPopupEnable[2], (s8)_itemPopupEnable[0], 0)
      processItemDisAsm(st, ctx, s16(st.popupDisAsm), s8(st.popupSlot), out);
      if (out.verdict === 'disasm-refused') {
        out.intent = { type: 'disassemble-refused', slot: s16(st.popupSlot) };
        if (applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_select:skip-init-usedata-on-refusal', { popupSel: 2, verdict: 'disasm-refused' })) {
          delete out.initUseData;
        }
      }
      return;
    case 3: // @0x58910: blocked while the transfer flag is -2
      if (st.transferFlag === -2) {
        out.verdict = 'transfer-blocked';
        out.intent = { type: 'transfer-blocked' };
        if (applyRoP2Patch(itemPolicy(st, ctx), 'ROP2-B18', 'ItemPop_select:skip-init-usedata-on-refusal', { popupSel: 3, verdict: 'transfer-blocked' })) {
          delete out.initUseData;
        }
        return;
      }
      // CharSelMenu_OnMsgOpen @0x2fef8: setUseItem, CharMenu_init(0,0) — the
      // picker is its own element over _charMenu; the item cursor stands.
      st.transferMode = true;
      st.transferItemSel = st.sel;
      st.charTotal = ctx.enableChars();
      st.charRoster = ctx.roster?.() ?? [];
      st.sel = 0; // CharMenu_init → MenuFrame_closeMenu @0x2feac
      out.verdict = 'transfer-open';
      out.intent = { type: 'enter-transfer-char', slot: s16(st.popupSlot), itemType: itemGet(st, bag, st.popupSlot) };
      return;
    default:
      out.verdict = 'consume';
  }
}
