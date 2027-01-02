// @ts-check
/* Extracted from ../item-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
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
export const isOk = (k) => OK_KEYS.has(k);

/**
 * @param {ItemLeafState} st
 * @param {ItemLeafCtx} ctx
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
export const itemPolicy = (st, ctx) => resolveRoP2PatchPolicy(ctx?.policy ?? st?.policy);

/**
 * @param {number} v
 * @returns {number}
 */
export const s8 = (v) => ((v & 0xff) << 24) >> 24;

/**
 * @param {number} v
 * @returns {number}
 */
export const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/* C `%` (truncating, the __aeabi_idivmod remainder). */
/**
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export const cmod = (a, b) => (b === 0 ? 0 : a - b * Math.trunc(a / b));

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
export function keyUpDownRow(elem, key) {
  if (key === -1 || key === 0x32) { shiftRow(elem, -3); return true; }
  if (key === -2 || key === 0x38) { shiftRow(elem, -4); return true; }
  return false;
}

/* The element views over the owner state (setMenu @0x61374 records). */
/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
export function itemElem(st) {
  return { get sel() { return st.sel; }, set sel(v) { st.sel = v; }, total: ITEM_BAG_SLOTS, cols: 6 }; // ItemMenu_init setMenu(2,6,12)
}

/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
export function popupElem(st) {
  return { get sel() { return st.popupSel; }, set sel(v) { st.popupSel = v; }, total: 4, cols: 4 }; // initItemPopupList setMenu(1,4,4)
}

/**
 * @param {ItemLeafState} st
 * @returns {ItemMenuElem}
 */
export function charElem(st) {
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
