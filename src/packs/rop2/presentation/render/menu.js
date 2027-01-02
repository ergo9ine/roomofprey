// @ts-check
/* RoP2 (game pack 2) NATIVE game-menu painter — the notebook the guest
 *  binary draws for `GameMenu_Render 0x49918` and its leaves.
 *
 * Pure plan + paint, no DOM: `describeRoP2MenuDraw` freezes the exact op list
 * the native draw order would produce, `validateRoP2MenuAssets` fails closed
 * when any raster is missing, `paintRoP2Menu` replays the plan. Every number
 * is cited to an address in assets/guest/libroomofprey2.arm32 (symbols
 * .analysis/rop2/native/guest-symbols2.json); leaf geometry re-verified
 * against the binary by the leaves pass (frames .data/.bss + disasm).
 *
 * Native draw order per leaf (steps 25 of the leaves spec):
 *   Item: drawBack -> sub-title -> drawBg(grid cells, name box, dsc) ->
 *     CURSOR (ItemMenu_Render, only when the popup is closed) -> popup ->
 *     cancel band/label.
 *   Keyword: drawBack -> sub-title -> up-pill tabs -> drawBg(cells art ->
 *     category tab strip -> page scrollbar -> footer modes) -> cancel.
 *   Char list: drawBack -> sub-title -> up pills -> drawBg(row pills +
 *     centred texts + scrollbar) -> cancel.  OK opens the PROFILE page
 *     (CharMenu_KeyPressed 0x2fc74 -> CharInfoMenu_OnMsgOpen 0x2f53c).
 *   Profile: band, portrait, label strips + separators, sex icon, field
 *     texts, profile grid, footer box + numbered title, cancel.
 *   Minimap: frame, room title, 5 floor buttons, cancel, THEN highlight
 *     rect + floor map sprite (skipped when _cSprMiniMap[0]==0 or floor==5,
 *     MiniMap_Render 0x497fc..0x49820).
 *
 * Text banks (the leaves pass fix): GameMenu_LoadRes 0x4a1e0 loads t/T_GM as
 * bank 1 and MenuFrame_LoadMenuRes 0x63b64 loads t/T_MAINM as bank 4, so
 * Text_getText(1,n)=T_GM[n], Text_getText(4,n)=T_MAINM[n]. The old port routed
 * every leaf id through T_GM; T_MAINM[19] '미입수 키워드' (keyword unseen label,
 * KeywordMenu_drawBg 0x5a220 / KeywordDscMenu_drawText 0x5966c) now reads bank 4.
 *
 * HEIGHT_HAN (spec UNKNOWN) resolved: .bss @0x8d18ec takes its runtime value
 * from the HF_Initialize rows argument (onStartApp 0x2e6cc/0x2e6e4 push #0xb,
 * stored @0x52e48) = 11 = ROPE2_NATIVE_METRICS.koreanRows, so the keyword
 * footer category line sits at 355 + 11 + 5 = 371.
 * Minimap rect tables (spec UNKNOWN) resolved: int16 arrays read out of .data
 * at 0x8d344/0x8d390/0x8d3dc/0x8d428 (37 rooms + 0 terminator) and the
 * _iMapIdx floor-boundary bytes {6,13,20,29,36} at 0x8d474.
 *
 * ALPHA DOMAINS (.analysis/rop2/spec-port/_alpha-scales.md): every raster
 * alpha in this file flows through the shared guard src/render/rop2/
 * alpha-domains.js. Percent-domain values (DM_FillRectAlphaRGB @0x33d14 /
 * FillRoundRectRGB @0x36fb8 / the MenuFrame sel-rect/popup/edge helpers) live
 * in `*Pct` fields (integers 0..100 — 0x50 PERCENT = 80%, NOT 0x50/0xff);
 * byte-domain values (GM_DrawEffect @0x4bee8) live in `*255` fields. The
 * backdrop is DM_FillRectBlendingRGB @0x33a68 blend-MODE 3 (not an alpha at
 * all) followed by 1px white scanlines every 3px at PERCENT 10.
 */

import {
  applyAnchor } from '../../../../platform/primitives/anchors.js';
import { drawSpriteCell,
  resolveDrawnCell,
  computeCellExtents } from './sprite.js';
import { effectBlendTableValue,
  paintWidePartOp } from './effects.js';
import { rop2Change255Alpha } from '../../domain/effect-math.js';
import { layoutRoP2Text,
  rop2HfGetWidth,
  rop2HfGetWidthCapped,
  ROPE2_COLOR } from './text.js';
import { getRoP2Text,
  enabledKeywordIds,
  enabledProfileIds } from '../../domain/data/catalogs.js';
import { orderInGameKeywordIds } from '../../application/collection.js';
import { ROP2_QUIT_CONFIRM,
  ROP2_SAVE_POPUP,
  ROP2_HELPMENU,
  ROP2_HELP_PRODUCT,
  ROP2_HELP_VERSION,
  ROP2_NETMANAGE,
  rop2RectEdgeLines,
  ROP2_OPTMENU,
  ROP2_SYSMENU,
  rop2OptRowY,
  rop2LevelSegments,
  rop2OptValueText,
  } from './secondary.js';
import { OPTION_DEFAULTS } from '../../domain/options.js';
import { assertAlphaPct,
  assertAlpha255,
  alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmFillRectBlendingRGB, dmFillRoundRectRGB, rop2Fb565,
  rop2MenuFramePopupXYWH, rop2MenuFrameItemDscBox, rop2MenuFrameEdgeDrawBox, rop2MenuFrameSelRectColor,
  rop2MenuFrameScrollBar,
} from './prim565.js';
import { blitRop2Image, blitRop2SpritePart } from './rop2-draw.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

/** _lcdG metrics (DM_Initialize 0x37de8). */
export const ROP2_MENU_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200, // 0x37e68 / 0x37e58 / 0x37e6c / 0x37e64
});

/** Resource banks the painter needs (GameMenu_LoadRes 0x4a17c,
 *  MenuFrame_LoadCommonRes 0x63df0). */
export const ROP2_MENU_BANKS = Object.freeze({
  gmenu: 'i/IMG_GMENU', // tabs 1..12, mark 4, empty-slot dot 0, profile labels 13..17, arrows 18/19
  gmTitle: 'i/IMG_GM_T', // SPR_GM_T label strips
  cmenu: 'i/IMG_CMENU', // covers 0/1, merge glow 2, sel cell 3, cursor 4, sex 7/8, badge 9/10, kw icons 14/15, dsc sep 16, tabs 18/19, dsc arrows 21/22, cancel 6
  item: 'i/IMG_I', // 137 item icons 19x16, child = catalog iconIdx (== item id)
});

export const ROP2_MENU_SPRITES = Object.freeze({
  gmTitle: 's/SPR_GM_T',
  subMenu: 's/SPR_M_SUB',
  charPortrait: 's/SPR_CH_', // "%s%02d" pair with i/IMG_CH_%02d (CharInfoMenu_Init 0x2f4b4/0x2f4c8)
  miniMap: 's/SPR_MAP_', // per-floor maps (i/IMG_MAP_0..4) = _cSprMiniMap
});

/* Text banks (Text_getText @0x75c38): bank 1 = t/T_GM (GameMenu_LoadRes
 *  0x4a1e0), bank 4 = t/T_MAINM (MenuFrame_LoadMenuRes 0x63b64). */
export const ROP2_TEXT_BANK_TGM = 1;
export const ROP2_TEXT_BANK_TMAINM = 4;

/** All cited frame geometry in one frozen table (tests pin every value). */
export const ROP2_MENU_GEOMETRY = Object.freeze({
  // GameMenu_drawBack 0x4804c..0x4807c: DM_FillRectBlendingRGB @0x33a68 with
  // [sp,#4] = #3 -> BLEND MODE 3 (BlendingTableIndex @0x9c4f0, 18 per-channel
  // 565 LUTs), colour literal 0x003B5E41 @0x483dc — NOT an alpha fill (the
  // old 0x50/0xff was invented). Full coverage, no alpha argument. The mode-3
  // LUT is rebuilt at runtime (_knlGrpMakeFixedTable @0x776b0) and cannot be
  // recovered statically; the painter approximates it as a full-coverage
  // 50/50 per-channel mix (blendPct 50, documented UNRESOLVED below).
  backdrop: Object.freeze({ x: 0, y: 0, w: 240, h: 400, rgb: '#3b5e41', blendMode: 3, blendPct: 50 }),
  // GameMenu_drawBack @0x48378..0x48380 no-game arm (_bInGame == 0):
  // MenuFrame_drawBack + literal 0x00555F57 @0x483f8 -> DM_FillRectBlendingRGB mode 3.
  backdropTitle: Object.freeze({ x: 0, y: 0, w: 240, h: 400, rgb: '#555f57', blendMode: 3, blendPct: 50 }),
  // Immediately after the blend fill (0x480b8..0x480dc): DM_FillRectAlphaRGB
  // (0, y, W, 1, PERCENT 0xa = 10, 0x00FFFFFF) for y = 0,3,... while
  // counter <= floor(H/3)=133 -> 133 white scanlines every 3px at 10 percent.
  scanlines: Object.freeze({ x: 0, y: 0, w: 240, h: 1, step: 3, count: 133, rgb: '#ffffff', alphaPct: 0xa }),
  covers: Object.freeze([
    Object.freeze({ child: 0, x: 0, y: 0, anchor: 9 }), // drawBack 0x482d0..0x482ec
    Object.freeze({ child: 1, x: 240, y: 400, anchor: 0x24 }), // drawBack 0x482f4..0x4830c
  ]),
  // ---- GameMenu_drawBack @0x47fd4, the ANIMATED layers between the first
  // scanline pass and the covers (0x480f0..0x48374) ----
  // Second scanline pass (0x48104..0x48180): DM_FillRectAlphaRGB(0, y, W, 1,
  // PERCENT 10, white) for y = y0, y0+2, ... while the counter < floor(H/2)
  // = 200; y0 = (MainFrame_Get()->frame % 3 != 0) ? 1 : 0 (@0x4812c..
  // 0x48144: smull 0x55555556 = /3, `subs r4,r3,r4; movne r4,#1`) — the
  // pass flickers between the even and the odd rows with the frame word.
  scanlines2: Object.freeze({ x: 0, y: 0, w: 240, h: 1, step: 2, count: 200, rgb: '#ffffff', alphaPct: 0xa }),
  // The slow line sweep (_iSlowLineY @0xa1788; 0x47fe8..0x48018 + 0x48184..
  // 0x4820c): three BLACK bands at PERCENT 0x14 = 20 — (0, y, W, 2),
  // (0, y+0x37, W, 0x10), (0, y+0x65, W, 9). y is a process global:
  // GameMenu_extern_init zeroes it, GameMenu_OnMsgOpen @0x4a020 seeds it to
  // _lcdG.H (its three callers @0x3d464/@0x4504c/@0x4a0e0 are all IN-GAME
  // opens — the title sub-menus never re-seed it), and drawBack steps it by
  // -1 EVERY frame (`sub r2,r3,#1` @0x483b0), resetting to H once it falls
  // below -0x6d (`cmn r2,#0x6d0000; bge` @0x47ff8): the band group climbs the
  // screen at 1 px/frame and wraps from the top back to the bottom.
  sweep: Object.freeze({
    x: 0, w: 240, rgb: '#000000', alphaPct: 0x14, initY: 0, openY: 400, resetBelow: -0x6d, step: -1,
    bands: Object.freeze([Object.freeze({ dy: 0, h: 2 }), Object.freeze({ dy: 0x37, h: 0x10 }), Object.freeze({ dy: 0x65, h: 9 })]),
  }),
  // The three "wave" lines (0x48210..0x48374): DM_FillRectAlphaRGB(0, CY +
  // _iWaveLineYn[k], W, 1, PERCENT 0x64 = 100, 0x324130) for n = 1..3 with
  // k = _iLineFrm % 10 (umull 0xcccccccd @0x48234; ldrh + the CY add is
  // sign-truncated to s16 @0x482ac). _iLineFrm @0xa1844 is a global byte:
  // extern_init zeroes it once, drawBack steps it on every EVEN frame
  // (`ands r3,r3,#1; beq` @0x48024 on MainFrame_Get()->frame) as
  // `frm <= 0x62 ? frm + 1 : 0` (@0x48394..0x483a8 — r3 is 0 on the else
  // arm), a 100-step cycle that never stops: the lines keep jittering.
  // Tables _iWaveLineY1 @0x8d2e8, _iWaveLineY2 @0x8d2fc, _iWaveLineY3
  // @0x8d310 (ten s16 each).
  waveLines: Object.freeze({
    x: 0, w: 240, h: 1, rgb: '#324130', alphaPct: 0x64, cy: 200, period: 10, wrapAt: 0x62,
    tables: Object.freeze([
      Object.freeze([-68, -69, -67, -70, -89, -91, -89, -27, -31, -29]),
      Object.freeze([-65, 85, -65, -68, 85, 83, 85, -25, -29, -27]),
      Object.freeze([55, 87, 55, 52, 87, 85, 87, -17, -21, -19]),
    ]),
  }),
  strip: Object.freeze({ x: 0, y: 190, w: 240, h: 20, rgb: '#151611', alphaPct: 0x50 }), // drawTitleIcon 0x47b10..0x47b44 (DM_FillRectAlphaRGB PERCENT 80)
  stripEdges: Object.freeze({ above: 189, below: 210, step: 1, count: 3, alphaPct: 0x50, colors: ['#0e0e0e', '#35372c', '#585b49'] }), // 0x47b48..0x47bb8, table 0x860ac->0x860ec
  tabIcons: Object.freeze({ count: 6, x0: 43, y: 193, step: 27, childNormal: (/** @type {number} */ i) => 1 + i, childSelected: (/** @type {number} */ i) => 7 + i }), // drawTitleIcon 0x47cfc..0x47d54
  // The mark sits ONE pixel above the icon, not eight: icons blit at CY-7 = 193
  // (0x47d38/0x47d44 `ldrsh r3,[r3,#0x4a]; sub r3,r3,#7`) and the child-4 mark
  // at CY-8 = 192 (0x47d84 `sub r3,r3,#8` off the LCD CY field, NOT off the
  // icon y — the old port applied the CY-relative -8 to 193 and floated the
  // mark 7px above the strip).
  tabCurrentMark: Object.freeze({ child: 4, dx: -2, dy: -1 }), // 0x47d6c..0x47d94: (iconX-2, CY-8) = (iconX-2, iconY-1)
  upPill: Object.freeze({ x: 40, y: -3, w: 160, h: 24, radius: 6, rgb: '#000000', alphaPct: 0x64 }), // drawUpSel 0x47e18..0x47e50 (DM_FillRoundRectRGB fb,40,-3,160,24,6,100,0)
  upTabIcons: Object.freeze({ count: 6, x0: 45, y: 1, step: 27, childNormal: (/** @type {number} */ i) => 1 + i, childSelected: (/** @type {number} */ i) => 7 + i }), // 0x47e58..0x47fa4 (120-0x4b, y=1)
  arrows: Object.freeze({ left: { child: 18, x: 48, y: 3 }, right: { child: 19, x: 186, y: 3 } }), // drawLeftRight 0x460f4..0x46130
  titleMotion: Object.freeze({ x: 120, y: 176 }), // drawTitleIcon 0x47ae4..0x47b0c (CY-0x18)
  subTitle: Object.freeze({ x: 120, y: 122 }), // drawSubMenuTitle 0x46e44/0x46ee0 (CY-0x4e)
  cancel: Object.freeze({ band: { x: 0, y: 391, w: 240, h: 9, rgb: '#0e110c', alphaPct: 0x50 }, label: { child: 6, x: 230, y: 395, anchor: 0x24 } }), // drawCancel 0x4738c..0x473fc (band FillRectAlphaRGB PERCENT 80)
  // Tab zone hit tables (isPointInZone inclusive on both edges, 0x5ba4c).
  zones: Object.freeze({
    topTabs: Object.freeze({ x0: 41, y: 0, w: 23, h: 24, step: 27, count: 6 }), // selectUpSel 0x4716c..0x471c8
    stripTabs: Object.freeze({ x0: 39, y: 188, w: 23, h: 24, step: 27, count: 6 }), // GameMenu_checkTouchPoint 0x4723c..0x472ac
    subtitle: Object.freeze({ x: 0, y: 106, w: 240, h: 16 }), // selectSubTitle 0x45d88..0x45dac
    cancel: Object.freeze({ x: 0, y: 391, w: 240, h: 9 }), // KeywordMenu_checkTouchPoint 0x5a5a0..0x5a5cc
    arrows: Object.freeze({ left: { x: 48, y: 3, w: 9, h: 11 }, right: { x: 186, y: 3, w: 9, h: 11 } }), // drawLeftRight anchors + 9x11 children
  }),
  // Item grid: 6 cols x 2 rows, origin (120-0x43, 200-0x47), pitch 0x18,
  // cell 21x21 round r2 0x1E2217 a0x64 (ItemMenu_drawBg 0x58478/0x5841c/0x584f4
  // + literal 0x001e2217 @0x586c8); child 2 = merge glow, child 3 = SELECTED
  // cell art REPLACING the rect (0x584f0 beq 0x58648), child 4 = the single
  // selection CURSOR drawn by ItemMenu_Render 0x5876c (never a per-cell dot).
  grid: Object.freeze({ x0: 53, y0: 129, step: 24, cols: 6, rows: 2, cell: 21, cellAlphaPct: 0x64, cellRgb: '#1e2217', radius: 2, mergeChild: 2, frameChild: 3, cursorChild: 4 }),
  // Name plate: drawEdgeDrawBox(120, 323, 123, 18, anchor 0x12, a0x3c, edge
  // 0x383838, fill 0) -> aligned (59,314) (ItemMenu_drawItemNameBox 0x58304..
  // 0x5833c); text white HF anchor 1 at (120, 323-5=318) (0x58380).
  nameBox: Object.freeze({ x: 120, y: 323, w: 123, h: 18, anchor: 0x12, alphaPct: 0x3c, edge: '#383838', fill: '#000000', textX: 120, textY: 318, textAnchor: 1 }),
  dscBox: Object.freeze({ y: 346 }), // ItemMenu_drawBg 0x58694 -> drawItemDscBox(400-0x36)
  // ItemPop action band (drawItemPopup 0x574c0): the frame is (0, 257, 240, 22)
  // style 2 a0x64; the FOUR actions lay out HORIZONTALLY, not stacked rows —
  // labels HF left-anchored at (elem.x + 29i, elem.y + 6) = (63+29i, 263)
  // (0x57554 add r8,r6,sb / 0x575a0 r1 = x / 0x575b0 y = [sp,#0x14] = y+6),
  // the selected cursor a DM_FillRoundRectRGB 26x16 r4 #7b7e6e a0x64 at
  // (elem.x - 2 + 29i, elem.y + 3) = (61+29i, 260) (0x5762c..0x57670).
  // Colours: selected white (0x57670 mvn), normal 0x6e6e6e (0x5768c), the
  // transfer row 0x2f2f2f while _itemMergeIdx[6] == -2 (0x57690).
  // elem.x = (W-0x75)/2 + 2 = 63 / elem.y = H-0x8f = 257 (0x577ec..0x57810).
  popup: Object.freeze({ x: 63, y: 257, w: 117, h: 22, colW: 29, rowH: 29, boxW: 26, boxH: 16, labelX: 61, textX0: 63, textY: 263, cursorY: 260, frameW: 240, frameH: 22, edge: '#383838', body: '#000000' }), // rowH is the pitch under its OLD name (the live owner popupRowAt still stacks the hit zones with it — the axis move is a named owner DIFF); mode-2 frame edges 0x383838 @0x62774
  keyword: Object.freeze({
    cats: Object.freeze({ x: 84, y0: 129, step: 20, wNormal: 14, wSelected: 16, h: 15, count: 4 }), // checkTouchPoint 0x5a6e8 (200-0x47=129) / 0x5a6ec (120-0x24=84), step 0x14, w 0xe/0x10 h 0xf @0x5a718..0x5a734
    // 8 cols x 4 rows: x-pitch 0x18=24 (drawBg 0x59f34), y-pitch 0x17=23
    // (0x59fe8) — the old port had 23/24 swapped (those are the TOUCH cell
    // extents from setTouchZone 0x5aea4, elem[0xe]/[0x10]).
    cells: Object.freeze({ x0: 26, y0: 167, pitchX: 24, pitchY: 23, cellW: 21, cellH: 21 }),
    scrollbar: Object.freeze({ x: 222, y: 160, len: 89 }), // drawBg 0x5a014..0x5a044 (120+0x66, 200-0x28, 0x59)
  }),
  charRows: Object.freeze({ y0: 150, step: 19, xNormal: 50, xSelected: 43, wNormal: 141, wSelected: 154, h: 15, nameX: 87, jobX: 153 }), // drawBg 0x2f89c (200-0x32)/0x2f9ec (0x13)/0x2f938+0x2fa18 (0x8d/0x9a anchor 0x11 -> aligned 50/43); drawChar 0x2ee44/0x2ee64 (120∓0x21)
  optRows: Object.freeze({ x0: 54, y0: 170, step: 20, w: 140, h: 16, mode: 0x11 }), // SysMenu_Render 0x49be0: sub r6,r6,#0x1e @0x49c28 -> 200-30 = 170 (+20r @0x49ccc)
  // MiniMap_Render: frame (0, 200-0x47, 240, 0xbb) mode 1 a0x3c @0x495ec/
  // 0x49684/0x49694 (frame width = lcdG+0x4c = 240 — the old frameW 60 was
  // wrong); title (120, 200-0x37=145) anchor 1 @0x49600; buttons (120-0x6e=
  // 10, 200-0x1a=174, +17k) @0x495f8/0x495f4/0x497dc.
  map: Object.freeze({ frameX: 0, frameY: 129, frameW: 240, frameH: 187, titleX: 120, titleY: 145, buttonX: 10, buttonY0: 174, buttonStep: 17, buttonW: 20, buttonH: 15 }),
  tgm: Object.freeze({ // t/T_GM (bank 1) ids used by the leaves
    emptySlot: 0, use: 1, combine: 2, disassemble: 3, transfer: 4,
    returnToGame: 14, save: 15, help: 16, quit: 17,
    catName: 25, ageUnit: 30, heightUnit: 31, lockedKeyword: 32, unknownKeyword: 33, floor: 35,
  }),
  tmainm: Object.freeze({ achievement: 13, unacquiredKeyword: 19, slash: 21 }), // t/T_MAINM (bank 4)
});

/** Leaf geometry the builders/painter share (every value cited inline). */
export const ROP2_LEAF_GEOMETRY = Object.freeze({
  item: Object.freeze({
    slots: 12, // ItemMenu_init 0x58850 (rows 2, cols 6, total 12 — one fixed page, no paging)
    // ItemMenu_drawBg 0x5849c (y+0xa stashed) / 0x58548 (x+0xa) ->
    // Item_DrawItemIcon2(x+0xa, y+0xa); GM_DrawEffect anchor 0x12 (0x57944)
    // over 19x16 IMG_I children -> box (x+1, y+2) INSIDE the 21px cell.
    icon: Object.freeze({ dx: 10, dy: 10, anchor: 0x12, alphaNormalPct: 0x32, alphaSelectedPct: 0x64 }),
    empty: Object.freeze({ bank: 'GMEM', child: 0 }), // Item_DrawItemIcon2 negative branch 0x579c0 (_cGMImage child 0, 5x5, same centre)
    cursor: Object.freeze({ dx: -2, dy: 1 }), // ItemMenu_Render 0x58724 (elem.x-2) / 0x58728 (elem.y+1)
  }),
  scrollbar: Object.freeze({ arrow: '#9c9a9c', track: '#3c3c3c', thumb: '#999999' }), // drawScrollBar literals @0x623d4 / 0x62350 / 0x623dc
  keyword: Object.freeze({
    perPage: 32, cols: 8, rows: 4, // KeywordMenu_init 0x5a52c mov #4 / 0x5a534 mov #8 / 0x5a544 setPage 0x20
    rect: Object.freeze({ dx: -4, dy: -2, size: 21, radius: 4, alphaPct: 0x50 }), // drawIcon 0x59b98 (x-4) / 0x59bb0 (y-2) / 0x59bc0 (r4, 0x50)
    colors: Object.freeze({ gridSelSame: '#cea35d', gridSame: '#342917', gridSel: '#959595', gridNormal: '#1e2217', stripSame: '#342917', stripNormal: '#1e2217' }), // drawIcon 0x59b4c..0x59bc0 same-room/selected table
    icons: Object.freeze({ childSw1: 14, childOther: 15, childSelected: 15, unacquired: Object.freeze({ bank: 'GMEM', child: 0, dx: 4, dy: 6 }), badgeSel: 9, badgeNormal: 10, badgeDx: -2, badgeDy: 12, cursor: 4, cursorDx: -4, cursorDy: -1 }), // 0x59bc4/0x59bcc + jump table base 0x59ca4 (sw0 dot, sw1->14, sw2/3->15, selected->15); 0x59bd4; 0x59c04..0x59c2c badge; 0x59cf4..0x59d04 cursor
    strip: Object.freeze({ fill: Object.freeze({ x: 80, y: 141, w: 84, h: 6, rgb: '#7b7e6e', alphaPct: 0x50 }), x0: 84, y: 144, step: 20, childNormal: 18, childCurrent: 19, anchor: 12, cursorDx: -4, cursorY: 129 }), // drawTab 0x5927c..0x5928c (strip), 0x592a0 (x-1 current), 0x592c8/0x5930c (18/19 anchor 12), 0x59340..0x59358 (cursor x-4, y 144-15, anchor 9)
    footer: Object.freeze({
      box: Object.freeze({ x: 120, y: 277, w: 136, h: 18, anchor: 0x11, alphaPct: 0x64, edge: '#383838', fill: '#000000' }), // drawBg 0x5a3e4..0x5a424 (200+0x4d, 0x88, 0x12, 0x11, a0x64, edge @0x5a4d4) -> aligned (52,277)
      titleY: 281, roomY: 355, catY: 371, // 0x5a42c (277+4); dsc 346 + getDscTextYMargin()=9 → 355 (0x5a330); second line + HEIGHT_HAN(11)+5 = 371 (0x5a36c)
      colors: Object.freeze({ roomSame: '#cea35d', roomOther: '#959595', cat: '#ffffff', text: '#ffffff', strip: '#cea35d', unknown: '#677138' }), // 0x5a490 / 0x5a4cc / 0x5a130; '?' mode colour 0x677138 (0x5a28c..0x5a2c8)
    }),
  }),
  char: Object.freeze({
    perPage: 9, // CharMenu_init 0x2fee0 setPage(9); drawBg row index capped at 8 (0x2f8fc)
    pill: Object.freeze({
      alphaPct: 0x64, // drawSelRectColor forwards PERCENT 100 (0x62e94 mov ip,#0x64)
      selFill: '#444738', selEdge: '#e1bd76', normalFill: '#1e2217', normalEdge: '#505342', // drawMenuSelRect 0x62e60 literals @0x62eac..0x62eb8; drawSelRectColor 0x62d48: fill (x+3,y,w-6,h) + edges (x,y+1,1,h-2),(x+1,y,2,h),(x+w-3,y,2,h),(x+w-1,y+1,1,h-2)
    }),
    scrollbar: Object.freeze({ x: 203, y: 150, len: 148 }), // drawBg 0x2fa80..0x2fa90 (120+0x53, 150, 0x94)
    text: Object.freeze({ dy: 2, anchor: 1, sel: '#ffffff', normal: '#888888', knownSel: '#de7862', knownNormal: '#552e1f' }), // drawChar 0x2ee34 (anchor 1) + y+2; colour literals @0x2fab0/0x2fab4/0x2fab8
  }),
  profile: Object.freeze({
    band: Object.freeze({ x: 0, y: 154, w: 240, h: 85, alphaPct: 0x46 }), // CharInfoMenu_drawBg 0x2ef28 (200-0x2e) / 0x2ef08 (0x55) / 0x2ef3c (0x46)
    portrait: Object.freeze({ x: 120, y: 206, anchor: 0x12, actionNormal: 22, actionKnown: 23, actionHidden: 24 }), // 0x2ef94 SP_drawSprite (CX, CY+6) anchor 0x12; actions per spec step 18
    labels: Object.freeze({ bank: 'GMEM', child0: 13, x: 33, y0: 159, step: 13, count: 5 }), // 0x2efc8 child #0xd, x = 21+12, y = 154+5+13k, 0x2f014 step 0xd; sizes 29x5/22x5/14x5/25x5/13x5
    separators: Object.freeze({ x: 21, y0: 166, step: 13, w: 41, h: 1, rgb: '#374430' }), // 0x2f024 (w 0x29)
    fields: Object.freeze({ x: 67, iconY: 158, nameY: 171, ageY: 184, heightY: 197, jobY: 210, sexChild0: 7, anchor: 0, color: '#ffffff', rowStep: 13 }), // 0x2f030 white; 0x2f060 x = 21+0x2e = 67, baseY 154+4; rows +0/+13/+26/+39/+52; fmt '%d%s' @0x85e18
    grid: Object.freeze({ x0: 21, y0: 248, pitchX: 24, pitchY: 23, cols: 5, rowsPerPage: 2, perPage: 10, cell: 21, radius: 4, alphaPct: 0x50, selFill: '#7a7d6d', normalFill: '#1e2217', iconDx: 3, iconDy: 3, childNormal: 18, childSelected: 19, badgeSel: 9, badgeNormal: 10, badgeDx: 2, badgeDy: 14, cursorChild: 4, cursorDy: 1 }), // 0x2f1f4..0x2f334 (x0 = 120-0x63, last col 120-3, y0 = 200+0x30, pitch 0x17) + drawIcon 0x2eca4 (0x2edd8/0x2ede0 colours; 0x2ed10/0x2ed18 children 19/18; 0x2eda8..0x2edbc badge; 0x2ed94 cursor)
    footer: Object.freeze({ box: Object.freeze({ x: 21, y: 336, w: 117, h: 18, anchor: 9, alphaPct: 0x64, edge: '#383838', fill: '#000000' }), titleX: 79, titleY: 340 }), // 0x2f338..0x2f3f0 (400-0x40=336, 0x75, anchor 9; title 120-0x29 = 79, y 340)
  }),
  map: Object.freeze({
    frame: Object.freeze({ x: 0, y: 129, w: 240, h: 187, alphaPct: 0x3c, mode: 1, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] }), // drawPopupFrame_XYWH 0x62520 mode 1 (0x62618.., literals 0x62774..0x62780)
    buttons: Object.freeze({ x: 10, y0: 174, step: 17, w: 20, h: 15, radius: 4, alphaPct: 0x64, currentRect: '#7d846a', normalRect: '#1e2217', currentText: '#1e2217', normalText: '#374430', labelX: 20, labelDy: 3, anchor: 1 }), // 0x4975c..0x49780 (w 0x14, h 0xf, r4, a0x64; rect colours @0x498f8/0x498fc with movne/moveq swap); label (x+10, y+3) @0x49714/0x497b4, text colour default 0x374430 (@0x496d4) / current 0x1E2217 (0x49764 moveq r5,sb)
    floorIds: Object.freeze([35, 36, 37, 38, 39]), // T_GM[0x23+k] '1F'..'5F' (0x49718)
    floors: Object.freeze([6, 13, 20, 29, 36]), // _iMapIdx @0x8d474 (ldrsb >= chain 0x495fc..0x49674; floor = first i with bound >= miniMapIdx else 5)
    origin: Object.freeze({ x: 135, y: 232 }), // (CX+0xf, CY+0x20) @0x4985c/0x49858
    highlightRgb: '#7d846a', // @0x498fc
    // int16 tables dumped from .data by the leaves pass (37 rooms + 0 term):
    rectX: Object.freeze([11, -44, -44, -3, -68, -41, 11, -64, -52, -15, 16, -52, 16, 53, 15, -46, -19, -69, 15, -31, -62, -67, -64, -36, -4, 28, -64, -36, -4, 28, 33, -27, -66, 33, -27, -66, -19]), // _iMapRectX @0x8d344
    rectY: Object.freeze([-54, -54, -21, -21, -21, 13, 13, -17, -53, -17, -53, 16, 16, -48, -52, -52, -20, -20, 17, 17, 17, -18, -36, -47, -47, -47, 15, 15, 15, 15, -43, -53, -43, 7, 14, 7, -18]), // _iMapRectY @0x8d390
    rectW: Object.freeze([49, 58, 44, 63, 27, 55, 49, 52, 60, 55, 40, 60, 52, 15, 48, 64, 60, 53, 49, 49, 34, 134, 22, 30, 30, 30, 22, 30, 30, 30, 33, 63, 42, 33, 63, 42, 35]), // _iMapRectW @0x8d3dc
    rectH: Object.freeze([36, 36, 37, 37, 37, 36, 36, 36, 39, 36, 39, 39, 39, 29, 32, 35, 40, 40, 38, 38, 38, 36, 21, 32, 32, 32, 21, 32, 32, 32, 35, 38, 35, 35, 38, 35, 35]), // _iMapRectH @0x8d428
  }),
  dscBox: Object.freeze({ // MenuFrame_drawItemDscBox 0x628cc, all at alpha 0x3c:
    // left/right 1px edges (0, y+3, 1, 400-y-3) & (239, …) + bottom (0,399,240,1)
    // in 0x4B4D4B (@0x62a38), rows y+1/y+2/y+3 in 0x898989/0x575757/0x292929
    // (@0x62a3c..0x62a44), body (0, y+3, 240, 400-y-1) in 0x080808 (@0x62a48).
    alphaPct: 0x3c, edges: '#4b4d4b', top: ['#898989', '#575757', '#292929'], body: '#080808',
    // drawDscBoxFrameText 0x63064: text x margin 0xa, y = 346 + 9 = 355,
    // wrap width W-0x14 = 220, colour 0x00FFFFFF.
    textX: 10, textYOffset: 9, textWidth: 220,
  }),
});

/** Text_getText(bank, id) over content.json banks (0x75c38 semantics). */
/**
 * @param {any} content
 * @param {number} bank
 * @param {number} id
 * @returns {any}
 */
export function roP2Text(content, bank, id) {
  return getRoP2Text(content, bank, id);
}

/** T_GM (bank 1) lookup — host-compatible shim (app.js notices use it). */
/**
 * @param {any} content
 * @param {number} id
 * @returns {any}
 */
export function roP2MenuText(content, id) {
  return roP2Text(content, ROP2_TEXT_BANK_TGM, id);
}

/* HF_GetWidth @0x524dc / HF_GetWidth2 @0x523cc anchor width over real glyph advances + initial 1 unit. */
/**
 * @param {string} text
 * @returns {number}
 */
export function hfWidth(text) {
  return rop2HfGetWidth(text);
}

/** HF_DrawTextAnchorH 0x55f00 anchor: 1 = CENTER (x - w/2), 2 = RIGHT
 *  (x - w), anything else = LEFT. */
/**
 * @param {number} x
 * @param {string} text
 * @param {number} anchor
 * @returns {number}
 */
export function hfAnchorX(x, text, anchor) {
  if (anchor === 1) return x - (hfWidth(text) >> 1);
  if (anchor === 2) return x - hfWidth(text);
  return x;
}

/**
 * MenuFrame element record (setSelMenu 0x61350 — 22 bytes: [0]sel [1]total
 * [2]rowsPerPage [3]cols [4]perPage [5]pageCount, [0xa]x [0xc]y [0xe]cellW
 * [0x10]cellH) + the paging math every paged leaf shares. `sel` is the GLOBAL
 * entry index.
 */
export function createMenuElement({ total = 0, rowsPerPage = 1, cols = 1, perPage = 0, x = 0, y = 0, cellW = 0, cellH = 0 } = {}) {
  const elem = { sel: 0, total, rowsPerPage, cols, perPage, pageCount: 1, x, y, cellW, cellH };
  setMenuPage(elem, perPage > 0 ? perPage : rowsPerPage * cols);
  return elem;
}
/** MenuFrame_setPage 0x61508: perPage = n, pageCount = floor((total-1)/n)+1. */
/**
 * @param {Record<string, any>} elem
 * @param {number} n
 * @returns {Record<string, any>}
 */
export function setMenuPage(elem, n) {
  elem.perPage = n;
  elem.pageCount = n > 0 && elem.total > 0 ? Math.floor((elem.total - 1) / n) + 1 : 1;
  return elem;
}
/** MenuFrame_getCurPage 0x6152c. */
/**
 * @param {Record<string, any>} elem
 * @returns {number}
 */
export function menuCurPage(elem) {
  return elem.perPage <= 1 ? 1 : Math.floor(elem.sel / elem.perPage) + 1;
}
/** MenuFrame_getStartIdxPage 0x6176c. */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuStartIdx(elem, page = menuCurPage(elem)) {
  return (page - 1) * elem.perPage;
}
/* Entries the page renders (getLinePerPage's n @0x61560..0x61584). */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuEntriesOnPage(elem, page = menuCurPage(elem)) {
  if (elem.total === 0) return 0;
  return elem.pageCount > page ? elem.perPage : ((elem.total - 1) % elem.perPage) + 1;
}
/** MenuFrame_getLinePerPage 0x6155c: rows on the current page. */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuLinePerPage(elem, page = menuCurPage(elem)) {
  return Math.floor((elem.cols - 1 + menuEntriesOnPage(elem, page)) / elem.cols);
}
/** MenuFrame_getMaxLine 0x615ac. */
/**
 * @param {Record<string, any>} elem
 * @returns {number}
 */
export function menuMaxLine(elem) {
  return Math.floor((elem.total + elem.cols - 1) / elem.cols);
}
/** MenuFrame_shiftRow 0x615d0 (keyUpDown 0x616e0 maps UP->up, DOWN->down). */
/**
 * @param {Record<string, any>} elem
 * @param {string} dir
 * @returns {number}
 */
export function menuShiftRow(elem, dir) {
  const cols = elem.cols;
  const maxLine = menuMaxLine(elem);
  if (dir === 'up') {
    if (elem.sel >= cols) elem.sel -= cols;
    else {
      elem.sel += cols * (maxLine - 1);
      if (elem.sel >= elem.total) elem.sel = elem.total - 1;
    }
  } else {
    if (elem.total - cols > elem.sel) elem.sel += cols;
    else {
      elem.sel -= cols * (maxLine - 1);
      if (elem.sel < 0) elem.sel = elem.total - 1;
    }
  }
  if (elem.sel < 0) elem.sel = 0;
  if (elem.total > 0 && elem.sel >= elem.total) elem.sel = elem.total - 1;
  return elem.sel;
}
/** MenuFrame_shiftCurSel3 0x6126c / keyLeftRight 0x612f4. */
/**
 * @param {Record<string, any>} elem
 * @param {string} dir
 * @returns {number}
 */
export function menuShiftCurSel(elem, dir) {
  if (elem.total <= 0) return elem.sel;
  elem.sel = dir === 'left'
    ? (elem.sel - 1 + elem.total) % elem.total
    : (elem.sel + 1) % elem.total;
  return elem.sel;
}

/** In-game keyword list (KeywordMenu_init 0x5a4d8: `_bInGame != 0` totals
 *  `GameData_getCountEnableKeywordType`, `_bInGame == 0` totals
 *  `GameData_getCountAllKeywordType`). In-game REQUIRES the enabled predicate
 *  (nonzero switch per getKeywordType passes 1/2/3) — without one the list
 *  fails closed to empty, because an over-permissive gate IS the pack-2
 *  spoiler defect. Out-of-game lists all (extra.kwEnabled or null). Paging
 *  recomputes from this gated total via createMenuElement (setPage 0x61508). */
/**
 * @param {MenuExtra} [extra]
 * @returns {any}
 */
function keywordListPredicate(extra = {}) {
  const pred = typeof extra.kwEnabled === 'function' ? extra.kwEnabled : null;
  if (extra.inGame === true) return pred ?? (() => false);
  return pred;
}

/* The in-game keyword list in native `_enAbledKeywordIdx` order ([sw1
 *  desc][sw2 desc][sw3 desc] @0x41f8c/@0x41ed4) when exact per-entry switch
 *  states ride along (extra.kwSwitch function|Map); otherwise the catalog
 *  order (hub @0x41e44, and degraded hosts without state reads). The list
 *  and the detail page share this order so the cursor positions agree. */
/**
 * @param {any} content
 * @param {number} cat
 * @param {MenuExtra} [extra]
 * @returns {any[]}
 */
function keywordListIds(content, cat, extra = {}) {
  const ids = enabledKeywordIds(content, cat, keywordListPredicate(extra));
  if (extra.inGame === true && (typeof extra.kwSwitch === 'function' || extra.kwSwitch instanceof Map)) {
    return orderInGameKeywordIds(ids, switchResolver(extra.kwSwitch, null, 0));
  }
  return ids;
}

/** Resolve a per-entry native switch value (0 unseen / 1 heard / 2 new / 3
 *  read). extra.kwSwitch|profileSwitch may be a function or Map; else fall
 *  back to the host `seen` set; else 0. */
/**
 * @param {any} switchMap
 * @param {any} seen
 * @param {number} [fallback]
 * @returns {(id: number) => number}
 */
function switchResolver(switchMap, seen, fallback = 0) {
  if (typeof switchMap === 'function') return (id) => { const v = switchMap(id); return Number.isInteger(v) ? v : fallback; };
  if (switchMap instanceof Map) return (id) => { const v = switchMap.get(id); return Number.isInteger(v) ? v : fallback; };
  if (seen instanceof Set) return (id) => (seen.has(id) ? fallback : 0);
  return () => fallback;
}

/**
 * The bag is the u8 type table (Item_insertItem at 0x56ee0 `and #0xff`).
 * @param {any} t raw slot value
 * @returns {number} the item type, or -1 for the empty slot
 */
function itemSlotType(t) {
  return Number.isInteger(t) && t !== -1 ? t & 0xff : -1;
}

/**
 * ItemMenu browse state: an explicit itemState wins, else popupOpen stands
 * for the ItemPop (1), else a merge pick stands (2), else browse (0).
 * @param {MenuState} menu
 * @returns {number}
 */
function resolveItemLeafState(menu) {
  if (menu.itemState !== undefined && menu.itemState !== null) return menu.itemState;
  if (menu.popupOpen) return 1;
  if (menu.mergeFirst !== null && menu.mergeFirst !== undefined) return 2;
  return 0;
}

/**
 * ItemPop_drawWarningText at 0x57440 (the ItemMenu_Render state switch
 * at 0x58774): state 2 -> T_GM[9], 3 -> T_GM[7], 4 -> T_GM[13], state 0 with
 * _iWarningText != -1 -> T_GM[_iWarningText] (6 after a merge).
 * @param {MenuState} menu
 * @param {number} itemState
 * @returns {number | null}
 */
function resolveItemWarningId(menu, itemState) {
  if (itemState === 2) return 9;
  if (itemState === 3) return 7;
  if (itemState === 4) return 13;
  if (itemState === 0 && Number.isInteger(menu.warningText) && menu.warningText !== -1) return menu.warningText;
  return null;
}

/**
 * Shared context for the item-leaf section builders.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @returns {Record<string, any>}
 */
function createItemLeafContext(menu, snap, content, g) {
  const slots = Array.isArray(snap?.inventory) ? snap.inventory : [];
  // _itemMenu[0] as the guest holds it: the cursor may stand on slot 12
  // after a two-result merge (ItemMenu_KeyPressed @0x58b18 add #1) — it is
  // drawn one row below the grid and selects no cell.
  const sel = Number.isInteger(menu.sel) ? menu.sel : 0;
  // drawItemNameBox @0x58358 / drawDscBox @0x582bc read Item_getItem(_itemMenu[0]).
  let cur = -1;
  if (Number.isInteger(menu.curItemType)) cur = menu.curItemType;
  else if (sel >= 0 && sel < slots.length) cur = itemSlotType(slots[sel]);
  const curItem = cur >= 0 ? content?.itemById?.get(cur) : null;
  return {
    menu, content, g, slots, sel, cur, curItem,
    itemState: resolveItemLeafState(menu),
    grid: g.grid,
    item: ROP2_LEAF_GEOMETRY.item,
  };
}

/**
 * The fixed 12-slot 6x2 grid cells (ItemMenu_drawBg 0x583e8).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemGridCells(draws, ctx) {
  const { menu, content, slots, sel, itemState, grid, item } = ctx;
  for (let n = 0; n < item.slots; n += 1) {
    const col = n % grid.cols;
    const row = Math.floor(n / grid.cols);
    const x = grid.x0 + col * grid.step; // 53, 77, 101, 125, 149, 173
    const y = grid.y0 + row * grid.step; // 129, 153
    const selected = n === sel;
    if (selected) draws.push({ kind: 'cell-sel-art', bank: 'CMENU', child: grid.frameChild, x, y, anchor: 9 }); // 0x58648 REPLACES the rect
    else draws.push({ kind: 'cell', x, y, size: grid.cell, radius: grid.radius, rgb: grid.cellRgb, alphaPct: grid.cellAlphaPct }); // 0x584f4
    const alphaPct = selected ? item.icon.alphaSelectedPct : item.icon.alphaNormalPct; // 0x58524 #0x32 / 0x58668 #0x64
    const type = n < slots.length ? itemSlotType(slots[n]) : -1;
    if (type >= 0) {
      // ItemData_DrawItemIcon @0x567b8: Gbm child = the item TYPE itself.
      draws.push({ kind: 'slot-icon', bank: 'I', child: content?.itemById?.get(type)?.iconIdx ?? type, cx: x + item.icon.dx, cy: y + item.icon.dy, anchor: item.icon.anchor, alphaPct }); // 0x58548 Item_DrawItemIcon2 (alphaPct is the native percent; DM_change255Alpha @0x34b04 converts)
    } else {
      draws.push({ kind: 'slot-icon', bank: 'GMEM', child: item.empty.child, cx: x + item.icon.dx, cy: y + item.icon.dy, anchor: item.icon.anchor, alphaPct }); // empty: 0x579c0 _cGMImage child 0
    }
    // ItemPop_isSelectedMergeItem @0x5723c: state 2 AND the ItemPop slot.
    if (itemState === 2 && menu.mergeFirst === n) draws.push({ kind: 'merge-glow', bank: 'CMENU', child: grid.mergeChild, x, y, anchor: 9, alpha255: 0xc8 }); // 0x58584..0x585fc GM_DrawEffect BYTE (0xc8=200 is itself proof: percent slots never exceed 100)
  }
}

/**
 * Name plate + description box for the cursor item.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemNamePlate(draws, ctx) {
  const { content, g, curItem } = ctx;
  draws.push({ kind: 'name-plate', ...g.nameBox, text: curItem ? curItem.name : roP2MenuText(content, g.tgm.emptySlot) }); // 0x58304; empty -> T_GM[0]
  draws.push({ kind: 'dsc-box', y: g.dscBox.y }); // drawItemDscBox(346) 0x58694
  if (curItem?.dsc) draws.push({ kind: 'desc', x: ROP2_LEAF_GEOMETRY.dscBox.textX, y: g.dscBox.y + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, width: ROP2_LEAF_GEOMETRY.dscBox.textWidth, color: '#ffffff', text: curItem.dsc }); // drawDscBoxFrameText(0,346,dsc,1)
}

/**
 * The single selection cursor (ItemMenu_Render at 0x58700), hidden while the
 * popup stands (state 1).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemCursor(draws, ctx) {
  const { grid, itemState, sel } = ctx;
  if (itemState === 1) return;
  // ItemMenu_Render @0x58730..0x5875c: smull 0x2aaaaaab = sel / 6 (C), sel % 6.
  const row = Math.trunc(sel / grid.cols);
  const col = sel - row * grid.cols;
  draws.push({ kind: 'cell-cursor', bank: 'CMENU', child: grid.cursorChild, x: grid.x0 + ROP2_LEAF_GEOMETRY.item.cursor.dx + grid.step * col, y: grid.y0 + ROP2_LEAF_GEOMETRY.item.cursor.dy + grid.step * row, anchor: 9 }); // ItemMenu_Render 0x58758/0x5875c
}

/**
 * The ItemPop action band (drawItemPopup 0x574c0), state 1 only.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemPopup(draws, ctx) {
  const { menu, content, g, itemState } = ctx;
  if (itemState !== 1) return;
  draws.push({ kind: 'popup-frame', x: 0, y: g.popup.y, w: g.popup.frameW, h: g.popup.frameH, alphaPct: 0x64, mode: 2, edge: g.popup.edge, body: g.popup.body });
  const labels = [g.tgm.use, g.tgm.combine, g.tgm.disassemble, g.tgm.transfer];
  for (let i = 0; i < 4; i += 1) {
    const colX = i * g.popup.colW;
    // drawItemPopup @0x5754c: the dead transfer column is tested FIRST —
    // grey 0x2f2f2f, no cursor box (@0x575cc..0x575e0).
    if (i === 3 && menu.transferDisabled) {
      draws.push({ kind: 'popup-label', x: g.popup.textX0 + colX, y: g.popup.textY, text: roP2MenuText(content, labels[i]), color: '#2f2f2f' });
      continue;
    }
    const selected = i === menu.popupSel;
    if (selected) draws.push({ kind: 'popup-cursor', x: g.popup.labelX + colX, y: g.popup.cursorY, w: g.popup.boxW, h: g.popup.boxH, rgb: '#7b7e6e', alphaPct: 0x64 }); // 0x5762c: (elem.x-2+29i, elem.y+3)
    draws.push({ kind: 'popup-label', x: g.popup.textX0 + colX, y: g.popup.textY, text: roP2MenuText(content, labels[i]), color: selected ? '#ffffff' : '#6e6e6e' }); // 0x57554: left-anchored at elem.x + 29i
  }
}

/**
 * The warning band (ItemPop_drawWarningText at 0x57440): the band is
 * drawBackLine at 0x573e8 = drawPopupFrame_XYWH(0, popup.y, W, 0x18, mode 2,
 * 0x3c); the text is centred at (CX, popup.y + 8) in the current colour.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemWarning(draws, ctx) {
  const { menu, content, g, itemState } = ctx;
  const warning = resolveItemWarningId(menu, itemState);
  if (warning === null) return;
  draws.push({ kind: 'popup-frame', x: 0, y: g.popup.y, w: g.popup.frameW, h: 0x18, alphaPct: 0x3c, mode: 2, edge: g.popup.edge, body: g.popup.body, band: 'warning' });
  draws.push({ kind: 'text', text: roP2MenuText(content, warning), x: 120, y: g.popup.y + 8, anchor: 1, color: '#ffffff', band: 'warning' });
}

/** ItemMenu_drawBg 0x583e8 + ItemMenu_Render 0x58700: fixed 12-slot 6x2 grid,
 *  NO paging; per-cell bg, centre-anchored icon, single cursor.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @returns {MenuDrawOp[]}
 */
function itemLeafDraws(menu, snap, content, g) {
  const ctx = createItemLeafContext(menu, snap, content, g);
  /** @type {MenuDrawOp[]} */ const draws = [];
  pushItemGridCells(draws, ctx);
  pushItemNamePlate(draws, ctx);
  pushItemCursor(draws, ctx);
  pushItemPopup(draws, ctx);
  pushItemWarning(draws, ctx);
  // EventMgr_drawEvtPopup(0x3c) @0x587b0 while the item notify stands (type
  // 0, param = the item): painted by the host with the acquisition plan.
  if (Number.isInteger(menu.notifyItem)) draws.push({ kind: 'evt-popup', type: 0, itemId: menu.notifyItem & 0xff, alphaPct: 0x3c });
  return draws;
}

/**
 * Keyword cell background colour (0x59b4c..0x59bc0 colour table).
 * @param {any} kw ROP2_LEAF_GEOMETRY.keyword
 * @param {boolean} selected
 * @param {boolean} sameRoom
 * @param {boolean} gridFocus
 * @returns {string}
 */
function keywordCellRgb(kw, selected, sameRoom, gridFocus) {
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
 * KeywordMenu_drawIcon 0x59b18 per-cell art (icons only, NEVER text).
 * @param {{x:number,y:number,sw:number,selected:boolean,sameRoom:boolean,gridFocus:boolean,out:MenuDrawOp[]}} o
 * @returns {void}
 */
function keywordCellArt(o) {
  const { x, y, sw, selected, sameRoom, gridFocus, out } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const rgb = keywordCellRgb(kw, selected, sameRoom, gridFocus);
  out.push({ kind: 'kw-rect', x: x + kw.rect.dx, y: y + kw.rect.dy, size: kw.rect.size, radius: kw.rect.radius, alphaPct: kw.rect.alphaPct, rgb });
  if (sw === 0) {
    out.push({ kind: 'kw-icon', bank: kw.icons.unacquired.bank, child: kw.icons.unacquired.child, x: x + kw.icons.unacquired.dx, y: y + kw.icons.unacquired.dy, anchor: 9 }); // 0x59bd4
  } else {
    // KeywordMenu_drawIcon @0x59bc4: when gridFocus == 0, every nonzero switch uses CMENU 14
    // 0x59c9c jump table + selected override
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
  if (selected && gridFocus) out.push({ kind: 'kw-cursor', bank: 'CMENU', child: kw.icons.cursor, x: x + kw.icons.cursorDx, y: y + kw.icons.cursorDy, anchor: 9 }); // 0x59cf4
}

/**
 * The keyword ids the leaf lists: an explicit menu/extra list wins, else
 * the gated catalog list for the category.
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {number} cat
 * @param {MenuExtra} extra
 * @returns {any[]}
 */
function resolveKeywordLeafIds(menu, content, cat, extra) {
  if (Array.isArray(menu?.kwList)) return menu.kwList;
  if (Array.isArray(extra?.kwList)) return extra.kwList;
  return keywordListIds(content, cat, extra);
}

/**
 * The caller's map index: extra.mapIndex, else snap.mapId, else menu.mapId.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @returns {number}
 */
function resolveKeywordMapIndex(menu, snap, extra) {
  if (Number.isInteger(extra.mapIndex)) return extra.mapIndex;
  if (Number.isInteger(snap?.mapId)) return snap.mapId;
  if (Number.isInteger(menu.mapId)) return menu.mapId;
  return 0;
}

/**
 * KeywordMenu_drawBg at 0x59de8-0x59e18: in-game, a tab whose
 * _iKeywordAccessStatus byte is 0 draws NO cells and no scroll bar (the
 * `beq 0x5a048` skips the whole list walk).
 * @param {MenuExtra} extra
 * @param {number} cat
 * @returns {boolean}
 */
function keywordTabClosed(extra, cat) {
  return extra.inGame === true && Array.isArray(extra.kwAccess) && extra.kwAccess[cat] === 0;
}

/**
 * Shared context for the keyword-leaf section builders.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} extra
 * @returns {Record<string, any>}
 */
function createKeywordLeafContext(menu, snap, content, g, extra) {
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const cat = Math.max(0, Math.min(g.keyword.cats.count - 1, menu.cat | 0));
  const getSwitch = switchResolver(extra.kwSwitch, extra.seen, 1); // seen => heard (1)
  const ids = resolveKeywordLeafIds(menu, content, cat, extra);
  const elem = createMenuElement({ total: ids.length, rowsPerPage: kw.rows, cols: kw.cols, perPage: kw.perPage, x: g.keyword.cells.x0, y: g.keyword.cells.y0, cellW: g.keyword.cells.cellW, cellH: g.keyword.cells.cellH });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.sel | 0));
  elem.sel = sel;
  const page = menuCurPage(elem);
  return {
    menu, content, g, extra, kw, cat, getSwitch, ids, elem, sel, page,
    start: menuStartIdx(elem, page),
    onPage: menuEntriesOnPage(elem, page),
    rows: menuLinePerPage(elem, page),
    mapIndex: resolveKeywordMapIndex(menu, snap, extra),
    gridFocus: !(menu.kwTab | 0),
    tabClosed: keywordTabClosed(extra, cat),
    footer: kw.footer,
    dscY: g.dscBox.y,
  };
}

/**
 * The paged keyword grid cells (nothing when the tab is closed in-game).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordGridCells(draws, ctx) {
  const { content, g, kw, ids, start, onPage, rows, sel, mapIndex, gridFocus, getSwitch, tabClosed } = ctx;
  if (tabClosed) return;
  for (let i = 0; i < onPage; i += 1) {
    const c = i % kw.cols;
    const r = Math.floor(i / kw.cols);
    if (r >= rows) break;
    const x = g.keyword.cells.x0 + c * g.keyword.cells.pitchX; // <= 26+24*7 = 194
    const y = g.keyword.cells.y0 + r * g.keyword.cells.pitchY; // 167, 190, 213, 236
    const id = ids[start + i];
    const row = content?.keywordById?.get(id);
    if (!row) continue; // absence guard: never draw stale art for a missing entry
    keywordCellArt({ x, y, sw: getSwitch(id), selected: gridFocus && (start + i) === sel, sameRoom: row.roomIdx === mapIndex, gridFocus, out: draws });
  }
}

/**
 * Category strip (KeywordMenu_drawTab 0x59238): fill + 4 ICONS only. The
 * category NAME is not drawn on the strip — it appears in the footer
 * (T_GM[25+type] at 0x5a350); the old port's 160x15 fill + name was invented.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordStrip(draws, ctx) {
  const { g, kw, cat, gridFocus } = ctx;
  draws.push({ kind: 'kw-strip-fill', ...kw.strip.fill });
  for (let i = 0; i < g.keyword.cats.count; i += 1) {
    const x = kw.strip.x0 + i * kw.strip.step;
    const current = i === cat;
    draws.push({ kind: 'kw-tab', bank: 'CMENU', child: current ? kw.strip.childCurrent : kw.strip.childNormal, x: current ? x - 1 : x, y: kw.strip.y, anchor: kw.strip.anchor });
  }
  if (!gridFocus) draws.push({ kind: 'kw-tab-cursor', bank: 'CMENU', child: kw.icons.cursor, x: kw.strip.x0 + cat * kw.strip.step + kw.strip.cursorDx, y: kw.strip.cursorY, anchor: 9 });
}

/**
 * Strip-focus footer (KeywordMenu_drawBg at 0x5a140-0x5a14c): the caption
 * appears only out of game with an open keyword, or in game past an open
 * access byte.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordTabFooter(draws, ctx) {
  const { content, g, extra, cat, ids, getSwitch, footer, dscY } = ctx;
  draws.push({ kind: 'dsc-box', y: dscY });
  if (keywordTabClosed(extra, cat)) return;
  // KeywordMenu_drawBg strip caption (@0x5a05c-0x5a0e4 / @0x5a250):
  // in-game -> access byte > 0 ? T_GM[0x19+type];
  // out of game -> _iKeyOpenCnt <= 0 ? T_GM[33] : T_GM[0x19+type].
  let unknown = false;
  if (extra.inGame !== true) unknown = ids.reduce((/** @type {number} */ acc, /** @type {any} */ id) => acc + (getSwitch(id) !== 0 ? 1 : 0), 0) <= 0;
  const text = unknown ? roP2MenuText(content, g.tgm.unknownKeyword) : roP2MenuText(content, g.tgm.catName + cat);
  draws.push({ kind: 'text', text, x: 120, y: dscY + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, anchor: 1, color: footer.colors.strip, width: 240 }); // 0x5a138 colour 0x00CEA35D
}

/**
 * Grid-focus panel footer (KeywordMenu_drawBg 0x5a2cc family).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordPanelFooter(draws, ctx) {
  const { content, g, ids, sel, mapIndex, cat, getSwitch, footer, dscY } = ctx;
  const id = ids[sel];
  const row = id === undefined ? null : content?.keywordById?.get(id) ?? null;
  const sw = row ? getSwitch(id) : 0;
  if (row && sw === 1) {
    draws.push({ kind: 'dsc-box', y: dscY });
    draws.push({ kind: 'text', text: roP2MenuText(content, g.tgm.lockedKeyword), x: 120, y: footer.roomY, anchor: 1, color: footer.colors.unknown }); // '?' mode 0x5a28c
    pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat);
    return;
  }
  if (!row) {
    draws.push({ kind: 'dsc-box', y: dscY });
    return;
  }
  draws.push({ kind: 'dsc-box', y: dscY }); // 0x5a3e4
  draws.push({ kind: 'edge-box', ...footer.box }); // panel box (52,277) 136x18
  if (sw >= 2) draws.push({ kind: 'num-title', number: sel, text: row.subject ?? '', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: true }); // 0x5a398
  else draws.push({ kind: 'num-title', number: sel, text: roP2Text(content, ROP2_TEXT_BANK_TMAINM, g.tmainm.unacquiredKeyword), cx: 120, y: footer.titleY, color: footer.colors.text, catalog: false }); // 0x5a220 Text_getText(4, 19)
  pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat);
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function keywordLeafDraws(menu, snap, content, g, extra = {}) {
  const ctx = createKeywordLeafContext(menu, snap, content, g, extra);
  /** @type {MenuDrawOp[]} */ const draws = [];
  pushKeywordGridCells(draws, ctx);
  pushKeywordStrip(draws, ctx);
  if (!ctx.tabClosed && ctx.elem.pageCount > 1) draws.push({ kind: 'scrollbar', x: ctx.g.keyword.scrollbar.x, y: ctx.g.keyword.scrollbar.y, len: ctx.g.keyword.scrollbar.len, total: ctx.elem.pageCount, cur: ctx.page }); // drawBg 0x5a014
  if (!ctx.gridFocus) {
    pushKeywordTabFooter(draws, ctx);
    return draws;
  }
  if (ctx.tabClosed) {
    // KeywordMenu_drawBg @0x5a114 -> @0x5a140-0x5a14c: MenuFrame_drawItemDscBox
    // draws the empty description box, then _iKeywordAccessStatus[cat] == 0
    // returns @0x5a0b0 before any title frame, subject or room/category footer.
    draws.push({ kind: 'dsc-box', y: ctx.dscY });
    return draws;
  }
  pushKeywordPanelFooter(draws, ctx);
  return draws;
}

/** Room title line + category line shared by the '?' and panel footer modes
 *  (KeywordMenu_drawBg 0x5a2cc: room centred 0xCEA35D/0x959595 at 355, then
 *  white T_GM[25+type] at 355 + HEIGHT_HAN(11) + 5). */
/**
 * @param {MenuDrawOp[]} draws
 * @param {MenuContent} content
 * @param {any} footer
 * @param {any} row
 * @param {number} mapIndex
 * @param {number} cat
 * @returns {void}
 */
function pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat) {
  const roomTitle = content?.roomTitleByMap?.get(row.roomIdx)?.name ?? null;
  if (roomTitle) draws.push({ kind: 'text', text: roomTitle, x: 120, y: footer.roomY, anchor: 1, color: row.roomIdx === mapIndex ? footer.colors.roomSame : footer.colors.roomOther });
  draws.push({ kind: 'text', text: roP2MenuText(content, g2cat(cat)), x: 120, y: footer.catY, anchor: 1, color: footer.colors.cat });
}
/**
 * @param {number} cat
 * @returns {number}
 */
function g2cat(cat) { return ROP2_MENU_GEOMETRY.tgm.catName + cat; }

/** CharMenu_drawBg 0x2f874: 1 col x 9 rows per page, pills ALWAYS visible. */
/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function charLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const ch = ROP2_LEAF_GEOMETRY.char;
  const roster = menu?.transferMode && Array.isArray(menu.charRoster)
    ? menu.charRoster
    : (Array.isArray(extra.rosterIds) ? extra.rosterIds : []);
  const elem = createMenuElement({ total: roster.length, rowsPerPage: ch.perPage, cols: 1, perPage: ch.perPage });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.sel | 0));
  elem.sel = sel;
  const page = menuCurPage(elem);
  const start = menuStartIdx(elem, page);
  const rows = Math.min(menuEntriesOnPage(elem, page), ch.perPage); // index cap 8 (0x2f8fc)
  for (let r = 0; r < rows; r += 1) {
    const global = start + r;
    const charId = roster[global];
    const y = g.charRows.y0 + g.charRows.step * r; // 150 + 19r
    const selected = global === sel;
    draws.push({ kind: 'char-row', x: 120, y, w: selected ? g.charRows.wSelected : g.charRows.wNormal, h: g.charRows.h, anchor: 0x11, selected }); // 0x2f950 drawMenuSelRect
    const row = content?.charById?.get(charId);
    if (row) {
      const isDead = extra.inGame === true && typeof extra.charSwitch === 'function' && extra.charSwitch(charId) === 2; // CharMenu_drawChar @0x2ee08..0x2ee18: HF_SetColor(0xff0000) iff dead && inGame
      const color = isDead
        ? '#ff0000'
        : (selected ? ch.text.sel : ch.text.normal);
      draws.push({ kind: 'char-name', x: g.charRows.nameX, y: y + ch.text.dy, text: row.name ?? '', anchor: ch.text.anchor, color }); // 0x2ee44 anchor 1, y+2
      draws.push({ kind: 'char-job', x: g.charRows.jobX, y: y + ch.text.dy, text: row.job ?? '', anchor: ch.text.anchor, color }); // 0x2ee64
    }
  }
  if (elem.pageCount > 1) draws.push({ kind: 'scrollbar', x: ch.scrollbar.x, y: ch.scrollbar.y, len: ch.scrollbar.len, total: elem.pageCount, cur: page }); // 0x2fa90
  return draws;
}

/**
 * The profiled character: an explicit menu.charId wins, else the roster
 * entry under the char cursor.
 * @param {MenuState} menu
 * @param {MenuExtra} extra
 * @returns {number}
 */
function resolveProfileCharId(menu, extra) {
  if (Number.isInteger(menu.charId)) return menu.charId;
  return extra.rosterIds?.[menu.sel | 0] ?? 0;
}

/**
 * Band, portrait, label strips/separators and the char fields
 * (CharInfoMenu_drawBg 0x2ee84).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushProfileHeader(draws, ctx) {
  const { content, g, pf, row, charId, extra } = ctx;
  draws.push({ kind: 'ci-band', ...pf.band, rgb: '#000000' }); // 0x2ef28
  const action = Number.isInteger(extra.charAction) ? extra.charAction : pf.portrait.actionNormal; // 22 normal / 23 known / 24 hidden hero
  draws.push({ kind: 'ci-portrait', sprite: `CH_${String(charId).padStart(2, '0')}`, action, dir: 0, x: pf.portrait.x, y: pf.portrait.y, anchor: pf.portrait.anchor }); // 0x2ef94 (CharInfoMenu_Init loads s/SPR_CH_%02d + i/IMG_CH_%02d)
  for (let k = 0; k < pf.labels.count; k += 1) {
    draws.push({ kind: 'ci-label', bank: pf.labels.bank, child: pf.labels.child0 + k, x: pf.labels.x, y: pf.labels.y0 + pf.labels.step * k, anchor: 9 }); // 0x2efc8..0x2f02c
    draws.push({ kind: 'ci-sep', ...pf.separators, y: pf.separators.y0 + pf.separators.step * k });
  }
  if (row) {
    draws.push({ kind: 'ci-icon', bank: 'CMENU', child: pf.fields.sexChild0 + (row.sex | 0), x: pf.fields.x, y: pf.fields.iconY, anchor: 9 }); // 7/8 (5x9)
    draws.push({ kind: 'ci-field', text: row.name ?? '', x: pf.fields.x, y: pf.fields.nameY, anchor: pf.fields.anchor, color: pf.fields.color });
    draws.push({ kind: 'ci-field', text: `${row.age ?? 0}${roP2MenuText(content, g.tgm.ageUnit)}`, x: pf.fields.x, y: pf.fields.ageY, anchor: pf.fields.anchor, color: pf.fields.color }); // '%d%s' + T_GM[30] '세'
    draws.push({ kind: 'ci-field', text: `${row.height ?? 0}${roP2MenuText(content, g.tgm.heightUnit)}`, x: pf.fields.x, y: pf.fields.heightY, anchor: pf.fields.anchor, color: pf.fields.color }); // '%d%s' + T_GM[31] 'cm'
    draws.push({ kind: 'ci-field', text: row.job ?? '', x: pf.fields.x, y: pf.fields.jobY, anchor: pf.fields.anchor, color: pf.fields.color });
  }
}

/**
 * The 5x2 profile grid (0x2f1f4): char's profiles in catalog order
 * (UNKNOWN: the native _enAbledProfileIdx build order — assume catalog id
 * order). Returns the grid state the footer title reads.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {Record<string, any>}
 */
function pushProfileGridCells(draws, ctx) {
  const { content, menu, pf, charId, extra } = ctx;
  const ids = enabledProfileIds(content, charId, typeof extra.profileEnabled === 'function' ? extra.profileEnabled : null);
  const elem = createMenuElement({ total: ids.length, rowsPerPage: pf.grid.rowsPerPage, cols: pf.grid.cols, perPage: pf.grid.perPage });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.subSel | 0));
  elem.sel = sel;
  const onPage = menuEntriesOnPage(elem);
  const rows = menuLinePerPage(elem);
  const getSwitch = switchResolver(extra.profileSwitch, null, 1); // unlocked => 1 (icon shown)
  const pageStart = menuStartIdx(elem);
  for (let i = 0; i < onPage; i += 1) {
    const c = i % pf.grid.cols;
    const r = Math.floor(i / pf.grid.cols);
    if (r >= rows) break;
    const x = pf.grid.x0 + c * pf.grid.pitchX; // 21, 45, 69, 93, 117
    const y = pf.grid.y0 + r * pf.grid.pitchY; // 248, 271
    const selected = (pageStart + i) === sel;
    const id = ids[pageStart + i];
    draws.push({ kind: 'ci-cell', x, y, size: pf.grid.cell, radius: pf.grid.radius, alphaPct: pf.grid.alphaPct, rgb: selected ? pf.grid.selFill : pf.grid.normalFill }); // drawIcon 0x2eca4
    const sw = id === undefined ? 0 : getSwitch(id);
    if (sw >= 1 && sw <= 3) draws.push({ kind: 'ci-grid-icon', bank: 'CMENU', child: selected ? pf.grid.childSelected : pf.grid.childNormal, x: x + pf.grid.iconDx, y: y + pf.grid.iconDy, anchor: 9 }); // 0x2ed10/0x2ed18 children 19/18
    if (sw === 2) draws.push({ kind: 'ci-grid-badge', bank: 'CMENU', child: selected ? pf.grid.badgeSel : pf.grid.badgeNormal, x: x + pf.grid.badgeDx, y: y + pf.grid.badgeDy, anchor: 9 }); // 0x2eda8
    if (selected) draws.push({ kind: 'ci-cursor', bank: 'CMENU', child: pf.grid.cursorChild, x, y: y + pf.grid.cursorDy, anchor: 9 }); // 0x2ed94
  }
  return { ids, sel, total: elem.total, getSwitch };
}

/**
 * Footer edge box + numbered title (drawBg 0x2f338 is edge-box + title
 * only; no dsc band on this page).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushProfileFooter(draws, ctx) {
  const { content, g, pf, gridInfo } = ctx;
  const { ids, sel, total, getSwitch } = gridInfo;
  draws.push({ kind: 'edge-box', ...pf.footer.box }); // (21,336,117,18) anchor 9
  if (total > 0) {
    const prof = content?.profileById?.get(ids[sel]);
    const known = prof ? getSwitch(prof.id) >= 1 : false;
    draws.push({ kind: 'num-title', number: sel, text: known ? (prof?.subject ?? '') : roP2MenuText(content, g.tgm.unknownKeyword), cx: pf.footer.titleX, y: pf.footer.titleY, color: pf.fields.color, catalog: known }); // 0x2f3f0 KeywordMenu_drawTitle(79, 340, sel, subject, 1)
  }
}

/** CharInfoMenu_drawBg 0x2ee84 — the profile page (NEW leaf).
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function profileLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const pf = ROP2_LEAF_GEOMETRY.profile;
  const charId = resolveProfileCharId(menu, extra);
  const row = content?.charById?.get(charId);
  pushProfileHeader(draws, { content, g, pf, row, charId, extra });
  const gridInfo = pushProfileGridCells(draws, { content, menu, pf, charId, extra });
  pushProfileFooter(draws, { content, g, pf, gridInfo });
  return draws;
}

/* KeywordDscMenu (detail page) — the fully-pinned furniture:
 *  drawPopupFrame_XYWH(0, 200-0x3f=137, 240, 196, mode 1, a0x3c) @0x59044;
 *  arrows CMENU child 21 (0x15) @0x590a8 when page>1 and child 22 (0x16) @
 *  0x591e0 when page<total, at (25,155)/(180,155) anchor 9; page dots
 *  0x59104..0x591a4 (8x GMEM child 0 at x = 91/103/115/127 | 155/167/179/191
 *  y 159 + the CMENU child 16 (0x10) group separator at (143,152)); divider
 *  FillRectRGB(15, 155+50=205, 210, 1) 0x4C4C4C @0x59218; numbered title at
 *  (120, 200-9=191) + second line (120, 200+25=225… see below); body pages
 *  x=60 y=219 w=188 6 lines (MenuFrame_initPageText 0x58f94 register args
 *  r0=60, r1=219, r2=0xbc, r3=0x5e, [sp]=6). */
/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function keywordDscLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const cat = Math.max(0, Math.min(g.keyword.cats.count - 1, menu.cat | 0));
  const ids = Array.isArray(menu?.kwList) ? menu.kwList : (Array.isArray(extra?.kwList) ? extra.kwList : keywordListIds(content, cat, extra));
  const kwIdx = Number.isInteger(menu.dscIdx) ? menu.dscIdx : (ids[Math.max(0, Math.min(Math.max(0, ids.length - 1), menu.sel | 0))] ?? null);
  const row = kwIdx === null ? null : content?.keywordById?.get(kwIdx) ?? null;
  const getSwitch = switchResolver(extra.kwSwitch, extra.seen, 1);
  const sw = row ? getSwitch(row.id) : 0;
  draws.push(...rop2DscFurniture('keyword', ids.length)); // _keyWordMenu[1] = the in-game enabled list
  const pages = dscPages(row);
  const sel = Math.max(0, Math.min(Math.max(0, pages.length - 1), menu.dscSel | 0));
  // The title number is the LIST CURSOR (KeywordDscMenu_drawText passes
  // ldrb [_keyWordMenu] @0x59698/@0x5973c; drawTitle adds 1 @0x59504), NOT
  // the catalog id; the subject/body lookup keeps the catalog id.
  const cursor = Math.max(0, menu.sel | 0);
  if (row && sw >= 2) {
    draws.push({ kind: 'num-title', number: cursor, text: row.subject ?? '', cx: 120, y: 191, color: '#ffffff', catalog: true }); // KeywordDscMenu_drawText 0x59710 (number = list position + 1)
    if (pages[sel]) draws.push({ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, color: '#ffffff', text: pageRaw(row, sel) }); // initPageText(CX-0x5e, CY+0x19, 0xbc, 0x5e, 6 lines) @0x58f4c/@0x58f48 = (26, 225, 188, 94) — the hub detail's words
  } else if (row && sw === 1) {
    draws.push({ kind: 'text', text: roP2MenuText(content, g.tgm.lockedKeyword), x: 120, y: 191, anchor: 1, color: '#ffffff' }); // 0x59788: T_GM[32] centred (CY-9)
    draws.push({ kind: 'text', text: roP2MenuText(content, 29), x: 120, y: 225, anchor: 1, color: '#ffffff' }); // 0x597e4: T_GM[29] at CY+0x19 (200+25=225)
  } else if (row) {
    // ORIGINAL-BUG P2-S10-V01: in-game text bank 4 is unloaded, so Text_getText(4, 19) returns empty text
    const label = extra.inGame === true ? '' : roP2Text(content, ROP2_TEXT_BANK_TMAINM, g.tmainm.unacquiredKeyword);
    draws.push({ kind: 'num-title', number: cursor, text: label, cx: 120, y: 191, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', text: label, x: 120, y: 225, anchor: 1, color: '#ffffff' }); // 0x596c0 (CY+25=225)
  }
  if (pages.length > 1) draws.push({ kind: 'scrollbar', x: 216, y: 224, len: 89, total: pages.length, cur: sel + 1 }); // initPageText stack args scroll (CX+0x60, CY+0x18, 0x59) @0x58f44/@0x58f3c = (216, 224, 89)
  if (Number.isInteger(menu.kwImg) && menu.kwImg >= 0) {
    // KeywordDscMenu_Render @0x59984 (_isKeyImgShow): a PERCENT-80 black
    // screen wash, ic/IMG_CU_%02d top-left at (CX-w/2, CY-h/2) (GM_DrawEffect
    // anchor 9, alpha 0xff), then a 3px 0x262e21 frame 0x77 square at -3.
    draws.push({ kind: 'kw-img', img: menu.kwImg, cx: 120, cy: 200, frameRgb: '#262e21' });
  }
  return draws;
}

/* The dsc page furniture, Unicorn-proven (tools/rop-audit/rop2-dsc-cpu.py):
 *  KeywordDscMenu_drawBg @0x58ff8 (KeywordDsc AND EndDsc, EndDscMenu_Render
 *  @0x733f8 passes _endMenu) and CharDscMenu_drawBg @0x2e988 differ only in
 *  the dot row. Popup frame (0,137,240,196, style 1, pct 0x3c); the ENTRY
 *  arrows CMENU 21 at (CX-0x5f, CY-0x2d) = (25,155) and 22 at (CX+0x60,155)
 *  = (216,155), both only while the LIST element holds more than one entry
 *  (`ldrsb [elem,#1]; cmp #1; ble` @0x590ac/@0x591b4); eight GMEM-0 dots at
 *  y 159 around a CMENU separator — keyword: x0 CX-0x34=68 pitch 12, sep 16
 *  at (116,152), resume +16; profile: x0 CX-0x42=54 pitch 15, sep 20 at
 *  (114,155), resume +23; the divider FillRectRGB(15,205,210,1,0x4c4c4c). */
/**
 * @param {string} kind
 * @param {number} listTotal
 * @returns {MenuDrawOp[]}
 */
export function rop2DscFurniture(kind, listTotal) {
  /** @type {MenuDrawOp[]} */ const draws = [{ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 196, mode: 1, alphaPct: 0x3c }];
  const multi = (listTotal | 0) > 1;
  draws.push({ kind: 'dsc-arrow', bank: 'CMENU', child: 21, x: 25, y: 155, anchor: 9, visible: multi });
  const prof = kind === 'profile';
  const x0 = prof ? 54 : 68;
  const pitch = prof ? 15 : 12;
  const resume = prof ? 23 : 16;
  let x = x0;
  for (let i = 0; i < 9; i += 1) {
    if (i === 4) {
      draws.push({ kind: 'dsc-dot-sep', bank: 'CMENU', child: prof ? 20 : 16, x, y: prof ? 155 : 152, anchor: 9 });
      x += resume;
      continue;
    }
    draws.push({ kind: 'dsc-dot', bank: 'GMEM', child: 0, x, y: 159, anchor: 9 });
    x += pitch;
  }
  draws.push({ kind: 'dsc-arrow', bank: 'CMENU', child: 22, x: 216, y: 155, anchor: 9, visible: multi });
  draws.push({ kind: 'rect', x: 15, y: 205, w: 210, h: 1, rgb: '#4c4c4c' });
  return draws;
}

/* CharDscMenu_Render @0x2ebd8 — the profile DETAIL page: the dsc furniture
 *  (CharDscMenu_drawBg @0x2e988, the KeywordDsc frame/arrows/dots/divider
 *  words), KeywordMenu_drawTitle(CX, CY-9, _charInfoMenu[0], subject)
 *  @0x2e960 — the NUMBER is the grid cursor, not the catalog id — then
 *  MenuFrame_drawPageText over initPageText(26, 225, 188, 94, 6; scroll
 *  216, 224, 89) from CharDscMenu_selectInfo @0x2e838. */
/**
 * @param {MenuState} menu
 * @param {any} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function charDscLeafDraws(menu, content, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const row = Number.isInteger(menu.dscIdx) ? content?.profileById?.get(menu.dscIdx) ?? null : null;
  const pages = dscPages(row);
  const sel = Math.max(0, Math.min(Math.max(0, pages.length - 1), menu.dscSel | 0));
  const listTotal = enabledProfileIds(content, row?.char ?? menu.charId, typeof extra.profileEnabled === 'function' ? extra.profileEnabled : null).length;
  draws.push(...rop2DscFurniture('profile', listTotal)); // _charInfoMenu[1]
  if (row) {
    // ORIGINAL-BUG P2-S10-R4-04: CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before HF_SetColor(0xffffff) @0x2e964, inheriting active HF pen
    const inheritedTitle = menu.pen ?? extra.activePen ?? extra.hfPen?.color ?? extra.pen ?? '#ffffff';
    const titleColor = inheritedTitle !== '#ffffff'
      && applyRoP2Patch(resolveRoP2PatchPolicy(extra?.policy ?? menu?.policy), 'ROP2-B21', 'CharDscMenu_drawText:explicit-white-title-pen', { inheritedTitle })
      ? '#ffffff'
      : inheritedTitle;
    draws.push({ kind: 'num-title', number: menu.subSel | 0, text: row.subject ?? '', cx: 120, y: 191, color: titleColor, catalog: true });
    if (pages[sel]) draws.push({ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, color: '#ffffff', text: pageRaw(row, sel) });
  }
  if (pages.length > 1) draws.push({ kind: 'scrollbar', x: 216, y: 224, len: 89, total: pages.length, cur: sel + 1 });
  return draws;
}

/* KeywordDscMenu_Render @0x5985c/@0x59904 (after drawCancel): the '0'-key
 *  hint — CMENU 11 at (17, H-2), 12 (closed) / 13 (open) at (0, H-2), 11
 *  again, anchor 0xc — only for an entry with an illustration whose switch
 *  is set (or while it stands). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} extra
 * @returns {MenuDrawOp[]}
 */
function keywordDscImgHint(menu, content, extra) {
  const row = Number.isInteger(menu.dscIdx) ? content?.keywordById?.get(menu.dscIdx) ?? null : null;
  const shown = Number.isInteger(menu.kwImg) && menu.kwImg >= 0;
  if (!shown) {
    if (!row || !Number.isInteger(row.imgIdx) || row.imgIdx === -1) return [];
    const sw = switchResolver(extra.kwSwitch, extra.seen, 1)(row.id);
    if (!(sw & 0xff)) return [];
  }
  const mid = shown ? 13 : 12;
  return [
    { kind: 'kw-img-hint', bank: 'CMENU', child: 11, x: 17, y: 398, anchor: 0xc },
    { kind: 'kw-img-hint', bank: 'CMENU', child: mid, x: 0, y: 398, anchor: 0xc },
    { kind: 'kw-img-hint', bank: 'CMENU', child: 11, x: 17, y: 398, anchor: 0xc },
  ];
}

/* Native dsc page layout: MenuFrame_initPageText wraps the whole catalog
 *  string (HF_GetLineCount @0x5284c, width 188) then chunks 6 lines/page
 *  (pageCount = floor((lines-1)/6)+1 @0x6201c..0x62044). layoutRoP2Text with
 *  maxLines 6 reproduces both the wrap and the pagination exactly. */
/**
 * @param {any} row
 * @returns {any}
 */
function dscLayout(row) {
  if (!row?.dsc) return { pages: [] };
  // HF_DrawItemTextAnchorH2 @0x544b8 line advance (0x54628 add #5) is HEIGHT_HAN (11) + 5 = 16
  return layoutRoP2Text(String(row.dsc), { width: 188, maxLines: 6, lineHeight: 16 });
}
/**
 * @param {any} row
 * @returns {any[]}
 */
export function dscPages(row) {
  const laid = dscLayout(row);
  return (laid.pages ?? []).filter((/** @type {any} */ p) => (p.lines ?? []).some((/** @type {any} */ line) => line.items.length > 0));
}
/** Re-extract the raw text of one laid-out page (for the wrap-stable op). */
/**
 * @param {any} row
 * @param {number} pageIndex
 * @returns {string}
 */
function pageRaw(row, pageIndex) {
  const laid = dscLayout(row);
  const pages = (laid.pages ?? []).filter((/** @type {any} */ p) => (p.lines ?? []).some((/** @type {any} */ line) => line.items.length > 0));
  const page = pages[pageIndex];
  if (!page) return '';
  const first = page.lines.find((/** @type {any} */ line) => line.items.length)?.items[0];
  const lastLine = [...page.lines].reverse().find((line) => line.items.length);
  const last = lastLine?.items[lastLine.items.length - 1];
  if (!first || !last) return '';
  // MenuFrame_drawPageText @0x624d0 passes the page byte start directly; preserve leading color controls for page 0
  const start = pageIndex === 0 ? 0 : first.rawIndex;
  return String(row.dsc).slice(start, last.rawIndex + last.char.length);
}

/* MiniMap_Render 0x495a8 — frame, title, 5 floor buttons precede
 *  GameMenu_drawCancel @0x497ec and MiniMap_checkTouchPoint @0x497f0/0x498e0;
 *  the room highlight @0x49894 + MAP sprite @0x498d8 follow touch (@0x497fc). */
const S12_R7_DECK_SCENES = new Set([95, 116, 122, 123, 124, 125, 145, 155]);

/**
 * @param {number} rawIdx
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @param {any} policy
 * @returns {number}
 */
function resolvePatchedMiniMapIdx(rawIdx, snap, extra, policy) {
  const sid = Number.isInteger(extra.sceneId) ? extra.sceneId : (Number.isInteger(snap?.mapId) ? snap.mapId : null);
  const roomId = Number.isInteger(extra.roomId) ? extra.roomId : (Number.isInteger(extra.titleMapIdx) ? extra.titleMapIdx : null);
  let target = null;
  if (sid === 63) target = 26;
  else if (sid === 150) target = 28;
  else if (S12_R7_DECK_SCENES.has(sid) || (Number.isInteger(roomId) && roomId >= 40 && (rawIdx === 36 || (sid !== 108 && rawIdx < 40)))) target = 40;
  if (target !== null && rawIdx !== target
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'MiniMap:remap-mistagged-b7', { sceneId: sid, roomId, rawIdx, remappedIdx: target })) {
    return target;
  }
  return rawIdx;
}

/**
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} [extra]
 * @returns {any}
 */
function resolveMiniMapState(snap, extra = {}) {
  const mp = ROP2_LEAF_GEOMETRY.map;
  const maxIdx = mp.rectX.length - 1;
  // _iMiniMapIdx = scene header byte 7 (Map_eventSceneInfo @0x5def0, s8).
  const baseIdx = Number.isInteger(extra.miniMapIdx) ? ((extra.miniMapIdx & 0xff) << 24) >> 24 : (Number.isInteger(snap?.mapId) ? snap.mapId : 0);
  const rawIdx = resolvePatchedMiniMapIdx(baseIdx, snap, extra, extra?.policy ?? snap?.policy);
  const miniMapIdx = Math.max(0, Math.min(maxIdx, rawIdx));
  let floor;
  if (Number.isInteger(extra.floor)) floor = Math.max(0, Math.min(5, extra.floor));
  else {
    floor = 5; // MiniMap_Render 0x49630..0x49674: first bound >= idx (the RAW byte), else 5
    for (let i = 0; i < mp.floors.length; i += 1) { if (mp.floors[i] >= rawIdx) { floor = i; break; } }
  }
  // _iMiniMapMot (MiniMap_OnMsgOpen @0x47064..0x47074): idx on floor 0, else
  // idx - bound[floor-1] - 1 — the SPR_MAP_%d action SP_drawSprite gets.
  const mot = floor === 0 ? rawIdx : (((rawIdx - mp.floors[Math.min(floor, 5) - 1] - 1) & 0xff) << 24) >> 24;
  return { mp, miniMapIdx, floor, mot, rawIdx };
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function mapLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const { mp, floor } = resolveMiniMapState(snap, extra);
  draws.push({ kind: 'popup-frame', ...mp.frame }); // drawPopupFrame_XYWH mode 1
  const titleIdx = Number.isInteger(extra.titleMapIdx) ? extra.titleMapIdx : (Number.isInteger(snap?.mapId) ? snap.mapId : 0);
  const title = content?.roomTitleByMap?.get(titleIdx)?.name ?? null;
  if (title) draws.push({ kind: 'text', text: title, x: g.map.titleX, y: g.map.titleY, anchor: 1, color: '#ffffff' }); // 0x496a8 white, 0x49700 ItemData_DrawTextAnchor anchor 1
  for (let k = 0; k < 5; k += 1) {
    const y = mp.buttons.y0 + mp.buttons.step * k; // 174, 191, 208, 225, 242
    const current = floor === k;
    draws.push({ kind: 'round-rect', x: mp.buttons.x, y, w: mp.buttons.w, h: mp.buttons.h, radius: mp.buttons.radius, alphaPct: mp.buttons.alphaPct, rgb: current ? mp.buttons.currentRect : mp.buttons.normalRect }); // 0x49780
    draws.push({ kind: 'text', text: roP2MenuText(content, mp.floorIds[k]), x: mp.buttons.labelX, y: y + mp.buttons.labelDy, anchor: mp.buttons.anchor, color: current ? mp.buttons.currentText : mp.buttons.normalText }); // 0x49794 T_GM[0x23+k], 0x497c8
  }
  return draws;
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function mapOverlayDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const { mp, miniMapIdx, floor, mot } = resolveMiniMapState(snap, extra);
  if (extra.mapSprite === true && floor !== 5) {
    const i = miniMapIdx;
    draws.push({ kind: 'rect', x: mp.origin.x + (mp.rectX[i] ?? 0), y: mp.origin.y + (mp.rectY[i] ?? 0), w: mp.rectW[i] ?? 0, h: mp.rectH[i] ?? 0, rgb: mp.highlightRgb }); // 0x49894 DM_FillRectRGB (opaque, no alpha arg)
    draws.push({ kind: 'sprite-anchor', sprite: `MAP_${floor}`, action: Number.isInteger(extra.miniMapAction) ? extra.miniMapAction : mot, dir: 0, x: mp.origin.x, y: mp.origin.y, anchor: 0x12 }); // 0x498d8
  }
  return draws;
}

/* SysMenu 4-row leaf (SysMenu_Render @0x49be0; the port's historic name
 *  optLeafDraws is kept at the call site as sysLeafDraws — the old name is
 *  what hid the elem4/elem5 swap: this is the SYSTEM page (T_GM 14..17),
 *  not the OptMenu). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {any} g
 * @returns {MenuDrawOp[]}
 */
function sysLeafDraws(menu, content, g) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const labels = [g.tgm.returnToGame, g.tgm.save, g.tgm.help, g.tgm.quit]; // 0x49c3c mov r8,#0xe + Text_getText(1, 14+i)
  const rect = ROP2_SYSMENU.rect; // same sel-rect rule as OptMenu (154/140 h16 anchor 0x11, CENTRED on CX)
  const lab = ROP2_SYSMENU.label; // (CX, rowY+4), white / 0x4c4c4c, T_GM 14..17
  labels.forEach((id, r) => {
    const y = g.optRows.y0 + g.optRows.step * r;
    const selected = r === (menu.sel | 0);
    // Native draws a drawMenuSelRect pill behind EVERY row (SysMenu_Render
    // @0x49be0) — selected 154 wide, unselected 140 (0x49d18/0x49c74 mov r2
    // 0x9a/0x8c), x = LCD CX (0x49c54) with anchor 0x11 centring it.
    draws.push({ kind: 'opt-row', x: rect.x, y, w: selected ? rect.wSelected : rect.wUnselected, h: rect.h, anchor: rect.anchor, selected, alphaPct: 0x64 });
    draws.push({ kind: 'opt-label', x: lab.x, y: y + lab.dy, text: roP2MenuText(content, id), color: selected ? lab.colorSelected : lab.colorUnselected }); // 0x49ca8 add r2,#4 (NOT the char leaf's +2); 0x49d30 mvn white / unselected literal 0x4c4c4c @0x49dc0
  });
  return draws;
}

/* In-game 8-row OptMenu leaf (GameMenu_select elem 4 -> OptMenu_OnMsgOpen
 *  (1,0) @0x474bc/0x46d60). OptMenu_Render @0x49110 geometry through the
 *  pinned secondary plan (ROP2_OPTMENU: y0 134 = CY-0x42 @0x491d4, step 20
 *  @0x49354, T_SYS labels 2..9, selected/unselected widths 154/140 h 16
 *  anchor 0x11, level bar for row 3, CMENU 23/24 arrows on the selected row
 *  except row 7) but emitted as menu-native ops so the single menu painter
 *  owns the frame: 'opt-row' (a drawMenuSelRect pill behind EVERY row —
 *  selected 154 / unselected 140, like the sys leaf), 'opt-label' (centred
 *  HF text),
 *  'rect' (level segments), 'opt-arrow' (CMENU blits). `extra.optValues`
 *  carries the live _iOptionSel bytes (host: session.getRoP2Options());
 *  absent/invalid entries fall back to OPTION_DEFAULTS (setFirst @0x4681c).
 *  Row 7 (게임데이터관리) draws centred and widget-less; activating it
 *  opens the NetManage leaf (NetMenu state 4 @0x476ac). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function optMenuLeafDraws(menu, content, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const o = ROP2_OPTMENU;
  const sel = Math.max(0, Math.min(o.rows - 1, menu.sel | 0));
  const raw = Array.isArray(extra.optValues) ? extra.optValues : [];
  const values = Array.from({ length: o.rows }, (_, r) => {
    const v = raw[r];
    const max = o.max[r];
    const top = max > 0 ? max - 1 : 0;
    return Number.isInteger(v) && v >= 0 && v <= top ? v : OPTION_DEFAULTS[r];
  });
  const bank = content?.textBanks?.['t/T_SYS']?.entries ?? [];
  const labels = o.label.ids.map((id) => bank[id] ?? `?0:${id}?`);
  const strings = {
    on: bank[o.widgetIds.on] ?? 'ON',
    off: bank[o.widgetIds.off] ?? 'OFF',
    basic: bank[o.widgetIds.basic] ?? '',
    word: bank[o.widgetIds.word] ?? '',
  };
  for (let r = 0; r < o.rows; r += 1) {
    const s = r === sel;
    const rowY = rop2OptRowY(r);
    draws.push({ kind: 'opt-row', x: o.rect.x, y: rowY, w: s ? o.rect.wSelected : o.rect.wUnselected, h: o.rect.h, anchor: o.rect.anchor, selected: s, alphaPct: 0x64 });
    const color = s ? o.label.colorSelected : o.label.colorUnselected;
    draws.push({ kind: 'opt-label', x: r === o.zones.inertRow ? o.label.xRow7 : o.label.x, y: rowY + o.label.dy, text: String(labels[r] ?? ''), color });
    if (r === o.zones.inertRow) continue;
    if (r === 3) {
      for (const seg of rop2LevelSegments({ x: o.value.x, y: rowY + o.value.dyBar, value: values[r], hilite: s })) {
        draws.push({ kind: 'rect', ...seg }); // OptMenu_drawLevel 0x46c38..0x46d40: DM_SetFgColor + opaque DM_FillRect (no alpha slot)
      }
    } else {
      draws.push({ kind: 'opt-label', x: o.value.x, y: rowY + o.value.dyText, text: rop2OptValueText(r, values[r], strings), color });
    }
    if (s) {
      draws.push({ kind: 'opt-arrow', bank: o.arrows.bank, child: o.arrows.left.child, x: o.arrows.left.x, y: rowY + o.arrows.left.dy, anchor: o.arrows.left.anchor });
      draws.push({ kind: 'opt-arrow', bank: o.arrows.bank, child: o.arrows.right.child, x: o.arrows.right.x, y: rowY + o.arrows.right.dy, anchor: o.arrows.right.anchor });
    }
  }
  return draws;
}

/* SysMenu two-phase save overlay (SysMenu_Render @0x49be0 tail + ProcessSave
 *  @0x46514): the (0,177,240,40) popup with 저장중 (T_SYS[14]) while pending /
 *  saving and 저장완료 (T_SYS[15]) once done. All ops reuse the committed
 *  painter cases (popup-frame/opt-label), so no new paint path is needed. */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function savePopupDraws(menu, content) {
  const step = menu?.saveStep | 0;
  if (step === 0) return [];
  const sp = ROP2_SAVE_POPUP;
  const busy = step !== sp.steps.done;
  const id = busy ? sp.busyIds.normal : sp.doneIds.normal;
  // Approved ROP2-B02: a rejected write replaces only the done word; the
  // native frame/step/ack flow is unchanged.
  const text = !busy && menu?.saveFailed === true
    ? sp.failTexts.normal
    : (content?.textBanks?.['t/T_SYS']?.entries?.[id] ?? null);
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: sp.frame.x, y: sp.frame.y, w: sp.frame.w, h: sp.frame.h, mode: 1, alphaPct: sp.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  if (typeof text === 'string' && text.length > 0) {
    draws.push({ kind: 'opt-label', x: sp.text.x, y: sp.text.y, text, color: sp.text.color });
  }
  return draws;
}

/* QuitGame confirm overlay (QuitGame_Render @0x483fc): the (0,173,240,56)
 *  popup, the T_GM[40] question pre-split on ';' (strWidth 1000, no soft
 *  wrap @0x4847c), and the 예/아니오 pills at centres 91/149 (drawMenuSelRect
 *  + T_SYS[0]/T_SYS[1] labels). `v` mirrors _isQuitGame (0 = 아니오 = native
 *  default @0x45bd8, 1 = 예). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function quitConfirmDraws(menu, content) {
  const v = menu?.quitConfirm?.v ?? null;
  if (v !== 0 && v !== 1) return [];
  const q = ROP2_QUIT_CONFIRM;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: q.frame.x, y: q.frame.y, w: q.frame.w, h: q.frame.h, mode: 1, alphaPct: q.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  const question = content?.textBanks?.[q.questions['quit-game'].bank]?.entries?.[q.questions['quit-game'].id]
    ?? q.questions['quit-game'].text;
  // QuitGame_Render @0x483fc (0x48458-0x48488) calls HF_DrawTextAnchorH @0x55f00 once
  // for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures paragraph
  // originX (120 - (w>>1) = 39). Semicolon advances y by 16 and retains paragraph originX.
  const lines = String(question).split(';').filter((line) => line.length > 0);
  const originX = hfAnchorX(q.question.x, lines[0] ?? '', 1);
  lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => {
    draws.push({ kind: 'text', x: originX, y: q.question.y + i * 16, anchor: 0, text: line, color: q.question.color });
  });
  const b = q.buttons;
  const yesSel = v === 1;
  const noSel = v === 0;
  // The two pill CENTRES are CX-0x2f = 73 and CX+0x2f = 167 (0x4849c
  // `sub r0,r0,#0x2f` / 0x484d8 `add r0,r0,#0x2f` — 0x2f = 47; drawMenuSelRect
  // anchor 0x11 centres the 66-wide body, 0x484bc mov r2,#0x42). The port's
  // ROP2_QUIT_CONFIRM table (src/render/rop2/secondary.js) still carries 91/149
  // from a decimal slip (0x2f read as 29) — until its owner moves it, the
  // faithful centres are derived HERE from the LCD CX, which also makes the
  // drawn rects land exactly on the touch zones (40..106)/(134..200), there is
  // no "deliberate offset". Native draws BOTH buttons every frame.
  const yesX = ROP2_MENU_LCD.CX - 0x2f;
  const noX = ROP2_MENU_LCD.CX + 0x2f;
  draws.push({ kind: 'opt-row', x: yesX - (b.w >> 1), y: b.y, w: b.w, h: b.h, selected: yesSel, alphaPct: 0x64 });
  draws.push({ kind: 'opt-row', x: noX - (b.w >> 1), y: b.y, w: b.w, h: b.h, selected: noSel, alphaPct: 0x64 });
  const yesText = content?.textBanks?.[b.labels.bank]?.entries?.[b.labels.yes] ?? '예';
  const noText = content?.textBanks?.[b.labels.bank]?.entries?.[b.labels.no] ?? '아니오';
  draws.push({ kind: 'opt-label', x: yesX, y: b.y + b.labelDy, text: yesText, color: yesSel ? b.colorSelected : b.colorUnselected });
  draws.push({ kind: 'opt-label', x: noX, y: b.y + b.labelDy, text: noText, color: noSel ? b.colorSelected : b.colorUnselected });
  return draws;
}

/* NetManage overlay (NetMenu states 4/6/20/23, Options row 7): the
 *  drawBox/drawOkCancel/drawOk screen per ROP2_NETMANAGE. The NetMenu
 *  REPLACES the OptMenu element (OnStateMsgOpen @0x476ac), so while it is
 *  active the leaf rows/chrome — and the sub-title strip, which states
 *  4/6/20/23 never draw — are suppressed by describeRoP2MenuDraw. */
const NET_MANAGE_INHERIT_PEN_STATES = new Set([4, 6, 8, 23]);

/**
 * @param {number} netState
 * @param {string} bodyInk
 * @param {any} policy
 * @returns {string}
 */
function resolveMenuNetFontColor(netState, bodyInk, policy) {
  const inherited = NET_MANAGE_INHERIT_PEN_STATES.has(netState) ? bodyInk : '#ffffff';
  if (inherited !== '#ffffff' && NET_MANAGE_INHERIT_PEN_STATES.has(netState)
    && applyRoP2Patch(policy, 'ROP2-B21', 'NetMenu_draw:explicit-white-body-pen', { netState, inherited })) {
    return '#ffffff';
  }
  return inherited;
}

/**
 * @param {string} line
 * @param {number} netState
 * @param {any} policy
 * @returns {number}
 */
function resolveMenuNetCentreWidth(line, netState, policy) {
  const capped = rop2HfGetWidthCapped(line, 200);
  const full = rop2HfGetWidth(line);
  if (full !== capped
    && applyRoP2Patch(policy, 'ROP2-B20', 'NetMenu_drawOkCancel:full-line-center-width', { netState, capped, full })) {
    return full;
  }
  return capped;
}

const NET_MANAGE_META = Object.freeze({
  4: { frameKey: 'upload', yKey: 'box', bank: 't/T_SKT', id: 0, mode: 'none' },
  5: { frameKey: 'ok', textY: 155, bank: 't/T_SKT', id: 1, mode: 'twosel' },
  6: { frameKey: 'ok', textY: 195, bank: 't/T_SKT', id: 2, mode: 'ok' },
  7: { frameKey: 'ok', textY: 165, bank: 't/T_SKT', id: 3, mode: 'twosel' },
  8: { frameKey: 'upload', yKey: 'upload', bank: 't/T_SKT', id: 4, mode: 'none' },
  20: { frameKey: 'ok', yKey: 'okcancel', bank: 't/T_MAINM', id: 32, mode: 'twosel' },
  23: { frameKey: 'ok', yKey: 'ok', bank: 't/T_MAINM', id: 35, mode: 'ok' },
});

/**
 * @param {any} nm
 * @returns {MenuDrawOp[]}
 */
function netManageConnectingDraws(nm) {
  return [
    { kind: 'popup-frame', x: 0, y: 137, w: 240, h: 106, mode: 1, alphaPct: 0x50, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
    { kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: nm.paintConn?.cell ?? (Number.isInteger(nm.connCell) ? nm.connCell : 0), x: 120, y: 190, flags: 0x12 },
  ];
}

/**
 * @param {any} nm
 * @param {any} meta
 * @param {MenuContent} content
 * @param {any} g
 * @returns {MenuDrawOp[]}
 */
function netManageChoiceDraws(nm, meta, content, g) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  if (meta.mode === 'none') return draws;
  const isOk = meta.mode === 'ok';
  const labels = isOk
    ? [content?.textBanks?.['t/T_SYS']?.entries?.[16] ?? 'OK']
    : [content?.textBanks?.['t/T_SYS']?.entries?.[0] ?? '예', content?.textBanks?.['t/T_SYS']?.entries?.[1] ?? '아니오'];
  const xs = isOk ? [120] : [g.rows.x0, g.rows.x1];
  xs.forEach((cx, i) => {
    const selected = isOk ? true : (i === 0) === (nm.cursor === 1);
    draws.push({ kind: 'opt-row', x: cx - (g.rows.w >> 1), y: g.rows.y, w: g.rows.w, h: g.rows.h, selected, alphaPct: 0x64 });
    draws.push({ kind: 'opt-label', x: cx, y: g.rows.y + g.rows.labelDy, text: String(labels[i] ?? ''), color: selected ? g.rows.colorSelected : g.rows.colorUnselected });
  });
  return draws;
}

/**
 * @param {any} nm
 * @param {any} meta
 * @param {MenuContent} content
 * @param {number} textY
 * @param {any} activePolicy
 * @returns {MenuDrawOp[]}
 */
function netManageBodyDraws(nm, meta, content, textY, activePolicy) {
  const isTwoSel = meta.mode === 'twosel';
  const body = content?.textBanks?.[meta.bank]?.entries?.[meta.id] ?? '';
  const lines = isTwoSel
    ? (layoutRoP2Text(String(body), { width: 200, maxLines: 99, lineHeight: 16 })?.pages?.[0]?.lines ?? []).map((l) => l.items.map((it) => it.char).join(''))
    : String(body).split(';').filter((line) => line.length > 0);
  // ORIGINAL-BUG P2-S08-28 / P2-S09-37: drawBox & drawOk inherit live HF pen before explicit white HF_SetColor.
  const bodyInk = nm.paintPen ?? nm.pen ?? nm.fontColor ?? '#ffffff';
  const fontColor = resolveMenuNetFontColor(nm.netState, bodyInk, activePolicy);
  return lines.map((line, i) => ({
    kind: 'opt-label', x: 120, y: textY + i * 16, text: line, color: fontColor,
    ...(isTwoSel ? { centreWidth: resolveMenuNetCentreWidth(line, nm.netState, activePolicy) } : {}),
  }));
}

/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function netManageDraws(menu, content, extra = {}) {
  const nm = menu?.netmanage;
  if (!nm) return [];
  if (nm.netState === 24 || nm.paintConn) return netManageConnectingDraws(nm);
  const meta = (/** @type {Record<number, any>} */ (NET_MANAGE_META))[nm.netState];
  if (!meta) return [];
  const g = /** @type {any} */ (ROP2_NETMANAGE);
  const frame = g[meta.frameKey].frame;
  const textY = meta.textY ?? g[meta.yKey].text?.y ?? g[meta.yKey].msgY;
  const activePolicy = resolveRoP2PatchPolicy(extra?.policy ?? menu?.policy);
  return [
    { kind: 'popup-frame', x: frame.x, y: frame.y, w: frame.w, h: frame.h, mode: 1, alphaPct: 0x50, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
    ...netManageBodyDraws(nm, meta, content, textY, activePolicy),
    ...netManageChoiceDraws(nm, meta, content, g),
  ];
}

/**
 * @param {readonly any[]} items
 * @param {string} [defaultColor]
 * @returns {string}
 */
function formatHelpLineWithColors(items, defaultColor = '#ffffff') {
  let str = '';
  let curColor = defaultColor;
  for (const it of items) {
    const itemColor = it.color ?? defaultColor;
    if (itemColor !== curColor) {
      const escapeChar = Object.entries(ROPE2_COLOR).find(([, col]) => col === itemColor)?.[0];
      if (escapeChar) {
        str += escapeChar;
        curColor = itemColor;
      }
    }
    str += it.char ?? '';
  }
  return str;
}

/* One help body page: T_HELP[section+1] (';'-separated native lines) wrapped
 *  at the body width (190 @0x45f60) into pages of 6 (@0x45f88). Shared with
 *  the menu owner (key clamping) so paint and input paginate identically. */
/**
 * @param {MenuContent} content
 * @param {number} section
 * @param {number} page
 * @returns {any}
 */
export function rop2HelpPageLines(content, section, page) {
  const h = ROP2_HELPMENU;
  const entries = content?.textBanks?.['t/T_HELP']?.entries ?? [];
  const entry = entries[(section | 0) + 1] ?? '';
  const laid = layoutRoP2Text(String(entry), { width: h.body.w, maxLines: h.body.linesPerPage, lineHeight: h.body.lineHeight });
  const pages = (laid.pages ?? []).filter((p) => (p.lines ?? []).length > 0);
  const maxPage = Math.max(0, pages.length - 1);
  const cur = pages[Math.max(0, Math.min(maxPage, page | 0))] ?? null;
  return {
    lines: (cur?.lines ?? []).map((line) => formatHelpLineWithColors(line.items)),
    maxPage,
  };
}

/* HelpMenu overlay (HelpMenu_Render @0x485d8): the (0,145,240,180) frame,
 *  the T_HELP[0] header, the 8 CMENU tab glyphs (selected child 0x10, plain
 *  0x11, 9x14, at (CX-0x2e)+12i, CY-0x14 — 0x486f4/0x48708/0x48720) and the
 *  current body page. Section 7 skips drawPageText for the fixed product
 *  table (@0x48754 beq); section 6 appends the white version label
 *  (@0x48764 beq). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function helpDraws(menu, content) {
  if (!menu?.help) return [];
  const h = ROP2_HELPMENU;
  const section = menu.help.section | 0;
  const page = menu.help.page | 0;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: h.frame.x, y: h.frame.y, w: h.frame.w, h: h.frame.h, mode: 1, alphaPct: h.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  const header = content?.textBanks?.['t/T_HELP']?.entries?.[0] ?? null;
  if (typeof header === 'string' && header.length > 0) {
    draws.push({ kind: 'opt-label', x: h.header.x, y: h.header.y, text: header, color: h.header.color });
  }
  for (let i = 0; i < h.tabs.count; i += 1) {
    draws.push({
      kind: 'help-tab', bank: h.tabs.bank, child: i === section ? h.tabs.selectedChild : h.tabs.plainChild,
      x: h.tabs.x0 + h.tabs.step * i, y: h.tabs.y, anchor: h.tabs.anchor,
    });
  }
  const { lines, maxPage } = rop2HelpPageLines(content, section, page);
  if (section === 7) {
    // HelpMenu_Render 0x487a4-0x487cc: DM_FillRectRGB(fb, 14, 204, 212, 111, 0x2c5bad) is unconditional before 0x487ec PageText_CurPage test
    const f = ROP2_HELP_PRODUCT.fill;
    draws.push({ kind: 'rect', x: f.x, y: f.y, w: f.w, h: f.h, rgb: f.color });
    const t = page <= 0 ? ROP2_HELP_PRODUCT.page0 : ROP2_HELP_PRODUCT.page1;
    for (const [x1, y1, x2, y2] of [...rop2RectEdgeLines(t.rect), ...t.lines]) {
      draws.push({ kind: 'line', x1, y1, x2, y2, color: ROP2_HELP_PRODUCT.fg });
    }
    for (const [x, y, color, text, width] of t.items) {
      draws.push({ kind: 'desc', x, y, width, maxLines: 1, color, text });
    }
  } else {
    lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => {
      draws.push({ kind: 'desc', x: h.body.x, y: h.body.y + i * h.body.lineHeight, width: h.body.w, maxLines: 1, color: '#ffffff', text: line });
    });
    if (section === 6) {
      const v = ROP2_HELP_VERSION;
      draws.push({ kind: 'desc', x: v.x, y: v.y, width: 0x66, maxLines: 1, color: v.color, text: v.text });
    }
  }
  // MenuFrame_drawPageText @0x62434 draws the scrollbar iff maxPage > 0
  // (@0x624a0/@0x624a4), one-based total/cur (@0x624b8/@0x624bc), at the
  // (222, 222, 80) triple HelpMenu_setText @0x45f28 installs; the
  // section-7 arms call drawScroll with the same gate (@0x623e0 ble).
  if (maxPage > 0) draws.push({ kind: 'scrollbar', x: h.scrollbar.x, y: h.scrollbar.y, len: h.scrollbar.len, total: maxPage + 1, cur: page + 1 });
  return draws;
}

/**
 * Freeze the draw plan for one frame.
 *
 * @param menu snapshot from the UI model ({open, tab, overview, sel, cat, kwTab, sub,
 *   subSel, charId, dscIdx, dscSel, popupOpen, popupSel, mergeFirst, notice,
 *   anim}). `tab` is the native GameMenu elem[0] leaf index 0..5
 *   (GameMenu_OnMsgOpen at 0x49ff4 writes elem[1]=6 at 0x4a040 in every path);
 *   `overview` is the installed root element (OnMsgOpen(-1) -> elem[0]=0 +
 *   GameMenu_SetElementFunc at 0x45ce4 — the root is NOT a 7th tab).
 * @param snap session snapshot (inventory: raw item slot types, native
 *   Item_getItem 0x56f04 semantics: -1/empty).
 * @param content loadRoP2Content() index (items/keywords/chars/textBanks).
 * @param extra VM-side leaf state, all optional with faithful degradations:
 *   rosterIds (charMenuRoster order = _enAbledCharIdx), seen (Set of keyword
 *   ids already surfaced), kwSwitch / profileSwitch (function|Map id -> the
 *   native 0..3 switch value), kwEnabled / profileEnabled (predicate),
 *   kwAccess (array[4]), inGame, charSwitch, charAction, mapIndex (current
 *   Map_getMapIndex), miniMapIdx, floor, titleMapIdx, mapSprite, miniMapAction.
 */
/** The GameMenu_drawBack process globals — ONE set per process: _iSlowLineY
 *  (sweepY), _iLineFrm (lineFrm) and the MainFrame frame word the even-frame
 *  step and the scanline flicker read (frame). extern_init zeroes all three. */
/**
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function createRoP2DrawBackState() {
  const g = ROP2_MENU_GEOMETRY;
  return { sweepY: g.sweep.initY, lineFrm: 0, frame: 0 };
}

/** The live globals every drawBack surface shares (title sub-menus, the title
 *  OptMenu overlay, the Collection hub, the in-game notebook). */
export const ROP2_DRAW_BACK = createRoP2DrawBackState();

/* GameMenu_OnMsgOpen @0x4a020: `_iSlowLineY = _lcdG.H` on every IN-GAME open
 *  (the title sub-menus do not pass through it). */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number} [lcdH]
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function rop2DrawBackOpen(state = ROP2_DRAW_BACK, lcdH = ROP2_MENU_LCD.H) {
  state.sweepY = lcdH;
  return state;
}

/** One native frame of GameMenu_drawBack's state arm (0x47fe8..0x48018 then
 *  0x48384..0x483ac): the sweep moves first, then the even-frame _iLineFrm
 *  step. Call it once per NATIVE frame (50 ms) while a drawBack surface owns
 *  the screen — never per display repaint. */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number} [lcdH]
 * @param {number | null} [frameCount]
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function rop2DrawBackStep(state = ROP2_DRAW_BACK, lcdH = ROP2_MENU_LCD.H, frameCount = null) {
  const g = ROP2_MENU_GEOMETRY;
  if (frameCount !== null && frameCount !== undefined) {
    state.frame = frameCount | 0;
  } else {
    // MainFrame_Process @0x5bfa4-0x5bfc8: wraps > 1000 -> 0
    state.frame = state.frame > 1000 ? 0 : (state.frame + 1) | 0;
  }
  state.sweepY = state.sweepY < g.sweep.resetBelow ? lcdH : state.sweepY + g.sweep.step;
  if ((state.frame & 1) === 0) state.lineFrm = state.lineFrm <= g.waveLines.wrapAt ? state.lineFrm + 1 : 0;
  return state;
}

/* The complete GameMenu_drawBack op list in native order: blend, 3px
 *  scanlines, 2px flicker scanlines, sweep bands, wave lines, covers. The
 *  BASE (MenuFrame_drawBack / Map_drawMap, @0x48034..0x48048) is the owning
 *  host's, painted before these.
 *  Native GameMenu_drawBack @0x48034 branches on _bInGame: in-game Map_drawMap
 *  uses 0x3b5e41 (@0x483dc), while no-game MenuFrame_drawBack uses 0x555f57 (@0x483f8). */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number | null} [frameCount]
 * @param {boolean} [inGame]
 * @returns {MenuDrawOp[]}
 */
export function rop2DrawBackDraws(state = ROP2_DRAW_BACK, frameCount = null, inGame = true) {
  const g = ROP2_MENU_GEOMETRY;
  const wl = g.waveLines;
  const frame = (frameCount !== null && frameCount !== undefined) ? (frameCount | 0) : state.frame;
  const blend = inGame ? g.backdrop : g.backdropTitle;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'backdrop-blend', ...blend },
    { kind: 'backdrop-scanlines', ...g.scanlines },
    { kind: 'backdrop-scanlines2', ...g.scanlines2, offset: frame % 3 !== 0 ? 1 : 0 },
    { kind: 'backdrop-sweep', x: g.sweep.x, w: g.sweep.w, rgb: g.sweep.rgb, alphaPct: g.sweep.alphaPct, y: state.sweepY, bands: g.sweep.bands },
    { kind: 'backdrop-wave', x: wl.x, w: wl.w, h: wl.h, rgb: wl.rgb, alphaPct: wl.alphaPct, lineFrm: state.lineFrm, ys: wl.tables.map((t) => wl.cy + t[state.lineFrm % wl.period]) },
  ];
  for (const cover of g.covers) draws.push({ kind: 'cover', bank: 'CMENU', ...cover });
  return draws;
}

/**
 * @param {MenuState} menu
 * @param {any} g
 * @param {number} cursor
 * @param {number} tab
 * @param {number} anim
 * @returns {MenuDrawOp[]}
 */
function menuOverviewDraws(menu, g, cursor, tab, anim) {
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'title-motion', sprite: 'GM_T', action: tab, cell: anim, anchor: g.titleMotion },
    { kind: 'strip', ...g.strip },
  ];
  for (let e = 0; e < g.stripEdges.count; e += 1) {
    draws.push({ kind: 'strip-edge', y: g.stripEdges.above - e, color: g.stripEdges.colors[e], alphaPct: g.stripEdges.alphaPct });
    draws.push({ kind: 'strip-edge', y: g.stripEdges.below + e, color: g.stripEdges.colors[e], alphaPct: g.stripEdges.alphaPct });
  }
  for (let i = 0; i < g.tabIcons.count; i += 1) {
    const x = g.tabIcons.x0 + g.tabIcons.step * i;
    const selected = i === cursor;
    /** @type {MenuDrawOp} */ const icon = { kind: 'tab-icon', bank: 'GMEM', child: selected ? g.tabIcons.childSelected(i) : g.tabIcons.childNormal(i), x, y: g.tabIcons.y };
    if (menu.selectPopup === true && i !== 1 && i !== 2) icon.alpha255 = rop2Change255Alpha(0x28);
    draws.push(icon);
    if (selected) draws.push({ kind: 'tab-mark', bank: 'CMENU', child: g.tabCurrentMark.child, x: x + g.tabCurrentMark.dx, y: g.tabIcons.y + g.tabCurrentMark.dy });
  }
  return draws;
}

/**
 * @param {boolean} overview
 * @param {string} tabKey
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @returns {any}
 */
function resolveMenuMapExtra(overview, tabKey, snap, extra) {
  if (overview || tabKey !== 'map') return extra;
  return { ...extra, miniMapIdx: resolveMiniMapState(snap, extra).rawIdx };
}

/**
 * The strip/pill cursor and installed leaf: elem[0] is the STRIP/PILL
 * cursor; the leaf BODY renders from the installed element
 * (SelectTouchMenuList at 0x61bfc moves elem[0] first and GameMenu_select
 * swaps the element only on the equal second tap, so a mid-pair
 * screenshot shows the old leaf with the new pill marked). The overview
 * is the GameMenu root element (OnMsgOpen(-1)), NOT tab 0: tab 0 is the
 * item leaf (GameMenu_select elem 0 -> ItemMenu at 0x47480).
 * @param {MenuState} menu
 * @returns {Record<string, any>}
 */
function resolveMenuTabState(menu) {
  const cursor = Number.isInteger(menu.tab) ? menu.tab : 0;
  const tab = Number.isInteger(menu.installed) ? menu.installed : cursor;
  const overview = menu.overview === true;
  const anim = Math.max(0, menu.anim | 0);
  let sub = null;
  if (tab === 1 && (menu.sub === 'char-info' || menu.sub === 'char-dsc')) sub = menu.sub;
  else if (tab === 2 && menu.sub === 'keyword-dsc') sub = 'keyword-dsc';
  let tabKey = 'main';
  if (!overview) {
    if (sub !== null) tabKey = sub;
    else if (ROP2_TAB_KEYS[tab] !== undefined) tabKey = ROP2_TAB_KEYS[tab];
  }
  return { cursor, tab, overview, anim, sub, tabKey };
}

/**
 * The leaf up-pill chrome (GameMenu_drawUpSel at 0x47de0, called by the six
 * LEAF renders only): CharInfoMenu_Render at 0x2f438 and
 * KeywordDscMenu_Render at 0x5980c never draw the pill, CharMenu_Render
 * skips it for a short-menu leaf (`GameMenu_getQuick; bne`
 * at 0x2fd1c-0x2fd2c) and for the CharSelMenu transfer picker (at 0x2fd30,
 * _isCharMenu == 0); ItemMenu_Render at 0x58810 calls it from the browse
 * state (0) ONLY — the ItemPop, merge-pick and failure bands hide the
 * pill (at 0x586f8 / at 0x58818 / at 0x58828 / at 0x58794). Sys and NetMenu
 * replacements suppress it too (see describeRoP2MenuDraw).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushMenuUpChrome(draws, ctx) {
  const { menu, g, cursor, tabKey, sub, sysModal, netActive } = ctx;
  const itemBusy = tabKey === 'item' && (menu.itemState ?? (menu.popupOpen ? 1 : 0)) !== 0;
  const upSel = !sub && !(tabKey === 'char' && (menu.quick === true || menu.transferMode === true)) && !itemBusy && !sysModal && !netActive;
  if (!upSel) return;
  draws.push({ kind: 'up-pill', ...g.upPill });
  // drawUpSel @0x47de0 selects ONLY by swapping the icon child (0x47f64
  // moveq r7,#7 / 0x47f68 movne r7,#1, then +i): no current-tab mark blit
  // exists anywhere in the leaf chrome (child 4 is drawn by drawTitleIcon
  // @0x47d6c, the OVERVIEW function only — the old port copied the strip's
  // mark onto the pill and floated it at y -7).
  for (let i = 0; i < g.upTabIcons.count; i += 1) {
    const x = g.upTabIcons.x0 + g.upTabIcons.step * i;
    const selected = i === cursor; // elem[0] cursor, not the installed leaf
    /** @type {MenuDrawOp} */ const icon = { kind: 'up-tab-icon', bank: 'GMEM', child: selected ? g.upTabIcons.childSelected(i) : g.upTabIcons.childNormal(i), x, y: g.upTabIcons.y };
    // Over a select popup leaves other than 1/2 blit through DM_DrawEffect
    // at DM_change255Alpha(0x32) (@0x47f6c-0x47f30).
    if (menu.selectPopup === true && i !== 1 && i !== 2) icon.alpha255 = rop2Change255Alpha(0x32);
    draws.push(icon);
  }
}

/**
 * The installed leaf body (no title motion on a leaf: GameMenu_drawTitleIcon
 * at 0x47a9c has ONE caller, GameMenu_Render at 0x49920 — the root.
 * ItemMenu_Render at 0x586d8-0x586e4 is drawBack + drawSubMenuTitle + drawBg).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushMenuLeafBody(draws, ctx) {
  const { menu, snap, content, g, extra, tabKey, mapExtra, sysModal, netActive, cursor, anim } = ctx;
  if (tabKey === 'item') { draws.push(...itemLeafDraws(menu, snap, content, g)); return; }
  if (tabKey === 'char') { draws.push(...charLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'char-info') {
    draws.push(...profileLeafDraws(menu, snap, content, g, extra));
    // CharInfoMenu_Render @0x2f438 calls CharInfoMenu_drawBg @0x2f440 before
    // GameMenu_drawSubMenuTitle @0x46e28 (@0x2f444) so SPR_GM_T covers tall portraits.
    draws.push({ kind: 'sub-title', sprite: 'GM_T', action: cursor, cell: anim, anchor: g.subTitle });
    return;
  }
  if (tabKey === 'keyword') { draws.push(...keywordLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'keyword-dsc') { draws.push(...keywordDscLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'char-dsc') { draws.push(...charDscLeafDraws(menu, content, extra)); return; }
  if (tabKey === 'map') { draws.push(...mapLeafDraws(menu, snap, content, g, mapExtra)); return; }
  if (tabKey === 'opt' && !netActive) { draws.push(...optMenuLeafDraws(menu, content, extra)); return; }
  if (tabKey === 'sys' && !sysModal) draws.push(...sysLeafDraws(menu, content, g));
}

/**
 * Whether a sys modal (QuitGame/HelpMenu) replaces the sys element
 * (installed via MainFrame_ElementAt at 0x45c2c/at 0x461d0): their renders
 * call drawBack + drawSubMenuTitle + overlay + drawCancel, never
 * drawUpSel or the SysMenu row renderer — so while a sys modal is active
 * the leaf up-pill/icons and the sys leaf rows are suppressed (the save
 * popup stays a genuine SysMenu_Render-tail overlay).
 * @param {MenuState} menu
 * @param {string} tabKey
 * @returns {boolean}
 */
function resolveMenuSysModal(menu, tabKey) {
  if (tabKey !== 'sys') return false;
  if (menu.quitConfirm?.v === 0 || menu.quitConfirm?.v === 1) return true;
  return menu.help != null;
}

/**
 * Notice, cancel band, map overlay and keyword-image hint — everything
 * after the modal overlays. Returns the suppressCancel flag the asset
 * gate reads (NetMenu_Render at 0x6b9e0 reaches drawCancel only for states
 * 4 and 6; see describeRoP2MenuDraw).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {boolean}
 */
function pushMenuTailDraws(draws, ctx) {
  const { menu, snap, content, g, extra, overview, tabKey, sub, netActive, mapExtra } = ctx;
  if (menu.notice) draws.push({ kind: 'notice', text: String(menu.notice.text ?? ''), frame: { x: 40, y: 236, w: 160, h: 30 }, alphaPct: 90 });
  const suppressCancel = netActive && (menu.netmanage?.netState !== 4 && menu.netmanage?.netState !== 6);
  if (!suppressCancel) {
    draws.push({ kind: 'cancel-band', ...g.cancel.band });
    draws.push({ kind: 'cancel-label', bank: 'CMENU', ...g.cancel.label });
  }
  if (!overview && tabKey === 'map') {
    draws.push(...mapOverlayDraws(menu, snap, content, g, mapExtra));
  }
  if (!overview && sub === 'keyword-dsc') draws.push(...keywordDscImgHint(menu, content, extra));
  return suppressCancel;
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuPlan | null}
 */
export function describeRoP2MenuDraw(menu, snap, content, extra = {}) {
  if (!menu?.open) return null;
  const g = ROP2_MENU_GEOMETRY;
  const state = resolveMenuTabState(menu);
  const { cursor, tab, overview, sub, tabKey, anim } = state;
  const mapExtra = resolveMenuMapExtra(overview, tabKey, snap, extra);
  // QuitGame/HelpMenu REPLACE the sys element (installed via
  // MainFrame_ElementAt @0x45c2c/@0x461d0): their renders call drawBack
  // + drawSubMenuTitle + overlay + drawCancel, never drawUpSel or the
  // SysMenu row renderer — so while a sys modal is active the leaf
  // up-pill/icons and the sys leaf rows are suppressed (the save popup
  // stays a genuine SysMenu_Render-tail overlay).
  const sysModal = resolveMenuSysModal(menu, tabKey);
  // Likewise the NetMenu REPLACES the OptMenu element (OnStateMsgOpen
  // @0x476ac): states 4/6/20/23 suppress the opt rows/chrome too, plus
  // the sub-title strip, which they never draw.
  const netActive = tabKey === 'opt' && menu.netmanage != null;
  /** @type {MenuDrawOp[]} */ const draws = [];

  // GameMenu_drawBack @0x47fd4 in full (extra.back = a caller-owned state for
  // proofs; the live surfaces share ROP2_DRAW_BACK, the native globals).
  const globalFrame = extra.globalFrame ?? snap?.gameFrameCount;
  draws.push(...rop2DrawBackDraws(extra.back ?? ROP2_DRAW_BACK, globalFrame, extra.inGame ?? true));
  // drawSubMenuTitle @0x46ebc in-game: SPR_GM_T action = _gameMenu[0]
  // (`ldrsb r2,[r2]` @0x46ed8) — the pill cursor, which the CharSelMenu
  // transfer picker never moves off the item leaf (CharSelMenu_OnMsgOpen
  // @0x2fef8 writes no _gameMenu byte).
  // NetMenu states 4/6/20/23 never call drawSubMenuTitle (F-01).
  if (!overview && !netActive && tabKey !== 'char-info') draws.push({ kind: 'sub-title', sprite: 'GM_T', action: cursor, cell: anim, anchor: g.subTitle });

  if (overview) {
    draws.push(...menuOverviewDraws(menu, g, cursor, tab, anim));
  } else {
    pushMenuUpChrome(draws, { menu, g, cursor, tabKey, sub, sysModal, netActive });
    pushMenuLeafBody(draws, { menu, snap, content, g, extra, tabKey, mapExtra, sysModal, netActive, cursor, anim });
  }

  // The two-phase save popup paints over the leaf (SysMenu_Render @0x49be0
  // tail); the QuitGame 예/아니오 confirm and the HelpMenu REPLACE the sys
  // element instead (SM-01: their leaf rows/chrome are suppressed above).
  draws.push(...savePopupDraws(menu, content));
  draws.push(...quitConfirmDraws(menu, content));
  draws.push(...helpDraws(menu, content));
  draws.push(...netManageDraws(menu, content, extra));

  const suppressCancel = pushMenuTailDraws(draws, { menu, snap, content, g, extra, overview, tabKey, sub, netActive, mapExtra });

  return {
    kind: 'rop2-native-menu', tab, tabKey, sub, draws, anim,
    // NetMenu_Render @0x6b9e0 reaches the five GameMenu_drawCancel call
    // sites (0x6bc9c, 0x6be18, 0x6bf84, 0x6c324, 0x6c4a4) only for its
    // states 4 (@0x6bf54) and 6 (@0x6bf30 -> 0x6be18); the arms for 5
    // (0x6bf38), 7 (0x6bf14), 8 (0x6bf0c), 20 (0x6bda8), 23 (0x6bd50) and
    // 24 (0x6bcc0) end in drawOkCancel/drawOk/drawBox and branch back at
    // 0x6bca0 without a Cancel. The asset gate reads this flag instead of
    // requiring cancel ops that the owner deliberately does not draw.
    suppressCancel,
    leafMeta: {
      tabKey, sub, overview, sel: menu.sel | 0, cat: menu.cat | 0, kwTab: menu.kwTab | 0,
      subSel: menu.subSel | 0, dscSel: menu.dscSel | 0, popupOpen: Boolean(menu.popupOpen),
      saveStep: menu.saveStep | 0,
      quitConfirm: menu.quitConfirm ? { v: menu.quitConfirm.v | 0 } : null,
      help: menu.help ? { section: menu.help.section | 0, page: menu.help.page | 0 } : null,
    },
  };
}

/** Fail closed if any raster/sprite the plan needs is missing (mirrors the
 *  RoP1 validateNativeMenuAssets gate; leaves spec step 26). */
/**
 * Shared asset-gate state: the missing list plus the need/has closures.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingMenuTabIconAssets(state) {
  const { need, has } = state;
  if (has('tab-icon', 'up-tab-icon')) {
    for (let i = 0; i < 12; i += 1) need('GMEM', 1 + i, 15, 13);
    need('GMEM', 4, 15, 13);
  }
}

/**
 * Item leaf art: CMENU 2 (19x19 glow), 3 (21x21 selected cell), 4 (6x7
 * cursor) at the cited sizes, the 5x5 empty placeholder, and every IMG_I
 * child.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingItemLeafAssets(state) {
  const { need, has, tabOps } = state;
  if (!has('cell', 'cell-sel-art', 'cell-cursor', 'merge-glow', 'slot-icon')) return;
  need('CMENU', 2, 19, 19); need('CMENU', 3, 21, 21); need('CMENU', 4, 6, 7);
  for (const d of tabOps) {
    if (d.kind === 'slot-icon') {
      if (d.bank === 'I') need('I', d.child);
      else need('GMEM', d.child, 5, 5);
    }
  }
}

/**
 * Keyword leaf art: 17x7 badges, 12x14/13x17 icons, 14x13/16x15 tabs, cursor.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingKeywordLeafAssets(state) {
  const { need, has } = state;
  if (!has('kw-rect', 'kw-icon', 'kw-badge', 'kw-tab', 'kw-cursor', 'kw-tab-cursor')) return;
  need('CMENU', 4, 6, 7); need('CMENU', 9, 17, 7); need('CMENU', 10, 17, 7);
  need('CMENU', 14, 12, 14); need('CMENU', 15, 13, 17);
  need('CMENU', 18, 14, 13); need('CMENU', 19, 16, 15);
  need('GMEM', 0, 5, 5);
}

/**
 * Profile leaf art: label strips, sex icons, grid art + the per-character
 * sprite pair the plan references (never a DOM/text fallback).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingProfileLeafAssets(state) {
  const { assets, missing, need, has, tabOps } = state;
  if (!has('ci-label', 'ci-icon', 'ci-grid-icon', 'ci-portrait')) return;
  need('GMEM', 13, 29, 5); need('GMEM', 14, 22, 5); need('GMEM', 15, 14, 5); need('GMEM', 16, 25, 5); need('GMEM', 17, 13, 5);
  for (const d of tabOps) {
    if (d.kind === 'ci-icon') need('CMENU', d.child, 5, 9);
    if (d.kind === 'ci-grid-icon') { const sel = d.child === ROP2_LEAF_GEOMETRY.profile.grid.childSelected; need('CMENU', d.child, sel ? 16 : 14, sel ? 15 : 13); }
    if (d.kind === 'ci-grid-badge') need('CMENU', d.child, 17, 7);
    if (d.kind === 'ci-cursor') need('CMENU', 4, 6, 7);
    if (d.kind === 'ci-portrait') {
      if (!assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
      if (!assets?.spriteImages?.[d.sprite]) missing.push(`sprite images i/IMG_${d.sprite}`);
    }
  }
}

/**
 * Keyword detail page furniture: arrows 8x13, group separator 9x14, dots 5x5.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingDscAssets(state) {
  const { need, has } = state;
  if (!has('dsc-arrow', 'dsc-dot', 'dsc-dot-sep')) return;
  need('CMENU', 21, 8, 13); need('CMENU', 22, 8, 13); need('CMENU', 16, 9, 14); need('GMEM', 0, 5, 5);
}

/**
 * OptMenu arrows (CMENU 23/24 5x7, OptMenu_Render 0x493e0/0x49408) and the
 * HelpMenu section-tab glyphs CMENU 16/17, 9x14 (HelpMenu_Render 0x48708
 * mov r1,#0x11 plain / 0x48720 #0x10 selected).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingOptHelpAssets(state) {
  const { need, has } = state;
  if (has('opt-arrow')) {
    need('CMENU', 23, 5, 7); need('CMENU', 24, 5, 7);
  }
  if (has('help-tab')) {
    need('CMENU', 16, 9, 14); need('CMENU', 17, 9, 14);
  }
}

/**
 * Sprite records the plan references (sprite-anchor/sprite ops, the title
 * motion and sub-title sprites).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingMenuSpriteAssets(state) {
  const { assets, missing, has, tabOps } = state;
  for (const d of tabOps) {
    if (d.kind === 'sprite-anchor' && !assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
    if (d.kind === 'sprite') {
      if (!assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
      if (!Array.isArray(assets?.spriteImages?.[d.sprite]) || assets.spriteImages[d.sprite].length === 0) missing.push(`sprite images i/IMG_${d.sprite}`);
    }
  }
  if (has('title-motion', 'sub-title')) {
    if (!assets?.sprites?.GM_T) missing.push('sprite s/SPR_GM_T');
    if (!assets?.spriteImages?.GM_T) missing.push('sprite images i/IMG_GM_T');
    if (tabOps.some((/** @type {any} */ d) => d.kind === 'sub-title' && d.sprite === 'M_SUB') && !assets?.sprites?.M_SUB) missing.push('sprite s/SPR_M_SUB');
  }
}

/**
 * @param {MenuPlan} ops the frozen draw plan
 * @param {MenuAssets} assets banks/sprites/spriteImages/font surfaces
 * @returns {boolean} true when every referenced raster exists
 */
export function validateRoP2MenuAssets(ops, assets) {
  /** @type {string[]} */ const missing = [];
  /**
   * @param {string} name
   * @param {number | null} [child]
   * @param {number | null} [w]
   * @param {number | null} [h]
   * @returns {void}
   */
  const need = (name, child = null, w = null, h = null) => {
    const bank = assets?.banks?.[name];
    if (!Array.isArray(bank) || bank.length === 0) { missing.push(`bank ${name}`); return; }
    if (child !== null) {
      const img = bank[child];
      if (!img) missing.push(`${name}[${child}]`);
      else if ((w && img.width !== w) || (h && img.height !== h)) missing.push(`${name}[${child}] size ${img.width}x${img.height} != ${w}x${h}`);
    }
  };
  need('CMENU', 0, 123, 127); need('CMENU', 1, 125, 119); need('CMENU', 6, 18, 5);
  need('GMEM', 18, 9, 11); need('GMEM', 19, 9, 11);
  /** @type {MenuDrawOp[]} */ const tabOps = ops?.draws ?? [];
  const kinds = new Set(tabOps.map((d) => d.kind));
  /**
   * @param {...string} names
   * @returns {boolean}
   */
  const has = (...names) => names.some((n) => kinds.has(n));
  const state = { assets, missing, need, has, tabOps };
  collectMissingMenuTabIconAssets(state);
  collectMissingItemLeafAssets(state);
  collectMissingKeywordLeafAssets(state);
  collectMissingProfileLeafAssets(state);
  collectMissingDscAssets(state);
  collectMissingOptHelpAssets(state);
  collectMissingMenuSpriteAssets(state);
  if (!assets?.font) missing.push('hf-font');
  // NetMenu_Render states 5/7/8/20/23/24 draw no Cancel at all (see the
  // suppressCancel note above); requiring the ops there fails the whole
  // notebook paint and leaves the bare room under an invisible modal menu.
  if (ops?.suppressCancel !== true && !tabOps.some((/** @type {any} */ d) => d.kind === 'cancel-band' || d.kind === 'cancel-label')) missing.push('cancel ops');
  if (missing.length) throw new Error(`rop2 native menu art unavailable: ${missing.join(', ')}`);
  return true;
}

/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function blit(ctx, image, x, y) {
  return blitRop2Image(ctx, image, x, y);
}

/** Plain sprite parts keep the byte-alpha guard the Canvas lane applied
 *  (`assertAlpha255`); the shared lane then applies the exact `alpha255`
 *  byte. Wide (`drawEffect`) and mirror parts had no such guard here. */
/**
 * @param {any} part
 * @param {string} site
 * @returns {void}
 */
function assertPlainSpritePartAlpha255(part, site) {
  if (part.op === 'drawEffect' || part.op === 'drawImageMirror') return;
  if (part.alpha255 !== undefined && part.alpha255 !== 255) assertAlpha255(part.alpha255, site);
}

/* One/multi-line HF draw through the RoP2 drawer at the native y.
 *  Native HF_DrawItemTextAnchorH2 @0x544b8 line advance (0x54a64-0x54a78) is
 *  HEIGHT_HAN (11) + 5 = 16px pitch. */
/**
 * @param {MenuAssets} assets
 * @param {any} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
function drawHfText(assets, ctx, text, x, y, { color = '#ffffff', width = 240, maxLines = 1, lineHeight = 16 } = {}) {
  const font = assets?.font?.font;
  const layout = assets?.font?.layout;
  const drawPage = assets?.font?.drawPage;
  if (!font || !layout || !drawPage || !text) return 0;
  const laid = layout(String(text), { font, width, maxLines: Math.max(1, maxLines), lineHeight, defaultColor: color });
  let drawn = 0;
  let lineTop = y;
  for (const page of laid?.pages ?? []) {
    if (!page.lines?.length) continue;
    drawn += drawPage(ctx, font, page, x, lineTop, { lineHeight }) ?? 0;
    lineTop += page.lines.length * lineHeight;
  }
  return drawn;
}

/** Paint one 1px-edge box with inset fill (MenuFrame_drawEdgeDrawBox 0x62c28:
 *  align via returnAlignXY, left/top/bottom/right edges that stop short of
 *  the four corner pixels, then the inset fill — prim565.js, 565-exact). */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {void}
 */
function paintEdgeBox(ctx, d) {
  assertAlphaPct(d.alphaPct, d.kind);
  rop2MenuFrameEdgeDrawBox(ctx, d.x, d.y, d.w, d.h, d.anchor, d.alphaPct, d.edge, d.fill);
}

/** MenuFrame_drawSelRectColor 0x62d48 (drawn via drawMenuSelRect 0x62e60). */
/* MenuFrame_drawMenuSelRect @0x62e60 -> drawSelRectColor @0x62d48: body +
 *  4 edge bands (shared by the char pills, opt/sys/quit rows, and — via this
 *  export — the collection painter's 'sel-rect'). `d` = {x, y, w, h,
 *  anchor, selected, alphaPct?}. */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {any}
 */
export function paintRoP2MenuSelRect(ctx, d) {
  const pal = ROP2_LEAF_GEOMETRY.char.pill;
  const fill = d.selected ? pal.selFill : pal.normalFill;
  const edge = d.selected ? pal.selEdge : pal.normalEdge;
  const [x, y] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor ?? 0x11);
  const pct = d.alphaPct ?? pal.alphaPct;
  assertAlphaPct(pct, 'drawSelRectColor@0x62e94');
  rop2MenuFrameSelRectColor(ctx, x, y, d.w, d.h, 0, fill, edge, pct); // 565-exact DM_FillRectAlphaRGB bands
  return { x, y, w: d.w, h: d.h };
}

/** Draw a sprite cell anchored at (x, y) — the SP_drawSprite draws behind the
 *  portrait (0x2ef94) and floor-map (0x498d8) call sites, which pass a plain
 *  point with the SP flags word `mov ip,#0x12 / str ip,[sp,#0xc]`
 *  (0x2ef8c/0x498d0) and NO bounding-box math anywhere. Native centring is
 *  PER PART: SP_drawSprite hardcodes the GM/DM anchor 0x12 into every part
 *  path (0x72184/0x72194, 0x7228c/0x72290) so GM_CalcAnchor shifts each part
 *  by its OWN half size — so `drawSpriteCell` already emits the draw box as
 *  part.left/part.top and the painter blits those. The old port rule
 *  (centre the UNION BOX of the drawable parts once) has no native backing:
 *  the only whole-sprite half-shifts in the binary are the per-cell extent
 *  arrays behind the flag bits 0x01/0x04/0x08/0x20 (block+804/+1204), which
 *  `drawSpriteCell` models via `extents`. */
/**
 * @param {any} ctx
 * @param {MenuAssets} assets
 * @param {any} d
 * @param {any} audit
 * @returns {boolean}
 */
function paintAnchoredSprite(ctx, assets, d, audit) {
  const rec = assets.sprites?.[d.sprite];
  const surfaces = assets.spriteImages?.[d.sprite];
  if (!rec || !surfaces) return false;
  // S18-17: an explicit cell (NetMenu SPR_CONN) overrides the sub-title
  // frame tick; flags default to the SP_drawSprite 0x12 anchor otherwise.
  const cell = Number.isInteger(d.cell) ? d.cell : (assets.tick | 0);
  const drawn = resolveDrawnCell(rec, d.action, d.dir ?? 0, cell);
  const containers = [{ children: surfaces.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  const frame = drawSpriteCell(rec, containers, {
    action: d.action, dir: d.dir ?? 0, cell: drawn.drawnCell, x: d.x, y: d.y,
    ...(Number.isInteger(d.flags) ? { flags: d.flags } : {}),
  });
  const parts = (frame?.parts ?? []).filter((p) => surfaces[p.child]
    && Number.isInteger(p.left) && Number.isInteger(p.top));
  if (!parts.length) return false;
  let n = 0;
  for (const part of parts) {
    const surface = surfaces[part.child];
    assertPlainSpritePartAlpha255(part, 'sprite part alpha');
    // SPR_GM_T/SPR_M_SUB/SPR_MAIN carry 60/60/68 wide parts; mirror 4=V / 8=H.
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'menu' });
    n += 1;
  }
  audit.sprites.push({ sprite: d.sprite, action: d.action, parts: n, x: d.x, y: d.y });
  return true;
}

/** MenuFrame_drawScrollBar 0x62270 (NOT the RoP1 3px/white geometry). */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} audit
 * @returns {void}
 */
function paintScrollbar(ctx, d, audit) {
  const sc = ROP2_LEAF_GEOMETRY.scrollbar;
  const step = d.total === 0 ? 0 : Math.trunc(d.len / d.total); // __aeabi_idiv @0x62294, no clamp
  const thumbY = d.cur === d.total ? d.y + d.len - step : d.y + (d.cur - 1) * step;
  if (sc.arrow !== '#9c9a9c' || sc.track !== '#3c3c3c' || sc.thumb !== '#999999') throw new Error('rop2 menu: scrollbar palette drifted from @0x623d4/0x62350/0x623dc');
  rop2MenuFrameScrollBar(ctx, d.x, d.y, d.total, d.cur, d.len); // opaque DM_FillRect/FillRectRGB, 565-exact
  audit.bars.push({ x: d.x, y: d.y, len: d.len, total: d.total, cur: d.cur, step, thumbY });
}

/**
 * Replay a frozen plan. `assets` = { banks: {GMEM,CMENU,I,...}: surfaces by
 * child index, sprites: {GM_T,M_SUB,'CH_xx','MAP_k'}: parseSpriteRecord output,
 * spriteImages: same keys -> surfaces by child index, font: {font, layout,
 * drawPage}, tick } . Returns an audit of everything drawn; `audit.leaf`
 * carries the leaf state the browser harness asserts on
 * (dataset.rop2MenuPaint).
 */
/** Exact DM_FillRectBlendingRGB 565-table fill.  The native mode-3 table is
 * T(src,dst)=(src*dst)//31 for each top-five-bit channel; green is written as
 * T<<1 into RGB565, matching the shared wide-part rasterizer. */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {boolean}
 */
export function paintRoP2BackdropBlend565(ctx, d) {
  const fb = rop2Fb565(ctx);
  if (fb.exact && /^#[0-9a-f]{6}$/i.test(String(d.rgb)) && Number.isInteger(d.blendMode) && d.blendMode >= 0 && d.blendMode <= 17) {
    dmFillRectBlendingRGB(fb, d.x, d.y, d.w, d.h, d.blendMode, d.rgb); // prim565: the native clip + table leaf
    return true;
  }
  if (!ctx?.canvas || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return false;
  let x0 = d.x | 0;
  let y0 = d.y | 0;
  let x1 = (d.x + d.w) | 0;
  let y1 = (d.y + d.h) | 0;
  if (typeof ctx.getTransform === 'function') {
    const t = ctx.getTransform();
    if (t && (t.a !== 1 || t.d !== 1 || t.e !== 0 || t.f !== 0)) {
      x0 = Math.floor(t.a * d.x + t.e);
      y0 = Math.floor(t.d * d.y + t.f);
      x1 = Math.ceil(t.a * (d.x + d.w) + t.e);
      y1 = Math.ceil(t.d * (d.y + d.h) + t.f);
    }
  }
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(ctx.canvas.width | 0, x1);
  y1 = Math.min(ctx.canvas.height | 0, y1);
  if (x1 <= x0 || y1 <= y0) return true;
  const m = /^#([0-9a-f]{6})$/i.exec(String(d.rgb));
  if (!m) return false;
  const rgb = Number.parseInt(m[1], 16);
  const sR = ((rgb >> 16) & 0xff) >> 3;
  const sG = (((rgb >> 8) & 0xff) >> 2) >> 1;
  const sB = (rgb & 0xff) >> 3;
  try {
    const image = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
    const p = image.data;
    /** @type {(v: number) => number} */ const expand5 = (v) => (v << 3) | (v >> 2);
    /** @type {(v: number) => number} */ const expand6 = (v) => (v << 2) | (v >> 4);
    for (let i = 0; i < p.length; i += 4) {
      const tR = effectBlendTableValue(d.blendMode, sR, p[i] >> 3);
      const tG = effectBlendTableValue(d.blendMode, sG, (p[i + 1] >> 2) >> 1);
      const tB = effectBlendTableValue(d.blendMode, sB, p[i + 2] >> 3);
      if (tR === null || tG === null || tB === null) return false;
      const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      p[i] = expand5((word >> 11) & 0x1f);
      p[i + 1] = expand6((word >> 5) & 0x3f);
      p[i + 2] = expand5(word & 0x1f);
      p[i + 3] = 255;
    }
    ctx.putImageData(image, x0, y0);
    return true;
  } catch {
    return false;
  }
}

/** @type {(c: any) => boolean} */ const canReadPixels = (c) => typeof c?.getImageData === 'function' && typeof c?.putImageData === 'function';

/**
 * @param {any} ctx
 * @param {MenuPlan} ops
 * @param {MenuAssets} assets
 * @returns {any}
 */
function createRoP2MenuPaintContext(ctx, ops, assets) {
  /** @type {any} */ const audit = { tab: ops.tab, tabKey: ops.tabKey, covers: [], tabs: [], cells: [], icons: [], text: [], sprites: [], pills: [], bars: [], art: [], rects: [], lines: [], cancel: null, title: null, subTitle: null, backdrop: null, scanlines: null, scanlines2: null, sweep: null, wave: null, leaf: null,
    // The global HF pen this painted frame leaves for the next owner (see
    // paintText). null = the frame draws no text and the pen stands.
    pen: null };
  /**
   * @param {string} bankName
   * @param {any} child
   * @returns {any}
   */
  const bankImage = (bankName, child) => assets.banks?.[bankName]?.[child] ?? null;
  /**
   * @param {any} d
   * @param {string} site
   * @returns {number}
   */
  const alphaFrac = (d, site) => (d.alphaPct !== undefined || d.alpha255 !== undefined) ? alphaFraction(d, site) : 1;
  // HF_SetColor @0x52c50 stores ONE global pen word and every HF_DrawText*
  // call paints with it. A Render that repaints the pen later does so right
  // before its own text (QuitGame_Render @0x483fc: HF_SetColor(sl) @0x48564
  // for the final 아니오 label @0x485a0 — sl is 0xffffff with 아니오 selected
  // via @0x4851c mvneq sl,#0xff000000, and the 0x5c6050 literal @0x485d4 with
  // 예 selected). So the LAST text colour the frame paints is the pen it
  // leaves (name-plate/notice are fixed white; the other cases pass
  // d.color ?? '#ffffff', exactly what this wrapper records).
  /**
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {any} [opts]
   * @returns {any}
   */
  const paintText = (text, x, y, opts = {}) => {
    const color = opts.color ?? '#ffffff';
    audit.pen = color;
    return drawHfText(assets, ctx, text, x, y, { ...opts, color });
  };
  // Every fill is a native DM primitive painted 565-exact (prim565.js): an
  // `alphaPct` op is DM_FillRectAlphaRGB @0x33d14, one without is the opaque
  // DM_FillRectRGB @0x36abc / DM_FillRect (pct 100 is NOT opaque natively).
  /**
   * @param {any} d
   * @returns {void}
   */
  const plainFill = (d) => {
    alphaFrac(d, d.kind);
    if (d.alphaPct !== undefined) dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb ?? d.color);
    else dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb ?? d.color);
  };
  // DM_FillRoundRectRGB @0x36fb8 (x, y, w, h, r, pct, rgb) — the integer arc
  // test + three bands, never a canvas roundRect.
  /**
   * @param {any} d
   * @returns {void}
   */
  const roundFill = (d) => {
    alphaFraction(d, d.kind);
    dmFillRoundRectRGB(ctx, d.x, d.y, d.size ?? d.w, d.size ?? d.h, d.radius ?? 4, d.alphaPct, d.rgb);
  };
  /**
   * @param {any} d
   * @param {any} record
   * @returns {boolean}
   */
  const anchoredBlit = (d, record) => {
    const img = bankImage(d.bank, d.child);
    if (!img) return false;
    const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? 9);
    ctx.globalAlpha = alphaFrac(d, d.kind);
    const ok = blit(ctx, img, x, y);
    ctx.globalAlpha = 1;
    if (ok && record) (record === 'icons' ? audit.icons : audit.art).push({ kind: d.kind, bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
    return ok;
  };
  return { ctx, ops, assets, audit, bankImage, alphaFrac, paintText, plainFill, roundFill, anchoredBlit };
}

/**
 * @param {any} d
 * @returns {number}
 */
function menuAlpha255(d) {
  if (d.alpha255 !== undefined) return d.alpha255 & 0xff;
  if (d.alphaPct !== undefined) return rop2Change255Alpha(d.alphaPct);
  return 255;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropBlend(p, d) {
  // DM_FillRectBlendingRGB @0x33a68 (GameMenu_drawBack 0x4807c): FULL
  // coverage, blend-mode index 3 — there is NO native alpha argument.
  // DM_SetBlendingTable565 @0x35094 is decoded in effects.js; mode 3 is
  // multiplicative, not the former CSS 50/50 alpha approximation.
  const exact = paintRoP2BackdropBlend565(p.ctx, d);
  if (!exact) {
    // Test/fallback contexts without a readable framebuffer retain a
    // deterministic paint, but the audit makes the boundary explicit.
    p.ctx.globalAlpha = assertAlphaPct(d.blendPct, 'backdrop-blend.blendPct');
    p.ctx.fillStyle = d.rgb;
    p.ctx.fillRect(d.x, d.y, d.w, d.h);
    p.ctx.globalAlpha = 1;
  }
  p.audit.backdrop = { blendMode: d.blendMode, rgb: d.rgb, w: d.w, h: d.h, blendPct: d.blendPct, exact };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropScanlines(p, d) {
  // 0x480b8..0x480dc: DM_FillRectAlphaRGB(0, 3k, 240, 1, PERCENT 10,
  // white) for k = 0..floor(H/3)-1 = 133 lines (0..396 step 3).
  assertAlphaPct(d.alphaPct, 'backdrop-scanlines');
  for (let i = 0; i < d.count; i += 1) dmFillRectAlphaRGB(p.ctx, d.x, d.y + d.step * i, d.w, d.h, d.alphaPct, d.rgb);
  p.audit.scanlines = { count: d.count, step: d.step, rgb: d.rgb, alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropScanlines2(p, d) {
  // 0x48104..0x48180: the 2px-pitch white PERCENT-10 pass, first row 0
  // or 1 by the frame word (flicker); floor(H/2) = 200 lines.
  assertAlphaPct(d.alphaPct, 'backdrop-scanlines2');
  for (let i = 0; i < d.count; i += 1) dmFillRectAlphaRGB(p.ctx, d.x, d.y + d.offset + d.step * i, d.w, d.h, d.alphaPct, d.rgb);
  p.audit.scanlines2 = { count: d.count, step: d.step, offset: d.offset, rgb: d.rgb, alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSweep(p, d) {
  // 0x48184..0x4820c: three black PERCENT-20 bands riding _iSlowLineY
  // (2 / 16 / 9 px tall at y, y+55, y+101).
  assertAlphaPct(d.alphaPct, 'backdrop-sweep');
  for (const b of d.bands) dmFillRectAlphaRGB(p.ctx, d.x, d.y + b.dy, d.w, b.h, d.alphaPct, d.rgb);
  p.audit.sweep = { y: d.y, bands: d.bands.map((/** @type {any} */ b) => [d.y + b.dy, b.h]), alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuWave(p, d) {
  // 0x48210..0x48374: three 1px 0x324130 PERCENT-100 lines at
  // CY + _iWaveLineYn[_iLineFrm % 10].
  assertAlphaPct(d.alphaPct, 'backdrop-wave');
  for (const y of d.ys) dmFillRectAlphaRGB(p.ctx, d.x, ((y & 0xffff) << 16) >> 16, d.w, d.h, d.alphaPct, d.rgb); // s16 @0x482ac
  p.audit.wave = { lineFrm: d.lineFrm, ys: [...d.ys], rgb: d.rgb };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCover(p, d) {
  if (!p.anchoredBlit(d, false)) return;
  const img = p.assets.banks.CMENU[d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  p.audit.covers.push({ child: d.child, x: Math.round(x), y: Math.round(y) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuStripEdge(p, d) {
  alphaFraction(d, 'strip-edge');
  dmFillRectAlphaRGB(p.ctx, 0, d.y, 240, 1, d.alphaPct, d.color);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTabIcon(p, d) {
  const img = p.assets.banks.GMEM[d.child];
  if (!img) return;
  if (d.alpha255 !== undefined && canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(d.x), top: Math.round(d.y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255: d.alpha255 & 0xff, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
    p.audit.tabs.push({ kind: d.kind, child: d.child, x: d.x, y: d.y, alpha255: d.alpha255 });
    return;
  }
  const prevAlpha = p.ctx.globalAlpha;
  if (d.alpha255 !== undefined) p.ctx.globalAlpha = prevAlpha * assertAlpha255(d.alpha255, 'select-popup dimmed menu icon'); // DM_DrawEffect byte alpha
  if (blit(p.ctx, img, d.x, d.y)) p.audit.tabs.push({ kind: d.kind, child: d.child, x: d.x, y: d.y, ...(d.alpha255 !== undefined ? { alpha255: d.alpha255 } : {}) });
  p.ctx.globalAlpha = prevAlpha;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTabMark(p, d) {
  blit(p.ctx, p.assets.banks.CMENU?.[d.child], d.x, d.y);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuArrow(p, d) {
  blit(p.ctx, p.assets.banks.GMEM?.[d.child], d.x, d.y);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuUpPill(p, d) {
  alphaFraction(d, 'up-pill');
  dmFillRoundRectRGB(p.ctx, d.x, d.y, d.w, d.h, d.radius, d.alphaPct, d.rgb); // drawUpSel 0x47e50
}

/**
 * @param {any} ctx
 * @param {any} part
 * @param {any} surface
 * @returns {number}
 */
function paintMenuTitleSpritePart(ctx, part, surface) {
  if (!surface) return 0;
  if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) return 0; // box unresolved
  assertPlainSpritePartAlpha255(part, 'GM_T effect part alpha');
  // Wide parts of GM_T/M_SUB: native DM_DrawEffect, not a blit; mirror 4=V / 8=H.
  blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'menu' });
  return 1;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTitleMotion(p, d) {
  const rec = p.assets.sprites?.[d.sprite];
  const images = d.sprite === 'GM_T' ? p.assets.spriteImages?.GM_T : p.assets.spriteImages?.M_SUB;
  if (!rec || !images) return;
  const reqCell = Number.isInteger(d.cell) ? d.cell : (p.assets.tick | 0);
  const drawn = resolveDrawnCell(rec, d.action, 0, reqCell);
  const containers = [{ children: images.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  const extents = computeCellExtents(rec, containers, d.action, 0, drawn.drawnCell);
  // GameMenu_drawTitleIcon 0x47b04 & GameMenu_drawSubMenuTitle 0x46ea0 pass flags 0x11
  const frame = drawSpriteCell(rec, containers, {
    action: d.action,
    dir: 0,
    cell: drawn.drawnCell,
    x: d.anchor.x,
    y: d.anchor.y,
    flags: 0x11,
    extents,
  });
  let n = 0;
  for (const part of frame?.parts ?? []) {
    n += paintMenuTitleSpritePart(p.ctx, part, images[part.child]);
  }
  if (d.kind === 'title-motion') p.audit.title = { sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n };
  else p.audit.subTitle = { sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n };
  p.audit.sprites.push({ sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuStrip(p, d) {
  p.plainFill(d);
  if (d.kind === 'rect') p.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, rgb: d.rgb });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuRoundCell(p, d) {
  p.roundFill(d);
  if (d.kind === 'cell') p.audit.cells.push({ x: d.x, y: d.y, selected: false });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCiSep(p, d) {
  dmFillRectRGB(p.ctx, d.x, d.y, d.w, d.h, d.rgb); // CharInfoMenu_drawBg 0x2efec DM_FillRectRGB
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCellSelArt(p, d) {
  if (p.anchoredBlit(d, 'art')) p.audit.cells.push({ x: d.x, y: d.y, selected: true });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSlotIcon(p, d) {
  const img = p.bankImage(d.bank, d.child);
  if (!img) return;
  const [x, y] = applyAnchor(d.cx, d.cy, img.width, img.height, d.anchor);
  const alpha255 = menuAlpha255(d);
  if (canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(x), top: Math.round(y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
    p.audit.icons.push({ bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y), cx: d.cx, cy: d.cy });
    return;
  }
  p.ctx.globalAlpha = alphaFraction(d, 'slot-icon');
  if (blit(p.ctx, img, x, y)) p.audit.icons.push({ bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y), cx: d.cx, cy: d.cy });
  p.ctx.globalAlpha = 1;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuMergeGlow(p, d) {
  // ItemMenu_drawBg @0x58588-0x585fc: GM_DrawEffect (image CMENU[2],
  // cell origin, anchor 9, scale 100%, angle 0, blend/mode 0, flip
  // 0x10, raw alpha 0xc8) -> GM_DrawEffectClip @0x4bcc0 -> the guest
  // RGB565 blend (channel truncation and 5-bit lerp), NOT a canvas
  // source-over at 200/255.
  const img = p.bankImage(d.bank, d.child);
  if (!img) return;
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? 9);
  const alpha255 = menuAlpha255(d);
  if (canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(x), top: Math.round(y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
  } else {
    p.ctx.globalAlpha = p.alphaFrac(d, d.kind);
    blit(p.ctx, img, x, y);
    p.ctx.globalAlpha = 1;
  }
  p.audit.art.push({ kind: d.kind, bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuKwImg(p, d) {
  const img = p.assets.kwImages?.[d.img] ?? null;
  dmFillRectAlphaRGB(p.ctx, 0, 0, 240, 400, 0x50, 0); // @0x599d8 (0,0,W,H) PERCENT 80 black
  if (!img) return;
  const x = d.cx - (img.width >> 1);
  const y = d.cy - (img.height >> 1);
  blit(p.ctx, img, x, y);
  for (const [rx, ry, rw, rh] of [[x - 3, y - 3, 0x77, 3], [x - 3, y - 3, 3, 0x77], [x - 3 + 0x74, y - 3, 3, 0x77], [x - 3, y - 3 + 0x74, 0x77, 3]]) dmFillRectRGB(p.ctx, rx, ry, rw, rh, d.frameRgb); // @0x59a98..0x59aec
  p.audit.art.push({ kind: 'kw-img', img: d.img, x, y });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPlainFill(p, d) {
  p.plainFill(d);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDscArrow(p, d) {
  if (d.visible) p.anchoredBlit(d, 'art');
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuEdgeBox(p, d) {
  paintEdgeBox(p.ctx, d);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNamePlate(p, d) {
  paintEdgeBox(p.ctx, d);
  const w = hfWidth(d.text);
  p.paintText(d.text, hfAnchorX(d.textX, d.text, d.textAnchor), d.textY, { color: '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.textX - (w >> 1), y: d.textY, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDscBox(p, d) {
  // MenuFrame_drawItemDscBox 0x628cc draw order at alpha 0x3c: side +
  // bottom edges (0x4B4D4B), three top lines, then the body fill.
  // The rows sit at y, y+1, y+2 and the body starts at y+3 with height
  // H-y (@0x62910..0x62a24; the old port drew the rows one pixel low).
  const db = ROP2_LEAF_GEOMETRY.dscBox;
  assertAlphaPct(db.alphaPct, 'dsc-box@0x628cc'); // drawItemDscBox: every part PERCENT 0x3c
  if (Number.isInteger(d.y)) rop2MenuFrameItemDscBox(p.ctx, d.y); // no integer y = plan defect: paint nothing (never a box at 0)
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDesc(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color ?? '#ffffff', width: d.width ?? 220, maxLines: d.maxLines ?? 4 });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCharText(p, d) {
  // CharMenu_drawChar 0x2ede4: name/job centred text at (nameX/jobX,
  // rowY+2) — the plan carries anchor 1 + the row colour; without this
  // case the switch fell through to `default` and the CHARACTER leaf
  // painted blank pills (found by the RoP2 surface job: every other
  // text kind audits, these two never reached the canvas).
  p.paintText(d.text, hfAnchorX(d.x, d.text, d.anchor), d.y, { color: d.color ?? '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, anchor: d.anchor ?? 0, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuText(p, d) {
  p.paintText(d.text, hfAnchorX(d.x, d.text, d.anchor), d.y, { color: d.color ?? '#ffffff', width: d.width ?? 240 });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, color: d.color, anchor: d.anchor ?? 0, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNumTitle(p, d) {
  // ORIGINAL-BUG P2-S10-R4-05: KeywordMenu_drawTitle @0x59504 adds 1 then @0x59508 masks & 0xff before sprintf '%02d.' @0x862e0, so cursor 255 prints as '00.'
  const numVal = ((d.number | 0) + 1) & 0xff;
  const num = `${String(numVal).padStart(2, '0')}.`; // sprintf '%02d.' @0x862e0 on (sel+1)&0xff (0x59504 add #1 / 0x59508 and #0xff)
  const w1 = hfWidth(num);
  const w2 = hfWidth(d.text ?? '');
  const x0 = d.cx - ((w1 + w2) >> 1);
  p.paintText(num, x0, d.y, { color: d.color ?? '#ffffff' });
  p.paintText(d.text, x0 + w1, d.y, { color: d.color ?? '#ffffff', width: 240 - w1 });
  p.audit.text.push({ kind: d.kind, number: d.number | 0, x: d.cx, y: d.y, color: d.color ?? '#ffffff', text: String(d.text ?? '').slice(0, 24), catalog: Boolean(d.catalog) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSelPill(p, d) {
  const box = paintRoP2MenuSelRect(p.ctx, d);
  p.audit.pills.push({ ...box, selected: Boolean(d.selected) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupFrame(p, d) {
  // MenuFrame_drawPopupFrame_XYWH @0x62520: the band colours are the
  // routine's own literals for EVERY caller (style 1: 0x898989 /
  // 0x575757 / 0x292929 / black / mirrored; style 2: 0x383838 rows
  // around a black body) — any `lines`/`bottom`/`edge`/`body` on the op
  // are descriptive only and never reach the framebuffer.
  const pct = d.alphaPct ?? 0x64;
  assertAlphaPct(pct, 'popup-frame');
  rop2MenuFramePopupXYWH(p.ctx, d.x, d.y, d.w, d.h, d.mode ?? 2, pct);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupCursor(p, d) {
  alphaFraction(d, 'popup-cursor');
  dmFillRoundRectRGB(p.ctx, d.x, d.y, d.w, d.h, 4, d.alphaPct, d.rgb); // DM_FillRoundRectRGB r4 @0x57644
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupLabel(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color }); // HF anchor 0 (left) @0x57594
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuScrollbar(p, d) {
  paintScrollbar(p.ctx, d, p.audit);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuLine(p, d) {
  // DM_DrawLine @0x37db0 — the port only emits axis-aligned 1px
  // lines; endpoints inclusive (the help grid's far ends are the
  // native x2/y2 words, e.g. 214/315/256).
  dmFillRectRGB(p.ctx, Math.min(d.x1, d.x2), Math.min(d.y1, d.y2),
    Math.abs(d.x2 - d.x1) + 1, Math.abs(d.y2 - d.y1) + 1, d.color);
  p.audit.lines.push({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, color: d.color });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSprite(p, d) {
  paintAnchoredSprite(p.ctx, p.assets, d, p.audit);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCiField(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color ?? '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, anchor: d.anchor, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuOptRow(p, d) {
  // drawMenuSelRect like every other row pill (was a flat unanchored
  // #7b7e6e fill): anchored at d.anchor (9 for the pre-anchored quit
  // buttons, 0x11 for opt/sys rows), selected/unselected colours.
  // Audit-silent (matches the old behaviour — pills are not audited).
  paintRoP2MenuSelRect(p.ctx, { anchor: 9, selected: true, ...d });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuOptLabel(p, d) {
  const labelX = Number.isFinite(d.centreWidth) ? d.x - (d.centreWidth >> 1) : hfAnchorX(d.x, d.text, 1);
  p.paintText(d.text, labelX, d.y, { color: d.color });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNotice(p, d) {
  alphaFraction(d, 'notice');
  dmFillRectAlphaRGB(p.ctx, d.frame.x, d.frame.y, d.frame.w, d.frame.h, d.alphaPct, 0x0c0e0c);
  p.paintText(d.text, d.frame.x + 8, d.frame.y + 8);
  p.audit.text.push({ kind: d.kind, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCancelBand(p, d) {
  alphaFraction(d, 'cancel-band');
  dmFillRectAlphaRGB(p.ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb); // drawCancel 0x473d4
  p.audit.cancel = { band: { x: d.x, y: d.y, w: d.w, h: d.h } };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCancelLabel(p, d) {
  const img = p.assets.banks.CMENU[d.child];
  if (!img) return;
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  if (blit(p.ctx, img, x, y)) p.audit.cancel = { ...p.audit.cancel, label: { child: d.child, x: Math.round(x), y: Math.round(y), w: img.width, h: img.height } };
}

const ROP2_MENU_ART_BLIT_KINDS = Object.freeze(new Set(['kw-icon', 'kw-badge', 'kw-cursor', 'cell-cursor', 'kw-tab', 'kw-tab-cursor', 'ci-label', 'ci-icon', 'ci-grid-icon', 'ci-grid-badge', 'ci-cursor', 'kw-img-hint', 'dsc-dot', 'dsc-dot-sep', 'help-tab', 'opt-arrow']));

const ROP2_MENU_DRAW_HANDLERS = Object.freeze({
  'strip': paintMenuStrip,
  'ci-band': paintMenuStrip,
  'rect': paintMenuStrip,
  'backdrop-blend': paintMenuBackdropBlend,
  'backdrop-scanlines': paintMenuBackdropScanlines,
  'backdrop-scanlines2': paintMenuBackdropScanlines2,
  'backdrop-sweep': paintMenuSweep,
  'backdrop-wave': paintMenuWave,
  'cover': paintMenuCover,
  'strip-edge': paintMenuStripEdge,
  'tab-icon': paintMenuTabIcon,
  'up-tab-icon': paintMenuTabIcon,
  'tab-mark': paintMenuTabMark,
  'arrow': paintMenuArrow,
  'up-pill': paintMenuUpPill,
  'title-motion': paintMenuTitleMotion,
  'sub-title': paintMenuTitleMotion,
  'cell': paintMenuRoundCell,
  'kw-rect': paintMenuRoundCell,
  'ci-cell': paintMenuRoundCell,
  'round-rect': paintMenuRoundCell,
  'ci-sep': paintMenuCiSep,
  'cell-sel-art': paintMenuCellSelArt,
  'slot-icon': paintMenuSlotIcon,
  'merge-glow': paintMenuMergeGlow,
  'kw-img': paintMenuKwImg,
  'kw-strip-fill': paintMenuPlainFill,
  'dsc-arrow': paintMenuDscArrow,
  'edge-box': paintMenuEdgeBox,
  'name-plate': paintMenuNamePlate,
  'dsc-box': paintMenuDscBox,
  'desc': paintMenuDesc,
  'char-name': paintMenuCharText,
  'char-job': paintMenuCharText,
  'text': paintMenuText,
  'num-title': paintMenuNumTitle,
  'char-row': paintMenuSelPill,
  'sel-pill': paintMenuSelPill,
  'popup-frame': paintMenuPopupFrame,
  'popup-cursor': paintMenuPopupCursor,
  'popup-label': paintMenuPopupLabel,
  'scrollbar': paintMenuScrollbar,
  'line': paintMenuLine,
  'ci-portrait': paintMenuSprite,
  'sprite-anchor': paintMenuSprite,
  'sprite': paintMenuSprite,
  'ci-field': paintMenuCiField,
  'opt-row': paintMenuOptRow,
  'opt-label': paintMenuOptLabel,
  'notice': paintMenuNotice,
  'cancel-band': paintMenuCancelBand,
  'cancel-label': paintMenuCancelLabel,
});

/**
 * Table-driven replay of the frozen plan; see the audit shape above.
 * @param {any} ctx canvas/565 context
 * @param {MenuPlan} ops the frozen draw plan
 * @param {MenuAssets} assets banks/sprites/spriteImages/font surfaces
 * @returns {Record<string, any>} the paint audit
 */
export function paintRoP2Menu(ctx, ops, assets) {
  const p = createRoP2MenuPaintContext(ctx, ops, assets);
  ctx.save();
  ctx.globalAlpha = 1;
  for (const d of ops.draws) {
    if (ROP2_MENU_ART_BLIT_KINDS.has(d.kind)) {
      p.anchoredBlit(d, 'art');
    } else {
      const fn = (/** @type {Record<string, any>} */ (ROP2_MENU_DRAW_HANDLERS))[d.kind];
      if (fn) fn(p, d);
    }
  }
  p.audit.leaf = buildLeafAudit(ops, p.audit);
  ctx.restore();
  return p.audit;
}

/** Leaf-state mirror for the browser harness on dataset.rop2MenuPaint:
 *  every leaf assertion a case needs, without new host code. */
/**
 * @param {MenuPlan} ops
 * @param {any} audit
 * @returns {Record<string, any>}
 */
function buildLeafAudit(ops, audit) {
  /** @type {MenuDrawOp[]} */ const ds = ops.draws;
  /**
   * @param {string} kind
   * @returns {any}
   */
  const first = (kind) => ds.find((d) => d.kind === kind) ?? null;
  const cursors = ds.filter((d) => ['cell-cursor', 'kw-cursor', 'ci-cursor', 'kw-tab-cursor'].includes(d.kind));
  return {
    tabKey: ops.tabKey,
    meta: ops.leafMeta ?? null,
    cellCount: ds.filter((d) => ['cell', 'cell-sel-art', 'kw-rect', 'ci-cell'].includes(d.kind)).length,
    selectedCells: audit.cells.filter((/** @type {any} */ c) => c.selected).map((/** @type {any} */ c) => ({ x: c.x, y: c.y })),
    cursorCount: cursors.length,
    cursor: cursors.length ? { kind: cursors[0].kind, x: cursors[0].x, y: cursors[0].y } : null,
    name: first('name-plate')?.text ?? null,
    desc: first('desc')?.text ?? null,
    iconChildren: ds.filter((d) => d.kind === 'slot-icon').map((d) => (d.bank === 'I' ? d.child : null)),
    bars: audit.bars.map((/** @type {any} */ b) => ({ ...b })),
    pills: audit.pills.map((/** @type {any} */ p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, selected: p.selected })),
    floors: ds.filter((d) => d.kind === 'round-rect').map((d) => ({ y: d.y, rgb: d.rgb })),
    kwTabs: ds.filter((d) => d.kind === 'kw-tab').map((d) => ({ child: d.child, x: d.x })),
    mapTitle: ds.find((d) => d.kind === 'text' && d.y === ROP2_MENU_GEOMETRY.map.titleY)?.text ?? null,
    dscBox: ds.some((d) => d.kind === 'dsc-box'),
    edgeBoxes: ds.filter((d) => d.kind === 'edge-box').map((d) => ({ x: d.x, y: d.y, w: d.w, h: d.h, anchor: d.anchor })),
    numTitle: (() => { const t = first('num-title'); return t ? { number: t.number, text: String(t.text ?? '').slice(0, 24), catalog: Boolean(t.catalog) } : null; })(),
    texts: audit.text.filter((/** @type {any} */ t) => t.y >= ROP2_LEAF_GEOMETRY.keyword.footer.roomY - 1).map((/** @type {any} */ t) => ({ kind: t.kind, x: t.x, y: t.y, text: t.text })),
  };
}

/* Tab order (GameMenu_select @0x47438 case table, PC+8 = 0x4744c: elem -1 ->
 *  overview root via GameMenu_SetElementFunc @0x45ce4, elem 0..5 -> the six
 *  leaves below; elem 4 -> OptMenu_OnMsgOpen(1,0) @0x46d60, elem 5 ->
 *  SysMenu_OnMsgOpen @0x46204). The overview is NOT a 7th entry — it is the
 *  root element reached with OnMsgOpen(-1) (both native callers pass -1:
 *  mvn r0,#0 @0x3d45c EventMgr, @0x45048 KeyProc). */
export const ROP2_TAB_KEYS = Object.freeze(['item', 'char', 'keyword', 'map', 'opt', 'sys']);
export const ROP2_TAB_COUNT = 6; // GameMenu_OnMsgOpen @0x49ff4 strb #6 elem[1] @0x4a040 in EVERY path (mov r3,#6 @0x4a03c)

/** Bottom-band ownership while the menu owns the screen.
 *
 * The native frame dispatcher runs EXACTLY ONE element's Render callback:
 * `MainFrame_Render 0x5b80c` tail-calls `ldr pc,[r3]` on the single GOT slot
 * (base+0x968 = 0x8c6c0) that `MainFrame_ElementAt 0x5b980` overwrites. The
 * HUD band painters (quick-row icons, band fill, MENU child 12) are ONLY ever
 * called from `GameFrame_Render 0x45850` (drawUI 0x4585c, drawGameBotUI
 * 0x45860, drawUIBack 0x45874 -> drawQuickIcon 0x44324, MENU label 0x444c4),
 * i.e. while the GAMEFRAME element is current (`GameFrame_SetElementFunc
 * 0x432f4` registers it; GameMenu_Close 0x49940 tails straight back to it at
 * 0x4997c). `GameMenu_OnMsgOpen 0x4a01c` swaps in GameMenu_Render 0x49918,
 * and no menu Render (GameMenu/ItemMenu/CharMenu/KeywordMenu/OptMenu/
 * MiniMap/Quick/...) calls drawUIBack/drawGameBotUI/drawQuickIcon at all —
 * the ONLY call sites are GameFrame_Render, GameFrame_drawGameBotUI 0x44c08
 * and the EventMgr frame (EventMgr_drawTextFrame 0x3ca38 -> drawGameBotUI).
 * What occupies the bottom band in the menu state is the menu's own
 * `GameMenu_drawCancel 0x4738c`: band fill (0, 400-9, 240, 9) rgb 0x0E110C
 * alpha 0x50 (0x473ac..0x473d4) + IMG_CMENU child 6 ('BACK') at
 * (240-0xa, 400-5) anchor 0x24 -> box (212,390) (0x473d8..0x473fc). The rest
 * of the strip is bare letterbox black (ROP2_HUD_LETTERBOX_BANDS[1] =
 * (0,350,240,50); every room background is 220px tall inside the 52..348
 * viewport, so nothing else reaches y>=350).
 *
 * Therefore the port must NOT keep the idle HUD band pixels alive under the
 * translucent cancel band: the menu frame erases the bottom letterbox strip
 * and paints ONLY the cancel band + BACK label.
 */
export const ROP2_MENU_BOTTOM = Object.freeze({
  owner: 'menu', // dataset.rop2Band owner while a menu element holds the screen
  eraseBottom: Object.freeze({ x: 0, y: 350, w: 240, h: 50 }), // letterbox band; kills GameFrame band UI (fill + quick icons + MENU label)
  band: Object.freeze({ x: 0, y: 391, w: 240, h: 9 }), // drawCancel 0x473ac..0x473d4
  cancelLabel: Object.freeze({ child: 6, x: 212, y: 390, w: 18, h: 5 }), // 0x473d8..0x473fc (Gbm IMG_CMENU, anchor 0x24)
});

/** Honest band-ownership audit: while the menu is open the HUD band has NO
 *  idle label and NO quick-row icons (native single-owner dispatch above). */
/**
 * @param {boolean} menuOpen
 * @param {any} roomBandAudit
 * @returns {any}
 */
export function roP2MenuBandAudit(menuOpen, roomBandAudit) {
  if (!menuOpen) return roomBandAudit ?? null;
  return Object.freeze({
    owner: ROP2_MENU_BOTTOM.owner,
    band: { x: ROP2_MENU_BOTTOM.band.x, y: ROP2_MENU_BOTTOM.band.y, w: ROP2_MENU_BOTTOM.band.w, h: ROP2_MENU_BOTTOM.band.h },
    cancelLabel: { ...ROP2_MENU_BOTTOM.cancelLabel },
  });
}
