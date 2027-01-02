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

import { ROP2_TITLE_LCD, ROP2_SEL_RECT_COLORS, placeRoP2TitlePart } from './title.js';
import { drawSpriteCell, resolveDrawnCell } from './sprite.js';
import { paintWidePartOp } from './effects.js';
import { blitRop2Image, blitRop2SpritePart } from './rop2-draw.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, rop2MenuFramePopupXYWH, rop2MenuFrameSelRectColor } from './prim565.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { layoutRoP2Text, rop2HfGetWidth, rop2HfGetWidthCapped } from './text.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import {
  RO_P2_OPTION_ROWS,
  OPTION_MAX,
  OPTION_LABEL_IDS,
  OPTION_WIDGET_TEXT_IDS,
  optionWidgetKind,
} from '../../domain/options.js';

/**
 * @typedef {Record<string, any>} SecondaryPlan - a describeRoP2*Draw result.
 * @typedef {Record<string, any>} SecondaryAssets - banks/sprites/spriteImages/font for the painters.
 * @typedef {Record<string, any>} SecondaryDrawOp - one frozen draw-plan op.
 */

const { W, H, CX, CY } = ROP2_TITLE_LCD; // 240 / 400 / 120 / 200 (DM_Initialize 0x37de8)

/** Surface ids the host menu/title wiring routes to. */
export const ROP2_SECONDARY_SURFACES = Object.freeze({
  optMenu: 'opt-menu',        // tab 4 (0x47460; self-ignore cmp r6,#4 @0x47520)
  sysMenu: 'sys-menu',        // tab 5 (0x47464; self-ignore cmp r0,#5 @0x49ae0)
  savePopup: 'save-popup',    // SysMenu _saveStep overlay (0x49be0 tail)
  quikSave: 'quik-save',      // standalone frame (QuikSave_Render 0x465e4)
  helpMenu: 'help-menu',      // SysMenu row 2 / title row 2 (0x46148)
  quitGame: 'quit-game',      // SysMenu row 3 (QuitGame_OnMsgOpen 0x45bd8)
  quitApp: 'quit-app',        // title main-menu row 5 (0x63350)
  popupMsg: 'popup-msg',      // generic 1-line OK frame (0x61424)
});

/** Corrected leaf table for GameMenu_select 0x47438 (jump table at PC+8 =
 *  0x4744c; the port's old ROP2_TAB_KEYS read from the default slot
 *  0x47448). Provided HERE because the options/sys leaves hang off it and
 *  src/render/rop2/menu.js is another job's file. */
export const ROP2_LEAF_TABS = Object.freeze(['item', 'char', 'keyword', 'map', 'opt', 'sys']);
export const ROP2_OPT_TAB = 4;  // 0x47460 b #0x474bc OptMenu_OnMsgOpen(1,0)
export const ROP2_SYS_TAB = 5;  // 0x47464 b #0x47468 SysMenu_OnMsgOpen(1)

/** MenuFrame_selectClear 0x61c28 — TWO cancel zones, both key -16, both
 *  inclusive on all edges (MainFrame_isPointInZone 0x5ba4c). Every surface
 *  in this file tests them FIRST (spec step 24). */
export const ROP2_SECONDARY_CANCEL_ZONES = Object.freeze([
  Object.freeze({ x: 0, y: H - 9, w: W, h: 9 }),            // 0x61c64 sub r3,r3,#9
  Object.freeze({ x: W - 0x32, y: H - 0x1e, w: 50, h: 30 }), // 0x61c94 sub r2,#0x32 / sub r3,#0x1e
]);

/** GameMenu_selectSubTitle 0x45d58 back band, tested after cancel:
 *  (0, CY-0x5e = 106, 240, 16) -> key -16. (The spec prose writes "= 142" —
 *  another decimal/hex slip: the disasm is `sub r3,r3,#0x5e` 0x45d88, and
 *  200-94 = 106, exactly the (0,106,240,16) the committed menu.js:93 pins.) */
export const ROP2_SUBTITLE_ZONE = Object.freeze({ x: 0, y: CY - 0x5e, w: W, h: 16 });

/** Leaf tab strip (GameMenu_selectUpSel 0x47110): zones (41+27i, 0, 23, 24)
 *  — x0 = CX-0x4f (0x47178 `sub r5,r5,#0x4f`), step 0x1b (0x472a0), w 0x17 /
 *  h 0x18 (0x4722c/0x47268). The icons BLIT at (45+27i, 1) (drawUpSel
 *  0x47e58); the hit base sits 2 px left of the blit. Re-cited HERE (not
 *  imported from src/render/rop2/menu.js — an in-flight file) so the
 *  secondary model stays self-contained. The self tab is CONSUMED and
 *  IGNORED by the owning leaf (OptMenu cmp r6,#4 0x47520; SysMenu cmp r0,#5
 *  0x49ae0). */
export const ROP2_LEAF_TAB_ZONES = Object.freeze({
  x0: 41, y: 0, w: 23, h: 24, step: 27, count: 6,
});

/* --------------------------------------------------------------- OptMenu -- */

/** OptMenu_Render 0x49110 + OptMenu_checkTouchPoint 0x474cc, frozen.
 *  Eight rows so the label loop (0x49110 `ldr r3,_optMenu[1]` = 8) and the
 *  cursor wrap (MenuFrame_shiftRow 0x615d0 over 8) match native; row 7 is
 *  the EXCLUDED network entry — drawn, centred, widget-less, inert. */
export const ROP2_OPTMENU = Object.freeze({
  rows: RO_P2_OPTION_ROWS.length,                 // _optMenu[1] = 8 (MenuFrame_setSelMenu 8,1,8)
  y0: CY - 0x42,                                  // 134 — 0x491d4 sub r6,r6,#0x42
  step: 0x14,                                     // 20  — 0x49354 add r6,r6,#0x14
  rect: Object.freeze({                           // drawMenuSelRect per row
    x: CX,                                        // 120
    wSelected: 0x9a,                              // 154 — 0x4939c mov r2,#0x9a
    wUnselected: 0x8c,                            // 140 — 0x49220 mov r2,#0x8c
    h: 0x10,                                      // 16  — 0x49218 mov r3,#0x10
    anchor: 0x11,                                 // 0x4920c mov ip,#0x11
    colors: ROP2_SEL_RECT_COLORS,
  }),
  label: Object.freeze({
    x: CX - 0x22,                                 // 86 — 0x49140 sub r8,r5,#0x22 (r5 = CX = 120, cross-proven by the sibling 0x4915c/0x49160/0x49138 anchors). SPEC prose says "=98" — arithmetic slip (0x22 = 34, not 22); the faithful value is 86.
    xRow7: CX,                                    // 120 — row 7 label centres at CX (0x49110 tail branch)
    dy: 4,
    colorSelected: '#ffffff',
    colorUnselected: '#4c4c4c',                   // 0x49230 ldr r3,=0x4c4c4c
    bank: 't/T_SYS',
    ids: OPTION_LABEL_IDS,                        // Text_getText(0, 2+row)
  }),
  value: Object.freeze({
    x: CX + 0x1d,                                 // 149 — 0x4915c add r7,r5,#0x1d
    dyText: 4,
    dyBar: 5,                                     // OptMenu_drawLevel y = rowY+5
  }),
  arrows: Object.freeze({                         // SELECTED row only, and NEVER on row 7
    bank: 'CMENU',
    left: Object.freeze({ child: 0x17, x: CX + 2, dy: 5, w: 5, h: 7, anchor: 0x11 }),  // 0x493e0 mov r1,#0x17 / 0x49160 add r5,r5,#2 -> (122, rowY+5)
    right: Object.freeze({ child: 0x18, x: CX + 0x35, dy: 5, w: 5, h: 7, anchor: 0x11 }), // 0x49408 mov r1,#0x18 / 0x49138 add r3,r5,#0x35 -> (173, rowY+5)
    skipRow: 7,
  }),
  zones: Object.freeze({                          // OptMenu_checkTouchPoint @0x474cc row scan
    xSelected: CX - 0x4d,                         // 43  — 0x475cc moveq r3,#0x4d (x = CX - r3)
    xUnselected: CX - 0x46,                       // 50  — 0x475d0 movne r3,#0x46
    wSelected: 0x9a, wUnselected: 0x8c, h: 0x10,  // 0x475dc/0x475e0/0x475fc
    arrowLeft: Object.freeze({ x: CX - 0xb, dy: 0, w: 0x19, h: 0x10 }),  // (109, rowY, 25, 16) — 0x47660 sub #0xb / 0x47654 mov ip,#0x19
    arrowRight: Object.freeze({ x: CX + 0x23, dy: 0, w: 0x19, h: 0x10 }), // (155, rowY, 25, 16) — 0x476c4 add r2,r2,#0x23
    arrowRows: Object.freeze([0, 3]),             // 0x47624 cmp r3,#0 / 0x47628 cmpne r3,#3
    inertRow: 7,                                  // 0x4768c _iFromDsp=1 + NetMenu state 4 (label-only row: no value widgets)
  }),
  widgetIds: OPTION_WIDGET_TEXT_IDS,              // on 10 / off 11 / basic 12 / word 13
  max: OPTION_MAX,                                // @0x8d324
  subTitle: 1,                                    // _iSubTitleIndex = 1 (OptMenu_OnMsgOpen 0x46d84)
});

/** Row-Y ladder: 134, 154, …, 274 (CY-0x42 + 20r — 0x491d4/0x49354). */
/**
 * @param {number} r
 * @returns {number}
 */
export function rop2OptRowY(r) {
  if (!Number.isInteger(r) || r < 0 || r >= ROP2_OPTMENU.rows) throw new RangeError(`rop2 secondary: opt row ${r}`);
  return ROP2_OPTMENU.y0 + ROP2_OPTMENU.step * r;
}

/** OptMenu_drawLevel 0x46b5c segment rectangles (mode-arg 0 — OptMenu_Render
 *  0x49434 branch passes 0, so FILLED COUNT = value + 1). x = 149 spans
 *  x-17 = 132 .. x+16 = 165, 7 px tall at y = rowY+5. i0/i4 get the 1-px
 *  end caps OUTSIDE the 7-px body (0x46b68 sub #0x11, 0x46cfc add #0x1c,
 *  0x46d28 add #0x21). Colours (0x46bfc/0x46c8c/0x46ce0/0x46cec):
 *  hilite filled #ffffff / empty #646464; else filled #9c9c9c / empty
 *  #464646. Opaque DM_FillRect — no alpha. */
/**
 * @param {{ x?: number, y?: number, value?: number, hilite?: boolean }} opts
 * @returns {any}
 */
export function rop2LevelSegments(opts = {}) {
  const { x = CX + 0x1d, y, value = 0, hilite = false } = opts;
  const ypx = /** @type {number} */ (y);
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new RangeError(`rop2 secondary: level x/y ${x},${y}`);
  if (!Number.isInteger(value) || value < 0 || value > 4) throw new RangeError(`rop2 secondary: level value ${value} (max idx 4 @0x8d324)`);
  const L = x - 0x11; // 0x46b68
  const filledColor = hilite ? '#ffffff' : '#9c9c9c';   // mvn 0xff000000 @0x46ce0 / 0x9c9c9c @0x46cec
  const emptyColor = hilite ? '#646464' : '#464646';    // 0x646464 @0x46bfc / 0x464646 @0x46c8c
  /** @type {any[]} */ const segs = [];
  /** @type {(sx: number, sy: number, sw: number, sh: number, i: number) => number} */ const add = (sx, sy, sw, sh, i) => segs.push(Object.freeze({
    x: sx, y: sy, w: sw, h: sh, color: i <= value ? filledColor : emptyColor, filled: i <= value,
  }));
  add(L, ypx + 1, 1, 5, 0);                 // i0 cap (0x46b68..0x46bd0)
  add(L + 1, ypx, 5, 7, 0);                 // i0 body
  for (let i = 1; i <= 3; i += 1) add(L + 7 * i, ypx, 6, 7, i); // 0x46c30 mov r3,#6 / 0x46c60 add #7
  add(L + 28, ypx, 5, 7, 4);                // i4 body — 0x46cfc x+0x1c
  add(L + 33, ypx + 1, 1, 5, 4);            // i4 cap — 0x46d28 x+0x21
  return Object.freeze(segs);
}

/** Value-widget label for one row (presentation twin of
 *  options.optionWidgetKind; strings come from t/T_SYS ids 10..13). */
/**
 * @param {number} row
 * @param {number} value
 * @param {any} strings
 * @returns {(string|null)}
 */
export function rop2OptValueText(row, value, strings) {
  const kind = optionWidgetKind(row);
  if (kind === 'none' || kind === 'level') return null;
  const id = kind === 'onoff'
    ? (value === 0 ? ROP2_OPTMENU.widgetIds.off : ROP2_OPTMENU.widgetIds.on)   // 0x4949c/0x494a0
    : (value === 0 ? ROP2_OPTMENU.widgetIds.basic : ROP2_OPTMENU.widgetIds.word); // 0x492e8/0x492ec
  const text = strings?.[kind === 'onoff' ? (value === 0 ? 'off' : 'on') : (value === 0 ? 'basic' : 'word')];
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error(`rop2 secondary: missing t/T_SYS[${id}] label binding for row ${row}`);
  }
  return text;
}

/* --------------------------------------------------------------- SysMenu -- */

/** SysMenu_Render 0x49be0 + SysMenu_checkTouchPoint 0x49a74, frozen.
 *  NOTE the SPEC PROSE hex slips, corrected here against the raw words:
 *  rows start at _lcdG[0x4a]-0x1e = CY-0x1e = 170 (0x49be4-0x49c28:
 *  ldrh r6,[r3,#0x4a] then sub r6,r6,#0x1e — NOT the "= 182" the prose
 *  prints; 0x1e = 30). Same family of slips as the OptMenu label (86 not
 *  98), the help header (156 not 172) and the subTitle band (106 not 142). */
export const ROP2_SYSMENU = Object.freeze({
  rows: 4,                                        // setMenu(_sysMenu, 4, 1, 4) @0x46204 tail
  y0: CY - 0x1e,                                  // 170 — 0x49c28 sub r6,r6,#0x1e
  step: 0x14,                                     // 0x49ccc add r6,r6,#0x14
  rect: Object.freeze({ ...ROP2_OPTMENU.rect }),  // same sel-rect rule
  label: Object.freeze({
    x: CX,                                        // text at (CX, rowY+4) mode 1 (0x49be0 centred tail)
    dy: 4,
    colorSelected: '#ffffff',
    colorUnselected: '#4c4c4c',                   // 0x49c50 ldr fp,=0x4c4c4c
    bank: 't/T_GM',
    idBase: 0xe,                                  // 14 — 0x49c3c mov r8,#0xe (Text_getText(bank 1, 14+i))
  }),
  zones: Object.freeze({                          // 0x49b4c moveq #0x4d / 0x49b50 movne #0x46
    xSelected: CX - 0x4d, xUnselected: CX - 0x46,
    wSelected: 0x9a, wUnselected: 0x8c, h: 0x10,
  }),
  select: Object.freeze(['resume', 'save', 'help', 'quit']), // 0x49990 table @0x499a8: 0x499ec GameMenu_Close, 0x46148 HelpMenu, 0x45bd8 QuitGame; r>3 default 0x499a4
});

/** The two-phase save popup (SysMenu 0x49be0 tail + QuikSave 0x465e4):
 *  frame drawPopupFrame_XYWH(0, CY-0x17 = 177, 240, 40, style 1, alpha 0x50
 *  -> 80 %); the message is centred at (CX, _popMsg[0xc]+4 = 190+4 = 194)
 *  in #ffffff. Popup MSGS live in t/T_SYS (bank 0): 14 '저장중' /
 *  15 '저장완료' / 18 '콜렉션 저장중' / 19 '콜렉션 저장완료' (setPopupMsg
 *  0x61424; the completion swap is SysMenu_ProcessSave 0x46514). */
export const ROP2_SAVE_POPUP = Object.freeze({
  frame: Object.freeze({ x: 0, y: CY - 0x17, w: W, h: 40, style: 1, alphaPct: 80 }), // (0,177,240,40)
  text: Object.freeze({ x: CX, y: 194, color: '#ffffff', mode: 'center' }),          // popMsg[0xc] 190 + 4
  busyIds: Object.freeze({ normal: 14, collection: 18 }),   // 저장중 / 콜렉션 저장중
  doneIds: Object.freeze({ normal: 15, collection: 19 }),   // 저장완료 / 콜렉션 저장완료
  /** Approved ROP2-B02: the owner-approved deviation shows these words in the
   *  SAME native popup frame when the storage write returns false (the APK
   *  has no failure word and always shows the done word). Success (doneIds)
   *  is published only after a real write. */
  failTexts: Object.freeze({ normal: '저장 실패', collection: '콜렉션 저장 실패' }),
  /** _saveStep ladder (SysMenu_select 0x46148-family / ProcessSave 0x46514):
   *  0 idle; 3 pending (popup up, save NOT yet run — one rendered frame
   *  first); 2 -> runs the save next tick then shows the done popup;
   *  1 = done popup showing, ALL input swallowed until acknowledged. */
  steps: Object.freeze({ idle: 0, pending: 3, saving: 2, done: 1 }),
});

/* ------------------------------------------------------- generic 1-line -- */

/** MenuFrame_setPopupMsg 0x61424 -> setFramePopupList 0x613ac for a
 *  1-row message: h = HEIGHT_HAN(11)*1 + 1*4 + 4 = 19 (0x613c4-0x613e0),
 *  x = (240-w)>>1, y = (400-h)>>1 = 190 (0x61404/0x6140c). Body text at
 *  (CX, y+4) #ffffff, strWidth 1000 — ';' is the ONLY line break. */
/**
 * @param {number} width
 * @returns {any}
 */
export function rop2PopupMsgFrame(width) {
  if (!Number.isInteger(width) || width <= 0 || width > W) throw new RangeError(`rop2 secondary: popup width ${width}`);
  const h = 11 * 1 + 1 * 4 + 4; // setFramePopupList @0x613c4-0x613e0: HEIGHT_HAN(11)*1 + 1*4 + 4 = 19
  return Object.freeze({ x: (W - width) >> 1, y: (H - h) >> 1, w: width, h, style: 1, alphaPct: 80 });
}

/* ---------------------------------------------------------- quit confirm -- */

/** QuitGame_Render 0x483fc and QuitApp_Render 0x636c0 are BYTE-IDENTICAL
 *  except the question string and the back band: ONE parameterised plan.
 *  _isQuitGame = 0 initially => 아니오 PRE-SELECTED (OnMsgOpen 0x45bd8 /
 *  0x63350 clear it). */
export const ROP2_QUIT_CONFIRM = Object.freeze({
  frame: Object.freeze({ x: 0, y: CY - 0x1b, w: 240, h: 56, style: 1, alphaPct: 80 }), // (0,173,240,56) — 0x48434 sub r6,r6,#0x1b (CY-27=173) / 0x48420 mov ip,#0x50 band count / alpha 80%
  question: Object.freeze({ x: CX, y: 189, color: '#ffffff', mode: 'center', strWidth: 0x3e8 }), // 1000 — 0x4847c mov r6,#0x3e8 (no soft wrap, ';' only)
  buttons: Object.freeze({                       // DRAWN rects — anchor 0x11 CENTRES the 66x16 body
    y: CY + 0x33,                                // 251 — 0x484a0 add r1,r1,#0x33
    w: 0x42,                                     // 66  — 0x484bc mov r2,#0x42 (QuitApp 0x63780)
    h: 0x10,                                     // 16  — 0x484c0 mov r3,#0x10
    yesX: 73,                                    // drawMenuSelRect(73, 251, …) — 0x4849c sub r0,r0,#0x2f (0x2f = 47; the old 91 read it as 29)
    noX: 167,                                    // drawMenuSelRect(167, 251, …) — 0x484d8 add r0,r0,#0x2f
    anchor: 0x11,
    labelDy: 3,                                  // labels at (73,254) / (167,254) — 0x48540/0x48584 add r1,#0x36
    colorSelected: '#ffffff',
    colorUnselected: '#5c6050',
    labels: Object.freeze({ bank: 't/T_SYS', yes: 0, no: 1 }), // 예 / 아니오 (0x484d8 add r0,r0,#0x2f pair)
  }),
  zones: Object.freeze({                         // TOUCH zones — the drawn bodies EXACTLY (anchor 0x11 centres 73/167 -> 40..106/134..200)
    yes: Object.freeze({ x: CX - 0x50, y: CY + 0x33, w: 0x42, h: 0x10 }), // (40,251,66,16) — 0x48408/0x45e0c == 0x4849c sub #0x2f draw
    no: Object.freeze({ x: 134, y: CY + 0x33, w: 0x42, h: 0x10 }),       // (134,251,66,16) — 0x484a0 pair == 0x484d8 add #0x2f draw
  }),
  questions: Object.freeze({                     // bank + id + the shipped string (catalog-verified)
    'quit-game': Object.freeze({ bank: 't/T_GM', id: 40, text: '현재 진행중인 게임을 중단하고;메인메뉴로 돌아갑니다.' }),
    'quit-app': Object.freeze({ bank: 't/T_MAINM', id: 37, text: '게임을 종료합니다.;종료하시겠습니까?' }), // 0x6371c mov r0,#4 / 0x63720 mov r1,#0x25
  }),
  /** OK outcomes: v == 0 (아니오) -> cancel; v != 0 (예) -> confirm:
   *  quit-game: _isMustRead=1 + SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5)
   *  (main menu, 0x46354); quit-app: MC_knlExit(0x1b) 0x63ce8 — a browser
   *  tab cannot exit; the host substitutes a documented policy action
   *  (return to the title splash). Cancel: QuitGame -> SysMenu_OnMsgOpen(0)
   *  0x46314; QuitApp -> MenuFrame_OnMsgOpen(0) 0x63bb0 (title main menu).
   *  hasBackBand: QuitGame ONLY (QuitApp_checkTouchPoint 0x63138 has NO
   *  selectSubTitle band). */
  targets: Object.freeze({
    'quit-game': Object.freeze({ cancel: 'sys-menu', confirm: 'main-menu', hasBackBand: true }),
    'quit-app': Object.freeze({ cancel: 'title-menu', confirm: 'app-exit-policy', hasBackBand: false }),
  }),
});

/* --------------------------------------------------------------- HelpMenu - */

/** HelpMenu section 7 (제품 정보) fixed layout (HelpMenu_Render 0x485d8,
 *  240-wide arm): the section-7 branch (0x48754 beq) skips drawPageText
 *  and draws FillRectRGB (14, 204, 212, 111, #2c5bad — color literal
 *  0x490b8) then black (SetFgColor(0) 0x487d4) gridwork. Page 0
 *  (PageText_CurPage == 0 0x487f8): DrawRect (19, 224, 197, 92)
 *  (w=0xc5 0x48814, h=0x5c 0x48804), 6 DrawLine grid arms
 *  (0x48838..0x488c4), the #78a448 "[8. 제품정보]" header at (24,211),
 *  and 10 white 2-col items (x 24/64/99). Pages 1+ (0x48e10): DrawRect
 *  (19, 203, 197, 55), one vertical line, 3 white items, no fill. Both
 *  arms end in drawScroll (iff maxPage > 0) + drawCancel. The strings are
 *  hardcoded (0x86128..0x861f0, EUC-KR); T_HELP[8] only feeds the
 *  pager (7 lines -> maxPage 1) and is never drawn. The W>319 arm
 *  (0x48b20) is unreachable at 240x400 and not modelled. Item tuples are
 *  [x, y, color, text, strWidth] — the wrap width is the native H2 r3
 *  (0x66, 0x12c, 0xc8); nothing wraps, so it only documents the call. */
export const ROP2_HELP_PRODUCT = Object.freeze({
  fill: Object.freeze({ x: 14, y: 204, w: 212, h: 111, color: '#2c5bad' }),
  fg: '#000000',
  page0: Object.freeze({
    rect: Object.freeze({ x: 19, y: 224, w: 197, h: 92 }),
    lines: Object.freeze([
      [54, 224, 54, 256], [94, 257, 94, 315],
      [19, 240, 214, 240], [19, 256, 214, 256], [19, 272, 214, 272], [19, 289, 214, 289],
    ].map((l) => Object.freeze(l))),
    items: Object.freeze([
      [24, 211, '#78a448', '[8. 제품정보]', 0x66],
      [24, 228, '#ffffff', '제명', 0x66],
      [64, 228, '#ffffff', '검은방2', 0x66],
      [24, 244, '#ffffff', '상호', 0x66],
      [64, 244, '#ffffff', '일렉트로닉아츠코리아(유)', 0x12c],
      [24, 260, '#ffffff', '이용등급', 0x66],
      [99, 260, '#ffffff', '12세이용가', 0x66],
      [24, 276, '#ffffff', '등급분류일자', 0x66],
      [99, 276, '#ffffff', '2009.06.03', 0x66],
      [24, 297, '#ffffff', '등급분류번호', 0x66],
      [99, 297, '#ffffff', 'MO-090603-001호', 0xc8],
    ].map((it) => Object.freeze(it))),
  }),
  page1: Object.freeze({
    rect: Object.freeze({ x: 19, y: 203, w: 197, h: 55 }),
    lines: Object.freeze([
      [94, 204, 94, 257],
    ].map((l) => Object.freeze(l))),
    items: Object.freeze([
      [24, 214, '#ffffff', '제작,배급업', 0x66],
      [99, 214, '#ffffff', '제1999-000001호', 0x66],
      [24, 229, '#ffffff', '신고번호', 0x66],
    ].map((it) => Object.freeze(it))),
  }),
});

/** DM_DrawRect 0x36a7c (x, y, w, h) paints the 1px outline x..x+w-1 /
 *  y..y+h-1 (the w-1 adjustment 0x36a8c, h likewise) — the four
 *  inclusive edge segments as [x1, y1, x2, y2] tuples. */
/**
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {number[][]}
 */
export function rop2RectEdgeLines(rect) {
  const { x, y, w, h } = rect;
  const x2 = x + w - 1;
  const y2 = y + h - 1;
  return [[x, y, x2, y], [x, y2, x2, y2], [x, y, x, y2], [x2, y, x2, y2]];
}

/** HelpMenu section 6 (게임 문의) version label: the section-6 branch
 *  (0x48764 beq) draws generic text first, then white "v.1.0.1" (0x85ef8)
 *  at (24, 297) ([sp,#0x24]+0xa 0x48cd8, [sp,#0x20]+0x5d 0x48cdc). */
export const ROP2_HELP_VERSION = Object.freeze({ x: 24, y: 297, text: 'v.1.0.1', color: '#ffffff' });

/** NetMenu game-data screens (Options row 7): shared geometry for the
 *  title-dialect and in-game planners.
 *  - box (states 4/6, NetMenu_drawBox 0x6abb8): popup frame (0, y-0x28,
 *    200, 0x50) style 1 alpha 0x50 (0x6abe0; W clamps to 200 0x6abec),
 *    H2 text centred at (120, y) strWidth 200. States 4/6 call it with
 *    y = CY-5 = 195, so the frame is (0, 155, 200, 80).
 *  - okcancel (state 20, NetMenu_drawOkCancel 0x6ad74): frame (0,
 *    msgY-0x3f, 200, 0x7e) style 1 alpha 0x50 (0x6ad9c/0x6adbc);
 *    msgY = CY-0x1e = 170, so the frame is (0, 107, 200, 126).
 *  - ok (state 23, NetMenu_drawOk 0x6ac60): same frame shape;
 *    msgY = CY-0xf = 185, so the frame is (0, 122, 200, 126).
 *  Rows (both: drawMenuSelRect 0x62e60): (CX-0x2d, CX+0x2d / CX,
 *  CY+0x59, 0x42, 0x10) anchor 0x11 (0x6ad00/0x6ad08/0x6ad10);
 *  labels centred (…, CY+0x5c): selected white, unselected #4c4c4c
 *  (literal 0x6af38). States 4/6/20/23 draw NO subtitle strip; only 4/6
 *  draw the cancel corner. */
export const ROP2_NETMANAGE = Object.freeze({
  box: Object.freeze({
    frame: Object.freeze({ x: 0, y: 160, w: 240, h: 80, style: 1, alphaPct: 0x50 }),
    text: Object.freeze({ x: 120, y: 195, strWidth: 200, mode: 'center' }),
  }),
  // State 8 (NetMenu_select @0x6caf4 -> ChangeNetState(8) -> DSP_Connect
  // @0x32664) renders with the SAME drawBox as state 4: (0,CY-0x28,W,0x50)
  // and T_SKT[4] at Y=CY-5=195 (Render @0x6bf0c -> @0x6be2c); unlike state 4
  // it does NOT call drawCancel (0x6be58 jumps straight to the touch tail).
  // It is a softlock: KeyPressed state 8 returns at 0x6cd78, checkTouchPoint
  // state 8 returns at 0x6a568, and DSP_Connect leaves _bNetConnecting 0 so
  // NetMenu_HideNotify @0x6aae8 can never select Network_Error.
  upload: Object.freeze({
    frame: Object.freeze({ x: 0, y: 160, w: 240, h: 80, style: 1, alphaPct: 0x50 }),
    text: Object.freeze({ x: 120, y: 195, strWidth: 200, mode: 'center' }),
  }),
  okcancel: Object.freeze({
    frame: Object.freeze({ x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 }),
    frameY: 137, msgY: 170,
  }),
  ok: Object.freeze({
    frame: Object.freeze({ x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 }),
    text: Object.freeze({ x: 120, y: 185, strWidth: 200, mode: 'center' }),
  }),
  rows: Object.freeze({
    x0: 75, x1: 165, y: 289, w: 66, h: 16, anchor: 0x11, labelDy: 3,
    colorSelected: '#ffffff', colorUnselected: '#4c4c4c',
  }),
});

/** HelpMenu_* 0x46148/0x485d8/0x45f28/0x45fc4/0x46370 — 8 sections over
 *  t/T_HELP (loaded 0x45f10 Text_loadText(3,'t/T_HELP') 0x860f8). */
export const ROP2_HELPMENU = Object.freeze({
  sections: 8,                                    // setMenu(_helpMenu, 8, 1, 8) @0x46178
  subTitle: 2,                                    // _iSubTitleIndex = 2 (HelpMenu_OnMsgOpen @0x46168)
  frame: Object.freeze({ x: 0, y: CY - 0x37, w: 240, h: 0xb4, style: 1, alphaPct: 80 }), // (0,145,240,180) — 0x48618/0x48604/0x485c4
  header: Object.freeze({ x: CX, y: CY - 0x2c, color: '#ffffff', mode: 'center', bank: 't/T_HELP', id: 0 }), // '|도움말&' centred at (120,156) — 0x48650 ldrh CY + 0x48658 sub r8,r8,#0x2c (0x2c = 44; the spec prose "=172" is the same hex slip family)
  tabs: Object.freeze({                           // 0x48690 sub r5,r5,#0x2e / 0x486f4 add r5,r5,#0xc
    x0: CX - 0x2e, y: CY - 0x14, step: 0xc, count: 8, // (74+12i, 180)
    bank: 'CMENU', selectedChild: 0x10, plainChild: 0x11, // 0x48708 mov r1,#0x11 (unselected) / 0x48720 #0x10 (selected)
    w: 9, h: 14, anchor: 9,                       // manifest: CMENU[16]=9x14, CMENU[17]=9x14
    zone: Object.freeze({ w: 9, h: 14 }),         // HelpMenu_checkTouchPoint @0x46044 mov sb,#9 / 0x46048 mov fp,#0xe
  }),
  body: Object.freeze({                           // HelpMenu_setText -> MenuFrame_initPageText @0x61f94 (0x45f64/0x45f60/0x45f9c/0x45fa0/0x45f88)
    x: CX - 0x60, y: CY + 0xc, w: 0xbe, h: 0x3e,  // (24, 212, 190, 62)
    linesPerPage: 6,                              // 0x45f88 mov r4,#6
    textIdOffset: 1,                              // section row r shows Text_getText(3, r+1) — T_HELP[1..8]
    lineHeight: 16,                               // MenuFrame_drawPageText @0x62434 makes ONE HF call for the whole page (`bl 0x55188` @0x62494; the [page,#0xc]==1 arm `bl 0x544b8` @0x6250c) and BOTH HF writers advance HEIGHT_HAN+5 = 16 (@0x55360 `add r2,r2,#5` / @0x54a70 `add r3,r3,#5`) — the old 11 (HEIGHT_HAN alone, marked UNPROVEN) was audit help-body-line-pitch-11. 6 lines x 16 = 96 overflows the 62 px page box exactly like the native (the box is the touch rect, not a clip — lines 5/6 land below it inside the 145..325 frame), so linesPerPage 6 (@0x45f88 `mov r4,#6`) STANDS: a pin that moves this back to 11 re-asserts the pre-audit fit-to-box guess against @0x55360/@0x54a70.
  }),
  scrollbar: Object.freeze({ x: CX + 0x66, y: CY + 0x16, len: 0x50 }), // (222, 222, 80) — 0x45f7c mov ip,#0x50; which 222 is X vs Y is undecoded, the values coincide
  keys: Object.freeze({                           // HelpMenu_KeyPressed @0x46370 (table @0x4638c)
    sections: Object.freeze([-4, -3, 0x34, 0x36]), // keyLeftRight + setText
    page: Object.freeze([-2, -1, 0x32, 0x38]),     // MenuFrame_keyPageText
  }),
});

const HELP_FULL_BODY_HEIGHT = 90; // 6 lines down to y=302 (212 + 90)

/** Patched HelpMenu body hit-box height (covers all 6 drawn lines down to y=302 under ROP2-B20). */
/**
 * @param {any} policy
 * @returns {number}
 */
export function rop2HelpBodyHeight(policy = null) {
  return applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'HelpMenu_setText:body-hit-height-90')
    ? HELP_FULL_BODY_HEIGHT
    : ROP2_HELPMENU.body.h;
}

/**
 * @param {number} netState
 * @param {string} inherited
 * @param {any} policy
 * @returns {string}
 */
function resolveNetManageBodyColor(netState, inherited, policy) {
  if (inherited === '#ffffff') return inherited;
  if (netState !== 4 && netState !== 6 && netState !== 8 && netState !== 23) return inherited;
  return applyRoP2Patch(policy, 'ROP2-B21', 'NetMenu_draw:explicit-white-body-pen', { netState, inherited })
    ? '#ffffff'
    : inherited;
}

/**
 * @param {string} line
 * @param {any} policy
 * @param {number} netState
 * @returns {number}
 */
function resolveNetManageCentreWidth(line, policy, netState) {
  const capped = rop2HfGetWidthCapped(line, 200);
  const full = rop2HfGetWidth(line);
  if (full !== capped && applyRoP2Patch(policy, 'ROP2-B20', 'NetMenu_drawOkCancel:full-line-center-width', { netState, capped, full })) {
    return full;
  }
  return capped;
}

/** max PAGE INDEX (0-based) for a body of `lineCount` native lines:
 *  floor((lines - 1) / 6) — MenuFrame_initPageText [0x14] (0x45f88 family). */
/**
 * @param {number} lineCount
 * @returns {number}
 */
export function rop2HelpMaxPage(lineCount) {
  if (!Number.isInteger(lineCount) || lineCount < 1) throw new RangeError(`rop2 secondary: help lineCount ${lineCount}`);
  return Math.floor((lineCount - 1) / ROP2_HELPMENU.body.linesPerPage);
}

/* ------------------------------------------------------------- draw plans */

/**
 * @param {boolean} cond
 * @param {string} msg
 * @returns {void}
 */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 secondary plan: ${msg}`);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} anchor
 * @param {boolean} selected
 * @returns {any}
 */
function selRectOp(x, y, w, h, anchor, selected) {
  return Object.freeze({ kind: 'sel-rect', x, y, w, h, anchor, selected, colors: ROP2_SEL_RECT_COLORS, alphaPct: 100 }); // drawMenuSelRect @0x62e94 alpha PERCENT 0x64 = 100%
}

/**
 * @param {string} surface
 * @param {{ inGame?: boolean, tab?: number, subTitle?: any, cell?: number }} opts
 * @returns {any[]}
 */
function leafHeadOps(surface, opts = {}) {
  const { inGame = true, tab = 0, subTitle = null, cell = 0 } = opts;
  /** @type {any[]} */ const ops = [
    Object.freeze({ kind: 'menu-backdrop', surface }),                        // GameMenu_drawBack @0x47fd4 (host: menu.js covers)
    Object.freeze({ kind: 'leaf-head', surface, inGame: !!inGame, tab, subTitle, cell }), // GameMenu_drawSubMenuTitle @0x46e28: GM_T action=_gameMenu[0] in game; M_SUB action=_iSubTitleIndex out of game; NOTHING when _iSubTitleIndex==-1
  ];
  if (inGame) ops.push(Object.freeze({ kind: 'leaf-strip', surface, tab }));  // GameMenu_drawUpSel @0x47de0 — gated on _bInGame != 0
  return ops;
}

const CANCEL_OP = Object.freeze({ kind: 'cancel-band' }); // GameMenu_drawCancel @0x4738c (host painter)

/** OptMenu frame (OptMenu_Render 0x49110 order: drawBack -> drawSubMenuTitle
 *  -> drawUpSel -> rows -> drawCancel). `state`: { sel, values:[8], labels:
 *  [8 strings T_SYS 2..9], valueStrings:{on,off,basic,word}, head:{…} }.
 *  Rows 0..6: sel-rect + label centre (86,rowY+4) + value text (149,rowY+4);
 *  row 3 swaps the text for the 5-segment bar; row 7: label at (120,rowY+4),
 *  NO widget; arrows (CMENU 23/24) ONLY on the selected row and never on 7. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2OptMenuDraw(state = {}) {
  const o = ROP2_OPTMENU;
  const sel = Number.isInteger(state.sel) ? state.sel : 0;
  requirePlan(sel >= 0 && sel < o.rows, `opt cursor ${sel} outside 0..7`);
  const labels = state.labels ?? [];
  requirePlan(labels.length === o.rows, 'opt plan needs 8 row labels');
  const values = state.values ?? [];
  requirePlan(values.length === o.rows, 'opt plan needs 8 values');
  const draws = [...leafHeadOps('opt-menu', { tab: ROP2_OPT_TAB, subTitle: o.subTitle, ...(state.head ?? {}) })];
  for (let r = 0; r < o.rows; r += 1) {
    const s = r === sel;
    const rowY = rop2OptRowY(r);
    draws.push(selRectOp(o.rect.x, rowY, s ? o.rect.wSelected : o.rect.wUnselected, o.rect.h, o.rect.anchor, s));
    const color = s ? o.label.colorSelected : o.label.colorUnselected;
    draws.push(Object.freeze({
      kind: 'text',
      x: r === 7 ? o.label.xRow7 : o.label.x,      // 120 for the network row, else 86
      y: rowY + o.label.dy,
      text: String(labels[r] ?? ''),
      color, mode: 'center', cite: r === 7 ? '0x49110 row-7 tail' : '0x49140',
    }));
    if (r === 7) continue;                          // no widget, no arrows (0x493e0 gate `cmp #7`)
    const kind = optionWidgetKind(r);
    if (kind === 'level') {
      const bar = rop2LevelSegments({ x: o.value.x, y: rowY + o.value.dyBar, value: values[r], hilite: s });
      for (const seg of bar) draws.push(Object.freeze({ kind: 'rect', ...seg })); // opaque DM_FillRect (no alpha slot @0x46c38)
    } else {
      draws.push(Object.freeze({
        kind: 'text', x: o.value.x, y: rowY + o.value.dyText,
        text: rop2OptValueText(r, values[r], state.valueStrings),
        color, mode: 'center',
      }));
    }
    if (s) {
      const a = o.arrows;
      draws.push(Object.freeze({ kind: 'image', bank: a.bank, child: a.left.child, x: a.left.x, y: rowY + a.left.dy, anchor: a.left.anchor, alpha: 0xff }));
      draws.push(Object.freeze({ kind: 'image', bank: a.bank, child: a.right.child, x: a.right.x, y: rowY + a.right.dy, anchor: a.right.anchor, alpha: 0xff }));
    }
  }
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-opt-menu', sel, draws: Object.freeze(draws) });
}

/** SysMenu frame (SysMenu_Render 0x49be0): ProcessSave overlay is a
 *  SEPARATE plan op-list emitted BEFORE rows only when step != 0 — pass
 *  `saveStep` + `saveText` to include the (0,177,240,40) overlay. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2SysMenuDraw(state = {}) {
  const m = ROP2_SYSMENU;
  const sel = Number.isInteger(state.sel) ? state.sel : 0;
  requirePlan(sel >= 0 && sel < m.rows, `sys cursor ${sel} outside 0..3`);
  const labels = state.labels ?? [];
  requirePlan(labels.length === m.rows, 'sys plan needs 4 row labels');
  const draws = [...leafHeadOps('sys-menu', { tab: ROP2_SYS_TAB, subTitle: null, ...(state.head ?? {}) })];
  for (let r = 0; r < m.rows; r += 1) {
    const s = r === sel;
    const rowY = m.y0 + m.step * r;                 // 170 / 190 / 210 / 230
    draws.push(selRectOp(m.rect.x, rowY, s ? m.rect.wSelected : m.rect.wUnselected, m.rect.h, m.rect.anchor, s));
    draws.push(Object.freeze({
      kind: 'text', x: m.label.x, y: rowY + m.label.dy, text: String(labels[r] ?? ''),
      color: s ? m.label.colorSelected : m.label.colorUnselected, mode: 'center',
      cite: `t/T_GM[${m.label.idBase + r}] @0x49c3c`,
    }));
  }
  const sp = ROP2_SAVE_POPUP;
  if (Number.isInteger(state.saveStep) && state.saveStep !== sp.steps.idle) {
    requirePlan(typeof state.saveText === 'string' && state.saveText.length > 0, 'saveStep != 0 needs the popup text');
    draws.push({ kind: 'popup-frame', ...sp.frame });
    draws.push(Object.freeze({ kind: 'text', ...sp.text, text: state.saveText }));
  }
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-sys-menu', sel, draws: Object.freeze(draws) });
}

/** QuikSave standalone frame (QuikSave_Render 0x465e4): underlay is the
 *  GAME or EVENT render (host-owned, emitted as a placeholder op), then the
 *  SAME (0,177,240,40) popup + message; tap anywhere = OK
 *  (QuikSave_checkTouchPoint 0x45a74 -> KeyPressed(-5)). */
/**
 * @param {{ text?: string, quickSaveState?: number }} opts
 * @returns {any}
 */
export function describeRoP2QuikSaveDraw(opts = {}) {
  const { text = '', quickSaveState = 0 } = opts;
  const sp = ROP2_SAVE_POPUP;
  requirePlan(typeof text === 'string' && text.length > 0, 'quik-save needs the popup text');
  const underlay = quickSaveState === 0 ? 'game' : quickSaveState === 1 ? 'event' : 'none'; // 0x465e4 branch
  return Object.freeze({
    kind: 'rop2-quik-save', quickSaveState,
    draws: Object.freeze([
      Object.freeze({ kind: 'underlay', layer: underlay }),
      { kind: 'popup-frame', ...sp.frame },
      Object.freeze({ kind: 'text', ...sp.text, text }),
    ]),
  });
}

/** Generic 1-line popup (setPopupMsg 0x61424 + drawPopupOnlyMsg): frame from
 *  rop2PopupMsgFrame(w), text centred (CX, y+4) #ffffff strWidth 1000. */
/**
 * @param {{ text?: string, width?: number }} opts
 * @returns {any}
 */
export function describeRoP2PopupMsgDraw(opts = {}) {
  const { text = '', width = 0x50 } = opts;
  requirePlan(typeof text === 'string' && text.length > 0, 'popup-msg needs text');
  const f = rop2PopupMsgFrame(width);
  return Object.freeze({
    kind: 'rop2-popup-msg', width,
    draws: Object.freeze([
      { kind: 'popup-frame', ...f },
      Object.freeze({ kind: 'text', x: CX, y: f.y + 4, color: '#ffffff', mode: 'center', strWidth: 0x3e8, text }),
    ]),
  });
}

/** QuitGame / QuitApp confirm — ONE painter (spec step 16). `sel` mirrors
 *  _isQuitGame: 0 = 아니오 selected (DEFAULT), 1 = 예. Question is pre-split
 *  on ';' (strWidth 1000 — no soft wrap). Drawn buttons at CENTRES 73/167
 *  (CX∓0x2f — the 91/149 pair read 0x2f as 29); anchor 0x11 bodies 40..106 /
 *  134..200 are the TOUCH zones in ROP2_QUIT_CONFIRM.zones EXACTLY. */
/**
 * @param {{ variant?: string, sel?: number, question?: any, head?: any }} opts
 * @returns {any}
 */
export function describeRoP2QuitConfirmDraw(opts = {}) {
  const { variant = 'quit-game', sel = 0, question = null, head } = opts;
  const q = ROP2_QUIT_CONFIRM;
  requirePlan(variant === 'quit-game' || variant === 'quit-app', `quit variant ${variant}`);
  requirePlan(sel === 0 || sel === 1, `quit cursor ${sel} (_isQuitGame is 0/1)`);
  const questions = /** @type {any} */ (q.questions);
  const text = question ?? questions[variant].text;
  const draws = [...leafHeadOps(variant, { inGame: variant === 'quit-game', tab: ROP2_SYS_TAB, ...(head ?? {}) })];
  draws.push({ kind: 'popup-frame', ...q.frame });
  const lines = String(text).split(';').filter((line) => line.length > 0);
  const originX = q.question.x - (rop2HfGetWidth(lines[0] ?? '') >> 1);
  lines.forEach((line, i) => draws.push(Object.freeze({
    kind: 'text', x: originX, y: q.question.y + i * 16, color: q.question.color, mode: 'left', strWidth: q.question.strWidth, text: line, // HF_DrawTextAnchorH @0x55f00 (0x55f78-0x55f88): originX computed from line 0
  })));
  const b = q.buttons;
  draws.push(selRectOp(b.yesX, b.y, b.w, b.h, b.anchor, sel === 1));                 // drawMenuSelRect(73, 251, sel = v)
  draws.push(selRectOp(b.noX, b.y, b.w, b.h, b.anchor, Math.max(0, 1 - sel) === 1)); // drawMenuSelRect(167, 251, sel = 1-v)
  draws.push(Object.freeze({ kind: 'text', x: b.yesX, y: b.y + b.labelDy, text: '예', color: sel === 1 ? b.colorSelected : b.colorUnselected, mode: 'center', cite: 'T_SYS[0]' }));
  draws.push(Object.freeze({ kind: 'text', x: b.noX, y: b.y + b.labelDy, text: '아니오', color: sel === 0 ? b.colorSelected : b.colorUnselected, mode: 'center', cite: 'T_SYS[1]' }));
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-quit-confirm', variant, sel, draws: Object.freeze(draws) });
}

/** NetManage frame (NetMenu states 4/6/20/23, Options row 7): the
 *  drawBox/drawOkCancel/drawOk screen per ROP2_NETMANAGE. `bodyText` is
 *  the ';'-separated native text (T_SKT[0/2], T_MAINM[32/35]), laid at the
 *  16px HF pitch; `labels` are the row texts (T_SYS[0/1], or T_SYS[16] for
 *  the OK-only state 23); `cursor` selects (state 20: 1 = row 0). No
 *  subtitle strip on any of these states; `hasCancel` is true only for
 *  the box states 4/6. The host paints backdrop/cancel around the plan. */
/** @type {Record<number, number>} */
const SECONDARY_NETMANAGE_TEXT_Y = Object.freeze({
  4: ROP2_NETMANAGE.box.text.y,
  5: 155,
  6: 195,
  7: 165,
  8: ROP2_NETMANAGE.upload.text.y,
  20: ROP2_NETMANAGE.okcancel.msgY,
  23: ROP2_NETMANAGE.ok.text.y,
});

/**
 * @param {any} opts
 * @returns {any[]}
 */
function buildSecondaryNetManageBodyDraws(opts) {
  const { netState, isTwoSel, bodyText, fontColor, bodyPen, activePolicy, textY } = opts;
  const lines = isTwoSel
    ? (layoutRoP2Text(String(bodyText), { width: 200, maxLines: 99, lineHeight: 16 })?.pages?.[0]?.lines ?? []).map((/** @type {any} */ l) => l.items.map((/** @type {any} */ it) => it.char).join(''))
    : String(bodyText).split(';').filter((line) => line.length > 0);
  const inheritBodyPen = netState === 6 || netState === 8 || netState === 23;
  const inherited = netState === 4 ? (fontColor || '#ffffff') : (inheritBodyPen ? bodyPen : '#ffffff');
  const color = resolveNetManageBodyColor(netState, inherited, activePolicy);
  return lines.map((/** @type {any} */ line, /** @type {number} */ i) => Object.freeze({
    kind: 'text', x: 120, y: textY + i * 16, color, mode: 'center', text: line,
    ...(isTwoSel ? { centreWidth: resolveNetManageCentreWidth(line, activePolicy, netState) } : {}),
  }));
}

/**
 * @param {any} opts
 * @returns {any[]}
 */
function buildSecondaryNetManageChoiceDraws(opts) {
  const { netState, isTwoSel, cursor, labels, g } = opts;
  const draws = [];
  const names = Array.isArray(labels) ? labels : [];
  if (isTwoSel) {
    const xs = [g.rows.x0, g.rows.x1];
    for (let i = 0; i < 2; i += 1) {
      const selected = (i === 0) === (cursor === 1);
      draws.push(selRectOp(xs[i], g.rows.y, g.rows.w, g.rows.h, g.rows.anchor, selected));
      draws.push(Object.freeze({
        kind: 'text', x: xs[i], y: g.rows.y + g.rows.labelDy, mode: 'center',
        color: selected ? g.rows.colorSelected : g.rows.colorUnselected, text: String(names[i] ?? ''),
      }));
    }
  } else if (netState === 23 || netState === 6) {
    draws.push(selRectOp(120, g.rows.y, g.rows.w, g.rows.h, g.rows.anchor, true));
    draws.push(Object.freeze({
      kind: 'text', x: 120, y: g.rows.y + g.rows.labelDy, mode: 'center', color: '#ffffff', text: String(names[0] ?? 'OK'),
    }));
  }
  return draws;
}

/**
 * @param {{ netState?: number, cursor?: number, connCell?: number, bodyText?: string, labels?: any, fontColor?: string, bodyPen?: string, policy?: any }} opts
 * @returns {any}
 */
export function describeRoP2NetManageDraw(opts = {}) {
  const { netState = 4, cursor = 1, connCell = 0, bodyText = '', labels = [], fontColor = '#ffffff', bodyPen = '#ffffff', policy = null } = opts;
  requirePlan(netState === 4 || netState === 5 || netState === 6 || netState === 7 || netState === 8 || netState === 20 || netState === 23 || netState === 24, `net-manage state ${netState} outside 4/5/6/7/8/20/23/24`);
  if (netState === 24) {
    return {
      kind: 'rop2-net-manage', netState,
      draws: [
        Object.freeze({ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 106, style: 1, alphaPct: 0x50 }),
        Object.freeze({ kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: Number.isInteger(connCell) ? connCell : 0, x: 120, y: 190, flags: 0x12 }),
      ],
      hasCancel: false,
    };
  }
  requirePlan(cursor === 0 || cursor === 1, `net-manage cursor ${cursor} outside 0/1`);
  const g = ROP2_NETMANAGE;
  const frame = netState === 4 || netState === 8 ? { ...g.upload.frame } : { ...g.ok.frame };
  const textY = SECONDARY_NETMANAGE_TEXT_Y[netState];
  const isTwoSel = netState === 5 || netState === 7 || netState === 20;
  const activePolicy = resolveRoP2PatchPolicy(policy);
  const draws = [
    Object.freeze({ kind: 'popup-frame', ...frame }),
    ...buildSecondaryNetManageBodyDraws({ netState, isTwoSel, bodyText, fontColor, bodyPen, activePolicy, textY }),
    ...buildSecondaryNetManageChoiceDraws({ netState, isTwoSel, cursor, labels, g }),
  ];
  return { kind: 'rop2-net-manage', netState, draws, hasCancel: netState === 4 || netState === 6 };
}

/** HelpMenu frame (HelpMenu_Render 0x485d8): backdrop/head -> (0,145,240,
 *  180) frame -> header T_HELP[0] -> 8 tab glyphs -> paged body -> cancel.
 *  `lines`: the CURRENT page's already-wrapped lines (<= 6; the host wraps
 *  with rope2LineCount at width 190 — MenuFrame_drawPageText geometry is the
 *  spec's open unknown, so plain paged text is the documented stand-in).
 *  Sections 6/7 (게임 문의 / 제품 정보) render as plain paged text too —
 *  their hand-drawn branches (0x48754/0x48764, decoded in
 *  ROP2_HELP_PRODUCT/ROP2_HELP_VERSION) are honoured by the live
 *  menu/title help planners, not this legacy one. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2HelpMenuDraw(state = {}) {
  const h = ROP2_HELPMENU;
  const tab = Number.isInteger(state.tab) ? state.tab : 0;
  requirePlan(tab >= 0 && tab < h.sections, `help tab ${tab} outside 0..7`);
  const lines = state.lines ?? [];
  requirePlan(Array.isArray(lines) && lines.length <= h.body.linesPerPage, `help page lines ${lines.length} > ${h.body.linesPerPage}`);
  requirePlan(typeof state.header === 'string' && state.header.length > 0, 'help plan needs the T_HELP[0] header');
  const draws = [...leafHeadOps('help-menu', { inGame: state.inGame ?? true, tab: ROP2_SYS_TAB, subTitle: h.subTitle, ...(state.head ?? {}) })];
  draws.push({ kind: 'popup-frame', ...h.frame });
  draws.push(Object.freeze({ kind: 'text', x: h.header.x, y: h.header.y, color: h.header.color, mode: 'center', text: state.header }));
  for (let i = 0; i < h.tabs.count; i += 1) {
    draws.push(Object.freeze({
      kind: 'image', bank: h.tabs.bank, child: i === tab ? h.tabs.selectedChild : h.tabs.plainChild,
      x: h.tabs.x0 + h.tabs.step * i, y: h.tabs.y, anchor: h.tabs.anchor, alpha: 0xff,
    }));
  }
  lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => draws.push(Object.freeze({
    kind: 'text', x: h.body.x, y: h.body.y + i * h.body.lineHeight, text: String(line), color: '#ffffff', mode: 'left', page: state.page ?? 0,
  })));
  draws.push(Object.freeze({ kind: 'scrollbar', ...h.scrollbar, page: state.page ?? 0, maxPage: Number.isInteger(state.maxPage) ? state.maxPage : 0 }));
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-help-menu', tab, page: state.page ?? 0, draws: Object.freeze(draws) });
}

/* --------------------------------------------------------------- validate */

/** Numeric art contract (public/assets2/manifest.json records — rasters are
 *  NEVER opened; these are the manifest width/height numbers): CMENU child 4
 *  6x7, 16/17 9x14, 23/24 5x7. */
export const ROP2_SECONDARY_ART_SIZES = Object.freeze({
  CMENU: Object.freeze({ 4: Object.freeze([6, 7]), 16: Object.freeze([9, 14]), 17: Object.freeze([9, 14]), 23: Object.freeze([5, 7]), 24: Object.freeze([5, 7]) }),
});

/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryImageOp(d, assets, missing) {
  const bank = assets.banks?.[d.bank];
  const img = Array.isArray(bank) ? bank[d.child] : null;
  if (!img) { missing.push(`bank ${d.bank}[${d.child}]`); return; }
  const expect = /** @type {any} */ (ROP2_SECONDARY_ART_SIZES)[d.bank]?.[d.child];
  if (!expect) missing.push(`no pinned manifest size for ${d.bank}[${d.child}]`);
  else if (img.width !== expect[0] || img.height !== expect[1]) missing.push(`${d.bank}[${d.child}] ${img.width}x${img.height} != ${expect[0]}x${expect[1]}`);
}

/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryPopupFrameOp(d, missing) {
  if (!(d.h >= 7) || !(d.w > 0)) missing.push(`popup-frame ${d.w}x${d.h} under the 7-band minimum`);
  if (!Number.isInteger(d.alphaPct) || d.alphaPct < 0 || d.alphaPct > 100) {
    missing.push(`popup-frame alpha ${d.alphaPct} is not an integer PERCENT 0..100 — DM_FillRectAlphaRGB 0x33d14 takes a percent (0x50 = 80, NOT 0x50/0xff)`);
  }
}

/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryRectOp(d, missing) {
  if (d.alphaPct !== undefined && (!Number.isInteger(d.alphaPct) || d.alphaPct < 0 || d.alphaPct > 100)) missing.push(`rect alpha ${d.alphaPct} is not an integer PERCENT 0..100`);
}

/** Missing-art messages for one `sprite` op (validateRoP2SecondaryAssets). */
/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondarySpriteMissing(d, assets, missing) {
  const rec = assets.sprites?.[d.sprite];
  const images = assets.spriteImages?.[d.sprite];
  if (!rec || !Array.isArray(images) || images.length === 0) missing.push(`sprite ${d.sprite}`);
}

/** Missing-art messages for one `sel-rect` op (validateRoP2SecondaryAssets). */
/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondarySelRectMissing(d, missing) {
  if (d.alphaPct !== 100) missing.push(`sel-rect alpha ${d.alphaPct} != 100 (drawMenuSelRect 0x62e94 PERCENT 0x64)`);
}

/** Per-op asset checks for validateRoP2SecondaryAssets (messages verbatim). */
/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondaryAssetMissing(d, assets, missing) {
  switch (d.kind) {
    case 'image': validateSecondaryImageOp(d, assets, missing); break;
    case 'text':
      if (typeof d.text !== 'string' || d.text.length === 0) missing.push(`empty text op at (${d.x},${d.y})`);
      break;
    case 'popup-frame': validateSecondaryPopupFrameOp(d, missing); break;
    case 'sprite': collectSecondarySpriteMissing(d, assets, missing); break;
    case 'sel-rect': collectSecondarySelRectMissing(d, missing); break;
    case 'scrollbar':
      if (!(d.len > 0)) missing.push('scrollbar length must be positive');
      break;
    case 'rect': validateSecondaryRectOp(d, missing); break;
    case 'menu-backdrop':
    case 'leaf-head':
    case 'leaf-strip':
    case 'cancel-band':
    case 'underlay':
      break; // host-composited placeholders — resolved by the menu painter, never drawn blind here
    default:
      missing.push(`unknown op ${d.kind}`);
  }
}

/** Fail closed: every art binding a plan references must exist with the
 *  EXACT manifest size, every text binding must be non-empty, popup frames
 *  must be at least band-tall, and alphas are PERCENT in 0..100 (spec step
 *  23a). A malformed binding THROWS — it never paints nothing silently.
 *  `assets` = { banks: { CMENU: [ {width,height} × 25, ... ], ... } }. */
/**
 * @param {any} ops
 * @param {SecondaryAssets} assets
 * @returns {boolean}
 */
export function validateRoP2SecondaryAssets(ops, assets = {}) {
  /** @type {string[]} */ const missing = [];
  requirePlan(ops && Array.isArray(ops.draws), 'plan with a draws list required');
  for (const d of ops.draws) collectSecondaryAssetMissing(d, assets, missing);
  if (missing.length) throw new Error(`rop2 secondary art unavailable: ${missing.join(', ')}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondarySpriteOp(ctx, d, assets, audit) {
  const rec = assets.sprites?.[d.sprite];
  const images = assets.spriteImages?.[d.sprite];
  const frame = drawSpriteCell(rec, [{ children: (images ?? []).map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }],
    { action: d.action, dir: d.dir, cell: resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell, x: d.x, y: d.y, flags: d.flags });
  let n = 0;
  for (const rawPart of frame.parts) {
    const part = placeRoP2TitlePart(rawPart);
    const surface = images[part.child];
    if (!surface) throw new Error(`rop2 secondary paint: ${d.sprite} child ${part.child} missing`);
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 secondary paint: ${d.sprite} child ${part.child} part box unresolved`);
    }
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'secondary' });
    n += 1;
  }
  audit.push({ kind: 'sprite', sprite: d.sprite, cell: d.cell, parts: n });
}

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryImageOp(ctx, d, assets, audit) {
  const img = assets.banks[d.bank][d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor); // 0x11 = centre-X/top; 9 = top-left
  ctx.globalAlpha = 1;
  blitRop2Image(ctx, img, Math.round(x), Math.round(y), {
    alpha255: d.alpha ?? 255,
    flipH: Boolean(d.flipH),
    flipV: Boolean(d.flipV),
  });
  audit.push({ kind: 'image', bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryTextOp(ctx, d, assets, audit) {
  const font = assets.font;
  // HF_DrawTextAnchorH2 @0x55188 mode 1: the centre measure can be the
  // native capped HF_GetWidth2 value (centreWidth), not the printed
  // line's full advance (S08-09).
  const centreWidth = Number.isFinite(d.centreWidth) ? d.centreWidth : rop2HfGetWidth(d.text);
  const drawX = d.mode === 'center' ? d.x - (centreWidth >> 1) : d.x; // HF_DrawTextAnchorH mode 1 @0x55f78
  if (font?.layout && font?.drawPage) {
    const laid = font.layout(d.text, { font: font.font, width: d.strWidth ?? 1000, maxLines: 1, lineHeight: 15, defaultColor: d.color });
    const page = laid?.pages?.[0];
    if (page) font.drawPage(ctx, font.font, page, drawX, d.y, { lineHeight: 15 });
  } else {
    ctx.globalAlpha = 1;
    ctx.fillStyle = d.color;
    ctx.textBaseline = 'top';
    ctx.fillText(d.text, drawX, d.y);
  }
  audit.push({ kind: 'text', x: drawX, y: d.y, text: d.text });
}

/** One `rect` draw op (paintRoP2SecondaryPlan): OptMenu level-bar segment. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryRectOp(ctx, d, audit) {
  // OptMenu_drawLevel's DM_SetFgColor + DM_FillRect is OPAQUE (a pct-100
  // DM_FillRectAlphaRGB would requantise the colour) — 565-exact.
  if (d.alphaPct === undefined) dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color);
  else dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color);
  audit.push({ kind: 'rect', x: d.x, y: d.y, w: d.w, h: d.h });
}

/** One `sel-rect` draw op (paintRoP2SecondaryPlan): drawSelRectColor. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondarySelRectOp(ctx, d, audit) {
  const c = d.selected ? d.colors.selected : d.colors.unselected;
  const [x] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor); // 0x11 centres the body on x
  // drawSelRectColor body 0x62da8 + edge bands 0x62dcc..0x62e38, 565-exact
  rop2MenuFrameSelRectColor(ctx, x, d.y, d.w, d.h, 0, c.body, c.edges, d.alphaPct);
  audit.push({ kind: 'sel-rect', x, y: d.y, w: d.w, h: d.h, selected: !!d.selected });
}

/** One `popup-frame` draw op (paintRoP2SecondaryPlan): style-1 frame. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryPopupFrameOp(ctx, d, audit) {
  // MenuFrame_drawPopupFrame_XYWH style 1 (0x62618 seven bands) at the
  // PERCENT alpha, 565-exact.
  rop2MenuFramePopupXYWH(ctx, d.x, d.y, d.w, d.h, 1, d.alphaPct);
  audit.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
}

/** Execute a secondary plan on a 2D context (240x400 logical). 'image' ops
 *  blit the pinned CMENU child; 'rect' ops are the level-bar segments
 *  (opaque DM_FillRect); sel-rects reuse the proven title.js palette via
 *  THE PERCENT rule (alphaPct/100, NOT /0xff — spec step 23a, title.js's own
 *  painter still divides by 0xff so this module does not delegate alpha to
 *  it). Host placeholders are skipped — the host paints them underneath
 *  before calling this. Returns {kind, audit}. */
/**
 * @param {any} ctx
 * @param {any} ops
 * @param {SecondaryAssets} assets
 * @returns {any}
 */
export function paintRoP2SecondaryPlan(ctx, ops, assets = {}) {
  validateRoP2SecondaryAssets(ops, assets);
  ctx.save();
  const audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'sprite':
        paintSecondarySpriteOp(ctx, d, assets, audit);
        break;
      case 'rect':
        paintSecondaryRectOp(ctx, d, audit);
        break;
      case 'image':
        paintSecondaryImageOp(ctx, d, assets, audit);
        break;
      case 'text':
        paintSecondaryTextOp(ctx, d, assets, audit);
        break;
      case 'sel-rect':
        paintSecondarySelRectOp(ctx, d, audit);
        break;
      case 'popup-frame':
        paintSecondaryPopupFrameOp(ctx, d, audit);
        break;
      case 'menu-backdrop':
      case 'leaf-head':
      case 'leaf-strip':
      case 'cancel-band':
      case 'underlay':
      case 'scrollbar':
        audit.push({ kind: d.kind }); // host-owned composite (validator already whitelisted)
        break;
      default:
        throw new Error(`rop2 secondary paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return { kind: ops.kind, audit };
}
