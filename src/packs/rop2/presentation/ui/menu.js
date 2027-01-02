// @ts-check
/* RoP2 (game pack 2) NATIVE game-menu owner — the modal state machine that
 *  mirrors the guest `GameMenu_*` element (`_gameMenu 0xa1738`, 22-byte
 *  MenuFrame record) and its leaves. Pure logic: hit tests return native
 *  verdicts, the host executes verbs through the existing RoP2 session API
 *  (`selectUseSlot` / `combineSlots` / `disassembleSlot` / `charMenuSelect`).
 *
 * Cited sources (libroomofprey2.arm32, symbols .analysis/rop2/native/guest-symbols2.json):
 *  - MenuFrame record (setSelMenu 0x61350: [0]sel [1]total [2]rows [3]cols
 *    [4]perPage [5]pageCount; setMenuXY 0x613a0: [0xa]x [0xc]y; touch cell
 *    size [0xe]/[0x10] via setTouchZone 0x61808 — item (21,21,24,24) from
 *    ItemMenu_OnMsgOpen 0x58b84, keyword (21,21) from KeywordMenu_OnMsgOpen
 *    0x5aea4; paging via getCurPage 0x6152c / getStartIdxPage 0x6176c /
 *    getLinePerPage 0x6155c / shiftRow 0x615d0 / shiftCurSel3 0x6126c).
 *  - Open: GameFrame_KeyProc 0x44ee0..0x4504c (key -17 → GameMenu_OnMsgOpen
 *    0x49ff4); touch right band (GameFrame_checkTouchPoint 0x42e5c zone
 *    [200..240]x[384..400] — ROP2_HUD_IDLE_ZONES) is routed by the host.
 *  - Tabs: GameMenu_selectUpSel 0x47110 zones (41+27i,0,23,24) returns i
 *    (0x471d4); GameMenu_checkTouchPoint 0x47208 strip zones (39+27i,188,
 *    23,24) call MenuFrame_SelectTouchMenuList(elem, r5) at 0x472e8 with the
 *    RAW counter (the `sub r3,r5,#1` at 0x472b4 is the select-popup filter
 *    only): zone i = leaf i, cursor-move first, install on the equal re-tap
 *    (0x61bfc equal branch injects key -5 → GameMenu_select(elem[0])).
 *    GameMenu_select 0x47438 dispatch (PC+8 = 0x4744c): -1→SetElementFunc
 *    root 0x45ce4 (the overview — NOT a tab), 0→ItemMenu_OnMsgOpen 0x58b4c,
 *    1→CharMenu_init+OnMsgOpen 0x2fe8c/0x2fabc, 2→KeywordMenu_OnMsgOpen
 *    0x5ae68, 3→MiniMap_OnMsgOpen 0x46fd0, 4→OptMenu_OnMsgOpen(1,0) 0x46d60,
 *    5→SysMenu_OnMsgOpen 0x46204. Open: GameMenu_OnMsgOpen 0x49ff4 writes
 *    elem[1]=6 (mov r3,#6 @0x4a03c, strb @0x4a040) in EVERY path; arg -1
 *    (both native callers: mvn r0,#0 @0x3d45c EventMgr, @0x45048 KeyProc)
 *    → elem[0]=0 (@0x4a080) + SetElementFunc root; n>=0 → elem[0]=n +
 *    GameMenu_select(n) straight into the leaf (@0x4a058/0x47438). The
 *    owner mirrors this: state.tab is the elem[0] leaf cursor 0..5,
 *    state.installed the leaf whose element is running (they differ only
 *    between a pill/strip cursor-move and its equal second tap),
 *    state.overview is the installed root element.
 *  - Keys (MenuFrame_isOkKey 0x6132c: OK = -5/'5'; isCancelKey 0x61340:
 *    CANCEL = -16; UP -1/'2', DOWN -2/'8', LEFT -3/'4', RIGHT -4/'6'):
 *    keyLeftRight 0x612f4 (LEFT→shiftCurSel(-1 mod total), RIGHT→(+1));
 *    keyUpDown 0x616e0 (UP→shiftRow(up), DOWN→shiftRow(down)).
 *    GameMenu_KeyPressed 0x49e50 table: '5'/-5 → GameMenu_select(elem[0]),
 *    '1'/'3' change tab, -16 → GameMenu_Close 0x49940.
 *  - Item leaf: ItemMenu_init 0x58850 setMenu(2,6,12) — 12 fixed slots, ONE
 *    page (no paging: drawBg 0x5861c stops at slot 12); keyPressed_SelectItem
 *    0x57c84 table: OK/-5/'5' → popup (state 1), LEFT/RIGHT (0x57dd4) →
 *    keyLeftRight over 12, UP/DOWN (0x57de8) → keyUpDown ±6 wrap, '1'/'3' →
 *    tab change. checkTouchPoint 0x57a64: tab strip GameMenu_selectUpSel,
 *    then ProcessTouchTable(53,129,24,24) with 21x21 cells (0x57c2c..0x57c4c
 *    — NOT (77,153), that was the stale pre-RE comment).
 *  - Actions: ItemPop_select 0x588d0 — 0 use (setUseItem 0x57284 →
 *    GameData_setUseChar 0x400c0 → ItemPop_setUseItemMode 0x5888c →
 *    GameMenu_Close 0x49940), 1 combine (ItemPop_setMergedItem 0x57300),
 *    2 disassemble (ItemPop_processItemDisAsm 0x57e4c), 3 transfer
 *    (CharSelMenu_OnMsgOpen 0x2fef8, blocked while _itemMergeIdx[6]==-2
 *    0x58910..0x58920).
 *  - Keyword leaf: KeywordMenu_KeyPressed 0x5ac30 table + 0x5ae18: UP while
 *    elem[0] <= 7 (first row of the 8-col grid) sets *_keyWordTab = 1 (focus
 *    to the category strip), otherwise keyUpDown; OK opens KeywordDscMenu
 *    (0x5ae64 → KeywordDscMenu_OnMsgOpen 0x59410) when !_bInGame or
 *    _iKeywordAccessStatus[type] == 2; CANCEL → KeywordMenu_KeyClear.
 *    checkTouchPoint 0x5a580 order: cancel band (0,391,240,9) @0x5a5a0,
 *    category zones (84+20i, 129, sel?16:14, 15) @0x5a6dc..0x5a774,
 *    touchScrollBar(222,160,89) @0x5a63c..0x5a668, ProcessTouchTable(26,167,
 *    24,23) @0x5a7dc..0x5a80c (21x21 cells inclusive; the touch window sits
 *    offset inside the drawn rect by design — do not 'fix' it).
 *  - Char list: CharMenu_KeyPressed 0x2fbf0 — OK (0x2fc54, count>0) tails
 *    CharInfoMenu_OnMsgOpen 0x2f53c with curSel; up/down 0x2fc24..0x2fc40 →
 *    keyUpDown; '1'/'3' quick/tab paths; -16 → GameMenu_Close path.
 *    checkTouchPoint 0x2f664 rows (43|50, 150+19i, 154|141, 15) inclusive,
 *    current row uses the wide box (0x2f7ec moveq #0x9a / movne #0x8d).
 *  - Profile sub-page (CharInfoMenu_KeyPressed 0x2fb48): 5-col x 2-row grid
 *    paging at 10 (Init 0x2f4f0..0x2f510); arrows/pages navigate via the
 *    shared element math; cancel returns to the char list.
 *  - Keyword detail sub-page (KeywordDscMenu): KeyPressed 0x5af10 +
 *    DscLeftRight 0x58fc4 (keyLeftRight over the page element then
 *    selectKeyword 0x58ebc re-reads); arrows at (25,155,8,13)/(180,155,8,13)
 *    (drawBg 0x590a8/0x591e0 children 21/22); selectKeyword marks switch 2
 *    → 3 read (0x58fa4 GameData_setSwitchKeywordRead) — the host hook.
 *  - Cancel: band zone (0,391,240,9) @KeywordMenu_checkTouchPoint 0x5a5a0;
 *    QuickMenu_close / GameMenu_Close 0x49940 restores Cursor_setShow(1)
 *    and re-arms the GameFrame element (0x4997c → 0x432f4).
 */

/**
 * Decomposition: implementation lives in `./menu/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */

export {
  charRowAt, dscArrowAt, inArrowLeft, inArrowRight, inCancel, inSubtitle, inZone, keywordCatAt,
  keywordCellAt, keywordScrollAt, optRowAt, popupRowAt, processTouchCell, profileCellAt, slotAt,
  stripTabAt, topTabAt,
} from './menu/hit-tests.js';
export { KW_ACCESS_NEW_RUN, ROP2_MENU_NOTICES, menuQueueEntryValid } from './menu/shared.js';
export { createRoP2NativeMenu } from './menu/owner.js';
export { resolveRoP2MenuAction, rop2ProfilePortraitAction } from './menu/action-resolver.js';
