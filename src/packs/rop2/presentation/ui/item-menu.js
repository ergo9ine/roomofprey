// @ts-check
/* RoP2 (game pack 2) in-game ITEM leaf — the native `ItemMenu_*` /
 *  `ItemPop_*` / `Item_*` state machine and the CharSelMenu transfer picker,
 *  instruction for instruction (libroomofprey2.arm32). Pure: the functions
 *  mutate the menu owner's state object and return a verdict; the host runs
 *  the bag verbs the verdict names. Golden vectors: the Unicorn run of the
 *  real code in tests/fixtures/rop2-parity-items-menus/itemmenu-vectors.json
 *  (tools/rop-audit/rop2-itemmenu-cpu.py).
 *
 *  Native globals mirrored on the owner state:
 *   sel          _itemMenu[0]            (6x2 grid, total 12 — ItemMenu_init @0x58850)
 *   itemState    _itemMenuState 0..4     (0 browse, 1 ItemPop, 2 merge pick,
 *                                          3 merge failed, 4 disassembly refused)
 *   popupSel     _itemPopup[0]           (1 row x 4 cols — initItemPopupList @0x57760)
 *   popupSlot    _itemPopupEnable[0]     (the slot the ItemPop opened on)
 *   mergeCount   _itemPopupEnable[1]     (setMergedItem @0x573b4)
 *   popupDisAsm  _itemPopupEnable[2]     (ItemData_getDisAsmIdx @0x57708)
 *   transferFlag _itemPopupEnable[3]     (-2 when no passable char @0x57748)
 *   mergeIdx     _itemMergeIdx[9]        (partner / result0 / result1 x 3)
 *   warningText  _iWarningText           (6 after a merge, -1 once the notify closes)
 *   cntGetItem   _cntGetItem, mixedItem _iMixedItem, notifyItem = the open
 *                _evtNtPopup type-0 param (null = closed)
 *   charSel/charTotal  _charMenu[0]/[1] while the CharSelMenu picker owns keys.
 *
 *  Key codes are the native ones (MenuFrame_isOkKey @0x6132c: -5/'5';
 *  isCancelKey @0x61340: -16; UP -1/'2', DOWN -2/'8', LEFT -3/'4', RIGHT
 *  -4/'6'; digits 0x30..0x39, '*' 0x2a, '#' 0x23).
 */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {Record<string, any>} ItemLeafState
 * @typedef {Record<string, any>} ItemLeafCtx
 * @typedef {Record<string, any>} ItemLeafOut
 * @typedef {Record<string, any>} ItemContent
 * @typedef {{ sel: number, total: number, cols: number }} ItemMenuElem
 */

export const ITEM_BAG_SLOTS = 12; // Item_findBlankSlot @0x56e44 cmp #0xb / removeItem @0x56fd8
const OK_KEYS = new Set([-5, 0x35]);
/**
 * @param {number} k
 * @returns {boolean}
 */
const isOk = (k) => OK_KEYS.has(k);
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
const itemPolicy = (st, ctx) => resolveRoP2PatchPolicy(ctx?.policy ?? st?.policy);

/**
 * @param {number} v
 * @returns {number}
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {number} v
 * @returns {number}
 */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
/* C `%` (truncating, the __aeabi_idivmod remainder). */
/**
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
const cmod = (a, b) => (b === 0 ? 0 : a - b * Math.trunc(a / b));

/* ------------------------------------------------------------ MenuFrame */

/* MenuFrame_shiftCurSel3 @0x6126c: '4' → -1, '6'/-4 → +1, EVERY other key
 *  → -1 (the fall-through at @0x61288), modulo total, as an s8 byte. */
/**
 * @param {number} cur
 * @param {number} total
 * @param {number} key
 * @returns {number}
 */
export function shiftCurSel3(cur, total, key) {
  const next = key === 0x36 || key === -4 ? cmod(cur + 1, total) : cmod(cur - 1 + total, total);
  return s8(next);
}
/* MenuFrame_keyLeftRight @0x612f4: only -3/'4' (left) and -4/'6' (right). */
/**
 * @param {ItemMenuElem} elem
 * @param {number} key
 * @returns {void}
 */
export function keyLeftRight(elem, key) {
  if (key === -3 || key === 0x34) elem.sel = shiftCurSel3(elem.sel, elem.total, -3);
  else if (key === -4 || key === 0x36) elem.sel = shiftCurSel3(elem.sel, elem.total, -4);
}
/* MenuFrame_getMaxLine @0x615ac: (total + cols - 1) / cols. */
/**
 * @param {ItemMenuElem} elem
 * @returns {number}
 */
function maxLine(elem) { return s8(Math.trunc((elem.total + elem.cols - 1) / elem.cols)); }
/* MenuFrame_shiftRow @0x615d0 (dir -3 up / -4 down), byte-exact. */
/**
 * @param {ItemMenuElem} elem
 * @param {number} dir
 * @returns {void}
 */
export function shiftRow(elem, dir) {
  const ml = maxLine(elem);
  if (ml <= 1) return; // @0x615ec
  const sel = elem.sel & 0xff;
  const { cols, total } = elem;
  if (dir === -4) {
    if (s8(total) - s8(cols) > s8(sel)) { elem.sel = s8(sel + cols); return; } // @0x61660
    let r = (cols * (1 - ml) + sel) & 0xff; // @0x61678 mla
    if (r & 0x80) r = (total - 1) & 0xff; // @0x61680
    elem.sel = s8(r);
    return;
  }
  if (s8(sel) >= s8(cols)) { elem.sel = s8(sel - cols); return; } // @0x61604
  let r = (cols * (ml - 1) + sel) & 0xff; // @0x61628 mla
  if (s8(r) >= s8(total)) r = (total - 1) & 0xff; // @0x61634
  elem.sel = s8(r);
}
/* MenuFrame_keyUpDown @0x616e0: -1/'2' up, -2/'8' down, others ignored. */
/**
 * @param {ItemMenuElem} elem
 * @param {number} key
 * @returns {void}
 */
export function keyUpDown(elem, key) {
  if (key === -1 || key === 0x32) shiftRow(elem, -3);
  else if (key === -2 || key === 0x38) shiftRow(elem, -4);
}
/* MenuFrame_keyUpDownRow @0x61690: keyUpDown that reports whether it ran. */
/**
 * @param {ItemMenuElem} elem
 * @param {number} key
 * @returns {boolean}
 */
function keyUpDownRow(elem, key) {
  if (key === -1 || key === 0x32) { shiftRow(elem, -3); return true; }
  if (key === -2 || key === 0x38) { shiftRow(elem, -4); return true; }
  return false;
}

/* The element views over the owner state (setMenu @0x61374 records). */
/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
function itemElem(st) {
  return { get sel() { return st.sel; }, set sel(v) { st.sel = v; }, total: ITEM_BAG_SLOTS, cols: 6 }; // ItemMenu_init setMenu(2,6,12)
}
/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
function popupElem(st) {
  return { get sel() { return st.popupSel; }, set sel(v) { st.popupSel = v; }, total: 4, cols: 4 }; // initItemPopupList setMenu(1,4,4)
}
/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
function charElem(st) {
  return { get sel() { return st.sel; }, set sel(v) { st.sel = v; }, total: st.charTotal, cols: 1 }; // CharMenu_init setMenu(n,1,n)
}

/* ---------------------------------------------------------- bag + tables */

/* The native 12-slot `_bag` from the host's compact inventory: `Item_insertItem
 *  @0x56ee0` stores the u8 type (`and r4,r4,#0xff`), so 128..255 stay
 *  POSITIVE (the port's s8 slots are masked back here). */
/**
 * @param {readonly any[]} inventory
 * @returns {number[]}
 */
export function nativeBag(inventory) {
  const bag = new Array(ITEM_BAG_SLOTS).fill(-1);
  const inv = Array.isArray(inventory) ? inventory : [];
  for (let i = 0; i < Math.min(ITEM_BAG_SLOTS, inv.length); i += 1) bag[i] = Number.isInteger(inv[i]) && inv[i] !== -1 ? inv[i] & 0xff : -1;
  return bag;
}
/* Item_getItem @0x56f04: `ldrsh [_bag + 2*i]`. The cursor can stand on slot
 *  12 after a two-result merge (@0x58b18 add #1): that halfword is the next
 *  global, `_itemPopupEnable[0]` (_bag @0xa2c38 + 24 = @0xa2c50). */
/**
 * @param {ItemLeafState} st
 * @param {number[]} bag
 * @param {number} i
 * @returns {number}
 */
export function itemGet(st, bag, i) {
  const k = s8(i);
  if (k >= 0 && k < ITEM_BAG_SLOTS) return bag[k];
  if (k === ITEM_BAG_SLOTS) return s16(st.popupSlot);
  if (k === ITEM_BAG_SLOTS + 1) return s16(st.mergeCount);
  return -1;
}
/**
 * @param {number[]} bag
 * @returns {number}
 */
export function countAll(bag) { // Item_getCountAll @0x56f7c: first -1 ends the count
  let n = 0;
  while (n < ITEM_BAG_SLOTS && bag[n] !== -1) n += 1;
  return n;
}
/**
 * @param {number[]} bag
 * @param {number} idx
 * @returns {void}
 */
export function removeItem(bag, idx) { // Item_removeItem @0x56fd4 (shift down, slot 11 cleared)
  if (idx > 10) { bag[11] = -1; return; }
  for (let i = idx; i <= 10; i += 1) {
    bag[i] = bag[i + 1];
    if (bag[i] === -1) return; // @0x5700c / @0x57038: stops at the first hole
  }
  bag[11] = -1;
}
/**
 * @param {number[]} bag
 * @param {number} type
 * @returns {boolean}
 */
export function insertItem(bag, type) { // Item_insertItem @0x56eb4 → findBlankSlot(0)
  const i = bag.indexOf(-1);
  if (i < 0) return false; // full: the item is dropped (@0x56ef4 returns 0)
  bag[i] = type & 0xff;
  return true;
}

/* d/DI_2..4 byte readers (CSV_getByte @0x56a10 = ldrsb; content.json holds
 *  the decoded bytes, provenance block of public/assets2/content.json). */
/**
 * @param {ItemContent} content
 * @param {number} type
 * @returns {any}
 */
function itemRow(content, type) {
  return content?.itemById?.get?.(type) ?? (Array.isArray(content?.items) ? content.items.find((i) => i?.id === type) : null) ?? null;
}
/**
 * @param {ItemContent} content
 * @param {any} id
 * @returns {any}
 */
function recipeRow(content, id) {
  return content?.recipeById?.get?.(id) ?? (Array.isArray(content?.recipes) ? content.recipes.find((r) => r?.id === id) : null) ?? null;
}
/**
 * @param {ItemContent} content
 * @param {any} id
 * @returns {any}
 */
function disasmRow(content, id) {
  return content?.disasmById?.get?.(id) ?? (Array.isArray(content?.disassembly) ? content.disassembly.find((d) => d?.id === id) : null) ?? null;
}
/**
 * @param {number} v
 * @returns {number}
 */
const u8m1 = (v) => { if (!Number.isInteger(v)) return -1; const b = v & 0xff; return b === 0xff ? -1 : b; }; // getMixed*Idx @0x56acc: and #0xff; 0xff → -1 (an absent byte reads as the sentinel)
/**
 * @param {ItemContent} content
 * @param {number} type
 * @param {number} i
 * @returns {number}
 */
export function getMixIdx(content, type, i) { const it = itemRow(content, type); return it && Array.isArray(it.mix) ? s8(it.mix[i] ?? -1) : -1; } // @0x56bcc (2,id,2+i)
/**
 * @param {ItemContent} content
 * @param {number} type
 * @returns {number}
 */
export function getDisAsmIdx(content, type) { const it = itemRow(content, type); return it ? s8(it.disAsm ?? -1) : -1; } // @0x56bac (2,id,5)
/**
 * @param {ItemContent} content
 * @param {number} mix
 * @param {number} k
 * @returns {number}
 */
function getMixedItemIdx(content, mix, k) { const r = recipeRow(content, mix); return r ? u8m1(k === 0 ? r.in0 : r.in1) : -1; } // @0x56ae8 (3,id,2+k)
/**
 * @param {ItemContent} content
 * @param {number} mix
 * @param {number} k
 * @returns {number}
 */
export function getMixedResultIdx(content, mix, k) { const r = recipeRow(content, mix); return r ? u8m1(k === 0 ? r.result0 : r.result1) : -1; } // @0x56ab4 (3,id,4+k)
/**
 * @param {ItemContent} content
 * @param {number} mix
 * @param {number} held
 * @returns {number}
 */
export function getMixedOtherIdx(content, mix, held) { // @0x56b1c
  const a = getMixedItemIdx(content, mix, 0);
  return a === held ? getMixedItemIdx(content, mix, 1) : a;
}
/**
 * @param {ItemContent} content
 * @param {number} row
 * @param {number} k
 * @returns {number}
 */
export function getItemIdxDisAsm(content, row, k) { // @0x56b54 (4,row,2+k) ldrsb
  const d = disasmRow(content, row);
  const slots = Array.isArray(d?.slots) ? d.slots : (Array.isArray(d?.outputs) ? d.outputs : []);
  return s8(slots[k] ?? -1);
}
/**
 * @param {ItemContent} content
 * @param {number} row
 * @returns {number}
 */
export function getCountDisAsm(content, row) { // @0x56b74: output 0 is assumed, 1/2 by sign
  let n = getItemIdxDisAsm(content, row, 1) & 0x8000 ? 1 : 2;
  if (!(getItemIdxDisAsm(content, row, 2) & 0x8000)) n += 1;
  return n;
}

/* ---------------------------------------------------------- state machine */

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
function setNotifyItem(st, out, n, item) {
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
function itemPopClose(st, state = 0) {
  st.itemState = state;
  st.sel = s8(st.popupSlot);
}
/* ItemPop_initItemPopupList(1) @0x57760 + setSelectItemIndex @0x576d8. */
/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @returns {void}
 */
function openItemPop(st, ctx) {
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
function setMergedItem(st, ctx, held) {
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
function processItemMerge(st, ctx, partner, out) {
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
function processItemDisAsm(st, ctx, row, slot, out) {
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
function checkGetItemList(st, ctx, out) {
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
function itemPopSelect(st, ctx, out) {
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

/**
 * @param {number} x
 * @param {number} y
 * @param {number} zx
 * @param {number} zy
 * @param {number} w
 * @param {number} h
 * @returns {boolean}
 */
export const inZone = (x, y, zx, zy, w, h) => x >= zx && x <= zx + w && y >= zy && y <= zy + h; // MainFrame_isPointInZone @0x5ba4c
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
