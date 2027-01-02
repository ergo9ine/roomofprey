// @ts-check
/** RoP2 (game pack 2) SECONDARY SURFACES — frozen geometry + ordered draw
 *  plans for every reachable non-leaf menu surface: the OPTIONS leaf
 *  (OptMenu_Render 0x49110, GameMenu_select tab 4), the SYSTEM leaf
 *  (SysMenu_Render 0x49be0, tab 5), the two-phase save popup (SysMenu
 *  _saveStep + the standalone QuikSave frame 0x465e4), the 8-section HELP
 *  page (HelpMenu_Render 0x485d8), the 예/아니오 QUIT confirms (QuitGame
 *  0x483fc / QuitApp 0x636c0 — ONE parameterised painter) and the generic
 *  one-line OK popup frame (MenuFrame_setPopupMsg 0x61424 ->
 *  setFramePopupList 0x613ac). Pure: NO state, NO clock, NO hit tests
 *  (those live in src/ui/rop2/secondary.js). Spec:
 *  .analysis/rop2/spec-port/options-secondary.md; every value cited below to
 *  assets/guest/libroomofprey2.arm32.
 *
 * Shared pieces REUSED, never re-derived (spec steps 5/21):
 *  - ROP2_SEL_RECT_COLORS (src/render/rop2/title.js:162 == MenuFrame_
 *    drawMenuSelRect 0x62e60 body #444738/#1e2217 + edge #e1bd76/#505342).
 *  - ROP2_POPUP_BANDS / drawPopupFrame_XYWH mode 1 (0x62618 seven bands).
 *  - The backdrop / sub-title / leaf-tab-strip / cancel-band compositing is
 *    owned by the committed menu frame (src/render/rop2/menu.js) — these
 *    plans EMIT placeholder ops ('menu-backdrop', 'leaf-head', 'cancel-band')
 *    that the host resolves into the existing strip painters. The entry
 *    wiring (which menu row opens which surface) is a later job's.
 *
 * ALPHA RULE (spec step 23a): DM_FillRectAlphaRGB 0x33d14 takes a PERCENT
 *  (magic 0x51eb851f 0x33f74, `lsr #5`) — 0x50 = 80 %, 0x64 = 100 %. Every
 *  alphaPct below is a REAL PERCENT (80 / 100), NOT /0xff.
 *
 * Native sources (beyond the per-table cites):
 *  - `GameMenu_select 0x47438`: tab 4 -> OptMenu_OnMsgOpen(1,0) (0x47460 ->
 *    0x474bc mov r0,#1/r1,#0), tab 5 -> SysMenu_OnMsgOpen(1) (0x47464 ->
 *    0x47468); tabs = ['item','char','keyword','map','opt','sys'] (the table
 *    starts at PC+8 = 0x4744c, NOT 0x47448). Independent cross-check:
 *    OptMenu_checkTouchPoint ignores its own tab via `cmp r6,#4` 0x47520,
 *    SysMenu via `cmp r0,#5` 0x49ae0.
 *  - `_optMenu 0xa1770` / `_iOptionSel 0xa1854` / `_sysMenu` /
 *    `_helpMenu 0xa17a0` / `_isQuitGame` cursor records.
 *  - `i/IMG_CMENU` (manifest i/IMG_CMENU imageIds, NUMERIC dimensions only —
 *    no raster was ever opened): child 4 = 6x7, children 23/24 = 5x7 (the
 *    OptMenu ± arrows 0x493e0 mov r1,#0x17 / 0x49408 #0x18), children
 *    16/17 = 9x14 (help tab glyphs 0x48708 #0x10 / 0x48720 #0x11).
 *  - Text banks: 0 = t/T_SYS (rows + ON/OFF + 예/아니오 + 저장 popup msgs),
 *    1 = t/T_GM (SysMenu rows, QuitGame question id 40), 3 = t/T_HELP
 *    (loaded by HelpMenu_loadRes 0x45f10 from literal 't/T_HELP' 0x860f8),
 *    4 = t/T_MAINM (QuitApp question id 0x25 0x6371c).
 *
 * EXCLUDED BY BROWSER-LOCAL POLICY (spec step 20): NetMenu / cash-shop /
 *  ranking / SMS surfaces. OptMenu row 7 (게임데이터관리) is DRAWN (the
 *  8-row geometry is load-bearing) but carries no widget and activates
 *  nothing; record byte 11 persists a literal 0 (saves.js owns that).
 */


export { ROP2_SECONDARY_SURFACES, ROP2_LEAF_TABS, ROP2_OPT_TAB, ROP2_SYS_TAB, ROP2_SECONDARY_CANCEL_ZONES, ROP2_SUBTITLE_ZONE, ROP2_LEAF_TAB_ZONES, ROP2_OPTMENU, rop2OptRowY, rop2LevelSegments, rop2OptValueText, ROP2_SYSMENU, ROP2_SAVE_POPUP, rop2PopupMsgFrame, ROP2_QUIT_CONFIRM, ROP2_HELP_PRODUCT, rop2RectEdgeLines, ROP2_HELP_VERSION, ROP2_NETMANAGE, ROP2_HELPMENU, rop2HelpBodyHeight, rop2HelpMaxPage, ROP2_SECONDARY_ART_SIZES } from './secondary/shared.js';
export { describeRoP2OptMenuDraw, describeRoP2SysMenuDraw, describeRoP2QuikSaveDraw, describeRoP2PopupMsgDraw, describeRoP2QuitConfirmDraw, describeRoP2NetManageDraw, describeRoP2HelpMenuDraw } from './secondary/plan.js';
export { validateRoP2SecondaryAssets, paintRoP2SecondaryPlan } from './secondary/validate-paint.js';
