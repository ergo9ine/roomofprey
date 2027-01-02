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

/**
 * Decomposition: implementation lives in `./quick-menu/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */

export { ROP2_QM_LCD, ROP2_QM_STATE, ROP2_QUICKMENU_TOTAL, createRoP2QuickMenu } from './quick-menu/shared.js';
export { openRoP2QuickMenu, rop2QuickMenuKey } from './quick-menu/keys.js';
export { rop2QuickMenuTap } from './quick-menu/touch.js';
export { rop2QuickMenuFrame, rop2QuickMenuRender } from './quick-menu/render.js';
