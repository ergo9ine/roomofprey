// @ts-check
/* RoP2 (game pack 2) COLLECTION HUB draw-plan — pure geometry + ordered draw
 *  ops; no DOM, no state ownership, no host wiring. The hub is the out-of-game
 *  Collection screen the start menu reaches through its row-3 target
 *  (`StartMenu_selectStartMenu @0x75070` case 3 → Collection).
 *
 *  Native shell (every word cited in tests/rop2-collection-faithful.test.js
 *  and tests/rop2-hub-children-faithful.test.js):
 *  `Collection_OnMsgOpen @0x742b8` / `Collection_Render @0x744c0` /
 *  `Collection_KeyPressed @0x751e0` / `Collection_checkTouchPoint @0x73ba4` /
 *  `Collection_select @0x7442c` (cursor 0 → EndMenu S=9, 1 → CharMenu S=7,
 *  2 → KeywordMenu S=8) / `Collection_Proc @0x7491c` (delivers 130/131/132) /
 *  `EndMenu_* @0x73424..0x7442c` / `EndDscMenu_* @0x73144..0x73624` /
 *  `CharMenu_* @0x2fe8c..` / `KeywordDscMenu_* @0x58dd4..`.
 *
 *  NATIVE views (this is the whole surface — nothing else exists):
 *  'main'    — 3-row section menu (S=0): rows y 236/261/286 (y0 = CY+36
 *              @0x74610, step 25 @0x746d0, bound 3 @0x746c4), rect w 144
 *              selected / 132 unselected (@0x7464c/@0x74648), h 16 (@0x74664),
 *              anchor 0x11, centreX CX=120; label at y+3 centred (@0x746b0);
 *              text selected 0x4c4c4c (@0x7490c) / unselected white
 *              (@0x74644); percent header sprintf "%s %d%s" (@0x86698) at
 *              (CX, CY-58=142) (@0x74598) with frame (38,137,164,20)
 *              (@0x74500/@0x74508/@0x744f0/@0x74514); list popup band
 *              (0,171,240,53) (@0x745c8/@0x745d0) with msg colour 0xb2c899
 *              (@0x74904) at y CY-16=184 (@0x745f0). No paging, no close band
 *              (close is CLR-key only → StartMenu; cancel is ART only @0x746e0).
 *  'endmenu' — EndMenu (S=9): 8-col x 4-row ICON grid, setMenu(4,8,30)
 *              (@0x734c8/@0x734cc/@0x734d4) + setPage(32) (@0x734e0) = ONE
 *              page holding all 30 cells; origin x0=CX-94=26 (@0x73708),
 *              y0=CY-33=167 (@0x736c0), pitchX 24 (@0x73784), pitchY 23
 *              (@0x737c4), cell 21x21 (@0x73514/@0x73518, pitch re-cited
 *              @0x73520/@0x73524); per-cell `getSwitchEnd @0x40208` feeds
 *              drawIcon's SWITCH value 3/0 (@0x7376c/@0x73770): locked = GMEM
 *              dot, open = roundRect + CMENU 15 + cursor; header "달성도 n/30"
 *              ("%s %d%s%d" @0x85e48) at y142 (@0x73a1c) with frame
 *              (38,137,164,20); selected-cell footer dscBox(346) +
 *              edgeBox(52,277,136,18) + num-title @281 + subject @355
 *              (subject even locked); scrollbar ONLY when pages>1 (@0x737e4
 *              → never here). Touch = subtitle-first, then
 *              ProcessTouchTable(26,167,24,23) (@0x73474-94); subtitle tap
 *              synthesises CLR (mvn #0xf @0x7349c). OK → EndDsc UNGATED
 *              (@0x74404); CLR → hub Collection_OnMsgOpen (@0x74420).
 *  'keyword' — KeywordMenu (S=8): per-type 8x4 grid setMenu(4,8,countAll)
 *              + setPage(32), sw0 dots, tab strip (84+20i,129,16/14,15),
 *              hub header fill (80,140,84,20) + count/165 @145 (no frame),
 *              footer modes, scrollbar iff pages>1; OK UNGATED in hub
 *              (beq @0x5ae04); CLR → hub (KeyClear hub arm @0x594d4).
 *  'profile' — CharInfo page (S=7b): band + CH_%02d portrait (action 22, or
 *              24 for char 0/4 while showHero==0) + labels + fields + 5x2
 *              enabled-only grid 10/page + edgeBox(21,336,117,18) footer;
 *              OK → CharDsc (@0x2fb48), CLR → char list.
 *  'detail'  — KeywordDsc (S=8d) / EndDsc (S=9d) / CharDsc (S=7c): shared
 *              page-text furniture — frame (0,137,240,196) (@0x59044),
 *              arrows (25,155)/(180,155) (@0x590a8/@0x591e0), dots+separator,
 *              divider (15,205,210,1) (@0x59218), title y191 (CY-9 @0x73278),
 *              body (26,225,188,94,6 lines) + scroll (216,224,89)
 *              (initPageText arg arithmetic on the LCD struct, slot 0x8c554);
 *              keyword/profile read-mark 2→3 on open (@0x40178/@0x40404);
 *              EndDsc has NO mark, adds subject (+25 @0x732f0);
 *              up/down = page ∓1 wrap, left/right = ENTRY step wrap.
 *              The keyword illustration is NOT part of this plan: the
 *              native '0' key (KeywordDscMenu_KeyPressed @0x5afa8: key 0x30,
 *              _keyDscIdx != -1, switch non-zero via 0x40120 → bl
 *              KeywordDscMenu_loadKeywordImg @0x5afec/0x593b8, _isKeyImgShow=1
 *              @0x5aff4) and its overlay (KeywordDscMenu_Render @0x59984:
 *              PERCENT-80 wash, ic/IMG_CU_%02d centred, 3px 0x262e21 frame;
 *              '0'-hint CMENU 11/12|13 after drawCancel) are owned by the hub
 *              adapter (src/ui/rop2/host/collection-hub.js kwImg /
 *              paintKwImage), painted over this plan; the plan carries no
 *              illustration note.
 *  Char (S=7) mirrors the notebook CharMenu leaf (init @0x2fe8c +
 *  OnMsgOpen @0x2fabc, 1 col x 9 pills, enabled-only rows, OK → CharInfo
 *  profile @0x2f53c) under the hub header (frame + "달성도 n/90" @131) —
 *  the in-game leaf consts in src/render/rop2/menu.js are reused, never
 *  re-derived.
 *
 *  LEGACY shims (kept ONLY so sibling suites that pin the old invention keep
 *  passing — tests/keyword-collection-faithful.test.js HOLE pin): the
 *  8-rows/page text gallery, the bottom close band and the gallery window
 *  math have NO native counterpart and are NOT used by any live flow.
 */

import {
  ROP2_TITLE_LCD,
  pointInZoneRoP2, roP2TapOutcome,
  paintRoP2PopupFrameStyle1, paintRoP2RoundLineRect,
} from './title.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY, paintRoP2MenuSelRect, rop2DscFurniture } from './menu.js';
import { layoutRoP2Text, rop2HfGetWidth } from './text.js';
import { drawSpriteCell, resolveDrawnCell } from './sprite.js';
import { paintWidePartOp } from './effects.js';
import { hasFbBlit, blitRop2Image, blitRop2SpritePart } from './rop2-draw.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmFillRoundRectRGB, rop2MenuFrameEdgeDrawBox, rop2MenuFrameItemDscBox, rop2MenuFrameScrollBar,
} from './prim565.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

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
export const ROP2_COLLECTION_COLORS = Object.freeze({
  selected: 0x4c4c4c,
  selectedCss: '#4c4c4c',
  unselectedCss: '#ffffff',
});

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
export const ROP2_DETAIL_TOUCH = Object.freeze({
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
export const ROP2_MAIN_MSG = Object.freeze({ x: 120, y: 184, step: 16, color: '#b2c899' });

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

/**
 * @param {number} x
 * @param {number} y
 * @param {number} count
 * @returns {number}
 */
export function collectionGalleryRowAt(x, y, count) {
  const n = Math.min(count, ROP2_COLLECTION_GALLERY.rowsPerPage);
  for (let i = 0; i < n; i += 1) {
    if (pointInZoneRoP2(x, y, {
      x: ROP2_COLLECTION_GALLERY.zone.x,
      y: ROP2_COLLECTION_GALLERY.y0 + i * ROP2_COLLECTION_GALLERY.step,
      w: ROP2_COLLECTION_GALLERY.zone.w,
      h: ROP2_COLLECTION_GALLERY.zone.h,
    })) return i;
  }
  return -1;
}

/** LEGACY page window (INVENTED — native EndMenu shows all 30 at once). */
/**
 * @param {number} cursor
 * @param {number} total
 * @returns {{page:number,pages:number,start:number,per:number}}
 */
export function collectionGalleryWindow(cursor, total) {
  const per = ROP2_COLLECTION_GALLERY.rowsPerPage;
  const page = Math.floor(cursor / per);
  const start = page * per;
  const pages = Math.max(1, Math.ceil(total / per));
  return Object.freeze({ page, pages, start, per });
}

/* ------------------------------------------------------------------ */
/* NATIVE hit tests                                                    */
/* ------------------------------------------------------------------ */

/* Hub row scan (@0x73c04): y=236+25i, x/w selection-dependent, h=16
 *  inclusive (@0x73c8c), scanned first-to-last with last-wins on overlap
 *  (b @0x73cb8 back into the loop); 25 pitch vs 16 height = 9px dead gaps.
 *  `sel` is the current cursor (its row uses the selected zone). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} [sel]
 * @returns {number}
 */
export function collectionMainRowAt(x, y, sel = 0) {
  let hit = -1;
  for (let i = 0; i < ROP2_COLLECTION_MAIN.count; i += 1) {
    const s = i === sel;
    if (pointInZoneRoP2(x, y, {
      x: s ? ROP2_COLLECTION_MAIN.zone.xSelected : ROP2_COLLECTION_MAIN.zone.xUnselected,
      y: ROP2_COLLECTION_MAIN.rowYs[i],
      w: s ? ROP2_COLLECTION_MAIN.zone.wSelected : ROP2_COLLECTION_MAIN.zone.wUnselected,
      h: ROP2_COLLECTION_MAIN.zone.h,
    })) hit = i;
  }
  return hit;
}

/* EndMenu cell hit via ProcessTouchTable(26,167,24,23) (@0x73474-94):
 *  21x21 cells at pitch 24/23, ids row-major, valid 0..29 (30 cells). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function collectionEndCellAt(x, y) {
  const g = ROP2_COLLECTION_ENDMENU;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  const col = Math.floor((x - g.x0) / g.pitchX);
  const row = Math.floor((y - g.y0) / g.pitchY);
  if (col < 0 || col >= g.cols || row < 0 || row >= g.rows) return -1;
  const dx = (x - g.x0) - col * g.pitchX;
  const dy = (y - g.y0) - row * g.pitchY;
  if (dx > g.cell || dy > g.cell) return -1; // pitch gutters (pitch 24/23 vs cell 21)
  const id = row * g.cols + col;
  return id < g.total ? id : -1; // grid capacity 32, population 30
}

/* Subtitle tap (GameMenu_selectSubTitle @0x45d58): (0,106,240,16) → back.
 *  Tested by every child/detail touch handler; never by hub main. */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function collectionSubtitleTap(x, y) {
  return pointInZoneRoP2(x, y, ROP2_SUBTITLE_ZONE);
}

/* Paged grid cell hit (ProcessTouchTable @0x618d8 shape): 21x21 icon cells
 *  at (x0,y0) pitch 24/23, `cols` columns, `perPage` entries per page, `total`
 *  entries overall. Taps on pitch gutters, past the page, or on empty
 *  last-page slots return -1 (the bounds arms @0x61a44-90); otherwise the
 *  GLOBAL entry index (pageStart + row*cols + col). Two-tap activate
 *  (same-cell re-tap synthesises OK @0x61ad8) is the adapter's job. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} grid
 * @param {number} grid.x0
 * @param {number} grid.y0
 * @param {number} grid.cols
 * @param {number} grid.perPage
 * @param {number} grid.total
 * @param {number} [grid.page]
 * @returns {number}
 */
export function collectionGridCellAt(x, y, {
  x0, y0, cols, perPage, total, page = 0,
} = /** @type {any} */ ({})) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  if (!Number.isInteger(cols) || cols <= 0 || !Number.isInteger(perPage) || perPage <= 0) return -1;
  if (!Number.isInteger(total) || total < 0 || !Number.isInteger(page) || page < 0) return -1;
  const col = Math.floor((x - x0) / 24);
  const row = Math.floor((y - y0) / 23);
  if (col < 0 || col >= cols || row < 0) return -1;
  const dx = (x - x0) - col * 24;
  const dy = (y - y0) - row * 23;
  if (dx > 21 || dy > 21) return -1;
  const onPage = row * cols + col;
  if (onPage >= perPage) return -1;
  const global = page * perPage + onPage;
  return global < total ? global : -1;
}

/** Keyword-list cell: 8-col paged grid (26,167,32/page) over the type total. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} opts
 * @param {number} opts.total
 * @param {number} [opts.page]
 * @returns {number}
 */
export function collectionKeywordCellAt(x, y, { total, page = 0 } = /** @type {any} */ ({})) {
  const g = ROP2_MENU_GEOMETRY.keyword.cells;
  const leaf = ROP2_LEAF_GEOMETRY.keyword;
  return collectionGridCellAt(x, y, {
    x0: g.x0, y0: g.y0, cols: leaf.cols, perPage: leaf.perPage,
    total: Number.isInteger(total) ? total : 0, page,
  });
}

/** Profile-grid cell: 5-col paged grid (21,248,10/page) over the enabled ids. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} opts
 * @param {number} opts.total
 * @param {number} [opts.page]
 * @returns {number}
 */
export function collectionProfileCellAt(x, y, { total, page = 0 } = /** @type {any} */ ({})) {
  const g = ROP2_LEAF_GEOMETRY.profile.grid;
  return collectionGridCellAt(x, y, {
    x0: g.x0, y0: g.y0, cols: g.cols, perPage: g.perPage,
    total: Number.isInteger(total) ? total : 0, page,
  });
}

/* Detail tap routing (KeywordDsc_checkTouchPoint @0x58dd4 order, shared by
 *  EndDsc @0x73394 / CharDsc @0x2e738): when pages > 1 the body rect pages
 *  down, the scroll-up zone pages up and the scroll-down zone pages down
 *  (touchPageText @0x61e60, body first); then the 20x20 arrow zones step the
 *  ENTRY (selectLeftRight @0x58d0c, live even on one page); then the subtitle
 *  zone backs out. Returns 'page-down' | 'page-up' | 'prev-entry' |
 *  'next-entry' | 'back' | 'none'. */
/**
 * @param {number} x
 * @param {number} y
 * @param {{pages?:number}} [opts]
 * @returns {string}
 */
export function collectionDetailTouch(x, y, { pages = 1 } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 'none';
  const t = ROP2_DETAIL_TOUCH;
  const body = ROP2_COLLECTION_DSC.body;
  if (pages > 1) {
    if (pointInZoneRoP2(x, y, { x: body.x, y: body.y, w: body.w, h: body.h })) return 'page-down';
    if (pointInZoneRoP2(x, y, t.scrollUp)) return 'page-up';
    if (pointInZoneRoP2(x, y, t.scrollDown)) return 'page-down';
  }
  if (pointInZoneRoP2(x, y, t.arrowL)) return 'prev-entry';
  if (pointInZoneRoP2(x, y, t.arrowR)) return 'next-entry';
  if (collectionSubtitleTap(x, y)) return 'back';
  // MenuFrame_selectClear @0x61c28: bottom strip (0,391,240,9) or corner (190,370,50,30)
  if ((x >= 0 && x <= 240 && y >= 391 && y <= 400) || (x >= 190 && x <= 240 && y >= 370 && y <= 400)) return 'back';
  return 'none';
}

/* CharInfo portrait action (CharInfoMenu_drawBg @0x2ee84): 22 normally;
 *  23 when in-game AND getSwitchChar==2 (never in the hub: the mode byte is
 *  0 → 22 unconditionally @0x2eed4); 24 for char 0/4 while
 *  getSwitchShowHero==0 (@0x2f3fc). `showHero` is either the per-char byte (0 or 1)
 *  or the combined u16 game.showHero (GameData_getSwitchShowHero @0x40be8). */
/**
 * @param {number} charId
 * @param {{showHero?:number|boolean}} [opts]
 * @returns {number}
 */
export function collectionPortraitAction(charId, { showHero = 1 } = {}) {
  let val = showHero;
  if (typeof val === 'number' && val > 1) {
    val = charId === 0 ? (val & 0xff) : charId === 4 ? ((val >>> 8) & 0xff) : 1;
  }
  if ((charId === 0 || charId === 4) && (val === 0 || val === false)) return 24;
  return ROP2_LEAF_GEOMETRY.profile.portrait.actionNormal;
}

/**
 * Keyword cell background colour (0x59b4c..0x59bc0 colour table).
 * @param {any} kw ROP2_LEAF_GEOMETRY.keyword
 * @param {boolean} selected
 * @param {boolean} sameRoom
 * @param {boolean} gridFocus
 * @returns {string}
 */
function collectionGridCellRgb(kw, selected, sameRoom, gridFocus) {
  if (!gridFocus) {
    if (sameRoom) return kw.colors.stripSame;
    return kw.colors.stripNormal;
  }
  if (sameRoom) {
    if (selected) return kw.colors.gridSelSame;
    return kw.colors.gridSame;
  }
  if (selected) return kw.colors.gridSel;
  return kw.colors.gridNormal;
}

/**
 * Appends the per-cell ops for one opts record (see the exported wrapper).
 * @param {{x:number,y:number,sw:number,selected:boolean,sameRoom:boolean,gridFocus:boolean,out:CollectionDrawOp[]}} o
 * @returns {void}
 */
function pushCollectionGridCellDraws(o) {
  const { x, y, sw, selected, sameRoom, gridFocus, out } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const rgb = collectionGridCellRgb(kw, selected, sameRoom, gridFocus);
  out.push({ kind: 'kw-rect', x: x + kw.rect.dx, y: y + kw.rect.dy, size: kw.rect.size, radius: kw.rect.radius, alphaPct: kw.rect.alphaPct, rgb });
  if (sw === 0) {
    out.push({ kind: 'kw-icon', bank: kw.icons.unacquired.bank, child: kw.icons.unacquired.child, x: x + kw.icons.unacquired.dx, y: y + kw.icons.unacquired.dy, anchor: 9 });
  } else {
    // KeywordMenu_drawIcon @0x59bc4: when gridFocus == 0, every nonzero switch uses CMENU 14
    /** @type {number} */ let child = kw.icons.childOther;
    if (!gridFocus) child = 14;
    else if (selected) child = kw.icons.childSelected;
    else if (sw === 1) child = kw.icons.childSw1;
    out.push({ kind: 'kw-icon', bank: 'CMENU', child, x, y, anchor: 9 });
  }
  if (sw === 2) {
    // 0x59c04..0x59c2c: badge 9 if selected & gridFocus, else badge 10
    const badge = (gridFocus && selected) ? kw.icons.badgeSel : kw.icons.badgeNormal;
    out.push({ kind: 'kw-badge', bank: 'CMENU', child: badge, x: x + kw.icons.badgeDx, y: y + kw.icons.badgeDy, anchor: 9 });
  }
  if (selected && gridFocus) out.push({ kind: 'kw-cursor', bank: 'CMENU', child: kw.icons.cursor, x: x + kw.icons.cursorDx, y: y + kw.icons.cursorDy, anchor: 9 });
}

/* KeywordMenu_drawIcon @0x59b18 per-cell art (mirrors menu.js
 *  keywordCellArt EXACTLY — same consts, same op shapes): roundRect bg tinted
 *  by sameRoom/selection/focus, GMEM-0 dot for sw0, CMENU 14/15 otherwise,
 *  CMENU 9/10 badge for sw2, CMENU-4 cursor when selected+gridFocus. Appends
 *  to `out`; `sw` is the native switch value (endings pass 3/0). */
/**
 * @param {...any} args (x, y, sw, selected, sameRoom, gridFocus, out)
 *   positionally, or one opts object {x, y, sw, selected, sameRoom,
 *   gridFocus, out}
 * @returns {void}
 */
export function collectionGridCellDraws(...args) {
  const o = args.length === 1 && args[0] !== null && typeof args[0] === 'object'
    ? args[0]
    : { x: args[0], y: args[1], sw: args[2], selected: args[3], sameRoom: args[4], gridFocus: args[5], out: args[6] };
  pushCollectionGridCellDraws(o);
}

export { roP2TapOutcome };

/**
 * @param {any} cond
 * @param {string} msg
 * @returns {void}
 */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 collection plan: ${msg}`);
}

/* Compose the "%s %d%s" header (@0x86698) from a label + percent. */
/**
 * @param {string} label
 * @param {number|null|undefined} [percent]
 * @returns {string}
 */
export function collectionHeaderText(label, percent) {
  if (percent === null || percent === undefined) return String(label);
  return `${label} ${percent}%`;
}

/*
 * Native draw plans. Views: 'main' (S=0..5 hub), 'endmenu' (S=9 icon grid),
 * 'keyword' (S=8 tabbed list), 'char' (S=7 pills — hub header + notebook
 * leaf rows), 'profile' (S=7b CharInfo page),
 * 'detail' (S=8d/9d/7c paged dsc, kind 'keyword'|'end'|'profile'), 'gallery'
 * (LEGACY — the invented text gallery, kept for sibling pins only).
 *
 * main: { heading, rows[3], sel, percent, popup, popupState, reward,
 *   popupText } — heading is the Text(4,13) label; rows are the 3 section
 *   labels (Text(4,15/16/17) order); popup is Text(4,14) with ';' line splits
 *   (may be ''); popupState 1/2/3 paints the reward popup (reward =
 *   { iconIdx, name, line }), 4/5 the text popup (popupText = Text(0,14/15)).
 * endmenu: { heading, cells[30], sel, openTotal } — cells are
 *   { open: bool, title: string, subject: string, sameRoom: bool } (open =
 *   getSwitchEnd bit @0x40208 feeds drawIcon's switch 3/0); sel is the cursor.
 * keyword: { cat, sel, gridFocus, content, kwSwitch, mapIndex, openTotal } —
 *   mirrors menu.js keywordLeafDraws (same consts/shapes) + the hub header
 *   (fill + count/165 text, no frame).
 * profile: { charId, sel, content, profileSwitch, charAction, tick } —
 *   mirrors menu.js profileLeafDraws (band + portrait + labels + fields +
 *   5x2 enabled-only grid + footer).
 * detail: { detail: { number, title, subject, body, sw }, dscKind, page,
 *   pages, labels } — labels resolves the locked lines per kind; sw is the
 *   native switch (keyword 0/1/2+, end 0/1, profile any — CharDsc is ungated).
 */
/** Room title line + category line shared by the keyword '?' and panel footer
 *  modes (mirrors menu.js pushKeywordFooterLines EXACTLY: room centred
 *  0xCEA35D/0x959595 at 355, then white T_GM[25+type] at 371). */
/**
 * @param {{draws:CollectionDrawOp[],content:any,footer:any,row:any,map:number,cat:number,bankText:(bank:string,id:number)=>(string|null),tgm:any}} o
 * @returns {void}
 */
function collectionKeywordFooterLines(o) {
  const { draws, content, footer, row, map, cat, bankText, tgm } = o;
  const roomTitle = content?.roomTitleByMap?.get(row.roomIdx)?.name ?? null;
  if (roomTitle) {
    draws.push({
      kind: 'text', text: roomTitle, x: 120, y: footer.roomY, anchor: 1, mode: 'center',
      color: row.roomIdx === map ? footer.colors.roomSame : footer.colors.roomOther,
    });
  }
  draws.push({
    kind: 'text', text: bankText('t/T_GM', tgm.catName + cat) ?? '???',
    x: 120, y: footer.catY, anchor: 1, mode: 'center', color: footer.colors.cat,
  });
}

/**
 * @param {{draws:CollectionDrawOp[],content:any,footer:any,row?:any,map:number,cat:number,bankText:(bank:string,id:number)=>(string|null),tgm:any,tmain:any,kwAccess:any,activePolicy:any,ids:number[],clamped:number,getSwitch:(id:number)=>number,gridFocus:boolean,dscY:number}} opts
 * @returns {void}
 */
function collectionKeywordFooterDraws(opts) {
  const {
    draws, content, footer, map, cat, bankText, tgm, tmain,
    kwAccess, activePolicy, ids, clamped, getSwitch, gridFocus, dscY,
  } = opts;
  let accessByte = cat === 3 ? 2 : 0;
  if (typeof kwAccess === 'function') accessByte = kwAccess(cat) ?? 0;
  else if (Array.isArray(kwAccess)) accessByte = kwAccess[cat] ?? 0;
  const zeroAccess = (accessByte | 0) === 0;
  const bypassZeroAccess = zeroAccess
    && applyRoP2Patch(activePolicy, 'ROP2-B20', 'Collection_KeywordMenu_drawBg:bypass-zero-access-byte', { cat });
  if (zeroAccess && !bypassZeroAccess) {
    draws.push({ kind: 'dsc-box', y: dscY });
    return;
  }
  if (!gridFocus) {
    const openCount = ids.reduce((acc, id) => acc + (getSwitch(id) !== 0 ? 1 : 0), 0);
    const text = openCount <= 0
      ? (bankText('t/T_GM', tgm.unknownKeyword) ?? '???')
      : (bankText('t/T_GM', tgm.catName + cat) ?? '???');
    draws.push({ kind: 'dsc-box', y: dscY });
    draws.push({ kind: 'text', text, x: 120, y: dscY + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, anchor: 1, mode: 'center', color: footer.colors.strip, width: 240 });
    return;
  }
  const id = ids[clamped];
  const row = id === undefined ? null : content.keywordById?.get(id) ?? null;
  const sw = row ? getSwitch(id) : 0;
  draws.push({ kind: 'dsc-box', y: dscY });
  if (!row) return;
  if (sw === 1) {
    draws.push({ kind: 'text', text: bankText('t/T_GM', tgm.lockedKeyword) ?? '?', x: 120, y: footer.roomY, anchor: 1, mode: 'center', color: footer.colors.unknown });
    collectionKeywordFooterLines({ draws, content, footer, row, map, cat, bankText, tgm });
    return;
  }
  draws.push({ kind: 'edge-box', ...footer.box });
  if (sw >= 2) draws.push({ kind: 'num-title', number: clamped, text: row.subject ?? '', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: true });
  else draws.push({ kind: 'num-title', number: clamped, text: bankText('t/T_MAINM', tmain.unacquiredKeyword) ?? '???', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: false });
  collectionKeywordFooterLines({ draws, content, footer, row, map, cat, bankText, tgm });
}

/*
 * Reward popup S=1/2/3 / text popup S=4/5 for the hub main view; they paint
 * OVER the rows (the S-dispatch sits after the list loop @0x746f4). */
/**
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o popup fields
 * @returns {void}
 */
function pushCollectionMainPopup(draws, o) {
  const { popupState, reward, popupText, tick } = o;
  if (popupState === 1 || popupState === 2 || popupState === 3) {
    requirePlan(reward && Number.isInteger(reward.iconIdx) && typeof reward.name === 'string', 'reward popup needs its item icon + name');
    const p = ROP2_REWARD_POPUP;
    draws.push({ kind: 'popup-frame', ...p.frame });
    draws.push({ kind: 'slot-icon', bank: 'I', child: reward.iconIdx, x: p.icon.x, y: p.icon.y, anchor: p.icon.anchor });
    draws.push({ kind: 'text', x: p.name.x, y: p.name.y, text: reward.name, color: p.name.color, anchor: 9 });
    draws.push({ kind: 'text', x: p.line.x, y: p.line.y, text: String(reward.line ?? ''), color: '#ffffff', anchor: 9 });
    const blink = ((tick % 10) + 10) % 10;
    if (blink <= 4) {
      draws.push({ kind: 'reward-arrow', bank: 'GUI', child: 14, x: p.arrow.x + 4, y: p.arrow.y, anchor: 9, visible: true, tick });
      draws.push({ kind: 'reward-arrow', bank: 'GUI', child: 13, x: p.arrow.x, y: p.arrow.y, anchor: 9, visible: true, tick });
    }
  } else if (popupState === 4 || popupState === 5) {
    requirePlan(typeof popupText === 'string' && popupText.length > 0, 'text popup needs its bank-0 line');
    const p = ROP2_TEXT_POPUP;
    draws.push({ kind: 'popup-frame', ...p.frame });
    draws.push({ kind: 'text', x: p.text.x, y: p.text.y, text: popupText, color: '#ffffff', mode: 'center', anchor: 1 });
  }
}

/**
 * Hub main view (S=0): percent header, popup band/message, the 3 section
 * rows, then the reward/text popup state.
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionMainDraw(o) {
  const { view, heading, rows, sel, percent, popup, popupState, draws } = o;
  const H = ROP2_COLLECTION_HEADER;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'hub needs its header label (Text bank4 id 13)');
  requirePlan(Array.isArray(rows) && rows.length === ROP2_COLLECTION_MAIN.count, 'hub needs exactly its 3 section rows (never paged)');
  for (const label of rows) {
    requirePlan(typeof label === 'string' && label.length > 0, 'hub rows must be real section strings (empty label refused)');
  }
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < rows.length, `cursor ${sel} outside 3 rows`);
  // Header frame (38,137,164,20) + "%s %d%s" at y142, centred (mode 1).
  draws.push({ kind: 'frame', ...H.frame });
  draws.push({
    kind: 'text', x: 120, y: H.y, text: collectionHeaderText(heading, percent),
    color: H.color, mode: 'center',
  });
  // List-state popup band (0,171,240,53) + Text(4,14) message, ';'-split
  // into two centred lines at y184 (+15/line).
  draws.push({ kind: 'popup-frame', ...ROP2_COLLECTION_POPUP.band });
  if (typeof popup === 'string' && popup.length > 0) {
    const lines = popup.split(';').map((line) => line.trim()).filter((line) => line.length > 0);
    lines.forEach((line, i) => {
      draws.push({
        kind: 'text', x: ROP2_MAIN_MSG.x, y: ROP2_MAIN_MSG.y + ROP2_MAIN_MSG.step * i,
        text: line, color: ROP2_MAIN_MSG.color, mode: 'center', anchor: 1,
      });
    });
  }
  for (let i = 0; i < rows.length; i += 1) {
    const y = ROP2_COLLECTION_MAIN.rowYs[i];
    const s = i === sel;
    draws.push({
      kind: 'sel-rect', x: ROP2_COLLECTION_MAIN.rect.centreX, y,
      w: s ? ROP2_COLLECTION_MAIN.rect.wSelected : ROP2_COLLECTION_MAIN.rect.wUnselected,
      h: ROP2_COLLECTION_MAIN.rect.h, anchor: ROP2_COLLECTION_MAIN.rect.anchor, selected: s,
    });
    draws.push({
      kind: 'text', x: ROP2_COLLECTION_MAIN.text.x, y: y + ROP2_COLLECTION_MAIN.text.dy,
      text: rows[i],
      color: s ? ROP2_COLLECTION_MAIN.text.colorSelected : ROP2_COLLECTION_MAIN.text.colorUnselected,
      mode: 'center',
    });
  }
  pushCollectionMainPopup(draws, o);
  return { kind: 'rop2-collection', view, sel, popupState, draws };
}

/**
 * EndMenu view (S=9): header, the 30-cell icon grid on one page, the
 * selected-cell footer, and the scrollbar iff pages > 1 (never here).
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionEndmenuDraw(o) {
  const { view, heading, cells, sel, openTotal, lockedLabel, draws } = o;
  const g = ROP2_COLLECTION_ENDMENU;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'endmenu needs its header label');
  requirePlan(Array.isArray(cells) && cells.length === g.total, 'endmenu needs exactly its 30 cells on one page (never 32, never paged)');
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < cells.length, `cursor ${sel} outside 30 cells`);
  const open = cells.reduce((/** @type {number} */ n, /** @type {any} */ c) => n + (c && c.open ? 1 : 0), 0);
  const total = openTotal === null || openTotal === undefined ? open : openTotal;
  draws.push({ kind: 'frame', ...g.header.frame });
  draws.push({
    kind: 'text', x: 120, y: g.header.y, text: `${heading} ${total}/${g.header.total}`,
    color: g.header.color, mode: 'center',
  });
  for (let id = 0; id < cells.length; id += 1) {
    const col = id % g.cols;
    const row = Math.floor(id / g.cols);
    const x = g.x0 + col * g.pitchX;
    const y = g.y0 + row * g.pitchY;
    const isOpen = Boolean(cells[id] && cells[id].open);
    // Per-cell art: the getSwitchEnd bit (open/locked) feeds drawIcon's
    // switch value 3/0 (@0x7376c/@0x73770) — dot for locked, CMENU 15 +
    // cursor for open. sameRoom tints the cell bg (drawIcon @0x59b18 reads
    // the room table for the cell id, same routine as keywords).
    const sw = isOpen ? g.cellSwitch.open : g.cellSwitch.locked;
    const before = draws.length;
    collectionGridCellDraws({ x, y, sw, selected: id === sel, sameRoom: Boolean(cells[id] && cells[id].sameRoom), gridFocus: true, out: draws });
    for (let k = before; k < draws.length; k += 1) {
      draws[k].cell = id;
      draws[k].open = isOpen;
    }
  }
  // Selected-cell footer: dscBox(346) + edge box + num-title @281 + subject
  // @355. The locked arm rejoins the SAME furniture (@0x73844) with Text(4,20)
  // as the title — and the subject still draws for locked cells.
  {
    const f = g.footer;
    const cur = cells[sel];
    draws.push({ kind: 'dsc-box', y: f.dscY });
    draws.push({ kind: 'edge-box', ...ROP2_LEAF_GEOMETRY.keyword.footer.box });
    if (cur && !cur.open) {
      draws.push({
        kind: 'num-title', number: sel, text: String(lockedLabel ?? '???'),
        cx: 120, y: f.titleY, color: '#ffffff', catalog: false,
      });
    } else if (cur) {
      draws.push({
        kind: 'num-title', number: sel, text: String(cur.title ?? ''),
        cx: 120, y: f.titleY, color: '#ffffff', catalog: true,
      });
    }
    if (cur && cur.subject) {
      draws.push({
        kind: 'text', x: 120, y: f.subjectY, text: String(cur.subject),
        color: '#959595', mode: 'center', anchor: 1,
      });
    }
  }
  // Scrollbar iff pageCount > 1 (cmp #1 @0x737e4): the 30-cell single page
  // never draws one.
  if (Math.ceil(cells.length / g.pageSize) > 1) {
    draws.push({ kind: 'scrollbar', ...g.scrollbar, total: Math.ceil(cells.length / g.pageSize), cur: Math.floor(sel / g.pageSize) + 1 });
  }
  return { kind: 'rop2-collection', view, sel, draws };
}

/*
 * Char view (S=7): the notebook CharMenu leaf in hub chrome (CharMenu_Render
 * @0x2fd80 hub arm): hub header + 1x9 pills. `cells` are { name, job }
 * roster rows. */
/**
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionCharDraw(o) {
  const { view, heading, cells, sel, openTotal, draws } = o;
  const ch = ROP2_COLLECTION_CHAR_HEADER;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'char needs its hub header text');
  requirePlan(Array.isArray(cells), 'char needs its enabled-only roster');
  // An empty roster is a VALID native state (zero bank: header + no pills,
  // all input dead) — not a refusal. The cursor must be 0 when empty.
  requirePlan(Number.isInteger(sel) && sel >= 0 && (cells.length === 0 ? sel === 0 : sel < cells.length), `cursor ${sel} outside ${cells.length} rows`);
  const g = ROP2_MENU_GEOMETRY.charRows;
  const per = ROP2_LEAF_GEOMETRY.char.perPage;
  const charPage = Math.floor(sel / per);
  const start = charPage * per;
  draws.push({ kind: 'frame', ...ch.frame });
  draws.push({ kind: 'text', x: 120, y: ch.y, text: `${heading} ${openTotal ?? 0}/${ch.total}`, color: ch.color, mode: 'center' });
  const onPage = Math.min(per, Math.max(0, cells.length - start));
  for (let r = 0; r < onPage; r += 1) {
    const global = start + r;
    const y = g.y0 + g.step * r;
    const s = global === sel;
    draws.push({
      kind: 'char-row', x: 120, y, w: s ? g.wSelected : g.wNormal,
      h: g.h, anchor: 0x11, selected: s,
    });
    const row = cells[global];
    if (row) {
      draws.push({ kind: 'char-name', x: g.nameX, y: y + 2, text: String(row.name ?? ''), anchor: 1, color: s ? '#ffffff' : '#888888' });
      draws.push({ kind: 'char-job', x: g.jobX, y: y + 2, text: String(row.job ?? ''), anchor: 1, color: s ? '#ffffff' : '#888888' });
    }
  }
  if (Math.ceil(cells.length / per) > 1) {
    const bar = ROP2_LEAF_GEOMETRY.char.scrollbar;
    draws.push({ kind: 'scrollbar', x: bar.x, y: bar.y, len: bar.len, total: Math.ceil(cells.length / per), cur: charPage + 1 });
  }
  return { kind: 'rop2-collection', view, sel, draws };
}

/*
 * Keyword view (S=8): mirrors menu.js keywordLeafDraws EXACTLY (same consts,
 * same op shapes; the hub lists countAll — the adapter passes isOn=null)
 * with the hub extras FIRST: the hub fill (80,140,84,20) paints before
 * drawBg (@0x5a954 → @0x5a878) and the count/165 header text paints after
 * it (@0x5a8b4, no frame). */
/**
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionKeywordDraw(o) {
  const {
    view, heading, sel, cat, gridFocus, content, kwSwitch, kwAccess, mapIndex,
    openTotal, activePolicy, draws,
  } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const g = ROP2_MENU_GEOMETRY.keyword;
  requirePlan(content && Number.isInteger(cat) && cat >= 0 && cat < 4, 'keyword needs its tab 0..3');
  requirePlan(typeof kwSwitch === 'function', 'keyword needs its live switch reader');
  /** @type {(id:number)=>number} */
  const getSwitch = (id) => {
    const v = kwSwitch(id);
    return Number.isInteger(v) ? v : 0;
  };
  const hh = ROP2_KW_HUB_HEADER;
  draws.push({ kind: 'rect', ...hh.fill });
  const ids = [];
  for (const row of content.keywords || []) {
    if (row.category === cat) ids.push(row.id);
  }
  const total = ids.length;
  const kwPages = Math.max(1, Math.ceil(total / kw.perPage));
  const clamped = Math.max(0, Math.min(Math.max(0, total - 1), sel | 0));
  const kwPage = Math.min(kwPages - 1, Math.floor(clamped / kw.perPage));
  const start = kwPage * kw.perPage;
  const onPage = Math.min(kw.perPage, Math.max(0, total - start));
  const map = Number.isInteger(mapIndex) ? mapIndex : 0;
  for (let i = 0; i < onPage; i += 1) {
    const c = i % kw.cols;
    const r = Math.floor(i / kw.cols);
    const x = g.cells.x0 + c * g.cells.pitchX;
    const y = g.cells.y0 + r * g.cells.pitchY;
    const id = ids[start + i];
    const row = content.keywordById?.get(id);
    if (row === undefined || row === null) continue;
    collectionGridCellDraws({ x, y, sw: getSwitch(id), selected: (start + i) === clamped, sameRoom: row.roomIdx === map, gridFocus, out: draws });
  }
  draws.push({ kind: 'kw-strip-fill', ...kw.strip.fill });
  for (let i = 0; i < g.cats.count; i += 1) {
    const x = kw.strip.x0 + i * kw.strip.step;
    const current = i === cat;
    draws.push({ kind: 'kw-tab', bank: 'CMENU', child: current ? kw.strip.childCurrent : kw.strip.childNormal, x: current ? x - 1 : x, y: kw.strip.y, anchor: kw.strip.anchor });
  }
  if (!gridFocus) {
    draws.push({ kind: 'kw-tab-cursor', bank: 'CMENU', child: kw.icons.cursor, x: kw.strip.x0 + cat * kw.strip.step + kw.strip.cursorDx, y: kw.strip.cursorY, anchor: 9 });
  }
  if (kwPages > 1) draws.push({ kind: 'scrollbar', x: g.scrollbar.x, y: g.scrollbar.y, len: g.scrollbar.len, total: kwPages, cur: kwPage + 1 });
  const footer = kw.footer;
  // KeywordMenu_drawBg @0x5a100..0x5a114: drawItemDscBox(H - 0x36) = 346 —
  // the leaf table carries no y (it read undefined and the box never drew).
  const dscY = ROP2_MENU_GEOMETRY.dscBox.y;
  const tgm = ROP2_MENU_GEOMETRY.tgm;
  const tmain = ROP2_MENU_GEOMETRY.tmainm;
  /** @type {(bank:string,id:number)=>(string|null)} */
  const bankText = (bank, id) => {
    const entries = content.textBanks?.[bank]?.entries;
    return (entries && typeof entries[id] === 'string') ? entries[id] : null;
  };
  // KeywordMenu_drawBg @0x5a118..0x5a14c reads _iKeywordAccessStatus[currentType]
  // even out of game and returns when zero after drawing the footer box.
  // No edge-box, numbered heading, room or route text is drawn.
  collectionKeywordFooterDraws({
    draws, content, footer, row: null, map, cat, bankText, tgm, tmain,
    kwAccess, activePolicy, ids, clamped, getSwitch, gridFocus, dscY,
  });
  requirePlan(typeof heading === 'string' && heading.length > 0, 'keyword needs its hub count header text');
  draws.push({ kind: 'text', x: 120, y: hh.textY, text: `${heading} ${openTotal ?? 0}/${hh.total}`, color: hh.color, mode: 'center', anchor: 1 });
  return { kind: 'rop2-collection', view, sel: clamped, cat, gridFocus, draws };
}

/**
 * Char fields for a known char row (nothing when the row is missing).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile fields
 * @returns {void}
 */
function pushCollectionProfileFields(draws, o) {
  const { pf, row, tgm, gmText } = o;
  if (!row) return;
  draws.push({ kind: 'ci-icon', bank: 'CMENU', child: pf.fields.sexChild0 + (row.sex | 0), x: pf.fields.x, y: pf.fields.iconY, anchor: 9 });
  draws.push({ kind: 'ci-field', text: row.name ?? '', x: pf.fields.x, y: pf.fields.nameY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: `${row.age ?? 0}${gmText(tgm.ageUnit)}`, x: pf.fields.x, y: pf.fields.ageY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: `${row.height ?? 0}${gmText(tgm.heightUnit)}`, x: pf.fields.x, y: pf.fields.heightY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: row.job ?? '', x: pf.fields.x, y: pf.fields.jobY, anchor: pf.fields.anchor, color: pf.fields.color });
}

/**
 * One profile-grid cell + its icon/badge/cursor ops (drawIcon 0x2eca4).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o cell fields
 * @returns {void}
 */
function pushCollectionProfileCell(draws, o) {
  const { pf, x, y, selected, sw } = o;
  draws.push({ kind: 'ci-cell', x, y, size: pf.grid.cell, radius: pf.grid.radius, alphaPct: pf.grid.alphaPct, rgb: selected ? pf.grid.selFill : pf.grid.normalFill });
  if (sw >= 1 && sw <= 3) draws.push({ kind: 'ci-grid-icon', bank: 'CMENU', child: selected ? pf.grid.childSelected : pf.grid.childNormal, x: x + pf.grid.iconDx, y: y + pf.grid.iconDy, anchor: 9 });
  if (sw === 2) draws.push({ kind: 'ci-grid-badge', bank: 'CMENU', child: selected ? pf.grid.badgeSel : pf.grid.badgeNormal, x: x + pf.grid.badgeDx, y: y + pf.grid.badgeDy, anchor: 9 });
  if (selected) draws.push({ kind: 'ci-cursor', bank: 'CMENU', child: pf.grid.cursorChild, x, y: y + pf.grid.cursorDy, anchor: 9 });
}

/**
 * The enabled-only 5x2 profile grid. Returns the ids/cursor/total the
 * footer title reads.
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile grid fields
 * @returns {Record<string, any>}
 */
function pushCollectionProfileGrid(draws, o) {
  const { content, pf, sel, charId, getSwitch } = o;
  const ids = [];
  for (const p of content.profiles || []) {
    if (p.char === charId && getSwitch(p.id) !== 0) ids.push(p.id);
  }
  const elemTotal = ids.length;
  const per = pf.grid.perPage;
  const clamped = Math.max(0, Math.min(Math.max(0, elemTotal - 1), sel | 0));
  const pageStart = Math.floor(clamped / per) * per;
  const onPage = Math.min(per, Math.max(0, elemTotal - pageStart));
  for (let i = 0; i < onPage; i += 1) {
    const c = i % pf.grid.cols;
    const r = Math.floor(i / pf.grid.cols);
    const x = pf.grid.x0 + c * pf.grid.pitchX;
    const y = pf.grid.y0 + r * pf.grid.pitchY;
    const selected = (pageStart + i) === clamped;
    const id = ids[pageStart + i];
    const sw = id === undefined ? 0 : getSwitch(id);
    pushCollectionProfileCell(draws, { pf, x, y, selected, sw });
  }
  return { ids, clamped, elemTotal };
}

/**
 * Footer edge box + numbered title for the profile grid.
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile footer fields
 * @returns {void}
 */
function pushCollectionProfileFooter(draws, o) {
  const { content, pf, tgm, gmText, ids, clamped, elemTotal, getSwitch } = o;
  draws.push({ kind: 'edge-box', ...pf.footer.box });
  if (elemTotal > 0) {
    const prof = content.profileById?.get(ids[clamped]);
    const known = prof ? getSwitch(prof.id) >= 1 : false;
    draws.push({ kind: 'num-title', number: clamped, text: known ? (prof?.subject ?? '') : gmText(tgm.unknownKeyword), cx: pf.footer.titleX, y: pf.footer.titleY, color: pf.fields.color, catalog: known });
  }
}

/**
 * Profile view (S=7b): mirrors menu.js profileLeafDraws EXACTLY (same
 * consts, same op shapes): band + portrait + labels + fields + 5x2
 * enabled-only grid + edge-box footer. `sel` is the grid cursor.
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionProfileDraw(o) {
  const {
    view, sel, content, charId, profileSwitch, charAction, tick, draws,
  } = o;
  const pf = ROP2_LEAF_GEOMETRY.profile;
  requirePlan(content && Number.isInteger(charId), 'profile needs its char');
  requirePlan(typeof profileSwitch === 'function', 'profile needs its live switch reader');
  /** @type {(id:number)=>number} */
  const getSwitch = (id) => {
    const v = profileSwitch(id);
    return Number.isInteger(v) ? v : 0;
  };
  const row = content.charById?.get(charId);
  draws.push({ kind: 'ci-band', ...pf.band, rgb: '#000000' });
  const action = Number.isInteger(charAction) ? charAction : pf.portrait.actionNormal;
  draws.push({ kind: 'ci-portrait', sprite: `CH_${String(charId).padStart(2, '0')}`, action, dir: 0, x: pf.portrait.x, y: pf.portrait.y, anchor: pf.portrait.anchor, tick });
  for (let k = 0; k < pf.labels.count; k += 1) {
    draws.push({ kind: 'ci-label', bank: pf.labels.bank, child: pf.labels.child0 + k, x: pf.labels.x, y: pf.labels.y0 + pf.labels.step * k, anchor: 9 });
    draws.push({ kind: 'ci-sep', ...pf.separators, y: pf.separators.y0 + pf.separators.step * k });
  }
  const tgm = ROP2_MENU_GEOMETRY.tgm;
  /** @type {(id:number)=>string} */
  const gmText = (id) => content.textBanks?.['t/T_GM']?.entries?.[id] ?? '';
  pushCollectionProfileFields(draws, { pf, row, tgm, gmText });
  const grid = pushCollectionProfileGrid(draws, { content, pf, sel, charId, getSwitch });
  pushCollectionProfileFooter(draws, {
    content, pf, tgm, gmText, ids: grid.ids, clamped: grid.clamped, elemTotal: grid.elemTotal, getSwitch,
  });
  return { kind: 'rop2-collection', view, sel: grid.clamped, charId, draws };
}

/*
 * The CharDsc title pen (ORIGINAL-BUG P2-S07-R4-V02 / P2-S12-R4-02):
 * CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before
 * HF_SetColor(0xffffff) @0x2e964, inheriting the active HF pen; the B21
 * patch then forces explicit white. */
/**
 * @param {Record<string, any>} o detail fields
 * @returns {string}
 */
function resolveCollectionDetailTitleColor(o) {
  if (o.dscKind !== 'profile') return '#ffffff';
  const inheritedTitle = o.headingColor ?? o.activePen ?? o.hfPen?.color ?? o.pen ?? '#ffffff';
  if (inheritedTitle !== '#ffffff' && applyRoP2Patch(o.activePolicy, 'ROP2-B21', 'CharDscMenu_drawText:explicit-white-title-pen', { inheritedTitle })) return '#ffffff';
  return inheritedTitle;
}

/**
 * The detail title/body lines per kind (heard/unacquired/locked/open).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o detail line fields
 * @returns {void}
 */
function pushCollectionDetailLines(draws, o) {
  const { detail, dscKind, sw, number, label, labels, page, f } = o;
  const paintDesc = () => {
    const body = String(detail.body ?? '');
    if (body.length > 0) {
      draws.push({
        kind: 'desc', x: f.body.x, y: f.body.y, width: f.body.w,
        maxLines: f.body.lines, color: '#ffffff', text: body, page,
      });
    }
  };
  if (dscKind === 'keyword' && sw === 1) {
    // Heard (sw1): T_GM[32] @191 + T_GM[29] @225, no body (@0x59788/0x597e4).
    draws.push({ kind: 'text', x: 120, y: f.titleY, text: String(labels?.kwHeardTitle ?? label), color: '#ffffff', mode: 'center', anchor: 1 });
    draws.push({ kind: 'text', x: 120, y: 225, text: String(labels?.kwHeardLine ?? label), color: '#ffffff', mode: 'center', anchor: 1 });
  } else if (dscKind === 'keyword' && sw === 0) {
    // Unacquired: num-title Text(4,19) @191 + label @225, no body (@0x5966c, CY+25=225 @0x596c0).
    draws.push({ kind: 'num-title', number, text: label, cx: 120, y: f.titleY, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', x: 120, y: 225, text: label, color: '#ffffff', mode: 'center', anchor: 1 });
  } else if (dscKind === 'end' && sw === 0) {
    // Locked ending: num-title Text(4,20) @191 + Text(4,20) @225 (CY+25,
    // NOT the 216 open-subject row), no body (selectKeyword skips
    // initPageText @0x731e0; drawText @0x73294-0x7331c).
    draws.push({ kind: 'num-title', number, text: label, cx: 120, y: f.titleY, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', x: 120, y: 225, text: label, color: '#ffffff', mode: 'center', anchor: 1 });
  } else {
    const titleColor = resolveCollectionDetailTitleColor(o);
    draws.push({ kind: 'num-title', number, text: detail.title, cx: 120, y: f.titleY, color: titleColor, catalog: true });
    paintDesc();
    // (The ic/IMG_CU_%02d illustration is the hub adapter's '0'-key overlay,
    // KeywordDscMenu_KeyPressed @0x5afa8 / Render @0x59984 — not a plan op.)
  }
}

/**
 * Detail view (S=8d/9d/7c): the shared page-text furniture plus the locked
 * lines per kind; `sw` is the native switch (keyword 0/1/2+, end 0/1,
 * profile any — CharDsc is ungated).
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionDetailDraw(o) {
  const {
    view, sel, detail, dscKind, lockedLabel, labels, page, pages,
    headingColor, activePen, hfPen, pen, listTotal, activePolicy, draws,
  } = o;
  const f = ROP2_COLLECTION_DSC;
  /** @type {any[]} */ const notes = [];
  requirePlan(detail && typeof detail.title === 'string' && detail.title.length > 0, 'detail needs its catalog title');
  requirePlan(dscKind === 'keyword' || dscKind === 'end' || dscKind === 'profile', `bad detail kind ${dscKind}`);
  const sw = Number.isInteger(detail.sw) ? detail.sw : 0;
  const number = Number.isInteger(detail.number) ? detail.number : 0;
  const label = String(lockedLabel ?? labels?.locked ?? '???');
  // The shared native furniture (KeywordDscMenu_drawBg @0x58ff8 for
  // keyword + EndDsc, CharDscMenu_drawBg @0x2e988 for profiles): the ENTRY
  // arrows show while the list holds > 1 entry, the dot row per routine.
  draws.push(...rop2DscFurniture(dscKind === 'profile' ? 'profile' : 'keyword', Number.isInteger(listTotal) ? listTotal : 0));
  pushCollectionDetailLines(draws, {
    detail, dscKind, sw, number, label, labels, page, f,
    headingColor, activePen, hfPen, pen, activePolicy,
  });
  if (pages > 1) draws.push({ kind: 'scrollbar', ...f.scrollbar, total: pages, cur: page + 1 });
  // Read marks (written by the ADAPTER on open — selectKeyword @0x58ef8 /
  // selectInfo @0x2e840): keyword + profile mark 2→3; EndDsc has NO mark.
  const readMark = dscKind === 'keyword' || dscKind === 'profile';
  return { kind: 'rop2-collection', view, sel, dscKind, page, pages, readMark, notes, draws };
}

/**
 * LEGACY gallery (INVENTED surface — sibling HOLE pin only, never painted
 * live): the catalog rows, the detail peek and the close line.
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionGalleryDraw(o) {
  const { view, heading, rows, sel, detail, draws } = o;
  // LEGACY gallery (INVENTED surface — sibling HOLE pin only, never painted live).
  requirePlan(typeof heading === 'string' && heading.length > 0, 'hub needs its heading strip label');
  requirePlan(Array.isArray(rows) && rows.length > 0, 'gallery needs its catalog rows (fail closed, never an empty hub)');
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < rows.length, `cursor ${sel} outside ${rows.length} rows`);
  for (const label of rows) {
    requirePlan(typeof label === 'string' && label.length > 0, 'hub rows must be real catalog strings (empty label refused)');
  }
  {
    const geo = ROP2_COLLECTION_GALLERY;
    const y0 = ROP2_COLLECTION_GALLERY.y0;
    draws.push({ kind: 'text', x: 120, y: 106, text: heading, color: '#ffffff', mode: 'center' });
    for (let i = 0; i < rows.length; i += 1) {
      const y = y0 + i * geo.step;
      const s = i === sel;
      draws.push({
        kind: 'sel-rect', x: geo.rect.centreX, y, w: geo.rect.w, h: geo.rect.h,
        anchor: geo.rect.anchor, selected: s,
      });
      draws.push({
        kind: 'text', x: geo.text.x, y: y + geo.text.dy, text: rows[i],
        color: s ? '#ffffff' : '#6e6e6e', mode: 'center',
      });
    }
    if (view === 'detail' && detail) {
      requirePlan(typeof detail.title === 'string' && detail.title.length > 0, 'detail needs its catalog title');
      const body = String(detail.body ?? '');
      if (body.length > 0) {
        draws.push({ kind: 'text', x: 120, y: 340, text: body.slice(0, 48), color: '#ffffff', mode: 'center' });
      }
    }
    draws.push({ kind: 'text', x: 120, y: 392, text: '닫기', color: '#6e6e6e', mode: 'center' });
    return { kind: 'rop2-collection', view, sel, draws };
  }
}

/** Per-field defaults for describeRoP2CollectionDraw (applied only when
 *  the caller's field is undefined, exactly like parameter defaults). */
/** @type {Record<string, any>} */
const COLLECTION_DRAW_DEFAULTS = Object.freeze({
  view: 'main', heading: '', rows: [], sel: 0, detail: null,
  percent: null, popup: '', cells: null, openTotal: null, dscKind: 'keyword',
  page: 0, pages: 1, lockedLabel: null, popupState: 0, reward: null,
  popupText: '', cat: 0, gridFocus: true, content: null, kwSwitch: null,
  kwAccess: null, mapIndex: 0, charId: 0, profileSwitch: null, charAction: null,
  tick: 0, labels: null, listTotal: null, headingColor: null, activePen: null,
  hfPen: null, pen: null, policy: null,
});
const COLLECTION_DRAW_KEYS = Object.freeze(Object.keys(COLLECTION_DRAW_DEFAULTS));

/**
 * Merge caller fields over the defaults (undefined fields keep the
 * default, matching destructured-parameter semantics).
 * @param {Record<string, any>} input
 * @returns {Record<string, any>}
 */
function normalizeCollectionDrawInput(input) {
  const o = { ...COLLECTION_DRAW_DEFAULTS };
  for (const key of COLLECTION_DRAW_KEYS) {
    const value = input[key];
    if (value !== undefined) o[key] = value;
  }
  return o;
}

/**
 * @param {Record<string, any>} [input] the view inputs (see the native
 *   draw plans doc above)
 * @returns {CollectionPlan}
 */
export function describeRoP2CollectionDraw(input = {}) {
  const o = normalizeCollectionDrawInput(input);
  o.activePolicy = resolveRoP2PatchPolicy(o.policy);
  requirePlan(
    o.view === 'main' || o.view === 'endmenu' || o.view === 'keyword' || o.view === 'char' || o.view === 'profile' || o.view === 'gallery' || o.view === 'detail',
    `bad view ${o.view}`,
  );
  // NO clear: native Collection_Render opens straight into drawBack (push/
  // setup @0x744c0-0x744d0, then bl drawBack @0x744d4) — the hub sits on the
  // notebook backdrop, never on black. The host paints drawBack underneath.
  o.draws = [{ kind: 'menu-backdrop' }];
  if (o.view === 'main') return describeCollectionMainDraw(o);
  if (o.view === 'endmenu') return describeCollectionEndmenuDraw(o);
  if (o.view === 'char') return describeCollectionCharDraw(o);
  if (o.view === 'keyword') return describeCollectionKeywordDraw(o);
  if (o.view === 'profile') return describeCollectionProfileDraw(o);
  if (o.view === 'detail') return describeCollectionDetailDraw(o);
  return describeCollectionGalleryDraw(o);
}

/** Manifest-verified art sizes for the asset-missing fallback boxes (same
 *  table menu.js validateRoP2MenuAssets pins): [w, h] by bank+child. */
/** @type {Record<string, readonly [number, number]>} */
const COLLECTION_FALLBACK_BOXES = Object.freeze({
  'GMEM:0': [5, 5], // EventMgr_drawDnArrow @0x39ec4 base/glow companions use GMEM-0 dots in the hub plan
  'GMEM:13': [29, 5], 'GMEM:14': [22, 5], 'GMEM:15': [14, 5], 'GMEM:16': [25, 5], 'GMEM:17': [13, 5],
  'CMENU:4': [6, 7],
  'CMENU:9': [17, 7], 'CMENU:10': [17, 7],
  'CMENU:14': [12, 14],
  'CMENU:15': [13, 17],
  'CMENU:16': [9, 14],
  'CMENU:18': [14, 13],
  'CMENU:19': [16, 15],
  'CMENU:21': [8, 13], 'CMENU:22': [8, 13],
  'CMENU:7': [5, 9], 'CMENU:8': [5, 9],
  'GUI:13': [13, 7], // EventMgr_drawDnArrow @0x39ec4 base
  'GUI:14': [5, 3], // EventMgr_drawDnArrow @0x39ec4 glow
});

/**
 * @param {string} bank
 * @param {number} child
 * @param {string} kind
 * @returns {[number, number]}
 */
function collectionFallbackBox(bank, child, kind) {
  if (bank === 'I' && kind === 'slot-icon') return [19, 16]; // IMG_I children are 19x16 (menu.js item leaf)
  const box = COLLECTION_FALLBACK_BOXES[`${bank}:${child}`];
  return box ? [box[0], box[1]] : [8, 8];
}

/** Fallback fill per art kind (asset-missing placeholder — every use is
 *  recorded in audit.missingArt, never silent). */
/**
 * @param {string} kind
 * @param {number} child
 * @returns {string}
 */
function collectionFallbackFill(kind, child) {
  if (kind === 'kw-icon') return child === 0 ? '#1e2217' : '#cea35d';
  if (kind === 'slot-icon') return '#cea35d';
  if (kind === 'kw-badge' || kind === 'ci-grid-badge') return '#e1bd76';
  return '#959595';
}

/* Normalize an 8-digit 0x00RRGGBB native literal (e.g. the kw strip footer
 *  colour 0x00CEA35D @0x5a138 — the high byte is unused on the 16-bit LCD)
 *  to a 6-digit canvas colour. */
/**
 * @param {any} color
 * @param {string} [fallback]
 * @returns {string}
 */
function collectionCss(color, fallback = '#ffffff') {
  if (typeof color !== 'string' || color.length === 0) return fallback;
  if (/^#[0-9a-fA-F]{8}$/.test(color)) return `#${color.slice(3)}`;
  return color;
}

/**
 * @param {any} ctx
 * @param {CollectionPlan} plan
 * @param {CollectionAssets} [assets]
 * @returns {CollectionPaintState}
 */
function createCollectionPaintState(ctx, plan, assets) {
  const audit = {
    kind: plan.kind, view: plan.view, ops: 0, score: 0,
    texts: [], icons: [], rects: [], bars: [], cells: [], art: [], sprites: [], missingArt: [],
  };
  let finalPen = null;
  if (plan.view === 'endmenu') finalPen = '#959595';
  else if (plan.view === 'profile' || plan.view === 'detail') finalPen = '#ffffff';
  const hfFont = assets?.font?.font && assets?.font?.layout && assets?.font?.drawPage ? assets.font : null;
  return {
    ctx,
    plan,
    assets,
    audit,
    hfFont,
    finalPen,
    penColor: null,
    canBlit: typeof ctx.drawImage === 'function' || hasFbBlit(ctx),
    rect: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { ctx.fillRect(x, y, w, h); },
    bankImage: (/** @type {string} */ bank, /** @type {number} */ child) => assets?.banks?.[bank]?.[child] ?? null,
  };
}

// HF text through the game's bitmap font (assets.font = the host trio
// {font, layout, drawPage}): HF_DrawItemTextAnchorH2 @0x544b8 /
// ItemData_DrawTextAnchor @0x56858 — mode 1 centres each line independently
// on x - HF_GetWidth(line)/2; mode 0 draws at x.
/**
 * @param {any} state
 * @param {any} text
 * @param {number} x
 * @param {number} y
 * @param {{color?:any,centred?:boolean,lineHeight?:number}} [runOpts]
 * @returns {boolean}
 */
function collectionPaintHfRun(state, text, x, y, runOpts) {
  const { ctx, hfFont } = state;
  if (!hfFont) return false;
  const { color, centred, lineHeight = 16 } = runOpts ?? {};
  const str = String(text ?? '');
  if (!str) return true;
  const laid = hfFont.layout(str, { font: hfFont.font, width: 1000, maxLines: 99, lineHeight, defaultColor: collectionCss(color) });
  const page = laid?.pages?.[0];
  if (page && Array.isArray(page.lines)) {
    for (const line of page.lines) {
      if (!line || !line.items || line.items.length === 0) continue;
      const lineText = line.items.map((/** @type {any} */ it) => it.char ?? '').join('');
      const lineWidth = rop2HfGetWidth(lineText);
      const lineX = centred ? x - (lineWidth >> 1) : x;
      const lineY = y + (line.lineIndex ?? 0) * lineHeight;
      hfFont.drawPage(ctx, hfFont.font, { lines: [{ ...line, lineIndex: 0 }] }, lineX, lineY, { lineHeight });
    }
  }
  return true;
}

// Anchored bank blit with exact-geometry fallback. Returns the painted box.
/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @param {string} auditKind
 * @returns {{x:number,y:number,w:number,h:number,blitted:boolean}}
 */
function collectionPaintBlitOrBox(state, d, auditKind) {
  const { ctx } = state;
  const img = state.bankImage(d.bank, d.child);
  const anchor = d.anchor ?? 9;
  if (img && state.canBlit) {
    const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, anchor);
    ctx.globalAlpha = 1;
    blitRop2Image(ctx, img, x, y);
    ctx.globalAlpha = 1;
    return { x: Math.round(x), y: Math.round(y), w: img.width, h: img.height, blitted: true };
  }
  const [w, h] = collectionFallbackBox(d.bank, d.child, d.kind);
  const [x, y] = applyAnchor(d.x, d.y, w, h, anchor);
  ctx.globalAlpha = 1;
  ctx.fillStyle = collectionFallbackFill(auditKind, d.child);
  state.rect(x, y, w, h);
  state.audit.missingArt.push({ kind: auditKind, bank: d.bank ?? null, child: d.child ?? null, x, y });
  return { x, y, w, h, blitted: false };
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpClear(state, d) {
  dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB, 565-exact colour
  state.audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @returns {void}
 */
function paintCollectionOpMenuBackdrop(state) {
  state.audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpNumTitle(state, d) {
  const { ctx, audit } = state;
  // KeywordMenu_drawTitle @0x594e8 measures prefix '%02d.' and subject
  // separately, centers their combined widths, draws prefix at x0 and
  // subject at x0 + w1.
  const num = `${String((d.number | 0) + 1).padStart(2, '0')}.`;
  const subject = String(d.text ?? '');
  const cx = d.x ?? d.cx ?? 120;
  const w1 = rop2HfGetWidth(num);
  const w2 = rop2HfGetWidth(subject);
  const x0 = cx - ((w1 + w2) >> 1);
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  const drawn = collectionPaintHfRun(state, num, x0, d.y, { color: d.color, centred: false })
    && collectionPaintHfRun(state, subject, x0 + w1, d.y, { color: d.color, centred: false });
  if (!drawn) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(num, x0, d.y);
      ctx.fillText(subject, x0 + w1, d.y);
    } else {
      state.rect(x0, d.y, w1 + w2, 10);
    }
  }
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: cx, y: d.y, text: `${num}${subject}`.slice(0, 48), color: d.color });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpText(state, d) {
  const { ctx, audit } = state;
  const label = d.text;
  const cx = d.x ?? d.cx ?? 0;
  // Native mode-1 centres the run on the anchor (HF_DrawTextAnchorH @0x55f84).
  const centred = d.mode === 'center' || d.anchor === 1;
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  if (!collectionPaintHfRun(state, label, cx, d.y, { color: d.color, centred })) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = centred ? 'center' : 'left';
      ctx.fillText(String(label), cx, d.y);
    } else {
      state.rect(centred ? cx - 5 : cx, d.y, 10, 10);
    }
  }
  if (typeof d.color === 'string') state.finalPen = d.color;
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: cx, y: d.y, text: String(d.text ?? label).slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDesc(state, d) {
  const desc = paintCollectionDesc(state.ctx, d, state.hfFont, state.rect);
  state.penColor = desc.penColor;
  state.finalPen = '#ffffff';
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.texts.push({ kind: d.kind, x: d.x, y: d.y, page: d.page | 0, pages: desc.pagesCount, lines: desc.linesCount, text: String(d.text ?? '').slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpSelRect(state, d) {
  const box = paintRoP2MenuSelRect(state.ctx, d);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: box.x, y: box.y, w: box.w, h: box.h, selected: Boolean(d.selected) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpFrame(state, d) {
  paintRoP2RoundLineRect(state.ctx, /** @type {{x:number,y:number,w:number,h:number}} */ (d));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, frame: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRect(state, d) {
  dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, d.rgb ?? '#4c4c4c'); // opaque DM_FillRectRGB, 565-exact
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpPopupFrame(state, d) {
  paintRoP2PopupFrameStyle1(state.ctx, { x: d.x, y: d.y, w: d.w, h: d.h, alphaPct: d.alphaPct ?? 0x50 });
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, popup: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpEdgeBox(state, d) {
  // MenuFrame_drawEdgeDrawBox @0x62c28 (mirrors menu.js paintEdgeBox):
  // anchored 1px edges short of the corners + inset fill, 565-exact.
  const [ax, ay] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor ?? 9);
  rop2MenuFrameEdgeDrawBox(state.ctx, ax, ay, d.w, d.h, 0, d.alphaPct ?? 100, d.edge ?? '#383838', d.fill ?? '#000000');
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: ax, y: ay, w: d.w, h: d.h, edgeBox: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDscBox(state, d) {
  // MenuFrame_drawItemDscBox @0x628cc (mirrors menu.js): side+bottom edges,
  // the rows y..y+2, then the body — all PERCENT 0x3c, 565-exact. An op
  // without an integer y paints nothing — a plan defect, never a box at y 0.
  const y = d.y;
  if (Number.isInteger(y)) rop2MenuFrameItemDscBox(state.ctx, y);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: 0, y, w: 240, h: 400 - y, dscBox: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRoundFill(state, d) {
  // FillRoundRectRGB @0x36fb8 (mirrors menu.js roundFill): the native
  // integer-arc rounded fill at PERCENT alpha, 565-exact.
  dmFillRoundRectRGB(state.ctx, d.x, d.y, d.size ?? d.w, d.size ?? d.h, d.radius ?? 4, d.alphaPct ?? 100, collectionCss(d.rgb, '#1e2217'));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.size ?? d.w, h: d.size ?? d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpStripFill(state, d) {
  // ci-sep is DM_FillRectRGB (CharInfoMenu_drawBg 0x2efec, no alpha slot);
  // the strip fill DM_FillRectAlphaRGB — both 565-exact.
  if (d.alphaPct === undefined) dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, collectionCss(d.rgb));
  else dmFillRectAlphaRGB(state.ctx, d.x, d.y, d.w, d.h, d.alphaPct, collectionCss(d.rgb));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiBand(state, d) {
  dmFillRectAlphaRGB(state.ctx, d.x, d.y, d.w, d.h, d.alphaPct ?? 100, collectionCss(d.rgb, '#000000')); // CharInfoMenu_drawBg 0x2ef50
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpBankIcon(state, d) {
  const box = collectionPaintBlitOrBox(state, d, d.kind);
  const { audit } = state;
  audit.score += 1; audit.ops += 1;
  audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, cell: d.cell ?? null, open: d.open ?? null, blitted: box.blitted });
  audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  if (d.kind === 'kw-icon' && d.cell !== undefined) audit.cells.push({ cell: d.cell, child: d.child, open: d.open ?? null, blitted: box.blitted });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDscArrow(state, d) {
  const { audit } = state;
  if (d.visible) {
    const box = collectionPaintBlitOrBox(state, d, d.kind);
    audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  }
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpSlotIcon(state, d) {
  const { audit } = state;
  const box = collectionPaintBlitOrBox(state, d, d.kind);
  audit.score += 1; audit.ops += 1;
  audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRewardArrow(state, d) {
  const { audit } = state;
  // EventMgr_drawDnArrow @0x39ec4: GUI child 14 at x+4 then child 13 at x, anchor 9
  if (d.visible !== false) {
    const box = collectionPaintBlitOrBox(state, d, d.kind);
    audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.rects.push({ kind: d.kind, x: box.x, y: box.y, w: box.w, h: box.h });
  }
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiPortrait(state, d) {
  const { ctx, assets, audit } = state;
  // CharInfo portrait: s/SPR_CH_%02d + i/IMG_CH_%02d via the shared sprite
  // celler (mirrors menu.js paintAnchoredSprite). Without art (or without a
  // blit lane) the audit still records sprite+action and the miss is listed.
  const rec = assets?.sprites?.[d.sprite] ?? null;
  const surfaces = assets?.spriteImages?.[d.sprite] ?? null;
  let painted = 0;
  if (rec && surfaces && state.canBlit && typeof ctx.save === 'function') {
    const drawn = resolveDrawnCell(rec, d.action, d.dir ?? 0, Number.isInteger(d.tick) ? d.tick : (assets?.tick | 0));
    const containers = [{ children: surfaces.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
    const frame = drawSpriteCell(rec, containers, { action: d.action, dir: d.dir ?? 0, cell: drawn.drawnCell, x: d.x, y: d.y });
    const parts = (frame?.parts ?? []).filter((p) => surfaces[p.child] && Number.isInteger(p.left) && Number.isInteger(p.top));
    painted = paintCollectionPortraitParts(ctx, parts, surfaces);
  }
  if (painted === 0) audit.missingArt.push({ kind: d.kind, sprite: d.sprite, action: d.action, x: d.x, y: d.y });
  audit.sprites.push({ sprite: d.sprite, action: d.action, parts: painted, x: d.x, y: d.y });
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @param {boolean} centred
 * @returns {void}
 */
function paintCollectionFieldText(state, d, centred) {
  const { ctx, audit } = state;
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  if (!collectionPaintHfRun(state, d.text, d.x, d.y, { color: d.color, centred })) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = centred ? 'center' : 'left';
      ctx.fillText(String(d.text ?? ''), d.x, d.y);
    } else {
      state.rect(d.x, d.y, 10, 10);
    }
  }
  state.finalPen = d.color ?? '#ffffff';
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: d.x, y: d.y, text: String(d.text ?? '').slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiField(state, d) {
  // HF_DrawText (CharInfoMenu_drawBg @0x2f118): left-aligned at x.
  paintCollectionFieldText(state, d, false);
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCharField(state, d) {
  // Native anchor 1 centres the run (drawChar 0x2ee34, same leaf rule as menu.js).
  paintCollectionFieldText(state, d, d.anchor === 1);
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpScrollbar(state, d) {
  // MenuFrame_drawScrollBar @0x62270 (mirrors menu.js paintScrollbar):
  // arrows, 2px track, thumb step = idiv(len, total), arrows — opaque
  // 565-exact fills in guest order.
  const step = d.total === 0 ? 0 : Math.trunc(d.len / d.total);
  const thumbY = d.cur === d.total ? d.y + d.len - step : d.y + (d.cur - 1) * step;
  rop2MenuFrameScrollBar(state.ctx, d.x, d.y, d.total, d.cur, d.len);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.bars.push({ x: d.x, y: d.y, len: d.len, total: d.total, cur: d.cur, step, thumbY });
}

/**
 * @param {CollectionPaintState} state
 * @returns {Record<string, any>}
 */
function finishCollectionPaintState(state) {
  const { audit, plan } = state;
  if (plan.view === 'endmenu') state.finalPen = '#959595';
  audit.pen = state.finalPen;
  if (state.penColor) audit.penColor = state.penColor;
  else if (state.finalPen) audit.penColor = state.finalPen;
  return audit;
}

const COLLECTION_PAINT_OP_HANDLERS = Object.freeze({
  clear: paintCollectionOpClear,
  'menu-backdrop': paintCollectionOpMenuBackdrop,
  'num-title': paintCollectionOpNumTitle,
  text: paintCollectionOpText,
  desc: paintCollectionOpDesc,
  'sel-rect': paintCollectionOpSelRect,
  frame: paintCollectionOpFrame,
  'round-rect': paintCollectionOpFrame,
  rect: paintCollectionOpRect,
  'popup-frame': paintCollectionOpPopupFrame,
  'edge-box': paintCollectionOpEdgeBox,
  'dsc-box': paintCollectionOpDscBox,
  'kw-rect': paintCollectionOpRoundFill,
  'ci-cell': paintCollectionOpRoundFill,
  'kw-strip-fill': paintCollectionOpStripFill,
  'ci-sep': paintCollectionOpStripFill,
  'ci-band': paintCollectionOpCiBand,
  'kw-icon': paintCollectionOpBankIcon,
  'kw-badge': paintCollectionOpBankIcon,
  'kw-cursor': paintCollectionOpBankIcon,
  'kw-tab': paintCollectionOpBankIcon,
  'kw-tab-cursor': paintCollectionOpBankIcon,
  'ci-label': paintCollectionOpBankIcon,
  'ci-icon': paintCollectionOpBankIcon,
  'ci-grid-icon': paintCollectionOpBankIcon,
  'ci-grid-badge': paintCollectionOpBankIcon,
  'ci-cursor': paintCollectionOpBankIcon,
  'cell-sel-art': paintCollectionOpBankIcon,
  'dsc-dot': paintCollectionOpBankIcon,
  'dsc-dot-sep': paintCollectionOpBankIcon,
  'dsc-arrow': paintCollectionOpDscArrow,
  'slot-icon': paintCollectionOpSlotIcon,
  'reward-arrow': paintCollectionOpRewardArrow,
  'ci-portrait': paintCollectionOpCiPortrait,
  'ci-field': paintCollectionOpCiField,
  scrollbar: paintCollectionOpScrollbar,
  'char-row': paintCollectionOpSelRect,
  'char-name': paintCollectionOpCharField,
  'char-job': paintCollectionOpCharField,
});

/**
 * Canvas painter for NATIVE collection plans (all op kinds above) with real
 * bank art when `assets` carries it (`assets.banks[bank][child]` surfaces +
 * `assets.sprites`/`assets.spriteImages` for portraits — the SAME shape
 * menu.js paintRoP2Menu consumes) and exact-geometry fallback fills otherwise
 * (every fallback is listed in `audit.missingArt`). A stub context without
 * drawImage/fillText still suffices headlessly. Returns an audit;
 * `audit.score` counts every non-background op — a clear-only canvas scores 0.
 */
/**
 * @param {any} ctx
 * @param {CollectionDrawOp} d
 * @param {any} hfFont
 * @param {(x:number,y:number,w:number,h:number)=>void} rect
 * @returns {{penColor:string,pagesCount:number,linesCount:number}}
 */
function paintCollectionDesc(ctx, d, hfFont, rect) {
  // Collection 'desc' carries the FULL catalog string + page (unlike
  // the menu leaf's pre-sliced text): lay out width 188 / 6 lines
  // (initPageText @0x61f94: HF_GetLineCount wrap + 6/page) and draw
  // the requested page, 16px rows (HEIGHT_HAN 11 + 5 = 16 @0x54628).
  const laid = layoutRoP2Text(String(d.text ?? ''), { width: d.width ?? 188, maxLines: d.maxLines ?? 6, lineHeight: 16, defaultColor: collectionCss(d.color) });
  const pages = (laid.pages ?? []).filter((p) => (p.lines ?? []).some((line) => line.items.length > 0));
  const page = pages[Math.max(0, Math.min(pages.length - 1, d.page | 0))] ?? null;
  const lines = page ? page.lines.filter((line) => line.items.length > 0) : [];
  let penColor = collectionCss(d.color);
  ctx.fillStyle = penColor;
  const lastItems = lines.length > 0 ? lines[lines.length - 1]?.items : null;
  const lastItemColor = lastItems && lastItems.length > 0 ? lastItems[lastItems.length - 1]?.color : null;
  if (lastItemColor) penColor = collectionCss(lastItemColor);
  if (hfFont) {
    // MenuFrame_drawPageText: the page's lines, 16px rows, left at x
    for (const line of lines) hfFont.drawPage(ctx, hfFont.font, { lines: [{ ...line, lineIndex: 0 }] }, d.x, d.y + line.lineIndex * 16, { lineHeight: 16 });
  } else if (typeof ctx.fillText === 'function') {
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    for (const line of lines) {
      ctx.fillText(line.items.map((it) => it.char).join(''), d.x, d.y + line.lineIndex * 16);
    }
  } else if (lines.length > 0) {
    rect(d.x, d.y, d.width ?? 188, lines.length * 16);
  }
  return { penColor, pagesCount: pages.length, linesCount: lines.length };
}

/**
 * @param {any} ctx
 * @param {any[]} parts
 * @param {any} surfaces
 * @returns {number}
 */
function paintCollectionPortraitParts(ctx, parts, surfaces) {
  let painted = 0;
  for (const part of parts) {
    blitRop2SpritePart(ctx, part, surfaces[part.child], { paintWidePartOp, tag: 'collection' });
    painted += 1;
  }
  return painted;
}

/**
 * @param {any} ctx canvas/565 context
 * @param {CollectionPlan} plan a describeRoP2CollectionDraw result
 * @param {CollectionAssets} [assets] banks/sprites/spriteImages/font surfaces
 * @returns {Record<string, any>} the paint audit
 */
export function paintRoP2CollectionPlan(ctx, plan, assets = {}) {
  if (!plan || !Array.isArray(plan.draws)) throw new Error('rop2 collection paint: bad plan');
  const state = createCollectionPaintState(ctx, plan, assets);
  ctx.save();
  try {
    for (const d of plan.draws) {
      const handler = /** @type {Record<string, any>} */ (COLLECTION_PAINT_OP_HANDLERS)[d.kind];
      if (!handler) throw new Error(`rop2 collection paint: unknown op ${d.kind}`);
      handler(state, d);
    }
  } finally {
    ctx.restore();
  }
  return finishCollectionPaintState(state);
}

