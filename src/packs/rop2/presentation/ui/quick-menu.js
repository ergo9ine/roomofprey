// @ts-check
/* RoP2 (game pack 2) QUICK ITEM BAG — the native `QuickMenu_*` element
 *  (the idle '3' key / quick-row cell 3: GameFrame_KeyProc @0x44fbc →
 *  QuickMenu_OnMsgOpen(1) @0x7090c), instruction for instruction
 *  (libroomofprey2.arm32). Pure: the functions mutate the element state and
 *  report what left the element; the host mirrors the native world (bag,
 *  cursor, _useData) back into the session. Golden vectors: the Unicorn run
 *  of the real code, tests/fixtures/rop2-parity-items-menus/quickmenu-vectors.json
 *  (tools/rop-audit/rop2-quickmenu-cpu.py), replayed by
 *  tests/rop2-parity-items-menus.test.js — state after every key/tap/frame and
 *  every draw leaf of every frame.
 *
 *  Native globals mirrored on the state:
 *   q[0..7]  `_quick` bytes (s8): [0] merge PARTNER cursor / pass CHAR row,
 *            [1] bag cursor, [2] Item_getCountAll, [3] merge HELD slot,
 *            [4] fade latch (initFrame), [5] state (0 command row, 1 bag,
 *            2 merge pick, 3 pass-to-char, 4 merge failed, 5 disassembly
 *            refused), [6] slide latch (-1/+1 for one frame), [7] confirm
 *            (the command runs inside the NEXT Render)
 *   qh[0..2] `_quick+8/+0xa/+0xc` (s16): disassembly row, held type, partner type
 *   menu     `_quickMenu` MenuFrame (sel starts at 1 = 조합, total 2|3)
 *   loop     `_iQuickLoopCnt` (touch scroll steps Quick_checkLoop replays)
 *   frame    `mainFrame` word 0 (MainFrame_Process @0x5bfb4 ++, InitFrame 0)
 *   pop/mergeIdx/cntGetItem/mixedItem/notifyItem  the ItemPop globals the
 *            quick verbs share with the item menu (`_itemPopupEnable[4]`,
 *            `_itemMergeIdx[9]`, `_cntGetItem`, `_iMixedItem`, `_evtNtPopup`)
 *   bag      `_bag` (12 halfwords, u8 types, -1 empty)
 *   cursor   `_iIDCursor` {type [0x12], mot [0x13], itemType [0x16],
 *            slot [0x18], shown [0x20]}; useData = `_useData` {type, slot
 *            byte +2, actor byte +3}; hero = `_iCurPlayerIdx`
 *   roster   `_enAbledCharIdx` (GameData_getCountEnableChar(0) @0x70990),
 *            countOnChar its count.
 *
 *  Draw leaves are recorded exactly as the guest calls them (the harness
 *  format): ['arect',x,y,w,h,pct,rgb] DM_FillRectAlphaRGB, ['rrect',x,y,w,h,
 *  r,pct,rgb] DM_FillRoundRectRGB, ['arrow',x,y,dir] MenuFrame_drawArrow,
 *  ['icon2',x,y,type,pct] Item_DrawItemIcon2, ['img',bank,child,x,y,anchor]
 *  Gbm_DrawGbmImg, ['effect',[bank,child],x,y,…] Gbm_getGbm+GM_DrawEffect,
 *  ['rline',x,y,w,h,line,body,pct] MenuFrame_drawRoundLineRect, ['selrect',
 *  x,y,w,h,align,selected] MenuFrame_drawMenuSelRect, ['color',rgb]
 *  HF_SetColor, ['text',x,y,token,size,anchor] HF_DrawTextAnchorH, ['dtext',
 *  x,y,token,anchor] ItemData_DrawTextAnchor, ['map'] Map_drawMap, ['evt',pct]
 *  EventMgr_drawEvtPopup, ['cancel'] GameMenu_drawCancel. Text tokens:
 *  'T:1:id' Text_getText(1,id) (t/T_GM), 'N:type' ItemData_getName, 'C:id' /
 *  'J:id' ItemData_CharGetName / CharGetJob. The `size` word is the
 *  Text_getTextSize result (the harness answers 1000; drawItemName's empty
 *  branch passes the literal 0x3e8) — painters ignore it.
 *
 *  Key codes are the native ones (-5 OK, -16 CLR, -1 UP, -2 DOWN, -3 LEFT,
 *  -4 RIGHT, digits 0x30..0x39, '*' 0x2a, '#' 0x23).
 */
import {
  ITEM_BAG_SLOTS, shiftCurSel3, keyLeftRight, countAll, removeItem, insertItem,
  getMixIdx, getDisAsmIdx, getMixedOtherIdx, getMixedResultIdx, getItemIdxDisAsm, getCountDisAsm, inZone,
} from './item-menu.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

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
const quickPolicy = (st, opts = null) => resolveRoP2PatchPolicy(opts?.policy ?? st?.policy);

export const ROP2_QUICKMENU_TOTAL = 12; // shiftCurSel3 total 0xc @0x6fd14
export const ROP2_QM_STATE = Object.freeze({ main: 0, inven: 1, merge: 2, pass: 3, errMerge: 4, errDisasm: 5 });
/* _lcdG words of the reference device (+0x48 CX, +0x4a CY, +0x4c W, +0x4e H). */
export const ROP2_QM_LCD = Object.freeze({ cx: 120, cy: 200, w: 240, h: 400 });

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
/**
 * @param {number} k
 * @returns {boolean}
 */
const isOkKey = (k) => k === -5 || k === 0x35; // MenuFrame_isOkKey @0x6132c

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
function itemAt(st, i) {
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
function bagByte(st, off) {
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
function itemSlotNum(st, type) {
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
function setItemCursor(st, type, slot) {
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
function changeItem(st, type, slot) {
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
function mergeFallbackRecipes(content, held, seen) {
  if (!Array.isArray(content?.recipes)) return [];
  return content.recipes.filter((/** @type {any} */ r) => r && !seen.has(r.id) && (r.in0 === held || r.in1 === held));
}

/**
 * @param {QuickMenuState} st
 * @returns {number}
 */
function resolveEquippedSlot(st) {
  const cs = s8(st.cursor.slot ?? -1);
  if (cs >= 0 && cs < ITEM_BAG_SLOTS && itemAt(st, cs) === st.cursor.itemType) return cs;
  const found = itemSlotNum(st, st.cursor.itemType);
  return found >= 0 ? found : 0;
}

/* ------------------------------------------------------ ItemPop (mode 1) */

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
function processItemMerge(st, partner, out) {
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
function processItemDisAsm(st, row, slot, out) {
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
function checkGetItemList(st, out) {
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
function initFrame(st) { st.frame = 0; st.q[4] = 1; st.mainFrameInit = true; } // QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf94 (shared counter := 0) + [4] := 1

/* QuickMenu_setState(state, mode) @0x6eea4. */
/**
 * @param {QuickMenuState} st
 * @param {number} state
 * @param {number} mode
 * @returns {void}
 */
function setState(st, state, mode) {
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
function leave(st, out) {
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
function close(st, out) {
  changeItem(st, itemAt(st, st.q[1]), st.q[1]);
  st.cursor.shown = 1;
  leave(st, out);
}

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
function keyPressed(st, code, out) {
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

/* QuickMenu_checkLeftRight @0x6e7e8. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @returns {boolean}
 */
function checkLeftRight(st, x, y, out) {
  const { cx, cy } = st.lcd;
  const ry = st.q[5] === 3 ? cy + 0x43 : cy + 0xe;
  if (inZone(x, y, cx - 0x38, ry, 0xe, 0xe)) { keyPressed(st, -3, out); return true; }
  if (inZone(x, y, cx + 0x2a, ry, 0xe, 0xe)) { keyPressed(st, -4, out); return true; }
  return false;
}
/* QuickMenu_checkOkMenu @0x6e72c. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function checkOkMenu(st, x, y) {
  const { cx, cy } = st.lcd;
  return inZone(x, y, cx + 0x3a, st.q[5] === 3 ? cy + 0x45 : cy + 0x10, 0x1a, 0xc);
}
/* QuickMenu_checkEtcSpace @0x6e4ec: the dead band around the panel. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function checkEtcSpace(st, x, y) {
  const { cx, cy, w } = st.lcd;
  const s = st.q[5];
  if (s < 0 || s > 3) return false;
  if (s === 3) {
    const top = cy - 0x5b;
    return inZone(x, y, 0, 0, w, top) || inZone(x, y, 0, top, cx - 0x54, 0x9e)
      || inZone(x, y, cx + 0x53, top, cx - 0x54, 0x9e) || inZone(x, y, 0, cy + 0x52, w, top);
  }
  const top = s === 1 ? cy - 0x1e : cy - 0x27;
  const side = s === 1 ? 0xb : 0x1d;
  return inZone(x, y, 0, 0, w, top) || inZone(x, y, 0, cy + 0x20, w, cy - 0x29)
    || inZone(x, y, 0, top, cx - 0x2f, side) || inZone(x, y, cx + 0x2f, top, cx - 0x2f, side);
}

/* MainFrame_setTouchPoint @0x5be18: a tap (logical LCD coords) is parked
 *  in `_tPointX/_tPointY` — ignored while one is still pending (x > 0) — and
 *  the NEXT QuickMenu_Render hands it to checkTouchPoint (@0x70cd8, gated by
 *  MainFrame_isTouchState @0x5bf60 = tPointX >= 0). A frame spent on a touch
 *  scroll step drops it (Quick_checkLoop → MainFrame_initTouchPoint). */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {any} [opts]
 * @returns {boolean}
 */
export function rop2QuickMenuTap(st, x, y, opts = null) {
  if (!st.open) return false;
  if (st.touch[0] > 0) return false;
  if (st.touch[0] === 0 && applyRoP2Patch(quickPolicy(st, opts), 'ROP2-B17', 'MainFrame_setTouchPoint:reject-zero-x-overwrite', { touchX: st.touch[0] })) {
    return false;
  }
  st.touch = [s16(x), s16(y)];
  return true;
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchInvenOrMerge(st, x, y, out, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (checkLeftRight(st, x, y, out)) return;
  for (let k = 1; k <= 9; k += 1) { // @0x6ea80 (r5=1 @0x6ea50; the ble @0x6eac8 falls through only past k=9, so all nine drawn cells are zones)
    if (!inZone(x, y, cx - 0x5e + 0x15 * (k - 1), cy - 8, 0x14, 0x14)) continue;
    if (k === 5) post(-5); // @0x6ed2c
    else st.loop = k - 5; // @0x6eac0 strb _iQuickLoopCnt
  }
  if (st.q[5] === 1 && inZone(x, y, cx - 0x2f, cy - 0x1e, 0x5e, 0x13)) {
    const byteItem = bagByte(st, st.q[1]);
    const hwItem = itemAt(st, st.q[1]);
    const useHw = (byteItem !== -1) !== (hwItem !== -1)
      && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_checkTouchPoint:halfword-item-check', { slot: st.q[1], byteItem, hwItem });
    if ((useHw ? hwItem : byteItem) !== -1) post(-1); // @0x6ed5c
  }
  if (inZone(x, y, cx - 0x2f, cy - 0x28, 0x5e, 8)) post(-16); // @0x6eae0
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchMainCmd(st, x, y, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (inZone(x, y, cx - 0x2f, cy - 0x27, 0x5e, 6)) post(-2); // @0x6ec54
  const limit = st.menu.total !== 3 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_checkTouchPoint:cmd-total-bound', { total: st.menu.total })
    ? st.menu.total
    : 3;
  for (let k = 0; k < limit; k += 1) { // @0x6ecd0
    if (!inZone(x, y, cx - 0x1f + 0x15 * k, cy - 0x1e, 0x14, 0x14)) continue;
    if ((st.menu.sel & 0xff) !== k) st.menu.sel = k; // @0x6ed04
    else post(-5); // @0x6ed50
  }
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchPassList(st, x, y, out, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (checkLeftRight(st, x, y, out)) return;
  for (let k = 0; k < 8; k += 1) { // @0x6ebc8
    if (!inZone(x, y, cx - 0x46, cy - 0x56 + 0x13 * k, 0x8c, 0x10) || st.countOnChar <= k) continue;
    if (st.q[0] !== k) st.q[0] = k; // @0x6ec18
    else post(-5); // @0x6ec24
  }
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function touch(st, x, y, out) {
  const { w, h } = st.lcd;
  const post = (/** @type {number} */ k) => { if (st.open) keyPressed(st, k, out); };
  if (inZone(x, y, 0, h - 9, w, 9) || inZone(x, y, w - 0x32, h - 0x1e, 0x32, 0x1e)) { post(-16); return; } // MenuFrame_selectClear @0x61c28
  if (checkEtcSpace(st, x, y) || st.notifyItem !== null) { post(-16); return; } // @0x6e994/@0x6e9a0
  const s = st.q[5];
  if (s === 1 || s === 2) { touchInvenOrMerge(st, x, y, out, post); return; }
  if (s === 0) { touchMainCmd(st, x, y, post); return; }
  if (s === 3) { touchPassList(st, x, y, out, post); return; }
  if (s === 4 || s === 5) post(-5); // @0x6eb44
}

/* --------------------------------------------------------------- render */

/* One MainFrame tick: MainFrame_Process @0x5bf9c advances the frame word,
 *  then QuickMenu_Render @0x70bfc runs (the fade, the deferred command,
 *  Quick_checkLoop). Returns { draws, left?, sfx?, bag? }. */
/**
 * @param {QuickMenuState} st
 * @returns {QuickMenuOut}
 */
export function rop2QuickMenuFrame(st) {
  /** @type {QuickMenuOut} */
  const out = { draws: [] };
  if (!st.open) return out;
  st.frame = st.frame > 1000 ? 0 : st.frame + 1;
  render(st, out);
  out.mainFrameInit = st.mainFrameInit === true;
  st.mainFrameInit = false;
  return out;
}

/* QuickMenu_Render @0x70bfc at the element's CURRENT MainFrame word, with
 *  no MainFrame_Process increment. QuickMenu_OnMsgOpen @0x7090c runs inside
 *  GameFrame_Process and its QuickMenu_setState(mode,1) @0x709e0 calls
 *  QuickMenu_initFrame @0x6ee78, which zeroes MainFrame[0] (@0x5bf94); the
 *  SAME timer callback's MainFrame_Render @0x5b80c then calls this render at
 *  counter 0. The fade byte q[4] is 1 there, so 0x70ce4..0x70cf4 computes
 *  u8(frame*30+40) = 40 (alpha 40 @0x70eec) — the first panel is drawn on
 *  the activation callback, before the next Process reaches counter 1. */
/**
 * @param {QuickMenuState} st
 * @returns {QuickMenuOut}
 */
export function rop2QuickMenuRender(st) {
  /** @type {QuickMenuOut} */
  const out = { draws: [] };
  if (!st.open) return out;
  render(st, out);
  return out;
}

/**
 * @param {QuickMenuState} st
 * @param {number} alpha
 * @param {number} y0
 * @param {QuickMenuOut} out
 * @param {QuickRenderHelpers} helpers
 * @returns {boolean}
 */
function renderQuickState0(st, alpha, y0, out, helpers) {
  const { invenAt, cmdAt } = helpers;
  const d = out.draws;
  const sel = st.menu.sel;
  drawMainBack(st, d, alpha, y0, 0);
  invenAt(-2);
  cmdAt(sel === 0 ? 3 : sel === 1 ? 2 : 4, itemAt(st, st.q[1])); // @0x70dd8
  drawMain(st, d, alpha);
  if (st.q[7] !== 0) { // @0x70e74: the confirmed command runs here
    if (sel === 1) setState(st, 2, 0); // @0x71090
    else if (sel === 2 && (st.countOnChar > 0 || !applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_Render:guard-pass-empty-roster', { countOnChar: st.countOnChar }))) {
      setState(st, 3, 0); // @0x71080
    } else if (sel === 0) processItemDisAsm(st, st.qh[0], st.q[1], out); // @0x70eac
    st.q[7] = 0; // @0x70eb8
    return true; // @0x70ebc: no cancel strip, no loop, no touch this frame
  }
  if (st.notifyItem !== null) d.push(['evt', alpha === 0x5a ? 0x3c : alpha]); // @0x70c8c
  return false;
}

/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function render(st, out) {
  const d = out.draws;
  const { cx, cy } = st.lcd;
  const alpha = st.q[4] !== 0 ? (st.frame * 30 + 40) & 0xff : 0x5a; // @0x70ce4
  const s = st.q[5];
  const y0 = s === 1 ? cy - 0x10 : cy - 0x27; // @0x70d14 / @0x70c44
  const sl = s === 1 ? 6 : 0x1d;
  d.push(['map']); // Map_drawMap @0x70c50
  const invenAt = (/** @type {number} */ mark) => drawInven(st, d, cx - 0x5e, y0 + sl + 2, alpha, mark);
  const cmdAt = (/** @type {number} */ label, /** @type {number} */ type) => drawCommandLine(st, d, alpha, y0 + sl + 0x18, label, type);
  switch (s) {
    case 0:
      if (renderQuickState0(st, alpha, y0, out, { invenAt, cmdAt })) return;
      break;
    case 1:
      drawMainBack(st, d, alpha, y0, itemAt(st, st.q[1]) === -1 ? -1 : 3); // @0x70ed8
      invenAt(-2);
      cmdAt(1, itemAt(st, st.q[1]));
      break;
    case 2:
      drawMainBack(st, d, alpha, y0, 0);
      drawMergeItem(st, d, alpha);
      invenAt(st.q[3]);
      cmdAt(2, itemAt(st, st.q[0]));
      if (st.notifyItem !== null) d.push(['evt', alpha]); // @0x70ff0
      break;
    case 3:
      d.push(['rrect', cx - 0x54, cy - 0x5b, 0xa7, 0x9e, 4, alpha, 0]); // @0x71030
      drawPass(st, d, alpha);
      drawCommandLine(st, d, alpha, cy + 0x43, 4, itemAt(st, st.q[1])); // @0x71078
      break;
    case 4:
    case 5:
      drawMainBack(st, d, alpha, y0, 0);
      invenAt(-2);
      // ORIGINAL-BUG P2-S06-R2-04: states 4 and 5 share one arm at 0x70d3c
      // that passes command index 3 (mov r2,#3 @0x70da8) to
      // QuickMenu_drawCommandLine @0x70db4 even for a failed COMBINATION
      // (state 4), so the line reads T_GM[3] 분해 instead of T_GM[2] 조합
      // (the successful merge arm passes 2 at 0x70fd4).
      cmdAt(
        s === ROP2_QM_STATE.errMerge && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_Render:err-merge-cmd-icon', { state: s }) ? 2 : 3,
        itemAt(st, st.q[1]),
      );
      drawMain(st, d, alpha);
      drawError(st, d, alpha);
      break;
    default:
  }
  if (st.q[4] !== 0 && st.frame > 1) st.q[4] = 0; // @0x70d2c
  d.push(['cancel']); // GameMenu_drawCancel @0x70cac
  // Quick_checkLoop @0x6e8f4: one scroll step per frame, and the pending
  // point is dropped (MainFrame_initTouchPoint @0x6e938/@0x6e958).
  if (st.loop > 0) { keyPressed(st, -4, out); st.loop = s8(st.loop - 1); st.touch = [-1, -1]; return; }
  if (st.loop < 0) { keyPressed(st, -3, out); st.loop = s8(st.loop + 1); st.touch = [-1, -1]; return; }
  if (st.touch[0] >= 0) { // MainFrame_isTouchState @0x70cc4 → checkTouchPoint @0x70cd8
    const [x, y] = st.touch;
    st.touch = [-1, -1]; // MainFrame_initTouchPoint @0x6e990, taken up front: a close posted by this very dispatch hands nothing on
    touch(st, x, y, out);
  }
}

/* QuickMenu_drawMainBack @0x7040c. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @param {number} y
 * @param {number} dir
 * @returns {void}
 */
function drawMainBack(st, d, alpha, y, dir) {
  const { cx, w } = st.lcd;
  const sb = st.q[5] === 1 ? 6 : 0x1d;
  d.push(['arect', cx - 0x2e, y, 0x5d, 1, alpha, 0]);
  d.push(['arect', cx - 0x2f, y + 1, 0x5e, sb, alpha, 0]);
  if (dir !== -1) d.push(['arrow', cx - 4, y + 2, dir]); // @0x704cc
  d.push(['arect', 0, y + sb, w, 0x2a, alpha, 0]);
}
/* QuickMenu_drawInven @0x6f40c: nine cells (the centre one lit), nine
 *  icons around the cursor (Quick getItemIdx @0x6e3f4: a negative slot
 *  wraps by +11, not 12), the merge mark on `mark`; a pending slide latch
 *  shifts the icon row 10px for one frame and clears. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {any} x0
 * @param {number} y
 * @param {number} alpha
 * @param {number} mark
 * @returns {void}
 */
function drawInven(st, d, x0, y, alpha, mark) {
  for (let k = 1; k <= 9; k += 1) d.push(['rrect', x0 + 0x15 * (k - 1), y, 0x14, 0x14, 4, alpha, k === 5 ? 0x7a7d6d : 0x1e2217]);
  const slide = st.q[6];
  const xs = slide === 0 ? x0 : slide === -1 ? x0 - 10 : x0 + 10;
  let off = slide === 0 ? -4 : -5;
  const dim = alpha <= 0x1d ? 0 : (alpha - 0x1e) & 0xff;
  for (let k = 0; k < 9; k += 1, off += 1) {
    const slot = quickItemIdx(st, off);
    const ix = xs + 0x15 * k + 10;
    d.push(['icon2', ix, y + 10, itemAt(st, slot), k === 4 ? alpha : dim]);
    if (slot === mark) d.push(['effect', ['_cCMImage', 2], ix, y + 10, 16, 0, 100, 100, 0, 200, 5, 18]); // @0x6f5f4
  }
  if (st.q[6] !== 0) st.q[6] = 0; // @0x6f69c
}
/* QuickMenu_getItemIdx @0x6e3f4. */
/**
 * @param {QuickMenuState} st
 * @param {number} off
 * @returns {number}
 */
function quickItemIdx(st, off) {
  const base = st.q[5] === 2 ? st.q[0] : st.q[1];
  const b = st.q[6] === -1 || st.q[6] === 1 ? base + 1 : base;
  let r = (b + off) & 0xff;
  // ORIGINAL-BUG P2-S11-19: QuickMenu_getItemIdx adds 11 to negative relative index, omitting slot 11
  if (s8(r) < 0) {
    const wrapDelta = applyRoP2Patch(st.policy, 'ROP2-B13', 'QuickMenu_getItemIdx:mod12-wrap', { raw: s8(r) })
      ? 0xc
      : 0xb;
    r = (r + wrapDelta) & 0xff;
  } else if (s8(r) > 0xb) r = (r - 0xc) & 0xff;
  return s8(r);
}
/* QuickMenu_drawMain @0x6fe90: the command cells (GUI 6+k / 9+k lit). */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawMain(st, d, alpha) {
  const { cx, cy } = st.lcd;
  const y = cy - 0x1e;
  let x = cx - 0x1f;
  const total = st.menu.total;
  for (let k = 0; k < total; k += 1, x += 0x15) {
    let child;
    if (st.menu.sel === k) {
      if (st.q[7] !== 0) d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0xc6c6c6]);
      else d.push(['rline', x, y, 0x14, 0x14, 0x151611, 0x9a9d8d, alpha]); // drawSelRoundRect @0x6ee3c
      child = 9 + k;
    } else {
      d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x1e2217]);
      child = 6 + k;
    }
    d.push(['img', '_cGUIImage', child, x + 10, y + 10, 0x12]);
  }
  if (total === 3) return; // @0x70064
  d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x1e2217]); // the missing 전달 cell
  d.push(['img', '_cGMImage', 0, x + 10, y + 10, 0x12]);
}
/* QuickMenu_drawCommandLine @0x70514. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @param {number} y
 * @param {number} label
 * @param {number} type
 * @returns {void}
 */
function drawCommandLine(st, d, alpha, y, label, type) {
  const { cx, w } = st.lcd;
  d.push(['arect', 0, y, w, 1, alpha, 0x1e2217]);
  d.push(['arect', 0, y + 1, w, 0xe, alpha, 0x2a3425]);
  d.push(['arect', 0, y + 0xf, w, 1, alpha, 0x1e2217]);
  d.push(['rrect', cx - 0x54, y + 2, 0x1a, 0xc, 4, alpha, 0x0e110c]);
  d.push(['arect', cx - 0x36, y + 2, 0x6c, 0xc, alpha, 0x0e110c]);
  d.push(['rrect', cx + 0x3a, y + 2, 0x1a, 0xc, 4, alpha, 0x0e110c]);
  const s = st.q[5];
  if (s !== 0 && s !== 4 && s !== 5) { // @0x7064c
    d.push(['arrow', cx - 0x34, y + 4, 1]);
    d.push(['arrow', cx + 0x30, y + 4, 2]);
  }
  d.push(['color', 0x618152]);
  d.push(['text', cx - 0x47, y + 3, `T:1:${label}`, 1000, 1]);
  d.push(['text', cx + 0x47, y + 3, 'T:1:34', 1000, 1]); // T_GM[0x22]
  d.push(['color', 0xcea32d]); // drawItemName @0x6f368
  if (type !== -1) d.push(['dtext', cx, y + 3, `N:${type}`, 1]);
  else d.push(['text', cx, y + 3, 'T:1:0', 1000, 1]);
}
/* QuickMenu_drawError @0x7027c: the red-bordered band + GUI child 15. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawError(st, d, alpha) {
  const { cx, cy, w } = st.lcd;
  d.push(['arect', 0, cy - 3, w, 1, alpha, 0]);
  d.push(['arect', 0, cy - 2, w, 1, alpha, 0x663f00]);
  d.push(['arect', 0, cy - 1, w, 1, alpha, 0]);
  d.push(['arect', 0, cy, w, 9, alpha, 0xb1947e]);
  d.push(['arect', 0, cy + 9, w, 1, alpha, 0]);
  d.push(['arect', 0, cy + 10, w, 1, alpha, 0x663f00]);
  d.push(['arect', 0, cy + 11, w, 1, alpha, 0]);
  d.push(['img', '_cGUIImage', 0xf, cx, cy + 4, 0x12]);
}
/* QuickMenu_drawMergeItem @0x700fc: held + partner over the command cells. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawMergeItem(st, d, alpha) {
  const { cx, cy } = st.lcd;
  const y = cy - 0x1e;
  let x = cx - 0x1f;
  const slotCount = st.menu.total !== 3 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_drawMergeItem:fixed-3-slots', { total: st.menu.total })
    ? 3
    : st.menu.total;
  for (let k = 0; k < slotCount; k += 1, x += 0x15) {
    d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x7b7e6e]);
    if (k === 1) d.push(['img', '_cGUIImage', 0xa, x + 10, y + 10, 0x12]);
    else if (k === 2) d.push(['icon2', x + 10, y + 10, st.qh[2], alpha]);
    else if (k === 0) d.push(['icon2', x + 10, y + 10, st.qh[1], alpha]);
  }
}
/* QuickMenu_drawPass @0x6f138: the 8-row character list. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawPass(st, d, alpha) {
  const { cx, cy } = st.lcd;
  let y = cy - 0x56;
  let k = 0;
  for (; k < st.countOnChar && k < 8; k += 1, y += 0x13) {
    let color;
    if (st.q[0] === k) { d.push(['selrect', cx - 0x46 - 7, y, 0x9a, 0x10, 9, 1]); color = 0xffffff; } else { d.push(['selrect', cx - 0x46, y, 0x8c, 0x10, 9, 0]); color = 0x7e8174; }
    d.push(['color', color]);
    const id = s8(st.roster[k] ?? 0);
    d.push(['dtext', cx - 0x22, y + 3, `C:${id}`, 1]);
    d.push(['dtext', cx + 0x25, y + 3, `J:${id}`, 1]);
  }
  for (; k < 8; k += 1, y += 0x13) {
    d.push(['selrect', cx - 0x46, y, 0x8c, 0x10, 9, 0]);
    d.push(['arect', cx - 0x25, y + 7, 8, 2, alpha, 0x7e8174]);
    d.push(['arect', cx + 0x23, y + 7, 8, 2, alpha, 0x7e8174]);
  }
}
