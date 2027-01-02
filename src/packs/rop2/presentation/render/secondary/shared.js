// @ts-check
/** secondary shared — split module (see facade for the full native-source header). */
import { ROP2_TITLE_LCD, ROP2_SEL_RECT_COLORS } from '../title.js';
import { rop2HfGetWidth, rop2HfGetWidthCapped } from '../text.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { RO_P2_OPTION_ROWS, OPTION_MAX, OPTION_LABEL_IDS, OPTION_WIDGET_TEXT_IDS, optionWidgetKind } from '../../../domain/options.js';

export const { W, H, CX, CY } = ROP2_TITLE_LCD; // 240 / 400 / 120 / 200 (DM_Initialize 0x37de8)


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
export function resolveNetManageBodyColor(netState, inherited, policy) {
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
export function resolveNetManageCentreWidth(line, policy, netState) {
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
export function requirePlan(cond, msg) {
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
export function selRectOp(x, y, w, h, anchor, selected) {
  return Object.freeze({ kind: 'sel-rect', x, y, w, h, anchor, selected, colors: ROP2_SEL_RECT_COLORS, alphaPct: 100 }); // drawMenuSelRect @0x62e94 alpha PERCENT 0x64 = 100%
}


/**
 * @param {string} surface
 * @param {{ inGame?: boolean, tab?: number, subTitle?: any, cell?: number }} opts
 * @returns {any[]}
 */
export function leafHeadOps(surface, opts = {}) {
  const { inGame = true, tab = 0, subTitle = null, cell = 0 } = opts;
  /** @type {any[]} */ const ops = [
    Object.freeze({ kind: 'menu-backdrop', surface }),                        // GameMenu_drawBack @0x47fd4 (host: menu.js covers)
    Object.freeze({ kind: 'leaf-head', surface, inGame: !!inGame, tab, subTitle, cell }), // GameMenu_drawSubMenuTitle @0x46e28: GM_T action=_gameMenu[0] in game; M_SUB action=_iSubTitleIndex out of game; NOTHING when _iSubTitleIndex==-1
  ];
  if (inGame) ops.push(Object.freeze({ kind: 'leaf-strip', surface, tab }));  // GameMenu_drawUpSel @0x47de0 — gated on _bInGame != 0
  return ops;
}


export const CANCEL_OP = Object.freeze({ kind: 'cancel-band' }); // GameMenu_drawCancel @0x4738c (host painter)


/* --------------------------------------------------------------- validate */

/** Numeric art contract (public/assets2/manifest.json records — rasters are
 *  NEVER opened; these are the manifest width/height numbers): CMENU child 4
 *  6x7, 16/17 9x14, 23/24 5x7. */
export const ROP2_SECONDARY_ART_SIZES = Object.freeze({
  CMENU: Object.freeze({ 4: Object.freeze([6, 7]), 16: Object.freeze([9, 14]), 17: Object.freeze([9, 14]), 23: Object.freeze([5, 7]), 24: Object.freeze([5, 7]) }),
});
