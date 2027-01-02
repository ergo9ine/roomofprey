// @ts-check
/* Extracted from ../quick-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { ITEM_BAG_SLOTS, countAll, keyLeftRight, shiftCurSel3 } from '../item-menu.js';
import { checkGetItemList, close, initFrame, leave, processItemMerge, setState } from './actions.js';
import {
  ROP2_QM_LCD, ROP2_QUICKMENU_TOTAL, changeItem, isOkKey, itemAt, quickPolicy, resolveEquippedSlot, s16, s8, setItemCursor,
} from './shared.js';
/**
 * @typedef {Record<string, any>} QuickMenuState
 * @typedef {Record<string, any>} QuickMenuOut
 * @typedef {Record<string, any>} QuickMenuWorld
 * @typedef {Record<string, any>} QuickMenuContent
 * @typedef {{ invenAt: (mark: number) => any, cmdAt: (label: number, type: number) => any }} QuickRenderHelpers
 */

/* QuickMenu_OnMsgOpen(mode) @0x7090c. `world` = { bag (native 12 slots),
 *  roster (enabled char ids), cursor, useData, hero, content, lcd? }.
 *  Returns false when the guard refuses (hidden or foot cursor; mode 0 also
 *  needs items and an armed item cursor). */
/**
 * @param {QuickMenuState} st
 * @param {QuickMenuWorld} world
 * @param {number} [mode]
 * @returns {boolean}
 */
export function openRoP2QuickMenu(st, world, mode = 1) {
  // The GameFrame touch gate consumed _tPoint before KeyProc opened us
  // (@0x458d8 → @0x458e4, even when the open itself is refused): nothing
  // is ever pending at (re)open.
  st.touch = [-1, -1];
  st.content = world.content ?? st.content;
  st.lcd = world.lcd ?? st.lcd ?? ROP2_QM_LCD;
  st.bag = world.bag.slice(0, ITEM_BAG_SLOTS);
  while (st.bag.length < ITEM_BAG_SLOTS) st.bag.push(-1);
  st.cursor = { ...world.cursor };
  st.useData = world.useData.slice(0, 3);
  st.hero = world.hero ?? 0;
  if (!st.cursor.shown || st.cursor.type === 2) return false; // @0x70930/@0x7093c
  if (mode === 0 && (countAll(st.bag) <= 0 || st.cursor.type !== 1)) return false; // @0x70958/@0x70964
  if (st.cursor.itemType === -1) { // @0x7097c
    setItemCursor(st, itemAt(st, 0), 0); // @0x70a40
    st.q[1] = 0;
  } else {
    const eqSlot = resolveEquippedSlot(st);
    if (eqSlot !== s8(st.q[1]) && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_OnMsgOpen:sync-equipped-slot', { prevSlot: st.q[1], slot: eqSlot })) {
      st.q[1] = s8(eqSlot);
    }
  }
  st.notifyItem = null; // EventMgr_closeEvtPopup @0x70984
  st.roster = Array.isArray(world.roster) ? world.roster.slice(0, 9) : [];
  st.countOnChar = s8(st.roster.length); // strb @0x709a8
  const total = st.countOnChar > 0 ? 3 : 2; // @0x709b4
  st.menu = { sel: 1, total }; // MenuFrame_setSelMenu(_quickMenu, n, 1, n, 1) @0x709cc
  st.cursor.shown = 0; // Cursor_setShow(0) @0x709d4
  setState(st, mode, 1); // @0x709e0
  st.mainFrameInit = false; // the host applies the open's MainFrame_InitFrame reset itself
  st.open = true;
  return true;
}

/* QuickMenu_KeyPressed @0x70a84 (MainFrame_KeyPressed dispatch). Returns
 *  { left?, sfx?, bag? } — `bag` describes a merge/disassembly the host
 *  journals; the element's bag/cursor/useData are already updated. */
/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @returns {QuickMenuOut}
 */
export function rop2QuickMenuKey(st, code) {
  /** @type {QuickMenuOut} */
  const out = {};
  if (!st.open) return out;
  keyPressed(st, code, out);
  out.mainFrameInit = st.mainFrameInit === true;
  st.mainFrameInit = false;
  return out;
}

/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function keyPressed(st, code, out) {
  if (st.loop !== 0) { // @0x70aa4: a touch scroll owns the arrows
    const s = st.q[5] & 0xff;
    if (code !== -3 && code !== -4 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_KeyPressed:scroll-ignore-non-lr', { code, state: s, loop: st.loop })) {
      return;
    }
    if (s === 1) { st.q[1] = shiftCurSel3(st.q[1], ROP2_QUICKMENU_TOTAL, code); return; } // @0x70b94
    if (s === 2) { st.q[0] = shiftCurSel3(st.q[0], ROP2_QUICKMENU_TOTAL, code); return; } // @0x70b7c
  }
  if (st.notifyItem !== null) { // EventMgr_isNtPopup @0x70ac0
    if (!isOkKey(code) && code !== -16) return; // @0x70b0c
    if (checkGetItemList(st, out)) return;
    const n = countAll(st.bag);
    setItemCursor(st, itemAt(st, s8(n - 1)), s8(n - 1)); // @0x70be0
    st.notifyItem = null; // EventMgr_closeEvtPopup @0x70be4
    close(st, out);
    return;
  }
  switch (st.q[5]) {
    case 0: mainKey(st, code, out); return;
    case 1: invenKey(st, code, out); return;
    case 2: mergeKey(st, code, out); return;
    case 3: passKey(st, code, out); return;
    case 4: setState(st, 2, 0); return; // @0x70b54
    case 5: setState(st, 1, 0); break; // @0x70b64
    default:
  }
}

/* QuickMenu_MainKey @0x70778 (table k+0x10 ≤ 0x48). */
/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function mainKey(st, code, out) {
  if (code === -16 || code === 0x23) { close(st, out); return; } // @0x708f8 (-16, '#')
  if (isOkKey(code)) { initFrame(st); st.q[7] = 1; return; } // @0x708e0
  if (code === -4 || code === -3 || code === 0x34 || code === 0x36) { keyLeftRight(st.menu, code); return; } // @0x708cc
  if (code === -2 || code === 0x38) setState(st, 1, 0); // @0x708bc
}

/* QuickMenu_InvenKey @0x6fb94 (table k+0x10 ≤ 0x46). */
/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function invenKey(st, code, out) {
  if (code === -16 || code === -5 || code === 0x33 || code === 0x35) { // @0x6fd24
    const t = itemAt(st, st.q[1]);
    if (t === -1) {
      st.cursor.type = 0; st.cursor.mot = 0; // Cursor_setCursorMot(0,0,0) @0x6fd90
      out.resetMot = true; // signal: the host must reset motion/dir/cells on roomCursor.visual
    } else {
      changeItem(st, t, st.q[1]);
    }
    close(st, out);
    return;
  }
  if (code === -3 || code === 0x34 || code === -4 || code === 0x36) { // @0x6fcec
    st.q[6] = code === -3 || code === 0x34 ? -1 : 1;
    st.q[1] = shiftCurSel3(st.q[1], ROP2_QUICKMENU_TOTAL, code);
    return;
  }
  if ((code === -1 || code === 0x32) && itemAt(st, st.q[1]) !== -1) setState(st, 0, 0); // @0x6fccc
}

/* QuickMenu_MergeKey @0x6f99c. */
/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function mergeKey(st, code, out) {
  if (code === -16 || code === -2 || code === 0x38) { setState(st, 0, 0); return; } // @0x6fb30
  if (isOkKey(code)) { // @0x6fadc
    if (st.q[3] === st.q[0] || itemAt(st, st.q[0]) === -1) return;
    st.qh[2] = s16(itemAt(st, st.q[0])); // @0x6fb58
    processItemMerge(st, itemAt(st, st.q[0]), out);
    return;
  }
  if (code === -3 || code === 0x34 || code === -4 || code === 0x36) { // @0x6faf8
    st.q[6] = code === -3 || code === 0x34 ? -1 : 1;
    st.q[0] = shiftCurSel3(st.q[0], ROP2_QUICKMENU_TOTAL, code);
  }
}

/* QuickMenu_PassKey @0x6f750. LEFT/RIGHT walk the item over countAll with
 *  only '4' stepping back (@0x6f8cc `cmp r0,#0x34`: the -3 arrow steps
 *  FORWARD); UP/DOWN walk the char row over the roster. */
/**
 * @param {QuickMenuState} st
 * @param {number} code
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function passKey(st, code, out) {
  if (code === -16) { setState(st, 0, 0); return; } // @0x6f938
  if (isOkKey(code)) { // @0x6f8f0
    changeItem(st, itemAt(st, st.q[1]), st.q[1]);
    st.useData[2] = s8(st.roster[st.q[0]] ?? 0); // GameData_setUseChar(_enAbledCharIdx[[0]]) @0x6f920
    // ItemPop_setUseItemMode @0x5888c: re-arm from _useData {type, +2 slot}.
    setItemCursor(st, st.useData[0], st.useData[1]);
    st.cursor.shown = 1;
    // ItemPop_close(0) @0x588bc + ItemMenu_init @0x588c4 → ItemMenu_InitTemp
    // @0x56d9c: the shared ItemPop globals reset (the item menu's own
    // cursor/state bytes are re-initialised when it next opens).
    st.pop = [0, 0, 0, 0];
    st.mergeIdx.fill(-1);
    st.mixedItem = -1;
    out.passChar = st.useData[2];
    leave(st, out);
    return;
  }
  if (code === -4 || code === -3 || code === 0x34 || code === 0x36) { // @0x6f8c8
    // ORIGINAL-BUG P2-S11-V01: QuickMenu_PassKey compares only with 0x34 so LEFT (-3) moves rightward (-4)
    const isLeft = code === 0x34
      || (code === -3 && applyRoP2Patch(st.policy, 'ROP2-B13', 'QuickMenu_PassKey:left-arrow-direction'));
    st.q[1] = shiftCurSel3(st.q[1], st.q[2], isLeft ? -3 : -4);
    return;
  }
  if (code === -1 || code === -2 || code === 0x32 || code === 0x38) { // @0x6f894
    st.q[0] = shiftCurSel3(st.q[0], st.countOnChar, code === -1 || code === 0x32 ? -3 : -4);
  }
}

/* ---------------------------------------------------------------- touch */
