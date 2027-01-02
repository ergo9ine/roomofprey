// @ts-check
/* Extracted from ../quick-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { ITEM_BAG_SLOTS, countAll } from '../item-menu.js';
/**
 * @typedef {Record<string, any>} QuickMenuState
 * @typedef {Record<string, any>} QuickMenuOut
 * @typedef {Record<string, any>} QuickMenuWorld
 * @typedef {Record<string, any>} QuickMenuContent
 * @typedef {{ invenAt: (mark: number) => any, cmdAt: (label: number, type: number) => any }} QuickRenderHelpers
 */

/**
 * @param {QuickMenuState} st
 * @param {any} [opts]
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
export const quickPolicy = (st, opts = null) => resolveRoP2PatchPolicy(opts?.policy ?? st?.policy);

export const ROP2_QUICKMENU_TOTAL = 12; // shiftCurSel3 total 0xc @0x6fd14

export const ROP2_QM_STATE = Object.freeze({ main: 0, inven: 1, merge: 2, pass: 3, errMerge: 4, errDisasm: 5 });

/* _lcdG words of the reference device (+0x48 CX, +0x4a CY, +0x4c W, +0x4e H). */
export const ROP2_QM_LCD = Object.freeze({ cx: 120, cy: 200, w: 240, h: 400 });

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

/**
 * @param {number} k
 * @returns {boolean}
 */
export const isOkKey = (k) => k === -5 || k === 0x35; // MenuFrame_isOkKey @0x6132c

/* Fresh element state: the bss image (`_quick`, `_quickMenu`, `_iQuickLoopCnt`
 *  zeroed; `_iMixedItem` -1 after ItemMenu_extern_init). The host keeps ONE
 *  instance for the session: `_quick` is never re-zeroed between openings. */
/**
 * @param {{ policy?: any }} [options]
 * @returns {QuickMenuState}
 */
export function createRoP2QuickMenu({ policy = null } = {}) {
  return {
    open: false,
    policy,
    q: [0, 0, 0, 0, 0, 0, 0, 0],
    qh: [0, 0, 0],
    menu: { sel: 0, total: 0 },
    loop: 0,
    frame: 0,
    mainFrameInit: false,
    touch: [-1, -1],
    pop: [0, 0, 0, 0],
    mergeIdx: new Array(9).fill(-1),
    cntGetItem: 0,
    mixedItem: -1,
    notifyItem: null,
    roster: [],
    countOnChar: 0,
    bag: new Array(ITEM_BAG_SLOTS).fill(-1),
    cursor: { type: 0, mot: 0, itemType: -1, slot: -1, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
    content: null,
    lcd: ROP2_QM_LCD,
  };
}

/* ---------------------------------------------------------- world helpers */

/* Item_getItem @0x56f04 (`ldrsh [_bag + 2*i]`; slot 12/13 read the next
 *  global, `_itemPopupEnable`). */
/**
 * @param {QuickMenuState} st
 * @param {number} i
 * @returns {number}
 */
export function itemAt(st, i) {
  const k = s8(i);
  if (k >= 0 && k < ITEM_BAG_SLOTS) return st.bag[k];
  if (k === ITEM_BAG_SLOTS) return s16(st.pop[0]);
  if (k === ITEM_BAG_SLOTS + 1) return s16(st.pop[1]);
  return -1;
}

/* `ldrsb [_bag + off]` — QuickMenu_checkTouchPoint @0x6ed68 indexes the
 *  halfword bag by BYTE: even offsets read slot off/2's low byte, odd ones
 *  its high byte (0 for a stored item, 0xff for an empty slot). */
/**
 * @param {QuickMenuState} st
 * @param {number} off
 * @returns {number}
 */
export function bagByte(st, off) {
  if (off < 0 || off >= 2 * ITEM_BAG_SLOTS) return 0;
  const hw = st.bag[off >> 1] & 0xffff;
  return s8(off & 1 ? hw >> 8 : hw);
}

/* Item_getItemSlotNum @0x571d8: first slot below countAll holding `type`. */
/**
 * @param {QuickMenuState} st
 * @param {number} type
 * @returns {number}
 */
export function itemSlotNum(st, type) {
  const n = countAll(st.bag);
  for (let i = 0; i < n; i += 1) if (st.bag[i] === type) return i;
  return -1;
}

/* Cursor_setItemCursor @0x30280. */
/**
 * @param {QuickMenuState} st
 * @param {number} type
 * @param {number} slot
 * @returns {void}
 */
export function setItemCursor(st, type, slot) {
  const c = st.cursor;
  c.itemType = s16(type);
  if (type !== -1) { c.slot = s8(slot); c.type = 1; return; }
  if (c.type === 1) c.type = 0; // @0x302b4 (the foot cursor keeps its own latch @0x302c8)
}

/* GameData_initUseData @0x41fd0. */
/**
 * @param {QuickMenuState} st
 * @returns {void}
 */
function initUseData(st) {
  if (st.useData[0] >= 0) setItemCursor(st, -1, -1);
  st.useData[1] = -1;
  st.useData[0] = -1;
  st.useData[2] = st.hero;
}

/* GameData_changeUseItem @0x4202c: the TYPE only (the +2 slot byte is never
 *  written here); the actor re-homes on the hero unless the bag holds exactly
 *  one item (@0x42050 `cmp r0,#0x1000000` beq). */
/**
 * @param {QuickMenuState} st
 * @param {number} type
 * @param {number} slot
 * @returns {void}
 */
function changeUseItem(st, type, slot) {
  const n = countAll(st.bag);
  st.useData[0] = s16(type);
  if (n !== 1) st.useData[2] = st.hero;
  if (type < 0) initUseData(st);
  setItemCursor(st, type, slot);
}

/* Cursor_changeItem @0x31198: -1 is a no-op. */
/**
 * @param {QuickMenuState} st
 * @param {number} type
 * @param {number} slot
 * @returns {void}
 */
export function changeItem(st, type, slot) {
  if (type === -1) return;
  changeUseItem(st, type, slot);
  if (applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_changeItem:sync-usedata-slot', { type, slot })) {
    st.useData[1] = s8(slot);
  }
  st.cursor.type = 1;
}

/**
 * @param {QuickMenuContent} content
 * @param {number} held
 * @param {Set<number>} seen
 * @returns {any[]}
 */
export function mergeFallbackRecipes(content, held, seen) {
  if (!Array.isArray(content?.recipes)) return [];
  return content.recipes.filter((/** @type {any} */ r) => r && !seen.has(r.id) && (r.in0 === held || r.in1 === held));
}

/**
 * @param {QuickMenuState} st
 * @returns {number}
 */
export function resolveEquippedSlot(st) {
  const cs = s8(st.cursor.slot ?? -1);
  if (cs >= 0 && cs < ITEM_BAG_SLOTS && itemAt(st, cs) === st.cursor.itemType) return cs;
  const found = itemSlotNum(st, st.cursor.itemType);
  return found >= 0 ? found : 0;
}

/* ------------------------------------------------------ ItemPop (mode 1) */
