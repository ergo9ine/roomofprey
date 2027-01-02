// @ts-check
/* RoP2 menu — split module: geometry.js. See ../menu.js facade for the full native-source notes. */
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
