/** GAME-PACK 3 (RoP3) MenuFrame row/page/shift arithmetic — the shared list
 *  cursor math every paged shell surface runs through (main menu, start menu,
 *  every in-game leaf list). ~85% reusable from the RoP2 MenuFrame half
 *  (src/render/rop2/menu.js menuMaxLine/menuShiftRow), re-proven against RoP3's
 *  MenuFrame_* disassembly (spec steps 6/7, `.analysis/rop3/spec-port/
 *  shell-surfaces.md`).
 *
 *  Struct layout (MenuFrame_setMenu @0x7745c, brief "Key facts"): IDENTICAL to
 *  RoP2 — u16 curSel @0, u16 count @2, cols @3, s8 stride(linePerRow) @5. The
 *  shift codes are the RoP3 pair:
 *    MenuFrame_keyUpDownRow @0x77920 : UP key -> shiftRow(-3), DOWN key -> shiftRow(-4)
 *    MenuFrame_shiftRow    @0x7784c : menu[5] (s8 stride) added/subtracted from
 *        menu[0] (u16 curSel) with row wrap; a menu whose getMaxLine() <= 1
 *        NEVER moves (0x77868 cmp r0,#1 / ble ret).
 *  setMenu(_mainMenu, count 5, cols 1, perPage 5) — the main menu is a 1-column,
 *  5-row, single-page list (stride 1). EndingMenu_Init setMenu(_endMenu, cols 3,
 *  rows 7, total 30) + setPage(21) is the paged grid case (owned by the sibling
 *  collection job; the math below supports it too).
 */

function require(cond, msg) { if (!cond) throw new Error(`rop3 menu: ${msg}`); }

/** MenuFrame_setMenu @0x7745c (r1=count, r2=cols, r3=perPage). Returns a fresh
 *  22-byte-record-shaped menu object with curSel@0, count@2, cols@3, stride@5. */
export function setMenu({ count = 0, cols = 1, perPage = 0 } = {}) {
  require(Number.isInteger(count) && count >= 0, `bad count ${count}`);
  require(Number.isInteger(cols) && cols >= 1, `bad cols ${cols}`);
  const page = perPage > 0 ? perPage : count;
  return {
    curSel: 0, // u16 @0
    count,     // u16 @2
    cols,      // @3
    stride: cols, // s8 @5 linePerRow (the entry-step a UP/DOWN shifts by)
    perPage: page,
    page: 1,   // MenuFrame_setPage starts at 1
  };
}

/** MenuFrame_getMaxLine: ceil(count / cols). A list with 1 line never moves. */
export function getMaxLine(menu) {
  return Math.floor((menu.count + menu.cols - 1) / menu.cols);
}

/** MenuFrame_setPage / getCurPage @0x6152c-family: page is 1-based and clamped
 *  into [1, pageCount]. */
export function pageCount(menu) {
  if (menu.perPage <= 0 || menu.count <= 0) return 1;
  return Math.floor((menu.count - 1) / menu.perPage) + 1;
}
export function setPage(menu, page) {
  menu.page = Math.max(1, Math.min(pageCount(menu), page | 0));
  return menu.page;
}
export function getCurPage(menu) { return menu.page; }
/** Entries rendered on the current page (getLinePerPage's n). */
export function entriesOnPage(menu, page = menu.page) {
  if (menu.count === 0) return 0;
  if (pageCount(menu) > page) return menu.perPage;
  return ((menu.count - 1) % menu.perPage) + 1;
}
/** First global entry index on the current page. */
export function pageStartIdx(menu, page = menu.page) { return (page - 1) * menu.perPage; }

/** MenuFrame_shiftRow @0x7784c. `code` is the SHIFT CODE (ROP3_SHIFT_CODE),
 *  not the raw key: UP=-3 subtracts the stride, DOWN=-4 adds it, each wrapping
 *  by ROW (not by entry): UP off the first row -> last full row, DOWN off the
 *  last row -> first row. A menu with getMaxLine()<=1 never moves. */
export function shiftRow(menu, code) {
  const cols = menu.cols;
  const stride = menu.stride || cols;
  if (getMaxLine(menu) <= 1) return menu.curSel;
  const col = menu.curSel % cols;
  let row = Math.floor(menu.curSel / cols);
  const maxLine = getMaxLine(menu);
  if (code === -3) { // UP
    row -= 1;
    if (row < 0) row = maxLine - 1;
  } else if (code === -4) { // DOWN
    row += 1;
    if (row >= maxLine) row = 0;
  } else {
    return menu.curSel;
  }
  let next = row * cols + col;
  if (next >= menu.count) next = menu.count - 1; // last row may be a partial row
  if (next < 0) next = 0;
  menu.curSel = next;
  menu.page = Math.floor(next / menu.perPage) + 1;
  return menu.curSel;
}

/** MenuFrame_keyUpDownRow @0x77920: raw UP/DOWN key -> shift code -> shiftRow. */
export function keyUpDownRow(menu, key) {
  if (key === -1 || key === 0x32) return shiftRow(menu, -3); // UP
  if (key === -2 || key === 0x38) return shiftRow(menu, -4); // DOWN
  return menu.curSel;
}

/** MenuFrame_shiftCurSel3 @0x6126c (keyLeftRight): flat ±1 with modulo wrap
 *  across the whole list. Used by grid leaves for left/right. */
export function shiftCurSel(menu, dir) {
  if (menu.count <= 0) return menu.curSel;
  menu.curSel = dir === 'left'
    ? (menu.curSel - 1 + menu.count) % menu.count
    : (menu.curSel + 1) % menu.count;
  menu.page = Math.floor(menu.curSel / menu.perPage) + 1;
  return menu.curSel;
}

/** Set the cursor to a global index (clamped). MainMenu_checkTouchPoint's
 *  "set curSel=rowIdx" arm funnels through here. */
export function setSel(menu, idx) {
  if (menu.count <= 0) { menu.curSel = 0; return 0; }
  menu.curSel = Math.max(0, Math.min(menu.count - 1, idx | 0));
  menu.page = Math.floor(menu.curSel / menu.perPage) + 1;
  return menu.curSel;
}

/** A 1-based native-style keyLeftRight/-UpDown wrapper used by leaves. */
export function makeMenuFrame(count, cols = 1, perPage = 0) {
  const menu = setMenu({ count, cols, perPage });
  return {
    menu,
    setSel: (i) => setSel(menu, i),
    keyUpDownRow: (k) => keyUpDownRow(menu, k),
    shiftRow: (c) => shiftRow(menu, c),
    shiftCurSel: (d) => shiftCurSel(menu, d),
    setPage: (p) => setPage(menu, p),
    getCurPage: () => getCurPage(menu),
    maxLine: () => getMaxLine(menu),
    snapshot: () => ({ curSel: menu.curSel, count: menu.count, cols: menu.cols, page: menu.page }),
  };
}

/**
 * Item-leaf (QuickMenu '3' @0x510f4-adjacent; keypad dispatch region
 * `addls @0x893dc`) key intent table — SHELL CONVENIENCE, not a native
 * decode: the item-leaf confirm ENTRY dispatch past the 8-state machine
 * `@0x89b6c` is UNLOCATED (open question 1 of
 * `tests/fixtures/rop3-itemuse-gameover-faithful/native-words.json`), so the
 * shell names the four pinned routes (USE leaf-confirm OK, MERGE the second
 * OK on a different slot, DISASM/TRANSFER the 'up'/'down' rows) and the
 * app.js owner executes each intent through the session's pinned-word
 * drivers (src/game/rop3/items3.js). Pure over (key, leaf state); never
 * touches the bag itself.
 *
 * state: { cursor, bagLength, armedSlot|null }. bagLength counts the DENSE
 * port bag (occupied slots 0..bagLength-1). Returns
 * { intent: 'use'|'merge'|'disasm'|'transfer'|'move'|'close'|'none', slot,
 *   nextCursor } — `slot` is the cursor the intent acts on; `merge` carries
 * the held (armed) slot in `held` and the partner in `slot`.
 */
export function rop3ItemLeafKey(key, state = {}) {
  const bagLength = Number.isInteger(state.bagLength) ? Math.max(0, state.bagLength) : 0;
  const cursor = Number.isInteger(state.cursor) && state.cursor >= 0 && state.cursor < Math.max(1, bagLength)
    ? state.cursor : 0;
  const armed = Number.isInteger(state.armedSlot) && state.armedSlot >= 0 && state.armedSlot < bagLength
    ? state.armedSlot : null;
  if (bagLength === 0) {
    return { intent: key === 'CLR' ? 'close' : 'none', slot: -1, nextCursor: 0 };
  }
  if (key === 'left' || key === 'right') {
    const next = Math.max(0, Math.min(bagLength - 1, cursor + (key === 'right' ? 1 : -1)));
    return { intent: 'move', slot: next, nextCursor: next };
  }
  if (key === 'OK') {
    if (armed !== null && armed !== cursor) return { intent: 'merge', slot: cursor, held: armed, nextCursor: cursor };
    return { intent: 'use', slot: cursor, nextCursor: cursor };
  }
  if (key === 'up') return { intent: 'disasm', slot: cursor, nextCursor: cursor };
  if (key === 'down') return { intent: 'transfer', slot: armed !== null ? armed : cursor, nextCursor: cursor };
  if (key === 'CLR') return { intent: 'close', slot: -1, nextCursor: cursor };
  return { intent: 'none', slot: cursor, nextCursor: cursor };
}

/**
 * RoP3 GameMenu open gate (GameFrame_KeyProc @0x50ed8 entry gates @0x50ef0-0x50f2c
 * + EventMgr_KeyPressed -16 @0x496a8 event-owner path): the notebook opens from
 * room-idle ONLY. Native refuses unless the camera is idle, the banner bit is
 * clear, the sub-gate passes, [ev+#0x1c]==0 (@0x4980c) and the popup owner
 * [0x5c9]==0 (@0x49680, else the key stays inside the popup owner @0x41858);
 * the minigame owns its own frame (MiniGame_checkTouchPoint @0x7d0f0 /
 * MiniGame_KeyPressed @0x7d720), so -16 never reaches the menu there.
 *
 * The port cannot observe those native cells 1:1 (the VM snapshot exposes the
 * aggregate wait/queue, not [ev+#0x1c]/[0x5c9]/banner/camera bytes), so this
 *  fails CLOSED on the aggregate: true ONLY for a proven-idle snapshot (no
 *  error, wait===null, empty queue, skip not held) with no minigame mounted,
 *  no QuickSave popup and no collection open. Any ambiguous state refuses.
 *  Pure over inputs for host regressions; the hudKey seam owns the live reads.
 *
 *  ROW-AWARE leg (KeywordMenu list build): CollMain row1 opens
 *  KeywordMenu_OnMsgOpen(1) @0x6c94c OVER the collection hub
 *  (CollMain_select @0x8cc68 row1 arm @0x8cca8), so the gate knows that row:
 *  opts.keywordRow === true skips ONLY the collectionOpen refusal (every
 *  other refusal is unchanged). All other rows stay row-blind fail-closed.
 */
export function rop3MenuEntryAllows(snap, opts = {}) {
  if (!snap || snap.error) return false;
  if (snap.skipping === true) return false;
  if (snap.wait !== null && snap.wait !== undefined) return false;
  if (!Array.isArray(snap.queue) || snap.queue.length !== 0) return false;
  if (opts.miniMounted === true) return false;
  if (opts.popupOpen === true) return false;
  if (opts.collectionOpen === true && opts.keywordRow !== true) return false;
  return true;
}
