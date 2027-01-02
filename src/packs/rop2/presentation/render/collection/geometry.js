// @ts-check
/* RoP2 collection — split module: geometry.js. See ../collection.js facade for the full native-source notes. */

import { ROP2_TITLE_LCD } from '../title.js';
/** Hub section order (adapter order; native select sends cursor 0 → EndMenu,
 *  1 → CharMenu, 2 → KeywordMenu — see ROP2_COLLECTION_SELECT). */
export const ROP2_COLLECTION_SECTIONS = Object.freeze(['chars', 'keywords', 'endings']);

/* Native select routing: Collection_select @0x7442c beq/cmp chain
 *  (mov r2,#9 @0x74460 / #8 @0x74484 / #7 @0x744a0). */
export const ROP2_COLLECTION_SELECT = Object.freeze([
  Object.freeze({ cursor: 0, state: 9, menu: 'endmenu' }),
  Object.freeze({ cursor: 1, state: 7, menu: 'char' }),
  Object.freeze({ cursor: 2, state: 8, menu: 'keyword' }),
]);

/* Main-view row geometry (Collection_Render @0x744c0 + checkTouchPoint
 *  @0x73ba4 share the consts 0x24/0x19/0x90/0x84/0x10). */
export const ROP2_COLLECTION_MAIN = Object.freeze({
  count: 3,
  y0: 236, // CY+36: add sl,sl,#0x24 @0x74610 (touch: add r6,r6,#0x24 @0x73c34)
  step: 25, // add sl,sl,#0x19 @0x746d0 (touch: add r6,r6,#0x19 @0x73cac)
  rowYs: Object.freeze([236, 261, 286]),
  rect: Object.freeze({
    centreX: 120, // ldrsh r0,[r4,#0x48] @0x7463c (CX)
    w: 144, // selected width (see wSelected)
    wSelected: 144, // moveq r2,#0x90 @0x7464c
    wUnselected: 132, // movne r2,#0x84 @0x74648
    h: 16, // mov r3,#0x10 @0x74664
    anchor: 0x11, // mov ip,#0x11 @0x7466c
  }),
  text: Object.freeze({
    x: 120, dy: 3, mode: 'center', // add r2,r6,#3 @0x746b0, centred
    colorSelected: '#ffffff', // mvneq r8,#0xff000000 @0x74644 (white on eq)
    colorUnselected: '#4c4c4c', // literal 0x4c4c4c @0x7490c (grey on neq)
  }),
  zone: Object.freeze({
    x: 48, // selected x (see xSelected)
    xSelected: 48, // moveq r3,#0x48 @0x73c54 (CX-72)
    xUnselected: 54, // movne r3,#0x42 @0x73c58 (CX-66)
    w: 144, // selected w (see wSelected)
    wSelected: 144, // moveq ip,#0x90 @0x73c68
    wUnselected: 132, // movne ip,#0x84 @0x73c6c
    h: 16, // mov ip,#0x10 @0x73c84 (inclusive isPointInZone @0x5ba4c)
  }),
});

/* Percent header: sprintf "%s %d%s" (rodata @0x86698) of Text(4,13)
 *  (@0x7453c) + compPercent byte + Text(4,18) (@0x74548), centred mode 1 at
 *  (CX, CY-0x3a=142) (@0x74598), framed (38,137,164,20)
 *  (x=CX-0x52 @0x74500, y=CY-0x3f @0x74508, w=0xa4 @0x744f0, h=0x14 @0x74514). */
export const ROP2_COLLECTION_HEADER = Object.freeze({
  fmt: '%s %d%s',
  y: 142,
  color: '#fdff9a', // HF_SetColor(0xfe0000-0x66) @0x74530/0x74534
  bankIds: Object.freeze([13, 18]),
  frame: Object.freeze({ x: 38, y: 137, w: 164, h: 20 }),
});

/* List-state popup band (0,171,240,53) style 1 alpha 0x50
 *  (drawPopupFrame_XYWH @0x745e0: r1=CY-0x1d @0x745c8, r3=0x35 @0x745d0,
 *  w=[ctx+0x4c]=240); msg colour 0xb2c899 (@0x74904) at y=CY-0x10=184
 *  (@0x745f0). */
export const ROP2_COLLECTION_POPUP = Object.freeze({
  band: Object.freeze({ x: 0, y: 171, w: 240, h: 53, style: 1, alphaPct: 0x50 }), // stack {1, 0x50} @0x745e0
  msgY: 184,
  msgColor: 0xb2c899,
  msgCss: '#b2c899',
});

/** Row text colours (see ROP2_COLLECTION_MAIN.text). */

/* EndMenu (S=9) icon grid: setMenu(4,8,30) (@0x734c8/@0x734cc/@0x734d4) +
 *  setPage(32) (@0x734e0) = one page, all 30 cells at once. */
export const ROP2_COLLECTION_ENDMENU = Object.freeze({
  cols: 8,
  rows: 4,
  total: 30, // mov r3,#0x1e @0x734d4; every reader stops at 30 (cmp #0x1e @0x40274)
  pageSize: 32, // mov r1,#0x20 @0x734e0 → pageCount 1
  x0: 26, // sub r5,r5,#0x5e @0x73708 (CX-94)
  y0: 167, // sub r2,r2,#0x21 @0x736c0 (CY-33)
  pitchX: 24, // add r5,r5,#0x18 @0x73784 (touch: mov r3,#0x18 @0x73484)
  pitchY: 23, // add r2,r2,#0x17 @0x737c4 (touch: mov ip,#0x17 @0x7345c)
  cell: 21, // mov r1,#0x15 @0x73514 + mov r2,r1 @0x73518 (21x21)
  header: Object.freeze({
    bankIds: Object.freeze([13, 21]), // mov r1,#0xd @0x739b8 / #0x15 @0x739c4
    fmt: '%s %d%s%d', // rodata @0x85e48 (same slot as the char/kw hub headers)
    total: 30, // mov ip,#0x1e @0x739ec
    y: 142, // sub r7,r7,#0x3a @0x73a1c
    color: '#fdff9a', // HF_SetColor(0xfe0000-0x66) @0x739ac/0x739b0
    frame: Object.freeze({ x: 38, y: 137, w: 164, h: 20 }),
  }),
  lockedLabel: Object.freeze({ bank: 4, id: 20 }), // mov r0,#4 @0x7391c / mov r1,#0x14 @0x73920
  scrollbar: Object.freeze({ x: 222, y: 160, len: 89 }), // add #0x66 @0x737f4 / sub #0x28 @0x737f8 / mov #0x59 @0x73810 — drawn ONLY when pageCount > 1 (cmp #1 @0x737e4), so NEVER for the 30-cell single page
  footer: Object.freeze({
    dscY: 346, // sub r5,r5,#0x36 @0x7384c (drawItemDscBox)
    // Edge box: the SAME native call as the keyword footer (drawEdgeDrawBox on
    // CX=120, w=0x88, h=0x12, anchor 0x11 @0x73878-8c) — the leaf const is
    // reused, never re-derived. y=277 titleY=281 subjectY=355 as pinned below.
    titleY: 281, // box y + 4 @0x738d0
    subjectY: 355, // dscY + getDscTextYMargin()=9 @0x6125c
  }),
  // Per-cell art is KeywordMenu_drawIcon @0x59b18 driven by the SWITCH VALUE
  // (moveq r0,#3 @0x7376c / movne r0,#0 @0x73770 feed drawIcon's r0, NOT an art
  // child): sw0 → GMEM-0 dot @cell+(4,6) (@0x59bd4); sw3 → roundRect bg +
  // CMENU 15 (@0x59c9c table, selected or not) + cursor CMENU 4 @cell+(-4,-1)
  // when selected (@0x59cf4). Endings never badge (badge needs sw==2).
  cellSwitch: Object.freeze({ open: 3, locked: 0 }),
});

/* Shared KeywordDsc/EndDsc page-text furniture (KeywordDscMenu_drawBg
 *  @0x58ff8 family; EndDsc re-cites identical words @0x731a8/@0x731b4/
 *  @0x731c8/@0x731cc). */
/* CharMenu hub header (CharMenu_Render @0x2fd80 branch, _bInGame==0 only):
 *  round frame (38,130,164,20) (x=CX-0x52 @0x2fda4, y=CY-0x4a @0x2fdac,
 *  w=0xa4 @0x2fd90, h=0x14 @0x2fd94) + sprintk "%s %d%s%d" (rodata @0x85e48)
 *  of Text(4,13) (@0x2fddc) + getOpenProfileAllCnt (@0x2fdfc) + Text(4,21)
 *  (@0x2fde8) + total 90 (mov ip,#0x5a @0x2fe18), centred at (CX, CY-0x45=131)
 *  (@0x2fe40) in 0xFDFF9A (@0x2fdd0/0x2fdd4). */
export const ROP2_COLLECTION_CHAR_HEADER = Object.freeze({
  fmt: '%s %d%s%d',
  y: 131,
  color: '#fdff9a',
  bankIds: Object.freeze([13, 21]),
  total: 90,
  frame: Object.freeze({ x: 38, y: 126, w: 164, h: 20 }), // sub r1,r1,#0x4a @0x2fdac (CY-74 = 126)
});

export const ROP2_COLLECTION_DSC = Object.freeze({
  frame: Object.freeze({ x: 0, y: 137, w: 240, h: 196, style: 1, alphaPct: 0x3c }), // drawPopupFrame_XYWH @0x59044 (0, CY-0x3f, W, 0xc4, style 1, alpha 0x3c) — the style-1 band table, shared with the menu leaf's dsc popup-frame (menu.js keywordDscLeafDraws)
  arrows: Object.freeze({
    left: Object.freeze({ child: 21, x: 25, y: 155 }), // @0x590a8
    right: Object.freeze({ child: 22, x: 180, y: 155 }), // @0x591e0
  }),
  divider: Object.freeze({ x: 15, y: 205, w: 210, h: 1, rgb: '#4c4c4c' }), // FillRectRGB @0x59218 (155+0x32)
  titleY: 191, // sub r7,r7,#9 @0x73278 (CY-9)
  subjectDy: 25, // add r6,r6,#0x19 @0x732f0
  // initPageText rects from the select* arg arithmetic on the LCD struct
  // (slot 0x8c554, PROVEN for EndDsc): body (CX-0x5e, CY+0x19, 0xbc, 0x5e) =
  // (26,225,188,94), 6 lines; scroll (CX+0x60, CY+0x18, 0x59) = (216,224,89).
  // KeywordDsc/CharDsc run IDENTICAL words (selectKeyword @0x58f3c-94,
  // selectInfo @0x2e7b8+) on a ctx-shaped struct on the fixed 240x400 LCD.
  body: Object.freeze({ x: 26, y: 225, w: 188, h: 94, lines: 6 }),
  scrollbar: Object.freeze({ x: 216, y: 224, len: 89 }),
  scrollLen: 89,
  pageLines: 6,
  lockedLabel: Object.freeze({ bank: 4, id: 20 }), // mov #0x14 @0x73294 / mov #4 @0x73298
});

/* Subtitle tap zone shared by every child/detail touch handler
 *  (GameMenu_selectSubTitle @0x45d58: x0=0, y0=CY-0x5e=106, w=W=240, h=0x10).
 *  A hit synthesises CLR (back). Hub MAIN never tests it. */
export const ROP2_SUBTITLE_ZONE = Object.freeze({ x: 0, y: 106, w: 240, h: 16 });

/* Detail touch zones (KeywordDsc_checkTouchPoint @0x58dd4 order, shared by
 *  EndDsc/CharDsc): touchPageText @0x61e60 (body → page+1; scroll-up zone →
 *  page-1; scroll-down zone → page+1; only when pages > 1), then
 *  selectLeftRight @0x58d0c (20x20 arrow zones → prev/next ENTRY), then the
 *  subtitle zone (back). Body wins overlaps (tested first). */
const ROP2_DETAIL_TOUCH = Object.freeze({
  arrowL: Object.freeze({ x: 19, y: 151, w: 20, h: 20 }), // sub CX-0x65 @0x58d2c → synth -3 (prev entry)
  arrowR: Object.freeze({ x: 210, y: 151, w: 20, h: 20 }), // add CX+0x5a @0x58d68 → synth -4 (next entry)
  scrollUp: Object.freeze({ x: 212, y: 215, w: 10, h: 20 }), // (scrollX-4, scrollY-9) @0x61f30 → keyPageText(0x32)
  scrollDown: Object.freeze({ x: 212, y: 302, w: 10, h: 20 }), // (scrollX-4, scrollY+len-11) @0x61f6c → keyPageText(0x38)
});

/* Keyword-list hub header (KeywordMenu_Render @0x5a954 hub arm, mode byte 0):
 *  solid fill + centred "%s %d%s%d" count/165 at y145 — NO frame (unlike the
 *  other hub headers). Paints BEFORE drawBg (strip/grid paint over the fill). */
export const ROP2_KW_HUB_HEADER = Object.freeze({
  fill: Object.freeze({ x: 80, y: 140, w: 84, h: 20, rgb: '#7b7e6e' }), // FillRectRGB(CX-0x28, CY-0x3c, 0x54, 0x14, 0x7b7e6e)
  textY: 145, // sub r5,r5,#0x37 @0x5a920
  color: '#fdff9a',
  fmt: '%s %d%s%d',
  bankIds: Object.freeze([13, 21]),
  total: 165,
});

/* Reward popup S=1/2/3 (Collection_Render @0x74700 arm): frame + item icon +
 *  item name + Text(4,31) + down arrow. Paints OVER the list rows. */
export const ROP2_REWARD_POPUP = Object.freeze({
  frame: Object.freeze({ x: 0, y: 150, w: 240, h: 50, style: 1, alphaPct: 0x50 }), // CY-0x32 / 0x32 @0x74700
  icon: Object.freeze({ x: 77, y: 169, anchor: 0x12 }), // CX-0x2b @0x74758 / frameY+0x13 @0x74798; ItemData_DrawItemIcon @0x56794 draws centre-anchored (mov ip,#0x12 @0x567c0)
  name: Object.freeze({ x: 100, y: 161, color: '#e8ad4a' }), // CX-0x14 @0x747cc / frameY+0xb @0x747a0; 0xe8ad4a @0x747c4
  line: Object.freeze({ x: 100, y: 177, bank: 4, id: 31, color: '#ffffff' }), // CX-0x14 @0x747dc / frameY+0x1b @0x747e0 ("아이템 입수")
  arrow: Object.freeze({ x: 187, y: 186, bank: 'GUI', baseChild: 13, glowChild: 14, glowDx: 4, anchor: 9, blinkMod: 10, blinkVisibleMax: 4 }), // EventMgr_drawDnArrow(187, 186) @0x7483c-0x7484c
});

/* Text popup S=4/5 (Collection_Render @0x7483c arm): frame + Text(0,14/15)
 *  (bank 0 = t/T_SYS: "저장중"/"저장완료") centred white at (120,192). */
export const ROP2_TEXT_POPUP = Object.freeze({
  frame: Object.freeze({ x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 0x50 }), // CY-0x17 / 0x28 @0x74848
  text: Object.freeze({ x: 120, y: 192, bank: 0, ids: Object.freeze({ 4: 14, 5: 15 }) }), // frameY+20-(HEIGHT_HAN>>1) = 177+20-5 = 192 @0x748c4-0x748e4
});

/* Hub main popup message: Text(4,14) split on ';' into two centred lines at
 *  y184 (+16/line — HF_DrawItemTextAnchorH2 @0x544b8 line advance is HEIGHT_HAN + 5 = 16),
 *  colour 0xb2c899. ALWAYS painted in list states (set once at open). */
const ROP2_MAIN_MSG = Object.freeze({ x: 120, y: 184, step: 16, color: '#b2c899' });

/* ------------------------------------------------------------------ */
/* LEGACY shims: NO native counterpart (sibling HOLE pin in            */
/* tests/keyword-collection-faithful.test.js:286 cites these exact     */
/* values). Not used by any live flow.                                 */
/* ------------------------------------------------------------------ */

/** LEGACY gallery pages (INVENTED — native lists 3 rows, no paging). */
export const ROP2_COLLECTION_GALLERY = Object.freeze({
  rowsPerPage: 8,
  y0: 132,
  step: 28,
  rect: Object.freeze({ centreX: 120, w: 168, h: 18, anchor: 0x11 }),
  text: Object.freeze({ x: 120, dy: 4, mode: 'center' }),
  zone: Object.freeze({ x: 36, w: 168, h: 18 }),
});

/** LEGACY bottom close band (INVENTED — native close is CLR-key only). */
export const ROP2_COLLECTION_CLOSE_ZONE = Object.freeze({
  x: 0, y: ROP2_TITLE_LCD.H - 9, w: ROP2_TITLE_LCD.W, h: 9,
});

export { ROP2_DETAIL_TOUCH, ROP2_MAIN_MSG };
